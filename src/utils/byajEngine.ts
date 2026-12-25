import {
  DayCountRule,
  InterestType,
  LedgerTransaction,
  Loan,
  LoanSummary,
  RateUnit,
  TimelineEntry,
} from '../types';
import { getTodayISO, parseISODate } from './format';

/**
 * Normalizes any supported Indian/standard rate unit into:
 * - monthlyRateDecimal (e.g., 0.02 for 2% / month or ₹2 per ₹100 per month)
 * - annualRateDecimal  (e.g., 0.24 for 24% / year)
 */
export function normalizeRate(
  rate: number,
  rateUnit: RateUnit
): { monthlyRate: number; annualRate: number } {
  const safeRate = Math.max(0, Number.isFinite(rate) ? rate : 0);
  switch (rateUnit) {
    case 'PER_100_MONTH':
    case 'PER_MONTH': {
      const monthlyRate = safeRate / 100;
      return { monthlyRate, annualRate: monthlyRate * 12 };
    }
    case 'PER_YEAR': {
      const annualRate = safeRate / 100;
      return { monthlyRate: annualRate / 12, annualRate };
    }
  }
}

/**
 * Exact UTC day difference between two YYYY-MM-DD dates (end - start).
 */
export function diffActualDays(startDate: string, endDate: string): number {
  const s = parseISODate(startDate);
  const e = parseISODate(endDate);
  if (!s || !e) return 0;
  const startMs = Date.UTC(s.year, s.month - 1, s.day);
  const endMs = Date.UTC(e.year, e.month - 1, e.day);
  const days = Math.round((endMs - startMs) / 86_400_000);
  return Math.max(0, days);
}

/**
 * Traditional Indian 30/360-style elapsed months and days between two dates.
 * Example: 01 Jan 2025 -> 01 Jan 2026 = 12 months, 0 days.
 * Example: 10 Jan 2025 -> 25 Feb 2025 = 1 month, 15 days.
 */
export function diffMonthsAndDays30(
  startDate: string,
  endDate: string
): { months: number; days: number; totalDays30: number } {
  const s = parseISODate(startDate);
  const e = parseISODate(endDate);
  if (!s || !e) return { months: 0, days: 0, totalDays30: 0 };

  const startMs = Date.UTC(s.year, s.month - 1, s.day);
  const endMs = Date.UTC(e.year, e.month - 1, e.day);
  if (endMs <= startMs) return { months: 0, days: 0, totalDays30: 0 };

  let yearDiff = e.year - s.year;
  let monthDiff = e.month - s.month;
  let dayDiff = e.day - s.day;

  if (dayDiff < 0) {
    monthDiff -= 1;
    dayDiff += 30;
  }
  if (monthDiff < 0) {
    yearDiff -= 1;
    monthDiff += 12;
  }

  const months = Math.max(0, yearDiff * 12 + monthDiff);
  const days = Math.max(0, Math.min(29, dayDiff));
  // If both are exact day-difference >= 1 and 30/360 dayDiff collapsed (e.g. 30 Jan -> 31 Jan)
  if (months === 0 && days === 0 && endMs > startMs) {
    const actual = Math.round((endMs - startMs) / 86_400_000);
    return { months: 0, days: actual, totalDays30: actual };
  }
  return { months, days, totalDays30: months * 30 + days };
}

/**
 * Calculates calendar-accurate elapsed months & remainder days for display.
 */
