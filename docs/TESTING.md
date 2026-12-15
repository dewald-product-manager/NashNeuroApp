# Testing and installing the app

There are four ways to run the app. Each step up gets closer to what patients will get:

| | Where it runs | Needs | Good for |
|---|---|---|---|
| **1. Checks** | This computer | Nothing | Catching code and configuration errors |
| **2. Browser** | This computer | Test backend (§0) | Quick look at screens, and the practice's screens on a big screen |
| **3. Expo Go** | Your phone or tablet, iPad included | Test backend, the free Expo Go app | Real touch, rotation, fingerprint lock, screenshot blocking |
| **4. The APK** | Any Android phone or tablet | Test backend, Expo account | Exactly what patients install: permissions, no-backup rules, build size |

> **Made-up data only**, until the list "Before real patients" in [SERVER.md](SERVER.md) is done.

## 0. Set up a test backend (once, about 10 minutes)

The whole server runs on this computer. It needs no account and no internet.

1. `npm install`, then `npm run server`. Leave that window open: emails with codes are printed there.
2. In a second window: `cp .env.example .env.local`.
3. Open the app (§2) and **create four accounts**, each with the code from the server's window. Any made-up address works here:
   `patient.test@example.com`, `reception.test@example.com`, `doctor.test@example.com`, `admin.test@example.com`.
4. Type into the server's window:
   ```
   role reception.test@example.com staff
   role doctor.test@example.com doctor
   role admin.test@example.com admin
   ```
5. **Staff sign-in needs a second step.** At the first sign-in each staff account sets up an authenticator app (Google or Microsoft Authenticator) and types its 6-digit code.
6. As the admin, under **Practice settings**, add the doctor (made-up details, linked to the doctor's account) and the consulting hours.

To start over, stop the server and delete `server/.local`. For an APK the server must be online: [SERVER.md](SERVER.md).

**Payments** need the online server with Paystack's test key (SERVER.md, step 7). Without it, "Pay now" shows a polite error; reception can still mark payments taken at the desk, in the patient's file.

## 1. Automated checks

```bash
npm install
npm run typecheck   # TypeScript (app and tests)
npm run lint        # ESLint
npm run doctor      # Expo's 20 project checks
npm test            # the documents, the form rules, the emails, the server, and every database access rule
```

`npm test` runs the real server code and the real migrations in PGlite, a copy of Postgres that runs inside Node, so it needs no Docker and no internet. It attacks sign-in, files and payments, and signs in as patients, reception, the doctor and an admin, with and without MFA, and checks what each can see and change: other patients' records, unsigned drafts, the audit log, double bookings, payment amounts and more. Run it after any change to `server/` or `db/migrations/`. After a change to the migrations, run `npm run db:schema` first.

## 2. In the browser

```bash
npm run web
```

It opens at `http://localhost:8081`. This shows the screens, sign-in and the patient and staff areas. The app lock and screenshot blocking are phone-only, so they don't appear on the web.

## 3. On your phone or tablet with Expo Go

**On an iPad,** follow [IPAD.md](IPAD.md), part A. On Android:

1. Install **Expo Go** from the Play Store. It must support SDK 58.
2. The phone must reach the server on your computer. Find the computer's address (`ipconfig`, "IPv4 Address"), start the server with `HOST=0.0.0.0 npm run server` (PowerShell: `$env:HOST='0.0.0.0'; npm run server`), allow it in the Windows firewall for private networks, and set `EXPO_PUBLIC_API_URL=http://THAT-ADDRESS:8787` in `.env.local`. Or use the online server.
3. On the computer, run `npm start`. A QR code appears in the terminal.
4. Scan it with Expo Go. The phone and computer must be on the same Wi-Fi.
5. Code changes reload on the phone as you save.

This tests real touch, rotation, the fingerprint/PIN lock and screenshot blocking. It does **not** apply the native build settings: blocked permissions, no-backup rules, CPU architectures and shrinking. Only the APK has those.

## 4. The real APK, installed by QR code

For an iPad there is no APK: [IPAD.md](IPAD.md), part B.

**[TABLET.md](TABLET.md)** has every step: the one-time Expo set-up, building, backing up the signing key, installing on a phone or tablet, updating, and setting up a reception tablet.

> `npm run build:preview` is the test build, for any Android phone or tablet. Patients will get `npm run build:apk` (the `sideload` profile), from the practice's download page with its SHA-256 checksum. Set the same variables in the `production` environment first.

## What to test

**Basics**

| Check | Expected |
|---|---|
| Start with no `.env.local` / no EAS variables | A "Not configured" screen, not a crash |
| Sign in with a wrong password | "That email and password do not match…", the same for a wrong email |
| Create an account | An 8-digit code arrives; a wrong code is refused; the right one opens the patient home screen |
| Forgot your password? | Code, then a new password; other devices are signed out and a notice arrives by email. Staff are asked for their authenticator code first |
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
| Patient → Request a payment | The patient sees it under Payments (paying needs the online server) |
| Sign in as reception **without** MFA (if switched off), then on again | With MFA required, an unverified staff session sees no patient data at all |

**Forms mode** (an iPad for patients; steps in [IPAD.md](IPAD.md))

| Check | Expected |
|---|---|
| Practice settings → Forms mode, wrong password | "That password is not right. Nothing was locked." |
| With the right password | Only the chosen forms show. Closing and opening the app changes nothing |
| Fill in half a form, then leave it for 5 minutes | "Are you still there?" covers the answers; a minute later they are gone |
| Wi-Fi off, Send | "No answer came back … Your answers are still here". With Wi-Fi on again, Send works and the form arrives once |
| For staff, with a **patient's** email and password | Refused: "Only someone who works at the practice can do this." |
| For staff, with a staff email, password and code | The dashboard |
| Forms → the new form | *No file yet*. Put it in a file, take it out again, make a new file from it |
| The same unfiled form open on two devices; make a new file on both | One file. The second device says the form is in a patient file already |
| Find another file, by first name and surname together | The file is found |
| Another device → Stop forms on this iPad | The locked iPad says it no longer takes forms, and can still be unlocked |

Report problems with the device model, Android version, and whether it was the browser, Expo Go or the APK.
