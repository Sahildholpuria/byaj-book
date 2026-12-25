import assert from 'node:assert/strict';
import test from 'node:test';
import {
  calculateLoanSummary,
  calculateQuickByaj,
  diffActualDays,
  diffMonthsAndDays30,
  normalizeRate,
} from './.dist/utils/byajEngine.js';
import { formatINR, parseRupeesToPaise } from './.dist/utils/format.js';

function makeLoan(overrides = {}) {
  return {
    id: 'ln_1',
    personId: 'p_1',
    direction: 'GIVEN',
    principalPaise: 10000000, // ₹1,00,000
    startDate: '2025-01-01',
    interestRate: 2, // ₹2 per ₹100 / month
    rateUnit: 'PER_100_MONTH',
    interestType: 'SIMPLE',
    dayCountRule: 'MONTH_30_DAYS',
    status: 'ACTIVE',
    createdAt: '2025-01-01T00:00:00.000Z',
    ...overrides,
  };
}

test('formatINR uses Indian lakh/crore grouping', () => {
  assert.equal(formatINR(10000000), '₹1,00,000');
  assert.equal(formatINR(1234567800), '₹1,23,45,678');
  assert.equal(formatINR(50050), '₹500.50');
  assert.equal(parseRupeesToPaise('₹1,25,000.50'), 12500050);
  assert.ok(Number.isNaN(parseRupeesToPaise('abc')));
});

test('normalizeRate converts ₹/100/mo, %/mo, and %/yr consistently', () => {
  const r1 = normalizeRate(2, 'PER_100_MONTH');
  assert.equal(r1.monthlyRate, 0.02);
  assert.equal(r1.annualRate, 0.24);

  const r2 = normalizeRate(24, 'PER_YEAR');
  assert.ok(Math.abs(r2.monthlyRate - 0.02) < 1e-9);
  assert.equal(r2.annualRate, 0.24);
});

test('30-day month & actual day differences', () => {
  const m = diffMonthsAndDays30('2025-01-10', '2025-02-25');
  assert.equal(m.months, 1);
  assert.equal(m.days, 15);
  assert.equal(m.totalDays30, 45);

  // 2024 is a leap year
  assert.equal(diffActualDays('2024-01-01', '2025-01-01'), 366);
});

test('Simple Byaj: ₹1,00,000 at ₹2/100/mo for 1 year = ₹24,000', () => {
  const res = calculateQuickByaj({
    principalPaise: 10000000,
    startDate: '2025-01-01',
    endDate: '2026-01-01',
    interestRate: 2,
    rateUnit: 'PER_100_MONTH',
    interestType: 'SIMPLE',
    dayCountRule: 'MONTH_30_DAYS',
  });
  assert.equal(res.interestPaise, 2400000);
  assert.equal(res.totalPaise, 12400000);
  assert.equal(res.months, 12);
  assert.equal(res.days, 0);
});

test('Simple Byaj with odd days: ₹50,000 at ₹1.5/100/mo for 1 mo 15 days = ₹1,125', () => {
  const res = calculateQuickByaj({
    principalPaise: 5000000,
    startDate: '2025-01-10',
    endDate: '2025-02-25',
    interestRate: 1.5,
    rateUnit: 'PER_100_MONTH',
    interestType: 'SIMPLE',
    dayCountRule: 'MONTH_30_DAYS',
  });
  assert.equal(res.interestPaise, 112500);
});

test('Compound Yearly: ₹1,00,000 at 10%/yr for 2 years = ₹21,000 interest', () => {
  const res = calculateQuickByaj({
    principalPaise: 10000000,
    startDate: '2024-01-01',
    endDate: '2026-01-01',
    interestRate: 10,
    rateUnit: 'PER_YEAR',
    interestType: 'COMPOUND_YEARLY',
    dayCountRule: 'MONTH_30_DAYS',
  });
  assert.equal(res.interestPaise, 2100000);
  assert.equal(res.totalPaise, 12100000);
});

test('Compound Monthly: ₹1,00,000 at 2%/mo for 2 months = ₹4,040 interest', () => {
  const res = calculateQuickByaj({
    principalPaise: 10000000,
    startDate: '2025-01-01',
    endDate: '2025-03-01',
    interestRate: 2,
    rateUnit: 'PER_MONTH',
    interestType: 'COMPOUND_MONTHLY',
    dayCountRule: 'MONTH_30_DAYS',
  });
  assert.equal(res.interestPaise, 404000);
});

test('Partial principal & interest payment ledger over 1 year', () => {
  const loan = makeLoan({
    principalPaise: 10000000,
    startDate: '2025-01-01',
    interestRate: 2,
  });
  const txs = [
    {
      id: 't1',
      loanId: loan.id,
      type: 'INTEREST_PAYMENT',
      amountPaise: 1000000,
      date: '2025-07-01',
      createdAt: '2025-07-01T10:00:00.000Z',
    },
    {
      id: 't2',
      loanId: loan.id,
      type: 'PARTIAL_PRINCIPAL',
      amountPaise: 4000000,
      date: '2025-07-01',
      createdAt: '2025-07-01T11:00:00.000Z',
    },
  ];

  const summary = calculateLoanSummary(loan, txs, '2026-01-01');
  assert.equal(summary.currentPrincipalPaise, 6000000);
  assert.equal(summary.totalInterestAccruedPaise, 1920000);
  assert.equal(summary.interestDuePaise, 920000);
  assert.equal(summary.totalPayablePaise, 6920000);
});

test('Top-up increases principal from the top-up date', () => {
  const loan = makeLoan({
    principalPaise: 5000000,
    startDate: '2025-01-01',
    interestRate: 2,
  });
  const txs = [
    {
      id: 't_top',
      loanId: loan.id,
      type: 'TOP_UP',
      amountPaise: 5000000,
      date: '2025-07-01',
      createdAt: '2025-07-01T00:00:00.000Z',
    },
  ];

  const summary = calculateLoanSummary(loan, txs, '2026-01-01');
  assert.equal(summary.currentPrincipalPaise, 10000000);
  assert.equal(summary.totalInterestAccruedPaise, 1800000);
});

test('Settled loan freezes balance at zero', () => {
  const loan = makeLoan({
    status: 'SETTLED',
    settledDate: '2026-01-01',
  });
  const txs = [
    {
      id: 't_settle',
      loanId: loan.id,
      type: 'SETTLEMENT',
      amountPaise: 12400000,
      date: '2026-01-01',
      createdAt: '2026-01-01T00:00:00.000Z',
    },
  ];

  const summary = calculateLoanSummary(loan, txs, '2027-01-01');
  assert.equal(summary.currentPrincipalPaise, 0);
  assert.equal(summary.interestDuePaise, 0);
  assert.equal(summary.totalPayablePaise, 0);
  assert.equal(summary.totalInterestAccruedPaise, 2400000);
});
