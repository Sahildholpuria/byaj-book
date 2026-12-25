import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, radius, spacing } from '../theme';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'bio', '0', 'del'] as const;

export function PinKeypad({
  value,
  onChange,
  title,
  subtitle,
  error,
  showBiometric = false,
  biometricLabel = 'Biometrics',
  onBiometricPress,
}: {
  value: string;
  onChange: (next: string) => void;
  title: string;
  subtitle?: string;
  error?: string;
  showBiometric?: boolean;
  biometricLabel?: string;
  onBiometricPress?: () => void;
}) {
  const handlePress = (key: (typeof KEYS)[number]) => {
    if (key === 'del') {
      if (value.length > 0) onChange(value.slice(0, -1));
      return;
    }
    if (key === 'bio') {
      if (showBiometric && onBiometricPress) onBiometricPress();
      return;
    }
    if (value.length < 4) {
      onChange(value + key);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.iconBadge}>
        <Ionicons name="lock-closed" size={26} color={colors.primary} />
      </View>
      <Text style={styles.title}>{title}</Text>
      {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}

      {/* 4 PIN dots */}
      <View style={styles.dotsRow}>
        {[0, 1, 2, 3].map((idx) => {
          const filled = idx < value.length;
          return (
            <View
              key={idx}
              style={[
                styles.dot,
                filled && styles.dotFilled,
                error ? styles.dotError : undefined,
              ]}
            />
          );
        })}
      </View>

      <Text style={styles.errorText}>{error || ' '}</Text>

      {/* Keypad */}
      <View style={styles.pad}>
        {KEYS.map((key) => {
          if (key === 'bio' && !showBiometric) {
            return <View key={key} style={styles.keyEmpty} />;
          }
          return (
            <Pressable
              key={key}
              onPress={() => handlePress(key)}
              style={({ pressed }) => [
                styles.key,
                key === 'bio' || key === 'del' ? styles.keyGhost : undefined,
                pressed && styles.keyPressed,
              ]}
              accessibilityLabel={
                key === 'del' ? 'Delete' : key === 'bio' ? `Unlock with ${biometricLabel}` : key
              }
            >
              {key === 'del' ? (
                <Ionicons name="backspace-outline" size={24} color={colors.ink} />
              ) : key === 'bio' ? (
                <Ionicons
                  name={biometricLabel.includes('Face') ? 'scan-outline' : 'finger-print-outline'}
                  size={26}
                  color={colors.primary}
                />
              ) : (
                <Text style={styles.keyText}>{key}</Text>
              )}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
    width: '100%',
    maxWidth: 340,
    alignSelf: 'center',
  },
  iconBadge: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
    color: colors.ink,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 13,
    color: colors.inkSecondary,
    textAlign: 'center',
    marginTop: 4,
  },
  dotsRow: {
    flexDirection: 'row',
    gap: 18,
    marginTop: spacing.xl,
    marginBottom: spacing.sm,
  },
  dot: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: colors.borderStrong,
    backgroundColor: 'transparent',
  },
  dotFilled: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  dotError: {
    borderColor: colors.danger,
  },
  errorText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.danger,
    minHeight: 20,
    marginBottom: spacing.md,
    textAlign: 'center',
  },
  pad: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    width: 264,
    gap: 14,
  },
  key: {
    width: 74,
    height: 74,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyGhost: {
    backgroundColor: 'transparent',
    borderColor: 'transparent',
  },
  keyEmpty: {
    width: 74,
    height: 74,
  },
  keyPressed: {
    backgroundColor: colors.primarySoft,
  },
  keyText: {
    fontSize: 26,
    fontWeight: '700',
    color: colors.ink,
  },
});
