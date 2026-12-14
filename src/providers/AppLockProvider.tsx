import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState, Platform, StyleSheet, Text, View } from 'react-native';
import * as LocalAuthentication from 'expo-local-authentication';

import { Button } from '@/components/Button';
import { useAuth } from '@/providers/AuthProvider';
import { colors, spacing } from '@/theme';

// How long the app may sit in the background before it asks for a fingerprint, face or device PIN again.
const LOCK_AFTER_MS = 60_000;

/**
 * Locks a signed-in app after it has been in the background.
 *
 * The device's own lock (fingerprint, face or PIN) unlocks it. A device with
 * no screen lock at all cannot protect the data, so the person is signed out
 * instead and must enter their password again.
 *
 * This is a screen-level lock. The plan (docs/PLAN.md) upgrades it to a key in
 * the secure keystore that only a successful fingerprint/PIN check releases.
 */
export function AppLockProvider({ children }: { children: ReactNode }) {
  const { session, signOut } = useAuth();
  // The lock belongs to the account that was signed in when it engaged, so a
  // sign-out (or a different person signing in) never inherits it.
  const [lockedFor, setLockedFor] = useState<string | null>(null);
  const backgroundedAt = useRef<number | null>(null);
  const userId = session?.user.id ?? null;

  const unlock = useCallback(async () => {
    const level = await LocalAuthentication.getEnrolledLevelAsync();
    if (level === LocalAuthentication.SecurityLevel.NONE) {
      setLockedFor(null);
      await signOut();
      return;
    }
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage: 'Unlock NashNeuroSpine',
      disableDeviceFallback: false,
    });
    if (result.success) setLockedFor(null);
  }, [signOut]);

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

  const showLock = lockedFor !== null && lockedFor === userId;

  return (
    <>
      {children}
      {showLock && (
        <View style={styles.overlay} accessibilityViewIsModal>
          <Text style={styles.title}>Locked</Text>
          <Text style={styles.body}>Your medical information is hidden until you unlock the app.</Text>
          <Button label="Unlock" onPress={unlock} />
          <Button
            label="Sign out"
            variant="secondary"
            onPress={() => {
              setLockedFor(null);
              void signOut();
            }}
          />
        </View>
      )}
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
