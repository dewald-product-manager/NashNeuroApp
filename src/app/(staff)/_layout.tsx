import { Stack } from 'expo-router';

import { colors } from '@/theme';

export const unstable_settings = { anchor: '(tabs)' };

/** The practice's side of the app: reception, nurses and the doctor. */
export default function StaffLayout() {
  return (
    <Stack
      screenOptions={{
        headerTintColor: colors.purple,
        headerStyle: { backgroundColor: colors.surface },
        headerTitleStyle: { color: colors.text },
        headerBackButtonDisplayMode: 'minimal',
      }}
    >
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="patient/[id]" options={{ title: 'Patient' }} />
      <Stack.Screen name="submission/[id]" options={{ title: 'Form' }} />
      <Stack.Screen name="staff-thread/[id]" options={{ title: 'Conversation' }} />
      <Stack.Screen name="issue-sick-note/[id]" options={{ title: 'Sick note' }} />
      <Stack.Screen name="issue-prescription/[id]" options={{ title: 'Prescription' }} />
      <Stack.Screen name="assign-form" options={{ title: 'Ask for a form' }} />
      <Stack.Screen name="request-payment" options={{ title: 'Request a payment' }} />
      <Stack.Screen name="send-document" options={{ title: 'Send a document' }} />
      <Stack.Screen name="link-requests" options={{ title: 'Accounts to link' }} />
      <Stack.Screen name="referring-doctors" options={{ title: 'Referring doctors' }} />
      <Stack.Screen name="uploads" options={{ title: 'Uploads to check' }} />
      <Stack.Screen name="new-patient" options={{ title: 'New patient' }} />
      <Stack.Screen name="book-patient" options={{ title: 'Book an appointment' }} />
      <Stack.Screen name="message-patient" options={{ title: 'New message' }} />
      <Stack.Screen name="document/[id]" options={{ title: 'Document' }} />
      <Stack.Screen name="to-sign" options={{ title: 'To sign' }} />
      <Stack.Screen name="data-requests" options={{ title: 'Privacy requests' }} />
      <Stack.Screen name="settings" options={{ title: 'Practice settings' }} />
    </Stack>
  );
}
