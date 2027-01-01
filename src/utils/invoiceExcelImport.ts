import * as XLSX from 'xlsx';
import { addLog } from './logger';
import {
  DbClient,
  DbInvoice,
  getClients,
  getInvoices,
  normalizeCnpj,
  setClients,
  setInvoices,
} from './invoicesDb';

export interface InvoiceExcelImportResult {
  success: boolean;
  importedCount: number;
  duplicateCount: number;
  newClientsCount: number;
  error?: string;
}

const pad = (n: number) => String(n).padStart(2, '0');

const parseInvoiceDate = (val: unknown): string => {
  if (!val) return '';
  if (val instanceof Date) {
    return `${val.getUTCFullYear()}-${pad(val.getUTCMonth() + 1)}-${pad(val.getUTCDate())}`;
  }
  if (typeof val === 'number') {
    const d = new Date((val - 25569) * 86400 * 1000);
    return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
  }
  const s = String(val).trim();
  const br = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
  if (br) {
    const y = br[3].length === 2 ? `20${br[3]}` : br[3];
    return `${y}-${pad(Number(br[2]))}-${pad(Number(br[1]))}`;
  }
  return /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : '';
};

const parseMoney = (val: unknown): number => {
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  if (!val) return 0;
  const clean = String(val).replace(/R\$/gi, '').replace(/\s/g, '');
  if (!clean || clean === '-') return 0;
  if (clean.includes(',') && clean.includes('.')) {
    const normalized = clean.lastIndexOf(',') > clean.lastIndexOf('.')
      ? clean.replace(/\./g, '').replace(',', '.')
      : clean.replace(/,/g, '');
    return Number(normalized) || 0;
  }
  return Number(clean.replace(',', '.')) || 0;
};

const extractNfNumber = (val: unknown): string => {
  if (val === null || val === undefined) return '';
  const match = String(val).match(/(\d+)/);
  return match ? match[1] : '';
};

export const parseInvoiceXlsxWorkbook = (workbook: XLSX.WorkBook): DbInvoice[] => {
  const sheetName = workbook.SheetNames.includes('base') ? 'base' : workbook.SheetNames[0];
  const sheet = workbook.Sheets[sheetName];
  const rows: unknown[][] = XLSX.utils.sheet_to_json(sheet, { header: 1, raw: true });
  if (rows.length === 0) return [];

  const headerIdx = rows.findIndex(r =>
    Array.isArray(r) && r.some(c => {
      const up = String(c ?? '').toUpperCase();
      return up.includes('VALOR DA NOTA') || up.includes('CNPJ');
    })
  );
  if (headerIdx === -1) {
    throw new Error(`Cabeçalho de Notas Fiscais não encontrado na aba "${sheetName}".`);
  }

  const headers = rows[headerIdx].map(h => String(h ?? '').replace(/\s+/g, ' ').trim().toUpperCase());
  const dateCol = headers.findIndex(h => h.includes('DATA') && h.includes('EMISS'));
  const modelCol = headers.findIndex(h => h.includes('MODELO'));
  const nameCol = headers.findIndex(h => h.includes('EMPRESA') && h.includes('NOME'));
  const cnpjCol = headers.findIndex(h => h.includes('CNPJ'));
  const grossCol = headers.findIndex(h => h.includes('VALOR'));
  const taxCol = headers.findIndex(h => h.includes('IMPOSTO'));
  const netCol = headers.findIndex(h => h.includes('LIQUIDO') || h.includes('LÍQUIDO'));
  const nfCol = headers.findIndex(h => h === 'NF' || h.includes('NÚMERO') || h.includes('NUMERO'));

  const result: DbInvoice[] = [];
  let seq = Date.now();

  for (let i = headerIdx + 1; i < rows.length; i++) {
    const r = rows[i];
    if (!Array.isArray(r) || r.length === 0) continue;

    const issueDate = dateCol !== -1 ? parseInvoiceDate(r[dateCol]) : '';
    const grossValue = grossCol !== -1 ? parseMoney(r[grossCol]) : 0;
    if (!issueDate || grossValue <= 0) continue;

    const companyName = nameCol !== -1 ? String(r[nameCol] ?? '').trim() : '';
    const companyCnpj = cnpjCol !== -1 ? String(r[cnpjCol] ?? '').trim() : '';
    const modelRaw = modelCol !== -1 ? String(r[modelCol] ?? '').trim().toUpperCase() : '';
    const model = modelRaw.includes('EXTRA') ? 'HR.EXTRA' : 'HR.MENSAL';
    const rawTax = taxCol !== -1 ? parseMoney(r[taxCol]) : 0;
    const taxValue = rawTax > 0 ? Math.round(rawTax * 100) / 100 : Math.round(grossValue * 0.05 * 100) / 100;
    const rawNet = netCol !== -1 ? parseMoney(r[netCol]) : 0;
    const netValue = rawNet > 0 ? Math.round(rawNet * 100) / 100 : Math.round((grossValue - taxValue) * 100) / 100;
    const taxRate = grossValue > 0 ? Math.round((taxValue / grossValue) * 10000) / 100 : 5;
    const number = nfCol !== -1 ? extractNfNumber(r[nfCol]) : '';
    const finalNumber = number || `SEM-${i + 1}`;
    const accessKey = `XLSX-${finalNumber}-${normalizeCnpj(companyCnpj) || issueDate}`;

    result.push({
      id: seq++,
      clientId: null,
      accessKey,
      number: finalNumber,
      issueDate,
      competenceDate: `${issueDate.slice(0, 7)}-01`,
      model,
      companyName,
      companyCnpj,
      grossValue,
      taxRate,
      taxValue,
      netValue,
      description: `Importado de planilha (${model})`,
      pdfPath: '',
    });
  }

  return result;
};

