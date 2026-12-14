import { usePreventScreenCapture } from 'expo-screen-capture';

/**
 * Blocks screenshots and screen recording, and blanks the app's preview in the
 * recent-apps switcher, so medical details are not copied off the screen or
 * seen over someone's shoulder. Rendered on phones and tablets only.
 */
export function ScreenCaptureGuard() {
  usePreventScreenCapture();
  return null;
}
