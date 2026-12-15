# NashNeuroSpine app: plan

_14 December 2026. The actionable summary of [the research report](../reports/NashNeuroSpine%20patient%20app%20research.md), which holds the evidence and sources; the notes are in [research_notes/](../research_notes/NashNeuroSpine%20patient%20app%20research/). Legal points are research, not legal advice: the practice's attorney or indemnity insurer should confirm the items marked ⚖._

**In one paragraph:**
- **iPads first (decided 15 December 2026): the practice has only iPads.** [IPAD-PLAN.md](IPAD-PLAN.md) has that strategy and comes before the phases below. The APK and Google Play (§4 and phase 4) wait.
- Keep Expo: the same code serves iPad, iPhone, Android and the web.
- Keep patient data in South Africa.
- The app's value is what no South African product offers: spine-specific intake, outcome scores, scan uploads and secure messaging filed into the record. **The practice also chose (14 December 2026) to build booking, payments and the issuing of sick notes and scripts into the app**, rather than wait for GoodX, and to integrate with GoodX later. Issuing is built with the legal guardrails in D6.
- Once the app holds health data, the practice is running a regulated health record, so governance and operations matter as much as features.
- The slowest steps are paperwork, not code: start them this week.

## 1. Decisions

| # | Decision | Recommendation | Why |
|---|---|---|---|
| D1 | **Framework** | **Keep Expo** (SDK 58, React Native 0.88, TypeScript) | Fits the team's TypeScript skills; one codebase covers Android phones, tablets, iOS later and the web. The needed security modules exist. Startup was the fastest of the frameworks compared in the only 2026 benchmark. Wrapped websites (PWA, TWA or Capacitor) can't protect patient data on the device. |
| D2 | **Where patient data lives** | **South Africa.** Postgres and file storage in **Azure South Africa North (Johannesburg)**, behind our own server on **Cloudflare Workers** (chosen 15 December 2026, in place of Supabase; [SERVER.md](SERVER.md)). Development runs on the developer's computer with **made-up data only**. | Sending health or children's data to a country without adequate protection may need the Regulator's **prior authorisation** (POPIA s57), and the Regulator hasn't yet published its cross-border guidance. Cloudflare's own database and file storage have no African region, so the data sits with Azure. Requests still pass through Cloudflare, which needs an operator agreement and the adviser's view on s72. Plain Postgres can move to any other host. |
| D3 | **GoodX** | **Build in the app now, integrate later.** Booking, payment requests, sick notes and scripts live in the app's own database; reception marks forms "filed in GoodX" and attaches the PDFs by hand until a partner API exists. Each patient file has a `goodx_reference` for matching. | GoodX has no public API, FHIR/HL7 interface or webhooks; integration needs a partner agreement. National Health Act s17(2) makes any unauthorised link between systems an offence, so document the authorisation. |
| D4 | **What the app leads with** | Spine-specific intake (the website's forms), outcome scores (once licensed), scan uploads, secure messaging, document exchange, pre-op and post-op education | No South African product offers these. |
| D5 | **Forms** | Move the website's schemas (`shared/*.js`) into `packages/forms`, shared by the website and the app. The **server** makes the official PDF with a SHA-256 receipt, and every submission records its form version. | One set of rules in two places means the website and the app never drift apart. |
| D6 | **Sick notes and prescriptions** ⚖ | **Issued in the app, with guardrails enforced by the database** (migration `…000500`): reception drafts; only the named doctor, in an MFA session with an authenticator code typed in the last ten minutes, issues (migration `…000700`); every Rule 16 and Regulation 33 detail must be present and is frozen with a SHA-256 fingerprint; nothing is deleted, only cancelled with a reason; `verify_document(serial)` confirms a serial without the diagnosis. **Signature:** until an accredited AES provider (Altron/LAWtrust, TrustFactory or Impression Signatures) is connected, both print for a handwritten signature and the patient is told to collect them. An admin may switch sick notes to in-app e-signing after taking advice. Scripts become electronic only when the server's `aes_provider` is set, and **Schedule 5–8 always stay handwritten**. | E-prescriptions legally need an advanced electronic signature (AES; Regulation 33). Sick notes need a signature (Ethical Rule 16, BCEA s23), arguably an AES once electronic. HPCSA Rule 17(2) still requires handwritten Schedule 5–8 scripts. Building this in-house is where an app is most likely to break the law. |
| D7 | **Messaging** | Secure messages in the app, never WhatsApp. Messages are filed into the record, triaged (clinical or admin), and show office hours and "not for emergencies, call 10177 or 112". Red-flag symptoms escalate to an in-person review. | The HPCSA calls WhatsApp "not desirable" for telehealth (Booklets 10 and 16). Every electronic communication must be filed in the record. |
| D8 | **Consent and intake signatures** | An ordinary e-signature: a typed name confirmed with the phone's fingerprint, face or PIN, plus a server timestamp and a SHA-256 of the answers; the patient's agreement to sign electronically is in the form's signature statement. On a practice iPad in forms mode it is a typed name only, recorded as `typed_name_at_practice`: that iPad's passcode proves nothing about the patient | Valid under ECTA s13(2)–(3). A signed form isn't proof of informed consent (Booklet 4), so the doctor still records the discussion. |
| D9 | **Reception dashboard** | **Built as the app's staff area** (behind staff MFA, `aal2`), which also runs in a browser through Expo web. Before Google Play, consider publishing it only as a web app on its own address so staff-only screens leave the patient APK. | Keeps staff-only code out of the patient APK; data-dense screens are easier on the web. |
| D10 | **Accounts and ages** ⚖ | Under 12: a parent-managed proxy. 12–17: the teenager's own account; a parent sees it only with the teenager's recorded authorisation. Proxy access ends at 18. Staff verify guardianship. | POPIA s34–35; HPCSA Booklet 9 gives 12-year-olds and older access to their own records. |
| D11 | **Over-the-air updates** | Only with code signing (Expo Production plan, Play phase). Until then: new APKs plus a minimum-version gate. | Unsigned updates would let anyone who takes over the Expo account push code to every patient's phone. |
| D12 | **Marketing** | **None at launch.** Reminders are service messages only. | Marketing needs opt-in consent (POPIA s69; opt-out no longer counts since April 2025) and, since April 2026, registration under the Consumer Protection Act. |
| D13 | **Email** | **Resend**, called by our server, on the website's verified domain `send.nashneurospine.co.za` with its own key (chosen 15 December 2026; [EMAIL.md](EMAIL.md)). Only codes and security notices; never health details. | The practice already uses Resend. It stores emails in the US for 30 days, so it needs an operator agreement, and its free plan's 100 emails a day are shared with the website's forms. |

## 2. Roadmap

> **The order is now [IPAD-PLAN.md](IPAD-PLAN.md).** The phases below hold the detail of each piece of work. Where they put Android before Apple, or a date on either, the iPad plan counts.

### Built so far (14 December 2026)

Database (all access rules tested: `npm test`, no Docker needed):
- profiles and roles (patient, staff, doctor, admin); staff data needs MFA (`aal2`); append-only audit log the patient can read;
- patient files, account linking by reception, parent/child proxies, consents, POPIA requests;
- the website's forms rebuilt as versioned templates (pre-consultation, enquiry, call-back) plus a 0–10 pain check-in; signed, hashed, never editable;
- documents both ways (patient uploads wait in quarantine; clinician hold), a private storage bucket, secure messaging;
- sick notes and prescriptions (D6); booking requests with free-slot search and no double booking; payment requests (Paystack, server-side, card details never in the app); reminders.

App (patient): home with reminders, forms with prefill and the website's validation rules, typed-name + fingerprint signing, uploads, "My file" (sick notes, scripts, documents, pain trend), messages, booking, payments, details, privacy and access log.

App (practice): today's dashboard, patient search and file, form inbox (copy details into the file, mark filed in GoodX), uploads to check, account linking, diary, messages, sick-note and prescription editors, assign forms, request payments, send documents, settings (hours, closed days, doctors, signing, MFA, roles), forms mode (an iPad locked to forms for patients).

Not yet: live message updates, the minimum-version gate, licensed outcome scores, a direct AES provider link, the GoodX link.

Timings are estimates for a one- or two-person team. **Real patient data waits for the end of Phase 1.**

### Phase 0: identity and governance (weeks 0–4; start now)

**The practice**

- [ ] **D-U-N-S number** (free; up to 7 working days for Apple). It gates Google Play, Android developer verification and Apple.
- [ ] **Google Play Console organization account** (US$25). Register the package name and the signing key's SHA-256 for **developer verification**, which goes global in 2027.
- [ ] **Expo organization account** with two-factor sign-in.
- [ ] **Information Officer** registered on the Information Regulator's eServices portal. **PAIA manual** current. **Personal information impact assessment** started.
- [ ] **Hosting decision** (D2) and an **operations owner** for the production backend.
- [ ] **Operator agreements** (POPIA s21) drafted with the cloud host, Expo (push), the email and SMS providers, GoodX and the backup vendor. Each must report breaches immediately.
- [ ] **GoodX:**
  - Which myGC features are enabled?
  - Do GoodX e-scripts carry an accredited AES?
  - Where is the GoodX cloud hosted?
  - What would a partner API cost?
- [ ] **Indemnity insurer or HPCSA:** may Schedule 5–6 scripts be issued electronically? ⚖
- [ ] **Outcome-score licences** requested:
  - Oswestry Disability Index: Mapi Research Trust.
  - Neck Disability Index: its author, Howard Vernon.
  - EQ-5D: register with EuroQol.
- [ ] **Practice-name check** under HPCSA Rule 5 for the "NashNeuroSpine" trading name ⚖.

**Engineering**

- [x] Expo skeleton, security baseline, APK and Play build profiles (see [README](../README.md)).
- [ ] First `sideload` build. **Back up the keystore offline** and register its fingerprint (above).

### Phase 1: foundations (weeks 2–10)

- [ ] **Monorepo:**
  - `packages/forms`: the website's schemas and validation.
  - `apps/mobile`: this app.
  - `apps/staff-web`: the reception dashboard (D9).
- [ ] **Production backend in South Africa** with backups, point-in-time recovery, monitoring and a written runbook.
- [ ] **Schema, all with row-level security:**
  - profiles and patients;
  - account links (staff-verified);
  - proxies (D10);
  - versioned form templates and submissions;
  - documents;
  - messages;
  - reminders;
  - consent records;
  - POPIA requests;
  - an **append-only audit log** of every view and change.

  Entries are versioned with **no hard delete** (Booklet 9, National Health Act s17).
- [ ] **Row-level security test suite** (pgTAP): every role × every table, read and write. Security Advisor clean.
- [ ] **Storage:**
  - Private buckets, keyed to each patient's path.
  - Uploads land in a **quarantine bucket** until an external virus scanner (ClamAV) passes them.
  - [x] No links at all: the server sends a file only to a signed-in person whom the database allows it.
- [ ] **Sign-in:**
  - [x] Email and password, with an 8-digit emailed code to create an account or choose a new password (D13). Still to do: connect Resend, and a robot check on sign-up.
  - **Authenticator-app MFA enforced in the database (`aal2`)** for staff.
  - [x] Session limits: staff 3 days without use and 14 in total, patients 30 and 90. Still to do: a leaked-password check.
- [ ] **Fingerprint/PIN lock tied to a keystore key.** Today it is screen-level only.
- [ ] **Onboarding records:** a versioned privacy notice (POPIA s18), telehealth consent (Booklet 10) and an unticked opt-in for practice news, with the version each patient acknowledged.
- [ ] **Adaptive shell:** window classes; bottom tabs on phones, a navigation rail on tablets (§5).
- [ ] **CI checks:** typecheck, lint, `expo-doctor`, `npm audit`, mobsfscan, row-level security tests.

**Gate:** all row-level security tests pass for every role, on the South African backend.

### Phase 2: forms MVP and QR pilot (weeks 8–16)

- [ ] **Intake from the shared schema:**
  - Native rendering, two columns on tablets.
  - Prefilled from the profile.
  - Encrypted drafts on phones.
  - Typed-name or drawn signature with a one-time PIN.
  - Uploads (PDF, images, DICOM) with file-type checks.
- [ ] **Server PDF** with a SHA-256 receipt.
- [ ] **Staff web dashboard v1:**
  - intake queue;
  - PDF download for GoodX;
  - **account linking** (SA ID number plus confirmation at reception);
  - minimum app version.
- [ ] **Download page** at `patients.nashneurospine.co.za/app`: QR code, SHA-256 and certificate fingerprint, and install help.
- [ ] **Minimum-version gate:** old builds show a blocking "Update" screen.
- [ ] **Pilot:** staff first, then a small group of patients. The reception tablet runs in screen pinning, supervised.

**Gate:**
- MobSF scan clean.
- Manual OWASP MASTG L2 checks passed.
- Release checks green: signature, 16 KB alignment, permissions (§4).

### Phase 3: communication, documents, kiosk (months 4–7)

- [ ] **Secure messaging** (D7). Built: threads with the practice, unread counts, staff inbox; messages load when a screen opens or is pulled down. Still to do:
  - live updates over Realtime **Broadcast** with authorization (the Postgres Changes stream doesn't apply RLS to deletes);
  - the answering clinician recorded on each message.
- [x] **Document exchange:**
  - documents from the practice, with a **clinician hold on sensitive results** (PAIA s61);
  - documents and scans from patients;
  - files viewed from the app's private cache, deleted after viewing and at sign-out.
- [x] **Sick notes and scripts issued in the app** (D6). The public check page is built (`server/public/check/`); it goes online with the server ([SERVER.md](SERVER.md)).
- [ ] **Push notifications with no health details** (local reminder notifications already use generic text only):
  - Examples: "You have a new message from the practice", "a form is due".
  - Details load in the app after unlock.
- [x] **Service reminders** GoodX doesn't send: forms due, outcome-score check-ins, pre-op checklists, documents ready. Built as in-app reminders created by the database (appointments, forms assigned, payment requests, sick notes and scripts issued), shown on the phone as notifications with generic text.
- [ ] **Licensed outcome scores** and procedure education (risks and benefits stated; no testimonials or "best surgeon" claims).
- [ ] **"My data":** Built: the access log, consents, and requests for a copy, a correction, deletion or an objection, each due within 30 days. Still to do: an automatic export of the copy.
  - a copy of everything held, including who has accessed it;
  - correction requests (free, answered within 30 days);
  - account deletion, which removes the app account but **restricts and annotates** the clinical record, which must be kept (§6).
- [ ] **Kiosk tablet:**
  - Android Enterprise dedicated device via MDM;
  - the app resets after each submission or after idle time (with a warning and "I need more time");
  - no drafts on the tablet.
- [ ] **Play Integrity** verified on the server, in monitor mode first.

**Gate:** professional penetration test after feature freeze, focused on row-level security and access to other patients' records.

### Phase 4: Google Play (months 6–9)

- [ ] **Play listing requirements:**
  - Health apps declaration;
  - Data safety form ("Health info");
  - a public privacy-policy page;
  - a web page for account deletion;
  - a "not a medical device" disclaimer.
- [ ] **Play App Signing with the existing keystore** (PEPK upload) **before** any open-testing or production rollout.
- [ ] **Rollout:** internal testing, closed testing, then production (South Africa only). Point sideload users to Play.
- [ ] **Signed over-the-air updates** (Expo Production plan; D11).

**Gate:** a sideloaded install upgrades in place from Play.

### Phase 5: integration (iOS moved to the front: [IPAD-PLAN.md](IPAD-PLAN.md))

- [ ] **GoodX partner API**, if granted (D3).
- [ ] **Accredited AES** for sick notes and scripts (D6): the doctor can already sign the PDF with the provider and add it in the app ([SIGNING.md](SIGNING.md)). Next, once there is an account: do it through the provider's API on the server.

## 3. Security baseline (target: OWASP MASVS L2 + privacy)

| Area | Control | Status |
|---|---|---|
| Storage | Session in the keystore, never AsyncStorage | ✅ |
| Storage | No cloud backup and no device-to-device transfer ([plugins/withNoBackup.js](../plugins/withNoBackup.js)) | ✅ |
| Storage | Offline cache encrypted (SQLCipher; **check at startup that encryption is really on**); documents deleted after viewing and at sign-out | Phases 2–3 |
| Auth | Our own sign-in: hashed session tokens, scrypt passwords, codes bound to the device that asked; a failed sign-in never says whether an email is registered | ✅ |
| Auth | Staff MFA enforced by row-level security (`aal2`); leaked-password check; session limits | Phase 1 |
| Auth | Fingerprint/PIN lock tied to a keystore key; re-authenticate before sensitive actions | Screen-level ✅ / key-bound Phase 1 |
| Platform | Screenshots and recordings blocked; recent-apps preview blanked | ✅ |
| Platform | Release manifest: internet, biometrics, vibrate only; SMS, accessibility, overlay, storage and install-packages permissions blocked | ✅ |
| Network | HTTPS only (cleartext off). Certificate pinning only once there is a custom API domain | ✅ / later |
| Backend | Row-level security on every table; pgTAP tests for every role; Security Advisor clean; no secret key in the app | Phase 1 |
| Backend | Append-only audit log; no hard delete; no links to files; quarantine plus scan | Phase 1 |
| Resilience | Play Integrity verified on the server | Phase 3 |
| Privacy | No health details in push or SMS; no analytics that see patient data; no marketing (D12) | Phase 2 onward |
| Process | MobSF on every release; dependency audit; penetration test; breach runbook (eServices portal, POPIA s22) | Phases 2–3 |

## 4. The APK: build and release

**Profiles** ([eas.json](../eas.json), [app.config.ts](../app.config.ts)):

| Profile | Output | CPU architectures | Use |
|---|---|---|---|
| `preview` | APK | arm64, x86_64 | Team QA and emulators |
| `sideload` | APK | armeabi-v7a, arm64 | Patients and the practice, by QR code |
| `production` | AAB | all four | Google Play (Phase 4) |

**Already configured:**
- R8 code and resource shrinking.
- Uncompressed Hermes bytecode (faster startup on budget phones).
- Packaging that stays page-aligned for 16 KB pages.
- Cleartext off.
- Free rotation (Android 16 ignores orientation locks on tablets).
- minSdk 24, targetSdk 36 (Expo defaults). Raising minSdk to 26 would still exclude only about 0.35% of South African traffic.

**Version numbers:** one rising `versionCode` for sideload and Play builds. On the second build, check that EAS's remote counter is shared across profiles.

**Release checklist:**
1. `npm run typecheck && npm run lint && npm run doctor`
2. `npm run build:apk`
3. On the downloaded APK, run `apksigner verify --print-certs`, `zipalign -c -P 16 -v 4` and `aapt2 dump permissions`.
4. MobSF scan.
5. Smoke test on the device set (§5).
6. Publish the APK with its SHA-256 and the certificate fingerprint on the download page.
7. Raise the server's minimum version if the update must be forced.

**The keystore:** back it up offline before the first patient install. Lose it and every patient must uninstall and reinstall. After Phase 4, Play must use the same key.

## 5. Phones and tablets

**Breakpoints** (Android window size classes, in dp):

| Width | Class | Layout |
|---|---|---|
| under 600 | compact | Bottom tabs, one column |
| 600–839 | medium | Navigation rail |
| 840 and up | expanded | Navigation rail plus list-detail |

South Africa's most common tablet is **601 dp** wide in portrait, so test right at the edge.

**Layout:**
- Forms: two columns from medium. Content no wider than about 720 dp. Fields never full-width.
- State survives rotation, folding and resizing. Phones also save drafts, because Android may kill the app in the background; the kiosk saves none.

**Accessibility:**
- 48 dp touch targets.
- Text scales to 200%; never cap font scaling globally.
- Contrast 4.5:1, and TalkBack labels on everything.
- Timeouts warn first.
- Short steps and big buttons, for patients who may be in pain.

**Test devices:**
- Phones: Galaxy A06 (low end), Galaxy A16 or A26, one Honor or Huawei, one Xiaomi Redmi.
- Tablets: Galaxy Tab A9/A11 8.7" and A9+/A11+ 11" (the likely kiosk).
- Emulator profiles for foldables and window-size sweeps.

## 6. Records rules the app must respect

| Rule | Consequence in the app |
|---|---|
| Retention (Booklet 9): **at least 6 years after the last treatment**, ideally indefinitely; minors until their 21st birthday; mentally incapacitated patients for life | Clinical records are never hard-deleted; account deletion restricts and annotates them |
| Every electronic communication is part of the record (Booklet 10) | Messages are filed to the patient's record |
| Entries are attributable, dated and timed; amendments keep the original | Versioned entries; audit log |
| Unauthorised access, copying or linking is an offence (National Health Act s17) | Role-based access; audit log; documented authorisation for any GoodX link |
| Patients may ask what is held and who has accessed it (POPIA s23) | "My data" with an access log |
| Every breach must be reported through the Regulator's eServices portal (POPIA s22) | A breach runbook; operators must report to the practice immediately |

## 7. Rough costs (December 2026; to confirm)

| Item | Approximate cost |
|---|---|
| D-U-N-S number | Free |
| Google Play organization account | US$25 once |
| Apple Developer Program (Phase 5) | US$99 a year |
| Expo: Free → Starter (US$19 a month) → Production (US$199 a month, for signed over-the-air updates) | US$0–199 a month |
| Development backend (on the developer's computer) | Free |
| Production backend: Cloudflare Workers, Azure Postgres and file storage in Johannesburg ([SERVER.md](SERVER.md)) | ~US$27 a month |
| Kiosk MDM | free (ManageEngine, up to 25 devices) to ~US$30 per device per year (Knox) |
| Resend: Free (100 emails a day, shared with the website) → Pro (no daily limit) | US$0–20 a month |
| SMS (local aggregator, compared with Twilio at US$0.1355) | ~R0.22 a message |
| Outcome-score licences, AES provider, penetration test | Quotes needed |

## 8. Re-check every quarter

| Item | Position on 14 December 2026 |
|---|---|
| Android developer verification, global | "2027", no date yet |
| Google Play API 37 requirement | August 2027; ends the tablet orientation opt-out |
| 16 KB page-size deadline on Play | 1 February 2027 (sources conflict) |
| Information Regulator cross-border guidance | Not published |
| HPCSA Rule 17 / Booklet 10 revisions | None yet |
| `@expo/app-integrity` (Play Integrity module) | Alpha in SDK 54; SDK 58 status unstated |

## 9. Open questions for the practice

1. Who looks after the Azure and Cloudflare accounts, updates and restores: in-house or a partner (D2)?
2. Which forms come first: the website's pre-consultation form only, or a surgical consent form too?
3. Who reviews submissions, links accounts and answers messages, and in what hours?
4. Does GoodX issue the practice's sick notes and scripts today, and with what signature (D6)?
5. Ship APK-only updates at first, or pay for signed over-the-air updates (D11)?
6. Is there a GoodX contact for the integration conversation?
