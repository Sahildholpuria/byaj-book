import React, { useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { AppProvider, useApp } from './src/context/AppContext';
import { BottomTabs, TabKey } from './src/components/BottomTabs';
import { LockGate } from './src/components/LockGate';
import { HomeScreen } from './src/screens/HomeScreen';
import { PeopleScreen } from './src/screens/PeopleScreen';
import { CalculatorScreen } from './src/screens/CalculatorScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { LoanFormScreen } from './src/screens/LoanFormScreen';
import { LoanDetailScreen } from './src/screens/LoanDetailScreen';
import { Loan } from './src/types';
import { colors } from './src/theme';

type RouteState =
  | { name: 'tabs' }
  | { name: 'detail'; loanId: string }
  | { name: 'form'; editingLoan?: Loan; preselectedPersonId?: string; returnToLoanId?: string };

function AppShell() {
  const { isLoaded, lockConfig } = useApp();
  const [tab, setTab] = useState<TabKey>('home');
  const [route, setRoute] = useState<RouteState>({ name: 'tabs' });

  if (!isLoaded) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={styles.loadingText}>Opening ByajBook...</Text>
      </View>
    );
  }

  return (
    <LockGate config={lockConfig}>
      <SafeAreaView style={styles.safe} edges={['top']}>
        <StatusBar style="dark" />
        <View style={styles.body}>
          {route.name === 'form' ? (
            <LoanFormScreen
              editingLoan={route.editingLoan}
              preselectedPersonId={route.preselectedPersonId}
              onClose={() => {
                if (route.returnToLoanId) {
                  setRoute({ name: 'detail', loanId: route.returnToLoanId });
                } else {
                  setRoute({ name: 'tabs' });
                }
              }}
              onSaved={(loanId) => setRoute({ name: 'detail', loanId })}
            />
          ) : route.name === 'detail' ? (
            <LoanDetailScreen
              loanId={route.loanId}
              onBack={() => setRoute({ name: 'tabs' })}
              onEdit={(loan) =>
                setRoute({ name: 'form', editingLoan: loan, returnToLoanId: loan.id })
              }
            />
          ) : (
            <>
              <View style={styles.tabContent}>
                {tab === 'home' ? (
                  <HomeScreen
                    onAddLoan={() => setRoute({ name: 'form' })}
                    onOpenLoan={(loanId) => setRoute({ name: 'detail', loanId })}
                  />
                ) : tab === 'people' ? (
                  <PeopleScreen
                    onAddLoanForPerson={(personId) =>
                      setRoute({ name: 'form', preselectedPersonId: personId })
                    }
                    onOpenLoan={(loanId) => setRoute({ name: 'detail', loanId })}
                  />
                ) : tab === 'calculator' ? (
                  <CalculatorScreen />
                ) : (
                  <SettingsScreen />
                )}
              </View>
              <BottomTabs active={tab} onSelect={setTab} />
            </>
          )}
        </View>
      </SafeAreaView>
    </LockGate>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <AppProvider>
        <AppShell />
      </AppProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  body: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  tabContent: {
    flex: 1,
  },
  loading: {
    flex: 1,
    backgroundColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  loadingText: {
    fontSize: 14,
    color: colors.inkSecondary,
    fontWeight: '600',
  },
});
