# Distribution roadmap for an Expo (React Native) healthcare patient-portal app: sideloaded APK via QR code, then Google Play, then iOS (as of 14 December 2026)

Scope note: covers distribution only (build, signing, hosting, install, store policy, device management, iOS channels). In-app security controls and backend hosting are out of scope. Practice is in South Africa. All "as of" dates are from pages fetched on 2026-12-14 unless stated.

Naming note: Expo's 2026 docs and pricing page now say "Expo Build" and "Expo Update (formerly called EAS Update)". The CLI commands are still `eas build` / `eas update` — [Expo pricing](https://expo.dev/pricing); [Expo internal distribution docs](https://docs.expo.dev/build/internal-distribution/).

---

## 1. Expo EAS Build: producing an installable APK, internal distribution, signing keystore, versioning, cloud builds, and plan costs

### Takeaway
An eas.json profile with `"distribution": "internal"` or `"android": {"buildType": "apk"}` produces a directly installable, EAS-signed APK. Each build gets an expo.dev URL (with an Install button that shows a QR code). The free plan (up to 15 Android + 15 iOS builds, low-priority queue, 45-min timeout, 1,000 update MAUs) is enough for the pilot. Treat the EAS-managed Android keystore as a permanent asset: download a backup, and plan from day one to use the same key for both the sideload and Play builds.

