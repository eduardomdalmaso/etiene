import React, { useRef, useState } from 'react';
import { Upload } from 'lucide-react';
import * as XLSX from 'xlsx';
import { useMessageBox } from '../../contexts/MessageBoxContext';
import { addLog } from '../../utils/logger';
import { importActivitiesFromExcel, parseXlsxWorkbook } from '../../utils/excelImport';
import { importInvoicesFromExcel, parseInvoiceXlsxWorkbook } from '../../utils/invoiceExcelImport';
import { createSafetyBackup } from '../../utils/telegramBackup';
import { readUiState, UI_KEYS, writeUiState } from '../../utils/uiState';

interface ExcelImportModalProps {
  onLogsChanged: () => void;
  onClose: () => void;
}

const MAX_IMPORT_BYTES = 20 * 1024 * 1024; // 20 MB

export const ExcelImportModal: React.FC<ExcelImportModalProps> = ({ onLogsChanged, onClose }) => {
  const { showMessage } = useMessageBox();
  const [sheetType, setSheetType] = useState<'activities' | 'invoices'>('activities');
  const [excelFile, setExcelFile] = useState<File | null>(null);
  const [excelImportMode, setExcelImportMode] = useState<'merge' | 'overwrite'>(() =>
    readUiState<'merge' | 'overwrite'>(UI_KEYS.excelImportMode, 'merge')
  );
  const [excelLoading, setExcelLoading] = useState(false);
  const [excelSummary, setExcelSummary] = useState('');
  const [parsedExcelActivities, setParsedExcelActivities] = useState<any[] | null>(null);
  const xlsxInputRef = useRef<HTMLInputElement>(null);

  const resetAndClose = () => {
    setExcelFile(null);
    setExcelSummary('');
    setParsedExcelActivities(null);
    if (xlsxInputRef.current) xlsxInputRef.current.value = '';
    onClose();
  };

  const handleExcelFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > MAX_IMPORT_BYTES) {
      showMessage('Arquivo muito grande. O limite máximo para importação é 20 MB.', 'warning', 'Importar Planilha');
      e.target.value = '';
      return;
    }

    setExcelFile(file);
    setExcelLoading(true);
    setExcelSummary('Carregando e analisando planilha...');
    setParsedExcelActivities(null);

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const buffer = evt.target?.result as ArrayBuffer;
        const workbook = XLSX.read(buffer, { type: 'array' });
        const items = sheetType === 'activities'
          ? parseXlsxWorkbook(workbook)
          : parseInvoiceXlsxWorkbook(workbook);

        setParsedExcelActivities(items);
        setExcelSummary(`Planilha analisada com sucesso!\nTotal de registros válidos encontrados: ${items.length}.`);
      } catch (err: any) {
        const errMsg = err.message || String(err);
        setExcelSummary(`Erro ao processar planilha: ${errMsg}`);
        addLog('backup', `Erro ao analisar Excel: ${errMsg}`);
      } finally {
        setExcelLoading(false);
      }
    };
    reader.onerror = () => {
      setExcelSummary('Erro de leitura do arquivo.');
      setExcelLoading(false);
    };
    reader.readAsArrayBuffer(file);
  };

  const handleConfirmExcelImport = () => {
    if (!excelFile || !parsedExcelActivities || parsedExcelActivities.length === 0) {
      showMessage('Nenhum dado válido para importar.', 'error', 'Importar Planilha');
      return;
    }

    setExcelLoading(true);
    const runImport = async () => {
      if (excelImportMode === 'overwrite') {
        await createSafetyBackup('pre_excel_overwrite');
      }
      const reader = new FileReader();
      reader.onload = () => {
        const buffer = reader.result as ArrayBuffer;
        const result = sheetType === 'activities'
          ? importActivitiesFromExcel(buffer, excelImportMode)
          : importInvoicesFromExcel(buffer, excelImportMode);
        setExcelLoading(false);

        if (result.success) {
          showMessage(
            `Importação concluída com sucesso!\n\nRegistros importados: ${result.importedCount}\nDuplicados ignorados: ${result.duplicateCount}`,
            'info',
            'Importar Planilha'
          );
          onLogsChanged();
          resetAndClose();
        } else {
          showMessage(`Erro na importação: ${result.error}`, 'error', 'Importar Planilha');
        }
      };
      reader.onerror = () => {
        setExcelLoading(false);
        showMessage('Erro de leitura do arquivo no momento de importar.', 'error', 'Importar Planilha');
      };
      reader.readAsArrayBuffer(excelFile);
    };
    runImport();
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
        <span className="form-label" style={{ fontWeight: 'bold' }}>IMPORTAR ATIVIDADES DO EXCEL (.XLSX)</span>
        <p style={{ fontSize: '11px', color: '#555', lineHeight: '14px', margin: 0 }}>
          Escolha uma planilha contendo a aba <strong>BaseDados</strong> para popular seu histórico de atividades e atualizar o painel estatístico.
        </p>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
        <span className="form-label" style={{ fontWeight: 'bold' }}>TIPO DE PLANILHA:</span>
        <div style={{ display: 'flex', gap: '16px', alignItems: 'center', paddingLeft: '4px' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11px', cursor: 'pointer' }}>
            <input type="radio" name="sheetType" checked={sheetType === 'activities'} onChange={() => { setSheetType('activities'); setExcelFile(null); setExcelSummary(''); setParsedExcelActivities(null); }} />
            Atividades (aba BaseDados)
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11px', cursor: 'pointer' }}>
            <input type="radio" name="sheetType" checked={sheetType === 'invoices'} onChange={() => { setSheetType('invoices'); setExcelFile(null); setExcelSummary(''); setParsedExcelActivities(null); }} />
            Notas Fiscais (aba base)
          </label>
        </div>
      </div>

      <div className="win-inset" style={{ backgroundColor: '#fff', padding: '8px 12px', fontSize: '10px', lineHeight: '14px', maxHeight: '110px', overflowY: 'auto' }}>
        <strong style={{ display: 'block', marginBottom: '2px' }}>Colunas esperadas no cabeçalho:</strong>
        {sheetType === 'activities' ? (
          <ul style={{ margin: 0, paddingLeft: '16px', listStyleType: 'square' }}>
            <li><strong>DIA</strong>: Data da atividade (Ex: 26/12/2025 ou 2025-12-26)</li>
            <li><strong>INICIO</strong>: Hora de início (Ex: 07:00)</li>
            <li><strong>TÉRMINO</strong>: Hora de término (Ex: 17:00)</li>
            <li><strong>DESCRIÇÃO</strong>: Atividade realizada</li>
            <li><strong>OBSERVAÇÃO</strong>: Projeto ou observação associada</li>
          </ul>
        ) : (
          <ul style={{ margin: 0, paddingLeft: '16px', listStyleType: 'square' }}>
            <li><strong>DATA DA EMISSÃO</strong>, <strong>MODELO</strong> (HR.MENSAL / HR.EXTRA)</li>
            <li><strong>NOME DA EMPRESA</strong> e <strong>CNPJ</strong> (cadastra cliente automático)</li>
            <li><strong>VALOR DA NOTA</strong>, <strong>IMPOSTO 5%</strong>, <strong>TOT.LIQUIDO</strong> e <strong>NF</strong></li>
          </ul>
        )}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
        <span className="form-label" style={{ fontWeight: 'bold' }}>AÇÃO DE IMPORTAÇÃO:</span>
        <div style={{ display: 'flex', gap: '20px', alignItems: 'center', paddingLeft: '4px' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11px', cursor: 'pointer' }}>
            <input type="radio" name="importMode" value="merge" checked={excelImportMode === 'merge'} onChange={() => { setExcelImportMode('merge'); writeUiState(UI_KEYS.excelImportMode, 'merge'); }} style={{ margin: 0, cursor: 'pointer' }} />
            Mesclar (pula duplicados exatos)
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11px', cursor: 'pointer' }}>
            <input type="radio" name="importMode" value="overwrite" checked={excelImportMode === 'overwrite'} onChange={() => { setExcelImportMode('overwrite'); writeUiState(UI_KEYS.excelImportMode, 'overwrite'); }} style={{ margin: 0, cursor: 'pointer' }} />
            Sobrescrever todas existentes
          </label>
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
        <span className="form-label" style={{ fontWeight: 'bold' }}>SELECIONAR PLANILHA:</span>
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          <button type="button" onClick={() => xlsxInputRef.current?.click()} disabled={excelLoading} className="btn" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', minWidth: '120px' }}>
            <Upload size={14} /> Escolher Arquivo
          </button>
          <span style={{ fontSize: '11px', color: excelFile ? '#000' : '#888', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '260px' }}>
            {excelFile ? excelFile.name : 'Nenhum arquivo selecionado'}
          </span>
          <input type="file" ref={xlsxInputRef} onChange={handleExcelFileChange} accept=".xlsx,.xls" style={{ display: 'none' }} />
        </div>
      </div>

      {excelSummary && (
        <div className="win-inset" style={{ backgroundColor: '#ffffe1', border: '1px solid #808000', padding: '8px 12px', fontSize: '11px', lineHeight: '14px', color: '#000', whiteSpace: 'pre-wrap' }}>
          {excelSummary}
        </div>
      )}

      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '8px' }}>
        <button type="button" onClick={handleConfirmExcelImport} disabled={excelLoading || !parsedExcelActivities || parsedExcelActivities.length === 0} className="btn" style={{ fontWeight: 'bold', minWidth: '80px' }}>
          {excelLoading ? 'Processando...' : 'Importar'}
        </button>
        <button type="button" className="btn" disabled={excelLoading} onClick={resetAndClose} style={{ minWidth: '80px' }}>
          Cancelar
        </button>
      </div>
    </div>
  );
};
