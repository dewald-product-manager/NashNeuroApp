# NashNeuroSpine app: plan

_14 December 2026. Based on the research in [reports/NashNeuroSpine patient app research.md](../reports/NashNeuroSpine%20patient%20app%20research.md) and the notes in [research_notes/](../research_notes/NashNeuroSpine%20patient%20app%20research/). Where this plan states a legal point, it is research, not legal advice: the practice's attorney or indemnity insurer should confirm the items marked ⚖._

## 1. Decisions

| # | Decision | Recommendation | Why |
|---|---|---|---|
| D1 | **App framework** | **Keep Expo** (SDK 58, React Native 0.88, TypeScript) | Fits the team's TypeScript skills. One codebase covers Android phones, tablets, iOS later and the web. The security modules the app needs exist, and startup was the fastest of the frameworks compared in the only 2026 benchmark. A wrapped website (PWA or TWA) cannot protect patient data on the device. |
| D2 | **Where patient data lives** | **In South Africa.** Production runs on self-hosted Supabase in AWS Cape Town (af-south-1). Development uses a managed Supabase project with **made-up data only**. | Sending health data to a country without adequate protection needs the Information Regulator's **prior authorisation** (POPIA s57(1)(d)), and South Africa has no list of "adequate" countries. Managed Supabase has no African region. GoodX itself hosts in South Africa. The app's code stays the same either way. **Fallback** if running servers is too much work: AWS-native (Cognito + RDS + S3 in Cape Town). |
| D3 | **GoodX** | **Complement it, don't duplicate it.** Link patients to the practice's GoodX **myGC** for booking, demographics and payments. Staff attach the app's form PDFs to the GoodX record by hand until GoodX offers an integration. | GoodX already covers booking, demographics, payments, e-consent, e-scripts and sick-note sharing. GoodX has no public API or webhooks, so integration needs a partner agreement. |
| D4 | **What the app leads with** | Spine-specific forms (from the website), scan and document upload, secure messaging, a document vault, reminders, and later outcome scores over time | These are the gaps no South African practice app fills. |
| D5 | **Forms** | Move the website's form schemas (`shared/*.js`) into a shared package used by **both** the website and the app. The **server** makes the official PDF, with a hash and timestamp. | One set of rules in two places means the website and the app never drift apart. Every submission records the form version it was made with. |
| D6 | **Sick notes** ⚖ | Issued in the app using all 10 required fields (HPCSA Ethical Rule 16), signed with an **advanced electronic signature (AES)** | Rule 16 and the employment law on sick notes (BCEA s23) require a "signature". For an electronic document, the electronic-signature law (ECTA s13(1)) arguably then requires an AES. |
| D7 | **Prescriptions** ⚖ | Schedules 0–4: electronic, with an AES (Regulation 33). **Schedules 5–6** (for example opioids and some nerve-pain medicines): **keep handwritten scripts** until the HPCSA clarifies. | Regulation 33 allows e-scripts only with an AES; a drawn or typed signature does not count. HPCSA Rule 17(2) still requires a handwritten original for Schedules 5–8. |
| D8 | **AES provider** | Get quotes from the three accredited providers: Altron Security (LAWtrust), TrustFactory and Impression Signatures | Only an accredited provider can supply a legally recognised AES. |
| D9 | **Messaging** | Secure messages in the app, never WhatsApp. The screen says clearly "not for emergencies". | The HPCSA treats WhatsApp as social media and discourages using it with patients. Every message is filed in the patient's record. |
| D10 | **Consent and intake signatures** | An ordinary electronic signature (drawn, or typed name) plus a one-time PIN, a document hash and timestamps | Valid under ECTA s13(2)–(3). HPCSA Booklet 4 says a signed form is not proof of informed consent, so the doctor still records the consent discussion. |
| D11 | **Over-the-air updates** | Use them only with **code signing**, which needs the Expo Production plan. Until then, ship new APKs with an in-app minimum-version check. | Without code signing, anyone who takes over the Expo account could push code to every patient's phone. |
| D12 | **Staff dashboard** | v1: inside the app (tablets at reception) and its web build. Later: a separate web app in the same repo. | Staff screens never reach patients' phones once separated. Row-level security on the server protects data in either case. |

