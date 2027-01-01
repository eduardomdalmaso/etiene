// Time calculation utility for TrackTempo
import { getHolidays, getSetting } from './database';

// Normalize typed dates (YYYY-MM-DD, YYYY-M-D, YYYY/MM/DD, DD/MM/YYYY, DD-MM-YYYY) to YYYY-MM-DD
export const normalizeDateInput = (val: string): string | null => {
  if (!val) return null;
  const trimmed = val.trim().split(/[T\s]/)[0];
  if (!trimmed) return null;

  let year: number;
  let month: number;
  let day: number;

  let match = trimmed.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (match) {
    year = parseInt(match[1], 10);
    month = parseInt(match[2], 10);
    day = parseInt(match[3], 10);
  } else {
    match = trimmed.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
    if (!match) return null;
    day = parseInt(match[1], 10);
    month = parseInt(match[2], 10);
    year = parseInt(match[3], 10);
  }

  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const check = new Date(year, month - 1, day);
  if (check.getFullYear() !== year || check.getMonth() !== month - 1 || check.getDate() !== day) {
    return null;
  }

  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
};

// Check if a given date is a holiday or a weekend
export const isHolidayOrWeekend = (dateStr: string): boolean => {
  if (!dateStr) return false;

  const normalizedDate = normalizeDateInput(dateStr) || dateStr.trim();
  const dateObj = new Date(normalizedDate + 'T12:00:00'); // Use midday to avoid timezone shifts
  const dayOfWeek = dateObj.getDay(); // 0 = Sunday, 6 = Saturday
  
  if (dayOfWeek === 0 || dayOfWeek === 6) {
    return true;
  }
  
  // Check holidays from database
  try {
    const holidays = getHolidays();
    return holidays.some(h => {
      const holDate = normalizeDateInput(h.date) || h.date.trim();
      return holDate === normalizedDate;
    });
  } catch (e) {
    console.error('Error reading holidays', e);
  }
  
  return false;
};

// Helper to get workday limit in hours for a given date
export const getWorkdayLimit = (dateStr: string): number => {
  if (!dateStr) return 8.0; // fallback
  
  if (isHolidayOrWeekend(dateStr)) {
    return 0;
  }

  const normalizedDate = normalizeDateInput(dateStr) || dateStr.trim();
  const dateObj = new Date(normalizedDate + 'T12:00:00'); // Use midday to avoid timezone shifts
  const dayOfWeek = dateObj.getDay(); // 0 = Sunday, 1 = Monday, ..., 5 = Friday, 6 = Saturday

  // Read configurable values from database
  const limitMonThu = Number(getSetting('workdayHoursMonThu', '9'));
  const limitFri = Number(getSetting('workdayHoursFri', '8'));

  // Monday (1) to Thursday (4)
  if (dayOfWeek >= 1 && dayOfWeek <= 4) {
    return limitMonThu;
  }
  
  // Friday (5)
  if (dayOfWeek === 5) {
    return limitFri;
  }
  
  return 8.0; // fallback
};

// Helper to convert "HH:MM" string to minutes from start of day
const timeToMinutes = (tStr: string): number => {
  const parts = tStr.split(':');
  if (parts.length === 2) {
    const h = parseInt(parts[0], 10);
    const m = parseInt(parts[1], 10);
    if (!isNaN(h) && !isNaN(m)) {
      return h * 60 + m;
    }
  }
  return 0;
};

// Helper to convert minutes to "HH:MM" string
export const minutesToTimeStr = (totalMinutes: number): string => {
  if (totalMinutes <= 0) return '00:00';
  const h = Math.floor(totalMinutes / 60);
  const m = Math.round(totalMinutes % 60);
  return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
};

// Compute total hours, normal hours, HE 60% and HE 100%
export const calculateHours = (
  dateStr: string,
  startTime: string,
  endTime: string,
  workdayLimit?: number
): {
  totalMinutes: number;
  he60Minutes: number;
  he100Minutes: number;
} => {
  if (!startTime || !endTime) {
    return { totalMinutes: 0, he60Minutes: 0, he100Minutes: 0 };
  }

  let startMin = timeToMinutes(startTime);
  let endMin = timeToMinutes(endTime);

  // Handle cross-day boundary (e.g., 22:00 to 06:00)
  let span = endMin - startMin;
  if (span < 0) {
    span += 24 * 60; // Add 24 hours in minutes
  }

  // Deduct 1 hour (60 minutes) for lunch interval if span > 6 hours
  let totalMinutes = span;
  if (span > 6 * 60) {
    totalMinutes -= 60;
  }

  const isWeekendOrHolidayDay = isHolidayOrWeekend(dateStr);

  let he60Minutes = 0;
  let he100Minutes = 0;

  if (isWeekendOrHolidayDay) {
    // Weekend/Holiday: all hours worked are HE 100%
    he100Minutes = totalMinutes;
  } else {
    // Weekday: hours exceeding daily limit are HE 60%
    const limit = workdayLimit !== undefined ? workdayLimit : getWorkdayLimit(dateStr);
    const limitMinutes = limit * 60;
    if (totalMinutes > limitMinutes) {
      he60Minutes = totalMinutes - limitMinutes;
    }
  }

  return {
    totalMinutes,
    he60Minutes,
    he100Minutes
  };
};

export const formatTimeInput = (val: string): string => {
  const clean = val.replace(/[^0-9:]/g, '');
  if (!clean) return '00:00';
  
  let hours = '00';
  let minutes = '00';
  
  if (clean.includes(':')) {
    const parts = clean.split(':');
    hours = parts[0] || '00';
    minutes = parts[1] || '00';
    if (minutes.length === 1) {
      minutes = minutes + '0';
    }
  } else {
    if (clean.length === 1 || clean.length === 2) {
      hours = clean;
      minutes = '00';
    } else if (clean.length === 3) {
      hours = clean.slice(0, 1);
      minutes = clean.slice(1);
    } else if (clean.length >= 4) {
      hours = clean.slice(0, 2);
      minutes = clean.slice(2, 4);
    }
  }
  
  let hNum = parseInt(hours, 10);
  let mNum = parseInt(minutes, 10);
  
  if (isNaN(hNum)) hNum = 0;
  if (isNaN(mNum)) mNum = 0;
  
  hNum = Math.max(0, Math.min(23, hNum));
  mNum = Math.max(0, Math.min(59, mNum));
  
  const hStr = hNum.toString().padStart(2, '0');
  const mStr = mNum.toString().padStart(2, '0');
  
  return `${hStr}:${mStr}`;
};
