import React, { useMemo, useState } from 'react';
import {
  Alert,
  FlatList,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../context/AppContext';
import { colors, radius, spacing } from '../theme';
import { calculateLoanSummary } from '../utils/byajEngine';
import { formatINR, getTodayISO } from '../utils/format';
import { Person } from '../types';
import {
  Badge,
  BottomSheetModal,
  Card,
  EmptyState,
  InputField,
  PrimaryButton,
} from '../components/UI';

export function PeopleScreen({
  onAddLoanForPerson,
  onOpenLoan,
}: {
  onAddLoanForPerson: (personId: string) => void;
  onOpenLoan: (loanId: string) => void;
}) {
  const { db, addPerson, updatePerson, deletePerson } = useApp();
  const [query, setQuery] = useState('');
  const [modalVisible, setModalVisible] = useState(false);
  const [editing, setEditing] = useState<Person | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [note, setNote] = useState('');
  const [nameError, setNameError] = useState('');

  const today = getTodayISO();

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return db.people
      .map((person) => {
        const loans = db.loans.filter((l) => l.personId === person.id);
        const activeLoans = loans.filter((l) => l.status === 'ACTIVE');
        let givenDue = 0;
        let borrowedDue = 0;
        for (const loan of activeLoans) {
          const sum = calculateLoanSummary(loan, db.transactions, today);
          if (loan.direction === 'GIVEN') givenDue += sum.totalPayablePaise;
          else borrowedDue += sum.totalPayablePaise;
        }
        return {
          person,
          loans,
          activeCount: activeLoans.length,
          givenDue,
          borrowedDue,
          netPaise: givenDue - borrowedDue,
        };
      })
      .filter(({ person }) => {
        if (!q) return true;
        return (
          person.name.toLowerCase().includes(q) ||
          (person.phone?.toLowerCase().includes(q) ?? false)
        );
      })
      .sort((a, b) => a.person.name.localeCompare(b.person.name));
  }, [db.people, db.loans, db.transactions, query, today]);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setPhone('');
    setNote('');
    setNameError('');
    setModalVisible(true);
  };

  const openEdit = (p: Person) => {
    setEditing(p);
    setName(p.name);
    setPhone(p.phone ?? '');
    setNote(p.note ?? '');
    setNameError('');
    setModalVisible(true);
  };

  const handleSave = () => {
    if (!name.trim()) {
      setNameError('Please enter a name.');
      return;
    }
    if (editing) {
      updatePerson(editing.id, { name, phone, note });
    } else {
      addPerson({ name, phone, note });
    }
    setModalVisible(false);
  };

  const confirmDelete = (person: Person, loanCount: number) => {
    const msg =
      loanCount > 0
        ? `Delete ${person.name} and their ${loanCount} linked loan record(s)?`
        : `Delete ${person.name} from your contacts?`;

    if (Platform.OS === 'web') {
      if (globalThis.confirm?.(msg)) {
        deletePerson(person.id);
        setModalVisible(false);
      }
      return;
    }

    Alert.alert('Delete Person', msg, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          deletePerson(person.id);
          setModalVisible(false);
        },
      },
    ]);
  };

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>People</Text>
          <Text style={styles.subtitle}>
            {db.people.length} contact{db.people.length === 1 ? '' : 's'} in your notebook
          </Text>
        </View>
        <Pressable onPress={openCreate} style={styles.addBtn}>
          <Ionicons name="person-add-outline" size={17} color={colors.white} />
          <Text style={styles.addBtnText}>Add</Text>
        </Pressable>
      </View>

      {db.people.length > 0 ? (
        <View style={styles.searchWrap}>
          <View style={styles.searchBox}>
            <Ionicons name="search" size={18} color={colors.inkMuted} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Search name or phone..."
              placeholderTextColor={colors.inkMuted}
              style={styles.searchInput}
            />
          </View>
        </View>
      ) : null}

      <FlatList
        data={rows}
        keyExtractor={(item) => item.person.id}
        contentContainerStyle={styles.listContent}
        renderItem={({ item }) => {
          const { person, loans, activeCount, netPaise } = item;
          const initials = person.name
            .split(' ')
            .filter(Boolean)
            .slice(0, 2)
            .map((part) => part[0]?.toUpperCase() ?? '')
            .join('');

          return (
            <Card style={styles.card}>
              <View style={styles.rowTop}>
                <View style={styles.avatar}>
                  <Text style={styles.avatarText}>{initials || '?'}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.name}>{person.name}</Text>
                  <Text style={styles.meta}>
                    {person.phone ? `${person.phone} · ` : ''}
                    {activeCount} active / {loans.length} total
                  </Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text
                    style={[
                      styles.netVal,
                      netPaise > 0
                        ? { color: colors.given }
                        : netPaise < 0
                          ? { color: colors.borrowed }
                          : { color: colors.inkMuted },
                    ]}
                  >
                    {netPaise === 0 ? '₹0' : formatINR(Math.abs(netPaise))}
                  </Text>
                  <Text style={styles.netLabel}>
                    {netPaise > 0 ? 'To receive' : netPaise < 0 ? 'To pay' : 'Settled'}
                  </Text>
                </View>
              </View>

              {person.note ? <Text style={styles.noteText}>{person.note}</Text> : null}

              <View style={styles.actionsRow}>
                <Pressable onPress={() => onAddLoanForPerson(person.id)} style={styles.actionPill}>
                  <Ionicons name="add-circle-outline" size={16} color={colors.primary} />
                  <Text style={styles.actionPillText}>New Entry</Text>
                </Pressable>
                {loans.length > 0 ? (
                  <Pressable onPress={() => onOpenLoan(loans[0].id)} style={styles.actionPill}>
                    <Ionicons name="document-text-outline" size={16} color={colors.inkSecondary} />
                    <Text style={[styles.actionPillText, { color: colors.inkSecondary }]}>
                      Latest Ledger
                    </Text>
                  </Pressable>
                ) : null}
                <Pressable onPress={() => openEdit(person)} style={styles.actionPill}>
                  <Ionicons name="create-outline" size={16} color={colors.inkSecondary} />
                  <Text style={[styles.actionPillText, { color: colors.inkSecondary }]}>Edit</Text>
                </Pressable>
                {activeCount === 0 && loans.length > 0 ? (
                  <Badge label="CLOSED" tone="settled" />
                ) : null}
              </View>
            </Card>
          );
        }}
        ListEmptyComponent={
          <EmptyState
            icon="people-outline"
            title="No contacts yet"
            subtitle="Save names of friends, relatives, or borrowers to quickly track multiple loans over time."
            actionLabel="Add Person"
            onAction={openCreate}
          />
        }
      />

      <BottomSheetModal
        visible={modalVisible}
        title={editing ? 'Edit Person' : 'Add Person'}
        onClose={() => setModalVisible(false)}
      >
        <InputField
          label="Full Name *"
          placeholder="e.g., Ramesh Verma"
          value={name}
          onChangeText={(v) => {
            setName(v);
            if (nameError) setNameError('');
          }}
          error={nameError}
        />
        <InputField
          label="Phone Number (optional)"
          placeholder="e.g., 9876543210"
          keyboardType="phone-pad"
          value={phone}
          onChangeText={setPhone}
        />
        <InputField
          label="Note / Address (optional)"
          placeholder="e.g., Neighbour, shop reference"
          value={note}
          onChangeText={setNote}
        />

        <PrimaryButton
          title={editing ? 'Save Changes' : 'Save Person'}
          onPress={handleSave}
          style={{ marginTop: spacing.sm }}
        />

        {editing ? (
          <PrimaryButton
            title="Delete Person"
            variant="outline"
            onPress={() =>
              confirmDelete(
                editing,
                db.loans.filter((l) => l.personId === editing.id).length
              )
            }
            style={{ marginTop: spacing.sm }}
          />
        ) : null}
      </BottomSheetModal>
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
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.primary,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.pill,
  },
  addBtnText: {
    color: colors.white,
    fontWeight: '700',
    fontSize: 13,
    marginLeft: 5,
  },
  searchWrap: {
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.sm,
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
  },
  searchInput: {
    flex: 1,
    marginLeft: 8,
    fontSize: 14,
    color: colors.ink,
  },
  listContent: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xxxl,
  },
  card: {
    marginBottom: spacing.md,
  },
  rowTop: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.md,
  },
  avatarText: {
    fontSize: 15,
    fontWeight: '800',
    color: colors.primary,
  },
  name: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.ink,
  },
  meta: {
    fontSize: 12,
    color: colors.inkSecondary,
    marginTop: 2,
  },
  netVal: {
    fontSize: 17,
    fontWeight: '800',
  },
  netLabel: {
    fontSize: 11,
    color: colors.inkMuted,
  },
  noteText: {
    fontSize: 12,
    color: colors.inkSecondary,
    marginTop: spacing.sm,
    fontStyle: 'italic',
  },
  actionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    alignItems: 'center',
    marginTop: spacing.md,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.surfaceMuted,
  },
  actionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surfaceMuted,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.pill,
    gap: 4,
  },
  actionPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.primary,
  },
});
