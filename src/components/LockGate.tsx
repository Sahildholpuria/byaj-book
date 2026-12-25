import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, AppStateStatus, Platform, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors } from '../theme';
import {
  checkBiometricAvailability,
  LockConfig,
  promptBiometricUnlock,
  verifyAppPin,
} from '../storage/lockService';
import { PinKeypad } from './PinKeypad';

export function LockGate({
  config,
  children,
}: {
  config: LockConfig;
  children: React.ReactNode;
}) {
  const [unlocked, setUnlocked] = useState(!config.enabled);
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [bioAvailable, setBioAvailable] = useState(false);
  const [bioLabel, setBioLabel] = useState('Biometrics');
  const appStateRef = useRef<AppStateStatus>((AppState.currentState as AppStateStatus) || 'active');
  const didAutoPromptRef = useRef(false);

  // Sync unlock state when user enables/disables lock inside Settings
  useEffect(() => {
    if (!config.enabled) {
      setUnlocked(true);
      setPin('');
      setError('');
    }
  }, [config.enabled]);

  useEffect(() => {
    checkBiometricAvailability().then((info) => {
      setBioAvailable(info.available);
      setBioLabel(info.label);
    });
  }, []);

  const triggerBiometric = useCallback(async () => {
    if (!config.enabled || !config.biometricEnabled || !bioAvailable) return;
    const ok = await promptBiometricUnlock();
    if (ok) {
      setUnlocked(true);
      setPin('');
      setError('');
    }
  }, [config.enabled, config.biometricEnabled, bioAvailable]);

  // Auto-trigger biometric prompt once when locked screen shows
  useEffect(() => {
    if (config.enabled && !unlocked && config.biometricEnabled && bioAvailable) {
      if (!didAutoPromptRef.current) {
        didAutoPromptRef.current = true;
        triggerBiometric();
      }
    } else {
      didAutoPromptRef.current = false;
    }
  }, [config.enabled, unlocked, config.biometricEnabled, bioAvailable, triggerBiometric]);

  // Re-lock whenever the app returns from background on Android/iOS
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const sub = AppState.addEventListener('change', (nextState) => {
      const prev = appStateRef.current;
      appStateRef.current = nextState;
      if (config.enabled && prev === 'background' && nextState === 'active') {
        didAutoPromptRef.current = false;
        setUnlocked(false);
        setPin('');
        setError('');
      }
    });
    return () => sub.remove();
  }, [config.enabled]);

  const handlePinChange = async (next: string) => {
    setError('');
    setPin(next);
    if (next.length === 4) {
      const valid = await verifyAppPin(next);
      if (valid) {
        setUnlocked(true);
        setPin('');
      } else {
        setError('Incorrect PIN. Please try again.');
        setTimeout(() => setPin(''), 220);
      }
    }
  };

  if (!config.enabled || unlocked) {
    return <>{children}</>;
  }

  return (
    <SafeAreaView style={styles.lockScreen}>
      <View style={styles.center}>
        <PinKeypad
          title="Unlock ByajBook"
          subtitle="Enter your 4-digit PIN to view your khata"
          value={pin}
          onChange={handlePinChange}
          error={error}
          showBiometric={config.biometricEnabled && bioAvailable}
          biometricLabel={bioLabel}
          onBiometricPress={triggerBiometric}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  lockScreen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
