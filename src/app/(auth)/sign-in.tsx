import { useState } from 'react';
import { Image, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';

import { Button } from '@/components/Button';
import { CodeStep } from '@/components/CodeStep';
import { Screen } from '@/components/Screen';
import { errorText } from '@/lib/data';
import { supabase } from '@/lib/supabase';
import { colors, minTouchTarget, radius, spacing } from '@/theme';

export default function SignIn() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The password was right, but the email address was never confirmed.
  const [unconfirmed, setUnconfirmed] = useState(false);

  async function onSignIn() {
    setBusy(true);
    setError(null);
    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (signInError?.code === 'email_not_confirmed') {
      // The server says this only after a correct password, so it tells a stranger nothing.
      await supabase.auth.resend({ type: 'signup', email: email.trim() });
      setUnconfirmed(true);
    } else if (signInError?.code === 'invalid_credentials') {
      // One message for every wrong sign-in, so the screen never reveals whether an email is registered.
      setError('That email and password do not match. Check them and try again.');
    } else if (signInError) {
      setError(errorText(signInError));
    }
    setBusy(false);
  }

  if (unconfirmed) {
    return <CodeStep title="Confirm your email" kind="email" email={email.trim()} onBack={() => setUnconfirmed(false)} />;
  }

  return (
    <Screen>
      <View style={styles.brand}>
        <Image
          source={require('../../../assets/brand/logo-mark-on-light.png')}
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
      <Button label="Forgot your password?" variant="secondary" onPress={() => router.push('/forgot-password')} />
      <Button label="Create an account" variant="secondary" onPress={() => router.push('/sign-up')} />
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
