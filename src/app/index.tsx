import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { Redirect } from 'expo-router';

import { Screen } from '@/components/Screen';
import { env } from '@/lib/env';
import { useAuth } from '@/providers/AuthProvider';
import { colors } from '@/theme';

export default function Index() {
  const { loading, session, isStaff, staffVerified } = useAuth();

  if (!env.isConfigured) {
    return (
      <Screen title="Not configured">
        <Text style={styles.body}>
          This build has no backend address. Copy .env.example to .env.local, fill in the Supabase
          values and restart.
        </Text>
      </Screen>
    );
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={colors.ink} />
      </View>
    );
  }

  if (!session) return <Redirect href="/sign-in" />;
  if (isStaff) return <Redirect href={staffVerified ? '/dashboard' : '/mfa'} />;
  return <Redirect href="/home" />;
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  body: { fontSize: 16, lineHeight: 24, color: colors.slate },
});
