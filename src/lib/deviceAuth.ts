import { Platform } from 'react-native';
import * as LocalAuthentication from 'expo-local-authentication';

/**
 * Asks for the phone's fingerprint, face or PIN before something that counts:
 * signing a form, signing a sick note or prescription. It proves the person
 * holding the phone is its owner, and is part of the electronic signature.
 * Returns null when they did, otherwise what to tell them. On the web
 * (testing only) it always passes.
 */
export async function deviceProblem(reason: string): Promise<string | null> {
  if (Platform.OS === 'web') return null;
  const level = await LocalAuthentication.getEnrolledLevelAsync();
  if (level === LocalAuthentication.SecurityLevel.NONE) {
    return 'This device has no screen lock. Set a PIN or fingerprint in its settings first: signing needs it.';
  }
  const result = await LocalAuthentication.authenticateAsync({
    promptMessage: reason,
    disableDeviceFallback: false,
  });
  return result.success ? null : 'Not signed. Signing needs your fingerprint, face or PIN.';
}