export function getElapsedDuration(
  startDate: string,
  endDate: string,
  rule: DayCountRule
): { months: number; days: number; totalDays: number } {
  const actualDays = diffActualDays(startDate, endDate);
  if (rule === 'MONTH_30_DAYS') {
    const m30 = diffMonthsAndDays30(startDate, endDate);
    return { months: m30.months, days: m30.days, totalDays: m30.totalDays30 };
  }
  const s = parseISODate(startDate);
  const e = parseISODate(endDate);
  if (!s || !e || actualDays === 0) return { months: 0, days: 0, totalDays: 0 };

  let months = (e.year - s.year) * 12 + (e.month - s.month);
  let anchorYear = s.year + Math.floor((s.month - 1 + months) / 12);
  let anchorMonth = ((s.month - 1 + months) % 12) + 1;
  let maxDayInAnchor = new Date(Date.UTC(anchorYear, anchorMonth, 0)).getUTCDate();
  let anchorDay = Math.min(s.day, maxDayInAnchor);
  let anchorMs = Date.UTC(anchorYear, anchorMonth - 1, anchorDay);
  const endMs = Date.UTC(e.year, e.month - 1, e.day);

  if (anchorMs > endMs) {
    months -= 1;
    anchorYear = s.year + Math.floor((s.month - 1 + months) / 12);
    anchorMonth = ((s.month - 1 + months) % 12) + 1;
    maxDayInAnchor = new Date(Date.UTC(anchorYear, anchorMonth, 0)).getUTCDate();
    anchorDay = Math.min(s.day, maxDayInAnchor);
    anchorMs = Date.UTC(anchorYear, anchorMonth - 1, anchorDay);
  }
  const remDays = Math.max(0, Math.round((endMs - anchorMs) / 86_400_000));
  return { months: Math.max(0, months), days: remDays, totalDays: actualDays };
}

/**
 * Pure interest accrual over a single segment [fromDate, toDate] on a fixed principal (in paise).
 * For compound interest across a loan with mid-period principal events, we compound
 * on the active principal + unpaid accrued interest within the loan calculation loop.
 */
function calculateSegmentInterestFloat(
  interestBearingPrincipalPaise: number,
  fromDate: string,
  toDate: string,
  rate: number,
  rateUnit: RateUnit,
  interestType: InterestType,
  dayCountRule: DayCountRule
): number {
  if (interestBearingPrincipalPaise <= 0 || rate <= 0) return 0;

  const { monthlyRate, annualRate } = normalizeRate(rate, rateUnit);

  let equivalentMonths = 0;
  let equivalentYears = 0;

  if (dayCountRule === 'MONTH_30_DAYS') {
    const { totalDays30 } = diffMonthsAndDays30(fromDate, toDate);
    if (totalDays30 <= 0) return 0;
    equivalentMonths = totalDays30 / 30;
    equivalentYears = totalDays30 / 360;
  } else {
    const actualDays = diffActualDays(fromDate, toDate);
    if (actualDays <= 0) return 0;
    equivalentYears = actualDays / 365;
    equivalentMonths = equivalentYears * 12;
  }

  switch (interestType) {
    case 'SIMPLE': {
      return interestBearingPrincipalPaise * monthlyRate * equivalentMonths;
    }
    case 'COMPOUND_MONTHLY': {
      const fullMonths = Math.floor(equivalentMonths);
      const fracMonth = equivalentMonths - fullMonths;
      const afterFull = interestBearingPrincipalPaise * Math.pow(1 + monthlyRate, fullMonths);
      const afterFrac = afterFull * (1 + monthlyRate * fracMonth);
      return afterFrac - interestBearingPrincipalPaise;
    }
    case 'COMPOUND_YEARLY': {
      const fullYears = Math.floor(equivalentYears);
      const fracYear = equivalentYears - fullYears;
      const afterFull = interestBearingPrincipalPaise * Math.pow(1 + annualRate, fullYears);
      const afterFrac = afterFull * (1 + annualRate * fracYear);
      return afterFrac - interestBearingPrincipalPaise;
    }
  }
}

/**
 * Convenience helper for the standalone Quick Byaj Calculator.
 */
