import React, { useEffect, useState } from 'react';
import {
  Alert,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Sharing from 'expo-sharing';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../context/AppContext';
import { colors, radius, spacing } from '../theme';
import {
  createDownloadableBackup,
  pickBackupJsonFile,
  VAULT_FILENAME,
} from '../storage/vaultService';
import { checkBiometricAvailability } from '../storage/lockService';
import { PinKeypad } from '../components/PinKeypad';
import {
  Badge,
  BottomSheetModal,
  Card,
  InputField,
  PrimaryButton,
  SegmentedControl,
} from '../components/UI';

function formatSyncTime(iso: string | null): string {
  if (!iso) return 'Not synced yet';
  try {
    const d = new Date(iso);
    return d.toLocaleString();
  } catch {
    return iso;
  }
}

export function SettingsScreen() {
  const {
    db,
    vaultMeta,
    lockConfig,
    updateSettings,
    loadDemoData,
    exportBackupJson,
    importBackupJson,
    linkVaultFolder,
    unlinkVaultFolder,
    syncVaultNow,
    enablePinLock,
    setBiometricEnabled,
    removeAppLock,
    clearAllData,
  } = useApp();

  const [restoreOpen, setRestoreOpen] = useState(false);
  const [backupText, setBackupText] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // App Lock setup modal state
  const [bioAvailable, setBioAvailable] = useState(false);
  const [bioLabel, setBioLabel] = useState('Biometrics');
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [pinStep, setPinStep] = useState<'ENTER' | 'CONFIRM'>('ENTER');
  const [firstPin, setFirstPin] = useState('');
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');

  useEffect(() => {
    checkBiometricAvailability().then((info) => {
      setBioAvailable(info.available);
      setBioLabel(info.label);
    });
  }, []);

  const openSetPinFlow = () => {
    setPinStep('ENTER');
    setFirstPin('');
    setPinInput('');
    setPinError('');
    setPinModalOpen(true);
  };

  const handleSetupPinChange = async (next: string) => {
    setPinError('');
    setPinInput(next);
    if (next.length < 4) return;

    if (pinStep === 'ENTER') {
      setFirstPin(next);
      setTimeout(() => {
        setPinInput('');
        setPinStep('CONFIRM');
      }, 150);
      return;
    }

    if (next !== firstPin) {
      setPinError('PINs do not match. Try again.');
      setTimeout(() => {
        setPinInput('');
        setFirstPin('');
        setPinStep('ENTER');
      }, 300);
      return;
    }

    await enablePinLock(next, lockConfig.biometricEnabled || bioAvailable);
    setPinModalOpen(false);
    setPinInput('');
    setFirstPin('');
    showToast('App Lock PIN enabled.');
  };

  const confirmDisableLock = () => {
    const msg = 'Turn off PIN and biometric lock for ByajBook?';
    if (Platform.OS === 'web') {
      if (globalThis.confirm?.(msg)) {
        removeAppLock().then(() => showToast('App Lock turned off.'));
      }
      return;
    }
    Alert.alert('Disable App Lock', msg, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Disable',
        style: 'destructive',
        onPress: () => removeAppLock().then(() => showToast('App Lock turned off.')),
      },
    ]);
  };

  const showToast = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 4500);
  };

  const handleLinkFolder = async () => {
    setBusy(true);
    try {
      const res = await linkVaultFolder();
      if (res.ok && res.message) {
        showToast(res.message);
      } else if (!res.canceled && res.error) {
        showToast(res.error);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSyncNow = async () => {
    setBusy(true);
    try {
      const res = await syncVaultNow();
      showToast(res.ok ? 'Local vault synced successfully.' : res.error ?? 'Vault sync failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleExportBackupFile = async () => {
    const json = exportBackupJson();
    try {
      const file = await createDownloadableBackup(json);
      if (Platform.OS === 'web') {
        if (file.downloadedOnWeb) {
          showToast(`Downloaded ${file.fileName}. Keep it safe to restore anytime.`);
          return;
        }
        setBackupText(json);
        setRestoreOpen(true);
        return;
      }

      if (file.uri && (await Sharing.isAvailableAsync())) {
        await Sharing.shareAsync(file.uri, {
          mimeType: 'application/json',
          dialogTitle: 'Save ByajBook Backup File',
        });
      } else {
        showToast('Backup file created in app cache.');
      }
    } catch {
      setBackupText(json);
      setRestoreOpen(true);
    }
  };

  const handlePickRestoreFile = async () => {
    const picked = await pickBackupJsonFile();
    if (picked.canceled) {
      if (picked.error) showToast(picked.error);
      return;
    }
    if (!picked.content) {
      showToast('Selected file was empty.');
      return;
    }
    const res = importBackupJson(picked.content);
    showToast(
      res.ok
        ? `Restored backup from ${picked.fileName ?? 'file'}.`
        : res.error ?? 'Restore failed.'
    );
  };

  const handlePasteRestore = () => {
    const res = importBackupJson(backupText);
    if (!res.ok) {
      showToast(res.error ?? 'Import failed.');
      return;
    }
    setRestoreOpen(false);
    setBackupText('');
    showToast('Backup restored successfully.');
  };

  const handleLoadSample = async () => {
    await loadDemoData();
    showToast('Loaded sample Indian ledger entries.');
  };

  const confirmClear = () => {
    const extraVaultNote = vaultMeta.externalFolderName
      ? ` This will also delete ${VAULT_FILENAME} from "${vaultMeta.externalFolderName}".`
      : '';
    const msg =
      `Erase all people, loans, and transactions stored on this device?${extraVaultNote} This is the ONLY action inside ByajBook that deletes your saved ledger.`;

    if (Platform.OS === 'web') {
      if (globalThis.confirm?.(msg)) {
        clearAllData().then(() => showToast('All local data and vault files cleared.'));
      }
      return;
    }
    Alert.alert('Clear All Local Data', msg, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Erase Everything',
        style: 'destructive',
        onPress: () =>
          clearAllData().then(() => showToast('All local data and vault files cleared.')),
      },
    ]);
  };

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <Text style={styles.title}>Settings</Text>
        <Text style={styles.subtitle}>Calculation defaults, local vault &amp; privacy</Text>
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {feedback ? (
          <View style={styles.banner}>
            <Text style={styles.bannerText}>{feedback}</Text>
          </View>
        ) : null}

        {/* App Lock (PIN & Biometrics) Card */}
        <Card style={{ marginBottom: spacing.md }}>
          <View style={styles.vaultHeader}>
            <View style={{ flex: 1 }}>
              <Text style={styles.cardTitle}>App Lock &amp; Privacy</Text>
              <Text style={styles.vaultSub}>
                Protect your private khata with a 4-digit PIN
                {bioAvailable ? ` or ${bioLabel}` : ''}
              </Text>
            </View>
            <Badge
              label={lockConfig.enabled ? 'LOCKED' : 'OFF'}
              tone={lockConfig.enabled ? 'given' : 'neutral'}
            />
          </View>

          {lockConfig.enabled ? (
            <>
              {bioAvailable ? (
                <View style={styles.switchRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.switchLabel}>Unlock with {bioLabel}</Text>
                    <Text style={styles.switchSub}>
                      Ask automatically when opening ByajBook
                    </Text>
                  </View>
                  <Switch
                    value={lockConfig.biometricEnabled}
                    onValueChange={(val) => setBiometricEnabled(val)}
                    trackColor={{ false: colors.borderStrong, true: colors.primary }}
                  />
                </View>
              ) : null}

              <View style={[styles.rowBtns, { marginBottom: 0 }]}>
                <PrimaryButton
                  title="Change PIN"
                  icon="keypad-outline"
                  variant="secondary"
                  onPress={openSetPinFlow}
                  style={{ flex: 1 }}
                />
                <PrimaryButton
                  title="Disable Lock"
                  variant="outline"
                  onPress={confirmDisableLock}
                  style={{ flex: 1 }}
                />
              </View>
            </>
          ) : (
            <PrimaryButton
              title={bioAvailable ? `Set PIN & Enable ${bioLabel}` : 'Set 4-Digit App PIN'}
              icon="lock-closed-outline"
              onPress={openSetPinFlow}
            />
          )}
        </Card>

        {/* Uninstall-Proof Local Vault Card */}
        <Card style={{ marginBottom: spacing.md }}>
          <View style={styles.vaultHeader}>
            <View style={{ flex: 1 }}>
              <Text style={styles.cardTitle}>Persistent Local Vault</Text>
              <Text style={styles.vaultSub}>
                {db.people.length} people · {db.loans.length} ledgers · {db.transactions.length}{' '}
                transactions
              </Text>
            </View>
            <Badge
              label={
                vaultMeta.externalFolderUri
                  ? 'FOLDER LINKED'
                  : Platform.OS === 'web'
                    ? 'BROWSER LOCAL'
                    : 'APP SANDBOX'
              }
              tone={vaultMeta.externalFolderUri ? 'given' : 'amber'}
            />
          </View>

          <View style={styles.statusBox}>
            <Ionicons
              name={vaultMeta.externalFolderUri ? 'shield-checkmark' : 'shield-outline'}
              size={18}
              color={vaultMeta.externalFolderUri ? colors.primary : colors.amber}
              style={{ marginTop: 1 }}
            />
            <View style={{ flex: 1, marginLeft: 8 }}>
              <Text style={styles.statusTitle}>
                {vaultMeta.externalFolderUri
                  ? `Auto-saving ${VAULT_FILENAME} to "${vaultMeta.externalFolderName}"`
                  : Platform.OS === 'web'
                    ? 'Saved in browser storage on this device'
                    : 'Link a folder outside the app to survive uninstall'}
              </Text>
              <Text style={styles.statusMeta}>
                Last saved: {formatSyncTime(vaultMeta.lastSyncedAt)}
              </Text>
              {vaultMeta.lastError ? (
                <Text style={styles.statusError}>{vaultMeta.lastError}</Text>
              ) : null}
            </View>
          </View>

          <Text style={styles.infoNote}>
            Android &amp; iOS automatically wipe app-private storage when an app is uninstalled.
            To keep your entries even after uninstalling:
            {'\n'}• Android: Link a folder like <Text style={styles.bold}>Documents/ByajBook</Text>{' '}
            (survives uninstall) + Auto Backup is enabled.
            {'\n'}• iPhone: Link <Text style={styles.bold}>iCloud Drive / On My iPhone</Text> folder
            — ByajBook saves <Text style={styles.bold}>{VAULT_FILENAME}</Text> on every change and
            only deletes it when you tap <Text style={styles.bold}>Clear All Local Data</Text>.
          </Text>

          {Platform.OS !== 'web' ? (
            <>
              <PrimaryButton
                title={
                  vaultMeta.externalFolderUri
                    ? 'Change Persistent Folder'
                    : 'Link Uninstall-Proof Folder'
                }
                icon="folder-open-outline"
                onPress={handleLinkFolder}
                disabled={busy}
                style={{ marginBottom: spacing.sm }}
              />
              {vaultMeta.externalFolderUri ? (
                <View style={styles.rowBtns}>
                  <PrimaryButton
                    title="Sync Now"
                    icon="sync-outline"
                    variant="secondary"
                    onPress={handleSyncNow}
                    disabled={busy}
                    style={{ flex: 1 }}
                  />
                  <PrimaryButton
                    title="Unlink"
                    variant="outline"
                    onPress={() =>
                      unlinkVaultFolder().then(() =>
                        showToast('Folder unlinked. Existing file was kept untouched.')
                      )
                    }
                    style={{ flex: 1 }}
                  />
                </View>
              ) : null}
            </>
          ) : null}

          <PrimaryButton
            title={Platform.OS === 'web' ? 'Download Backup File (.json)' : 'Save / Share Backup File (.json)'}
            icon="download-outline"
            variant="secondary"
            onPress={handleExportBackupFile}
            style={{ marginBottom: spacing.sm }}
          />
          <PrimaryButton
            title="Restore from Backup File"
            icon="cloud-upload-outline"
            variant="outline"
            onPress={handlePickRestoreFile}
            style={{ marginBottom: spacing.sm }}
          />
          <PrimaryButton
            title="Paste Backup JSON Manually"
            icon="code-slash-outline"
            variant="outline"
            onPress={() => {
              setBackupText('');
              setRestoreOpen(true);
            }}
            style={{ marginBottom: spacing.sm }}
          />
          <PrimaryButton
            title="Load Sample Indian Entries"
            icon="sparkles-outline"
            variant="outline"
            onPress={handleLoadSample}
            style={{ marginBottom: spacing.sm }}
          />
          <PrimaryButton
            title="Clear All Local Data"
            icon="trash-outline"
            variant="danger"
            onPress={confirmClear}
          />
        </Card>

        <Card style={{ marginBottom: spacing.md }}>
          <Text style={styles.cardTitle}>Default Byaj Rules</Text>
          <Text style={styles.cardSub}>Pre-filled when adding a new entry or using the calculator.</Text>

          <InputField
            label="Default Rate"
            keyboardType="decimal-pad"
            value={String(db.settings.defaultRate)}
            onChangeText={(v) => {
              const num = Number(v);
              if (Number.isFinite(num) && num >= 0) {
                updateSettings({ defaultRate: num });
              }
            }}
          />

          <Text style={styles.label}>Default Rate Unit</Text>
          <View style={{ marginBottom: spacing.md }}>
            <SegmentedControl
              value={db.settings.defaultRateUnit}
              onChange={(val) => updateSettings({ defaultRateUnit: val })}
              options={[
                { label: '₹/100/mo', value: 'PER_100_MONTH' },
                { label: '%/mo', value: 'PER_MONTH' },
                { label: '%/yr', value: 'PER_YEAR' },
              ]}
            />
          </View>

          <Text style={styles.label}>Default Interest Type</Text>
          <View style={{ marginBottom: spacing.md }}>
            <SegmentedControl
              value={db.settings.defaultInterestType}
              onChange={(val) => updateSettings({ defaultInterestType: val })}
              options={[
                { label: 'Simple', value: 'SIMPLE' },
                { label: 'Comp. Yr', value: 'COMPOUND_YEARLY' },
                { label: 'Comp. Mo', value: 'COMPOUND_MONTHLY' },
              ]}
            />
          </View>

          <Text style={styles.label}>Default Day Count Rule</Text>
          <SegmentedControl
            value={db.settings.defaultDayCountRule}
            onChange={(val) => updateSettings({ defaultDayCountRule: val })}
            options={[
              { label: '30-Day Month', value: 'MONTH_30_DAYS' },
              { label: 'Actual Days', value: 'ACTUAL_DAYS' },
            ]}
          />
        </Card>

        <Card style={{ marginBottom: spacing.xxxl }}>
          <Text style={styles.cardTitle}>About ByajBook (MVP v1.0)</Text>
          <Text style={styles.aboutText}>
            ByajBook is strictly a personal record-keeping notebook and interest calculator built to
            replace paper diaries. It does not issue loans, collect payments, or connect to any
            bank or credit bureau.
          </Text>
          <Text style={[styles.aboutText, { marginTop: spacing.sm }]}>
            All calculations run locally using integer paise math to prevent rounding drift across
            multi-year records.
          </Text>
        </Card>
      </ScrollView>

      <BottomSheetModal
        visible={restoreOpen}
        title="Backup / Restore JSON"
        onClose={() => setRestoreOpen(false)}
      >
        <Text style={styles.cardSub}>Paste your saved ByajBook JSON backup below to restore.</Text>
        <TextInput
          multiline
          value={backupText}
          onChangeText={setBackupText}
          placeholder='{"version":1,"people":[...],"loans":[...]}'
          placeholderTextColor={colors.inkMuted}
          style={styles.jsonBox}
          autoCapitalize="none"
          autoCorrect={false}
        />
        <PrimaryButton
          title="Restore Backup"
          onPress={handlePasteRestore}
          style={{ marginTop: spacing.md }}
        />
      </BottomSheetModal>

      <Modal
        visible={pinModalOpen}
        animationType="slide"
        onRequestClose={() => setPinModalOpen(false)}
      >
        <SafeAreaView style={styles.pinModalWrap}>
          <View style={styles.pinModalTop}>
            <PrimaryButton
              title="Cancel"
              variant="outline"
              onPress={() => setPinModalOpen(false)}
              style={{ minHeight: 38, paddingHorizontal: 14 }}
            />
          </View>
          <View style={{ flex: 1, justifyContent: 'center' }}>
            <PinKeypad
              title={pinStep === 'ENTER' ? 'Create 4-Digit PIN' : 'Confirm Your PIN'}
              subtitle={
                pinStep === 'ENTER'
                  ? 'You will need this PIN to open ByajBook'
                  : 'Re-enter the same 4 digits to confirm'
              }
              value={pinInput}
              onChange={handleSetupPinChange}
              error={pinError}
            />
          </View>
        </SafeAreaView>
      </Modal>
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
  banner: {
    backgroundColor: colors.primarySoft,
    borderColor: '#C5E2D4',
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  bannerText: {
    color: colors.primary,
    fontSize: 13,
    fontWeight: '700',
  },
  vaultHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  vaultSub: {
    fontSize: 12,
    color: colors.inkSecondary,
    marginTop: 2,
  },
  statusBox: {
    flexDirection: 'row',
    backgroundColor: colors.surfaceMuted,
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  statusTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.ink,
  },
  statusMeta: {
    fontSize: 11,
    color: colors.inkSecondary,
    marginTop: 2,
  },
  statusError: {
    fontSize: 11,
    color: colors.danger,
    marginTop: 4,
    fontWeight: '600',
  },
  infoNote: {
    fontSize: 12,
    color: colors.inkSecondary,
    lineHeight: 18,
    marginBottom: spacing.md,
  },
  bold: {
    fontWeight: '700',
    color: colors.ink,
  },
  rowBtns: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.sm,
    marginBottom: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.surfaceMuted,
  },
  switchLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.ink,
  },
  switchSub: {
    fontSize: 12,
    color: colors.inkSecondary,
    marginTop: 1,
  },
  pinModalWrap: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  pinModalTop: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    padding: spacing.lg,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: colors.ink,
    marginBottom: 4,
  },
  cardSub: {
    fontSize: 13,
    color: colors.inkSecondary,
    marginBottom: spacing.md,
    lineHeight: 19,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.inkSecondary,
    marginBottom: 6,
  },
  aboutText: {
    fontSize: 13,
    color: colors.inkSecondary,
    lineHeight: 20,
  },
  jsonBox: {
    minHeight: 180,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.md,
    padding: spacing.md,
    textAlignVertical: 'top',
    fontSize: 12,
    color: colors.ink,
  },
});