### Cited Findings
**APK vs AAB**
- EAS defaults to an Android App Bundle (AAB), which is meant for Google Play and can't be installed directly. Any one of these settings produces an APK instead: `developmentClient: true`, `distribution: "internal"`, `android.buildType: "apk"`, or an APK-producing `android.gradleCommand` such as `:app:assembleRelease`. Profile names are arbitrary — [Expo docs: Build APKs](https://docs.expo.dev/build-reference/apk/)
- Example profile: `"preview": { "android": { "buildType": "apk" } }`, built with `eas build -p android --profile preview` — [Expo docs: Build APKs](https://docs.expo.dev/build-reference/apk/)
- To install on a physical device, open the APK URL from the build details page (or from the `eas build` output) on the device, or use `adb install path/to/file.apk`. `eas build:run -p android --latest` installs the latest build on an emulator — [Expo docs: Build APKs](https://docs.expo.dev/build-reference/apk/)

**Internal distribution**
- Setting `"distribution": "internal"` on a profile makes the default Android gradleCommand produce an APK. A custom gradleCommand must also produce an APK. EAS "generates a new keystore for signing, or reuses an existing one if the package name matches your development build" — [Expo docs: Internal distribution](https://docs.expo.dev/build/internal-distribution/)
- Each internal build gets a shareable URL that testers use to install directly. By default anyone with the URL can access it; the URL contains a 32-character UUID. To require sign-in to an authorized Expo account, disable "Unauthenticated access to internal builds" in project settings — [Expo docs: Internal distribution](https://docs.expo.dev/build/internal-distribution/)
- The Install button in the build page's "Build artifact" section generates a QR code. Scanning it with an Android camera opens the build link in the browser, and tapping Install downloads the .apk. Installers must accept the system warning about apps from outside the store — [Expo tutorial: Android development build](https://docs.expo.dev/tutorial/eas/android-development-build/) (from a search-result snippet; page not fetched directly); [Expo article: share app builds with stakeholders](https://expo.dev/articles/testing-and-previewing/share-app-builds-with-stakeholders)

**Signing keystore (EAS-managed credentials)**
- `eas build` signs with the keystore currently associated with the app. To back it up: run `eas credentials` → Android → profile → credentials.json → "Download credentials from EAS". This saves the keystore and `credentials.json` locally. Never commit the keystore to the repo — [Expo docs: App credentials](https://docs.expo.dev/app-signing/app-credentials/)
- With Google Play App Signing (the default), you upload an artifact signed with an upload key and Google re-signs it with the app signing key. A lost upload key can be reset through Google support; the new certificate becomes valid after 72 hours. Under the older model, where your own key was the app signing key, a lost keystore could not be recovered — [Expo docs: App credentials](https://docs.expo.dev/app-signing/app-credentials/)
- Android developer verification FAQ: "If you lose your signing key you won't be able to register your packages." The Android Developer Console lets you add and verify multiple signing keys for a single package — [Android developer verification FAQ](https://developer.android.com/developer-verification/guides/faq)

**Versioning**
- `version` is the user-facing versionName. `android.versionCode` is the developer-facing build number. Duplicate version numbers are "one common cause for app store rejections" — [Expo docs: App versions](https://docs.expo.dev/build-reference/app-versions/)
- Recommended setup: set `cli.appVersionSource: "remote"` in eas.json and `"autoIncrement": true` on the production profile, so EAS stores and increments versionCode. `eas build:version:set` seeds it; `eas build:version:sync` pulls it locally. `autoIncrement` doesn't support `version`. Remote versioning isn't compatible with the `"nativeVersion"` runtime-version policy, so use `"appVersion"` instead — [Expo docs: App versions](https://docs.expo.dev/build-reference/app-versions/)

**Plans and costs (as listed on expo.dev/pricing, Dec 2026)**
- Free: $0. "Up to 15 Android and 15 iOS builds." Low build-queue priority. 45-minute build timeout. 5 concurrencies (1 on macOS). 1,000 included Update MAUs, with no overage (usage capped) — [Expo pricing](https://expo.dev/pricing)
- Starter: $19/month plus usage, including $45 of build credit. High priority. 2-hour timeout. 3,000 Update MAUs, then $0.005/MAU — [Expo pricing](https://expo.dev/pricing)
- Production: $199/month plus usage, including $225 of credit. 15 concurrencies. 50,000 Update MAUs — [Expo pricing](https://expo.dev/pricing)
- Enterprise: custom, starting at $1,000 — [Expo pricing](https://expo.dev/pricing)
- Overage per build: Android $1 (medium) / $2 (large); iOS $2 / $4 — [Expo pricing](https://expo.dev/pricing)
- One Update MAU is "one unique app installation that downloads at least one update in the billing cycle" — [Expo docs: Expo Update intro](https://docs.expo.dev/eas-update/introduction/)

### Inferences
- EAS builds run on Expo's cloud workers (hence the per-worker pricing and concurrencies), so no local Android SDK or Android Studio is needed to produce a signed APK. Only Node and the EAS CLI are required locally.
- Recommended eas.json shape:
  - `preview`/`sideload` profile: `distribution: "internal"` or `android.buildType: "apk"`, `channel: "sideload"`
  - `production` profile: AAB, `autoIncrement: true`, `channel: "production"`
  - `cli.appVersionSource: "remote"`
- Biggest long-term gotcha: an installed Android app can only be updated by an APK/AAB signed with the same certificate (standard Android behaviour; not re-verified in this session).
  - If patients install the EAS-signed APK and the Play build is later signed by a Google-generated Play App Signing key, Play cannot update the sideloaded installs. Patients would have to uninstall and reinstall.
  - Mitigation: when creating the Play app, choose to use your own existing app signing key (upload the EAS keystore as the app signing key) rather than a Google-generated one. Or accept a one-time reinstall migration.
  - Decide this before the first patient install.
- The internal-distribution note that EAS may "generate a new keystore" per profile/package means you should confirm (`eas credentials`) that the sideload profile and the production profile share the same Android keystore for the same package name.
- The free tier's "Up to 15 Android builds" is probably a monthly allowance, but the fetched pricing text did not say "per month" explicitly (see Gaps). For a small practice iterating weekly, Free is likely enough at first. Starter ($19) removes the low-priority queue.

### Gaps
- The fetched pricing text did not say whether the 15-build Free allowance resets monthly. Typical queue wait times on Free in 2026 were not found.
- Which Expo SDK version targets Android API 36 (needed for Play from 31 Aug 2026) was not verified in this session. Confirm in the Expo SDK changelog before the Play submission.

---

## 2. Hosting the APK and QR code; integrity; how patients install; Play Protect warnings

### Takeaway
The simplest host is the expo.dev internal-distribution page (QR via the Install button). A practice-branded HTTPS download page (APK + QR + SHA-256 + signing-certificate fingerprint) is better for patients and keeps control off a third-party dashboard.
- Patients must grant the per-app "Install unknown apps" permission to their browser or camera app on Android 8+.
- Play Protect scans all apps regardless of source.
- South Africa is in Google's "enhanced fraud protection" pilot, which blocks internet-sideloaded apps that request certain abuse-prone sensitive permissions. A patient portal should avoid those permissions.

### Cited Findings
- Android supports distributing APKs from your own website or server, including private or enterprise servers: "host the release-ready APK files on your website and provide users with a download link" — [Android Developers: Alternative distribution](https://developer.android.com/distribute/marketing-tools/alternative-distribution)
- On Android 8.0 (API 26) and higher, users must open the "Install unknown apps" settings screen and enable installs from a particular source app. On 7.1.1 and lower, it is a global "Unknown sources" toggle. Some network providers block installs from unknown sources — [Android Developers: Alternative distribution](https://developer.android.com/distribute/marketing-tools/alternative-distribution)
- Emailing an APK is possible ("Install Now" button), but it "provides few protections from piracy and unauthorized distribution" — [Android Developers: Alternative distribution](https://developer.android.com/distribute/marketing-tools/alternative-distribution)
- expo.dev internal build URLs are public by default (32-char UUID). They can be restricted to signed-in Expo accounts, which isn't practical for patients — [Expo docs: Internal distribution](https://docs.expo.dev/build/internal-distribution/)
- Google Play Protect "automatically scans every app on Android devices with Google Play Services, no matter the download source" and performs "real-time scanning at the code-level on novel apps". It found 13M+ new malicious apps from outside Play in 2024 — [Google blog: Keeping Play & Android safe in 2024](https://blog.google/security/how-we-kept-google-play-android-app-ecosystem-safe-2024/)
- Enhanced fraud protection pilots are "active in nine regions": Brazil, Hong Kong, India, Kenya, Nigeria, Philippines, **South Africa**, Thailand, Vietnam. The pilot "automatically blocks the installation of apps that may use sensitive permissions" frequently abused for financial fraud, when installed from an "Internet-sideloading source (web browsers, messaging apps, or file managers)". 10M devices shielded from 36M+ risky install attempts — [Google blog: Keeping Play & Android safe in 2024](https://blog.google/security/how-we-kept-google-play-android-app-ecosystem-safe-2024/)

### Inferences
- Recommended hosting pattern:
  - `https://<practice-domain>/app` page with practice branding, a QR code linking to a stable "latest" URL (redirect to the current APK file), step-by-step screenshots for "Install unknown apps", the version number, the APK's SHA-256 checksum, and the app signing certificate's SHA-256 fingerprint.
  - Host the APK on the practice's own HTTPS origin, or on object storage behind it, rather than linking patients to expo.dev, which shows Expo branding and build metadata.
- Integrity:
  - A published file checksum mainly helps technical users and staff. The meaningful integrity guarantee on Android is the APK signing certificate, because Android refuses updates signed with a different key.
  - Publishing the certificate fingerprint lets staff verify tablet installs. This is an inference, not a cited requirement.
- The fetched sources did not name the fraud-protection pilot's sensitive permissions (see Gaps). In practice a patient portal should avoid SMS-read/receive, Accessibility services, and notification-listener permissions, both for this pilot and for Play policy.
- On the practice's tablets, prefer ADB or MDM installs (see section 7) over browser downloads. That avoids the unknown-sources and fraud-protection friction entirely.
- Teach patients to revoke "Install unknown apps" from their browser after installing, both as patient-education hygiene and as a trust signal.

### Gaps
- Firebase App Distribution was not researched in this session (pricing, tester invite flow, 2026 status). Treat it as an unverified alternative.
- The exact permission list that triggers enhanced-fraud-protection blocking in South Africa was not confirmed. Earlier Google pilot announcements (Singapore, Feb 2024) reportedly cited SMS, notification-listener and accessibility permissions, but this was not re-verified. Whether South Africa has moved from pilot to full rollout by Dec 2026 is also unknown.
- No official source found on exact Play Protect warning wording for unknown, low-install-count sideloaded APKs in 2026.

---

## 3. CRITICAL — Google's Android developer verification for apps installed outside Google Play: timeline, South Africa applicability, developer obligations, fees, exemptions, status as of Dec 2026

### Takeaway
As of December 2026, enforcement covers only installs from seven "participating stores" in Brazil, Indonesia, Singapore and Thailand (from 30 Sep 2026). **Direct/sideloaded APK installs in South Africa are not yet affected.**
- Google says verification will expand "globally for all apps on certified Android devices in 2027". No specific 2027 date or country order has been published.
- Once enforced, unregistered apps can be installed or updated only via ADB or a deliberately high-friction "advanced flow" (developer mode, restart, 24-hour wait, biometric confirm). That is unacceptable for patients.
- The practice should therefore verify as an organization and register the package name and signing key **now**. The limited-distribution (free, 50-device) account is explicitly for non-commercial students and hobbyists, so it is not appropriate for a medical practice.

### Cited Findings
**Timeline (official)**
- August 2026: "Developer APIs, limited distribution accounts, and power user advanced flow launch."
- 30 September 2026: protections begin "for all users who install apps from participating stores in Brazil, Indonesia, Singapore, and Thailand on certified devices running Android 8 (API level 26) or higher."
- "2027 and beyond: Verification capability will be expanded globally for all apps on certified Android devices in 2027."
- All three from [Android Developers: Developer verification hub](https://developer.android.com/developer-verification).
- The June 2026 Google blog lists the participating stores: Google Play, HONOR App Market, OPPO App Market, Samsung Galaxy Store, Transsion Palm Store, vivo V-Appstore, and Xiaomi GetApps. The system verifier service started rolling out to most devices in June 2026. Verification opened to all developers in March 2026 — [Android Developers Blog, June 2026](https://android-developers.googleblog.com/2026/06/android-developer-verification.html)
- Secondary press confirms that the verifier began appearing on devices in 2026 and enforcement began 30 Sep 2026 in the four countries — [Android Authority](https://www.androidauthority.com/android-developer-verification-rollout-sideloading-flow-3653395/)

**Does it apply to sideloading in South Africa now?**
- FAQ (updated 15 Jul 2026): "The September 30, 2026 deadline only applies to the specific participating stores. If you distribute your app through other stores, or if users sideload your app directly, these new verification requirements won't apply to your app yet... we still recommend that you plan to complete your verification before the global rollout begins in 2027." — [Developer verification FAQ](https://developer.android.com/developer-verification/guides/faq)
- For distribution outside Play, enforcement applies only to mobile and tablet form factors in the selected regions (FAQ, 15 Jul 2026) — [Developer verification FAQ](https://developer.android.com/developer-verification/guides/faq)
- Enforcement covers all certified Android devices on Android 8 (API 26) or higher, delivered via Google Play services (FAQ updated 10 Nov 2026) — [Developer verification FAQ](https://developer.android.com/developer-verification/guides/faq)

**What developers must do**
- Two paths:
  - Android Developer Console (ADC), for apps distributed exclusively outside Play.
  - Play Console, for apps distributed on and off Play. Google Play automatically registered ~99% of Play apps.
  - Source: [Developer verification hub](https://developer.android.com/developer-verification)
- Play Console developers can use it as "the single place to manage all their verification requirements, including for their apps distributed outside of Play". If you use Play App Signing, eligible apps are claimed automatically — [Developer verification FAQ](https://developer.android.com/developer-verification/guides/faq)
- ADC package registration steps:
  1. Enter the package name.
  2. Add the SHA-256 certificate fingerprint of the signing key (status becomes "In review").
  3. For existing package names, prove ownership by signing an APK with your private key and uploading it, with a console-provided snippet placed in the APK's assets folder.
  - Source: [Android Developer Console guide](https://developer.android.com/developer-verification/guides/android-developer-console)
- Duplicate package name rules: the key holding >50% of known installs has priority. Otherwise any key with 50+ installs qualifies. Otherwise first come, first served — [Android Developer Console guide](https://developer.android.com/developer-verification/guides/android-developer-console)
- Organizations need a D-U-N-S number, free from Dun & Bradstreet. Getting one "can take up to 28 days" — [Developer verification FAQ](https://developer.android.com/developer-verification/guides/faq)
- Automation APIs: Android Developer ID Status API (check registration, global July 2026) and Android Developer Console API (register packages and keys from CI/CD, global August 2026). Both support OAuth delegation — [Android Developers Blog, June 2026](https://android-developers.googleblog.com/2026/06/android-developer-verification.html); [ADC guide](https://developer.android.com/developer-verification/guides/android-developer-console)
- Registration status also appears in Android Studio Panda 4+ when generating a signed APK/AAB — [Developer verification FAQ](https://developer.android.com/developer-verification/guides/faq)
- Verification "does not collect information about the app content or functionality" — [Developer verification FAQ](https://developer.android.com/developer-verification/guides/faq)

**Fees**
- ADC Full Distribution account: $25, "similar to Play's $25 registration fee". Payment methods were "actively working to support multiple forms of payment" (25 Mar 2026). The fee is waived for limited distribution accounts — [Developer verification FAQ](https://developer.android.com/developer-verification/guides/faq)

**Exemptions and alternatives**
- **ADB:** "you are free to install apps without verification with ADB". The advanced flow's 24-hour wait does not apply to ADB — [Developer verification FAQ](https://developer.android.com/developer-verification/guides/faq)
- **Enterprise/managed devices:** "Apps distributed through your organization store, on managed devices, won't need to complete the verification requirements since your IT admin has vetted them". Google still recommends registering — [Developer verification FAQ](https://developer.android.com/developer-verification/guides/faq)
- **Limited distribution account:**
  - Free, no government ID. Requires a Google Account with 2-Step Verification, a linked Google payments profile (legal name and address), and a contact email.
  - Allows sharing with "up to 50 devices that end-users have explicitly authorized", via a QR code or link handshake with on-device consent.
  - Target users: hobbyists ("My apps have no commercial intent"), individual learners, and classroom learners.
  - Source: [Limited distribution guide](https://developer.android.com/developer-verification/guides/limited-distribution)
  - **Conflict:** the June 2026 blog said "up to 20 devices" — [Android Developers Blog, June 2026](https://android-developers.googleblog.com/2026/06/android-developer-verification.html). The later FAQ (updated 30 Nov 2026) and the guide say 50 — [FAQ](https://developer.android.com/developer-verification/guides/faq). Treat 50 as current.
  - Limited accounts can be migrated to full accounts, but not the reverse — [FAQ](https://developer.android.com/developer-verification/guides/faq)
- **Advanced flow** (for power users installing unverified apps):
  1. Enable developer mode.
  2. Confirm you aren't being coached.
  3. Restart and reauthenticate.
  4. Wait a one-time 24 hours, then confirm with biometrics or PIN.
  5. Enable for 7 days or indefinitely; an "unverified developer" warning with "Install Anyway" still appears.
  - Updates to unregistered apps fail if the advanced flow is disabled. There is no ADB bypass of the 24-hour wait.
  - Source: [Developer verification FAQ](https://developer.android.com/developer-verification/guides/faq); preview in [Android Developers Blog, March 2026](https://android-developers.googleblog.com/2026/03/android-developer-verification.html)
- **Sanctioned countries:** checks don't run on devices physically located in comprehensively sanctioned countries (not relevant to South Africa) — [FAQ](https://developer.android.com/developer-verification/guides/faq)

### Inferences
- **South Africa status (Dec 2026):** not in the initial enforcement list. Sideloaded installs from a website/QR code work as before. South Africa will most likely be covered by the "global" 2027 expansion, at an as-yet-unannounced date.
- Because unregistered apps will then be neither installable nor updatable without ADB or the advanced flow, the practice must have the package name registered to a verified identity before the 2027 rollout reaches South Africa. Realistically, do it before the first patient install. Registering a brand-new package name before any distribution avoids the duplicate-name contest and may avoid the "existing package" APK-signing challenge, since that challenge is described "for existing package names".
- **Account choice:** Google Play requires an organization account for health/medical apps (section 6), and Apple guideline 5.1.1(ix) requires a legal entity for healthcare apps. So the efficient path is:
  1. Obtain the practice's D-U-N-S (allow up to 28 days).
  2. Open a Play Console organization account ($25).
  3. Use Play Console's developer verification page to register the package name and the sideload signing key, even before any Play release.
  - This avoids paying for and maintaining a separate ADC account.
- The limited distribution account (free, 50 devices) is technically tempting for a pilot, but it is framed for non-commercial use. A medical practice distributing to patients is a commercial/professional use and would outgrow 50 devices. Conversion to full is possible later, but using it at all for patients risks a terms mismatch.
- **Expo-specific gotcha:** the "prove ownership" step requires an APK signed with your key that contains a console-provided asset file. With Expo CNG/managed workflow, you'd add that file through a config plugin (copying into `android/app/src/main/assets`) or a one-off prebuild, then build with EAS using the same managed keystore. Get the keystore's SHA-256 fingerprint from `eas credentials`.
- Practice-owned tablets that are fully managed through an EMM/managed Google Play would be exempt even after global enforcement, though registering still smooths installs.

### Gaps
- No official 2027 date or country sequence for the global expansion; no South Africa-specific announcement found as of 14 Dec 2026.
- Whether the Play Console org verification flow accepts South African D-U-N-S and payment profiles without friction was not confirmed. No country-specific payment details were found for ADC ($25 payment methods were still "being worked on" as of Mar 2026).
- Whether the "prove ownership" APK step is required for a never-distributed new package name was not explicitly stated.

---

## 4. EAS Update (Expo Update) OTA for sideloaded and store builds: channels, runtime versions, code signing, store-policy compatibility

### Takeaway
expo-updates lets both sideloaded and Play/App Store builds receive JS, styling and asset fixes over the air, routed by channel and gated by runtime version. Native changes, permissions and SDK upgrades still need a new binary. Google Play's Device and Network Abuse policy exempts code that runs in an interpreter (JS). Apple guideline 2.5.2 prohibits downloaded code that "introduces or changes features or functionality", so OTA should be limited to fixes. End-to-end update code signing requires the Production plan ($199/month).

### Cited Findings
- Updates are published to a channel, e.g. `eas update --channel production`. Runtime version policies ensure updates reach only builds with compatible native code; when native code changes, create a new runtime version. Previous updates can be republished to roll back — [Expo docs: Expo Update intro](https://docs.expo.dev/eas-update/introduction/)
- Suitable for OTA: JS bug fixes, copy and translation changes, UI and layout, percentage rollouts. Not suitable: native code or dependencies, app permissions, Expo SDK version, anything needing a new binary. By default expo-updates checks for an update on each app load — [Expo docs: Expo Update intro](https://docs.expo.dev/eas-update/introduction/)
- Expo says updates must follow platform and app-store rules, and "changes to app behavior usually need review" — [Expo docs: Expo Update intro](https://docs.expo.dev/eas-update/introduction/)
- Code signing:
  - Only Production or Enterprise plans.
  - Generate keys with `npx expo-updates codesigning:generate ...`; configure with `npx expo-updates codesigning:configure ...`, which adds `codeSigningCertificate` and `codeSigningMetadata` (`keyid`, `alg: rsa-v1_5-sha256`) to app.json.
  - Build a new binary with a new runtime version.
  - Publish with `eas update --private-key-path ...`. Signing happens locally.
  - The client rejects updates with invalid signatures. Rotating or removing keys requires a new runtime version.
  - Source: [Expo docs: Update code signing](https://docs.expo.dev/eas-update/code-signing/)
- Google Play Device and Network Abuse policy: an app "may not modify, replace, or update itself using any method other than Google Play's update mechanism" and "may not download executable code (such as dex, JAR, .so files) from a source other than Google Play". However, "This restriction does not apply to code that runs in a virtual machine or an interpreter" (e.g. JavaScript in a webview) — [Google Play policy: Device and Network Abuse](https://support.google.com/googleplay/android-developer/answer/9888379)
- Google has clarified that apps or SDKs with interpreted languages loaded at run time must not enable violations of other Play policies — reported on the [Expo forums](https://forums.expo.dev/t/google-play-policy-to-prohibit-sdks-with-interpreted-languages-loaded-at-run/55023) (secondary)
- Apple 2.5.2: apps "may not download, install, or execute code which introduces or changes features or functionality of the app" — [App Store Review Guidelines](https://developer.apple.com/app-store/review/guidelines/)
- Remote app versioning requires the `"appVersion"` runtime policy, not `"nativeVersion"` — [Expo docs: App versions](https://docs.expo.dev/build-reference/app-versions/)

### Inferences
- Use separate channels (`sideload`, `production`/`play`, later `ios`). The sideload APK and Play AAB can then receive different update streams even with the same runtime version. Use the `appVersion` runtime policy and bump `version` whenever native code changes.
- expo-updates works the same in a sideloaded APK as in a store build, because the update mechanism lives inside the binary. The Expo intro page does not discuss sideloading specifically.
- For a health app, end-to-end update signing is a meaningful integrity control, but it costs $199/month (Production). The practice may defer it and rely on HTTPS plus Expo's infrastructure in the pilot.
- Free-plan Update MAUs are capped at 1,000 with no overage. If more than ~1,000 patient installs download an update in a month, move to Starter (3,000 included, then $0.005/MAU).

### Gaps
- Expo's own page on update store-policy compliance (e.g. a dedicated "Expo Update and app store policies" doc) was not fetched.
- Apple's guideline 3.3.1/3.3.2 text (Developer Program License Agreement interpreted-code clause) was not captured in the fetched content.

---

## 5. Updating sideloaded apps: in-app update prompts and forcing minimum versions

### Takeaway
Play's In-App Updates API is not available to sideloaded installs, so the app needs its own "minimum supported version" check. On start, call a backend or static JSON endpoint and compare it with the installed native version. For JS-only changes, expo-updates handles it silently. For native changes, show a blocking "update required" screen that opens the practice's download page (QR/URL), where the user installs the new APK over the old one (same signing key, higher versionCode).

### Cited Findings
- New binaries must carry a higher versionCode. Duplicate version numbers cause rejections. EAS remote `autoIncrement` manages this — [Expo docs: App versions](https://docs.expo.dev/build-reference/app-versions/)
- OTA (expo-updates) cannot change native code or permissions; these need a new binary — [Expo docs: Expo Update intro](https://docs.expo.dev/eas-update/introduction/)
- Google Play policy: apps may not update themselves outside Play's update mechanism and may not install other apps without explicit user consent — [Google Play policy: Device and Network Abuse](https://support.google.com/googleplay/android-developer/answer/9888379)
- After global verification enforcement, "Unregistered apps can only be installed or updated when the advanced flow is enabled or by using ADB" — [Developer verification FAQ](https://developer.android.com/developer-verification/guides/faq)

### Inferences
- Recommended pattern:
  1. Ship `minSupportedNativeVersion` and `latestApkUrl` from a config endpoint.
  2. On app foreground, compare against `Application.nativeApplicationVersion`/`nativeBuildVersion` (expo-application).
  3. If below the minimum, show a full-screen blocker with a button that opens the HTTPS download page in the browser.
- Prefer opening the browser over downloading and installing the APK from inside the app. Self-install would need the REQUEST_INSTALL_PACKAGES permission and would conflict with Play policy once the same codebase ships to Play.
- Gate the prompt so it is compiled or shown only in the sideload flavor (e.g. via an `APP_VARIANT` env var in the build profile). The Play build should never point users at an APK.
- A server-side minimum version also protects the backend from outdated clients.
- When moving from sideload to Play:
  - Publish a final sideload update that tells users to install from Play.
  - Only if the signing key is shared (section 1) will Play's update take over the existing installs. Otherwise users must uninstall the APK first; local app data is lost.

### Gaps
- No official Expo or Google doc was found describing a recommended in-app update flow for sideloaded APKs. The above is engineering inference.
- Whether Play currently restricts REQUEST_INSTALL_PACKAGES to specific app categories was not fetched in this session.

---

## 6. Google Play publication for a health app (patient portal)

### Takeaway
A medical or health app must be published from an **organization** Play Console account (D-U-N-S required). That also sidesteps the personal-account rule of 12 testers for 14 continuous days, which applies to personal accounts created after 13 Nov 2023.

Mandatory items:
- Health apps declaration form
- Data safety form (health info is a declared data type)
- Privacy policy on a public non-PDF URL, also linked in-app
- In-app and web account-deletion paths
- "Not a medical device / consult a professional" disclaimer if not a regulated device
- Target **API 36** for new apps and updates since **31 Aug 2026** (extension to 1 Nov 2026 has now passed)

Health Connect is irrelevant unless the app reads or writes Health Connect data.

### Cited Findings
**Account type**
- An organization account is required for: financial services; "Health apps: Medical apps and human subjects research apps"; VPN apps; government apps. Creating an organization account requires a D-U-N-S number (applying via Dun & Bradstreet is free; beware paid third parties). Personal and organization accounts have the same core functionality; personal accounts are for students, hobbyists and amateurs — [Play Console Help: choose account type](https://support.google.com/googleplay/android-developer/answer/13634885)

**Closed testing requirement (personal accounts)**
- Personal developer accounts created after 13 November 2023 need at least 12 testers opted in to a closed test for the preceding 14 continuous days, then must "Apply for production" (three questionnaire sections). Google usually reviews within 7 days — [Play Console Help: testing requirements](https://support.google.com/googleplay/android-developer/answer/14151465)
- The page does not mention organization accounts. It frames the rule as applying to personal accounts — [Play Console Help: testing requirements](https://support.google.com/googleplay/android-developer/answer/14151465)

**Target API level**
- From 31 Aug 2026, new apps and app updates (phones and tablets) must target Android 16 (API 36) or higher. API 35 had been required since 31 Aug 2025 — [Play Console Help: target API](https://support.google.com/googleplay/android-developer/answer/11926878)
- Existing apps must target API 35+ to remain available to new users on newer Android versions — [Play Console Help: target API](https://support.google.com/googleplay/android-developer/answer/11926878)
- An extension to 1 Nov 2026 was available — [Play Console Help: target API](https://support.google.com/googleplay/android-developer/answer/11926878)
- Exception: permanently private apps restricted to a specific organization for internal distribution — [Play Console Help: target API](https://support.google.com/googleplay/android-developer/answer/11926878)

**Health apps policy**
- "All developers must complete the Health apps declaration form on the App content page" (Monitor & Improve > Policy > App content) — [Play policy: Health Content and Services](https://support.google.com/googleplay/android-developer/answer/16679511)
- Non-device health apps need a disclaimer that the app is "not a medical device and does not diagnose, treat, cure, or prevent any medical condition", and must remind users to consult a healthcare professional — [Play policy: Health Content and Services](https://support.google.com/googleplay/android-developer/answer/16679511)
- Regulated medical-device apps must be declared and are labeled "Medical Device", with proof of clearance on request — [Play policy: Health Content and Services](https://support.google.com/googleplay/android-developer/answer/16679511)
- The privacy policy must be linked in the Play Console field and in the app, on an "active, publicly accessible and non-geofenced URL (no PDFs)", and must comprehensively disclose access, collection, use and sharing — [Play policy: Health Content and Services](https://support.google.com/googleplay/android-developer/answer/16679511)
- "Permissions that are not required for a health app to perform its core functionality should not be requested" — [Play policy: Health Content and Services](https://support.google.com/googleplay/android-developer/answer/16679511)
- Health Connect data is treated as personal and sensitive user data — [Play policy: Health Content and Services](https://support.google.com/googleplay/android-developer/answer/16679511)
- Regulated clinical-service transactions should not use Google Play Billing — [Play policy: Health Content and Services](https://support.google.com/googleplay/android-developer/answer/16679511)
- A search summary noted health/medical policy text was updated for an EU medical-device rule effective 28 Jan 2026 (not directly relevant to South Africa) — [Play Console Help search results](https://support.google.com/googleplay/android-developer/answer/13996823)

**Data safety**
- Required for every app on closed, open or production tracks. Apps only on internal testing, and private apps, are exempt. Apps that collect no data must still complete it, and a privacy policy is required — [Play Console Help: Data safety](https://support.google.com/googleplay/android-developer/answer/10787469)
- "Collect" means transmitting data off the device. "Sharing" means transfer to a third party; service providers acting on your behalf are not "sharing" — [Play Console Help: Data safety](https://support.google.com/googleplay/android-developer/answer/10787469)
- Data types include "Health info", for example "medical records or symptoms", plus personal info, messages, photos, files and docs, and more — [Play Console Help: Data safety](https://support.google.com/googleplay/android-developer/answer/10787469)
- The form asks about encryption in transit and whether users can request deletion — [Play Console Help: Data safety](https://support.google.com/googleplay/android-developer/answer/10787469)
- Inaccurate declarations are subject to enforcement and must be kept current — [Play Console Help: Data safety](https://support.google.com/googleplay/android-developer/answer/10787469)

**Account deletion**
- Apps allowing in-app account creation must offer a "readily discoverable option to initiate app account deletion from within your app" and a web resource whose URL is entered in Play Console. Associated user data must be deleted; deactivating or freezing doesn't count. Data retained for legal, regulatory or security reasons must be disclosed, e.g. in the privacy policy — [Play Console Help: account deletion](https://support.google.com/googleplay/android-developer/answer/13316080)

**Review timing**
- Google (Nov 2023) did not anticipate significant changes to overall review timelines, but apps "requesting certain device permissions" may take longer — [Android Developers Blog, Nov 2023](https://android-developers.googleblog.com/2023/11/ensuring-high-quality-apps-on-google-play.html) (from search snippet)
- Historic Play help text says reviews for certain (new) accounts may take "up to 7 days or longer in exceptional cases" — [Android Police, 2020](https://www.androidpolice.com/2020/03/16/google-play-store-app-reviews-will-take-7-days-or-longer) (dated)

**Developer verification tie-in**
- Play developers must have all apps registered "by September 30, 2026 to avoid global removal from Google Play". Play automatically registered ~99% — [Android Developers Blog, June 2026](https://android-developers.googleblog.com/2026/06/android-developer-verification.html)

### Inferences
- **Classification:** a patient portal for a neuro/spine practice (appointments, records, messaging with clinicians) almost certainly counts as a "Medical" health app. So:
  1. Organization account (D-U-N-S) is mandatory.
  2. The 12-tester/14-day rule should not apply, since it is scoped to personal accounts (inference from the page's scoping).
  3. Complete the Health apps declaration.
  4. Add the "not a medical device" disclaimer to the store description, and a "consult your clinician / emergencies call 10177 or 112" style notice in-app. The emergency numbers are a local suggestion, not a Play requirement.
- **Data safety for a patient portal:** likely declare Personal info (name, email, phone, DOB), Health info, Messages, Photos/Files (if documents or uploads), and App activity/diagnostics if crash reporting is used. Purposes: App functionality, Account management. Encrypted in transit: Yes. Deletion: Yes (in-app + web).
- **Target API:** the app must target API 36 for any Play submission after 31 Aug 2026. Ensure the Expo SDK version in use sets targetSdkVersion 36, or override with `expo-build-properties`.
- **Use Play's tracks:** internal testing (up to 100 testers, no Data safety needed), then closed testing (practice staff and willing patients), then production. Internal testing exemption is per the Data safety page; the 100-tester figure was not re-verified in this session.
- Play distribution supports country targeting (South Africa only) and could later replace the sideload channel for Android patients.
- **Sensitive permissions:** the patient portal likely needs only camera (document/photo upload, QR), POST_NOTIFICATIONS (Android 13+ runtime permission) and photo picker access. Avoid broad storage, SMS, call-log, accessibility and location permissions to keep review smooth and stay out of the fraud-protection permission categories.

### Gaps
- Content rating (IARC questionnaire) details were not fetched. A rating questionnaire is a standard Play Console App content step, but specifics were not verified this session.
- Whether Play explicitly exempts organization accounts from the 12-tester rule was not stated on the fetched page.
- Current (2026) typical Play review times for new organization accounts or health apps were not found. Only dated sources exist.
- Whether Play requires health apps to show licensed-provider credentials or proof of practice registration (e.g. HPCSA) was not found. The fetched policy only requires regulated-device proof and research-ethics proof on request.
- Play's sensitive-permission policies (photo/video permissions, foreground service types) were not fetched.

---

## 7. Managed tablets in the practice: kiosk/dedicated-device options and shared-tablet patient intake

### Takeaway
Screen pinning is user-exitable, so it is fine only for supervised use. True kiosk use needs Android lock task mode, which requires a device policy controller (DPC) that allowlists the app. In practice that means enrolling the tablets as fully managed "dedicated devices" through an EMM/Android Enterprise (managed Google Play), or a small custom DPC. Managed-store distribution to those tablets is also exempt from developer verification. Automatic sign-out between patients has to be built into the app (idle timeout, "finish and hand back" flow), whatever the OS mode.

### Cited Findings
- Lock task mode runs apps "in an immersive, kiosk-like fashion". Users can't see notifications, access non-allowlisted apps, or return home. Screen pinning "appears similar... but the person using the device can exit the mode whenever they want" — [Android Developers: Lock task mode](https://developer.android.com/work/dpc/dedicated-devices/lock-task-mode)
- Only apps allowlisted by a DPC via `DevicePolicyManager.setLockTaskPackages()` can run in lock task mode. Example combinations are a single package combining kiosk app and mini-DPC, or an EMM DPC launching the customer's app in lock task mode — [Android Developers: Lock task mode](https://developer.android.com/work/dpc/dedicated-devices/lock-task-mode)
- Available on Android 5.0+ for fully managed devices. From Android 9, a DPC can launch any app's activity into lock task mode. Apps can also declare `android:lockTaskMode="if_whitelisted"` or call `startLockTask()`; without allowlisting, `startLockTask()` falls back to screen pinning — [Android Developers: Lock task mode](https://developer.android.com/work/dpc/dedicated-devices/lock-task-mode)
- In lock task mode the status bar is blank, Home/Overview are hidden and the lock screen is disabled. The DPC can selectively re-enable Home, Overview, global actions, notifications, system info or keyguard via `setLockTaskFeatures()`, and block overlays with `DISALLOW_CREATE_WINDOWS` — [Android Developers: Lock task mode](https://developer.android.com/work/dpc/dedicated-devices/lock-task-mode)
- Developer verification: "Apps distributed through your organization store, on managed devices, won't need to complete the verification requirements" — [Developer verification FAQ](https://developer.android.com/developer-verification/guides/faq)
- Play's target-API rule exempts permanently private apps restricted to an organization; private apps are also exempt from Data safety — [Play Console Help: target API](https://support.google.com/googleplay/android-developer/answer/11926878); [Play Console Help: Data safety](https://support.google.com/googleplay/android-developer/answer/10787469)

### Inferences
- Options in increasing robustness:
  1. **Screen pinning** (Settings > Security > App pinning, with PIN to unpin). Free and immediate, but exitable by anyone who knows the gesture. Acceptable only if staff hand over and retrieve the tablet.
  2. **EMM/MDM dedicated-device (kiosk) mode** through an Android Enterprise-compatible MDM with managed Google Play. Tablets are factory-reset and enrolled as fully managed. The app is pushed as a private app or APK and pinned in lock task mode. The MDM can also enforce updates, Wi-Fi, and remote wipe if a tablet is stolen. This is the common pattern for clinic check-in tablets.
  3. **A custom mini-DPC** inside the app, set via `adb shell dpm set-device-owner` on a freshly reset tablet. No MDM cost, but more engineering and Expo native-module work.
- Shared-tablet intake should use a separate "kiosk/intake" mode or build variant:
  - Patients authenticate per session (or staff start a session for a patient).
  - Hard idle timeout (e.g. 60–120 s with a countdown) and a "Done" button that wipes in-memory state, clears the WebView/cache and secure storage tokens, and returns to the welcome screen.
  - No persistent "remember me".
  - Disable OS autofill and keyboard learning on intake fields where possible.
  - This is app-level logic independent of the OS kiosk mode. Detailed security controls are covered by other researchers.
- Installing on practice tablets via MDM or ADB avoids the unknown-sources prompts, Play Protect sideload friction and, later, verification enforcement.

### Gaps
- No specific clinic case studies or vendor comparisons (MDM products, South African pricing) were researched in this session. "How other clinics do it" is inference from the Android dedicated-device model, not from cited case studies.
- The Android Management API's kiosk policy settings and managed Google Play private-app publishing steps were not fetched.

---

## 8. iOS options for later, plus PWA as a stopgap for iPhone patients

### Takeaway
There is no iOS equivalent of APK sideloading for South African patients. Ad Hoc is capped at 100 devices per year per app with UDID registration, and the Enterprise Program is for internal employees only.

The realistic path:
1. Enroll the practice in the Apple Developer Program as an **organization**: $99/year, D-U-N-S, legal entity, a website on the practice's domain. Guideline 5.1.1(ix) says healthcare apps "should be submitted by a legal entity that provides the services, and not by an individual developer".
2. Beta via TestFlight: 100 internal and 10,000 external testers; external testing needs Beta App Review.
3. Publish on the App Store, optionally as an **Unlisted App**. Unlisted apps are hidden from search and reachable only by direct link (QR code friendly), but still require full App Review.

A home-screen PWA is a viable stopgap on iOS 16.4+ (web push works only after "Add to Home Screen"), with real UX limitations.

### Cited Findings
**Apple Developer Program**
- $99 USD per membership year (shown in local currency) — [Apple: Enroll](https://developer.apple.com/programs/enroll/)
- Organizations need:
  - A legal entity (no DBAs, trade names or branches)
  - Legal binding authority
  - A D-U-N-S number
  - A domain-linked work email
  - A public, functional website on the org domain
  - Apple Account with 2FA
  - Source: [Apple: Enroll](https://developer.apple.com/programs/enroll/)
- The App Store seller name is the organization's legal entity name. Fee waivers exist for nonprofits, accredited educational institutions and government entities — [Apple: Enroll](https://developer.apple.com/programs/enroll/)
- The Enterprise Program is for organizations needing "private distribution directly to employees through a secure internal system or a Mobile Device Management solution" — [Apple: Compare memberships](https://developer.apple.com/support/compare-memberships/)

**Review guidelines**
- 5.1.1(ix): "Apps that provide services in highly regulated fields (such as banking and financial services, healthcare, ...) or that require sensitive user information should be submitted by a legal entity that provides the services, and not by an individual developer." — [App Store Review Guidelines](https://developer.apple.com/app-store/review/guidelines/)
- 5.1.1(v): "If your app supports account creation, you must also offer account deletion within the app." — [App Store Review Guidelines](https://developer.apple.com/app-store/review/guidelines/)
- 5.1.3: "Health, fitness, and medical data are especially sensitive" — additional rules on advertising use, false HealthKit data, research consent and ethics approval — [App Store Review Guidelines](https://developer.apple.com/app-store/review/guidelines/)
- 1.4.1: medical apps "may be reviewed with greater scrutiny"; "Apps should remind users to check with a doctor"; submit regulatory-clearance links if applicable — [App Store Review Guidelines](https://developer.apple.com/app-store/review/guidelines/)
- 4.2: apps need "features, content, and UI that elevate it beyond a repackaged website" — [App Store Review Guidelines](https://developer.apple.com/app-store/review/guidelines/)

**Ad Hoc / internal distribution via EAS**
- EAS internal iOS builds use ad hoc provisioning with a UDID allow-list. Only devices registered at build time can install. Register with `eas device:create` and rebuild.
- "Up to 100 iPhones per year, per app", and disabled devices still count.
- New devices can take 24–72 h to process on new or renewed memberships.
- Enterprise distribution has no device limit but requires the Apple Developer Enterprise Program.
- Source: [Expo docs: Internal distribution](https://docs.expo.dev/build/internal-distribution/)

**TestFlight**
- Up to 100 internal testers (team roles) and up to 10,000 external testers via email or public link.
- The first build for external testers must pass App Review for TestFlight.
- Up to 100 builds; testers can use up to 30 devices.
- Source: [Apple: TestFlight](https://developer.apple.com/testflight/)

**Unlisted App Distribution**
- For apps "that aren't suited for public distribution". Unlisted apps don't appear in categories, charts, search or recommendations and are "discoverable only with a direct link". They work on managed and unmanaged devices in all App Store regions — [Apple: Unlisted app distribution](https://developer.apple.com/support/unlisted-app-distribution/)
- The app must already be on the App Store or be submitted to App Review; beta or prerelease apps are declined. Request it via Review Notes plus a request form — [Apple: Unlisted app distribution](https://developer.apple.com/support/unlisted-app-distribution/)
- "Unlisted apps are available to anyone who has access to the link", and Apple suggests an in-app mechanism to prevent unauthorized use — [Apple: Unlisted app distribution](https://developer.apple.com/support/unlisted-app-distribution/)
- The page refers to "Apple Business" and "Apple School Manager". Apple Business Manager appears to be branded "Apple Business" in 2026 — [Apple: Unlisted app distribution](https://developer.apple.com/support/unlisted-app-distribution/)

**PWA stopgap (secondary, vendor sources)**
- Web push on iOS works only for Home Screen web apps (iOS 16.4+), after install and a user-gesture permission prompt. There is no native install prompt; reportedly ~5 taps via the Share menu on iOS 26 — [MagicBell: PWA iOS limitations](https://www.magicbell.com/blog/pwa-ios-limitations-safari-support-complete-guide); [WebsCraft: PWA push on iOS 2026](https://webscraft.org/blog/pwa-pushspovischennya-na-ios-u-2026-scho-realno-pratsyuye?lang=en)
- One vendor claims EU PWAs lost push after iOS 17.4. This is EU-only and disputed or likely outdated; not relevant to South Africa — [MagicBell](https://www.magicbell.com/blog/pwa-ios-limitations-safari-support-complete-guide)

### Inferences
- **Recommended iOS sequence:**
  1. Start the Apple organization enrollment in parallel with the Play org account, reusing the same D-U-N-S.
  2. Build with `eas build -p ios` (cloud macOS, no Mac needed for the build itself) and submit with `eas submit`.
  3. Run TestFlight with staff and a patient pilot.
  4. Submit for App Store review with a request for Unlisted distribution if the practice doesn't want public listing.
  - For a practice app, listing publicly is usually fine too (patients search by practice name). Unlisted mainly reduces stray installs and doesn't change review requirements.
- Ad Hoc (100 devices/year, UDID collection) is workable only for staff test devices or a tiny pilot, not for patient rollout. Enterprise is inappropriate for patients.
- Custom apps via Apple Business (Manager) target organizations' managed devices. They suit the practice's own iPads, not patients' personal iPhones.
- Expo web (React Native Web) or a separate web portal can serve iPhone patients during the gap, as a PWA with home-screen install instructions. Limits: install friction, push only after install, weaker offline and background behaviour, and no App Store discoverability. As a bonus, the same web build covers desktop patients.
- Guideline 4.2 means a thin WebView wrapper around the portal risks rejection. The Expo native app is the right vehicle for the App Store.

### Gaps
- TestFlight build expiry (commonly 90 days) was not stated on the fetched page.
- Apple Business (Manager) custom-app distribution details and the possible 2026 rename were not verified directly.
- Typical 2026 App Review times for new health apps were not found.
- PWA findings come from vendor blogs, not WebKit or Apple primary docs.
- Whether South African patients can use alternative iOS app marketplaces: none found. Apple's alternative distribution is understood to be EU-only (not verified this session).

---

## 9. Overall step-by-step roadmap and timeline (synthesis across sections)

### Takeaway
Start the slow, identity-bound steps immediately, because they gate everything later:
- **D-U-N-S** (up to 28 days)
- **Play Console organization account** + developer verification + package name and signing-key registration
- **EAS keystore backup and key-sharing decision**

Then ship the QR-code APK pilot. Move Android patients to Play (organization account, API 36, health declaration, Data safety, account deletion). Add iOS through the Apple organization account, TestFlight and the (Unlisted) App Store.

### Cited Findings
- D-U-N-S is free but "can take up to 28 days"; it is required for organization registration on Android verification, Play (health apps) and Apple — [Developer verification FAQ](https://developer.android.com/developer-verification/guides/faq); [Play Console Help: account type](https://support.google.com/googleplay/android-developer/answer/13634885); [Apple: Enroll](https://developer.apple.com/programs/enroll/)
- Android verification enforcement: four countries from 30 Sep 2026; global in 2027; sideloads in other countries unaffected "yet" — [Developer verification hub](https://developer.android.com/developer-verification); [FAQ](https://developer.android.com/developer-verification/guides/faq)
- Play target API 36 has applied to new apps and updates since 31 Aug 2026 — [Play Console Help: target API](https://support.google.com/googleplay/android-developer/answer/11926878)
- Health apps need an organization account and the Health apps declaration — [Play Console Help: account type](https://support.google.com/googleplay/android-developer/answer/13634885); [Play policy: Health](https://support.google.com/googleplay/android-developer/answer/16679511)
- Apple healthcare apps should come from a legal entity (5.1.1(ix)) — [App Store Review Guidelines](https://developer.apple.com/app-store/review/guidelines/)

### Inferences
**Phase 0 — Weeks 0–4: identity and keys**
1. Confirm the practice's legal entity name (as on CIPC registration) and request or confirm its D-U-N-S.
2. Fix the Android package name and iOS bundle ID, e.g. `za.co.<practice>.patient`. Never change them later.
3. Register the Expo account under a practice-owned organization (not a personal account).
4. Create the EAS Android keystore once; back it up with `eas credentials` to a password manager or vault; record its SHA-256 fingerprint.
5. When D-U-N-S arrives: open a Play Console **organization** account ($25). Complete developer verification and register the package name with the EAS key's fingerprint, even before any Play release. Alternatively use an ADC full-distribution account ($25) if Play is far off.
6. Start Apple Developer Program organization enrollment ($99/year) in parallel if iOS is within ~6–12 months.

**Phase 1 — Pilot: sideloaded APK via QR**
1. eas.json:
   - `sideload` profile: `distribution: internal` or `buildType: apk`, `channel: sideload`, `APP_VARIANT=sideload`
   - `production` profile: AAB, `autoIncrement`, `channel: production`
   - `appVersionSource: remote`; runtime policy `appVersion`
2. Host the APK on the practice HTTPS site with a QR code, install instructions ("Install unknown apps" for the browser), version, SHA-256 and certificate fingerprint. Use expo.dev links only for staff testing.
3. Build in a minimum-version check and an "update required" screen pointing to the download page; use expo-updates for JS fixes.
4. Practice tablets: factory reset, enroll in an Android Enterprise MDM as dedicated devices, push the app, lock task mode, plus app-level intake auto sign-out. Interim alternative: ADB install plus screen pinning.
5. Avoid SMS, accessibility and notification-listener permissions (South Africa fraud-protection pilot; Play health policy).

**Phase 2 — Google Play (Android)**
1. Make sure the targetSdk is 36. Add a store-description disclaimer and in-app "consult your clinician" text. Publish the privacy policy URL (HTML, public). Build in-app account deletion plus a web deletion URL.
2. Play Console App content: Health apps declaration, Data safety (Health info, Personal info, etc.), content rating, target audience (adults), ads (none).
3. Play App Signing: **upload the existing EAS keystore as the app signing key** so sideloaded installs can update from Play. Otherwise plan a reinstall migration.
4. Tracks: internal (staff), then closed (patients), then production, targeting South Africa. Budget about 1–2 weeks of review slack for a new organization account and health app (dated sources; unverified for 2026).
5. Sunset the sideload channel with an OTA message directing users to Play. Keep the APK page for devices without Play services, which developer verification does not cover anyway.

**Phase 3 — iOS**
1. Apple organization account. `eas build -p ios` plus `eas submit`. TestFlight (internal, then external with Beta App Review).
2. App Store submission with the 1.4.1 and 5.1.1 items covered: in-app account deletion, doctor-consultation reminder, privacy nutrition labels, and a review demo account. Request Unlisted distribution if desired.
3. Until then: a PWA or web portal for iPhone patients, with Add to Home Screen instructions.

**Watch items (re-check quarterly)**
- Google's announcement of the 2027 global verification date for South Africa
- Play target API for 2027 (likely API 37 from ~Aug 2027, by the annual pattern; unverified)
- Expo plan pricing changes
- Apple guideline revisions

### Gaps
- No authoritative 2026 review-time SLAs for Play or Apple.
- No South Africa-specific guidance from Google or Apple on health apps (e.g. POPIA or HPCSA attestations in store forms) was found. Regulatory aspects may be covered by other researchers.
- Cost of Android Enterprise MDM solutions for a handful of tablets was not researched.
