# Testing and installing the app

There are four ways to run the app. Each step up gets closer to what patients will get:

| | Where it runs | Needs | Good for |
|---|---|---|---|
| **1. Checks** | This computer | Nothing | Catching code and configuration errors |
| **2. Browser** | This computer | Test backend (§0) | Quick look at screens and sign-in |
| **3. Expo Go** | Your Android phone or tablet | Test backend, the free Expo Go app | Real touch, rotation, fingerprint lock, screenshot blocking |
| **4. The APK** | Any Android phone or tablet | Test backend, Expo account | Exactly what patients install: permissions, no-backup rules, build size |

> **Made-up data only.** The test backend is a managed Supabase project outside South Africa. Never put real patient information into it (see [PLAN.md](PLAN.md), decision D2).

## 0. Set up a test backend (once, about 10 minutes)

1. Create a free project at [supabase.com](https://supabase.com). Any region is fine for testing.
2. In the project's **SQL Editor**, run [supabase/migrations/20261214000000_profiles.sql](../supabase/migrations/20261214000000_profiles.sql). It creates the `profiles` table, its row-level security and the profile that is created at first sign-up.
3. Under **Authentication → Users → Add user**, create two test accounts, each with **Auto Confirm User** ticked:
   - `patient.test@example.com`
   - `staff.test@example.com`
4. Make the second one staff, in the SQL Editor:
   ```sql
   update public.profiles
   set role = 'staff', full_name = 'Test Reception'
   where id = (select id from auth.users where email = 'staff.test@example.com');

   update public.profiles
   set full_name = 'Thandi Test'
   where id = (select id from auth.users where email = 'patient.test@example.com');
   ```
5. Under **Project Settings → API keys**, copy the **project URL** and the **publishable key**. Never use the secret or `service_role` key.
6. In the repo:
   ```bash
   cp .env.example .env.local
   # put the URL and publishable key into .env.local
   ```

## 1. Automated checks

```bash
npm install
npm run typecheck   # TypeScript
npm run lint        # ESLint
npm run doctor      # Expo's 20 project checks
```

## 2. In the browser

```bash
npm run web
```

It opens at `http://localhost:8081`. This shows the screens, sign-in and the patient and staff areas. The app lock and screenshot blocking are phone-only, so they don't appear on the web.

## 3. On your phone or tablet with Expo Go

1. Install **Expo Go** from the Play Store. It must support SDK 58.
2. On the computer, run `npm start`. A QR code appears in the terminal.
3. Scan it with Expo Go. The phone and computer must be on the same Wi-Fi. If they can't be, use `npx expo start --tunnel`.
4. Code changes reload on the phone as you save.

This tests real touch, rotation, the fingerprint/PIN lock and screenshot blocking. It does **not** apply the native build settings: blocked permissions, no-backup rules, CPU architectures and shrinking. Only the APK has those.

## 4. The real APK, installed by QR code

### Once

```bash
npx eas-cli login
npx eas-cli init     # creates the project on expo.dev and prints its ID
```

1. Paste the printed ID into `EAS_PROJECT_ID` in [app.config.ts](../app.config.ts).
2. Give the cloud build the backend address. The `.env.local` file is never uploaded, so set the values in EAS:
   ```bash
   npx eas-cli env:set preview --name EXPO_PUBLIC_SUPABASE_URL --value https://YOUR-PROJECT.supabase.co --visibility plaintext
   npx eas-cli env:set preview --name EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY --value sb_publishable_... --visibility plaintext
   ```
   These two values are public by design: they are built into the app and readable by anyone who has it. **Never** put a secret key in an `EXPO_PUBLIC_` variable.

### Each build

```bash
npm run build:preview
```

1. The build runs in Expo's cloud. On the free plan it can wait in a queue, so expect 10–30 minutes.
2. When it finishes, the terminal and the build page on expo.dev show an **Install** button with a **QR code**.
3. **Back up the signing key after the first build:** `npx eas-cli credentials` → Android → download the keystore, and store it offline. The same key must later be used on Google Play.

### Installing on a phone or tablet

1. Scan the QR code with the phone camera and open the link. The APK downloads in the browser.
2. Open the downloaded file. The first time, Android asks to allow **"Install unknown apps"** for the browser: allow it, then go back.
3. Play Protect may say the app is unknown, or offer to scan it. Choose **Scan app** or **Install anyway**. This is normal for an app that is not yet on Google Play.
4. Open **NashNeuroSpine**.

**Updating:** install a newer build over the old one; sign-in and data are kept. Android refuses the update if it is signed with a different key, which is why the key backup matters.

**Removing:** long-press the app icon, then **Uninstall**.

> `build:preview` is the team's test build (64-bit phones and emulators). Patients will get `npm run build:apk` (the `sideload` profile, which adds 32-bit budget phones), from the practice's download page with its SHA-256 checksum. Set the same two variables in the `production` environment first.

## What to test

| Check | Expected |
|---|---|
| Start with no `.env.local` / no EAS variables | A "Not configured" screen, not a crash |
| Sign in with a wrong password | "That email and password do not match…", the same for a wrong email |
| Sign in as `patient.test@example.com` | Tabs: Home ("Hello, Thandi"), Forms, Documents, Messages, Profile |
| Sign in as `staff.test@example.com` | Tabs: Dashboard, Patients, Submissions |
| Go to the home screen for **more than 60 seconds**, then return | "Locked"; fingerprint/PIN unlocks |
| Leave for less than 60 seconds | No lock |
| **Sign out** on the lock screen, then sign in again | No lock screen straight after signing in |
| A phone with **no screen lock** set, after 60 s away | Signed out instead of locked |
| Take a screenshot (phone/APK) | Blocked, or a black image |
| Recent-apps view | App preview is blank |
| Rotate a tablet, at both 8" and 11" | Layout follows; no restart; content keeps a readable width |
| Phone text size at maximum (Settings → Display) | Text grows; nothing cut off |
| APK only: Settings → Apps → NashNeuroSpine → Permissions | No permissions to grant (internet and biometrics are automatic) |
| Profile → Sign out | Back to sign-in |

Report problems with the device model, Android version, and whether it was the browser, Expo Go or the APK.
