export type LoanDirection = 'GIVEN' | 'BORROWED';

export type RateUnit = 'PER_100_MONTH' | 'PER_MONTH' | 'PER_YEAR';

export type InterestType = 'SIMPLE' | 'COMPOUND_YEARLY' | 'COMPOUND_MONTHLY';

export type DayCountRule = 'MONTH_30_DAYS' | 'ACTUAL_DAYS';

export type LoanStatus = 'ACTIVE' | 'SETTLED';

export type TransactionType =
  | 'TOP_UP'
  | 'PARTIAL_PRINCIPAL'
  | 'INTEREST_PAYMENT'
  | 'SETTLEMENT';

export interface Person {
  id: string;
  name: string;
  phone?: string;
  note?: string;
  createdAt: string; // ISO string
}

export interface Loan {
  id: string;
  personId: string;
  direction: LoanDirection;
  principalPaise: number; // Stored in integer paise for exact math
  startDate: string; // YYYY-MM-DD
  dueDate?: string; // YYYY-MM-DD
  interestRate: number; // numeric rate in the chosen rateUnit (e.g., 2 means ₹2/100/mo or 2%/mo or 2%/yr)
  rateUnit: RateUnit;
  interestType: InterestType;
  dayCountRule: DayCountRule;
  status: LoanStatus;
  settledDate?: string; // YYYY-MM-DD
  notes?: string;
  createdAt: string; // ISO string
}

export interface LedgerTransaction {
  id: string;
  loanId: string;
  type: TransactionType;
  amountPaise: number; // integer paise
  date: string; // YYYY-MM-DD
  note?: string;
  createdAt: string; // ISO string
}

export interface AppSettings {
  defaultRateUnit: RateUnit;
  defaultInterestType: InterestType;
  defaultDayCountRule: DayCountRule;
  defaultRate: number;
  userName: string;
}

export interface AppDatabase {
  version: number;
  people: Person[];
  loans: Loan[];
  transactions: LedgerTransaction[];
  settings: AppSettings;
}

export interface TimelineEntry {
  id: string;
  date: string;
  kind: 'START' | TransactionType;
  label: string;
  amountPaise: number;
  note?: string;
  principalAfterPaise: number;
  accruedInterestBeforePaise: number;
}

export interface LoanSummary {
  loanId: string;
  asOfDate: string;
  originalPrincipalPaise: number;
  totalTopUpsPaise: number;
  totalPrincipalRepaidPaise: number;
  totalInterestPaidPaise: number;
  totalSettledPaidPaise: number;
  currentPrincipalPaise: number;
  totalInterestAccruedPaise: number;
  interestDuePaise: number; // accrued - paid (can be 0 if overpaid)
  totalPayablePaise: number; // currentPrincipal + interestDue (0 if settled)
  elapsedMonths: number;
  elapsedDaysRemainder: number;
  totalElapsedDays: number;
  monthlyRatePercent: number; // normalized % per month
  annualRatePercent: number; // normalized % per year
  isOverdue: boolean;
  timeline: TimelineEntry[];
}
