import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  AppDatabase,
  AppSettings,
  LedgerTransaction,
  Loan,
  Person,
  TransactionType,
} from '../types';
import {
  clearStoredDatabase,
  createEmptyDatabase,
  createSampleDatabase,
  DEFAULT_SETTINGS,
  loadDatabase,
  sanitizeDatabase,
  saveDatabase,
} from '../storage/repository';
import {
  clearVaultMeta,
  DEFAULT_VAULT_META,
  loadVaultMeta,
  mirrorDatabaseToVault,
  pickExternalVaultFolder,
  saveVaultMeta,
  VaultMeta,
  wipeAllVaultFiles,
} from '../storage/vaultService';
import {
  DEFAULT_LOCK_CONFIG,
  disableAppLock,
  loadLockConfig,
  LockConfig,
  saveLockConfig,
  setAppPin,
} from '../storage/lockService';
import { createId, getTodayISO } from '../utils/format';

interface AddLoanInput {
  personId: string;
  direction: Loan['direction'];
  principalPaise: number;
  startDate: string;
  dueDate?: string;
  interestRate: number;
  rateUnit: Loan['rateUnit'];
  interestType: Loan['interestType'];
  dayCountRule: Loan['dayCountRule'];
  notes?: string;
}

interface AddTransactionInput {
  loanId: string;
  type: TransactionType;
  amountPaise: number;
  date: string;
  note?: string;
}

interface AppContextValue {
  db: AppDatabase;
  isLoaded: boolean;
  vaultMeta: VaultMeta;
  lockConfig: LockConfig;
  addPerson: (input: { name: string; phone?: string; note?: string }) => Person;
  updatePerson: (id: string, input: { name: string; phone?: string; note?: string }) => void;
  deletePerson: (id: string) => void;
  addLoan: (input: AddLoanInput) => Loan;
  updateLoan: (id: string, input: Partial<AddLoanInput>) => void;
  deleteLoan: (id: string) => void;
  reopenLoan: (id: string) => void;
  addTransaction: (input: AddTransactionInput) => void;
  deleteTransaction: (txId: string) => void;
  updateSettings: (partial: Partial<AppSettings>) => void;
  loadDemoData: () => Promise<void>;
  exportBackupJson: () => string;
  importBackupJson: (jsonString: string) => { ok: boolean; error?: string };
  linkVaultFolder: () => Promise<{
    ok: boolean;
    canceled?: boolean;
    restoredCount?: number;
    message?: string;
    error?: string;
  }>;
  unlinkVaultFolder: () => Promise<void>;
  syncVaultNow: () => Promise<{ ok: boolean; error?: string }>;
  enablePinLock: (pin: string, enableBiometric: boolean) => Promise<void>;
  setBiometricEnabled: (enabled: boolean) => Promise<void>;
  removeAppLock: () => Promise<void>;
  clearAllData: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [db, setDb] = useState<AppDatabase>(createEmptyDatabase());
  const [vaultMeta, setVaultMeta] = useState<VaultMeta>({ ...DEFAULT_VAULT_META });
  const [lockConfig, setLockConfig] = useState<LockConfig>({ ...DEFAULT_LOCK_CONFIG });
  const [isLoaded, setIsLoaded] = useState(false);
  const vaultMetaRef = useRef<VaultMeta>(vaultMeta);
  const dbRef = useRef<AppDatabase>(db);

  useEffect(() => {
    vaultMetaRef.current = vaultMeta;
  }, [vaultMeta]);

  useEffect(() => {
    dbRef.current = db;
  }, [db]);

  useEffect(() => {
    let active = true;
    Promise.all([loadDatabase(), loadVaultMeta(), loadLockConfig()]).then(
      ([loadedDb, loadedMeta, loadedLock]) => {
        if (!active) return;
        dbRef.current = loadedDb;
        vaultMetaRef.current = loadedMeta;
        setDb(loadedDb);
        setVaultMeta(loadedMeta);
        setLockConfig(loadedLock);
        setIsLoaded(true);
      }
    );
    return () => {
      active = false;
    };
  }, []);

