import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import * as LocalAuthentication from 'expo-local-authentication';

const PIN_HASH_KEY = 'byajbook_lock_pin_hash_v1';
const LOCK_CONFIG_KEY = '@byajbook/lock_config_v1';

export interface LockConfig {
  enabled: boolean;
  biometricEnabled: boolean;
}

export const DEFAULT_LOCK_CONFIG: LockConfig = {
  enabled: false,
  biometricEnabled: false,
};

/**
 * Lightweight deterministic salted hash so the raw 4-digit PIN is never stored
 * in plain text on either native SecureStore or Web AsyncStorage.
 */
function hashPin(pin: string): string {
  const salted = `byajbook::v1::${pin}::ledger`;
  let h1 = 0xdeadbeef ^ salted.length;
  let h2 = 0x41c6ce57 ^ salted.length;
  for (let i = 0; i < salted.length; i++) {
    const ch = salted.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `${(h2 >>> 0).toString(16).padStart(8, '0')}${(h1 >>> 0).toString(16).padStart(8, '0')}`;
}

async function setSecret(key: string, value: string): Promise<void> {
  if (Platform.OS === 'web') {
    await AsyncStorage.setItem(`@secure/${key}`, value);
    return;
  }
  await SecureStore.setItemAsync(key, value);
}

async function getSecret(key: string): Promise<string | null> {
  if (Platform.OS === 'web') {
    return AsyncStorage.getItem(`@secure/${key}`);
  }
  return SecureStore.getItemAsync(key);
}

async function deleteSecret(key: string): Promise<void> {
  if (Platform.OS === 'web') {
    await AsyncStorage.removeItem(`@secure/${key}`);
    return;
  }
  await SecureStore.deleteItemAsync(key);
}

export async function loadLockConfig(): Promise<LockConfig> {
  try {
    const raw = await AsyncStorage.getItem(LOCK_CONFIG_KEY);
    if (!raw) return { ...DEFAULT_LOCK_CONFIG };
    const parsed = JSON.parse(raw) as Partial<LockConfig>;
    const hasPin = Boolean(await getSecret(PIN_HASH_KEY));
    return {
      enabled: Boolean(parsed.enabled) && hasPin,
      biometricEnabled: Boolean(parsed.biometricEnabled) && hasPin,
    };
  } catch {
    return { ...DEFAULT_LOCK_CONFIG };
  }
}

export async function saveLockConfig(config: LockConfig): Promise<void> {
  await AsyncStorage.setItem(LOCK_CONFIG_KEY, JSON.stringify(config));
}

export async function setAppPin(pin: string, enableBiometric = false): Promise<LockConfig> {
  await setSecret(PIN_HASH_KEY, hashPin(pin));
  const next: LockConfig = {
    enabled: true,
    biometricEnabled: enableBiometric,
  };
  await saveLockConfig(next);
  return next;
}

export async function verifyAppPin(pin: string): Promise<boolean> {
  const stored = await getSecret(PIN_HASH_KEY);
  if (!stored) return false;
  return stored === hashPin(pin);
}

export async function disableAppLock(): Promise<LockConfig> {
  await deleteSecret(PIN_HASH_KEY);
  const next: LockConfig = { enabled: false, biometricEnabled: false };
  await saveLockConfig(next);
  return next;
}

export async function checkBiometricAvailability(): Promise<{
  available: boolean;
  label: string;
}> {
  if (Platform.OS === 'web') {
    return { available: false, label: 'Biometrics' };
  }
  try {
    const hasHardware = await LocalAuthentication.hasHardwareAsync();
    const enrolled = await LocalAuthentication.isEnrolledAsync();
    if (!hasHardware || !enrolled) {
      return { available: false, label: 'Biometrics' };
    }
    const types = await LocalAuthentication.supportedAuthenticationTypesAsync();
    if (types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION)) {
      return { available: true, label: Platform.OS === 'ios' ? 'Face ID' : 'Face Unlock' };
    }
    return { available: true, label: 'Fingerprint' };
  } catch {
    return { available: false, label: 'Biometrics' };
  }
}

export async function promptBiometricUnlock(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    const res = await LocalAuthentication.authenticateAsync({
      promptMessage: 'Unlock ByajBook',
      fallbackLabel: 'Use PIN',
      cancelLabel: 'Cancel',
      disableDeviceFallback: false,
    });
    return res.success;
  } catch {
    return false;
  }
}
