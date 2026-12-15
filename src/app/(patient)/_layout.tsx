import { Stack } from 'expo-router';

import { colors } from '@/theme';

export const unstable_settings = { anchor: '(tabs)' };

/** The patient's side of the app: the tabs, and the screens that open over them. */
export default function PatientLayout() {
  return (
    <Stack
      screenOptions={{
        headerTintColor: colors.ink,
        headerStyle: { backgroundColor: colors.surface },
        headerTitleStyle: { color: colors.text },
        headerBackButtonDisplayMode: 'minimal',
      }}
    >
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="form/[slug]" options={{ title: 'Form' }} />
      <Stack.Screen name="thread/[id]" options={{ title: 'Message' }} />
      <Stack.Screen name="new-message" options={{ title: 'New message' }} />
      <Stack.Screen name="appointments" options={{ title: 'Appointments' }} />
      <Stack.Screen name="book" options={{ title: 'Book an appointment' }} />
      <Stack.Screen name="payments" options={{ title: 'Payments' }} />
      <Stack.Screen name="sick-note/[id]" options={{ title: 'Sick note' }} />
      <Stack.Screen name="prescription/[id]" options={{ title: 'Prescription' }} />
      <Stack.Screen name="upload" options={{ title: 'Send a document' }} />
      <Stack.Screen name="link" options={{ title: 'Link your account' }} />
      <Stack.Screen name="my-details" options={{ title: 'My details' }} />
      <Stack.Screen name="privacy" options={{ title: 'Privacy and my data' }} />
    </Stack>
  );
}
