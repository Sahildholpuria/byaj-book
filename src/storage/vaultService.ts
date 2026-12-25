import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { Directory, File, Paths } from 'expo-file-system';
import * as DocumentPicker from 'expo-document-picker';
import { AppDatabase } from '../types';
import { getTodayISO } from '../utils/format';

const VAULT_META_KEY = '@byajbook/vault_meta_v1';
export const VAULT_FILENAME = 'byajbook_vault.json';

export interface VaultMeta {
  externalFolderUri: string | null;
  externalFolderName: string | null;
  lastSyncedAt: string | null;
  lastMirrorStatus: 'idle' | 'ok' | 'error';
  lastError: string | null;
}

export const DEFAULT_VAULT_META: VaultMeta = {
  externalFolderUri: null,
  externalFolderName: null,
  lastSyncedAt: null,
  lastMirrorStatus: 'idle',
  lastError: null,
};

export async function loadVaultMeta(): Promise<VaultMeta> {
  try {
    const raw = await AsyncStorage.getItem(VAULT_META_KEY);
    if (!raw) return { ...DEFAULT_VAULT_META };
    return { ...DEFAULT_VAULT_META, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_VAULT_META };
  }
}

export async function saveVaultMeta(meta: VaultMeta): Promise<void> {
  try {
    await AsyncStorage.setItem(VAULT_META_KEY, JSON.stringify(meta));
  } catch (err) {
    console.warn('Failed saving vault meta:', err);
  }
}

export async function clearVaultMeta(): Promise<void> {
  try {
    await AsyncStorage.removeItem(VAULT_META_KEY);
  } catch {
    // Ignore
  }
}

function getInternalBackupFile(): File | null {
  if (Platform.OS === 'web') return null;
  try {
    return new File(Paths.document, VAULT_FILENAME);
  } catch {
    return null;
  }
}

function getExternalBackupFile(folderUri: string): File | null {
  if (Platform.OS === 'web' || !folderUri) return null;
  try {
    const dir = new Directory(folderUri);
    // Check if the vault file already exists inside the chosen SAF/folder
    try {
      const existing = dir.list().find((entry) => entry instanceof File && entry.name === VAULT_FILENAME);
      if (existing instanceof File) return existing;
    } catch {
      // Fallback to direct construction if listing isn't allowed
    }
    return new File(dir, VAULT_FILENAME);
  } catch {
    return null;
  }
}

/**
 * Mirrors the database JSON into:
 * 1) Internal app Documents folder (byajbook_vault.json) — included in iOS/Android OS backups
 * 2) User-selected external folder (outside the app sandbox) — survives app uninstall!
 */
export async function mirrorDatabaseToVault(
  db: AppDatabase,
  meta: VaultMeta
): Promise<VaultMeta> {
  if (Platform.OS === 'web') {
    return {
      ...meta,
      lastSyncedAt: new Date().toISOString(),
      lastMirrorStatus: 'ok',
      lastError: null,
    };
  }

  const payload = JSON.stringify(
    {
      ...db,
      _vault: {
        app: 'ByajBook',
        updatedAt: new Date().toISOString(),
      },
    },
    null,
    2
  );

  // 1. Mirror to internal Documents directory
  try {
    const internalFile = getInternalBackupFile();
    if (internalFile) {
      if (!internalFile.exists) {
        internalFile.create({ overwrite: true });
      }
      await internalFile.write(payload);
    }
  } catch (err) {
    console.warn('Internal document mirror failed:', err);
  }

  // 2. Mirror to external uninstall-proof folder if user linked one
  if (!meta.externalFolderUri) {
    return {
      ...meta,
      lastSyncedAt: new Date().toISOString(),
      lastMirrorStatus: 'ok',
      lastError: null,
    };
  }

  try {
    const dir = new Directory(meta.externalFolderUri);
    let targetFile: File | null = null;
    try {
      const existing = dir
        .list()
        .find((entry) => entry instanceof File && entry.name === VAULT_FILENAME);
      if (existing instanceof File) {
        targetFile = existing;
      }
    } catch {
      // Fallback below
    }

    if (!targetFile) {
      try {
        targetFile = dir.createFile(VAULT_FILENAME, 'application/json');
      } catch {
        targetFile = new File(dir, VAULT_FILENAME);
        if (!targetFile.exists) {
          targetFile.create({ overwrite: true });
        }
      }
    }

    await targetFile.write(payload);
    const updated: VaultMeta = {
      ...meta,
      lastSyncedAt: new Date().toISOString(),
      lastMirrorStatus: 'ok',
      lastError: null,
    };
    await saveVaultMeta(updated);
    return updated;
  } catch (err) {
    const updated: VaultMeta = {
      ...meta,
      lastMirrorStatus: 'error',
      lastError:
        err instanceof Error
          ? err.message
          : 'Could not write to linked folder. Please re-link it.',
    };
    await saveVaultMeta(updated);
    return updated;
  }
}

