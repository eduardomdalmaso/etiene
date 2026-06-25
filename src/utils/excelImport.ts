import * as XLSX from 'xlsx';
import { addLog } from './logger';

export interface ExcelImportResult {
  success: boolean;
  importedCount: number;
  duplicateCount: number;
  error?: string;
}

// Helper to format Date objects or Excel serials to YYYY-MM-DD
const parseDateValue = (val: any): string => {
  if (!val) return '';
  
  if (val instanceof Date) {
    // Determine if we should use UTC or Local components.
    // We look at whichever time is closer to midnight (00:00).
    const localH = val.getHours();
    const localDiff = Math.min(localH, 24 - localH);
    const utcH = val.getUTCHours();
    const utcDiff = Math.min(utcH, 24 - utcH);
    
    const useUTC = utcDiff < localDiff;
    
    const year = useUTC ? val.getUTCFullYear() : val.getFullYear();
    const month = useUTC ? val.getUTCMonth() + 1 : val.getMonth() + 1;
    const day = useUTC ? val.getUTCDate() : val.getDate();
    
    return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  }
  
  if (typeof val === 'number') {
    // Excel epoch starts on 1900-01-01 (or 1899-12-30 due to leap year bug)
    const date = new Date((val - 25569) * 86400 * 1000);
    const y = date.getUTCFullYear();
    const m = (date.getUTCMonth() + 1).toString().padStart(2, '0');
    const d = date.getUTCDate().toString().padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (trimmed.includes('/')) {
      const parts = trimmed.split('/');
      if (parts.length === 3) {
        // Assume DD/MM/YYYY
        return `${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
      }
    }
    return trimmed.split('T')[0];
  }
  
  return '';
};

// Helper to format Time values to HH:MM
const parseTimeValue = (val: any): string => {
  if (val === null || val === undefined || val === '') return '';
  
  if (val instanceof Date) {
    const useUTC = val.getFullYear() < 1901;
    const hours = useUTC ? val.getUTCHours() : val.getHours();
    const minutes = useUTC ? val.getUTCMinutes() : val.getMinutes();
    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
  }
  
  if (typeof val === 'number') {
    const totalMinutes = Math.round(val * 24 * 60);
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    const clampedHours = Math.max(0, Math.min(23, hours)).toString().padStart(2, '0');
    const clampedMinutes = Math.max(0, Math.min(59, minutes)).toString().padStart(2, '0');
    return `${clampedHours}:${clampedMinutes}`;
  }
  
  if (typeof val === 'string') {
    const trimmed = val.trim();
    const match = trimmed.match(/^(\d{1,2}):(\d{2})/);
    if (match) {
      return `${match[1].padStart(2, '0')}:${match[2]}`;
    }
  }
  
  return '';
};

// Helper to convert sheet cells into Activity format
export const parseXlsxWorkbook = (workbook: XLSX.WorkBook): any[] => {
  const sheetName = workbook.SheetNames.includes('BaseDados') 
    ? 'BaseDados' 
    : workbook.SheetNames[0];
  const sheet = workbook.Sheets[sheetName];
  
  const rawRows: any[][] = XLSX.utils.sheet_to_json(sheet, { header: 1, raw: true });
  if (rawRows.length === 0) return [];
  
  let headerRowIndex = -1;
  for (let i = 0; i < rawRows.length; i++) {
    const row = rawRows[i];
    if (row && row.some(cell => typeof cell === 'string' && cell.toUpperCase().includes('DIA'))) {
      headerRowIndex = i;
      break;
    }
  }
  
  if (headerRowIndex === -1) {
    throw new Error('Não foi possível encontrar o cabeçalho com a coluna "DIA" na aba "' + sheetName + '".');
  }
  
  const headers = rawRows[headerRowIndex].map(h => (h ? String(h).trim().toUpperCase() : ''));
  
  const diaIdx = headers.indexOf('DIA');
  const inicioIdx = headers.indexOf('INICIO');
  const terminoIdx = headers.indexOf('TÉRMINO');
  const descIdx = headers.findIndex(h => h.includes('DESCRIÇÃO') || h.includes('DESCRICAO') || h === 'DESCRIPTION');
  const obsIdx = headers.findIndex(h => h.includes('OBSERVAÇÃO') || h.includes('OBSERVACAO') || h === 'OBSERVATION' || h === 'OBS');
  
  if (diaIdx === -1) {
    throw new Error('Coluna "DIA" não encontrada no cabeçalho.');
  }
  
  const activities: any[] = [];
  let baseId = Date.now();
  
  for (let i = headerRowIndex + 1; i < rawRows.length; i++) {
    const row = rawRows[i];
    if (!row || row.length === 0) continue;
    
    const rawDia = row[diaIdx];
    const dateStr = parseDateValue(rawDia);
    
    if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
      continue;
    }
    
    const rawInicio = inicioIdx !== -1 ? row[inicioIdx] : '';
    const rawTermino = terminoIdx !== -1 ? row[terminoIdx] : '';
    
    const startTimeStr = parseTimeValue(rawInicio);
    const endTimeStr = parseTimeValue(rawTermino);
    
    if (!startTimeStr || !endTimeStr) {
      continue;
    }
    
    const descriptionStr = descIdx !== -1 && row[descIdx] ? String(row[descIdx]).trim() : '';
    const observationStr = obsIdx !== -1 && row[obsIdx] ? String(row[obsIdx]).trim() : '';
    
    activities.push({
      id: baseId++,
      date: dateStr,
      description: descriptionStr,
      startTime: startTimeStr,
      endTime: endTimeStr,
      observation: observationStr
    });
  }
  
  return activities;
};

// Helpers for normalizing fields to compare duplicates robustly
const normalizeText = (text: any): string => {
  if (text === null || text === undefined) return '';
  return String(text)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ');
};

const normalizeTime = (time: any): string => {
  if (time === null || time === undefined) return '';
  const cleaned = String(time).trim();
  const match = cleaned.match(/^(\d{1,2}):(\d{2})/);
  if (match) {
    return `${match[1].padStart(2, '0')}:${match[2]}`;
  }
  return cleaned;
};

const normalizeDate = (date: any): string => {
  if (date === null || date === undefined) return '';
  const cleaned = String(date).trim();
  if (cleaned.includes('/')) {
    const parts = cleaned.split('/');
    if (parts.length === 3) {
      return `${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
    }
  }
  return cleaned.split('T')[0];
};

export const importActivitiesFromExcel = (
  arrayBuffer: ArrayBuffer,
  mode: 'merge' | 'overwrite'
): ExcelImportResult => {
  try {
    const workbook = XLSX.read(arrayBuffer, { type: 'array' });
    const parsedActivities = parseXlsxWorkbook(workbook);
    
    if (parsedActivities.length === 0) {
      return { success: false, importedCount: 0, duplicateCount: 0, error: 'Nenhuma atividade válida encontrada na planilha.' };
    }

    const existingActivitiesStr = localStorage.getItem('activities') || '[]';
    let existingActivities: any[] = [];
    try {
      existingActivities = JSON.parse(existingActivitiesStr);
    } catch (e) {
      existingActivities = [];
    }

    let finalActivities: any[] = [];
    let importedCount = 0;
    let duplicateCount = 0;

    if (mode === 'overwrite') {
      finalActivities = parsedActivities;
      importedCount = parsedActivities.length;
    } else {
      // Merge mode
      finalActivities = [...existingActivities];
      
      parsedActivities.forEach((incoming) => {
        const isDuplicate = existingActivities.some(
          (existing) =>
            normalizeDate(existing.date) === normalizeDate(incoming.date) &&
            normalizeTime(existing.startTime) === normalizeTime(incoming.startTime) &&
            normalizeTime(existing.endTime) === normalizeTime(incoming.endTime) &&
            normalizeText(existing.description) === normalizeText(incoming.description)
        );
        
        if (isDuplicate) {
          duplicateCount++;
        } else {
          finalActivities.push(incoming);
          importedCount++;
        }
      });
    }

    // Sort activities by date descending, then start time descending
    finalActivities.sort((a, b) => {
      if (a.date !== b.date) {
        return b.date.localeCompare(a.date);
      }
      return b.startTime.localeCompare(a.startTime);
    });

    localStorage.setItem('activities', JSON.stringify(finalActivities));
    
    addLog(
      'backup',
      `Importação Excel realizada (${mode === 'overwrite' ? 'Sobrescrever' : 'Mesclar'}). Importados: ${importedCount}, Duplicados pulados: ${duplicateCount}.`
    );
    
    return {
      success: true,
      importedCount,
      duplicateCount
    };
  } catch (err: any) {
    const errMsg = err.message || String(err);
    addLog('backup', `Erro ao importar planilha Excel: ${errMsg}`);
    return {
      success: false,
      importedCount: 0,
      duplicateCount: 0,
      error: errMsg
    };
  }
};
