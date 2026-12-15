# NashNeuroSpine patient app

The patient and practice app for Dr Nash Munthree's neurosurgery and spine practice in Johannesburg. It runs on Android phones and tablets, and in a browser for the practice's admin dashboard.

- **Patients:** a personal profile, the practice's forms (rebuilt from the website), scan and document uploads, sick notes, prescriptions, secure messages, booking, payments, reminders, and a privacy page with the access log.
- **Practice staff:** a dashboard; patient files; form submissions; uploads to check; account linking; a diary; messages; sick-note and prescription editors (only the doctor issues); payment requests; settings.

The public website lives in a separate repo (`NashNeuroSurgery`). It deliberately holds no health data; this app is the "authenticated patient services" that repo's `docs/future-modules.md` sets aside.

> **Status:** test version, with made-up data only. To put it on a tablet, follow **[docs/TABLET.md](docs/TABLET.md)**. The patient and practice features above are built, and every database access rule is tested (`npm test`). Booking, payments and issuing live in the app's own database for now; GoodX integration comes later. Not yet built: live message updates, the minimum-version gate, kiosk mode, licensed outcome scores, a direct link to an accredited e-signature (AES) provider and the GoodX link. **[docs/PLAN.md](docs/PLAN.md)** has the decisions and the phased roadmap; [the research report](reports/NashNeuroSpine%20patient%20app%20research.md) has the evidence.

## Stack

| Part | Choice |
|---|---|
| App | Expo SDK 58 (React Native 0.88, TypeScript, Expo Router) |
| Backend | Supabase (Postgres with row-level security, Auth with MFA, Storage, Edge Functions), hosted in South Africa for production (see the plan, decision D2) |
| Email | Resend, through Supabase: sign-up and password codes, security notices ([docs/EMAIL.md](docs/EMAIL.md)) |
| Payments | Paystack (rand), through two Edge Functions; card details never touch the app |
| Builds | EAS Build in the cloud: no Android SDK or Java needed on this machine |
| First release | A sideloaded APK installed by QR code; Google Play after the first version |

## Layout

```
src/
  app/                  Screens (Expo Router: the file path is the route)
    _layout.tsx         Providers, screenshot blocking, role-based navigation guards
    index.tsx           Sends people to sign-in, MFA, the patient area or the staff area
    mfa.tsx             Staff authenticator set-up and code check
    (auth)/             Sign in, create an account, forgot password
    new-password.tsx    The last step of a password reset
    (patient)/(tabs)/   Home, Forms, My file, Messages, Profile
    (patient)/          Form, upload, booking, payments, sick note, prescription, privacy…
    (staff)/(tabs)/     Today, Patients, Forms, Diary, Messages
    (staff)/            Patient file, submission, sick-note and prescription editors, settings…
  forms/                The form engine: schema types, the website's validation rules, FormView
  lib/supabase.ts       The only backend client (publishable key; RLS decides access)
  lib/secureStorage.ts  Session kept in the hardware keystore, never AsyncStorage
  lib/                  Data loading, files (private cache), clinical PDFs, reminders, dates
  providers/            AuthProvider (session, role, MFA level), AppLockProvider
  components/           Screen, Button, ui, inputs, Conversation, ClinicalDocument, staff/
  theme/                Colours from the website, spacing, touch-target sizes
assets/brand/           Logo mark from the website
plugins/                Config plugins (no backup or transfer of app data)
app.config.ts           App config; build-profile-specific settings
docs/                   PLAN.md (decisions, roadmap), TABLET.md (install), TESTING.md, SIGNING.md, EMAIL.md (Resend)
verify/                 The public page that checks a sick note or prescription (static, for Cloudflare)
supabase/migrations/    Database schema and row-level security (run in name order)
supabase/config.jsonc   Sign-in and email settings, with the emails in supabase/templates/
supabase/functions/     Paystack checkout and webhook (Edge Functions)
tests/                  Database access tests (PGlite, no Docker), document, form-rule and email tests
research_notes/, reports/   The research behind the plan
```

## Getting started

**[docs/TESTING.md](docs/TESTING.md)** walks through setting up a test backend and running the app in a browser, in Expo Go on a phone or tablet, and as the real APK installed by QR code.

