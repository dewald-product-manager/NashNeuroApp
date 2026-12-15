# Put the app on an iPad, step by step

An iPad cannot install an APK. There are two ways in:

| | Needs | Good for |
|---|---|---|
| **A. Try it today** | A free Expo account, this computer and the same Wi-Fi | Looking at every screen with made-up people. It works only while this computer runs it |
| **B. Install it properly** | An Apple Developer account (US$99 a year) and the server online ([SERVER.md](SERVER.md)) | The app on the Home Screen, working anywhere |

**Use made-up data only** until the list "Before real patients" in [SERVER.md](SERVER.md) is done. In route A the Wi-Fi traffic is not even encrypted.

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

## B. Install it properly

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
   npx eas-cli env:set preview --name EXPO_PUBLIC_API_URL --value https://app.nashneurospine.co.za --visibility plaintext
   ```
5. **Register the iPad, before building:** `npx eas-cli device:create`. Sign in with the Apple account and choose **Website**. Scan the QR code with the iPad, download the profile in Safari, then install it under Settings → **Profile Downloaded** → **Install**.

### Build

6. `npm run build:ipad`
   - Log in to the Apple account: **yes**.
   - Select devices: tick the iPad.
   - Set up push notifications: **no**. The app's reminders don't use them.

### Install

7. When the build is done, open its link or scan its QR code **in Safari on the iPad**, and tap **Install**.
8. Tap the new icon. iPadOS says it needs **Developer Mode**: switch it on under Settings → Privacy & Security → **Developer Mode**, restart, and confirm. Once per iPad.
9. Open the app and sign in.

**Updates:** build again and install over the old one. **Another iPad:** steps 5 and 6 again, because a build runs only on the iPads registered before it was made.

> **Put a reminder in the calendar for 11 months from now.** The build's Apple profile lasts 12 months. Build and install again before that, and renew the Apple membership.

**TestFlight** is the alternative: no registering and no Developer Mode, but a new build at least every 90 days. It is also the way to the App Store. Set the address for `production` instead of `preview` in step 4, then run `npx testflight`.

## For an iPad at reception

1. Sign in as reception, never as the doctor or an admin. Each staff member uses their own account.
2. **Keep patients inside the app:** Settings → Accessibility → **Guided Access** → on, and set a passcode patients don't know. Open the app, click the top button (or Home button) three times, and tap **Start**. Three clicks and the passcode end it. Test the file picker, printing and the card-payment page this way first.
3. **Printing** needs an AirPrint printer on the same Wi-Fi. Print a made-up sick note.
4. If the iPad is lost, everyone who used it chooses a new password: that signs the iPad out.

## Check these first on the iPad

These were built from Apple's and Expo's code and documentation, and never tried on a real iPad:

1. **The lock covers an open document.** Open a PDF, leave the app for over a minute, come back and cancel the passcode: the document must be hidden. Do the same with the share sheet and the print panel open.
2. **The app switcher shows a blurred picture.** Open a patient file, swipe up and hold: nothing must be readable.
3. **The keyboard never covers the field being typed in.** Try the last field of the pre-consultation form, with the iPad on its side.
4. **Pictures:** send one with "Choose photos", and save one with Share → Save Image.
5. **A prescription of two pages** prints on A4 with a margin on both.
6. **Screenshots** are refused or black.

Full list: [TESTING.md](TESTING.md), "What to test".

## If something goes wrong

| What you see | What to do |
|---|---|
| Expo Go: "sign in required", or it won't open the app | The same Expo account on the computer and the iPad |
| Expo Go: "The request timed out" | The same Wi-Fi, and Node.js allowed in the firewall. Settings → Expo Go → Local Network must be on |
| "Not configured" | Route B, step 4, then build again |
| "Unable to install" | The iPad was registered after the build: build again |
| Sign-in never works | Open `/api/health` at the server's address in Safari: it must say `{"ok":true}` |
| No codes arrive by email | [EMAIL.md](EMAIL.md). In route A they are in the server's window |
