import { useEffect } from 'react';
import { Platform } from 'react-native';
import { disableAppSwitcherProtectionAsync, enableAppSwitcherProtectionAsync, usePreventScreenCapture } from 'expo-screen-capture';

/**
 * Blocks screenshots and screen recording, and hides the app's preview in the
 * recent-apps switcher (Android blanks it by itself, iOS blurs it when asked), so
 * medical details are not copied off the screen or seen over someone's shoulder.
 * Rendered on phones and tablets only.
 */
export function ScreenCaptureGuard() {
  usePreventScreenCapture();
  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    enableAppSwitcherProtectionAsync(1).catch(() => undefined);
    return () => void disableAppSwitcherProtectionAsync().catch(() => undefined);
  }, []);
  return null;
}