```bash
npm install
cp .env.example .env.local      # then fill in the Supabase URL and publishable key
npm start                       # scan the QR code with a development build, or press w for web
npm run typecheck
npm run lint
npm test                        # form rules, emails and every database access rule
npm run doctor                  # Expo's project health check
```

## Building the APK

Builds run in the Expo cloud (EAS), because Expo can't build locally on Windows. Needs an Expo account (`npx eas-cli login`) and, the first time, `npx eas-cli init` to link the project.

```bash
npm run build:preview  # Test APK for the team (any phone or tablet)
npm run build:apk      # The patient APK, installed by QR code (32- and 64-bit phones)
npm run build:play     # App bundle (.aab) for Google Play, later
```

Each profile sets `APP_BUILD_PROFILE`, which [app.config.ts](app.config.ts) reads to choose the CPU architectures. **Back up the signing keystore offline after the first build** (`npx eas-cli credentials`): Google Play must later use the same key, or Play can never update the sideloaded installs. The full release checklist is in [docs/PLAN.md](docs/PLAN.md#4-the-apk-build-and-release).

## Security

- **Session storage:** the login session is kept in the Android Keystore / iOS Keychain, split into chunks. It is never in plain storage. On web it lives in `sessionStorage` and ends when the tab closes.
- **App lock:** after 60 seconds in the background, and each time it starts, the app locks until the device's fingerprint, face or PIN unlocks it. A device with no screen lock is signed out instead.
- **Screenshots:** screenshots and screen recording are blocked, and the recent-apps preview is blanked.
- **No backup or transfer:** app data never leaves the phone by cloud backup or phone-to-phone transfer ([plugins/withNoBackup.js](plugins/withNoBackup.js)).
- **Minimal permissions:** the release manifest holds only internet, biometrics, vibrate and notifications (show reminders, and keep them after a restart). SMS, accessibility, overlay, microphone, storage and install-packages permissions are blocked; the SMS and accessibility ones would also trigger Play Protect's sideloading block in South Africa.
- **Sign-in:** uses PKCE, and a failed sign-in never reveals whether an email is registered; nor do the sign-up and reset screens. New accounts and new passwords need a code sent by email, and a new password signs out every other device.
- **Roles:** come from the database, never from the device. The app's route guards only shape navigation; **row-level security on the server is the real control**.
- **Staff MFA:** staff, the doctor and admins must use an authenticator app; the database refuses patient data to a staff session without it.
- **Audit:** every staff view and change of a patient's file is logged, append-only; patients can see who opened their file (POPIA s23).
- **Files:** patient uploads wait in quarantine until reception checks them; files open from a private cache through 60-second links and are deleted at sign-out.
- **Notifications:** reminders on the phone say only "You have a reminder from the practice"; no health details on the lock screen.
- **Payments:** the Paystack webhook checks the signature, re-checks the payment with Paystack and matches the amount before marking anything paid.
- **Secrets:** only the public URL and the publishable key ship in the app. No service-role key or other secret may ever be added to it.

### Sick notes and prescriptions: the legal guardrails

- Only a doctor can sign, with an authenticator code typed in the last ten minutes, and only as themselves, with name, qualifications and HPCSA number on file. Every signature goes into a record nobody can change. Each signed document is frozen with a SHA-256 fingerprint and a serial number; it can be voided with a reason, never edited.
- Sick notes carry the ten items HPCSA Rule 16 requires; the diagnosis appears only with the patient's consent.
- **Both print for a handwritten signature by default.** South African law (ECTA s13, Regulation 33) asks for an *advanced* electronic signature, which needs an accredited provider. An admin may switch sick notes to in-app signing after taking advice. A prescription counts as electronically signed only once the doctor adds the PDF they signed with an accredited provider; Schedule 5–8 medicines are always signed by hand. See [docs/SIGNING.md](docs/SIGNING.md).
- Prescriptions require the Regulation 33 details (patient address, ID number, date of birth, sex; quantity in words for Schedule 6).

The full security plan, including audit logging, POPIA obligations and penetration testing, is in [docs/PLAN.md](docs/PLAN.md).

## Known items

- `npm audit` reports 3 moderate issues in `minimatch`, used by Expo's build tooling (`@expo/fingerprint`). It does not ship in the app. The suggested `npm audit fix --force` would downgrade Expo to SDK 52, so wait for an Expo patch instead.
