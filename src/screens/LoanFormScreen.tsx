import React, { useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../context/AppContext';
import { colors, radius, spacing } from '../theme';
import { DayCountRule, InterestType, Loan, LoanDirection, RateUnit } from '../types';
import {
  addMonthsISO,
  formatINR,
  getTodayISO,
  paiseToInputString,
  parseISODate,
  parseRupeesToPaise,
} from '../utils/format';
import { normalizeRate } from '../utils/byajEngine';
import {
  Card,
  Chip,
  InputField,
  PrimaryButton,
  SegmentedControl,
} from '../components/UI';
import { DateField } from '../components/DateField';

export function LoanFormScreen({
  editingLoan,
  preselectedPersonId,
  onClose,
  onSaved,
}: {
  editingLoan?: Loan;
  preselectedPersonId?: string;
  onClose: () => void;
  onSaved: (loanId: string) => void;
}) {
  const { db, addPerson, addLoan, updateLoan } = useApp();
  const isEditing = Boolean(editingLoan);

  const [direction, setDirection] = useState<LoanDirection>(
    editingLoan?.direction ?? 'GIVEN'
  );
  const [selectedPersonId, setSelectedPersonId] = useState<string>(
    editingLoan?.personId ?? preselectedPersonId ?? db.people[0]?.id ?? ''
  );
  const [creatingNewPerson, setCreatingNewPerson] = useState(
    !isEditing && !preselectedPersonId && db.people.length === 0
  );
  const [newPersonName, setNewPersonName] = useState('');
  const [newPersonPhone, setNewPersonPhone] = useState('');

  const [amountInput, setAmountInput] = useState(
    editingLoan ? paiseToInputString(editingLoan.principalPaise) : ''
  );
  const [rateInput, setRateInput] = useState(
    editingLoan ? String(editingLoan.interestRate) : String(db.settings.defaultRate || 2)
  );
  const [rateUnit, setRateUnit] = useState<RateUnit>(
    editingLoan?.rateUnit ?? db.settings.defaultRateUnit
  );
  const [interestType, setInterestType] = useState<InterestType>(
    editingLoan?.interestType ?? db.settings.defaultInterestType
  );
  const [dayCountRule, setDayCountRule] = useState<DayCountRule>(
    editingLoan?.dayCountRule ?? db.settings.defaultDayCountRule
  );
  const [startDate, setStartDate] = useState(editingLoan?.startDate ?? getTodayISO());
  const [dueDate, setDueDate] = useState(editingLoan?.dueDate ?? '');
  const [notes, setNotes] = useState(editingLoan?.notes ?? '');
  const [error, setError] = useState('');

  const preview = useMemo(() => {
    const principalPaise = parseRupeesToPaise(amountInput);
    const rate = Number(rateInput);
    if (!Number.isFinite(principalPaise) || principalPaise <= 0 || !Number.isFinite(rate) || rate <= 0) {
      return null;
    }
    const { monthlyRate, annualRate } = normalizeRate(rate, rateUnit);
    return {
      monthlyByajPaise: Math.round(principalPaise * monthlyRate),
      yearlyByajPaise: Math.round(principalPaise * annualRate),
      annualPercent: Number((annualRate * 100).toFixed(2)),
    };
  }, [amountInput, rateInput, rateUnit]);

  const applyDurationPreset = (months: number | null) => {
    if (months === null) {
      setDueDate('');
      return;
    }
    const base = parseISODate(startDate) ? startDate : getTodayISO();
    setDueDate(addMonthsISO(base, months));
  };

  const handleSave = () => {
    setError('');
    const principalPaise = parseRupeesToPaise(amountInput);
    if (!Number.isFinite(principalPaise) || principalPaise <= 0) {
      setError('Please enter a valid amount greater than ₹0.');
      return;
    }
    const rate = Number(rateInput);
    if (!Number.isFinite(rate) || rate < 0) {
      setError('Please enter a valid interest rate (0 or more).');
      return;
    }
    if (!parseISODate(startDate)) {
      setError('Start Date must be in YYYY-MM-DD format (e.g., 2026-12-25).');
      return;
    }
    if (dueDate.trim() && !parseISODate(dueDate.trim())) {
      setError('Due Date must be empty or in YYYY-MM-DD format.');
      return;
    }

    let finalPersonId = selectedPersonId;
    if (creatingNewPerson || !finalPersonId) {
      if (!newPersonName.trim()) {
        setError('Please select a person or enter a new person’s name.');
        return;
      }
      const created = addPerson({ name: newPersonName, phone: newPersonPhone });
      finalPersonId = created.id;
    }

    if (editingLoan) {
      updateLoan(editingLoan.id, {
        personId: finalPersonId,
        direction,
        principalPaise,
        startDate,
        dueDate: dueDate.trim(),
        interestRate: rate,
        rateUnit,
        interestType,
        dayCountRule,
        notes,
      });
      onSaved(editingLoan.id);
      return;
    }

    const createdLoan = addLoan({
      personId: finalPersonId,
      direction,
      principalPaise,
      startDate,
      dueDate: dueDate.trim() || undefined,
      interestRate: rate,
      rateUnit,
      interestType,
      dayCountRule,
      notes,
    });
    onSaved(createdLoan.id);
  };

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={styles.header}>
        <Pressable onPress={onClose} hitSlop={10} style={styles.closeBtn}>
          <Ionicons name="close" size={24} color={colors.ink} />
        </Pressable>
        <Text style={styles.title}>{isEditing ? 'Edit Entry' : 'New Byaj Entry'}</Text>
        <View style={{ width: 32 }} />
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.sectionLabel}>Entry Type</Text>
        <SegmentedControl
          value={direction}
          onChange={setDirection}
          options={[
            { label: 'Money Given (Diya)', value: 'GIVEN' },
            { label: 'Borrowed (Liya)', value: 'BORROWED' },
          ]}
        />

        {/* Person selector */}
        <View style={styles.section}>
          <View style={styles.personHeader}>
            <Text style={styles.sectionLabel}>Person</Text>
            {db.people.length > 0 ? (
              <Pressable onPress={() => setCreatingNewPerson((v) => !v)}>
                <Text style={styles.linkText}>
                  {creatingNewPerson ? 'Pick existing' : '+ Add new person'}
                </Text>
              </Pressable>
            ) : null}
          </View>

          {creatingNewPerson ? (
            <Card style={styles.innerCard}>
              <InputField
                label="Person Name *"
                placeholder="e.g., Suresh Kumar"
                value={newPersonName}
                onChangeText={setNewPersonName}
              />
              <InputField
                label="Phone (optional)"
                placeholder="e.g., 9876543210"
                keyboardType="phone-pad"
                value={newPersonPhone}
                onChangeText={setNewPersonPhone}
              />
            </Card>
          ) : (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.peopleChips}
            >
              {db.people.map((p) => (
                <Chip
                  key={p.id}
                  label={p.name}
                  active={selectedPersonId === p.id}
                  onPress={() => setSelectedPersonId(p.id)}
                />
              ))}
            </ScrollView>
          )}
        </View>

        <InputField
          label="Principal Amount (Mool Dhan) *"
          prefix="₹"
          placeholder="e.g., 100000"
          keyboardType="decimal-pad"
          value={amountInput}
          onChangeText={setAmountInput}
        />

        <InputField
          label="Interest Rate (Byaj Dar) *"
          placeholder={rateUnit === 'PER_YEAR' ? 'e.g., 12' : 'e.g., 2'}
          keyboardType="decimal-pad"
          value={rateInput}
          onChangeText={setRateInput}
          hint={
            rateUnit === 'PER_100_MONTH'
              ? 'Traditional Saikda: ₹2 means ₹2 per ₹100 every month (24%/yr).'
              : undefined
          }
        />

        <Text style={styles.sectionLabel}>Rate Unit</Text>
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

        {preview ? (
          <View style={styles.previewBox}>
            <Text style={styles.previewTitle}>Quick Byaj Preview</Text>
            <View style={styles.previewRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.previewVal}>{formatINR(preview.monthlyByajPaise)}</Text>
                <Text style={styles.previewSub}>per month</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.previewVal}>{formatINR(preview.yearlyByajPaise)}</Text>
                <Text style={styles.previewSub}>per year ({preview.annualPercent}%)</Text>
              </View>
            </View>
          </View>
        ) : null}

        <Text style={styles.sectionLabel}>Interest Method</Text>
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

        <Text style={styles.sectionLabel}>Day Count Rule</Text>
        <View style={{ marginBottom: spacing.md }}>
          <SegmentedControl
            value={dayCountRule}
            onChange={setDayCountRule}
            options={[
              { label: '30-Day Month', value: 'MONTH_30_DAYS' },
              { label: 'Actual Calendar Days', value: 'ACTUAL_DAYS' },
            ]}
          />
        </View>

        <DateField
          label="Start Date *"
          value={startDate}
          onChange={setStartDate}
        />

        <Text style={styles.sectionLabel}>Target Return / Due Date (optional)</Text>
        <View style={styles.presetsRow}>
          <Chip label="Open" active={!dueDate} onPress={() => applyDurationPreset(null)} />
          <Chip label="6 mo" active={false} onPress={() => applyDurationPreset(6)} />
          <Chip label="1 yr" active={false} onPress={() => applyDurationPreset(12)} />
          <Chip label="2 yrs" active={false} onPress={() => applyDurationPreset(24)} />
        </View>
        <DateField
          label="Due Date"
          value={dueDate}
          onChange={setDueDate}
          placeholder="Open-ended (no due date)"
          optional
        />

        <InputField
          label="Notes / Paper Slip Details (optional)"
          placeholder="e.g., Cash given with witness, diary page 14"
          value={notes}
          onChangeText={setNotes}
          multiline
          style={{ minHeight: 68, textAlignVertical: 'top' }}
        />

        {error ? (
          <View style={styles.errorBanner}>
            <Ionicons name="alert-circle" size={18} color={colors.danger} />
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}

        <PrimaryButton
          title={isEditing ? 'Save Changes' : 'Save Entry to Khata'}
          onPress={handleSave}
          icon="checkmark-circle-outline"
          style={{ marginTop: spacing.sm, marginBottom: spacing.xxxl }}
        />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: colors.surface,
  },
  closeBtn: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.ink,
  },
  content: {
    padding: spacing.lg,
  },
  section: {
    marginTop: spacing.md,
    marginBottom: spacing.md,
  },
  sectionLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.inkSecondary,
    marginBottom: 6,
  },
  personHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  linkText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.primary,
    marginBottom: 6,
  },
  innerCard: {
    padding: spacing.md,
    backgroundColor: colors.surface,
  },
  peopleChips: {
    gap: spacing.sm,
    paddingVertical: 4,
  },
  previewBox: {
    backgroundColor: colors.primarySoft,
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: '#C5E2D4',
  },
  previewTitle: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.primary,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    marginBottom: 6,
  },
  previewRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  previewVal: {
    fontSize: 18,
    fontWeight: '800',
    color: colors.primary,
  },
  previewSub: {
    fontSize: 12,
    color: colors.inkSecondary,
  },
  presetsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.dangerSoft,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: 8,
    marginBottom: spacing.sm,
  },
  errorText: {
    flex: 1,
    color: colors.danger,
    fontSize: 13,
    fontWeight: '600',
  },
});
