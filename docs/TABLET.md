# Put the app on a tablet, step by step

Parts A and B are done once. After that a new version is Part C and the install steps of Part D.

**Use made-up data only.** The test backend is outside South Africa ([PLAN.md](PLAN.md), decision D2).

You need: this computer, the tablet on Wi-Fi, a free [Supabase](https://supabase.com) account and a free [Expo](https://expo.dev/signup) account. No Android Studio, no cable.

## A. The test backend (once)

1. Follow **section 0 of [TESTING.md](TESTING.md)**, steps 1 to 6: create the project, load the database, add four test accounts. Keep the **project URL** and the **publishable key** at hand.
2. If you loaded the database before 15 December 2026, run only the three new files, in this order: `20261215000700_signing.sql`, `20261215000800_review_fixes.sql`, `20261215001000_referring_doctors.sql`.

## B. The cloud build (once)

Run these in the repo folder, in order.

1. `npm install`
2. `npx eas-cli login` and sign in with the Expo account.
3. `npx eas-cli init` and answer **yes** to creating the project. It writes a project ID into `app.json`; commit that change.
4. Give the build the backend address (the two public values, never a secret key):
   ```bash
   npx eas-cli env:set preview --name EXPO_PUBLIC_SUPABASE_URL --value https://YOUR-PROJECT.supabase.co --visibility plaintext
   npx eas-cli env:set preview --name EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY --value sb_publishable_... --visibility plaintext
   npx eas-cli env:list preview
   ```

## C. Build

1. `npm run build:preview`. The first time, answer **yes** to "Generate a new Android Keystore?".
2. Wait for the link and QR code. The build runs in Expo's cloud and may queue on the free plan.
3. **After the first build, back up the signing key.** Run `npx eas-cli credentials -p android`, then choose **preview** → **Keystore** → **Download existing keystore**, and say **yes** to showing the sensitive information. Keep the `.jks` file, both passwords and the alias together, offline, then delete the copy in the repo folder. Without this key no update can be installed over the app.

## D. Install on the tablet

1. **Set a screen lock** (PIN or fingerprint) in the tablet's settings. Without one the app signs people out instead of locking, and nobody can sign.
2. **Samsung only, if it is on:** Settings → Security and privacy → **Auto Blocker** → off. It blocks every app from outside the app stores. If you can't find it, search Settings for "Auto Blocker".
3. Point the tablet's camera at the QR code, or email yourself the link and open it on the tablet. On the page, tap **Install**: the APK downloads.
4. Open the downloaded file. If Android asks, allow this browser to **install unknown apps**, go back, and tap **Install**.
5. If Play Protect says it does not know the app, choose **Scan app**. The wording differs between versions. If it *blocks* the app, do not switch Play Protect off: note the message and report it.
6. Open **NashNeuroSpine** and sign in. "Not configured" means step B4 was missed: set the values and build again.
7. Samsung: switch **Auto Blocker back on**.

**Updates:** install the new APK over the old one, with Auto Blocker off while you do. Do not uninstall first.

## E. For a tablet at reception

1. Sign in as reception, never as the doctor or an admin. Each staff member uses their own account.
2. **Pin the app** so a patient can't leave it: Settings → Security and privacy → More security settings → **Pin app** on, with the PIN needed to unpin. Then open the app, tap Recents, tap the app's icon, and choose **Pin this app**. Test it: the file picker, printing and the card-payment page open outside the app.
3. **Printing:** install the printer maker's print service (or Mopria Print Service) from the Play Store and print a test sick note.
4. Switch on automatic Android updates, and note who holds the tablet. If it is lost, change the passwords of everyone who used it: that signs the tablet out.

## F. Check these first on the tablet

1. Turn it both ways: the menu sits on the left and the forms show two columns.
2. Tap the last field of the pre-consultation form: the keyboard must not cover it.
3. Leave the app for over a minute, then return: it asks for the fingerprint or PIN. Close it fully and open it again: it asks again.
4. As the doctor, issue a made-up sick note: it asks for a new authenticator code, then prints with a signature line.
5. Try a screenshot: it is refused or black.

Full list: [TESTING.md](TESTING.md), "What to test".

## If something goes wrong

| What you see | What to do |
|---|---|
| "App not installed" | An older copy signed with another key is there (uninstall it), or storage is full |
| "Not configured" | Step B4, then build again |
| Sign-in never works | Check the URL and key with `npx eas-cli env:list preview`; a free Supabase project also pauses after a quiet period: open its dashboard to wake it |
| No codes arrive by email | [EMAIL.md](EMAIL.md) |
| The install button does nothing on Samsung | Auto Blocker is on |

**With a cable instead:** install [Platform Tools](https://developer.android.com/studio/releases/platform-tools), switch on USB debugging on the tablet (Auto Blocker must be off), connect it, and run `adb install -r path\to\app.apk`.

Nothing here has been tried on a real tablet by the people who wrote it; menu names come from Samsung, Google and Expo documentation and vary by model.
