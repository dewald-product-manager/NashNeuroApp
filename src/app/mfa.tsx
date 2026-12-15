import { useState } from 'react';
import { Linking, PixelRatio, Platform, StyleSheet, Text, View } from 'react-native';
import makeQr from 'qrcode-generator';

import { Button } from '@/components/Button';
import { TextField } from '@/components/inputs';
import { Screen } from '@/components/Screen';
import { Body, Card, Heading, Loaded, Notice } from '@/components/ui';
import { authenticatorErrorText, errorText, useLoad } from '@/lib/data';
import { backend } from '@/lib/backend';
import { useAuth } from '@/providers/AuthProvider';
import { colors } from '@/theme';

type Enrolment = { factorId: string; secret: string; uri: string };

async function loadFactor() {
  // Asked again, in case an authenticator app was set up on another device or removed by the practice.
  const { error } = await backend.auth.refresh();
  if (error) throw error;
  return { verifiedId: (await backend.auth.getSession())?.factor_id ?? null };
}

/** Each row of a QR code as run lengths, light first: light, dark, light, ... with the 4 light modules a scanner needs around it. */
function qrRows(text: string): number[][] {
  const qr = makeQr(0, 'M');
  qr.addData(text);
  qr.make();
  const n = qr.getModuleCount();
  return Array.from({ length: n + 8 }, (_, r) => {
    const runs = [0];
    let dark = false;
    for (let c = 0; c < n + 8; c++) {
      const inside = r >= 4 && c >= 4 && r < n + 4 && c < n + 4;
      if ((inside && qr.isDark(r - 4, c - 4)) !== dark) {
        dark = !dark;
        runs.push(0);
      }
      runs[runs.length - 1]! += 1;
    }
    return runs;
  });
}

/** Drawn with plain views, so it needs no native module. The key inside never leaves the device. */
function QrCode({ text }: { text: string }) {
  const rows = qrRows(text);
  // Whole pixels, or thin light lines appear between the rows.
  const size = PixelRatio.roundToNearestPixel(220 / rows.length);
  return (
    <View accessible accessibilityRole="image" accessibilityLabel="QR code to scan with your authenticator app" style={styles.qr}>
      {rows.map((runs, r) => (
        <View key={r} style={styles.qrRow}>
          {runs.map((length, i) => (
            <View key={i} style={{ width: length * size, height: size, backgroundColor: i % 2 === 1 ? '#000000' : '#FFFFFF' }} />
          ))}
        </View>
      ))}
    </View>
  );
}

/**
 * Staff see patient data only after a second factor: a 6-digit code from an
 * authenticator app. The database checks the session's assurance level (aal2)
 * on every query, so this screen is a convenience, not the protection.
 */
export default function Mfa() {
  const { refreshMfa, signOut, session } = useAuth();
  const { data, loading, error, reload } = useLoad(loadFactor, session?.user.id ?? '');
  const [enrolment, setEnrolment] = useState<Enrolment | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [openProblem, setOpenProblem] = useState<string | null>(null);

  async function startEnrolment() {
    setBusy(true);
    setProblem(null);
    const { data: enrolled, error: e } = await backend.auth.newAuthenticator();
    setBusy(false);
    if (e || !enrolled) return setProblem(errorText(e));
    setEnrolment({ factorId: enrolled.id, secret: enrolled.secret, uri: enrolled.uri });
  }

  function openAuthenticator() {
    if (!enrolment) return;
    setOpenProblem(null);
    Linking.openURL(enrolment.uri).catch(() =>
      setOpenProblem('There is no authenticator app on this device. Install one, or scan the code with your phone.'),
    );
  }

  async function verify() {
    setProblem(null);
    const factorId = enrolment?.factorId ?? data?.verifiedId;
    if (!factorId || !/^\d{6}$/.test(code.trim())) return setProblem('Enter the 6-digit code from your authenticator app.');
    setBusy(true);
    const { error: e } = await backend.auth.secondStep(factorId, code.trim());
    if (e) {
      setBusy(false);
      setCode('');
      return setProblem(authenticatorErrorText(e));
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
                  Install an authenticator app (Google Authenticator or Microsoft Authenticator) on your own phone. In it,
                  add an account and scan this code. Then type the 6-digit code it shows.
                </Body>
                <QrCode text={enrolment.uri} />
                <Body muted>Cannot scan it? Type this key into the authenticator app instead:</Body>
                <Text selectable style={styles.secret}>{enrolment.secret.replace(/(.{4})/g, '$1 ').trim()}</Text>
                {Platform.OS !== 'web' ? (
                  <Button label="Open the authenticator app on this device" variant="secondary" onPress={openAuthenticator} />
                ) : null}
                {openProblem ? <Notice tone="error">{openProblem}</Notice> : null}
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
      </Loaded>
      {/* Outside, so there is always a way on and a way out: no other screen can be reached from here. */}
      {error ? <Button label="Try again" onPress={reload} /> : null}
      <Button label="Sign out" variant="secondary" onPress={signOut} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  qr: { alignSelf: 'center', backgroundColor: '#FFFFFF' },
  qrRow: { flexDirection: 'row' },
  secret: { fontSize: 20, fontFamily: Platform.select({ android: 'monospace', ios: 'Menlo', default: 'monospace' }), color: colors.ink, letterSpacing: 1 },
});
