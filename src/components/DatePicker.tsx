import React, { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { Calendar } from 'lucide-react';
import { normalizeDateInput } from '../utils/timeCalc';
import { isoToBr, maskBrDate, parseIsoDate } from '../utils/dateMask';

interface DatePickerProps {
  value: string; // Formato: YYYY-MM-DD
  onChange: (value: string) => void;
  required?: boolean;
}

const MONTHS = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
];

export const DatePicker: React.FC<DatePickerProps> = ({ value, onChange, required = false }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [displayValue, setDisplayValue] = useState(() => isoToBr(value));
  const [popupPos, setPopupPos] = useState<{ top: number; left: number }>({ top: 0, left: 0 });
  const containerRef = useRef<HTMLDivElement>(null);
  const popupRef = useRef<HTMLDivElement>(null);

  const currentDate = parseIsoDate(value);
  const [viewYear, setViewYear] = useState(currentDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(currentDate.getMonth());

  const updatePopupPos = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const popupH = 225;
    const popupW = 220;
    const spaceBelow = window.innerHeight - rect.bottom;
    const top = spaceBelow >= popupH || rect.top < popupH ? rect.bottom + 4 : Math.max(8, rect.top - popupH - 4);
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - popupW - 8));
    setPopupPos({ top, left });
  }, []);

  useEffect(() => {
    setDisplayValue(isoToBr(value));
    const d = parseIsoDate(value);
    setViewYear(d.getFullYear());
    setViewMonth(d.getMonth());
  }, [value]);

  useEffect(() => {
    if (!isOpen) return;
    updatePopupPos();
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (containerRef.current?.contains(target) || popupRef.current?.contains(target)) return;
      setIsOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('resize', updatePopupPos);
    window.addEventListener('scroll', updatePopupPos, true);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('resize', updatePopupPos);
      window.removeEventListener('scroll', updatePopupPos, true);
    };
  }, [isOpen, updatePopupPos]);

  // Auxiliares para o grid de dias
  const getDaysInMonth = (year: number, month: number) => {
    return new Date(year, month + 1, 0).getDate();
  };

  const getFirstDayOfMonth = (year: number, month: number) => {
    return new Date(year, month, 1).getDay(); // 0 = Domingo, 1 = Segunda...
  };

  const daysInMonth = getDaysInMonth(viewYear, viewMonth);
  const firstDay = getFirstDayOfMonth(viewYear, viewMonth);

  // Cria a lista de dias para renderizar
  const daysArray: (number | null)[] = [];
  for (let i = 0; i < firstDay; i++) {
    daysArray.push(null); // Preenchimento antes do dia 1
  }
  for (let i = 1; i <= daysInMonth; i++) {
    daysArray.push(i);
  }

  // Gera anos para o seletor (ex: de 2020 a 2035)
  const yearsArray: number[] = [];
  const startYear = Math.min(viewYear - 5, 2020);
  const endYear = Math.max(viewYear + 10, 2035);
  for (let y = startYear; y <= endYear; y++) {
    yearsArray.push(y);
  }

  const handleSelectDay = (day: number) => {
    const formatNumber = (num: number) => num.toString().padStart(2, '0');
    const selectedDateStr = `${viewYear}-${formatNumber(viewMonth + 1)}-${formatNumber(day)}`;
    onChange(selectedDateStr);
    setIsOpen(false);
  };

  const handleSelectToday = () => {
    const today = new Date();
    const formatNumber = (num: number) => num.toString().padStart(2, '0');
    const todayStr = `${today.getFullYear()}-${formatNumber(today.getMonth() + 1)}-${formatNumber(today.getDate())}`;
    onChange(todayStr);
    setViewYear(today.getFullYear());
    setViewMonth(today.getMonth());
    setIsOpen(false);
  };

  const isSelected = (day: number) => {
    return (
      currentDate.getDate() === day &&
      currentDate.getMonth() === viewMonth &&
      currentDate.getFullYear() === viewYear
    );
  };

  return (
    <div ref={containerRef} style={{ position: 'relative', display: 'flex', width: '100%' }}>
      <input
        type="text"
        inputMode="numeric"
        className="form-input"
        placeholder="DD/MM/AAAA"
        maxLength={10}
        value={displayValue}
        onChange={(e) => {
          const masked = maskBrDate(e.target.value);
          setDisplayValue(masked);
          if (masked === '') {
            onChange('');
          } else if (masked.length === 10) {
            const norm = normalizeDateInput(masked);
            if (norm) onChange(norm);
          }
        }}
        onBlur={(e) => {
          const raw = e.target.value.trim();
          if (!raw) {
            setDisplayValue('');
            onChange('');
            return;
          }
          const normalized = normalizeDateInput(raw);
          if (normalized) {
            setDisplayValue(isoToBr(normalized));
            if (normalized !== value) onChange(normalized);
          } else {
            setDisplayValue(isoToBr(value));
          }
        }}
        required={required}
        style={{ flex: 1, paddingRight: '32px' }}
      />
      <button
        type="button"
        className="btn"
        onClick={() => setIsOpen(!isOpen)}
        style={{
          position: 'absolute', right: '2px', top: '2px', bottom: '2px',
          height: 'calc(100% - 4px)', width: '24px', padding: 0,
          display: 'flex', justifyContent: 'center', alignItems: 'center',
          boxShadow: 'none', border: '1px solid',
          borderColor: 'var(--win-highlight) var(--win-shadow-light) var(--win-shadow-light) var(--win-highlight)',
        }}
      >
        <Calendar size={12} />
      </button>

      {isOpen && createPortal(
        <div
          ref={popupRef}
          className="win-window"
          style={{
            position: 'fixed',
            top: popupPos.top,
            left: popupPos.left,
            zIndex: 10100,
            width: '220px',
            boxShadow: '2px 2px 8px rgba(0,0,0,0.35)',
            padding: '4px'
          }}
        >
          {/* Header de seleção rápida */}
          <div style={{ display: 'flex', gap: '4px', marginBottom: '6px' }}>
            <select
              className="form-input"
              value={viewMonth}
              onChange={(e) => setViewMonth(parseInt(e.target.value, 10))}
              style={{ flex: 2, padding: '2px' }}
            >
              {MONTHS.map((m, idx) => (
                <option key={idx} value={idx}>{m}</option>
              ))}
            </select>
            <select
              className="form-input"
              value={viewYear}
              onChange={(e) => setViewYear(parseInt(e.target.value, 10))}
              style={{ flex: 1, padding: '2px' }}
            >
              {yearsArray.map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
          </div>

          {/* Grid do Calendário */}
          <div className="win-inset" style={{ padding: '2px', background: '#fff', overflow: 'hidden' }}>
            {/* Dias da semana */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', textAlign: 'center', fontWeight: 'bold', fontSize: '9px', marginBottom: '4px', borderBottom: '1px solid #ccc' }}>
              {['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map((d, i) => (
                <span key={i} style={{ color: i === 0 ? 'red' : 'black', padding: '2px 0' }}>{d}</span>
              ))}
            </div>

            {/* Dias do mês */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '1px', fontSize: '10px' }}>
              {daysArray.map((day, idx) => {
                if (day === null) {
                  return <div key={idx} style={{ height: '20px' }} />;
                }
                const active = isSelected(day);
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleSelectDay(day)}
                    style={{
                      height: '20px',
                      background: active ? 'var(--win-select-bg)' : 'transparent',
                      color: active ? 'var(--win-select-fg)' : 'black',
                      border: active ? '1px dotted rgba(255,255,255,0.8)' : '1px solid transparent',
                      cursor: 'pointer',
                      display: 'flex',
                      justifyContent: 'center',
                      alignItems: 'center',
                      outline: 'none',
                      fontWeight: active ? 'bold' : 'normal',
                      padding: 0,
                    }}
                    onMouseOver={(e) => {
                      if (!active) {
                        e.currentTarget.style.backgroundColor = '#e0e0e0';
                        e.currentTarget.style.border = '1px solid #808080';
                      }
                    }}
                    onMouseOut={(e) => {
                      if (!active) {
                        e.currentTarget.style.backgroundColor = 'transparent';
                        e.currentTarget.style.border = '1px solid transparent';
                      }
                    }}
                  >
                    {day}
                  </button>
                );
              })}
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'center', marginTop: '6px', paddingTop: '4px', borderTop: '1px solid var(--win-shadow-light)' }}>
            <button type="button" className="btn" onClick={handleSelectToday} style={{ width: '100%', fontSize: '10px', padding: '2px 6px' }}>Hoje</button>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};
