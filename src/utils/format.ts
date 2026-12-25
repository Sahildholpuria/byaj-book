import { DayCountRule, InterestType, RateUnit } from '../types';

const MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

/**
 * Generates a lightweight unique ID that works identically on Android, iOS, and Web
 * without needing native crypto modules.
 */
export function createId(prefix = 'id'): string {
  const rand = Math.random().toString(36).slice(2, 10);
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}_${rand}`;
}

/**
 * Returns today's local date as YYYY-MM-DD.
 */
export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Parses YYYY-MM-DD strictly into { year, month (1-12), day (1-31) } or null.
 */
export function parseISODate(dateStr: string): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

/**
 * Formats YYYY-MM-DD as "25 Dec 2026".
 */
export function formatDisplayDate(dateStr?: string): string {
  if (!dateStr) return '—';
  const parsed = parseISODate(dateStr);
  if (!parsed) return dateStr;
  return `${parsed.day} ${MONTH_NAMES[parsed.month - 1]} ${parsed.year}`;
}

/**
 * Adds months to a YYYY-MM-DD string, clamping day to end of month when needed.
 */
export function addMonthsISO(dateStr: string, monthsToAdd: number): string {
  const parsed = parseISODate(dateStr);
  if (!parsed) return dateStr;
  const totalMonths = parsed.year * 12 + (parsed.month - 1) + monthsToAdd;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonth = (totalMonths % 12) + 1;
  const daysInTargetMonth = new Date(Date.UTC(targetYear, targetMonth, 0)).getUTCDate();
  const targetDay = Math.min(parsed.day, daysInTargetMonth);
  return `${targetYear}-${String(targetMonth).padStart(2, '0')}-${String(targetDay).padStart(2, '0')}`;
}

/**
 * Formats a numeric rupee amount using Indian digit grouping (e.g., ₹1,25,000 or ₹1,25,000.50).
 */
export function formatINRFromRupees(
  amountRupees: number,
  options?: { decimals?: number; showSign?: boolean }
): string {
  const isNegative = amountRupees < 0;
  const abs = Math.abs(amountRupees);
  const decimals = options?.decimals ?? (Math.abs(abs - Math.round(abs)) < 0.005 ? 0 : 2);
  const fixed = abs.toFixed(decimals);
  const [intPart, fracPart] = fixed.split('.');

  let grouped = intPart;
  if (intPart.length > 3) {
    const lastThree = intPart.slice(-3);
    const rest = intPart.slice(0, -3);
    grouped = rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',') + ',' + lastThree;
  }

  const sign = isNegative ? '-' : options?.showSign && abs > 0 ? '+' : '';
  return `${sign}₹${grouped}${fracPart ? `.${fracPart}` : ''}`;
}

/**
 * Formats integer paise into Indian Rupees string (e.g., 10000000 -> "₹1,00,000").
 */
export function formatINR(
  paise: number,
  options?: { forceDecimals?: boolean; showSign?: boolean }
): string {
  const rupees = paise / 100;
  const hasPaise = Math.abs(paise % 100) !== 0;
  return formatINRFromRupees(rupees, {
    decimals: options?.forceDecimals || hasPaise ? 2 : 0,
    showSign: options?.showSign,
  });
}

/**
 * Converts user-entered rupee string (with optional commas/₹/spaces) to integer paise.
 * Returns NaN if invalid.
 */
export function parseRupeesToPaise(input: string): number {
  const cleaned = input.replace(/[₹,\s]/g, '');
  if (!cleaned || !/^\d+(\.\d{0,2})?$/.test(cleaned)) {
    return NaN;
  }
  const value = Number(cleaned);
  if (!Number.isFinite(value)) return NaN;
  return Math.round(value * 100);
}

/**
 * Converts integer paise to plain editable string (e.g. 5000000 -> "50000").
 */
export function paiseToInputString(paise: number): string {
  if (paise % 100 === 0) return String(paise / 100);
  return (paise / 100).toFixed(2);
}

export function formatRateLabel(rate: number, rateUnit: RateUnit): string {
  const formattedRate = Number.isInteger(rate) ? String(rate) : String(Number(rate.toFixed(2)));
  switch (rateUnit) {
    case 'PER_100_MONTH':
      return `₹${formattedRate} / ₹100 / mo`;
    case 'PER_MONTH':
      return `${formattedRate}% / mo`;
    case 'PER_YEAR':
      return `${formattedRate}% / yr`;
  }
}

export function formatInterestTypeLabel(type: InterestType): string {
  switch (type) {
    case 'SIMPLE':
      return 'Simple';
    case 'COMPOUND_YEARLY':
      return 'Compound (Yearly)';
    case 'COMPOUND_MONTHLY':
      return 'Compound (Monthly)';
  }
}

export function formatDayCountLabel(rule: DayCountRule): string {
  return rule === 'MONTH_30_DAYS' ? '30-day month' : 'Actual days';
}

export function formatDuration(months: number, days: number): string {
  const parts: string[] = [];
  const years = Math.floor(months / 12);
  const remMonths = months % 12;

  if (years > 0) parts.push(`${years} yr${years > 1 ? 's' : ''}`);
  if (remMonths > 0) parts.push(`${remMonths} mo${remMonths > 1 ? 's' : ''}`);
  if (days > 0 || parts.length === 0) parts.push(`${days} day${days === 1 ? '' : 's'}`);
  return parts.join(' ');
}
