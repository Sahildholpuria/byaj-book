import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useApp } from '../context/AppContext';
import { colors, radius, spacing } from '../theme';
import { DayCountRule, InterestType, RateUnit } from '../types';
import { calculateQuickByaj } from '../utils/byajEngine';
import {
  addMonthsISO,
  formatDuration,
  formatINR,
  getTodayISO,
  parseISODate,
  parseRupeesToPaise,
} from '../utils/format';
import { Card, Chip, InputField, SegmentedControl } from '../components/UI';
import { DateField } from '../components/DateField';

export function CalculatorScreen() {
  const { db } = useApp();
  const today = getTodayISO();

  const [amountInput, setAmountInput] = useState('100000');
  const [rateInput, setRateInput] = useState(String(db.settings.defaultRate || 2));
  const [rateUnit, setRateUnit] = useState<RateUnit>(db.settings.defaultRateUnit);
  const [interestType, setInterestType] = useState<InterestType>(db.settings.defaultInterestType);
  const [dayCountRule, setDayCountRule] = useState<DayCountRule>(db.settings.defaultDayCountRule);
  const [startDate, setStartDate] = useState(addMonthsISO(today, -12));
  const [endDate, setEndDate] = useState(today);

  const result = useMemo(() => {
    const principalPaise = parseRupeesToPaise(amountInput);
    const rate = Number(rateInput);
    if (
      !Number.isFinite(principalPaise) ||
      principalPaise <= 0 ||
      !Number.isFinite(rate) ||
      rate < 0 ||
      !parseISODate(startDate) ||
      !parseISODate(endDate)
    ) {
      return null;
    }
    return calculateQuickByaj({
      principalPaise,
      startDate,
      endDate,
      interestRate: rate,
      rateUnit,
      interestType,
      dayCountRule,
    });
  }, [amountInput, rateInput, rateUnit, interestType, dayCountRule, startDate, endDate]);

  const setPresetMonths = (months: number) => {
    setStartDate(today);
    setEndDate(addMonthsISO(today, months));
  };

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <Text style={styles.title}>Byaj Calculator</Text>
        <Text style={styles.subtitle}>Quick calculation without saving an entry</Text>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Result Card */}
        <View style={styles.resultCard}>
          <Text style={styles.resultLabel}>Total Amount Payable</Text>
          <Text style={styles.resultTotal}>
            {result ? formatINR(result.totalPaise) : '₹0'}
          </Text>
          <Text style={styles.resultDuration}>
            {result
              ? `Duration: ${formatDuration(result.months, result.days)} (${result.totalDays} days)`
              : 'Enter valid amount, rate & dates'}
          </Text>

          <View style={styles.resultGrid}>
            <View style={styles.resultBox}>
              <Text style={styles.boxK}>Principal</Text>
              <Text style={styles.boxV}>{result ? formatINR(result.principalPaise) : '—'}</Text>
            </View>
            <View style={styles.resultBox}>
              <Text style={styles.boxK}>Total Byaj</Text>
              <Text style={styles.boxV}>{result ? formatINR(result.interestPaise) : '—'}</Text>
            </View>
            <View style={styles.resultBox}>
              <Text style={styles.boxK}>Effective / yr</Text>
              <Text style={styles.boxV}>{result ? `${result.annualRatePercent}%` : '—'}</Text>
            </View>
          </View>
        </View>

        <Card>
          <InputField
            label="Principal Amount"
            prefix="₹"
            keyboardType="decimal-pad"
            value={amountInput}
            onChangeText={setAmountInput}
            placeholder="100000"
          />

          <InputField
            label="Interest Rate"
            keyboardType="decimal-pad"
            value={rateInput}
            onChangeText={setRateInput}
            placeholder="2"
          />

          <Text style={styles.label}>Rate Unit</Text>
          <View style={{ marginBottom: spacing.md }}>
            <SegmentedControl
              value={rateUnit}
              onChange={setRateUnit}
              options={[
                { label: '₹/100/mo', value: 'PER_100_MONTH' },
                { label: '%/mo', value: 'PER_MONTH' },
                { label: '%/yr', value: 'PER_YEAR' },
              ]}
            />
          </View>

          <Text style={styles.label}>Interest Method</Text>
          <View style={{ marginBottom: spacing.md }}>
            <SegmentedControl
              value={interestType}
              onChange={setInterestType}
              options={[
                { label: 'Simple', value: 'SIMPLE' },
                { label: 'Comp. Yearly', value: 'COMPOUND_YEARLY' },
                { label: 'Comp. Monthly', value: 'COMPOUND_MONTHLY' },
              ]}
            />
          </View>

          <Text style={styles.label}>Day Count Rule</Text>
          <View style={{ marginBottom: spacing.md }}>
            <SegmentedControl
              value={dayCountRule}
              onChange={setDayCountRule}
              options={[
                { label: '30-Day Month', value: 'MONTH_30_DAYS' },
                { label: 'Actual Days', value: 'ACTUAL_DAYS' },
              ]}
            />
          </View>

          <Text style={styles.label}>Quick Duration Presets</Text>
          <View style={styles.presets}>
            <Chip label="3 mo" active={false} onPress={() => setPresetMonths(3)} />
            <Chip label="6 mo" active={false} onPress={() => setPresetMonths(6)} />
            <Chip label="1 yr" active={false} onPress={() => setPresetMonths(12)} />
            <Chip label="2 yrs" active={false} onPress={() => setPresetMonths(24)} />
            <Chip label="5 yrs" active={false} onPress={() => setPresetMonths(60)} />
          </View>

          <View style={styles.dateRow}>
            <View style={{ flex: 1 }}>
              <DateField label="From Date" value={startDate} onChange={setStartDate} />
            </View>
            <View style={{ flex: 1 }}>
              <DateField label="To Date" value={endDate} onChange={setEndDate} />
            </View>
          </View>
        </Card>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  header: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
  },
  title: {
    fontSize: 24,
    fontWeight: '800',
    color: colors.ink,
  },
  subtitle: {
    fontSize: 12,
    color: colors.inkSecondary,
    marginTop: 1,
  },
  content: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xxxl,
  },
  resultCard: {
    backgroundColor: colors.primary,
    borderRadius: radius.xl,
    padding: spacing.xl,
    marginTop: spacing.sm,
    marginBottom: spacing.md,
  },
  resultLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#CBE4D8',
  },
  resultTotal: {
    fontSize: 34,
    fontWeight: '800',
    color: colors.white,
    marginTop: 4,
    letterSpacing: -0.5,
  },
  resultDuration: {
    fontSize: 12,
    color: '#CBE4D8',
    marginTop: 4,
  },
  resultGrid: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.lg,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.2)',
  },
  resultBox: {
    flex: 1,
  },
  boxK: {
    fontSize: 11,
    color: '#CBE4D8',
  },
  boxV: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.white,
    marginTop: 2,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.inkSecondary,
    marginBottom: 6,
  },
  presets: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  dateRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
});