## 2. Phased roadmap

### Phase 0: foundations (start now; the practice's tasks have long lead times)

**The practice**

- [ ] Register the **Information Officer** with the Information Regulator (the head of the practice by default), and check the **PAIA manual** is current.
- [ ] Apply for a **D-U-N-S number** (can take up to 28 days). The Google Play organization account, Android developer verification (global in 2027) and Apple all need it.
- [ ] Open a **Google Play Console organization account** (US$25). Medical apps must come from an organization, and the account also handles developer verification for the sideloaded APK.
- [ ] Get **AES quotes** (D8) and ask the indemnity insurer about e-signed sick notes and scripts ⚖.
- [ ] Contact **GoodX** (account manager / head office, Pretoria) about a partner API and importing documents, and about myGC deep links.
- [ ] Sign **operator agreements** (POPIA s20–21) with every vendor that handles patient data: hosting (AWS/Supabase), Expo (push), email and SMS providers.
- [ ] Approve a **privacy notice** and **terms**, including consent to sign electronically and how messaging works.
- [ ] Decide the **minors policy**: a child of 12 or over may consent to treatment and see their own records, and a parent of a child under 16 needs the child's written authorisation (HPCSA Booklet 9).

**Engineering**

- [x] Expo skeleton, security baseline, APK/AAB build profiles (done; see README).
- [ ] `npx eas-cli login`, `eas init`. Make the **first sideload build** and **back up the signing keystore offline** (`eas credentials`). The same key must later become the Play app signing key, or Play can never update sideloaded installs.
- [ ] Database schema with row-level security on every table: `profiles`, `patients`, `staff`, `form_templates` (versioned), `form_submissions`, `documents`, `messages`, `reminders`, `audit_log` (append-only).
- [ ] Staff **MFA** (authenticator app, free) **enforced in the database**: staff policies require the session's assurance level `aal2`.
- [ ] **Automated row-level security tests**: as each role, try to read and write every table.
- [ ] Turn on Supabase Pro's leaked-password check, session time limits and inactivity timeout.
- [ ] Set up the production stack in **AWS Cape Town** (D2), with backups, point-in-time recovery and monitoring.

### Phase 1: pilot (forms and profiles); sideloaded APK to staff and about 20 patients

- [ ] **Onboarding:** the patient scans a QR code at the practice or in an SMS/email, installs the APK, and registers with email and a one-time PIN. Their **profile is created on first login**. Staff **verify identity** (SA ID number or passport plus the appointment) before linking the profile to the patient's file.
- [ ] **Forms:** move the website's intake, enquiry and call-back schemas into the shared package. Render them natively (two columns on tablets). Save drafts on the device, encrypted. Sign by drawn signature or typed name with a one-time PIN. Accept uploads (PDF, images, DICOM) with file-type checks, quarantined before scanning.
- [ ] **Staff:** dashboard, patient list, invite and verify, review a submission, generate the PDF on the server, mark it "filed in GoodX".
- [ ] **Push notifications** carry **no health details** ("You have a new message from the practice"); the details load inside the app after unlock.
- [ ] **Security hardening:**
  - [ ] Tie the fingerprint/PIN lock to a key in the keystore (SecureStore `requireAuthentication`). Today it is screen-level only.
  - [ ] Play Integrity checked on the server.
  - [ ] Short-lived signed file links (60–300 s).
  - [ ] Audit log of every read and write of patient data.
- [ ] **Updates:** the server publishes a minimum app version; older apps show a blocking "Update" screen that opens the download page.
- [ ] **Distribution page:** `patients.nashneurospine.co.za/app` with the QR code, the SHA-256 checksum and step-by-step install help for "install unknown apps".
- [ ] **Before the pilot:** MobSF scan of the release APK, row-level security tests passing, a check of the release manifest (permissions), a 16 KB page-alignment check, and testing on the device set in §5.

### Phase 2: documents and communication