  const persistAndMirror = useCallback((nextDb: AppDatabase) => {
    saveDatabase(nextDb).catch((err) => {
      console.warn('Failed to persist database:', err);
    });
    mirrorDatabaseToVault(nextDb, vaultMetaRef.current)
      .then((updatedMeta) => {
        vaultMetaRef.current = updatedMeta;
        setVaultMeta(updatedMeta);
      })
      .catch((err) => {
        console.warn('Vault mirror failed:', err);
      });
  }, []);

  const commit = useCallback(
    (updater: (prev: AppDatabase) => AppDatabase) => {
      setDb((prev) => {
        const next = updater(prev);
        dbRef.current = next;
        persistAndMirror(next);
        return next;
      });
    },
    [persistAndMirror]
  );

  const addPerson = useCallback(
    (input: { name: string; phone?: string; note?: string }): Person => {
      const person: Person = {
        id: createId('per'),
        name: input.name.trim(),
        phone: input.phone?.trim() || undefined,
        note: input.note?.trim() || undefined,
        createdAt: new Date().toISOString(),
      };
      commit((prev) => ({
        ...prev,
        people: [person, ...prev.people],
      }));
      return person;
    },
    [commit]
  );

  const updatePerson = useCallback(
    (id: string, input: { name: string; phone?: string; note?: string }) => {
      commit((prev) => ({
        ...prev,
        people: prev.people.map((p) =>
          p.id === id
            ? {
                ...p,
                name: input.name.trim(),
                phone: input.phone?.trim() || undefined,
                note: input.note?.trim() || undefined,
              }
            : p
        ),
      }));
    },
    [commit]
  );

  const deletePerson = useCallback(
    (id: string) => {
      commit((prev) => {
        const removedLoanIds = new Set(prev.loans.filter((l) => l.personId === id).map((l) => l.id));
        return {
          ...prev,
          people: prev.people.filter((p) => p.id !== id),
          loans: prev.loans.filter((l) => l.personId !== id),
          transactions: prev.transactions.filter((t) => !removedLoanIds.has(t.loanId)),
        };
      });
    },
    [commit]
  );

  const addLoan = useCallback(
    (input: AddLoanInput): Loan => {
      const loan: Loan = {
        id: createId('ln'),
        personId: input.personId,
        direction: input.direction,
        principalPaise: input.principalPaise,
        startDate: input.startDate,
        dueDate: input.dueDate || undefined,
        interestRate: input.interestRate,
        rateUnit: input.rateUnit,
        interestType: input.interestType,
        dayCountRule: input.dayCountRule,
        status: 'ACTIVE',
        notes: input.notes?.trim() || undefined,
        createdAt: new Date().toISOString(),
      };
      commit((prev) => ({
        ...prev,
        loans: [loan, ...prev.loans],
      }));
      return loan;
    },
    [commit]
  );

  const updateLoan = useCallback(
    (id: string, input: Partial<AddLoanInput>) => {
      commit((prev) => ({
        ...prev,
        loans: prev.loans.map((l) =>
          l.id === id
            ? {
                ...l,
                ...input,
                dueDate: input.dueDate === '' ? undefined : input.dueDate ?? l.dueDate,
                notes:
                  input.notes !== undefined ? input.notes.trim() || undefined : l.notes,
              }
            : l
        ),
      }));
    },
    [commit]
  );

  const deleteLoan = useCallback(
    (id: string) => {
      commit((prev) => ({
        ...prev,
        loans: prev.loans.filter((l) => l.id !== id),
        transactions: prev.transactions.filter((t) => t.loanId !== id),
      }));
    },
    [commit]
  );

  const reopenLoan = useCallback(
    (id: string) => {
      commit((prev) => ({
        ...prev,
        loans: prev.loans.map((l) =>
          l.id === id ? { ...l, status: 'ACTIVE', settledDate: undefined } : l
        ),
        transactions: prev.transactions.filter(
          (t) => !(t.loanId === id && t.type === 'SETTLEMENT')
        ),
      }));
    },
    [commit]
  );

