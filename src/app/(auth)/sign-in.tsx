import { useState } from 'react';
import { Image, StyleSheet, Text, TextInput, View } from 'react-native';

import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { supabase } from '@/lib/supabase';
import { colors, minTouchTarget, radius, spacing } from '@/theme';

export default function SignIn() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSignIn() {
    setBusy(true);
    setError(null);
    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    setBusy(false);
    // One message for every failure, so the screen never reveals whether an email is registered.
    if (signInError) setError('That email and password do not match. Check them and try again.');
  }

  return (
    <Screen>
      <View style={styles.brand}>
        <Image
          source={require('../../../assets/brand/logo-mark-512.png')}
          style={styles.logo}
          accessibilityIgnoresInvertColors
          accessible={false}
        />
        <Text accessibilityRole="header" style={styles.title}>
          NashNeuroSpine
        </Text>
        <Text style={styles.subtitle}>Sign in to your patient account</Text>
      </View>

      <View style={styles.field}>
        <Text style={styles.label} nativeID="emailLabel">
          Email
        </Text>
        <TextInput
          accessibilityLabelledBy="emailLabel"
          style={styles.input}
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          textContentType="username"
        />
      </View>

      <View style={styles.field}>
        <Text style={styles.label} nativeID="passwordLabel">
          Password
        </Text>
        <TextInput
          accessibilityLabelledBy="passwordLabel"
          style={styles.input}
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoComplete="current-password"
          textContentType="password"
        />
      </View>

      {error ? (
        <Text style={styles.error} accessibilityLiveRegion="polite" accessibilityRole="alert">
          {error}
        </Text>
      ) : null}

      <Button label="Sign in" onPress={onSignIn} busy={busy} disabled={!email || !password} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  brand: { alignItems: 'center', gap: spacing.sm, marginTop: spacing.xl, marginBottom: spacing.lg },
  logo: { width: 72, height: 72, resizeMode: 'contain' },
  title: { fontSize: 28, fontWeight: '700', color: colors.ink },
  subtitle: { fontSize: 16, color: colors.slate },
  field: { gap: spacing.xs },
  label: { fontSize: 15, fontWeight: '600', color: colors.text },
  input: {
    minHeight: minTouchTarget,
    borderWidth: 1,
    borderColor: colors.stone,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    fontSize: 16,
    backgroundColor: colors.white,
    color: colors.text,
  },
  error: { color: colors.danger, fontSize: 15 },
});