- [ ] **Document vault:** reports, letters and results from the practice. Patients upload their own documents and scans.
- [ ] **Secure messaging** with the practice, with office hours and an emergency notice. Every thread is filed in the patient's record.
- [ ] **Reminders:** appointments, forms due, pre-op and post-op instructions. These are not marketing under POPIA s69; any marketing needs opt-in consent, and Consumer Protection Act registration since April 2026.
- [ ] **Sick notes** with an AES (D6), including a "fit for light duties" option and a verification code an employer can check.
- [ ] **Data subject rights in the app:** download "everything the practice holds about me", request a correction (free, answered within 30 days), and delete the account (in the app and on the web).

### Phase 3: prescriptions, outcome scores, kiosk tablets, Google Play

- [ ] **Prescriptions,** Schedules 0–4, with an AES (D7). All Regulation 33 fields; patient ID number, address, age and sex; diagnosis only with consent.
- [ ] **Outcome scores:** Oswestry Disability Index (licence from Mapi), Neck Disability Index (permission from its author), EQ-5D (register with EuroQol). **Get the licences first.**
- [ ] **Clinic kiosk tablet:** Android Enterprise "dedicated device" through an MDM (ManageEngine is free for up to 25 devices; Scalefusion or Hexnode cost about US$2 per device per month). The app resets after every submission or after idle time, with a warning and an "I need more time" button, and leaves no data on the tablet.
- [ ] **Google Play:**
  - [ ] Organization account, Health apps declaration and Data safety form ("Health info").
  - [ ] A public privacy-policy page, a "not a medical device" disclaimer, and account deletion.
  - [ ] Target API 36.
  - [ ] **Upload the existing signing key** as the Play app signing key (PEPK) **before** the first production rollout.

### Phase 4: iOS and integration

- [ ] **iOS:** Apple Developer Program as an organization (US$99 a year; health apps must come from a legal entity), then TestFlight, then the App Store (unlisted is an option).
- [ ] **GoodX integration** if a partner API is agreed (D3).
- [ ] **Separate staff web app** (D12). Telehealth only if the practice wants it (HPCSA Booklet 10 consent list).

## 3. Security baseline (target: OWASP MASVS L2 + privacy)