  const addTransaction = useCallback(
    (input: AddTransactionInput) => {
      const tx: LedgerTransaction = {
        id: createId('tx'),
        loanId: input.loanId,
        type: input.type,
        amountPaise: input.amountPaise,
        date: input.date || getTodayISO(),
        note: input.note?.trim() || undefined,
        createdAt: new Date().toISOString(),
      };
      commit((prev) => ({
        ...prev,
        transactions: [...prev.transactions, tx],
        loans:
          input.type === 'SETTLEMENT'
            ? prev.loans.map((l) =>
                l.id === input.loanId
                  ? { ...l, status: 'SETTLED', settledDate: tx.date }
                  : l
              )
            : prev.loans,
      }));
    },
    [commit]
  );

  const deleteTransaction = useCallback(
    (txId: string) => {
      commit((prev) => {
        const target = prev.transactions.find((t) => t.id === txId);
        const remaining = prev.transactions.filter((t) => t.id !== txId);
        let loans = prev.loans;
        if (target?.type === 'SETTLEMENT') {
          const stillSettled = remaining.some(
            (t) => t.loanId === target.loanId && t.type === 'SETTLEMENT'
          );
          if (!stillSettled) {
            loans = prev.loans.map((l) =>
              l.id === target.loanId ? { ...l, status: 'ACTIVE', settledDate: undefined } : l
            );
          }
        }
        return {
          ...prev,
          transactions: remaining,
          loans,
        };
      });
    },
    [commit]
  );

  const updateSettings = useCallback(
    (partial: Partial<AppSettings>) => {
      commit((prev) => ({
        ...prev,
        settings: {
          ...DEFAULT_SETTINGS,
          ...prev.settings,
          ...partial,
        },
      }));
    },
    [commit]
  );

  const loadDemoData = useCallback(async () => {
    const sample = createSampleDatabase();
    dbRef.current = sample;
    setDb(sample);
    await saveDatabase(sample);
    const updatedMeta = await mirrorDatabaseToVault(sample, vaultMetaRef.current);
    vaultMetaRef.current = updatedMeta;
    setVaultMeta(updatedMeta);
  }, []);

  const exportBackupJson = useCallback(() => {
    return JSON.stringify(db, null, 2);
  }, [db]);

  const importBackupJson = useCallback(
    (jsonString: string): { ok: boolean; error?: string } => {
      try {
        const parsed = JSON.parse(jsonString);
        const valid = sanitizeDatabase(parsed);
        if (!valid) {
          return {
            ok: false,
            error:
              'Invalid backup format. Expected ByajBook JSON with people, loans, and transactions.',
          };
        }
        dbRef.current = valid;
        setDb(valid);
        persistAndMirror(valid);
        return { ok: true };
      } catch {
        return { ok: false, error: 'Could not parse JSON. Please choose a valid backup file.' };
      }
    },
    [persistAndMirror]
  );

  const linkVaultFolder = useCallback(async () => {
    const result = await pickExternalVaultFolder();
    if (result.canceled || !result.folderUri) {
      return {
        ok: false,
        canceled: !result.error,
        error: result.error,
      };
    }

    const nextMeta: VaultMeta = {
      externalFolderUri: result.folderUri,
      externalFolderName: result.folderName ?? 'Selected Folder',
      lastSyncedAt: new Date().toISOString(),
      lastMirrorStatus: 'ok',
      lastError: null,
    };

    // If the user reinstalled the app and linked their existing folder with saved data,
    // automatically recover it when local app storage is currently empty!
    const currentDb = dbRef.current;
    const isCurrentEmpty =
      currentDb.people.length === 0 &&
      currentDb.loans.length === 0 &&
      currentDb.transactions.length === 0;

    if (isCurrentEmpty && result.existingBackupJson) {
      try {
        const parsed = sanitizeDatabase(JSON.parse(result.existingBackupJson));
        if (parsed && (parsed.people.length > 0 || parsed.loans.length > 0)) {
          dbRef.current = parsed;
          setDb(parsed);
          await saveDatabase(parsed);
          vaultMetaRef.current = nextMeta;
          setVaultMeta(nextMeta);
          await saveVaultMeta(nextMeta);
          return {
            ok: true,
            restoredCount: parsed.loans.length,
            message: `Folder linked & recovered ${parsed.loans.length} loan(s) and ${parsed.people.length} contact(s) from your previous vault!`,
          };
        }
      } catch {
        // Proceed to overwrite with current DB below
      }
    }

    vaultMetaRef.current = nextMeta;
    setVaultMeta(nextMeta);
    await saveVaultMeta(nextMeta);
    const syncedMeta = await mirrorDatabaseToVault(dbRef.current, nextMeta);
    vaultMetaRef.current = syncedMeta;
    setVaultMeta(syncedMeta);

    if (syncedMeta.lastMirrorStatus === 'error') {
      return { ok: false, error: syncedMeta.lastError ?? 'Could not write to folder.' };
    }

    return {
      ok: true,
      message: `Linked "${nextMeta.externalFolderName}". Every entry now auto-saves outside the app sandbox.`,
    };
  }, []);

