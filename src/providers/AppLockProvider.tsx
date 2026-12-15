import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState, BackHandler, Platform, StyleSheet, Text, View } from 'react-native';
import * as LocalAuthentication from 'expo-local-authentication';
import { FullWindowOverlay } from 'react-native-screens';

import { Button } from '@/components/Button';
import { documentMayBeOpen } from '@/lib/files';
import { useAuth } from '@/providers/AuthProvider';
import { colors, spacing } from '@/theme';

// How long the app may sit in the background before it asks for a fingerprint, face or device PIN again.
const LOCK_AFTER_MS = 60_000;

/**
 * Locks a signed-in app after it has been in the background, and whenever it starts
 * with someone still signed in: closing the app and opening it again is no way past the lock.
 *
 * The device's own lock (fingerprint, face or PIN) unlocks it. A device with
 * no screen lock at all cannot protect the data, so the person is signed out
 * instead and must enter their password again.
 *
 * This is a screen-level lock. The plan (docs/PLAN.md) upgrades it to a key in
 * the secure keystore that only a successful fingerprint/PIN check releases.
 */
export function AppLockProvider({ children }: { children: ReactNode }) {
  const { session, signOut, restored } = useAuth();
  // The lock belongs to the account that was signed in when it engaged, so a
  // sign-out (or a different person signing in) never inherits it.
  const [lockedFor, setLockedFor] = useState<string | null>(null);
  // Whoever was still signed in at start and has since unlocked the app.
  const [openedFor, setOpenedFor] = useState<string | null>(null);
  // iOS shows documents, the share sheet and printing above the app, and nothing here can close them. So whoever
  // signs out from the lock while one may still be open leaves a cover over it.
  const [covered, setCovered] = useState(false);
  const backgroundedAt = useRef<number | null>(null);
  const userId = session?.user.id ?? null;

  const leave = useCallback(async () => {
    // Covered first, uncovered last: the other way round shows the file while signing out.
    if (Platform.OS === 'ios' && documentMayBeOpen()) setCovered(true);
    await signOut();
    setLockedFor(null);
  }, [signOut]);

  const unlock = useCallback(async () => {
    const level = await LocalAuthentication.getEnrolledLevelAsync();
    if (level === LocalAuthentication.SecurityLevel.NONE) return leave();
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage: 'Unlock NashNeuroSpine',
      disableDeviceFallback: false,
    });
    if (result.success) {
      setLockedFor(null);
      setOpenedFor(userId);
    }
  }, [leave, userId]);

  const startLock = Platform.OS !== 'web' && restored && openedFor !== userId;
  useEffect(() => {
    // The state changes only after the person answers the system prompt.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (startLock) void unlock();
  }, [startLock, unlock]);

  useEffect(() => {
    if (Platform.OS === 'web' || !userId) return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') {
        backgroundedAt.current = Date.now();
      } else if (state === 'active' && backgroundedAt.current !== null) {
        const away = Date.now() - backgroundedAt.current;
        backgroundedAt.current = null;
        if (away > LOCK_AFTER_MS) {
          setLockedFor(userId);
          void unlock();
        }
      }
    });
    return () => sub.remove();
  }, [userId, unlock]);

  const showLock = startLock || (lockedFor !== null && lockedFor === userId);

  useEffect(() => {
    if (!showLock || Platform.OS === 'web') return;
    // The back button must not move the screens behind the lock.
    const sub = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => sub.remove();
  }, [showLock]);

  const lock = covered ? (
    <View style={styles.overlay} accessibilityViewIsModal>
      <Text style={styles.title}>Signed out</Text>
      <Text style={styles.body}>Close the app fully and open it again. That also closes any document that was still open.</Text>
    </View>
  ) : showLock ? (
    <View style={styles.overlay} accessibilityViewIsModal>
      <Text style={styles.title}>Locked</Text>
      <Text style={styles.body}>Your medical information is hidden until you unlock the app.</Text>
      <Button label="Unlock" onPress={unlock} />
      <Button label="Sign out" variant="secondary" onPress={leave} />
    </View>
  ) : null;

  return (
    <>
      {children}
      {lock && Platform.OS === 'ios' ? <FullWindowOverlay>{lock}</FullWindowOverlay> : lock}
    </>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
    gap: spacing.md,
  },
  title: { fontSize: 28, fontWeight: '700', color: colors.ink },
  body: { fontSize: 16, color: colors.slate, textAlign: 'center', maxWidth: 360 },
});
