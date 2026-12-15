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
   `20261214000000_profiles` → `…000100_doctor_role` → `…000200_core` → `…000300_forms` → `…000400_documents_messages` → `…000500_certificates_prescriptions` → `…000600_booking_payments_reminders` → `…000700_signing` → `…000800_review_fixes` → `20261215001000_referring_doctors`.

   **Or** use the Supabase command line, not both (it does not know what the SQL Editor already ran):
   ```bash
   npx supabase login
   npx supabase link --project-ref YOUR-PROJECT-REF
   npx supabase db push --remote --dry-run
   npx supabase db push --remote      # then answer y
   ```
   `--remote` matters: without it the command looks for a database on this computer.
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
   npx supabase functions deploy payments-checkout
   npx supabase functions deploy payments-webhook --no-verify-jwt
   npx supabase secrets set PAYSTACK_SECRET_KEY=sk_test_... PAYMENT_RETURN_URL=https://example.com/paid
   ```
   In Paystack's dashboard, set the webhook URL to `https://YOUR-PROJECT.supabase.co/functions/v1/payments-webhook`. Pay with Paystack's test cards. Without this step, "Pay now" shows a polite error; reception can still mark payments taken at the desk, in the patient's file.

## 1. Automated checks

```bash
npm install
npm run typecheck   # TypeScript (app and tests)
npm run lint        # ESLint
npm run doctor      # Expo's 20 project checks
npm test            # the documents, the form rules, the emails, and every database access rule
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

**[TABLET.md](TABLET.md)** has every step: the one-time Expo set-up, building, backing up the signing key, installing on a phone or tablet, updating, and setting up a reception tablet.

> `npm run build:preview` is the test build, for any Android phone or tablet. Patients will get `npm run build:apk` (the `sideload` profile), from the practice's download page with its SHA-256 checksum. Set the same variables in the `production` environment first.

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
| Close the app fully while signed in, then open it again | Asks for the fingerprint/PIN before showing anything |
| Locked, aeroplane mode on, tap Sign out | Back at the sign-in screen; the file never shows |
| Start the app with no internet while signed in | "No connection" with *Try again*, never the wrong area |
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
| Today → Accounts to link | Thandi's request, with any file that has the same ID number or surname; linking asks you to compare the details first. *Unlink* is in the patient's file |
| Patients → New patient | Creates a file without an app account; warns when the ID number is already on file |
| Today → Uploads to check | Open the file, then Accept or Reject |
| Forms tab → a form | All answers, the signature and its fingerprint; *Copy details into the patient file*; *Mark as filed in GoodX* |
| Diary | Confirm the patient's request: the patient gets a reminder for the day before. Also move it, and book a walk-in from the patient's file |
| Today → To sign, as the doctor | Every draft sick note and prescription, with the patient's name |
| Patient → a document on hold | *Release to the patient*; a released one can be withdrawn with a reason |
| Today → privacy request | Read it, answer it, mark it done |
| Patient → Sick note, as reception | Draft saves; "only the doctor can issue" |
| The same note, as the doctor | **Issue** asks for a new authenticator code (or the fingerprint/PIN just after one); it prints with a line for a handwritten signature and the patient sees "Collect at the practice" |
| Admin → Practice settings → Sick notes: *Sign in the app*; issue another note | The patient can now open it and save it as a PDF |
| Patient → Prescription with a Schedule 6 line and no quantity in words | Refused |
| Any prescription | Needs the patient's address, ID number, date of birth and sex in the file first; then prints for a handwritten signature |
| Admin → Practice settings → Signing: choose a provider; issue a Schedule 1 script | The doctor can add a PDF signed with that provider; an ordinary PDF is refused ([SIGNING.md](SIGNING.md)) |
| Patient → Request a payment | The patient sees it under Payments (paying needs step 0.9) |
| Sign in as reception **without** MFA (if switched off), then on again | With MFA required, an unverified staff session sees no patient data at all |

Report problems with the device model, Android version, and whether it was the browser, Expo Go or the APK.
