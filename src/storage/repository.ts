import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppDatabase, AppSettings } from '../types';
import { addMonthsISO, createId, getTodayISO } from '../utils/format';
import { readInternalBackupFallback } from './vaultService';

const STORAGE_KEY = '@byajbook/database_v1';

export const DEFAULT_SETTINGS: AppSettings = {
  defaultRateUnit: 'PER_100_MONTH',
  defaultInterestType: 'SIMPLE',
  defaultDayCountRule: 'MONTH_30_DAYS',
  defaultRate: 2,
  userName: '',
};

export function createEmptyDatabase(): AppDatabase {
  return {
    version: 1,
    people: [],
    loans: [],
    transactions: [],
    settings: { ...DEFAULT_SETTINGS },
  };
}

/**
 * Generates realistic Indian sample ledger entries so users can explore
 * the notebook immediately or reset anytime from Settings.
 */
export function createSampleDatabase(): AppDatabase {
  const today = getTodayISO();
  const sixMonthsAgo = addMonthsISO(today, -6);
  const oneYearTwoMonthsAgo = addMonthsISO(today, -14);
  const nineMonthsAgo = addMonthsISO(today, -9);
  const threeMonthsAgo = addMonthsISO(today, -3);
  const inTenMonths = addMonthsISO(today, 10);
  const inSixMonths = addMonthsISO(today, 6);
  const oneMonthAgo = addMonthsISO(today, -1);

  const p1 = createId('per');
  const p2 = createId('per');
  const p3 = createId('per');

  const l1 = createId('ln');
  const l2 = createId('ln');
  const l3 = createId('ln');

  const nowISO = new Date().toISOString();

  return {
    version: 1,
    people: [
      {
        id: p1,
        name: 'Ramesh Verma',
        phone: '9876543210',
        note: 'Neighbour — shop renovation',
        createdAt: nowISO,
      },
      {
        id: p2,
        name: 'Sunita Devi',
        phone: '9812345678',
        note: 'Relative — family wedding',
        createdAt: nowISO,
      },
      {
        id: p3,
        name: 'Vikram Patel',
        phone: '9898011223',
        note: 'Friend — short-term help',
        createdAt: nowISO,
      },
    ],
    loans: [
      {
        id: l1,
        personId: p1,
        direction: 'GIVEN',
        principalPaise: 10000000, // ₹1,00,000
        startDate: oneYearTwoMonthsAgo,
        dueDate: inTenMonths,
        interestRate: 2, // ₹2 per ₹100 / month
        rateUnit: 'PER_100_MONTH',
        interestType: 'SIMPLE',
        dayCountRule: 'MONTH_30_DAYS',
        status: 'ACTIVE',
        notes: 'Cash given on signed slip. Target 2 years.',
        createdAt: nowISO,
      },
      {
        id: l2,
        personId: p2,
        direction: 'GIVEN',
        principalPaise: 5000000, // ₹50,000
        startDate: sixMonthsAgo,
        dueDate: inSixMonths,
        interestRate: 1.5, // ₹1.5 per ₹100 / month
        rateUnit: 'PER_100_MONTH',
        interestType: 'SIMPLE',
        dayCountRule: 'MONTH_30_DAYS',
        status: 'ACTIVE',
        notes: 'Transferred via UPI for 1 year.',
        createdAt: nowISO,
      },
      {
        id: l3,
        personId: p3,
        direction: 'BORROWED',
        principalPaise: 2500000, // ₹25,000
        startDate: nineMonthsAgo,
        dueDate: oneMonthAgo, // Overdue example
        interestRate: 12, // 12% / year
        rateUnit: 'PER_YEAR',
        interestType: 'SIMPLE',
        dayCountRule: 'ACTUAL_DAYS',
        status: 'ACTIVE',
        notes: 'Borrowed for car repair.',
        createdAt: nowISO,
      },
    ],
    transactions: [
      {
        id: createId('tx'),
        loanId: l1,
        type: 'INTEREST_PAYMENT',
        amountPaise: 1200000, // ₹12,000
        date: addMonthsISO(oneYearTwoMonthsAgo, 6),
        note: 'First 6 months byaj paid in cash',
        createdAt: nowISO,
      },
      {
        id: createId('tx'),
        loanId: l1,
        type: 'PARTIAL_PRINCIPAL',
        amountPaise: 2000000, // ₹20,000
        date: threeMonthsAgo,
        note: 'Returned part of principal via UPI',
        createdAt: nowISO,
      },
    ],
    settings: { ...DEFAULT_SETTINGS },
  };
}

export function sanitizeDatabase(raw: unknown): AppDatabase | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<AppDatabase>;
  if (!Array.isArray(obj.people) || !Array.isArray(obj.loans) || !Array.isArray(obj.transactions)) {
    return null;
  }
  return {
    version: 1,
    people: obj.people,
    loans: obj.loans,
    transactions: obj.transactions,
    settings: {
      ...DEFAULT_SETTINGS,
      ...(obj.settings ?? {}),
    },
  };
}

export async function loadDatabase(): Promise<AppDatabase> {
  try {
    const json = await AsyncStorage.getItem(STORAGE_KEY);
    if (json) {
      const parsed = sanitizeDatabase(JSON.parse(json));
      if (parsed) return parsed;
    }

    // Recovery fallback: if AsyncStorage is empty, check internal Documents mirror
    const fallbackJson = await readInternalBackupFallback();
    if (fallbackJson) {
      const parsed = sanitizeDatabase(JSON.parse(fallbackJson));
      if (parsed) {
        await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(parsed));
        return parsed;
      }
    }

    return createEmptyDatabase();
  } catch (err) {
    console.warn('Failed to load database from storage:', err);
    return createEmptyDatabase();
  }
}

export async function saveDatabase(db: AppDatabase): Promise<void> {
  const json = JSON.stringify(db);
  await AsyncStorage.setItem(STORAGE_KEY, json);
}

export async function clearStoredDatabase(): Promise<void> {
  await AsyncStorage.removeItem(STORAGE_KEY);
}