/**
 * Attempts to read the internal Documents backup file as a recovery fallback
 * if AsyncStorage was somehow empty.
 */
export async function readInternalBackupFallback(): Promise<string | null> {
  if (Platform.OS === 'web') return null;
  try {
    const file = getInternalBackupFile();
    if (!file || !file.exists) return null;
    return await file.text();
  } catch {
    return null;
  }
}

/**
 * Prompts the user to pick a persistent external folder (outside the app sandbox),
 * e.g., Documents/ByajBook on Android or iCloud Drive / On My iPhone on iOS.
 * If a byajbook_vault.json already exists there, returns its contents so the app
 * can offer automatic recovery after reinstall!
 */
export async function pickExternalVaultFolder(): Promise<{
  canceled: boolean;
  folderUri?: string;
  folderName?: string;
  existingBackupJson?: string | null;
  error?: string;
}> {
  if (Platform.OS === 'web') {
    return {
      canceled: true,
      error:
        'External folder linking works on Android and iPhone. On web, use "Download Backup File" below.',
    };
  }

  try {
    const picked = await Directory.pickDirectoryAsync();
    if (!picked?.uri) {
      return { canceled: true };
    }

    let existingBackupJson: string | null = null;
    try {
      const existing = picked
        .list()
        .find((entry) => entry instanceof File && entry.name === VAULT_FILENAME);
      if (existing instanceof File) {
        existingBackupJson = await existing.text();
      }
    } catch {
      // Folder may be empty or unreadable until creation
    }

    return {
      canceled: false,
      folderUri: picked.uri,
      folderName: picked.name || 'Selected Folder',
      existingBackupJson,
    };
  } catch (err) {
    // Treat user dismissal quietly
    const msg = err instanceof Error ? err.message : '';
    if (/cancel/i.test(msg)) {
      return { canceled: true };
    }
    return {
      canceled: true,
      error: msg || 'Could not select folder.',
    };
  }
}

/**
 * Deletes both internal Documents backup and external linked vault file.
 * ONLY called when the user explicitly confirms "Clear All Local Data".
 */
export async function wipeAllVaultFiles(meta: VaultMeta): Promise<void> {
  if (Platform.OS === 'web') return;

  try {
    const internalFile = getInternalBackupFile();
    if (internalFile && internalFile.exists) {
      internalFile.delete();
    }
  } catch (err) {
    console.warn('Could not delete internal vault file:', err);
  }

  if (meta.externalFolderUri) {
    try {
      const extFile = getExternalBackupFile(meta.externalFolderUri);
      if (extFile && extFile.exists) {
        extFile.delete();
      }
    } catch (err) {
      console.warn('Could not delete external vault file:', err);
    }
  }
}

/**
 * Lets the user select any saved byajbook backup .json file from Files / Drive / Device
 * to restore all entries after reinstalling the app or switching phones.
 */
export async function pickBackupJsonFile(): Promise<{
  canceled: boolean;
  content?: string;
  fileName?: string;
  error?: string;
}> {
  try {
    const result = await DocumentPicker.getDocumentAsync({
      type: ['application/json', 'text/plain', '*/*'],
      copyToCacheDirectory: true,
      multiple: false,
    });
    if (result.canceled || !result.assets?.[0]) {
      return { canceled: true };
    }
    const asset = result.assets[0];

    if (Platform.OS === 'web') {
      const res = await fetch(asset.uri);
      const text = await res.text();
      return { canceled: false, content: text, fileName: asset.name };
    }

    const file = new File(asset.uri);
    const text = await file.text();
    return { canceled: false, content: text, fileName: asset.name };
  } catch (err) {
    return {
      canceled: true,
      error: err instanceof Error ? err.message : 'Could not read selected file.',
    };
  }
}

/**
 * Saves/downloads a timestamped backup JSON file on Web, or writes to cache and
 * returns a file URI for sharing on Android / iOS.
 */
export async function createDownloadableBackup(json: string): Promise<{
  fileName: string;
  uri?: string;
  downloadedOnWeb?: boolean;
}> {
  const fileName = `byajbook-backup-${getTodayISO()}.json`;

  if (Platform.OS === 'web') {
    const g = globalThis as {
      Blob?: typeof Blob;
      URL?: typeof URL;
      document?: Document;
    };
    if (g.Blob && g.URL && g.document) {
      const blob = new g.Blob([json], { type: 'application/json' });
      const url = g.URL.createObjectURL(blob);
      const link = g.document.createElement('a');
      link.href = url;
      link.download = fileName;
      g.document.body.appendChild(link);
      link.click();
      g.document.body.removeChild(link);
      setTimeout(() => g.URL?.revokeObjectURL(url), 1000);
      return { fileName, downloadedOnWeb: true };
    }
    return { fileName, downloadedOnWeb: false };
  }

  const file = new File(Paths.cache, fileName);
  if (!file.exists) {
    file.create({ overwrite: true });
  }
  await file.write(json);
  return { fileName, uri: file.uri };
}
