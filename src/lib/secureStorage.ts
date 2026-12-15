import { Platform } from 'react-native';
import { File, Paths } from 'expo-file-system';
import * as SecureStore from 'expo-secure-store';

/**
 * Where the login session is kept.
 *
 * Phones and tablets: the hardware-backed keystore (Android Keystore / iOS
 * Keychain), never AsyncStorage, which is plain files on the device. Secure
 * storage limits the size of a single value, so the session is split into
 * chunks.
 *
 * Web (practice admin in a browser): sessionStorage, so the session ends when
 * the tab is closed instead of lingering on a shared reception computer.
 */

const CHUNK_SIZE = 1800;
const OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};

// SecureStore keys may only contain letters, digits, ".", "-" and "_".
const safeKey = (key: string) => key.replace(/[^\w.-]/g, '_');

async function nativeGet(key: string): Promise<string | null> {
  const k = safeKey(key);
  const count = await SecureStore.getItemAsync(`${k}.n`, OPTIONS);
  if (count === null) return null;
  const parts: string[] = [];
  for (let i = 0; i < Number(count); i++) {
    const part = await SecureStore.getItemAsync(`${k}.${i}`, OPTIONS);
    if (part === null) return null; // a partial write: treat as signed out
    parts.push(part);
  }
  return parts.join('');
}

async function nativeRemove(key: string): Promise<void> {
  const k = safeKey(key);
  const count = Number((await SecureStore.getItemAsync(`${k}.n`, OPTIONS)) ?? 0);
  for (let i = 0; i < count; i++) await SecureStore.deleteItemAsync(`${k}.${i}`, OPTIONS);
  await SecureStore.deleteItemAsync(`${k}.n`, OPTIONS);
}

async function nativeSet(key: string, value: string): Promise<void> {
  await nativeRemove(key);
  const k = safeKey(key);
  const count = Math.ceil(value.length / CHUNK_SIZE);
  for (let i = 0; i < count; i++) {
    await SecureStore.setItemAsync(`${k}.${i}`, value.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE), OPTIONS);
  }
  await SecureStore.setItemAsync(`${k}.n`, String(count), OPTIONS);
}

/**
 * iOS keeps the keychain when an app is deleted, so whoever installs it again would find the last person still
 * signed in. The app's own files do go: without the marker among them, this is a new installation.
 */
async function forgetEarlierInstallation(key: string): Promise<void> {
  if (Platform.OS !== 'ios') return;
  try {
    const marker = new File(Paths.document, 'installed');
    if (marker.exists) return;
    await nativeRemove(key);
    marker.create();
  } catch {
    // Tried again at the next start.
  }
}

const webStore = () => (typeof window === 'undefined' ? null : window.sessionStorage);

export const secureStorage = {
  getItem: (key: string) =>
    Platform.OS === 'web' ? Promise.resolve(webStore()?.getItem(key) ?? null)
      : forgetEarlierInstallation(key).then(() => nativeGet(key)),
  setItem: (key: string, value: string) =>
    Platform.OS === 'web' ? Promise.resolve(webStore()?.setItem(key, value)) : nativeSet(key, value),
  removeItem: (key: string) =>
    Platform.OS === 'web' ? Promise.resolve(webStore()?.removeItem(key)) : nativeRemove(key),
};