  const unlinkVaultFolder = useCallback(async () => {
    const nextMeta: VaultMeta = {
      ...vaultMetaRef.current,
      externalFolderUri: null,
      externalFolderName: null,
      lastError: null,
    };
    vaultMetaRef.current = nextMeta;
    setVaultMeta(nextMeta);
    await saveVaultMeta(nextMeta);
  }, []);

  const syncVaultNow = useCallback(async () => {
    const updated = await mirrorDatabaseToVault(dbRef.current, vaultMetaRef.current);
    vaultMetaRef.current = updated;
    setVaultMeta(updated);
    if (updated.lastMirrorStatus === 'error') {
      return { ok: false, error: updated.lastError ?? 'Vault sync failed.' };
    }
    return { ok: true };
  }, []);

  const enablePinLock = useCallback(async (pin: string, enableBiometric: boolean) => {
    const next = await setAppPin(pin, enableBiometric);
    setLockConfig(next);
  }, []);

  const setBiometricEnabled = useCallback(async (enabled: boolean) => {
    setLockConfig((prev) => {
      const next: LockConfig = { ...prev, biometricEnabled: enabled && prev.enabled };
      saveLockConfig(next).catch((err) => console.warn('Failed saving lock config:', err));
      return next;
    });
  }, []);

  const removeAppLock = useCallback(async () => {
    const next = await disableAppLock();
    setLockConfig(next);
  }, []);

  const clearAllData = useCallback(async () => {
    const empty = createEmptyDatabase();
    const currentMeta = vaultMetaRef.current;
    // Delete internal AND linked external vault backup file when user explicitly clears data
    await wipeAllVaultFiles(currentMeta);
    await clearVaultMeta();
    await clearStoredDatabase();

    const resetMeta: VaultMeta = { ...DEFAULT_VAULT_META };
    dbRef.current = empty;
    vaultMetaRef.current = resetMeta;
    setDb(empty);
    setVaultMeta(resetMeta);
  }, []);

  const value = useMemo<AppContextValue>(
    () => ({
      db,
      isLoaded,
      vaultMeta,
      lockConfig,
      addPerson,
      updatePerson,
      deletePerson,
      addLoan,
      updateLoan,
      deleteLoan,
      reopenLoan,
      addTransaction,
      deleteTransaction,
      updateSettings,
      loadDemoData,
      exportBackupJson,
      importBackupJson,
      linkVaultFolder,
      unlinkVaultFolder,
      syncVaultNow,
      enablePinLock,
      setBiometricEnabled,
      removeAppLock,
      clearAllData,
    }),
    [
      db,
      isLoaded,
      vaultMeta,
      lockConfig,
      addPerson,
      updatePerson,
      deletePerson,
      addLoan,
      updateLoan,
      deleteLoan,
      reopenLoan,
      addTransaction,
      deleteTransaction,
      updateSettings,
      loadDemoData,
      exportBackupJson,
      importBackupJson,
      linkVaultFolder,
      unlinkVaultFolder,
      syncVaultNow,
      enablePinLock,
      setBiometricEnabled,
      removeAppLock,
      clearAllData,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
