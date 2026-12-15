import { Platform } from 'react-native';
import * as Clipboard from 'expo-clipboard';

/**
 * What staff copied (a name, an ID number) must not be one "Paste" away for the patient who gets the iPad next,
 * nor what one patient copied for the one after.
 */
export async function clearClipboard(): Promise<void> {
  if (Platform.OS === 'web') return;
  await Clipboard.setStringAsync('').catch(() => undefined);
}
