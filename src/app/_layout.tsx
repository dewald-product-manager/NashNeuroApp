import { Platform } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ScreenCaptureGuard } from '@/components/ScreenCaptureGuard';
import { AppLockProvider } from '@/providers/AppLockProvider';
import { AuthProvider, useAuth } from '@/providers/AuthProvider';

const AREAS = ['forms-mode', '(auth)', 'mfa', 'new-password', '(patient)', '(staff)'] as const;

function RootNavigator() {
  const { area } = useAuth();

  // One area is open at a time. When that changes (signing in or out, MFA), the screen that closed is
  // replaced by the new area at once. Without redirectTo the app falls back to index, whose own
  // redirect is lost while the screens are being swapped, which leaves an empty page.
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="index" />
      {AREAS.map((name) => (
        <Stack.Protected key={name} guard={area === name} redirectTo={area}>
          <Stack.Screen name={name} />
        </Stack.Protected>
      ))}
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
