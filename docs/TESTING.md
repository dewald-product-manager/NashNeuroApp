# Testing and installing the app

There are four ways to run the app. Each step up gets closer to what patients will get:

| | Where it runs | Needs | Good for |
|---|---|---|---|
| **1. Checks** | This computer | Nothing | Catching code and configuration errors |
| **2. Browser** | This computer | Test backend (§0) | Quick look at screens, and the practice's screens on a big screen |
| **3. Expo Go** | Your Android phone or tablet | Test backend, the free Expo Go app | Real touch, rotation, fingerprint lock, screenshot blocking |
| **4. The APK** | Any Android phone or tablet | Test backend, Expo account | Exactly what patients install: permissions, no-backup rules, build size |

> **Made-up data only.** The test backend is a managed Supabase project outside South Africa. Never put real patient information into it (see [PLAN.md](PLAN.md), decision D2).

## 0. Set up a test backend (once, about 20 minutes)

1. Create a free project at [supabase.com](https://supabase.com). Any region is fine for testing.
2. In the project's **SQL Editor**, run each file in [supabase/migrations/](../supabase/migrations/) **one at a time, in name order** (the second adds the `doctor` role, which must be saved before the third can use it):
   `20261214000000_profiles` → `…000100_doctor_role` → `…000200_core` → `…000300_forms` → `…000400_documents_messages` → `…000500_certificates_prescriptions` → `…000600_booking_payments_reminders`.
   With the Supabase CLI instead: `supabase link` then `supabase db push`.
3. Under **Authentication → Users → Add user**, create four test accounts, each with **Auto Confirm User** ticked:
   `patient.test@example.com`, `reception.test@example.com`, `doctor.test@example.com`, `admin.test@example.com`.
4. Give them roles and set up the practice, in the SQL Editor:
   ```sql
   update public.profiles p set role = r.role::public.app_role, full_name = r.name
   from (values
     ('reception.test@example.com', 'staff',   'Test Reception'),
     ('doctor.test@example.com',    'doctor',  'Dr Test Doctor'),
     ('admin.test@example.com',     'admin',   'Test Admin'),
     ('patient.test@example.com',   'patient', 'Thandi Test')
   ) as r(email, role, name)
   where p.id = (select id from auth.users u where u.email = r.email);

   -- The doctor's details for sick notes and prescriptions (made up).
   insert into public.practitioners (profile_id, full_name, initials, surname, qualifications, hpcsa_number)
   select id, 'Dr Test Doctor', 'T', 'Doctor', 'MBChB, FCS (SA) Neurosurg', 'MP 0000000'
   from auth.users where email = 'doctor.test@example.com';

   -- Consulting hours: weekdays 08:00-13:00.
   insert into public.availability (weekday, start_time, end_time)
   select d, '08:00', '13:00' from generate_series(1, 5) d;
   ```
5. **Staff sign-in needs a second step.** Each staff account is asked, at first sign-in, to set up an authenticator app (Google or Microsoft Authenticator) and then type its 6-digit code. To skip this for a quick look only, run `update public.app_settings set require_staff_mfa = false;` and switch it back on afterwards.
6. Under **Project Settings → API keys**, copy the **project URL** and the **publishable key**. Never use the secret or `service_role` key in the app.
7. In the repo:
   ```bash
   cp .env.example .env.local
   # put the URL and publishable key into .env.local
   ```
8. **Email (optional; needed for "Create an account" and "Forgot your password?").** Connect Resend by following [EMAIL.md](EMAIL.md). Then use real addresses for the test accounts, such as `you+doctor@your-domain`, because email to `@example.com` bounces.
9. **Payments (optional).** Create a free Paystack test account, then deploy the two server functions with its *test* secret key:
   ```bash
   supabase functions deploy payments-checkout
   supabase functions deploy payments-webhook --no-verify-jwt
   supabase secrets set PAYSTACK_SECRET_KEY=sk_test_... PAYMENT_RETURN_URL=https://example.com/paid
   ```
   In Paystack's dashboard, set the webhook URL to `https://YOUR-PROJECT.supabase.co/functions/v1/payments-webhook`. Pay with Paystack's test cards. Without this step, "Pay now" shows a polite error; reception can still mark payments taken at the desk.

## 1. Automated checks

```bash
npm install
npm run typecheck   # TypeScript (app and tests)
npm run lint        # ESLint
npm run doctor      # Expo's 20 project checks
npm test            # 61 tests: the form rules, the emails, and every database access rule
```

`npm test` runs the real migrations in PGlite, a copy of Postgres that runs inside Node, so it needs no Docker and no internet. It signs in as patients, reception, the doctor and an admin, with and without MFA, and checks what each can see and change: other patients' records, unsigned drafts, the audit log, double bookings, payment amounts and more. Run it after any change to `supabase/migrations/`.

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

**Basics**

| Check | Expected |
|---|---|
| Start with no `.env.local` / no EAS variables | A "Not configured" screen, not a crash |
| Sign in with a wrong password | "That email and password do not match…", the same for a wrong email |
| Create an account with your own email (needs Resend) | An 8-digit code arrives; a wrong code is refused; the right one opens the patient home screen |
| Forgot your password? (needs Resend) | Code, then a new password; other devices are signed out and a notice arrives by email. Staff are asked for their authenticator code first |
| Forgot your password? with an address that has no account | The same screen as for a real one, and no email |
| Sign out, as a patient and as staff | Back at the sign-in screen straight away |
| Go to the home screen for **more than 60 seconds**, then return | "Locked"; fingerprint/PIN unlocks |
| A phone with **no screen lock** set, after 60 s away | Signed out instead of locked |
| Take a screenshot (phone/APK) | Blocked, or a black image; the recent-apps preview is blank |
| Rotate a tablet, at both 8" and 11"; phone text size at maximum | Layout follows; content keeps a readable width; nothing cut off |

**Patient** (`patient.test@example.com`)

| Check | Expected |
|---|---|
| First sign-in | Home asks to **link the account**. Send the request with made-up details (ID `8001015009087`, born 01/01/1980) |
| Before linking: Forms → *Request a call back* | Sends; gets a reference. Messages and booking say they open after linking |
| Reception links the account (below), then pull down on Home | Reminders and actions appear; the call-back form now shows under Forms → Sent |
| Forms → *Pre-consultation form* | Name and ID are filled in; a wrong ID number or a date of birth that doesn't match it is flagged in the website's words |
| Send it | Asks for the fingerprint/PIN to sign; shows a reference (NNS-…) |
| Home → Send a scan or document | Uploads; shows "Being checked" under My file until reception accepts it |
| Home → Pain check-in, twice | My file → Pain over time shows the bars |
| Book an appointment | Free times from the consulting hours; after requesting, the time disappears for everyone |
| Messages → New message | Arrives in reception's Messages tab; replies show here |
| Profile → Privacy and my data | Consents, requests, and a list of when the practice opened the file |

**Practice** (`reception.test@…`, then `doctor.test@…`, then `admin.test@…`)

| Check | Expected |
|---|---|
| First staff sign-in | "Confirm it is you": set up the authenticator, type the code; then the Today dashboard |
| Today → Accounts to link | Thandi's request, with any file that has the same ID number or surname; link to it or create a new file |
| Today → Uploads to check | Open the file, then Accept or Reject |
| Forms tab → a form | All answers, the signature and its fingerprint; *Copy details into the patient file*; *Mark as filed in GoodX* |
| Diary | Confirm the patient's request: the patient gets a reminder for the day before |
| Patient → Sick note, as reception | Draft saves; "only the doctor can issue" |
| The same note, as the doctor | **Sign and issue** asks for the fingerprint/PIN; by default it prints for a handwritten signature and the patient sees "Collect at the practice" |
| Admin → Practice settings → Sick notes: *Sign in the app*; issue another note | The patient can now open it and save it as a PDF |
| Patient → Prescription with a Schedule 6 line and no quantity in words | Refused |
| Any prescription | Needs the patient's address, ID number, date of birth and sex in the file first; then prints for a handwritten signature (no AES provider connected) |
| Patient → Request a payment | The patient sees it under Payments (paying needs step 0.9) |
| Sign in as reception **without** MFA (if switched off), then on again | With MFA required, an unverified staff session sees no patient data at all |

Report problems with the device model, Android version, and whether it was the browser, Expo Go or the APK.