| Area | Control | Status |
|---|---|---|
| Storage | Session in the keystore, never AsyncStorage | ✅ |
| Storage | No cloud backup and no device-to-device transfer (`plugins/withNoBackup.js`) | ✅ |
| Storage | Any offline cache encrypted (SQLCipher via `expo-sqlite`; **check at startup that encryption is really on**) and wiped on sign-out | Phase 1 |
| Auth | PKCE sign-in; a failed sign-in never says whether an email is registered | ✅ |
| Auth | Staff MFA enforced by row-level security (`aal2`); leaked-password check; session limits | Phase 0 |
| Auth | Fingerprint/PIN lock tied to a keystore key; re-authenticate before sensitive actions | Screen-level ✅ / key-bound in Phase 1 |
| Platform | Screenshots and recordings blocked; recent-apps preview blanked | ✅ |
| Platform | Minimal permissions; SMS, accessibility, overlay, storage and install-packages permissions blocked | ✅ |
| Network | HTTPS only (cleartext off). Certificate pinning only once there is a custom API domain | ✅ / later |
| Backend | Row-level security on every table; automated per-role tests; Security Advisor clean; no `service_role` key in the app | Phase 0 |
| Backend | Append-only audit log; short-lived signed file links; quarantine bucket plus malware scan (ClamAV) | Phase 1 |
| Resilience | Play Integrity verified on the server (free up to 10,000 checks a day) | Phase 1 |
| Privacy | No health details in push notifications or SMS; no analytics SDKs that see patient data | Phase 1 |
| Process | MobSF scan of every release; dependency audit; breach plan (report through the Information Regulator's eServices portal, POPIA s22) | Phase 1 |

## 4. The APK: build and release

- **Profiles** (`eas.json`, `app.config.ts`):

  | Profile | Output | Architectures | Use |
  |---|---|---|---|
  | `preview` | APK | arm64, x86_64 | Team QA and emulators |
  | `sideload` | APK | armeabi-v7a, arm64 | Patients and the practice, installed by QR code |
  | `production` | AAB | all four | Google Play |

- **Already configured:**
  - R8 code and resource shrinking.
  - Uncompressed Hermes bytecode, for faster startup on budget phones.
  - Packaging that stays page-aligned for 16 KB pages.
  - Cleartext off.
  - Free rotation (Android 16 ignores orientation locks on tablets anyway).
- **minSdk:** Expo's default of Android 7 (API 24). Raising it to API 26 would exclude only about 0.35% of South African traffic.
- **Version numbers:** one rising `versionCode` shared by the sideload and Play builds. Check on the second build that EAS's remote counter is shared across profiles.
- **Release checklist:**
  1. `npm run typecheck && npm run lint && npm run doctor`
  2. `npm run build:apk`
  3. Download the APK and run `zipalign -c -P 16` and `aapt2 dump permissions` on it.
  4. MobSF scan.
  5. Smoke test on the device set.
  6. Publish the APK and its SHA-256 on the download page.
  7. Raise the server's minimum version if the update must be forced.
- **Signing key:** back it up offline **before the first patient install**. If it is lost, every patient must uninstall and reinstall.
- **Developer verification:** from 2027 Android will block sideloaded apps from unregistered developers. Register the package name and signing key in the Play Console before then (Phase 0 account).

## 5. Phones and tablets

- **Breakpoints** (Android window size classes, in dp):

  | Width | Class | Layout |
  |---|---|---|
  | under 600 | compact | Bottom tabs, one column |
  | 600–839 | medium | Navigation rail, wider margins |
  | 840 and up | expanded | Navigation rail plus list-detail (e.g. patient list beside the patient's file) |

  The most common South African tablet is **601 dp** wide in portrait: test right at the edge.
- **Forms on tablets:** two columns at medium and up. Content never wider than about 720 dp. Fields never stretch to full width.
- **Rotation:** form state survives rotation, folding and resizing. On phones, drafts are also saved because Android may kill the app in the background; the kiosk saves no drafts.
- **Accessibility:**
  - Touch targets at least 48 dp. Text scales up to 200%; never cap font scaling globally.
  - Contrast at least 4.5:1, with TalkBack labels on everything.
  - Idle timeouts give a warning first.
  - Patients may be in pain or have limited movement, so keep steps short and buttons large.
- **Test devices:**
  - Phones: Galaxy A06 (low end), Galaxy A16 or A26, one Honor or Huawei, one Xiaomi Redmi.
  - Tablets: Galaxy Tab A9/A11 (8.7") and Galaxy Tab A9+/A11+ (11"; the likely kiosk).
  - Plus emulator profiles for foldables and window-size sweeps.

## 6. Rough running costs (to confirm)

| Item | Approximate cost |
|---|---|
| AWS Cape Town (database server, storage, backups) for self-hosted Supabase | US$80–250 a month, plus maintenance time |
| Managed Supabase for development (made-up data only) | US$0–25 a month |
| Expo: Free (15 Android builds a month) → Starter (US$19 a month) → Production (US$199 a month, needed for signed over-the-air updates) | US$0–199 a month |
| Google Play organization account | US$25 once |
| Apple Developer Program (Phase 4) | US$99 a year |
| SMS (local South African provider) | about R0.22 a message |
| Advanced e-signature (AES) provider | quote needed |
| Tablet MDM (Phase 3) | free–US$2.20 per device per month |
| Outcome-score licences (Phase 3) | quote needed |

## 7. Open questions for the practice

1. Is hosting in **AWS Cape Town** acceptable (D2)? Who maintains the servers: in-house, or a managed provider?
2. Which forms come first? The website's pre-consultation form, or also a surgical consent form?
3. Who at the practice reviews submissions and replies to messages, and in what hours?
4. Which AES provider? Does the indemnity insurer accept e-signed sick notes and scripts?
5. Will the practice pay for over-the-air updates with code signing (Expo Production plan), or ship APKs only?
6. Is there a GoodX contact for the integration conversation?