export const importInvoicesFromExcel = (
  arrayBuffer: ArrayBuffer,
  mode: 'merge' | 'overwrite'
): InvoiceExcelImportResult => {
  try {
    const workbook = XLSX.read(arrayBuffer, { type: 'array' });
    const parsed = parseInvoiceXlsxWorkbook(workbook);
    if (parsed.length === 0) {
      return { success: false, importedCount: 0, duplicateCount: 0, newClientsCount: 0, error: 'Nenhuma Nota Fiscal válida encontrada na planilha.' };
    }

    const clients: DbClient[] = [...getClients()];
    let newClientsCount = 0;

    const resolveClientId = (inv: DbInvoice): number | null => {
      const digits = normalizeCnpj(inv.companyCnpj);
      if (!digits) return null;
      const existing = clients.find(c => normalizeCnpj(c.cnpj) === digits);
      if (existing) return existing.id;
      const created: DbClient = {
        id: Date.now() + clients.length + 1,
        name: inv.companyName || `Cliente ${inv.companyCnpj}`,
        shortName: (inv.companyName || 'CLI').split(' ')[0].toUpperCase(),
        cnpj: inv.companyCnpj,
        cityState: '',
        defaultTaxRate: inv.taxRate || 5,
      };
      clients.push(created);
      newClientsCount++;
      return created.id;
    };

    const existingInvoices = getInvoices();
    let finalList: DbInvoice[] = mode === 'overwrite' ? [] : [...existingInvoices];
    let importedCount = 0;
    let duplicateCount = 0;

    for (const inv of parsed) {
      const dup = mode === 'merge' && existingInvoices.some(
        e => e.number === inv.number && normalizeCnpj(e.companyCnpj) === normalizeCnpj(inv.companyCnpj)
      );
      if (dup) {
        duplicateCount++;
        continue;
      }
      finalList.push({ ...inv, clientId: resolveClientId(inv) });
      importedCount++;
    }

    finalList.sort((a, b) => b.issueDate.localeCompare(a.issueDate));
    if (newClientsCount > 0) setClients(clients);
    setInvoices(finalList);

    addLog('backup', `Importação Excel de Notas Fiscais (${mode}). Importadas: ${importedCount}, Duplicadas: ${duplicateCount}, Novos clientes: ${newClientsCount}.`);
    return { success: true, importedCount, duplicateCount, newClientsCount };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    addLog('backup', `Erro ao importar Excel de Notas Fiscais: ${msg}`);
    return { success: false, importedCount: 0, duplicateCount: 0, newClientsCount: 0, error: msg };
  }
};
