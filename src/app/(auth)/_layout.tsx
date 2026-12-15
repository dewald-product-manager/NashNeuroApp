import { Stack } from 'expo-router';

// Opened without a path (after signing out), this area starts at sign-in.
export const unstable_settings = { anchor: 'sign-in' };

export default function AuthLayout() {
  return <Stack screenOptions={{ headerShown: false }} />;
}
