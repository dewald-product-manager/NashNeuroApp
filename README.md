# NashNeuroSpine patient app

The patient and practice app for Dr Nash Munthree's neurosurgery and spine practice in Johannesburg. It runs on Android phones and tablets, and in a browser for the practice's admin dashboard.

- **Patients:** a personal profile, the practice's forms (adapted from the website), documents, sick notes, prescriptions, messages and reminders.
- **Practice staff:** a dashboard to invite and verify patients, review form submissions, and send documents and messages.

The public website lives in a separate repo (`NashNeuroSurgery`). It deliberately holds no health data; this app is the "authenticated patient services" that repo's `docs/future-modules.md` sets aside.

> **Status:** project skeleton. Sign-in, role-based navigation, the security baseline and the APK build configuration are in place; the features are placeholders. **[docs/PLAN.md](docs/PLAN.md)** has the decisions and the phased roadmap; [the research report](reports/NashNeuroSpine%20patient%20app%20research.md) has the evidence.

## Stack

| Part | Choice |
|---|---|
| App | Expo SDK 58 (React Native 0.88, TypeScript, Expo Router) |
| Backend | Supabase (Postgres with row-level security, Auth, Storage), hosted in South Africa for production (see the plan, decision D2) |
| Builds | EAS Build in the cloud: no Android SDK or Java needed on this machine |
| First release | A sideloaded APK installed by QR code; Google Play after the first version |

## Layout

```
src/
  app/                  Screens (Expo Router: the file path is the route)
    _layout.tsx         Providers, screenshot blocking, role-based navigation guards
    index.tsx           Sends people to sign-in, the patient area or the staff area
    (auth)/sign-in.tsx
    (patient)/          Home, Forms, Documents, Messages, Profile
    (staff)/            Dashboard, Patients, Submissions
  lib/supabase.ts       The only backend client (publishable key; RLS decides access)
  lib/secureStorage.ts  Session kept in the hardware keystore, never AsyncStorage
  providers/            AuthProvider (session + role from the database), AppLockProvider
  components/           Screen, Button, ComingSoon, TabIcon, ScreenCaptureGuard
  theme/                Colours from the website, spacing, touch-target sizes
assets/brand/           Logo mark from the website
plugins/                Config plugins (no backup or transfer of app data)
app.config.ts           App config; build-profile-specific settings
docs/                   PLAN.md (decisions, roadmap) and TESTING.md (test and install)
supabase/migrations/    Database schema and row-level security
research_notes/, reports/   The research behind the plan
```

## Getting started

**[docs/TESTING.md](docs/TESTING.md)** walks through setting up a test backend and running the app in a browser, in Expo Go on a phone or tablet, and as the real APK installed by QR code.

```bash
npm install
cp .env.example .env.local      # then fill in the Supabase URL and publishable key
npm start                       # scan the QR code with a development build, or press w for web
npm run typecheck
npm run doctor                  # Expo's project health check
```

## Building the APK

Builds run in the Expo cloud (EAS), because Expo can't build locally on Windows. Needs an Expo account (`npx eas-cli login`) and, the first time, `npx eas-cli init` to link the project.

```bash
npm run build:preview  # QA APK for the team (64-bit phones and emulators)
npm run build:apk      # The patient APK, installed by QR code (32- and 64-bit phones)
npm run build:play     # App bundle (.aab) for Google Play, later
```

Each profile sets `APP_BUILD_PROFILE`, which [app.config.ts](app.config.ts) reads to choose the CPU architectures. **Back up the signing keystore offline after the first build** (`npx eas-cli credentials`): Google Play must later use the same key, or Play can never update the sideloaded installs. The full release checklist is in [docs/PLAN.md](docs/PLAN.md#4-the-apk-build-and-release).

## Security baseline (already in the skeleton)

- **Session storage:** the login session is kept in the Android Keystore / iOS Keychain, split into chunks. It is never in plain storage. On web it lives in `sessionStorage` and ends when the tab closes.
- **App lock:** after 60 seconds in the background the app locks until the device's fingerprint, face or PIN unlocks it. A device with no screen lock is signed out instead.
- **Screenshots:** screenshots and screen recording are blocked, and the recent-apps preview is blanked.
- **No backup or transfer:** app data never leaves the phone by cloud backup or phone-to-phone transfer ([plugins/withNoBackup.js](plugins/withNoBackup.js)).
- **Minimal permissions:** the release manifest holds only internet, biometrics and vibrate. SMS, accessibility, overlay, microphone, storage and install-packages permissions are blocked; the SMS and accessibility ones would also trigger Play Protect's sideloading block in South Africa.
- **Sign-in:** uses PKCE, and a failed sign-in never reveals whether an email is registered.
- **Roles:** come from the database, never from the device. The app's route guards only shape navigation; **row-level security on the server is the real control**.
- **Secrets:** only the public URL and the publishable key ship in the app. No service-role key or other secret may ever be added to it.

The full security plan, including MFA for staff, audit logging, POPIA obligations and penetration testing, is in [docs/PLAN.md](docs/PLAN.md).

## Known items

- `npm audit` reports 3 moderate issues in `minimatch`, used by Expo's build tooling (`@expo/fingerprint`). It does not ship in the app. The suggested `npm audit fix --force` would downgrade Expo to SDK 52, so wait for an Expo patch instead.
