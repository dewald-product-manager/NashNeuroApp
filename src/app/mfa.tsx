import { useState } from 'react';
import { Linking, Platform, StyleSheet, Text } from 'react-native';

import { Button } from '@/components/Button';
import { TextField } from '@/components/inputs';
import { Screen } from '@/components/Screen';
import { Body, Card, Heading, Loaded, Notice } from '@/components/ui';
import { errorText, useLoad } from '@/lib/data';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/AuthProvider';
import { colors } from '@/theme';

type Enrolment = { factorId: string; secret: string; uri: string };

async function loadFactor() {
  const { data, error } = await supabase.auth.mfa.listFactors();
  if (error) throw error;
  const verified = data.totp.find((f) => f.status === 'verified');
  return { verifiedId: verified?.id ?? null };
}

/**
 * Staff see patient data only after a second factor: a 6-digit code from an
 * authenticator app. The database checks the session's assurance level (aal2)
 * on every query, so this screen is a convenience, not the protection.
 */
export default function Mfa() {
  const { refreshMfa, signOut, session } = useAuth();
  const { data, loading, error } = useLoad(loadFactor, session?.user.id ?? '');
  const [enrolment, setEnrolment] = useState<Enrolment | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function startEnrolment() {
    setBusy(true);
    setProblem(null);
    const { data: enrolled, error: e } = await supabase.auth.mfa.enroll({ factorType: 'totp', friendlyName: `Practice app ${Date.now()}` });
    setBusy(false);
    if (e || !enrolled) return setProblem(errorText(e));
    setEnrolment({ factorId: enrolled.id, secret: enrolled.totp.secret, uri: enrolled.totp.uri });
  }

  async function verify() {
    const factorId = enrolment?.factorId ?? data?.verifiedId;
    if (!factorId || !/^\d{6}$/.test(code.trim())) return setProblem('Enter the 6-digit code from your authenticator app.');
    setBusy(true);
    setProblem(null);
    const { error: e } = await supabase.auth.mfa.challengeAndVerify({ factorId, code: code.trim() });
    if (e) {
      setBusy(false);
      setCode('');
      return setProblem('That code did not work. Codes change every 30 seconds: use the newest one.');
    }
    await refreshMfa();
    setBusy(false);
  }

  return (
    <Screen title="Confirm it is you">
      <Loaded loading={loading} error={error}>
        {data?.verifiedId || enrolment ? (
          <>
            {enrolment ? (
              <Card tone="highlight">
                <Heading>Set up your authenticator app</Heading>
                <Body>
                  Install an authenticator app (Google Authenticator or Microsoft Authenticator) on your own phone, add an
                  account, and enter this key. Then type the 6-digit code it shows.
                </Body>
                <Text selectable style={styles.secret}>{enrolment.secret.replace(/(.{4})/g, '$1 ').trim()}</Text>
                {Platform.OS !== 'web' ? (
                  <Button label="Open in authenticator app" variant="secondary" onPress={() => Linking.openURL(enrolment.uri)} />
                ) : null}
              </Card>
            ) : (
              <Body>Staff accounts need a second step. Type the 6-digit code from your authenticator app.</Body>
            )}
            <TextField id="code" label="6-digit code" value={code} onChangeText={setCode} keyboardType="number-pad" autoComplete="one-time-code" maxLength={6} />
            {problem ? <Notice tone="error">{problem}</Notice> : null}
            <Button label="Confirm" onPress={verify} busy={busy} />
          </>
        ) : (
          <>
            <Body>
              Practice staff can see every patient&apos;s file, so staff accounts are protected with a second step: a code
              from an authenticator app on your phone. Set it up once; the app asks for a code at each sign-in.
            </Body>
            {problem ? <Notice tone="error">{problem}</Notice> : null}
            <Button label="Set up the second step" onPress={startEnrolment} busy={busy} />
          </>
        )}
        <Button label="Sign out" variant="secondary" onPress={signOut} />
      </Loaded>
    </Screen>
  );
}

const styles = StyleSheet.create({
  secret: { fontSize: 20, fontFamily: Platform.select({ android: 'monospace', ios: 'Menlo', default: 'monospace' }), color: colors.ink, letterSpacing: 1 },
});
