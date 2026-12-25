import React, { useMemo, useState } from 'react';
import {
  Alert,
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
import { Loan, TransactionType } from '../types';
import { calculateLoanSummary } from '../utils/byajEngine';
import {
  formatDayCountLabel,
  formatDisplayDate,
  formatDuration,
  formatINR,
  formatInterestTypeLabel,
  formatRateLabel,
  getTodayISO,
  paiseToInputString,
  parseISODate,
  parseRupeesToPaise,
} from '../utils/format';
import { exportPdfStatement, shareTextSummary } from '../services/shareStatement';
import {
  Badge,
  BottomSheetModal,
  Card,
  InputField,
  PrimaryButton,
} from '../components/UI';
import { DateField } from '../components/DateField';

const TX_META: Record<
  TransactionType,
  { title: string; subtitle: string; icon: keyof typeof Ionicons.glyphMap; color: string }
> = {
  INTEREST_PAYMENT: {
    title: 'Byaj Received',
    subtitle: 'Reduces interest due only',
    icon: 'cash-outline',
    color: colors.primary,
  },
  PARTIAL_PRINCIPAL: {
    title: 'Principal Returned',
    subtitle: 'Lowers balance for future byaj',
    icon: 'arrow-down-circle-outline',
    color: colors.given,
  },
  TOP_UP: {
    title: 'Add More (Top-Up)',
    subtitle: 'Adds extra money to principal',
    icon: 'add-circle-outline',
    color: colors.amber,
  },
  SETTLEMENT: {
    title: 'Full Settlement',
    subtitle: 'Marks this loan as closed',
    icon: 'checkmark-done-circle-outline',
    color: colors.primary,
  },
};

export function LoanDetailScreen({
  loanId,
  onBack,
  onEdit,
}: {
  loanId: string;
  onBack: () => void;
  onEdit: (loan: Loan) => void;
}) {
  const { db, addTransaction, deleteTransaction, deleteLoan, reopenLoan } = useApp();
  const [txModalType, setTxModalType] = useState<TransactionType | null>(null);
  const [txAmount, setTxAmount] = useState('');
  const [txDate, setTxDate] = useState(getTodayISO());
  const [txNote, setTxNote] = useState('');
  const [txError, setTxError] = useState('');
  const [shareStatus, setShareStatus] = useState<string | null>(null);

  const loan = db.loans.find((l) => l.id === loanId);
  const person = loan ? db.people.find((p) => p.id === loan.personId) : undefined;
  const today = getTodayISO();

  const summary = useMemo(() => {
    if (!loan) return null;
    return calculateLoanSummary(loan, db.transactions, today);
  }, [loan, db.transactions, today]);

  if (!loan || !summary) {
    return (
      <View style={[styles.screen, { justifyContent: 'center', alignItems: 'center', padding: 24 }]}>
        <Text style={{ fontSize: 16, fontWeight: '700', color: colors.ink }}>Entry not found</Text>
        <PrimaryButton title="Go Back" onPress={onBack} style={{ marginTop: 16 }} />
      </View>
    );
  }

  const isGiven = loan.direction === 'GIVEN';
  const isSettled = loan.status === 'SETTLED';

  const openTxSheet = (type: TransactionType) => {
    setTxModalType(type);
    setTxDate(getTodayISO());
    setTxNote('');
    setTxError('');
    if (type === 'SETTLEMENT') {
      setTxAmount(paiseToInputString(summary.totalPayablePaise));
    } else if (type === 'INTEREST_PAYMENT' && summary.interestDuePaise > 0) {
      setTxAmount(paiseToInputString(summary.interestDuePaise));
    } else {
      setTxAmount('');
    }
  };

  const handleSaveTx = () => {
    if (!txModalType) return;
    const paise = parseRupeesToPaise(txAmount);
    if (!Number.isFinite(paise) || (txModalType !== 'SETTLEMENT' && paise <= 0) || paise < 0) {
      setTxError('Please enter a valid rupee amount.');
      return;
    }
    if (!parseISODate(txDate)) {
      setTxError('Date must be in YYYY-MM-DD format.');
      return;
    }
    addTransaction({
      loanId: loan.id,
      type: txModalType,
      amountPaise: paise,
      date: txDate,
      note: txNote,
    });
    setTxModalType(null);
  };

  const confirmDeleteTx = (txId: string, label: string) => {
    const msg = `Remove "${label}" entry from this ledger? Byaj will recalculate automatically.`;
    if (Platform.OS === 'web') {
      if (globalThis.confirm?.(msg)) deleteTransaction(txId);
      return;
    }
    Alert.alert('Remove Entry', msg, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => deleteTransaction(txId) },
    ]);
  };

  const confirmDeleteLoan = () => {
    const msg = `Delete this entire ledger for ${person?.name ?? 'this person'}? This cannot be undone.`;
    if (Platform.OS === 'web') {
      if (globalThis.confirm?.(msg)) {
        deleteLoan(loan.id);
        onBack();
      }
      return;
    }
    Alert.alert('Delete Ledger', msg, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          deleteLoan(loan.id);
          onBack();
        },
      },
    ]);
  };

  const handleShareText = async () => {
    try {
      await shareTextSummary(loan, person, summary);
    } catch {
      setShareStatus('Could not open share menu.');
    }
  };

  const handleExportPdf = async () => {
    try {
      const result = await exportPdfStatement(loan, person, summary);
      if (result.message) {
        setShareStatus(result.message);
        setTimeout(() => setShareStatus(null), 3500);
      }
    } catch {
      setShareStatus('Could not generate PDF statement.');
    }
  };

  return (
    <View style={styles.screen}>
      {/* Header */}
      <View style={styles.header}>
        <Pressable onPress={onBack} hitSlop={10} style={styles.iconBtn}>
          <Ionicons name="arrow-back" size={24} color={colors.ink} />
        </Pressable>
        <View style={{ flex: 1, marginHorizontal: 8 }}>
          <Text style={styles.headerTitle} numberOfLines={1}>
            {person?.name ?? 'Ledger'}
          </Text>
          <Text style={styles.headerSub}>
            {isGiven ? 'Money Given (Diya)' : 'Money Borrowed (Liya)'}
          </Text>
        </View>
        <Pressable onPress={() => onEdit(loan)} hitSlop={10} style={styles.iconBtn}>
          <Ionicons name="create-outline" size={22} color={colors.ink} />
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* Main Balance Summary Card */}
        <View
          style={[
            styles.balanceCard,
            {
              backgroundColor: isSettled
                ? colors.settled
                : isGiven
                  ? colors.primary
                  : colors.borrowed,
            },
          ]}
        >
          <View style={styles.balanceTop}>
            <Text style={styles.balanceLabel}>
              {isSettled ? 'Settled — Balance Due' : isGiven ? 'Total Due to You' : 'Total You Owe'}
            </Text>
            <Badge
              label={isSettled ? 'SETTLED' : summary.isOverdue ? 'OVERDUE' : 'ACTIVE'}
              tone={isSettled ? 'settled' : summary.isOverdue ? 'danger' : 'amber'}
            />
          </View>
          <Text style={styles.balanceValue}>{formatINR(summary.totalPayablePaise)}</Text>
          <Text style={styles.balanceDuration}>
            {formatDisplayDate(loan.startDate)} → {formatDisplayDate(summary.asOfDate)} (
            {formatDuration(summary.elapsedMonths, summary.elapsedDaysRemainder)})
          </Text>

          <View style={styles.balanceGrid}>
            <View style={styles.balanceStat}>
              <Text style={styles.statK}>Principal Left</Text>
              <Text style={styles.statV}>{formatINR(summary.currentPrincipalPaise)}</Text>
            </View>
            <View style={styles.balanceStat}>
              <Text style={styles.statK}>Byaj Due</Text>
              <Text style={styles.statV}>{formatINR(summary.interestDuePaise)}</Text>
            </View>
            <View style={styles.balanceStat}>
              <Text style={styles.statK}>Total Accrued</Text>
              <Text style={styles.statV}>{formatINR(summary.totalInterestAccruedPaise)}</Text>
            </View>
          </View>
        </View>

        {/* Quick Actions Grid */}
        {!isSettled ? (
          <View style={styles.actionGrid}>
            <Pressable style={styles.actionTile} onPress={() => openTxSheet('INTEREST_PAYMENT')}>
              <Ionicons name="cash-outline" size={22} color={colors.primary} />
              <Text style={styles.actionTileLabel}>Byaj Paid</Text>
            </Pressable>
            <Pressable style={styles.actionTile} onPress={() => openTxSheet('PARTIAL_PRINCIPAL')}>
              <Ionicons name="arrow-down-circle-outline" size={22} color={colors.given} />
              <Text style={styles.actionTileLabel}>Principal Paid</Text>
            </Pressable>
            <Pressable style={styles.actionTile} onPress={() => openTxSheet('TOP_UP')}>
              <Ionicons name="add-circle-outline" size={22} color={colors.amber} />
              <Text style={styles.actionTileLabel}>Add More</Text>
            </Pressable>
            <Pressable style={styles.actionTile} onPress={() => openTxSheet('SETTLEMENT')}>
              <Ionicons name="checkmark-done-circle-outline" size={22} color={colors.primary} />
              <Text style={styles.actionTileLabel}>Settle</Text>
            </Pressable>
          </View>
        ) : (
          <PrimaryButton
            title="Reopen This Ledger"
            variant="secondary"
            icon="refresh-outline"
            onPress={() => reopenLoan(loan.id)}
            style={{ marginBottom: spacing.md }}
          />
        )}

        {/* Terms & Share */}
        <Card style={{ marginBottom: spacing.md }}>
          <Text style={styles.cardHeading}>Terms &amp; Summary</Text>
          <DetailRow label="Interest Rate" value={formatRateLabel(loan.interestRate, loan.rateUnit)} />
          <DetailRow
            label="Calculation Method"
            value={`${formatInterestTypeLabel(loan.interestType)} · ${formatDayCountLabel(loan.dayCountRule)}`}
          />
          <DetailRow label="Original Principal" value={formatINR(summary.originalPrincipalPaise)} />
          {summary.totalTopUpsPaise > 0 ? (
            <DetailRow label="Added Top-Ups" value={`+${formatINR(summary.totalTopUpsPaise)}`} />
          ) : null}
          {summary.totalPrincipalRepaidPaise > 0 ? (
            <DetailRow
              label="Principal Repaid"
              value={`-${formatINR(summary.totalPrincipalRepaidPaise)}`}
            />
          ) : null}
          {summary.totalInterestPaidPaise > 0 ? (
            <DetailRow label="Byaj Paid" value={`-${formatINR(summary.totalInterestPaidPaise)}`} />
          ) : null}
          {loan.dueDate ? (
            <DetailRow label="Target Due Date" value={formatDisplayDate(loan.dueDate)} />
          ) : null}
          {person?.phone ? <DetailRow label="Phone" value={person.phone} /> : null}
          {loan.notes ? <DetailRow label="Note" value={loan.notes} /> : null}

          <View style={styles.shareRow}>
            <PrimaryButton
              title="Share Summary"
              icon="logo-whatsapp"
              variant="secondary"
              onPress={handleShareText}
              style={{ flex: 1 }}
            />
            <PrimaryButton
              title="Export PDF"
              icon="document-outline"
              variant="outline"
              onPress={handleExportPdf}
              style={{ flex: 1 }}
            />
          </View>
          {shareStatus ? <Text style={styles.shareStatus}>{shareStatus}</Text> : null}
        </Card>

        {/* Notebook Timeline */}
        <Card style={{ marginBottom: spacing.md }}>
          <Text style={styles.cardHeading}>Notebook Timeline ({summary.timeline.length})</Text>
          {summary.timeline.map((item, idx) => {
            const isStart = item.kind === 'START';
            const isTopUp = item.kind === 'TOP_UP';
            const amountColor = isStart || isTopUp ? colors.ink : colors.given;

            return (
              <View
                key={item.id}
                style={[styles.timelineItem, idx === summary.timeline.length - 1 && { borderBottomWidth: 0 }]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.timelineLabel}>{item.label}</Text>
                  <Text style={styles.timelineDate}>{formatDisplayDate(item.date)}</Text>
                  {item.note ? <Text style={styles.timelineNote}>{item.note}</Text> : null}
                  {!isStart ? (
                    <Text style={styles.timelineSub}>
                      Principal after: {formatINR(item.principalAfterPaise)}
                    </Text>
                  ) : null}
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={[styles.timelineAmount, { color: amountColor }]}>
                    {isStart ? '' : isTopUp ? '+' : '-'}
                    {formatINR(item.amountPaise)}
                  </Text>
                  {!isStart ? (
                    <Pressable
                      onPress={() => confirmDeleteTx(item.id, item.label)}
                      hitSlop={8}
                      style={{ marginTop: 4 }}
                    >
                      <Ionicons name="trash-outline" size={16} color={colors.inkMuted} />
                    </Pressable>
                  ) : null}
                </View>
              </View>
            );
          })}
        </Card>

        <PrimaryButton
          title="Delete Entire Entry"
          variant="outline"
          icon="trash-outline"
          onPress={confirmDeleteLoan}
          style={{ marginBottom: spacing.xxxl }}
        />
      </ScrollView>

      {/* Record Transaction Sheet */}
      <BottomSheetModal
        visible={txModalType !== null}
        title={txModalType ? TX_META[txModalType].title : ''}
        onClose={() => setTxModalType(null)}
      >
        {txModalType ? (
          <View>
            <Text style={styles.modalHint}>{TX_META[txModalType].subtitle}</Text>
            {txModalType === 'INTEREST_PAYMENT' ? (
              <View style={styles.infoPill}>
                <Text style={styles.infoPillText}>
                  Current Byaj due: {formatINR(summary.interestDuePaise)}
                </Text>
              </View>
            ) : null}
            {txModalType === 'SETTLEMENT' ? (
              <View style={styles.infoPill}>
                <Text style={styles.infoPillText}>
                  Suggested settlement: {formatINR(summary.totalPayablePaise)} (Principal{' '}
                  {formatINR(summary.currentPrincipalPaise)} + Byaj{' '}
                  {formatINR(summary.interestDuePaise)})
                </Text>
              </View>
            ) : null}

            <InputField
              label="Amount *"
              prefix="₹"
              placeholder="e.g., 5000"
              keyboardType="decimal-pad"
              value={txAmount}
              onChangeText={setTxAmount}
            />
            <DateField
              label="Date *"
              value={txDate}
              onChange={setTxDate}
            />
            <InputField
              label="Note / Payment Mode (optional)"
              placeholder="e.g., Paid via PhonePe / Cash"
              value={txNote}
              onChangeText={setTxNote}
            />

            {txError ? <Text style={styles.txError}>{txError}</Text> : null}

            <PrimaryButton
              title={txModalType === 'SETTLEMENT' ? 'Confirm & Close Loan' : 'Save Record'}
              onPress={handleSaveTx}
              icon="checkmark-circle-outline"
              style={{ marginTop: spacing.sm }}
            />
          </View>
        ) : null}
      </BottomSheetModal>
    </View>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.detailRow}>
      <Text style={styles.detailK}>{label}</Text>
      <Text style={styles.detailV}>{value}</Text>
    </View>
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
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  iconBtn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: colors.ink,
  },
  headerSub: {
    fontSize: 12,
    color: colors.inkSecondary,
  },
  content: {
    padding: spacing.lg,
  },
  balanceCard: {
    borderRadius: radius.xl,
    padding: spacing.xl,
    marginBottom: spacing.md,
  },
  balanceTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  balanceLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.85)',
  },
  balanceValue: {
    fontSize: 34,
    fontWeight: '800',
    color: colors.white,
    marginTop: 4,
    letterSpacing: -0.5,
  },
  balanceDuration: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.82)',
    marginTop: 4,
  },
  balanceGrid: {
    flexDirection: 'row',
    marginTop: spacing.lg,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.2)',
    gap: spacing.sm,
  },
  balanceStat: {
    flex: 1,
  },
  statK: {
    fontSize: 11,
    color: 'rgba(255,255,255,0.78)',
  },
  statV: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.white,
    marginTop: 2,
  },
  actionGrid: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  actionTile: {
    flex: 1,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingVertical: 12,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionTileLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.ink,
    marginTop: 5,
    textAlign: 'center',
  },
  cardHeading: {
    fontSize: 14,
    fontWeight: '800',
    color: colors.ink,
    marginBottom: spacing.md,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingVertical: 7,
    borderBottomWidth: 1,
    borderBottomColor: colors.surfaceMuted,
  },
  detailK: {
    fontSize: 13,
    color: colors.inkSecondary,
  },
  detailV: {
    flex: 1,
    textAlign: 'right',
    fontSize: 13,
    fontWeight: '600',
    color: colors.ink,
  },
  shareRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.lg,
  },
  shareStatus: {
    marginTop: spacing.sm,
    fontSize: 12,
    color: colors.primary,
    textAlign: 'center',
    fontWeight: '600',
  },
  timelineItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.surfaceMuted,
  },
  timelineLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.ink,
  },
  timelineDate: {
    fontSize: 12,
    color: colors.inkSecondary,
    marginTop: 2,
  },
  timelineNote: {
    fontSize: 12,
    color: colors.inkSecondary,
    fontStyle: 'italic',
    marginTop: 2,
  },
  timelineSub: {
    fontSize: 11,
    color: colors.inkMuted,
    marginTop: 2,
  },
  timelineAmount: {
    fontSize: 15,
    fontWeight: '800',
  },
  modalHint: {
    fontSize: 13,
    color: colors.inkSecondary,
    marginBottom: spacing.md,
  },
  infoPill: {
    backgroundColor: colors.primarySoft,
    padding: spacing.md,
    borderRadius: radius.md,
    marginBottom: spacing.md,
  },
  infoPillText: {
    fontSize: 13,
    color: colors.primary,
    fontWeight: '600',
  },
  txError: {
    fontSize: 13,
    color: colors.danger,
    fontWeight: '600',
    marginBottom: spacing.sm,
  },
});
