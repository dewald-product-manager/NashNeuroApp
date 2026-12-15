import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { Redirect } from 'expo-router';

import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { Body, Notice } from '@/components/ui';
import { env } from '@/lib/env';
import { useAuth } from '@/providers/AuthProvider';
import { colors } from '@/theme';

/** The first screen of each area. */
const HOME = {
  'forms-mode': '/forms-mode',
  '(auth)': '/sign-in',
  mfa: '/mfa',
  'new-password': '/new-password',
  '(patient)': '/home',
  '(staff)': '/dashboard',
} as const;

export default function Index() {
  const { area, unreachable, retry, signOut } = useAuth();

  if (!env.isConfigured) {
    return (
      <Screen title="Not configured">
        <Text style={styles.body}>
          This build has no backend address. Copy .env.example to .env.local, fill in the address of the
          server and restart.
        </Text>
      </Screen>
    );
  }

  if (unreachable) {
    return (
      <Screen title="No connection">
        <Notice tone="warning">Could not reach the practice to open your account.</Notice>
        <Body>Check the Wi-Fi or mobile data, then try again.</Body>
        <Button label="Try again" onPress={retry} />
        <Button label="Sign out" variant="secondary" onPress={signOut} />
      </Screen>
    );
  }

  if (area === 'index') {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={colors.ink} />
      </View>
    );
  }

  return <Redirect href={HOME[area]} />;
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  body: { fontSize: 16, lineHeight: 24, color: colors.slate },
});
