import React, { useState } from 'react';
import { Download, Maximize2, Minimize2, Printer, X } from 'lucide-react';

export interface EnrichedReportActivity {
  id: number;
  date: string;
  description: string;
  startTime: string;
  endTime: string;
  observation: string;
  totalHours: string;
  he60: string;
  he100: string;
}

interface ReportPrintPreviewModalProps {
  periodTitle: string;
  periodMetadataLabel: string;
  collaborator: string;
  role: string;
  client: string;
  filtered: EnrichedReportActivity[];
  uniqueDays: number;
  sumTotalHours: number;
  sumHe60: number;
  sumHe100: number;
  isExporting: boolean;
  formatDateWithWeekday: (dateStr: string) => string;
  onExportPDF: () => void;
  onClose: () => void;
}

export const ReportPrintPreviewModal: React.FC<ReportPrintPreviewModalProps> = ({
  periodTitle,
  periodMetadataLabel,
  collaborator,
  role,
  client,
  filtered,
  uniqueDays,
  sumTotalHours,
  sumHe60,
  sumHe100,
  isExporting,
  formatDateWithWeekday,
  onExportPDF,
  onClose,
}) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const isCompact = filtered.length > 15;
  const thStyle: React.CSSProperties = {
    border: '1px solid #000',
    padding: isCompact ? '3px 2px' : '6px',
    fontWeight: 'bold',
    fontSize: isCompact ? '8.5px' : '10px',
  };
  const tdStyle: React.CSSProperties = {
    border: '1px solid #000',
    padding: isCompact ? '2px 3px' : '5px',
    fontSize: isCompact ? '8px' : '9px',
  };

  return (
    <div className="print-modal-overlay" style={{
      position: 'fixed',
      top: 0,
      left: 0,
      width: '100vw',
      height: '100vh',
      backgroundColor: 'rgba(0,0,0,0.5)',
      zIndex: 99999,
      display: 'flex',
      justifyContent: 'center',
      alignItems: 'center',
      padding: '20px',
    }}>
      <div className="print-modal-window win-window" style={{ width: isExpanded ? '96vw' : '850px', height: isExpanded ? '94vh' : '90%', maxWidth: '98vw', maxHeight: '96vh', display: 'flex', flexDirection: 'column' }}>
        <div className="win-titlebar">
          <span className="win-titlebar-text">
            <Printer size={12} style={{ marginRight: '4px' }} />
            Visualização de Impressão - Relatório {periodTitle}
          </span>
          <div className="win-titlebar-controls">
            <button type="button" className="win-titlebar-btn" onClick={() => setIsExpanded(prev => !prev)} title={isExpanded ? 'Restaurar' : 'Maximizar'}>
              {isExpanded ? <Minimize2 size={10} /> : <Maximize2 size={10} />}
            </button>
            <button className="win-titlebar-btn" style={{ fontWeight: 800 }} onClick={onClose}>X</button>
          </div>
        </div>

        <div className="print-modal-toolbar" style={{ display: 'flex', gap: '8px', padding: '6px', borderBottom: '2px solid var(--win-shadow-light)', background: 'var(--win-face)' }}>
          <button className="btn" onClick={onExportPDF} disabled={isExporting}>
            <Download size={14} /> {isExporting ? 'Gerando...' : 'Confirmar e Salvar PDF'}
          </button>
          <button className="btn" onClick={onClose}>
            <X size={14} /> Fechar
          </button>
        </div>

        <div className="print-modal-viewport win-inset" style={{ backgroundColor: '#525659', display: 'flex', justifyContent: 'center', padding: '20px', overflowY: 'auto', flex: 1 }}>
          <div className="print-sheet" style={{
            backgroundColor: 'white',
            color: 'black',
            width: '100%',
            maxWidth: '750px',
            minHeight: '1050px',
            padding: isCompact ? '15px' : '40px',
            display: 'flex',
            flexDirection: 'column',
            gap: isCompact ? '8px' : '24px',
            fontFamily: 'Arial, sans-serif',
          }}>
            <div style={{ textAlign: 'center', borderBottom: '2px double #000', paddingBottom: isCompact ? '4px' : '12px' }}>
              <h1 style={{ fontSize: isCompact ? '14px' : '18px', fontWeight: 'bold', textTransform: 'uppercase', letterSpacing: '1px', margin: '0 0 2px 0' }}>
                Controle de Atividades - Técnicos
              </h1>
              <span style={{ fontSize: '9px', color: '#666' }}>Sistema TempoTrack • Relatório Oficial de Prestação de Serviços</span>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: isCompact ? '4px' : '12px', fontSize: isCompact ? '9.5px' : '11px', border: '1px solid #000', padding: isCompact ? '6px' : '12px', backgroundColor: '#f9f9f9' }}>
              <div>
                <strong>COLABORADOR:</strong> {collaborator}<br />
                <strong>FUNÇÃO:</strong> {role}<br />
                <strong>CLIENTE:</strong> {client}
              </div>
              <div>
                <strong>PERÍODO:</strong> {periodMetadataLabel}<br />
                <strong>EMISSÃO:</strong> {new Date().toLocaleDateString('pt-BR')}<br />
                <strong>STATUS DO RELATÓRIO:</strong> CONSOLIDADO
              </div>
            </div>

            <div style={{ flex: 1 }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', border: '1px solid #000', fontSize: isCompact ? '8.5px' : '10px' }}>
                <thead>
                  <tr style={{ backgroundColor: '#eaeaea' }}>
                    <th style={{ ...thStyle, width: isCompact ? '60px' : '70px', textAlign: 'center' }}>Dia</th>
                    <th style={{ ...thStyle, width: isCompact ? '40px' : '50px', textAlign: 'center' }}>Início</th>
                    <th style={{ ...thStyle, width: isCompact ? '40px' : '50px', textAlign: 'center' }}>Término</th>
                    <th style={{ ...thStyle, width: isCompact ? '50px' : '65px', textAlign: 'center' }}>Tot. Hrs</th>
                    <th style={{ ...thStyle, width: isCompact ? '45px' : '55px', textAlign: 'center' }}>HE 60%</th>
                    <th style={{ ...thStyle, width: isCompact ? '45px' : '55px', textAlign: 'center' }}>HE 100%</th>
                    <th style={thStyle}>Descrição das Atividades Realizadas</th>
                    <th style={{ ...thStyle, width: isCompact ? '80px' : '100px' }}>Observação</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((act, i) => (
                    <tr key={i}>
                      <td style={{ ...tdStyle, textAlign: 'center' }}>{formatDateWithWeekday(act.date)}</td>
                      <td style={{ ...tdStyle, textAlign: 'center' }}>{act.startTime}</td>
                      <td style={{ ...tdStyle, textAlign: 'center' }}>{act.endTime}</td>
                      <td style={{ ...tdStyle, textAlign: 'center', fontWeight: 'bold' }}>{act.totalHours}</td>
                      <td style={{ ...tdStyle, textAlign: 'center' }}>{act.he60 || '-'}</td>
                      <td style={{ ...tdStyle, textAlign: 'center' }}>{act.he100 || '-'}</td>
                      <td style={{ ...tdStyle, lineHeight: 1.1 }}>{act.description}</td>
                      <td style={{ ...tdStyle, fontStyle: 'italic', lineHeight: 1.1 }}>{act.observation || '-'}</td>
                    </tr>
                  ))}
                  {filtered.length === 0 && (
                    <tr>
                      <td colSpan={8} style={{ border: '1px solid #000', padding: '20px', textAlign: 'center', color: '#666' }}>
                        Nenhuma atividade registrada para este período.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <div style={{ border: '1px solid #000', padding: isCompact ? '6px 10px' : '12px', backgroundColor: '#f5f5f5', display: 'flex', justifyContent: 'space-between', fontSize: isCompact ? '9.5px' : '11px' }}>
              <div><strong>Total de Dias Úteis:</strong> {uniqueDays} dias ativos</div>
              <div style={{ display: 'flex', gap: '20px' }}>
                <span><strong>Total Horas:</strong> {sumTotalHours.toFixed(1)}h</span>
                <span><strong>HE 60%:</strong> {sumHe60.toFixed(1)}h</span>
                <span><strong>HE 100%:</strong> {sumHe100.toFixed(1)}h</span>
              </div>
            </div>

            <div style={{ marginTop: isCompact ? '30px' : '40px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: isCompact ? '15px' : '40px', textAlign: 'center', fontSize: isCompact ? '9.5px' : '11px' }}>
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: '220px' }}>
                  <div style={{ borderTop: '1px solid #000', width: '100%', marginTop: isCompact ? '25px' : '40px', paddingTop: '6px' }}><strong>{collaborator}</strong></div>
                  <span>{role}</span>
                </div>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: '220px' }}>
                  <div style={{ borderTop: '1px solid #000', width: '100%', marginTop: isCompact ? '25px' : '40px', paddingTop: '6px' }}><strong>RESPONSÁVEL {client}</strong></div>
                  <span>Assinatura e Carimbo</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
