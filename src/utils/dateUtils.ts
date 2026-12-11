export function toISODate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function isValidISODate(iso: unknown): iso is string {
  if (typeof iso !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  const [y, m, d] = iso.split('-').map(Number);
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) return false;
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(y, m - 1, d, 12, 0, 0, 0);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

export function sanitizeISODate(iso: unknown, fallback?: string): string {
  if (isValidISODate(iso)) return iso;
  if (fallback && isValidISODate(fallback)) return fallback;
  return toISODate(new Date());
}

export function parseISODate(iso: string): Date {
  if (!isValidISODate(iso)) {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0, 0);
  }
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d, 12, 0, 0, 0);
}

export function formatGermanDate(iso: string): string {
  if (!isValidISODate(iso)) return typeof iso === 'string' ? iso : '';
  const [y, m, d] = iso.split('-');
  return `${d}.${m}.${y}`;
}

export function formatShortGermanDate(iso: string): string {
  if (!isValidISODate(iso)) return typeof iso === 'string' ? iso : '';
  const [, m, d] = iso.split('-');
  return `${d}.${m}.`;
}

export function addDays(iso: string, delta: number): string {
  const dt = parseISODate(iso);
  dt.setDate(dt.getDate() + (Number.isFinite(delta) ? delta : 0));
  return toISODate(dt);
}

const WEEKDAYS_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const WEEKDAYS_DE = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
const MONTHS_EN = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export function getWeekdayShort(iso: string): { en: string; de: string } {
  const dt = parseISODate(iso);
  const idx = dt.getDay();
  return { en: WEEKDAYS_EN[idx] ?? 'Mon', de: WEEKDAYS_DE[idx] ?? 'Mo' };
}

export function formatMonthYear(year: number, monthZeroIndexed: number): string {
  const safeMonth = Number.isFinite(monthZeroIndexed)
    ? ((monthZeroIndexed % 12) + 12) % 12
    : 0;
  return `${MONTHS_EN[safeMonth] || 'January'} ${year}`;
}

export function formatFullDayHeader(iso: string): string {
  const dt = parseISODate(iso);
  const wd = WEEKDAYS_EN[dt.getDay()] ?? '';
  return wd ? `${wd}, ${formatGermanDate(iso)}` : formatGermanDate(iso);
}

export interface CalculatedAge {
  months: number;
  days: number;
  weeks: number;
  isBeforeBirth: boolean;
  labelEn: string;
  labelDe: string;
  shortLabel: string;
}

export function calculateBabyAge(dobIso: string, targetIso: string): CalculatedAge {
  if (!isValidISODate(dobIso) || !isValidISODate(targetIso)) {
    return {
      months: 0,
      days: 0,
      weeks: 0,
      isBeforeBirth: false,
      labelEn: '0 months',
      labelDe: '0 Monate',
      shortLabel: '0m',
    };
  }

  const [by, bm, bd] = dobIso.split('-').map(Number);
  const [ty, tm, td] = targetIso.split('-').map(Number);

  const dobDate = new Date(by, bm - 1, bd, 12, 0, 0);
  const targetDate = new Date(ty, tm - 1, td, 12, 0, 0);

  if (targetDate.getTime() < dobDate.getTime()) {
    return {
      months: 0,
      days: 0,
      weeks: 0,
      isBeforeBirth: true,
      labelEn: 'Before birth',
      labelDe: 'Vor Geburt',
      shortLabel: '—',
    };
  }

  let months = (ty - by) * 12 + (tm - bm);
  let days = td - bd;

  if (days < 0) {
    months -= 1;
    // Days in the previous month relative to target
    const prevMonthLastDay = new Date(ty, tm - 1, 0).getDate();
    days = prevMonthLastDay - bd + td;
  }

  const totalDays = Math.round((targetDate.getTime() - dobDate.getTime()) / (1000 * 60 * 60 * 24));
  const weeks = Math.floor(totalDays / 7);

  const mWordEn = months === 1 ? 'month' : 'months';
  const dWordEn = days === 1 ? 'day' : 'days';
  const mWordDe = months === 1 ? 'Monat' : 'Monate';
  const dWordDe = days === 1 ? 'Tag' : 'Tage';

  return {
    months,
    days,
    weeks,
    isBeforeBirth: false,
    labelEn: `${months} ${mWordEn}, ${days} ${dWordEn}`,
    labelDe: `${months} ${mWordDe}, ${days} ${dWordDe}`,
    shortLabel: `${months}m ${days}d`,
  };
}

export function getWeekDates(anchorIso: string): string[] {
  const dt = parseISODate(anchorIso);
  const day = dt.getDay(); // 0=Sun, 1=Mon...
  const diffToMon = day === 0 ? -6 : 1 - day;
  const monday = addDays(anchorIso, diffToMon);
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

export function getMonthGrid(year: number, monthZeroIndexed: number): { iso: string; inMonth: boolean }[] {
  const firstOfMonth = new Date(year, monthZeroIndexed, 1, 12, 0, 0);
  const firstIso = toISODate(firstOfMonth);
  const firstDayOfWeek = firstOfMonth.getDay(); // 0=Sun
  const leadDays = firstDayOfWeek === 0 ? 6 : firstDayOfWeek - 1;
  const startIso = addDays(firstIso, -leadDays);

  const daysInMonth = new Date(year, monthZeroIndexed + 1, 0).getDate();
  const totalCells = Math.ceil((leadDays + daysInMonth) / 7) * 7;

  return Array.from({ length: totalCells }, (_, i) => {
    const iso = addDays(startIso, i);
    const [, m] = iso.split('-').map(Number);
    return {
      iso,
      inMonth: m === monthZeroIndexed + 1,
    };
  });
}

export function getMonthDates(year: number, monthZeroIndexed: number): string[] {
  const daysInMonth = new Date(year, monthZeroIndexed + 1, 0).getDate();
  return Array.from({ length: daysInMonth }, (_, i) => {
    const dt = new Date(year, monthZeroIndexed, i + 1, 12, 0, 0);
    return toISODate(dt);
  });
}