export function calculateQuickByaj(params: {
  principalPaise: number;
  startDate: string;
  endDate: string;
  interestRate: number;
  rateUnit: RateUnit;
  interestType: InterestType;
  dayCountRule: DayCountRule;
}): {
  principalPaise: number;
  interestPaise: number;
  totalPaise: number;
  months: number;
  days: number;
  totalDays: number;
  monthlyRatePercent: number;
  annualRatePercent: number;
} {
  const {
    principalPaise,
    startDate,
    endDate,
    interestRate,
    rateUnit,
    interestType,
    dayCountRule,
  } = params;
  const interestFloat = calculateSegmentInterestFloat(
    principalPaise,
    startDate,
    endDate,
    interestRate,
    rateUnit,
    interestType,
    dayCountRule
  );
  const interestPaise = Math.max(0, Math.round(interestFloat));
  const duration = getElapsedDuration(startDate, endDate, dayCountRule);
  const { monthlyRate, annualRate } = normalizeRate(interestRate, rateUnit);

  return {
    principalPaise,
    interestPaise,
    totalPaise: principalPaise + interestPaise,
    months: duration.months,
    days: duration.days,
    totalDays: duration.totalDays,
    monthlyRatePercent: Number((monthlyRate * 100).toFixed(4)),
    annualRatePercent: Number((annualRate * 100).toFixed(4)),
  };
}

/**
 * Full event-sourced ledger calculation for a Loan and its chronological transactions.
 * Handles:
 * - TOP_UP: increases active principal on tx.date
 * - PARTIAL_PRINCIPAL: reduces active principal on tx.date
 * - INTEREST_PAYMENT: reduces interest due (never reduces principal)
 * - SETTLEMENT: records final settlement payment & closes balance
 *
 * For Compound Interest with mid-period events, unpaid accrued interest before
 * the event joins the compounding base for the subsequent segment so multi-year
 * ledgers match standard compound math.
 */
