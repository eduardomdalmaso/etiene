import { isTauriRuntime } from './database';

export interface DbClient {
  id: number;
  name: string;
  shortName: string;
  cnpj: string;
  cityState: string;
  defaultTaxRate: number;
}

export interface DbInvoice {
  id: number;
  clientId: number | null;
  accessKey: string;
  number: string;
  issueDate: string;
  competenceDate: string;
  model: 'HR.MENSAL' | 'HR.EXTRA' | string;
  companyName: string;
  companyCnpj: string;
  grossValue: number;
  taxRate: number;
  taxValue: number;
  netValue: number;
  federalTax?: number;
  stateTax?: number;
  municipalTax?: number;
  paid?: boolean;
  receiptPath?: string;
  description: string;
  pdfPath: string;
}

export interface ParsedInvoicePdf {
  sourcePath: string;
  accessKey: string;
  number: string;
  issueDate: string;
  competenceDate: string;
  companyName: string;
  companyCnpj: string;
  cityState: string;
  grossValue: number;
  taxRate: number;
  taxValue: number;
  netValue: number;
  federalTax?: number;
  stateTax?: number;
  municipalTax?: number;
  paid?: boolean;
  receiptPath?: string;
  description: string;
  model: 'HR.MENSAL' | 'HR.EXTRA' | string;
}

let clientsCache: DbClient[] = [];
let invoicesCache: DbInvoice[] = [];
let initialized = false;

const invokeTauri = async <T>(cmd: string, args?: Record<string, unknown>): Promise<T> => {
  const { invoke } = await import('@tauri-apps/api/core');
  return invoke<T>(cmd, args);
};

const safeParse = <T>(raw: string | null, fallback: T[]): T[] => {
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
};

export const initInvoicesDb = async (): Promise<void> => {
  if (initialized) return;
  if (isTauriRuntime()) {
    try {
      const [clients, invoices] = await Promise.all([
        invokeTauri<DbClient[]>('db_load_clients'),
        invokeTauri<DbInvoice[]>('db_load_invoices'),
      ]);
      clientsCache = clients;
      invoicesCache = invoices;
      initialized = true;
      return;
    } catch (err) {
      console.error('Falha ao carregar clients/invoices do SQLite:', err);
    }
  }
  clientsCache = safeParse<DbClient>(localStorage.getItem('clients'), []);
  invoicesCache = safeParse<DbInvoice>(localStorage.getItem('invoices'), []);
  initialized = true;
};

export const getClients = (): DbClient[] =>
  initialized ? clientsCache : safeParse<DbClient>(localStorage.getItem('clients'), []);

export const setClients = (items: DbClient[]): void => {
  clientsCache = items;
  if (isTauriRuntime()) {
    invokeTauri('db_save_clients', { items }).catch(err => console.error('Erro ao salvar clients:', err));
  } else {
    localStorage.setItem('clients', JSON.stringify(items));
  }
};

export const getInvoices = (): DbInvoice[] =>
  initialized ? invoicesCache : safeParse<DbInvoice>(localStorage.getItem('invoices'), []);

export const setInvoices = (items: DbInvoice[]): void => {
  invoicesCache = items;
  if (isTauriRuntime()) {
    invokeTauri('db_save_invoices', { items }).catch(err => console.error('Erro ao salvar invoices:', err));
  } else {
    localStorage.setItem('invoices', JSON.stringify(items));
  }
};

export const normalizeCnpj = (cnpj: string): string => cnpj.replace(/\D/g, '');

export const pickAndParseInvoicePdf = async (): Promise<ParsedInvoicePdf | null> => {
  if (!isTauriRuntime()) {
    throw new Error('A leitura automática de PDF está disponível no app desktop (Tauri).');
  }
  try {
    return await invokeTauri<ParsedInvoicePdf>('invoice_pick_and_parse_pdf');
  } catch (err) {
    if (String(err) === 'CANCELLED') return null;
    throw err;
  }
};

export const copyInvoicePdfToStorage = async (sourcePath: string, year: string, number: string): Promise<string> => {
  if (!isTauriRuntime()) return sourcePath;
  return invokeTauri<string>('invoice_copy_pdf_to_storage', { sourcePath, year, number });
};

export const readInvoicePdfBlobUrl = async (path: string): Promise<string> => {
  if (!isTauriRuntime()) {
    throw new Error('Visualização de PDF local disponível apenas no app desktop (Tauri).');
  }
  const bytes = await invokeTauri<number[]>('invoice_read_pdf_bytes', { path });
  const blob = new Blob([new Uint8Array(bytes)], { type: 'application/pdf' });
  return URL.createObjectURL(blob);
};

export const openInvoicePdf = async (path: string): Promise<void> => {
  if (!isTauriRuntime()) {
    throw new Error('Abrir PDF local está disponível apenas no app desktop (Tauri).');
  }
  await invokeTauri('invoice_open_pdf', { path });
};

export const pickAndCopyReceipt = async (year: string, number: string): Promise<string | null> => {
  if (!isTauriRuntime()) {
    throw new Error('Anexar comprovante está disponível apenas no app desktop (Tauri).');
  }
  try {
    return await invokeTauri<string>('invoice_pick_and_copy_receipt', { year, number });
  } catch (err) {
    if (String(err) === 'CANCELLED') return null;
    throw err;
  }
};

export const removeReceiptFile = async (path: string): Promise<void> => {
  if (!isTauriRuntime() || !path) return;
  await invokeTauri('invoice_remove_receipt', { path });
};

export const openReceiptFile = async (path: string): Promise<void> => {
  if (!isTauriRuntime()) {
    throw new Error('Abrir comprovante está disponível apenas no app desktop (Tauri).');
  }
  await invokeTauri('invoice_open_receipt', { path });
};
