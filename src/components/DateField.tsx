import React, { useMemo, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, radius, shadow, spacing } from '../theme';
import { formatDisplayDate, getTodayISO, parseISODate } from '../utils/format';

const FULL_MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

function toISO(year: number, month1: number, day: number): string {
  return `${year}-${String(month1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function DateField({
  label,
  value,
  onChange,
  placeholder = 'Select date',
  optional = false,
  error,
}: {
  label: string;
  value: string;
  onChange: (isoDate: string) => void;
  placeholder?: string;
  optional?: boolean;
  error?: string;
}) {
  const todayISO = getTodayISO();
  const [open, setOpen] = useState(false);

  const initialParsed = parseISODate(value) ?? parseISODate(todayISO)!;
  const [viewYear, setViewYear] = useState(initialParsed.year);
  const [viewMonth, setViewMonth] = useState(initialParsed.month); // 1-12

  const openPicker = () => {
    const parsed = parseISODate(value) ?? parseISODate(getTodayISO())!;
    setViewYear(parsed.year);
    setViewMonth(parsed.month);
    setOpen(true);
  };

  const shiftMonth = (delta: number) => {
    const total = viewYear * 12 + (viewMonth - 1) + delta;
    setViewYear(Math.floor(total / 12));
    setViewMonth((total % 12) + 1);
  };

  const shiftYear = (delta: number) => {
    setViewYear((y) => Math.max(1990, Math.min(2100, y + delta)));
  };

  const calendarCells = useMemo(() => {
    const firstWeekday = new Date(Date.UTC(viewYear, viewMonth - 1, 1)).getUTCDay();
    const daysInMonth = new Date(Date.UTC(viewYear, viewMonth, 0)).getUTCDate();
    const cells: (number | null)[] = [];
    for (let i = 0; i < firstWeekday; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) cells.push(d);
    while (cells.length % 7 !== 0) cells.push(null);
    return cells;
  }, [viewYear, viewMonth]);

  const handleSelectDay = (day: number) => {
    onChange(toISO(viewYear, viewMonth, day));
    setOpen(false);
  };

  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>{label}</Text>
      <Pressable
        onPress={openPicker}
        style={({ pressed }) => [
          styles.trigger,
          error ? styles.triggerError : undefined,
          pressed && { opacity: 0.85 },
        ]}
      >
        <Ionicons
          name="calendar-outline"
          size={18}
          color={value ? colors.primary : colors.inkMuted}
          style={{ marginRight: 8 }}
        />
        <Text style={[styles.valueText, !value && { color: colors.inkMuted }]}>
          {value ? formatDisplayDate(value) : placeholder}
        </Text>
        {optional && value ? (
          <Pressable
            onPress={(e) => {
              e.stopPropagation();
              onChange('');
            }}
            hitSlop={10}
            style={{ paddingLeft: 6 }}
          >
            <Ionicons name="close-circle" size={18} color={colors.inkMuted} />
          </Pressable>
        ) : (
          <Ionicons name="chevron-down" size={16} color={colors.inkMuted} />
        )}
      </Pressable>
      {error ? <Text style={styles.errorText}>{error}</Text> : null}

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)}>
          <Pressable style={styles.sheet} onPress={() => undefined}>
            {/* Header Month + Year Nav */}
            <View style={styles.navRow}>
              <View style={styles.navGroup}>
                <Pressable onPress={() => shiftYear(-1)} style={styles.navBtn} hitSlop={6}>
                  <Ionicons name="play-back-outline" size={16} color={colors.inkSecondary} />
                </Pressable>
                <Pressable onPress={() => shiftMonth(-1)} style={styles.navBtn} hitSlop={6}>
                  <Ionicons name="chevron-back" size={20} color={colors.ink} />
                </Pressable>
              </View>

              <Text style={styles.monthTitle}>
                {FULL_MONTHS[viewMonth - 1]} {viewYear}
              </Text>

              <View style={styles.navGroup}>
                <Pressable onPress={() => shiftMonth(1)} style={styles.navBtn} hitSlop={6}>
                  <Ionicons name="chevron-forward" size={20} color={colors.ink} />
                </Pressable>
                <Pressable onPress={() => shiftYear(1)} style={styles.navBtn} hitSlop={6}>
                  <Ionicons name="play-forward-outline" size={16} color={colors.inkSecondary} />
                </Pressable>
              </View>
            </View>

            {/* Weekday labels */}
            <View style={styles.weekRow}>
              {WEEKDAYS.map((wd) => (
                <Text key={wd} style={styles.weekday}>
                  {wd}
                </Text>
              ))}
            </View>

            {/* Day grid */}
            <View style={styles.grid}>
              {calendarCells.map((day, idx) => {
                if (day === null) {
                  return <View key={`e_${idx}`} style={styles.dayCell} />;
                }
                const iso = toISO(viewYear, viewMonth, day);
                const selected = iso === value;
                const isToday = iso === todayISO;
                return (
                  <Pressable
                    key={iso}
                    onPress={() => handleSelectDay(day)}
                    style={[
                      styles.dayCell,
                      isToday && !selected && styles.dayToday,
                      selected && styles.daySelected,
                    ]}
                  >
                    <Text
                      style={[
                        styles.dayText,
                        isToday && !selected && { color: colors.primary, fontWeight: '800' },
                        selected && styles.dayTextSelected,
                      ]}
                    >
                      {day}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {/* Footer shortcuts */}
            <View style={styles.footer}>
              <Pressable
                onPress={() => {
                  onChange(todayISO);
                  setOpen(false);
                }}
                style={styles.footerChip}
              >
                <Text style={styles.footerChipText}>Today</Text>
              </Pressable>

              {optional ? (
                <Pressable
                  onPress={() => {
                    onChange('');
                    setOpen(false);
                  }}
                  style={[styles.footerChip, { backgroundColor: colors.surfaceMuted }]}
                >
                  <Text style={[styles.footerChipText, { color: colors.inkSecondary }]}>Clear</Text>
                </Pressable>
              ) : null}

              <View style={{ flex: 1 }} />
              <Pressable onPress={() => setOpen(false)} style={styles.doneBtn}>
                <Text style={styles.doneBtnText}>Close</Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginBottom: spacing.md,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.inkSecondary,
    marginBottom: 6,
  },
  trigger: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    minHeight: 46,
  },
  triggerError: {
    borderColor: colors.danger,
  },
  valueText: {
    flex: 1,
    fontSize: 15,
    fontWeight: '600',
    color: colors.ink,
  },
  errorText: {
    fontSize: 12,
    color: colors.danger,
    marginTop: 4,
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(18, 24, 20, 0.48)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  sheet: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    padding: spacing.lg,
    ...shadow.floating,
  },
  navRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  navGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  navBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: colors.ink,
  },
  weekRow: {
    flexDirection: 'row',
    marginBottom: 6,
  },
  weekday: {
    flex: 1,
    textAlign: 'center',
    fontSize: 12,
    fontWeight: '700',
    color: colors.inkMuted,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  dayCell: {
    width: `${100 / 7}%`,
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 999,
  },
  dayToday: {
    borderWidth: 1.5,
    borderColor: colors.primary,
  },
  daySelected: {
    backgroundColor: colors.primary,
  },
  dayText: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.ink,
  },
  dayTextSelected: {
    color: colors.white,
    fontWeight: '800',
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.md,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.surfaceMuted,
  },
  footerChip: {
    backgroundColor: colors.primarySoft,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radius.pill,
  },
  footerChipText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.primary,
  },
  doneBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  doneBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.inkSecondary,
  },
});
