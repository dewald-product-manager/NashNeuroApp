import { Platform } from 'react-native';
import * as LocalAuthentication from 'expo-local-authentication';

/**
 * Asks for the phone's fingerprint, face or PIN before something that counts:
 * signing a form, signing a sick note or prescription. It proves the person
 * holding the phone is its owner, and is part of the electronic signature.
 * Returns false if they cancel. On the web (testing only) it always passes.
 */
export async function confirmWithDevice(reason: string): Promise<boolean> {
  if (Platform.OS === 'web') return true;
  const level = await LocalAuthentication.getEnrolledLevelAsync();
  if (level === LocalAuthentication.SecurityLevel.NONE) return false;
  const result = await LocalAuthentication.authenticateAsync({
    promptMessage: reason,
    disableDeviceFallback: false,
  });
  return result.success;
}
