import type { ConfigContext, ExpoConfig } from 'expo/config';

/**
 * App configuration. TypeScript rather than app.json so each EAS build profile
 * can differ: APP_BUILD_PROFILE is set per profile in eas.json.
 *
 *   preview     QA APK for the team: 64-bit phones and desktop emulators
 *   sideload    the APK patients install by QR code: real phones only, incl. 32-bit budget phones
 *   production  the Google Play app bundle: every architecture (Play splits it per device)
 *
 * See research_notes/.../android_build_configuration.md for the reasoning.
 */
type BuildProfile = 'preview' | 'sideload' | 'production';
const profile = (process.env.APP_BUILD_PROFILE ?? 'preview') as BuildProfile;

const buildArchs: Record<BuildProfile, string[]> = {
  preview: ['arm64-v8a', 'x86_64'],
  sideload: ['armeabi-v7a', 'arm64-v8a'],
  production: ['armeabi-v7a', 'arm64-v8a', 'x86', 'x86_64'],
};

// Paste the ID that `npx eas-cli init` prints (it can't edit a TypeScript config itself). Not a secret.
const EAS_PROJECT_ID = '';

const BIOMETRIC_REASON ='Face ID keeps your medical information locked when you are not using the app.';

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'NashNeuroSpine',
  slug: 'nashneurospine',
  version: '0.1.0',
  scheme: 'nashneurospine',
  // Phones and tablets rotate freely: Android 16 ignores orientation locks on tablets anyway.
  orientation: 'default',
  icon: './assets/icon.png',
  userInterfaceStyle: 'light',
  backgroundColor: '#F8FAFC',
  ios: {
    supportsTablet: true,
    bundleIdentifier: 'za.co.nashneurospine.patients',
    infoPlist: { NSFaceIDUsageDescription: BIOMETRIC_REASON },
  },
  android: {
    package: 'za.co.nashneurospine.patients',
    allowBackup: false,
    permissions: [],
    // No library may add these. SMS, notification-listener and accessibility permissions also make
    // Google Play Protect block sideloaded installs in South Africa (enhanced fraud protection pilot).
    blockedPermissions: [
      'android.permission.SYSTEM_ALERT_WINDOW',
      'android.permission.RECORD_AUDIO',
      'android.permission.READ_SMS',
      'android.permission.RECEIVE_SMS',
      'android.permission.SEND_SMS',
      'android.permission.READ_CALL_LOG',
      'android.permission.BIND_NOTIFICATION_LISTENER_SERVICE',
      'android.permission.BIND_ACCESSIBILITY_SERVICE',
      'android.permission.REQUEST_INSTALL_PACKAGES',
      'android.permission.QUERY_ALL_PACKAGES',
      // Files are picked through the system document picker, which needs no storage permission.
      'android.permission.READ_EXTERNAL_STORAGE',
      'android.permission.WRITE_EXTERNAL_STORAGE',
    ],
    adaptiveIcon: {
      backgroundColor: '#F8FAFC',
      foregroundImage: './assets/android-icon-foreground.png',
      backgroundImage: './assets/android-icon-background.png',
      monochromeImage: './assets/android-icon-monochrome.png',
    },
    // Temporary opt-out: Android 16 turns predictive back on for apps targeting API 36. Test, then enable.
    predictiveBackGestureEnabled: false,
  },
  web: {
    output: 'single',
    favicon: './assets/favicon.png',
  },
  plugins: [
    'expo-router',
    // Backup and device-transfer rules come from ./plugins/withNoBackup instead (stricter).
    ['expo-secure-store', { configureAndroidBackup: false }],
    ['expo-local-authentication', { faceIDPermission: BIOMETRIC_REASON }],
    'expo-font',
    'expo-web-browser',
    'expo-sharing',
    // Local reminders only: no push service, so no Firebase project or push token.
    ['expo-notifications', { color: '#34379C' }],
    './plugins/withNoBackup',
    [
      'expo-build-properties',
      {
        android: {
          buildArchs: buildArchs[profile] ?? buildArchs.production,
          // R8 is on by default in SDK 58; stated here so it is never switched off by accident.
          enableMinifyInReleaseBuilds: true,
          enableShrinkResourcesInReleaseBuilds: true,
          // Uncompressed Hermes bytecode starts faster on budget phones.
          enableBundleCompression: false,
          // Keeps native libraries page-aligned for Android's 16 KB memory pages.
          useLegacyPackaging: false,
          usesCleartextTraffic: false,
        },
      },
    ],
  ],
  experiments: {
    typedRoutes: true,
  },
  ...(EAS_PROJECT_ID ? { extra: { ...config.extra, eas: { projectId: EAS_PROJECT_ID } } } : {}),
});
