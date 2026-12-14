import { Platform } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ScreenCaptureGuard } from '@/components/ScreenCaptureGuard';
import { AppLockProvider } from '@/providers/AppLockProvider';
import { AuthProvider, useAuth } from '@/providers/AuthProvider';

function RootNavigator() {
  const { session, isStaff, staffVerified } = useAuth();
  const signedIn = Boolean(session);

  // Which areas a person can open. This only shapes navigation: the database
  // refuses staff data to patients, and to staff without MFA, whatever the app shows.
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="index" />
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="(auth)" />
      </Stack.Protected>
      <Stack.Protected guard={signedIn && !isStaff}>
        <Stack.Screen name="(patient)" />
      </Stack.Protected>
      <Stack.Protected guard={signedIn && isStaff && !staffVerified}>
        <Stack.Screen name="mfa" />
      </Stack.Protected>
      <Stack.Protected guard={signedIn && isStaff && staffVerified}>
        <Stack.Screen name="(staff)" />
      </Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <AppLockProvider>
          {Platform.OS !== 'web' && <ScreenCaptureGuard />}
          <StatusBar style="dark" />
          <RootNavigator />
        </AppLockProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}
