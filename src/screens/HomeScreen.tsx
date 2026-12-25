import React, { useMemo, useState } from 'react';
import {
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../context/AppContext';
import { colors, radius, shadow, spacing } from '../theme';
import { calculateLoanSummary } from '../utils/byajEngine';
import {
  formatDuration,
  formatINR,
  formatRateLabel,
  getTodayISO,
} from '../utils/format';
import { Badge, Card, Chip, EmptyState } from '../components/UI';

type FilterKey = 'ACTIVE' | 'GIVEN' | 'BORROWED' | 'OVERDUE' | 'SETTLED' | 'ALL';

export function HomeScreen({
  onAddLoan,
  onOpenLoan,
}: {
  onAddLoan: () => void;
  onOpenLoan: (loanId: string) => void;
}) {
  const { db, loadDemoData } = useApp();
  const [filter, setFilter] = useState<FilterKey>('ACTIVE');
  const [query, setQuery] = useState('');

  const today = getTodayISO();

  const personMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of db.people) {
      map.set(p.id, p.name);
    }
    return map;
  }, [db.people]);

  const enrichedLoans = useMemo(() => {
    return db.loans
      .map((loan) => ({
        loan,
        personName: personMap.get(loan.personId) ?? 'Unknown',
        summary: calculateLoanSummary(loan, db.transactions, today),
      }))
      .sort((a, b) => {
        if (a.loan.status !== b.loan.status) {
          return a.loan.status === 'ACTIVE' ? -1 : 1;
        }
        return b.loan.createdAt.localeCompare(a.loan.createdAt);
      });
  }, [db.loans, db.transactions, personMap, today]);

  const totals = useMemo(() => {
    let givenPrincipal = 0;
    let givenInterestDue = 0;
    let borrowedTotalDue = 0;
    let activeCount = 0;
    let overdueCount = 0;

    for (const item of enrichedLoans) {
      if (item.loan.status !== 'ACTIVE') continue;
      activeCount += 1;
      if (item.summary.isOverdue) overdueCount += 1;
      if (item.loan.direction === 'GIVEN') {
        givenPrincipal += item.summary.currentPrincipalPaise;
        givenInterestDue += item.summary.interestDuePaise;
      } else {
        borrowedTotalDue += item.summary.totalPayablePaise;
      }
    }

    return {
      givenPrincipal,
      givenInterestDue,
      givenTotalDue: givenPrincipal + givenInterestDue,
      borrowedTotalDue,
      activeCount,
      overdueCount,
    };
  }, [enrichedLoans]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return enrichedLoans.filter(({ loan, personName, summary }) => {
      if (filter === 'ACTIVE' && loan.status !== 'ACTIVE') return false;
      if (filter === 'GIVEN' && !(loan.status === 'ACTIVE' && loan.direction === 'GIVEN')) {
        return false;
      }
      if (filter === 'BORROWED' && !(loan.status === 'ACTIVE' && loan.direction === 'BORROWED')) {
        return false;
      }
      if (filter === 'OVERDUE' && !summary.isOverdue) return false;
      if (filter === 'SETTLED' && loan.status !== 'SETTLED') return false;
      if (!q) return true;
      return (
        personName.toLowerCase().includes(q) ||
        (loan.notes?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [enrichedLoans, filter, query]);

  return (
    <View style={styles.screen}>
      {/* Top Header */}
      <View style={styles.header}>
        <View>
          <Text style={styles.brand}>ByajBook</Text>
          <Text style={styles.subtitle}>Simple personal lending notebook</Text>
        </View>
        <Pressable onPress={onAddLoan} style={styles.headerAddBtn} accessibilityLabel="Add Entry">
          <Ionicons name="add" size={20} color={colors.white} />
          <Text style={styles.headerAddText}>New</Text>
        </Pressable>
      </View>

      <FlatList
        data={filtered}
        keyExtractor={(item) => item.loan.id}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.listContent}
        ListHeaderComponent={
          <View>
            {/* Hero Summary Card */}
            <View style={styles.heroCard}>
              <Text style={styles.heroLabel}>Total Receivable (Diya + Byaj)</Text>
              <Text style={styles.heroValue}>{formatINR(totals.givenTotalDue)}</Text>
              <View style={styles.heroDivider} />
              <View style={styles.heroRow}>
                <View style={styles.heroStat}>
                  <Text style={styles.heroStatLabel}>Principal Out</Text>
                  <Text style={styles.heroStatValue}>{formatINR(totals.givenPrincipal)}</Text>
                </View>
                <View style={styles.heroStat}>
                  <Text style={styles.heroStatLabel}>Byaj Accrued</Text>
                  <Text style={styles.heroStatValue}>{formatINR(totals.givenInterestDue)}</Text>
                </View>
                <View style={styles.heroStat}>
                  <Text style={styles.heroStatLabel}>Borrowed (Liya)</Text>
                  <Text style={[styles.heroStatValue, { color: '#FFD4CA' }]}>
                    {formatINR(totals.borrowedTotalDue)}
                  </Text>
                </View>
              </View>
            </View>

            {/* Search bar (only shown when there are loans) */}
            {db.loans.length > 0 ? (
              <>
                <View style={styles.searchBox}>
                  <Ionicons name="search" size={18} color={colors.inkMuted} />
                  <TextInput
                    value={query}
                    onChangeText={setQuery}
                    placeholder="Search person or note..."
                    placeholderTextColor={colors.inkMuted}
                    style={styles.searchInput}
                  />
                  {query ? (
                    <Pressable onPress={() => setQuery('')} hitSlop={8}>
                      <Ionicons name="close-circle" size={18} color={colors.inkMuted} />
                    </Pressable>
                  ) : null}
                </View>

                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.chipsRow}
                >
                  <Chip
                    label={`Active (${totals.activeCount})`}
                    active={filter === 'ACTIVE'}
                    onPress={() => setFilter('ACTIVE')}
                  />
                  <Chip
                    label="Given (Diya)"
                    active={filter === 'GIVEN'}
                    onPress={() => setFilter('GIVEN')}
                  />
                  <Chip
                    label="Borrowed (Liya)"
                    active={filter === 'BORROWED'}
                    onPress={() => setFilter('BORROWED')}
                  />
                  {totals.overdueCount > 0 ? (
                    <Chip
                      label={`Overdue (${totals.overdueCount})`}
                      active={filter === 'OVERDUE'}
                      onPress={() => setFilter('OVERDUE')}
                    />
                  ) : null}
                  <Chip
                    label="Settled"
                    active={filter === 'SETTLED'}
                    onPress={() => setFilter('SETTLED')}
                  />
                  <Chip
                    label="All"
                    active={filter === 'ALL'}
                    onPress={() => setFilter('ALL')}
                  />
                </ScrollView>
              </>
            ) : null}
          </View>
        }
        renderItem={({ item }) => {
          const { loan, personName, summary } = item;
          const isGiven = loan.direction === 'GIVEN';
          const isSettled = loan.status === 'SETTLED';

          return (
            <Pressable
              onPress={() => onOpenLoan(loan.id)}
              style={({ pressed }) => [pressed && { opacity: 0.9 }]}
            >
              <Card style={styles.loanCard}>
                <View style={styles.loanTopRow}>
                  <View style={{ flex: 1, paddingRight: 8 }}>
                    <Text style={styles.personName} numberOfLines={1}>
                      {personName}
                    </Text>
                    <Text style={styles.loanMeta}>
                      {formatRateLabel(loan.interestRate, loan.rateUnit)} ·{' '}
                      {formatDuration(summary.elapsedMonths, summary.elapsedDaysRemainder)}
                    </Text>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text
                      style={[
                        styles.loanTotal,
                        isSettled
                          ? { color: colors.settled }
                          : isGiven
                            ? { color: colors.given }
                            : { color: colors.borrowed },
                      ]}
                    >
                      {isSettled ? '₹0' : formatINR(summary.totalPayablePaise)}
                    </Text>
                    <Text style={styles.loanTotalLabel}>
                      {isSettled ? 'Settled' : isGiven ? 'Due to you' : 'You owe'}
                    </Text>
                  </View>
                </View>

                <View style={styles.loanBottomRow}>
                  <View style={styles.badgesRow}>
                    <Badge
                      label={isGiven ? 'DIYA' : 'LIYA'}
                      tone={isSettled ? 'settled' : isGiven ? 'given' : 'borrowed'}
                    />
                    {summary.isOverdue ? <Badge label="OVERDUE" tone="danger" /> : null}
                    {isSettled ? <Badge label="CLOSED" tone="settled" /> : null}
                  </View>

                  <Text style={styles.breakdownText}>
                    P: {formatINR(isSettled ? summary.originalPrincipalPaise : summary.currentPrincipalPaise)}{' '}
                    · Byaj: {formatINR(isSettled ? summary.totalInterestAccruedPaise : summary.interestDuePaise)}
                  </Text>
                </View>
              </Card>
            </Pressable>
          );
        }}
        ListEmptyComponent={
          db.loans.length === 0 ? (
            <EmptyState
              icon="book-outline"
              title="Your digital Byaj notebook is empty"
              subtitle="Add your first money-given or borrowed entry to automatically track exact Byaj over months and years."
              actionLabel="Add First Entry"
              onAction={onAddLoan}
              secondaryLabel="Try with sample Indian entries"
              onSecondary={() => {
                loadDemoData();
              }}
            />
          ) : (
            <EmptyState
              icon="search-outline"
              title="No matching entries"
              subtitle="Try switching the filter chip or clearing your search."
            />
          )
        }
      />

      {/* Floating Action Button */}
      <Pressable
        onPress={onAddLoan}
        style={({ pressed }) => [styles.fab, pressed && { transform: [{ scale: 0.96 }] }]}
        accessibilityLabel="Add new loan entry"
      >
        <Ionicons name="add" size={28} color={colors.white} />
      </Pressable>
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
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
  },
  brand: {
    fontSize: 24,
    fontWeight: '800',
    color: colors.ink,
    letterSpacing: -0.4,
  },
  subtitle: {
    fontSize: 12,
    color: colors.inkSecondary,
    marginTop: 1,
  },
  headerAddBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.primary,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.pill,
  },
  headerAddText: {
    color: colors.white,
    fontWeight: '700',
    fontSize: 13,
    marginLeft: 4,
  },
  listContent: {
    paddingHorizontal: spacing.lg,
    paddingBottom: 96,
  },
  heroCard: {
    backgroundColor: colors.primary,
    borderRadius: radius.xl,
    padding: spacing.xl,
    marginTop: spacing.sm,
    marginBottom: spacing.md,
    ...shadow.card,
  },
  heroLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#CBE4D8',
    letterSpacing: 0.2,
  },
  heroValue: {
    fontSize: 32,
    fontWeight: '800',
    color: colors.white,
    marginTop: 4,
    letterSpacing: -0.5,
  },
  heroDivider: {
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.18)',
    marginVertical: spacing.md,
  },
  heroRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  heroStat: {
    flex: 1,
  },
  heroStatLabel: {
    fontSize: 11,
    color: '#CBE4D8',
  },
  heroStatValue: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.white,
    marginTop: 2,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    height: 44,
    marginBottom: spacing.sm,
  },
  searchInput: {
    flex: 1,
    marginLeft: 8,
    fontSize: 14,
    color: colors.ink,
  },
  chipsRow: {
    gap: spacing.sm,
    paddingVertical: spacing.xs,
    marginBottom: spacing.md,
  },
  loanCard: {
    marginBottom: spacing.md,
    padding: spacing.lg,
  },
  loanTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  personName: {
    fontSize: 17,
    fontWeight: '700',
    color: colors.ink,
  },
  loanMeta: {
    fontSize: 12,
    color: colors.inkSecondary,
    marginTop: 3,
  },
  loanTotal: {
    fontSize: 19,
    fontWeight: '800',
  },
  loanTotalLabel: {
    fontSize: 11,
    color: colors.inkMuted,
    marginTop: 1,
  },
  loanBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.md,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.surfaceMuted,
  },
  badgesRow: {
    flexDirection: 'row',
    gap: 6,
    alignItems: 'center',
  },
  breakdownText: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.inkSecondary,
  },
  fab: {
    position: 'absolute',
    right: spacing.lg,
    bottom: spacing.lg,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow.floating,
  },
});
