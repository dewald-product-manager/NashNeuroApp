# Mobile App Security: Expo (React Native) Healthcare Patient Portal on Android, Supabase Backend (as of Dec 2026)

Scope note: technical security controls only. Legal compliance, hosting regions and app store policy are out of scope (covered by other researchers). Research done 2026-12-14. Expo docs' "latest" SDK reference was **v58.0.0** at the time of research (expo-secure-store recommended version `~58.0.4`), per [Expo SecureStore docs](https://docs.expo.dev/versions/latest/sdk/securestore/). From React Native 0.82 on, the New Architecture is always on and can't be turned off ([Expo New Architecture guide](https://docs.expo.dev/guides/new-architecture), via search summary). Every native library below must therefore work with the New Architecture.

---

## 1. OWASP MASVS v2 / MASTG: relevant controls and the right profile for a health app

### Takeaway
Target **MAS-L2** (the profile for apps that handle sensitive data such as health information). Add **MAS-P** privacy checks. Treat **MAS-R** (resilience against reverse engineering) as optional, applied only to a few low-cost controls: Play Integrity and basic root detection. MASVS v2.1.0 has 24 controls in 8 groups. In v2 the old L1/L2/R levels moved out of MASVS and into MASTG "MAS profiles".

### Cited Findings
- The latest MASVS release is **v2.1.0** (18 January; the page didn't show the year, and from background knowledge this is January 2024). v2.1.0 added **MASVS-PRIVACY**, with four controls: minimize access to sensitive data, prevent user identification, be transparent about data collection, and give users control over their data. It also shipped the MASVS in CycloneDX format. — [OWASP MASVS releases](https://github.com/OWASP/owasp-masvs/releases)
- v2.0.0 took the L1, L2 and R levels out of the MASVS controls. They became "MAS Profiles" on the MASTG tests, so one control can call for different tests depending on the profile. The example given: MASVS-STORAGE-1 may accept unencrypted internal storage at L1 but requires encryption at L2. — [OWASP MASVS releases](https://github.com/OWASP/owasp-masvs/releases)
- MAS-L1 is the baseline "applicable to all mobile apps". MAS-L2 targets apps with sensitive data, and the examples include "health apps that handle personal health information". MAS-R covers resilience and is usually combined with another profile for apps with business assets or intellectual property. MAS-P is the privacy profile. — [nhimg MASVS guide (secondary)](https://nhimg.org/owasp-masvs-guide); [Promon MASVS explainer (vendor, secondary)](https://promon.co/?p=5541). I couldn't fetch the primary MAS profiles page: its URL redirected and then returned 404.
- MASVS v2 control statements (verbatim) — [OWASP_MASVS.yaml](https://raw.githubusercontent.com/OWASP/owasp-masvs/master/OWASP_MASVS.yaml):
  - STORAGE-1 "The app securely stores sensitive data." STORAGE-2 "The app prevents leakage of sensitive data."
  - CRYPTO-1 "…employs current strong cryptography…" CRYPTO-2 "…performs key management according to industry best practices."
  - AUTH-1 "…uses secure authentication and authorization protocols…" AUTH-2 "…performs local authentication securely according to the platform best practices." AUTH-3 "…secures sensitive operations with additional authentication."
  - NETWORK-1 "…secures all network traffic according to the current best practices." NETWORK-2 "…performs identity pinning for all remote endpoints **under the developer's control**."
  - PLATFORM-1 "…uses IPC mechanisms securely." PLATFORM-2 "…uses WebViews securely." PLATFORM-3 "…uses the user interface securely."
  - CODE-1 "…requires an up-to-date platform version." CODE-2 "…has a mechanism for enforcing app updates." CODE-3 "…only uses software components without known vulnerabilities." CODE-4 "…validates and sanitizes all untrusted inputs."
  - RESILIENCE-1 "…validates the integrity of the platform." RESILIENCE-2 "…implements anti-tampering mechanisms." RESILIENCE-3 "…anti-static analysis mechanisms." RESILIENCE-4 "…anti-dynamic analysis techniques."
  - PRIVACY-1 "…minimizes access to sensitive data and resources." PRIVACY-2 "…prevents identification of the user." PRIVACY-3 "…is transparent about data collection and usage." PRIVACY-4 "…offers user control over their data."
- Android's own security-risk guidance pages are tagged with MASVS categories. For example, backup best practices is tagged "MASVS-CODE", and the backup-leaks page is tagged "MASVS-STORAGE". — [Android backup best practices](https://developer.android.com/privacy-and-security/risks/backup-best-practices)

### Inferences
- A patient portal stores and displays PHI, so **MAS-L2 + MAS-P is the appropriate verification target**. MAS-R is justified only in part. The app has little proprietary business logic to protect, but rooted or hooked devices make session theft and PHI leaks easier. Low-cost R-controls are therefore worthwhile: Play Integrity checked on the server and a RASP/root signal. Heavy obfuscation and anti-debugging are not.
- MASVS-NETWORK-2 says pinning applies only to endpoints "under the developer's control". On that reading, pinning to Supabase's shared `*.supabase.co` certificates, which Supabase manages, is not strictly required by MASVS. That supports making pinning a "later or optional" item (see section 4).

#### Prioritized control list (synthesis, mapped to MASVS)

**MUST-HAVE before launch**

| # | Control | MASVS | Implementation (Expo/Supabase) |
|---|---|---|---|
| 1 | RLS enabled on every exposed table, with role-aware policies, and a review of every SECURITY DEFINER function and view | AUTH-1 (server side) | Postgres RLS; revoke EXECUTE from PUBLIC/anon/authenticated on definer functions; `set search_path=''`; `security_invoker` views; run Security Advisor (section 8) |
| 2 | No secret/service-role key or other secrets in the app bundle | STORAGE-1, CODE | Only the publishable (anon) key ships. Privileged operations run in Edge Functions. No secrets in `EXPO_PUBLIC_*` variables (section 10) |
| 3 | Tokens in Keystore-backed storage | STORAGE-1, CRYPTO-2 | `expo-secure-store` storage adapter for supabase-js, or Supabase's "LargeSecureStore" pattern (AES key in SecureStore, ciphertext in AsyncStorage) (section 2) |
| 4 | No PHI in AsyncStorage or plain files; encrypted local cache if offline is needed; wipe on logout | STORAGE-1/2 | `expo-sqlite` with `useSQLCipher: true` and a key in SecureStore; delete cached files and clear the query cache on logout |
| 5 | Android backup disabled or PHI excluded | STORAGE-2 | `android.allowBackup: false` in app.json, plus `dataExtractionRules` to cover device-to-device transfer through a config plugin |
| 6 | MFA available (TOTP), aal2 enforced for staff/admin, step-up for sensitive actions | AUTH-1, AUTH-3 | Supabase MFA TOTP (free); restrictive RLS policies checking `auth.jwt()->>'aal'` |
| 7 | Strong password policy, email confirmation, OTP expiry ≤1 h, CAPTCHA, custom SMTP | AUTH-1 | Supabase Auth settings; leaked-password protection needs the Pro plan |
| 8 | Biometric/PIN app lock that guards a key, plus an inactivity lock | AUTH-2 | `expo-secure-store` `requireAuthentication: true` combined with `expo-local-authentication` (`biometricsSecurityLevel: 'strong'`); AppState timer |
| 9 | TLS only, cleartext disabled | NETWORK-1 | `expo-build-properties` `android.usesCleartextTraffic: false` (already the default on API 28+) |
| 10 | Screenshots and recents thumbnails blocked on PHI screens | PLATFORM-3, STORAGE-2 | `expo-screen-capture` `usePreventScreenCapture()` (Android FLAG_SECURE); iOS later: `enableAppSwitcherProtectionAsync` |
| 11 | Verified App Links; no auth tokens over custom schemes; prefer OTP codes over magic links | PLATFORM-1, AUTH-1 | `android.intentFilters` with `autoVerify: true` and assetlinks.json; Supabase email OTP code flow |
| 12 | Generic push text with no PHI; push access token enabled | STORAGE-2, PRIVACY-1 | Expo push "enhanced security" access token; payload holds only an opaque ID |
| 13 | Signed OTA updates | CODE-2, RESILIENCE-2 | EAS Update code signing (Production/Enterprise plan) |
| 14 | Private storage buckets, per-user policies, short-lived signed URLs | AUTH-1, STORAGE | `storage.objects` RLS; `createSignedUrl` with a short expiry |
| 15 | Audit trail of PHI access and changes | (backend) | Append-only audit table written by triggers or Edge Functions; pgaudit scoped by role |
| 16 | Dependency auditing and a static scan before launch | CODE-3 | `npm audit` / `npx expo-doctor` in CI; MobSF static scan of the release AAB/APK |
| 17 | R8 minification for native code | RESILIENCE-3 (light) | `expo-build-properties` `enableMinifyInReleaseBuilds: true` |
| 18 | Minimum OS version and a forced-update mechanism | CODE-1, CODE-2 | Set `minSdkVersion`; check a server-side min-version flag at launch |

**NICE-TO-HAVE / later**
- Play Integrity API standard requests verified server-side for login and sensitive operations (RESILIENCE-1/2). Start in monitor-only mode.
- RASP: freeRASP (Talsec) or jail-monkey for root, hook and emulator signals (RESILIENCE-1/4). Use them to warn or limit, not hard-block, at first.
- Certificate/public-key pinning with `react-native-ssl-public-key-pinning` (NETWORK-2). Only worth it with a custom domain you control and a backup-pin plan.
- Passkeys (Supabase passkeys are beta/experimental as of Dec 2026).
- Phone MFA (a paid add-on of $75/month).
- Supabase Pro session controls: time-box, inactivity timeout, single session.
- Malware scanning of uploads through an external ClamAV service with a quarantine bucket.
- A professional MASTG-based pentest (L2 + P) once features stabilize.

### Gaps
- I couldn't retrieve the primary OWASP MAS profiles page or the per-test profile mappings. The URL redirected and then returned 404. The L2-for-health-apps example therefore comes from secondary sources.
- No primary source found that states MASTG "event-bound vs crypto-bound" biometric guidance verbatim. See section 3; that guidance is background knowledge.

---

## 2. Secure on-device storage: tokens, PHI cache, downloaded documents, backups

### Takeaway
Store auth tokens in `expo-secure-store`, which on Android encrypts SharedPreferences with a Keystore key. A full Supabase session can be too large for SecureStore. In that case use Supabase's documented pattern: an AES-256 key in SecureStore and the encrypted session in AsyncStorage. Never put PHI in plain AsyncStorage, the plain SQLite kv-store, or plain files. Disable Android backup (`android.allowBackup: false`), and also handle device-to-device transfer, which `allowBackup=false` does not block on Android 12+.

### Cited Findings
- **expo-secure-store on Android:** values are kept in `SharedPreferences` and "encrypted with Android's Keystore system". Data isn't kept across uninstall because the Keystore entries are deleted. — [Expo SecureStore](https://docs.expo.dev/versions/latest/sdk/securestore/)
- **Size:** Expo enforces no limit, but "Historically, some iOS releases refused values above roughly 2048 bytes", so handle native errors when storing large strings. No Android limit is stated. — [Expo SecureStore](https://docs.expo.dev/versions/latest/sdk/securestore/)
- **Backup interaction:** Auto Backup can't restore SecureStore entries in usable form, because "it's impossible to decrypt them after restoring the backup". With no custom backup configuration, the library sets Auto Backup to ignore its data automatically. With a custom configuration, you must exclude the `SecureStore` path under the `sharedpref` domain and set the plugin option `configureAndroidBackup: false`. — [Expo SecureStore](https://docs.expo.dev/versions/latest/sdk/securestore/)
- **Supabase guidance for encrypted sessions in Expo:** "If you want to encrypt the user's session information, use `aes-js` and store the encryption key in Expo SecureStore… This key is stored inside Expo's SecureStore, while the value is encrypted and placed inside AsyncStorage." The key is "a new 256-bit encryption key" from `react-native-get-random-values`, and `aes-js` is "a JavaScript-only implementation of the AES encryption algorithm in CTR mode." — [Supabase: Expo social sign-in quickstart](https://supabase.com/docs/guides/auth/quickstarts/with-expo-react-native-social-sign-in)
- Supabase's basic Expo tutorial stores the session in **plain AsyncStorage** "because it needs no setup beyond the install". Encrypted storage is only an optional pointer to another guide. — [Supabase Expo tutorial](https://supabase.com/docs/guides/getting-started/tutorials/with-expo-react-native)
- **Encrypted local database:** `expo-sqlite` supports SQLCipher on Android, iOS and macOS through the config plugin option `useSQLCipher` (default `false`). Set the key with `PRAGMA key = '...'` right after opening the database. **Warning:** "If the app binary does not include SQLCipher, `PRAGMA key` has no effect and does not throw an error." The database is then unencrypted, so check `PRAGMA cipher_version` first. SQLCipher doesn't work in Expo Go. The docs don't say the `expo-sqlite/kv-store` AsyncStorage-compatible store is encrypted. — [Expo SQLite](https://docs.expo.dev/versions/latest/sdk/sqlite/)
- **Android backup config in Expo:** `android.allowBackup` "Defaults to the Android default, which is `true`". Setting it to `false` disables all backup and restore for the app. — [Expo app config](https://docs.expo.dev/versions/latest/config/app/)
- On Android 12+, `allowBackup=false` blocks cloud and ADB backups but **still permits device-to-device migrations**. Use the `dataExtractionRules` attribute to control the scope. — [Android backup-leaks (MASVS-STORAGE)](https://developer.android.com/privacy-and-security/risks/backup-leaks?hl=id) (via search summary)
- Android guidance: for Android 12+ use `android:dataExtractionRules="@xml/backup_rules_extraction"`. "If the `<device-transfer>` attribute is not set, all the application data will be transferred during a D2D migration." Also supply `android:fullBackupContent` rules for Android 11 and lower. If sensitive data can't be excluded, require end-to-end encryption (`disableIfNoEncryptionCapabilities="true"` on Android 12+). — [Android backup best practices](https://developer.android.com/privacy-and-security/risks/backup-best-practices)
- No official Expo app.json key exists for `dataExtractionRules`. Third-party SDK docs show a custom config plugin (`withAndroidManifest`) with `tools:replace` to set or override `android:dataExtractionRules` and `android:allowBackup` when a dependency's manifest conflicts. — [AppsFlyer RN Expo docs](https://unpkg.com/react-native-appsflyer@6.18.0/Docs/RN_ExpoInstallation.md)

### Inferences
- **Recommended token storage:** use the LargeSecureStore pattern from Supabase docs, or a direct SecureStore adapter if the session JSON reliably fits. Session JSON often exceeds about 2 KB because of the user object and metadata, which is presumably why Supabase documents the split pattern. The AES-CTR used there (aes-js) has no integrity check. That is acceptable for confidentiality at rest because the key never leaves Keystore-backed storage, but AES-GCM through a native crypto library would be stronger. I didn't verify which native library to use.
- **PHI cache policy:**
  - Default to no persistent PHI cache: keep data in memory only, for example a React Query cache that is **not** persisted.
  - If offline access is required, use `expo-sqlite` with SQLCipher. Generate a random key, store it in SecureStore, and assert `PRAGMA cipher_version` at startup.
  - For downloaded documents (PDF results, letters), write to the app-private cache directory (`expo-file-system` cache/document directories are app-sandboxed), open them in-app, and delete them after viewing and on logout. Never write them to shared/external storage or Downloads.
  - Don't open PHI PDFs with external apps through intents unless the user explicitly exports.
- **Logout routine (must-have):**
  1. `supabase.auth.signOut()`.
  2. `SecureStore.deleteItemAsync` for every key.
  3. Drop or delete the SQLCipher database.
  4. Delete the cache and document directories the app wrote.
  5. Clear in-memory query caches.
  6. Unregister the push token server-side.
- **Backup:** set `"android": { "allowBackup": false }` in app.json, and add a small config plugin that writes `data_extraction_rules.xml` excluding everything from both `<cloud-backup>` and `<device-transfer>`. That closes the D2D gap on Android 12+. Re-check the merged manifest after adding SDKs that declare their own backup attributes.
- **AsyncStorage acceptable uses:** non-sensitive UI preferences only (theme, onboarding-seen flags). Never tokens, user identifiers tied to diagnoses, appointment details, or messages.

### Gaps
- The Expo docs don't say whether expo-secure-store on Android uses EncryptedSharedPreferences or its own Keystore-AES scheme, or whether keys are StrongBox-backed.
- I didn't find official Expo documentation for an encrypted file-storage API. Expo has no built-in file encryption, and I didn't confirm a maintained, New-Architecture-compatible file encryption library.

---

## 3. Authentication: Supabase MFA, AAL2/RLS, passkeys, OTP/magic links, passwords, sessions, biometric lock, inactivity, re-auth

### Takeaway
Supabase supports **TOTP MFA (free)** and **phone MFA (paid add-on)**. Enforce MFA with **restrictive RLS policies** on the `aal` JWT claim. Passkeys reached **beta/experimental** in May 2026, with no documented React Native support, so treat them as "later". Leaked-password protection and session time-box/inactivity controls require **Supabase Pro**. For the app lock, tie biometrics to a Keystore-protected secret (`expo-secure-store` with `requireAuthentication`). A UI-only `authenticateAsync()` gate can be bypassed.

### Cited Findings
**MFA factors and cost**
- Supported factors: TOTP (app authenticator) and phone (SMS code). WebAuthn/passkeys are not listed as an MFA factor. — [Supabase MFA](https://supabase.com/docs/guides/auth/auth-mfa)
- TOTP MFA is free and enabled on all projects by default. — [Supabase TOTP MFA](https://supabase.com/docs/guides/auth/auth-mfa/totp) (via search summary)
- Phone MFA ("Advanced MFA Phone") costs **$75/month for the first project ($0.1027/h) and $10/month for each additional project**, on Pro and Team plans. SMS/WhatsApp message fees from the provider (Twilio etc.) are extra. — [Supabase Advanced MFA Phone usage](https://supabase.com/docs/guides/platform/manage-your-usage/advanced-mfa-phone)

**AAL and RLS**
- `aal1` = conventional sign-in (password, magic link, OTP, phone, social). `aal2` = a second factor has also been verified. The level is stored in the JWT `aal` claim, and a missing claim is treated as aal1. After a factor is unenrolled, the downgrade only applies after a refresh; call `refreshSession()` to make it immediate. — [Supabase MFA](https://supabase.com/docs/guides/auth/auth-mfa)
- Enforcement patterns, all of which must be `as restrictive`:
  - All users: `using ((select auth.jwt()->>'aal') = 'aal2')`.
  - Opted-in users only: check `auth.mfa_factors` for verified factors (`when count(id) > 0 then array['aal2']`, with `where ((select auth.uid()) = user_id) and status = 'verified'`).
  - New users only: a `created_at` cutoff.

  The `amr` claim records authentication methods with timestamps and can be read in RLS, for example `jsonb_path_query((select auth.jwt()), '$.amr[0]')`. — [Supabase MFA](https://supabase.com/docs/guides/auth/auth-mfa)
- MFA challenge/verify is rate-limited to **15 requests per minute per IP** (bursts up to 30). — [Supabase going-into-prod](https://supabase.com/docs/guides/deployment/going-into-prod)

**Passkeys**
- "Passkeys for Supabase Auth (Beta)" was announced in a changelog entry dated **May 28, 2026**. — [Supabase changelog](https://supabase.com/changelog/46458-passkeys-for-supabase-auth-beta) (via search summary)
- The docs call passkeys **experimental**: "The API may change without notice". JS requires `experimental: { passkey: true }`. SDK minimums: `@supabase/supabase-js` v2.105.0+, `supabase_flutter` v2.15.0+, `supabase-swift` v2.48.0+. The JS examples use browser WebAuthn, and a lower-level API lets you run the ceremony "using a native WebAuthn library". React Native/Expo support isn't documented, and neither is passkey use as an MFA factor or an aal2 result. — [Supabase passkeys](https://supabase.com/docs/guides/auth/passkeys)

**Magic links, OTP, passwords**
- Email scanners can consume single-use links. Consider a custom domain that redirects to the magic link, and disable link tracking in custom SMTP. Set OTP expiry to **3600 s or lower**; the same setting covers confirmation, recovery, email change and invite links. For more entropy, increase OTP length. Enable email confirmation. Remove test phone numbers. — [Supabase going-into-prod](https://supabase.com/docs/guides/deployment/going-into-prod); [Supabase production security checklist](https://supabase.com/docs/guides/security/production-checklist)
- Default auth rate limits:
  - Email-sending endpoints: **2 emails/h** unless custom SMTP is set.
  - OTP/magic link: 1 per 60 s.
  - `/verify`: 360/h per IP.
  - `/token` refresh: 1800/h per IP.
  - Anonymous sign-ins: 30/h per IP.

  CAPTCHA protects signup, sign-in and password reset. — [Supabase going-into-prod](https://supabase.com/docs/guides/deployment/going-into-prod)
- Password strength: "Anything less than 8 characters is not recommended". You can require digits, lowercase, uppercase and symbols, and Supabase recommends requiring all four. **Leaked password protection** (HaveIBeenPwned) "is available on the Pro Plan and above". You can require reauthentication before a password change (a session from the last 24 h counts as recent) and require the current password. — [Supabase password security](https://supabase.com/docs/guides/auth/password-security)

**Sessions**
- The default access-token (JWT) expiry is **1 hour**, and Supabase recommends keeping it. Values above 1 h are discouraged; values below 5 min are not recommended (clock skew, refresh load). — [Supabase sessions](https://supabase.com/docs/guides/auth/sessions)
- Refresh tokens never expire but are **single-use**, with a 10-second reuse interval that Supabase says not to change. Reusing a token outside the allowed exceptions terminates the session and revokes all its refresh tokens (reuse detection). — [Supabase sessions](https://supabase.com/docs/guides/auth/sessions)
- **Time-boxed sessions, inactivity timeout and single session per user are "only available on Pro Plans and up".** They are enforced at the next refresh, so the effective lifetime is the timeout plus the JWT expiry. — [Supabase sessions](https://supabase.com/docs/guides/auth/sessions)
- Organization-level MFA enforcement for the Supabase dashboard is available on Pro/Team/Enterprise, and owners should enable MFA on their own accounts. — [Supabase production security checklist](https://supabase.com/docs/guides/security/production-checklist)

**Biometrics**
- `expo-local-authentication` `authenticateAsync()` options:
  - `biometricsSecurityLevel` (Android; default `'weak'`). `'strong'` "allows only Android Class 3 biometrics".
  - `disableDeviceFallback` (default `false`).
  - `requireConfirmation` (Android).

  `getEnrolledLevelAsync()` returns NONE, SECRET, BIOMETRIC_WEAK or BIOMETRIC_STRONG. Without `NSFaceIDUsageDescription`, iOS falls back to the passcode. The docs don't describe the result as cryptographically bound. — [Expo LocalAuthentication](https://docs.expo.dev/versions/latest/sdk/local-authentication/)
- `expo-secure-store` `requireAuthentication: true`:
  - On Android, authentication is required for **all operations**.
  - Values "will become inaccessible if there are changes to the user's biometric settings", such as adding a fingerprint, and `getItemAsync` then resolves to `null`.
  - Prompts can fail (cancel, lockout), so wrap calls in try/catch.
  - Needs a real device.
  - `canUseBiometricAuthentication()` checks whether the device supports it.

  — [Expo SecureStore](https://docs.expo.dev/versions/latest/sdk/securestore/)

### Inferences
- **MFA policy for this app:**
  - Staff and admins: TOTP required. Enforce with a restrictive `aal2` policy on every staff-accessible table, and add a check on the user's role claim (section 8).
  - Patients: offer TOTP, enforced through the "opted-in users" pattern. Optionally require aal2 for highly sensitive tables such as results and messages, once usability is tested.
  - Phone MFA: skip at launch ($75/month plus SMS costs, and SMS is weaker against SIM-swap).
- **Step-up for sensitive actions (MASVS-AUTH-3):** changing email/password, viewing or downloading results, or sharing records. Require aal2 and check freshness through `amr` timestamps in RLS or in an Edge Function. Use Supabase's "require reauthentication" for password changes. Locally, also require a biometric prompt immediately before the action.
- **Prefer email OTP codes over magic links on mobile.** Typing a 6-digit code avoids:
  - email scanners consuming links;
  - custom-scheme deep-link interception, if the redirect goes to `myapp://`;
  - the user opening the link on a different device.

  If links are used, redirect only to a **verified Android App Link** (section 5). Use PKCE flow in supabase-js.
- **Biometric app lock: recommended pattern (AUTH-2):**
  1. After the first full login (password plus TOTP), store the refresh token, or the AES key that protects the session blob, in SecureStore with `requireAuthentication: true`.
  2. On cold start, or after the inactivity timeout, read it. Android shows the biometric/credential prompt, and only a successful prompt releases the key. The app then calls `setSession`/`refreshSession`.
  3. Use `expo-local-authentication` only for capability checks (`getEnrolledLevelAsync() === BIOMETRIC_STRONG`) and for an extra confirmation before sensitive actions. Never use it as the sole gate in front of tokens that are readable without authentication.
  4. Handle biometric enrollment changes. When a read returns `null`, force a full re-login, which is good security behaviour.

  A UI-only boolean gate can be bypassed by hooking the JS/native return value (Frida) on rooted devices. That inference comes from the MASVS-AUTH-2 wording "according to the platform best practices" plus general MASTG background; I didn't verify it verbatim.
- **Inactivity auto-lock:**
  - Client side: listen to `AppState`, record a timestamp when the app goes to background, and on return lock the app if more than N minutes have passed (for example 5 min in the background or 15 min idle in the foreground). Locking clears in-memory PHI and shows the lock screen.
  - Server side: use Supabase Pro's inactivity timeout and time-box (for example 12 h inactivity, 30-day max) so stolen refresh tokens expire. Without Pro, refresh tokens never expire on their own.
- **Supabase Pro is a practical security dependency.** It brings leaked-password checks, session time-box/inactivity controls and org MFA enforcement, and it is needed anyway for the 2-emails/hour limit, since custom SMTP is strongly recommended.

### Gaps
- Passkeys on React Native: no documented supabase-js native integration. It's unclear whether a passkey login yields aal2. This needs re-checking before adoption.
- I couldn't confirm whether expo-secure-store's `requireAuthentication` on Android uses a time-bound key or a per-operation CryptoObject.
- I didn't verify the CAPTCHA provider options for React Native (hCaptcha/Turnstile WebView components) or their New Architecture status.

---

## 4. Network: TLS, cleartext, certificate pinning trade-offs

### Takeaway
Cleartext is already off by default for release builds on Android 9+. Set it explicitly with `expo-build-properties`. Certificate pinning is possible with `react-native-ssl-public-key-pinning` (OkHttp CertificatePinner/TrustKit; covers fetch/axios). Pinning Supabase's managed domain risks outages, and MASVS-NETWORK-2 only requires pinning for endpoints you control. Make it a later item, tied to a custom domain and a backup-pin plan.

### Cited Findings
- `expo-build-properties` `android.usesCleartextTraffic`: default `true` on Android 8 and below, `false` on Android 9 and above. — [Expo BuildProperties](https://docs.expo.dev/versions/latest/sdk/build-properties/)
- **react-native-ssl-public-key-pinning:**
  - Pins the base64 SHA-256 of the certificate's SPKI, using OkHttp CertificatePinner on Android and TrustKit on iOS.
  - "No native configuration needed"; install with `npx expo install`, then make a dev or production build (not Expo Go).
  - API: `initializeSslPinning`, `disableSslPinning`, `addSslPinningErrorListener`, `isSslPinningAvailable`. Options: `includeSubdomains`, `publicKeyHashes`, `expirationDate`.
  - "At least two pins are needed per domain on iOS". Keep a backup pin. `expirationDate` disables pinning after a date, which helps apps that miss pin updates.
  - Covers fetch/XMLHttpRequest, so axios is covered, but "native libraries that implement their own methods of performing network requests would not be affected".
  - On iOS dev builds, the expo-dev-client network inspector interferes and must be disabled through `expo-build-properties` (`ios.networkInspector`); it is "automatically disabled on production builds". Test with deliberately wrong hashes.

  — [react-native-ssl-public-key-pinning README](https://github.com/frw/react-native-ssl-public-key-pinning); [Expo BuildProperties](https://docs.expo.dev/versions/latest/sdk/build-properties/)
- MASVS-NETWORK-2: "The app performs identity pinning for all remote endpoints under the developer's control." — [OWASP_MASVS.yaml](https://raw.githubusercontent.com/OWASP/owasp-masvs/master/OWASP_MASVS.yaml)
- Supabase recommends enabling database **SSL Enforcement** and **Network Restrictions**. These protect direct Postgres connections, not the mobile HTTPS API. — [Supabase production security checklist](https://supabase.com/docs/guides/security/production-checklist)

### Inferences
- **Must-have:**
  - HTTPS-only endpoints and no `http://` URLs anywhere.
  - `usesCleartextTraffic: false` set explicitly in `expo-build-properties`. Debug builds legitimately need cleartext to reach Metro, so confirm the release manifest doesn't inherit it.
  - Never disable TLS validation.
  - Don't pass tokens in URLs.
- **Pinning trade-off:**
  - Supabase serves `*.supabase.co` with certificates it manages and can rotate. A rotation with an unexpected key would break every installed app's API access. Because the pin list is passed in from JS (`initializeSslPinning`), an EAS Update could in principle ship new pins, as long as the update server (`u.expo.dev`) is not itself pinned. Treat that as a recovery path, not a plan.
  - If pinning is adopted later: use a Supabase **custom domain**, pin the intermediate or root CA SPKI plus a backup, set `expirationDate`, monitor `addSslPinningErrorListener` events, and check that EAS Update and Expo push endpoints are excluded from pinning.
  - Value for a small practice: moderate. It mainly defends against users who install a rogue CA, or against corporate MITM.
- The library's README doesn't state New Architecture compatibility. Verify on React Native Directory before adopting it.

### Gaps
- I couldn't confirm the latest version, release date or New Architecture status of react-native-ssl-public-key-pinning (npm returned 403; the README doesn't mention it).
- I couldn't find Supabase documentation on its TLS certificate authorities or rotation policy, which is relevant to pin choice.
- I found no Expo-native way to supply a full Android `network_security_config.xml` (pin-set or trust-anchor overrides) other than writing a custom config plugin.

---

## 5. Platform: screenshots, app switcher, deep links / intents, WebViews

### Takeaway
Use `expo-screen-capture` (`usePreventScreenCapture`) on PHI screens, or app-wide. On Android this sets FLAG_SECURE, which also blanks the recents thumbnail. For iOS later, use `enableAppSwitcherProtectionAsync`. Use verified App Links (`autoVerify: true`) for any auth or email link. Avoid WebViews for PHI, or lock them down.

### Cited Findings
- `preventScreenCaptureAsync()` / `usePreventScreenCapture(key)`: on Android, "app switcher protection is automatically provided by `preventScreenCaptureAsync()` using the FLAG_SECURE window flag… shows a blank screen in the recent apps preview." On iOS it blocks recordings (iOS 11+) and screenshots (iOS 13+). iOS app-switcher protection is a separate call, `enableAppSwitcherProtectionAsync(blurIntensity)`, which blurs the view in the switcher, in the background and during interruptions. The screenshot listener only fires in the foreground; on Android 13 and lower it needs `READ_MEDIA_IMAGES`. — [Expo ScreenCapture](https://docs.expo.dev/versions/latest/sdk/screen-capture/)
- App Links: `android.intentFilters` with `autoVerify: true` "and then configure your server to serve a JSON file verifying that you own the domain". iOS uses `ios.associatedDomains` (`applinks:<domain>`). `android.blockedPermissions` removes permissions that native packages merge into the manifest. — [Expo app config](https://docs.expo.dev/versions/latest/config/app/)
- Play Integrity's optional `appAccessRiskVerdict` detects apps "that could be used to capture the screen, display overlays, or control the device (for example, by misusing the accessibility permission)". — [Play Integrity overview](https://developer.android.com/google/play/integrity/overview)
- freeRASP detects screen control by accessibility services and overlay windows from other apps on Android. — [freeRASP React Native](https://github.com/talsec/Free-RASP-ReactNative)
- MASVS-PLATFORM-1/2/3: IPC, WebViews and the UI must be used securely. — [OWASP_MASVS.yaml](https://raw.githubusercontent.com/OWASP/owasp-masvs/master/OWASP_MASVS.yaml)

### Inferences
- **Must-have:**
  - Apply screen-capture prevention app-wide from the root layout (`app/_layout.tsx`), since almost every screen of a patient portal shows PHI. If marketing or support needs screenshots of public screens, scope it with a keyed hook per route group, for example `(authed)/_layout.tsx`.
  - Tell users in-app why screenshots are blocked.
- **Deep links:**
  - Expo Router makes every route deep-linkable. Treat deep-link parameters as untrusted (CODE-4), require an authenticated session before rendering any route in the authed group, and never accept tokens or IDs that grant access purely from a URL.
  - Custom schemes (`myapp://`) can be claimed by any app on Android, so auth callbacks (OAuth/PKCE, email links) should use https App Links with `autoVerify`, with `assetlinks.json` hosted on the practice's domain.
  - Use `android.blockedPermissions` to strip unneeded permissions that libraries add (PRIVACY-1).
- **WebViews:**
  - Avoid rendering PHI in `react-native-webview`. If one is needed (for example a third-party form or payment page), load only https allow-listed origins, disable JS bridges unless needed, never inject tokens into the page, and keep `allowFileAccess` off.
  - Prefer the system browser (`expo-web-browser`, Custom Tabs) for external content.

### Gaps
- No Expo or Android primary source was fetched specifically on WebView hardening or on FLAG_SECURE limits (for example, it doesn't stop a camera pointed at the screen, and some OEM screen readers may still capture content). This is general knowledge, not verified here.

---

## 6. Resilience: root/emulator detection, Play Integrity, obfuscation; value vs cost

### Takeaway
For a small practice, the best-value resilience control is **Play Integrity API standard requests verified on the server** (an Edge Function) at login and before sensitive operations, starting in monitor-only mode. Client-side RASP (freeRASP, jail-monkey) is cheap to add but bypassable; use it to warn or restrict, not as a security boundary. Hermes bytecode is not obfuscation (MobSF decompiles it). R8 only obfuscates native Java/Kotlin. Heavy commercial obfuscation isn't worth the cost here.

### Cited Findings
- **Play Integrity:**
  - Verdicts: `appIntegrity` (unmodified Play-recognized binary), `accountDetails` (installed via Play), and `deviceIntegrity` (`MEETS_BASIC/DEVICE/STRONG_INTEGRITY`; STRONG needs hardware-backed signals and a recent patch).
  - Optional verdicts: `appAccessRiskVerdict`, `playProtectVerdict`, `recentDeviceActivity`, and `deviceRecall` (beta).
  - Default quota: **10,000 requests/day** across all installs, which can be raised.
  - Standard requests: a few hundred ms, with replay mitigation by Google, using `requestHash` content binding.
  - Classic requests: seconds, use a `nonce`, and should be infrequent.
  - Google's advice: don't cache verdicts; use tiered enforcement (Allow / Allow with limits / CAPTCHA / Deny); gather telemetry before enforcing; plan for outages. Data in `requestHash`/`nonce` is visible to Google, so hash it.

  — [Play Integrity overview](https://developer.android.com/google/play/integrity/overview)
- **freeRASP (Talsec):**
  - Detects root/jailbreak (Magisk, KernelSU, Shamiko, HideMyApplist…), unlocked bootloaders, hooking (Frida, LSPosed), automation (Appium), overlays and accessibility screen control, untrusted install sources, emulators, tampering and VPNs.
  - Freemium under a "fair usage policy that imposes some limitations on the free usage" (limits not stated on the page). The free tier includes a weekly Security Report. The commercial tier adds AppiCrypt backend app-integrity verification.

  — [freeRASP React Native GitHub](https://github.com/talsec/Free-RASP-ReactNative). Vendor-authored: Talsec sells the paid tier.
- freeRASP has an Expo config plugin (`freerasp-react-native/app.plugin.js`, Android `minSdkVersion` ≥ 23) that needs no ejecting. The npm package was at v5.1.1 on unpkg. I didn't find an explicit New Architecture statement. — [Talsec freeRASP Expo docs](https://docs.talsec.app/freerasp/integration/react-native/expo); [unpkg freerasp-react-native 5.1.1](https://unpkg.com/freerasp-react-native@5.1.1/README.md) (via search summary)
- **jail-monkey:**
  - v3.0.0 (April 28, 2026) added New Architecture support "with backward compatibility".
  - Snyk rates its maintenance as healthy.
  - The maintainer notes "I don't have the devices to test anymore", so testing relies on PR submitters.

  — [jail-monkey GitHub](https://github.com/GantMan/jail-monkey); [OneUptime 2026 article](https://oneuptime.com/blog/post/2026-01-15-react-native-jailbreak-root-detection/view); [jail-monkey npm](https://npmjs.com/package/jail-monkey); [Snyk advisor](https://snyk.io/advisor/npm-package/jail-monkey) (via search summary)
- `@malaa-tech/root-jailbreak-detection-expo` is a **third-party** (not Expo-official) Expo module built on RootBeer for Android. The last activity found was October 2024, so its maintenance is unconfirmed. — [Socket: @malaa-tech/root-jailbreak-detection-expo](https://socket.dev/npm/package/@malaa-tech/root-jailbreak-detection-expo) (via search summary)
- `expo-build-properties` `enableMinifyInReleaseBuilds`: "Enable R8 in release builds to obfuscate Java code and reduce app size". `enableShrinkResourcesInReleaseBuilds` removes unused resources, and `extraProguardRules` adds keep rules. — [Expo BuildProperties](https://docs.expo.dev/versions/latest/sdk/build-properties/)
- MobSF static analysis handles "hybrid-app JavaScript/TypeScript code, including Hermes bytecode". — [MobSF GitHub](https://github.com/MobSF/Mobile-Security-Framework-MobSF)

### Inferences
- **Hermes bytecode is not a meaningful obfuscation layer.** Standard tools (MobSF) analyze it. Assume attackers can read the JS logic, which is one more reason no secrets belong in the bundle and all authorization belongs in RLS or Edge Functions.
- **Recommended tiering for a small practice:**
  1. Launch: R8 minify on.
  2. Phase 2: Play Integrity standard requests. Call them from the app before login and before PHI downloads, send the token to a Supabase Edge Function, and decode it server-side through Google's API. Log verdicts for a few weeks, then enforce: require `PLAY_RECOGNIZED` plus `MEETS_DEVICE_INTEGRITY` for staff, and warn patients. Google's own docs warn against relying only on the highest tiers.
  3. Optional: freeRASP or jail-monkey for local warnings, such as "this device appears rooted; PHI may be at risk", and to block screen-overlay attacks during login.
- **Value vs cost:** client-only root detection is bypassable (Shamiko and HideMyApplist exist precisely to hide root). Play Integrity's hardware-backed attestation, checked server-side, is much harder to fake and costs nothing within quota. Commercial RASP/obfuscation (Guardsquare DexGuard/iXGuard, Talsec paid, Promon) is probably not cost-justified for a patient portal whose main asset is server-side PHI protected by RLS.
- Play Integrity needs a native module. Options include community React Native wrappers or an Expo module (see Gaps).

### Gaps
- I didn't verify which React Native/Expo Play Integrity library is current, maintained and New-Architecture compatible. Expo may ship an app-integrity module, but that is unconfirmed.
- The freeRASP fair-usage limits, the data it sends to Talsec servers, and its New Architecture status weren't stated on the fetched pages. This matters for a privacy review.

---

## 7. Push notifications: no PHI in payloads

### Takeaway
Notification content passes through Expo's push service and then FCM/APNs, and the Expo docs don't say whether contents are stored. Send only generic text ("You have a new message in NashNeuroSpine") plus an opaque ID, and fetch the details in-app after authentication. Enable Expo's push access token so leaked push tokens can't be used to spam or phish users.

### Cited Findings
- Without push security, the Expo Push Token and message content are all that's needed to send. "If the tokens are leaked, a malicious user would be able to impersonate your server and send their message to your users". Enabling the access token in the dashboard makes unauthenticated requests fail with `UNAUTHORIZED`; with `expo-server-sdk-node` v3.6.0+, pass `accessToken`. — [Expo: sending notifications](https://docs.expo.dev/push-notifications/sending-notifications/)
- Your server sends the token and message fields (title, body, data) to Expo's API. "Expo also handles sending push notifications off to FCM and APNs". Push receipts are "cleared after 24 hours". The page doesn't say whether message contents are stored. Payloads are limited to about 4 KiB. — [Expo: sending notifications](https://docs.expo.dev/push-notifications/sending-notifications/)

### Inferences
- **Must-have:**
  - Payload title and body are generic. The `data` field holds only `{ type: 'message', id: '<uuid>' }`, with no names, diagnoses, appointment types, provider names or clinic department.
  - When the notification is tapped, the app unlocks (biometric) and fetches the item under RLS.
  - Send pushes only from an Edge Function or server, with the Expo access token stored as a server secret.
  - Store Expo push tokens in a table with RLS so a user can only write their own token. Delete the token on logout.
- Android lock-screen visibility: generic text also avoids exposing PHI on the lock screen. Optionally set notification channels with private lock-screen visibility. I didn't verify the Expo API for that.
- Direct FCM (bypassing Expo push) removes one intermediary but adds work. The generic-payload approach makes the intermediary question largely moot.

### Gaps
- No Expo statement found on retention of notification contents, or on a data processing agreement for the push service. Relevant for the compliance researchers.

---

## 8. Backend (Supabase): RLS multi-role patterns, SECURITY DEFINER pitfalls, storage, keys, audit logging, Advisor, rate limiting, CAPTCHA, Edge Functions, malware scanning

### Takeaway
Enable RLS on every table in exposed schemas, with role-aware policies driven by a **custom access token hook** (role claim) plus `authorize()`-style helper functions. Lock down every SECURITY DEFINER function and view: Postgres grants EXECUTE to PUBLIC by default, and views bypass RLS unless `security_invoker`. Keep files in **private buckets** with per-user `storage.objects` policies and **short-lived signed URLs**. Never ship secret keys. Audit with an append-only table plus role-scoped pgaudit. Supabase has no built-in malware scanning.

### Cited Findings
**RLS and roles**
- Without RLS and reasonable policies, "any client with your publishable key can read and change the data". Enable RLS on replicated tables too. **RLS doesn't filter Postgres Changes `DELETE` events**; use Broadcast with Realtime Authorization for sensitive change events. — [Supabase production security checklist](https://supabase.com/docs/guides/security/production-checklist)
- RBAC pattern:
  - `user_roles` and `role_permissions` tables, with RLS enabled and no policies for anon/authenticated.
  - A `custom_access_token_hook` (stable plpgsql) writes a `user_role` JWT claim.
  - `authorize(permission)` is `stable security definer set search_path = ''` and reads `auth.jwt()->>'user_role'`. Policies call `(SELECT authorize('channels.delete'))`.
  - Grant `supabase_auth_admin` access to the hook and tables; revoke execute and table privileges from `authenticated`, `anon` and `public`.
  - Clients must decode the access token to read the claim.

  — [Supabase RBAC with custom claims](https://supabase.com/docs/guides/database/postgres/custom-claims-and-role-based-access-control-rbac)

**SECURITY DEFINER and views**
- SECURITY DEFINER functions owned by `postgres` bypass RLS. Postgres grants EXECUTE to PUBLIC on CREATE FUNCTION by default. Views are security definer by default and bypass RLS; materialized views don't support RLS.
- Supabase Advisor lints: **0010 security_definer_view**, and **0028/0029** (added April 2026, WARN) for definer functions executable by anon or authenticated.
- Remediation: revoke EXECUTE from PUBLIC, anon and authenticated (all three); grant to service_role or move to an unexposed schema; pin `search_path`; use `security_invoker` views (Postgres 15+).
- The Advisor checks structure, not policy correctness.

  — [GuardLayer: public can execute SECURITY DEFINER](https://www.guardlayer.io/blog/supabase-public-can-execute-security-definer-function); [GuardLayer: security definer view](https://www.guardlayer.io/blog/supabase-security-definer-view); [DEV: 3 Supabase incidents, one root cause](https://dev.to/michelfaure/3-supabase-security-incidents-one-shared-root-cause-security-definer-inherits-execute-to-public-coa); [Supabase Advisors](https://supabase.com/docs/guides/observability/advisors.md); [Supabase RLS](https://supabase.com/docs/guides/database/postgres/row-level-security) (via search summary; GuardLayer and DEV are third-party, a security vendor and a blog)
- The Security Advisor can be run at any time; also do a threat review against the OWASP Top 10. — [Supabase production security checklist](https://supabase.com/docs/guides/security/production-checklist)

**Storage**
- Storage denies all operations until a `storage.objects` policy allows them.
  - Per-user upload: `(storage.foldername(name))[1] = (select auth.jwt()->>'sub')`.
  - Per-user read: `(select auth.jwt()->>'sub') = owner_id`.
- Buckets are private by default. A **public bucket serves files to anyone with the path, without policy checks**.
- **Signed URLs:** policies are checked when the URL is created; after that the URL works without checks until it expires.
- Requests with a **secret key skip every policy**, so use it only on servers you control.
- A policy that lets any signed-in user upload anywhere in a bucket breaks per-user isolation.

  — [Supabase Storage access control](https://supabase.com/docs/guides/storage/security/access-control)

**Audit logging (pgaudit)**
- Enable through Extensions. Modes: session, role (`alter role "x" set pgaudit.log to 'write'`), global (with a warning about volume) and object-level (through `pgaudit.role`).
- Logs appear under Logs → Postgres, filtered by `AUDIT`.
- Settings apply at role level only. `pgaudit.log_parameter` is unsupported. Use `pgaudit.log_rows` only if "absolutely certain" (it can capture sensitive data).
- Example: log writes from PostgREST by setting `pgaudit.log='write'` on `authenticator`.

  — [Supabase PGAudit](https://supabase.com/docs/guides/database/extensions/pgaudit)

**Rate limits, CAPTCHA, SMTP** (see section 3 for numbers)
- CAPTCHA protects signup, sign-in and password reset. Custom SMTP lifts the 2-email/hour limit. — [Supabase going-into-prod](https://supabase.com/docs/guides/deployment/going-into-prod)

**Malware scanning**
- Supabase Storage doesn't scan file contents. A community answer says ClamAV can't run inside Edge Functions and suggests an external Linux scanning server. — [AnswerOverflow community thread](https://www.answeroverflow.com/m/1400608599172055040) (unofficial)
- Recommended pattern: accept the upload, mark it pending, scan asynchronously, and expose it only after a pass, using a quarantine bucket. — [Encore: file upload malware scanning](https://encore.dev/articles/file-upload-malware-scanning)
- Google's reference architecture runs ClamAV on Cloud Run, triggered by upload events, with clean and quarantine buckets, and keeps signatures updated. — [Google Cloud: automate malware scanning](https://docs.cloud.google.com/architecture/automate-malware-scanning-for-documents-uploaded-to-cloud-storage)

### Inferences
- **Multi-role model (patient, staff, admin):**
  1. Put roles in a `user_roles` table and inject them as a claim through the custom access token hook. Role changes take effect only after a token refresh (within 1 h by default), so revoking staff access should also sign out their sessions server-side.
  2. Patient policies: `patient_id = (select auth.uid())`, through a mapping table if the patient record ID differs from the auth ID.
  3. Staff policies: `authorize('appointments.read')` combined with a restrictive `aal2` policy. Optionally scope by clinic or assignment table rather than giving all staff all patients (minimum necessary).
  4. Admin: same as staff plus management permissions. Run user/role administration only through Edge Functions using the secret key.
  5. Write separate policies per operation (select, insert, update, delete), and always include a `WITH CHECK` on insert and update so users can't re-parent rows to another patient.
  6. Wrap `auth.uid()` and `auth.jwt()` in `(select …)`, as Supabase's examples do (an initplan performance pattern).
- **SECURITY DEFINER checklist:** every definer function gets `set search_path = ''`, fully-qualified names, internal `auth.uid()` checks, and an explicit `revoke execute … from public, anon, authenticated` (re-granting only where intended). Every view gets `with (security_invoker = true)`. Run the Security Advisor in CI or before each release; clear all 0010, 0028 and 0029 findings plus "RLS disabled" findings.
- **Storage for documents (lab results, referral letters, uploaded images):**
  - Private bucket with path layout `{patient_uuid}/{doc_uuid}.pdf`.
  - Patients read only their own folder; staff read through `authorize()`.
  - Signed URLs with **short expiry (for example 60–300 s)**, generated on demand, never persisted, never logged. Anyone holding the URL can download until it expires.
  - Consider Edge Function-mediated downloads for the most sensitive documents.
  - Uploads from patients go to a `quarantine` bucket. A scanner (ClamAV on a small VM, Cloud Run, or a managed scanning API) moves clean files to the real bucket and updates a `status` column. Also restrict MIME types and sizes through bucket settings.
- **Audit logging (must-have for PHI):**
  - Create an `audit.events` table in an unexposed schema. Write to it from `AFTER INSERT/UPDATE/DELETE` triggers (actor `auth.uid()`, role, table, row ID, action, timestamp, changed column names, not PHI values). Write PHI *read* events from Edge Functions or RPCs that serve sensitive data, since Postgres has no SELECT triggers.
  - Make it append-only: revoke UPDATE, DELETE and TRUNCATE from all API roles, and add no RLS policies for anon/authenticated.
  - Add pgaudit scoped to `authenticator` (`write`) and to admin roles for DDL and role changes.
  - Export logs periodically, since log retention per plan wasn't documented on the fetched page.
- **Edge Functions for privileged operations:**
  - Inviting or creating staff, changing roles, sending push notifications, verifying Play Integrity tokens, generating signed URLs with extra checks, and integrations with the practice's PM/EHR system.
  - The secret key lives only in Edge Function secrets.
  - Validate the caller's JWT and role inside the function, and validate all input (CODE-4).
  - Add per-user rate limiting for expensive operations, for example a counter table or an external store. Supabase's built-in limits cover Auth endpoints only.
- **Other must-haves:**
  - Dashboard: SSL enforcement on, network restrictions on, org MFA enforced, two or more owners.
  - Auth: CAPTCHA on, email confirmation on, custom SMTP, test phone numbers removed.
  - Realtime: Broadcast with authorization for sensitive channels, not Postgres Changes, if used for messaging.

### Gaps
- Supabase log retention periods per plan for Postgres/pgaudit logs weren't on the fetched page.
- I didn't find an official Supabase guide for append-only audit tables (the trigger pattern above is general Postgres practice). The `supa_audit` extension wasn't researched.
- I didn't find official Supabase guidance on per-endpoint rate limiting for PostgREST or RPC (beyond Auth limits).
- The Supabase API key model (publishable vs secret keys replacing anon/service_role) was referenced in docs but not researched in detail.

---

## 9. OTA updates: EAS Update code signing

### Takeaway
Enable EAS Update **end-to-end code signing** before shipping OTA updates. It stops anyone, including a compromised CDN or Expo itself, from pushing malicious JS to PHI-handling devices. It requires an **EAS Production or Enterprise plan**. Keep the private key off source control and plan key rotation, which requires a new runtime version.

### Cited Findings
- Code signing "ensures ISPs, CDNs, cloud providers, and even Expo Update itself cannot tamper with updates". It is available only on the **Production or Enterprise** plans. — [Expo EAS Update code signing](https://docs.expo.dev/eas-update/code-signing/)
- Setup steps:
  1. `npx expo-updates codesigning:generate --key-output-directory ../keys --certificate-output-directory certs --certificate-validity-duration-years 10 --certificate-common-name "…"`.
  2. `npx expo-updates codesigning:configure`, which adds `updates.codeSigningCertificate` (for example `./certs/certificate.pem`) and `updates.codeSigningMetadata` `{ keyid: "main", alg: "rsa-v1_5-sha256" }`.
  3. Build a new binary with a new runtime version.
  4. Publish with `eas update --private-key-path ../keys/private-key.pem`. Signing happens locally, so the key never leaves your machine.

  The client verifies before applying; invalid updates are "rejected otherwise". Rotation means backing up the old keys, generating new ones, and setting a new runtime version, because "the code signing certificate is part of the app's runtime". — [Expo EAS Update code signing](https://docs.expo.dev/eas-update/code-signing/)
- When `updates.codeSigningCertificate` is set, "all updates downloaded by expo-updates must be signed". — [Expo app config](https://docs.expo.dev/versions/latest/config/app/)

### Inferences
- **Must-have, if OTA is used at all.** Alternatively, disable `expo-updates` until the team is on a plan that supports signing. An unsigned OTA channel is effectively remote code execution on every device if an Expo account or CI token is compromised.
- Store the private key in a password manager or secrets vault, not in the repo and not in EAS environment variables. Sign updates from a controlled machine or CI job. Choose a shorter certificate validity (for example 2–3 years) to limit exposure, and accept that rotation requires a new binary.
- Also protect the Expo account itself: enforce 2FA on all Expo accounts, use least-privilege robot tokens for CI, and keep separate channels for production and preview.

### Gaps
- The docs don't explicitly state what a signed build does when it receives an *unsigned* update (the app-config statement implies rejection).

---

## 10. Supply chain and secrets: dependency auditing, EAS secrets, nothing secret in the JS bundle

### Takeaway
Anything in the JS bundle, including all `EXPO_PUBLIC_*` variables, is readable by anyone with the APK, and Hermes bytecode is decompilable. Only the Supabase URL and publishable key belong in the app. Secrets stay in Edge Function secrets and EAS server-side variables. Audit dependencies continuously (MASVS-CODE-3).

### Cited Findings
- "Do not store sensitive info, such as private keys, in `EXPO_PUBLIC_` variables. These variables will be visible in plain-text in your compiled application." "When an end-user runs your app, they have access to all of the code and embedded environment variables in your app." Expo CLI inlines `process.env.EXPO_PUBLIC_*` values at bundle time. Keep `.env*.local` out of version control. — [Expo environment variables](https://docs.expo.dev/guides/environment-variables/)
- Secret-key requests bypass all Storage (and RLS) policies, so use them only on servers you control. — [Supabase Storage access control](https://supabase.com/docs/guides/storage/security/access-control)
- MASVS-CODE-3: "The app only uses software components without known vulnerabilities." — [OWASP_MASVS.yaml](https://raw.githubusercontent.com/OWASP/owasp-masvs/master/OWASP_MASVS.yaml)
- MobSF analyzes Hermes bytecode in hybrid apps. — [MobSF GitHub](https://github.com/MobSF/Mobile-Security-Framework-MobSF)

### Inferences
- **Must-have:**
  - The app contains only `EXPO_PUBLIC_SUPABASE_URL` and the publishable (anon) key. The security of that key relies entirely on RLS.
  - Third-party API keys (SMS, email, EHR integration, Google Play Integrity decode credentials, Expo push access token) live only in Supabase Edge Function secrets or the server.
  - EAS build-time variables that are not `EXPO_PUBLIC_` (for example a Sentry auth token for source-map upload) use EAS environment variables with "secret" or "sensitive" visibility (see Gaps).
- **Dependency hygiene:**
  - Commit the lockfile and use `npm ci`.
  - Run `npm audit --omit=dev` and `npx expo-doctor` in CI. Add GitHub Dependabot or Renovate and GitHub secret scanning.
  - Keep native dependencies minimal and only well-maintained ones; check React Native Directory for New Architecture and maintenance status before adding.
  - Pin Expo SDK upgrades to a regular cadence (each SDK is supported for a limited window).
- **Logging hygiene:** never log tokens, signed URLs or PHI, whether in `console.log`, Sentry breadcrumbs or analytics events. Scrub crash reporting payloads (STORAGE-2, PRIVACY-1).
- Avoid analytics or attribution SDKs in a PHI app unless they are vetted (privacy). They also often modify backup manifest settings (see section 2).

### Gaps
- I didn't fetch the EAS environment variables page, so the exact visibility levels ("plain text", "sensitive", "secret") and their semantics are unverified here (background knowledge only).
- No 2026-specific data was gathered on npm supply-chain incidents affecting React Native.

---

## 11. Verification and affordable penetration testing before launch

### Takeaway
A low-budget path: (1) a MobSF static scan, and optional dynamic scan, of the release AAB/APK; (2) a self-assessment against the MASTG tests for MAS-L2 and MAS-P; (3) Supabase Security Advisor plus SQL tests of RLS for each role; (4) ideally, a short professional mobile and API pentest focused on authorization (RLS) before launch. Static scanning alone misses logic and pinning flaws.

### Cited Findings
- MobSF:
  - Static analysis of APK, APKS, XAPK, AAB, IPA and source ZIPs, including Hermes bytecode.
  - Dynamic analysis on emulators or physical devices, including stock non-rooted Android through Frida Gadget, with instrumented testing and live traffic analysis.
  - GPL-3.0 licensed. Docker: `docker run -it --rm -p 8000:8000 opensecurity/mobile-security-framework-mobsf:latest` (default login mobsf/mobsf).
  - CI/CD through REST APIs and `mobsfscan`.

  — [MobSF GitHub](https://github.com/MobSF/Mobile-Security-Framework-MobSF)
- Static analysis can't catch a bypassable pinning implementation that "can look entirely correct at rest". Authentication needs manual testing. — [Netguru mobile security testing guide](https://www.netguru.com/blog/mobile-application-security-testing-guide) (via search summary)
- The Supabase Security Advisor checks structure (RLS enabled, grants, search_path), not whether policies are correct. — [GuardLayer: Security Advisor explained](https://www.guardlayer.io/blog/supabase-security-advisor) (via search summary; third-party)
- Play Integrity guidance: gather telemetry before enforcing. — [Play Integrity overview](https://developer.android.com/google/play/integrity/overview)

### Inferences
- **Pre-launch checklist (small team):**
  1. Run MobSF on the production-profile EAS build (AAB/APK). Fix high findings: exported components, cleartext, debuggable, backup enabled, hardcoded secrets.
  2. Run `mobsfscan` in CI on source.
  3. Manually work through MASTG tests for STORAGE (inspect `/data/data/<pkg>` on an emulator for tokens or PHI), AUTH (session expiry, logout invalidation, MFA bypass attempts, biometric bypass), NETWORK (proxy with Burp/mitmproxy: is everything TLS, is anything leaked in URLs), and PLATFORM (deep-link fuzzing, FLAG_SECURE, recents thumbnail).
  4. Write SQL/pgTAP tests asserting that each role (anon, patient A, patient B, staff without aal2, staff with aal2, admin) can and cannot read and write each table and storage path. This is the single most important test for a Supabase-backed PHI app.
  5. Run the Security Advisor and Performance Advisor and clear their findings.
  6. Do a professional pentest scoped to the mobile app plus Supabase API (RLS and IDOR focus). Commission it once features are frozen; prices vary widely, so get quotes.
- Re-run MobSF and the RLS tests on every release (or at least every SDK upgrade).

### Gaps
- No reliable pricing data was gathered for small-scope mobile pentests or for automated mobile security testing (AST) SaaS (NowSecure, Oversecured, Ostorlab).
- I didn't verify the current MASTG test IDs for each profile (the MASTG profiles page was unreachable).
