# Put the app on an iPad, step by step

Why this way, and what comes next: [IPAD-PLAN.md](IPAD-PLAN.md).

An iPad cannot install an APK. There are two ways in:

| | Needs | Good for |
|---|---|---|
| **A. Try it today** | A free Expo account, this computer and the same Wi-Fi | Looking at every screen with made-up people. It works only while this computer runs it |
| **B. Install it properly** | An Apple Developer account (US$99 a year) and the server online ([SERVER.md](SERVER.md)) | The app on the Home Screen, working anywhere |

**Use made-up data only** until the gate in [IPAD-PLAN.md](IPAD-PLAN.md) is passed. In part A the Wi-Fi traffic is not even encrypted.

## A. Try it today, with Expo Go

The iPad needs iPadOS 16.4 or later and a passcode (Settings → **Face ID & Passcode** or **Touch ID & Passcode**). Without a passcode the app signs people out, and nobody can sign.

**On the iPad:** install **Expo Go** from the App Store.

**On the computer**, in PowerShell, in this folder:

1. Make a free account at [expo.dev/signup](https://expo.dev/signup), then:
   ```powershell
   npm install
   npx expo login
   ```
2. Find the computer's address: run `ipconfig` and note the **IPv4 Address** of the Wi-Fi, such as `192.168.1.20`.
3. Make a file `.env.local` in this folder with one line, with your own address:
   ```
   EXPO_PUBLIC_API_URL=http://192.168.1.20:8787
   ```
4. Start the server. If Windows asks, allow Node.js on **private networks**. Leave this window open: the emailed codes appear here.
   ```powershell
   $env:HOST='0.0.0.0'; npm run server
   ```
5. On the iPad, open `http://192.168.1.20:8787/api/health` in Safari. It must show `{"ok":true}`. If not, the iPad is on another network (a guest Wi-Fi, often) or the firewall blocks it: fix that first.
6. In a second window: `npm start`. A QR code appears.

**On the iPad again:**

7. Open Expo Go, tap the account icon and sign in with **the same Expo account**. Without this it refuses to open the app.
8. Scan the QR code with the Camera and open it in Expo Go. Allow **Local Network** when asked.
9. Create an account in the app. The code is in the server's window. To make yourself staff, type there `role you@example.com admin` (or `doctor`, `staff`) and sign in again.

Expo Go does not support Face ID, so expect the passcode instead.

## B. Install it properly, with TestFlight

TestFlight is Apple's way to try an app before it is in the App Store. **Made-up patients only:** Apple's terms say not to use test apps with important data. What comes after it is in [IPAD-PLAN.md](IPAD-PLAN.md).

### Once

1. **Put the server online:** [SERVER.md](SERVER.md), "Set it up for real".
2. **Join the [Apple Developer Program](https://developer.apple.com/programs/enroll/).** If the practice is a registered company, join as an **organization**: Apple wants health apps in the App Store to come from one. It needs a free D-U-N-S number, which takes up to 7 working days, and Apple's own checks come on top. A sole proprietor joins as an individual.
3. **Link the project to Expo:**
   ```powershell
   npm install
   npx eas-cli login
   npx eas-cli init
   ```
   Answer **yes** to creating the project, and commit the change to `app.json`.
4. **Give the build the address of the server:**
   ```powershell
   npx eas-cli env:set production --name EXPO_PUBLIC_API_URL --value https://app.nashneurospine.co.za --visibility plaintext
   ```

### Build and install

5. On the computer: `npm run testflight`. Sign in with the Apple account when asked. Push notifications: **no**, the app's reminders don't use them. It builds the app and sends it to Apple.
6. Wait for Apple's email that the build is ready. Then, in [App Store Connect](https://appstoreconnect.apple.com):
   - **Users and Access:** add an address that belongs to the practice, with the role **Marketing**. One such person covers all the iPads.
   - **Apps** → the app → **TestFlight** → **+** beside *Internal Testing*: make a group and add that person.
7. On the iPad: install **TestFlight** from the App Store, sign in with that address, open the invitation email and tap **Install**.

**Updates:** step 5 again. The iPads get the new version through TestFlight.

> **Put a reminder in the calendar for every 60 days.** A build stops working 90 days after it was sent.

### Without TestFlight

If TestFlight gives trouble, `npm run build:ipad` makes a build to install from a link. It is more work: each iPad is registered first (`npx eas-cli device:create`, choose **Website**, open the link on the iPad, then Settings → **Profile Downloaded** → **Install**), the address in step 4 is set for `preview` instead of `production`, and each iPad needs **Developer Mode** (Settings → Privacy & Security), which makes it less secure. Such a build lasts at most 12 months.

## For an iPad at reception

> **Never hand a signed-in iPad to a patient.** They could open every file. Lock it to forms first.

### Give it to patients: forms mode

**Lock it.** Sign in, then **Today → Practice settings → Forms mode**. Choose the forms, give the iPad a name, type your password and tap **Lock this iPad to forms**. You are signed out on that iPad, and it shows only those forms, also after a restart.

**Start Guided Access** (step 4 below). Forms mode closes the rest of *the app*. Only Guided Access keeps a patient from leaving the app for the practice's mail or photos.

**The patient** chooses the form, types their name and date of birth, fills it in and sends it. After 5 minutes without a touch the answers are covered, and a minute later they are cleared. Nothing stays on the iPad. Photos and documents cannot be added there, because choosing one would show the practice's own photos: take those at the desk.

**The form** is under **Forms → New**, marked *No file yet*. Open it, compare the name, birth date and ID number, and choose the patient's file or make a new one. Anyone can type any name, so always compare.

**Unlock it.** End Guided Access, tap **For staff**, and sign in with your email, password and authenticator code. Any staff member can do this. A patient's own account is refused.

**Lost, or no longer needed?** On another device: **Practice settings → Forms mode → Stop forms on …**. An iPad in forms mode that is not used for 30 days stops by itself.

### Every practice iPad

1. Each staff member uses their own account, and **signs out when they walk away**. Anyone who knows the iPad's passcode can open the app as whoever is signed in.
2. In Settings: Auto-Lock **2 minutes**; iCloud Backup **off**; AutoFill of passwords and codes **off**; **Handoff** off (Settings → General → AirPlay & Continuity), or text copied on another device can be pasted here; **Find My** on (it cannot be switched on after a loss); automatic updates on. Use an Apple account of the practice, not someone's own.
3. The **authenticator app belongs on each person's own phone**, never on this iPad.
4. **Guided Access** (Settings → Accessibility) keeps an iPad in one app: open the app, click the top button three times, **Start**. Three clicks and its own passcode end it. Try it now with made-up people, with the file picker, printing and the payment page.
5. **Printing** needs an AirPrint printer on the same Wi-Fi. Print a made-up sick note.
6. If the iPad is lost, everyone who used it chooses a new password: that signs the iPad out.

## Check these first on the iPad

These were built from Apple's and Expo's code and documentation, and never tried on a real iPad:

1. **The lock covers an open document.** Open a PDF, leave the app for over a minute, come back and cancel the passcode: the document must be hidden. Do the same with the share sheet and the print panel open.
2. **The app switcher shows a blurred picture.** Open a patient file, swipe up and hold: nothing must be readable.
3. **The keyboard never covers the field being typed in.** Try the last field of the pre-consultation form, with the iPad on its side.
4. **Pictures:** send one with "Choose photos", and save one with Share → Save Image.
5. **A prescription of two pages** prints on A4 with a margin on both.
6. **Screenshots** are refused or black.
7. **Forms mode in Guided Access.** Lock the iPad, then try to get out: swipe, press every button, restart it. Copy some text as staff before locking: it must not be possible to paste it into a form.

Full list: [TESTING.md](TESTING.md), "What to test".

## If something goes wrong

| What you see | What to do |
|---|---|
| Expo Go: "sign in required", or it won't open the app | The same Expo account on the computer and the iPad |
| Expo Go: "The request timed out" | The same Wi-Fi, and Node.js allowed in the firewall. Settings → Expo Go → Local Network must be on |
| "Not configured" | Part B, step 4, then build again |
| TestFlight: the build has expired | Part B, step 5 |
| "Unable to install" (without TestFlight) | The iPad was registered after the build: build again |
| Sign-in never works | Open `/api/health` at the server's address in Safari: it must say `{"ok":true}` |
| No codes arrive by email | [EMAIL.md](EMAIL.md). In part A they are in the server's window |