export function calculateLoanSummary(
  loan: Loan,
  transactions: LedgerTransaction[],
  asOfDateInput?: string
): LoanSummary {
  const today = asOfDateInput ?? getTodayISO();
  const effectiveAsOf =
    loan.status === 'SETTLED' && loan.settledDate ? loan.settledDate : today;

  const { monthlyRate, annualRate } = normalizeRate(loan.interestRate, loan.rateUnit);

  const sortedTxs = transactions
    .filter((tx) => tx.loanId === loan.id)
    .slice()
    .sort((a, b) => {
      if (a.date !== b.date) return a.date.localeCompare(b.date);
      // Same-day order: top-ups & repayments before settlement
      const priority: Record<LedgerTransaction['type'], number> = {
        TOP_UP: 1,
        INTEREST_PAYMENT: 2,
        PARTIAL_PRINCIPAL: 3,
        SETTLEMENT: 4,
      };
      if (priority[a.type] !== priority[b.type]) {
        return priority[a.type] - priority[b.type];
      }
      return a.createdAt.localeCompare(b.createdAt);
    });

  let activePrincipalFloat = Math.max(0, loan.principalPaise);
  let unpaidInterestFloat = 0;
  let totalInterestAccruedFloat = 0;
  let totalTopUpsPaise = 0;
  let totalPrincipalRepaidPaise = 0;
  let totalInterestPaidPaise = 0;
  let totalSettledPaidPaise = 0;
  let cursorDate = loan.startDate;

  const isCompound = loan.interestType !== 'SIMPLE';

  const timeline: TimelineEntry[] = [
    {
      id: `start_${loan.id}`,
      date: loan.startDate,
      kind: 'START',
      label: loan.direction === 'GIVEN' ? 'Money Given (Principal)' : 'Money Borrowed (Principal)',
      amountPaise: loan.principalPaise,
      note: loan.notes,
      principalAfterPaise: Math.round(activePrincipalFloat),
      accruedInterestBeforePaise: 0,
    },
  ];

  const accrueUpTo = (targetDate: string) => {
    if (targetDate <= cursorDate) return;
    const baseForInterest = isCompound
      ? activePrincipalFloat + Math.max(0, unpaidInterestFloat)
      : activePrincipalFloat;

    const gained = calculateSegmentInterestFloat(
      baseForInterest,
      cursorDate,
      targetDate,
      loan.interestRate,
      loan.rateUnit,
      loan.interestType,
      loan.dayCountRule
    );
    totalInterestAccruedFloat += gained;
    unpaidInterestFloat += gained;
    cursorDate = targetDate;
  };

  for (const tx of sortedTxs) {
    // Only process transactions up to the effective evaluation date
    if (tx.date > effectiveAsOf) continue;

    accrueUpTo(tx.date);
    const interestBefore = Math.round(totalInterestAccruedFloat);

    let label = '';
    if (tx.type === 'TOP_UP') {
      activePrincipalFloat += tx.amountPaise;
      totalTopUpsPaise += tx.amountPaise;
      label = 'Top-Up (Added to Principal)';
    } else if (tx.type === 'PARTIAL_PRINCIPAL') {
      activePrincipalFloat = Math.max(0, activePrincipalFloat - tx.amountPaise);
      totalPrincipalRepaidPaise += tx.amountPaise;
      label = 'Principal Repayment';
    } else if (tx.type === 'INTEREST_PAYMENT') {
      unpaidInterestFloat -= tx.amountPaise;
      totalInterestPaidPaise += tx.amountPaise;
      label = 'Byaj (Interest) Received';
    } else if (tx.type === 'SETTLEMENT') {
      totalSettledPaidPaise += tx.amountPaise;
      // Allocate settlement to interest due first, then remaining to principal
      const interestDueNow = Math.max(0, unpaidInterestFloat);
      const interestCovered = Math.min(tx.amountPaise, interestDueNow);
      unpaidInterestFloat -= interestCovered;
      const principalCovered = Math.max(0, tx.amountPaise - interestCovered);
      activePrincipalFloat = Math.max(0, activePrincipalFloat - principalCovered);
      label = 'Full Settlement';
    }

    timeline.push({
      id: tx.id,
      date: tx.date,
      kind: tx.type,
      label,
      amountPaise: tx.amountPaise,
      note: tx.note,
      principalAfterPaise: Math.round(activePrincipalFloat),
      accruedInterestBeforePaise: interestBefore,
    });
  }

  if (effectiveAsOf > cursorDate && loan.status !== 'SETTLED') {
    accrueUpTo(effectiveAsOf);
  } else if (effectiveAsOf > cursorDate && loan.status === 'SETTLED') {
    accrueUpTo(effectiveAsOf);
  }

  const duration = getElapsedDuration(loan.startDate, effectiveAsOf, loan.dayCountRule);
  const currentPrincipalPaise =
    loan.status === 'SETTLED' ? 0 : Math.max(0, Math.round(activePrincipalFloat));
  const totalInterestAccruedPaise = Math.max(0, Math.round(totalInterestAccruedFloat));
  const interestDuePaise =
    loan.status === 'SETTLED' ? 0 : Math.max(0, Math.round(unpaidInterestFloat));
  const totalPayablePaise =
    loan.status === 'SETTLED' ? 0 : currentPrincipalPaise + interestDuePaise;

  const isOverdue =
    loan.status === 'ACTIVE' && Boolean(loan.dueDate) && (loan.dueDate as string) < today;

  return {
    loanId: loan.id,
    asOfDate: effectiveAsOf,
    originalPrincipalPaise: loan.principalPaise,
    totalTopUpsPaise,
    totalPrincipalRepaidPaise,
    totalInterestPaidPaise,
    totalSettledPaidPaise,
    currentPrincipalPaise,
    totalInterestAccruedPaise,
    interestDuePaise,
    totalPayablePaise,
    elapsedMonths: duration.months,
    elapsedDaysRemainder: duration.days,
    totalElapsedDays: duration.totalDays,
    monthlyRatePercent: Number((monthlyRate * 100).toFixed(4)),
    annualRatePercent: Number((annualRate * 100).toFixed(4)),
    isOverdue,
    timeline,
  };
}
