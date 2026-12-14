# Framework choice for a secure patient-portal app on phones and tablets (Android APK first, then Play and iOS), as of December 2026

Research date: 14 December 2026. Planned stack under review: Expo SDK 58 + React Native 0.88 (New Architecture, Hermes) + Expo Router + TypeScript.
Out of scope here (other researchers cover them): Android build configuration (APK vs AAB, ABIs, minSdk, 16 KB pages) and tablet UX patterns. For security controls in detail, see `mobile_app_security.md`. For distribution, see `distribution_apk_play_ios.md`.

Source-quality legend: **[official]** = vendor or framework docs/blog; **[indep]** = independent engineering source or open benchmark; **[vendor/agency]** = marketing or agency content, treat with caution; **[search-summary]** = fact taken from a search-engine summary of the page, not a full fetch.

---

## 1. How do Expo/React Native, Flutter, native Kotlin + Compose (+ Compose/Kotlin Multiplatform), PWA/TWA and Capacitor/Ionic compare for this app?

### Takeaway
For a 1–2 person TypeScript team that needs Android now, iOS later, a browser-based staff dashboard, OTA fixes, and access to Keystore, biometrics, FLAG_SECURE and Play Integrity, Expo/React Native is the best overall fit in December 2026. The most recent open benchmark (Dec 2026, emulator, so read with caution) puts RN/Expo startup at or ahead of Flutter and Compose Multiplatform on Android. The trade-offs are a larger APK than bare RN or Flutter, and moderately higher memory than native. Flutter is the only close challenger, and it wins only if the team would rather learn Dart or needs pixel-identical custom UI. Native Kotlin/Compose wins only if the app goes Android-only for good, or if smallest size and lowest memory on very weak devices become the top priority. A TWA/PWA or Capacitor fails or weakens the native-security requirements.

### Cited Findings

**Current versions and release cadence (maturity)**
- Expo SDK 58 was released on 15 October 2026. It upgrades React Native from 0.86 to 0.88 and targets iOS (iOS 27 SDK), Android and web (via Expo Router). macOS is not yet supported. — [Expo SDK 58 changelog](https://expo.dev/changelog/sdk-58) [official]
- React Native 0.88 was released on 19 October 2026 with React 19.3.0 and Hermes 260318099.0.4. The release notes say there are no user-facing breaking changes: "if you are on 0.87, you should be able to upgrade without app code changes." — [React Native 0.88 blog](https://reactnative.dev/blog/2026/10/19/react-native-0.88) [official]
- The Dec 2026 benchmark below uses Flutter 3.50.1 / Dart 3.14.0 (Impeller), Kotlin 2.4.21 with Compose Multiplatform 1.13.0, and RN 0.88.1 / Expo SDK 58. — [dunca/mobile-stack-benchmark](https://github.com/dunca/mobile-stack-benchmark) [indep]
- Secondary sources say Compose Multiplatform for iOS became stable in version 1.8.0 (May 2025). — [kmpweekly comparison](https://kmpweekly.com/blog/compose-multiplatform-vs-flutter-vs-react-native); [tech-insider 2026](https://tech-insider.org/kotlin-multiplatform-vs-flutter-vs-react-native-2026/) [search-summary; secondary]
- Flutter's official 2026 roadmap (24 Feb 2026) says "we are completing the migration to the Impeller renderer on Android." Skia is being removed on Android 10+, and WebAssembly is to become the default for Flutter web. The roadmap calls itself "aspirational." Non-Google contributors now outnumber Google employees on the project. — [Flutter & Dart 2026 roadmap](https://flutter.dev/blog/flutter-darts-2026-roadmap) [official]
- Capacitor 8 was announced on 8 Dec 2025 (Swift Package Manager becomes the iOS default). Capacitor 8.5 shipped on 31 Jul 2026, and Capacitor 9 was "underway" as of May 2026. Capacitor 7 is in extended support until 8 Dec 2026. — [Ionic: Announcing Capacitor 8](https://ionic.io/blog/announcing-capacitor-8); [Ionic: Capacitor 8.5](https://ionic.io/blog/capacitor-8-5-released); [Capacitor support policy](https://capacitorjs.com/docs/v8/main/reference/support-policy) [official; search-summary]

**Performance, startup, memory and APK size: the only Dec 2026 head-to-head found**
- Methodology: benchmark dated 5 Dec 2026. Android numbers come from an **emulator** (Android API 37, arm64-v8a, 4 GB RAM, software graphics `swiftshader_indirect`), not a physical low-end phone. iOS numbers come from one iPhone 17 Pro. All builds are Release builds, and each app exercises AES-256-GCM, HTTP/WebSocket, secure key storage and local notifications at startup. Cold start is a 5-run median. — [dunca/mobile-stack-benchmark](https://github.com/dunca/mobile-stack-benchmark) [indep, single author, not peer-reviewed]
- Android cold start (median): RN Expo **232 ms**, KMP Compose 262 ms, RN bare 281 ms, Flutter 400 ms. Warm start: Expo 110 ms, KMP 128 ms, RN bare 133 ms, Flutter 376 ms. Startup CPU in the first 3 s: KMP 100 ms, RN bare 250 ms, Expo 270 ms, Flutter 840 ms. — [same](https://github.com/dunca/mobile-stack-benchmark)
- Android foreground memory (TOTAL PSS): KMP Compose 22.6 MB, RN bare 43.1 MB, RN Expo 48.6 MB, Flutter 64.8 MB. — [same](https://github.com/dunca/mobile-stack-benchmark)
- Android size: universal APK is KMP 1.26 MB (anomalous, author doesn't explain), RN bare 52.70 MB, **RN Expo 67.43 MB**, Flutter 45.19 MB. The arm64 split APK is RN bare 16.21 MB, **RN Expo 21.51 MB** and Flutter 15.93 MB. — [same](https://github.com/dunca/mobile-stack-benchmark)
- iOS cold launch: RN bare 386 ms, Expo 400 ms, KMP SwiftUI 414 ms, Flutter 436 ms, KMP Compose 438 ms. iOS steady memory: RN bare 14.5 MB, Expo 17.2 MB, KMP Compose 39.0 MB, Flutter 116.1 MB (the author attributes this to Impeller Metal swapchains on a 120 Hz display). — [same](https://github.com/dunca/mobile-stack-benchmark)
- Other blog figures (Flutter 90–120 fps vs RN 60–90 fps; cold starts of about 150/200/250 ms for Flutter/CMP/RN) come from comparison blogs with no stated device or method. They contradict the benchmark above. — [tech-insider](https://tech-insider.org/kotlin-multiplatform-vs-flutter-vs-react-native-2026/); [kanopylabs](https://kanopylabs.com/blog/kotlin-multiplatform-vs-flutter-vs-react-native) [search-summary; low reliability]
- Expo SDK 58 turns on R8 by default for Android release builds (`android.enableMinifyInReleaseBuilds=true`). Expo says this reduces app size and improves startup. Libraries that use reflection may need keep rules. — [Expo SDK 58 changelog](https://expo.dev/changelog/sdk-58) [official]

**Security-feature access (Keystore, biometrics, FLAG_SECURE, Play Integrity, pinning)**
- Expo/RN:
  - `@expo/app-integrity` wraps Play Integrity (Standard request flow) on Android and App Attest on iOS. It is "Included in Expo Go." Tokens must be verified server-side. — [Expo docs v58: AppIntegrity](https://docs.expo.dev/versions/v58.0.0/sdk/app-integrity/) [official]
  - Expo describes `@expo/app-integrity` as alpha as of SDK 54. The SDK 58 page doesn't state its status. — [Expo docs v54 / blog](https://docs.expo.dev/versions/v54.0.0/sdk/app-integrity/) [search-summary]
  - `expo-screen-capture`: "Prevents screenshots and screen recordings until `allowScreenCaptureAsync` is called." On Android it uses "the FLAG_SECURE window flag, which shows a blank screen in the recent apps preview." — [Expo docs: ScreenCapture](https://docs.expo.dev/versions/latest/sdk/screen-capture/) [official]
  - SDK 58 adds `requireConfirmation` to `expo-secure-store` on Android for authenticated reads and writes. — [Expo SDK 58 changelog](https://expo.dev/changelog/sdk-58) [official]
  - Certificate/public-key pinning is available via `react-native-ssl-public-key-pinning` (OkHttp CertificatePinner on Android, TrustKit on iOS). — [react-native-ssl-public-key-pinning README](https://github.com/frw/react-native-ssl-public-key-pinning) (also cited in `mobile_app_security.md`)
  - The Dec 2026 benchmark exercised both `expo-secure-store` 58.0.3 and `react-native-keychain` 11.0.0 for secure key storage. — [dunca/mobile-stack-benchmark](https://github.com/dunca/mobile-stack-benchmark)
- TWA/PWA:
  - In a Trusted Web Activity, "the host app doesn't have direct access to web content … or any other kind of web state, like cookies and localStorage." — [Android Developers: Trusted Web Activities](https://developer.android.com/develop/ui/views/layout/webapps/trusted-web-activities) [official; search-summary]
  - On iOS, PWAs can receive push only on iOS 16.4+ and only once added to the Home Screen. Every web push must show a visible notification (no silent background refresh). — [MagicBell PWA iOS guide](https://www.magicbell.com/blog/pwa-ios-limitations-safari-support-complete-guide) [vendor; search-summary]
  - An Apple Developer Forums thread reports that `PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()` returns false in non-Safari browsers on iOS 26.2+. This is a single forum report. — [Apple Developer Forums 813927](https://developer.apple.com/forums/thread/813927)
- Flutter: Capital One published a "production ready checklist" for Flutter that covers obfuscation, certificate pinning and static analysis. This shows an established bank treating Flutter as a viable security baseline. — [Capital One Tech: Flutter checklist](https://www.capitalone.com/tech/software-engineering/flutter-a-production-ready-checklist) [indep; search-summary]

**Web build for the staff dashboard from the same codebase**
- Expo Router on SDK 58: data loaders, server-side rendering and middleware are stable. Web projects default to server output when `web.output` is unset. Async routes are on by default for web, and safe-area insets use CSS `env()`. — [Expo SDK 58 changelog](https://expo.dev/changelog/sdk-58) [official]
- Flutter plans for WebAssembly to become the web default in 2026. — [Flutter 2026 roadmap](https://flutter.dev/blog/flutter-darts-2026-roadmap) [official]

**OTA updates and cost**
- EAS Update is included on every EAS plan. Free: 1,000 update MAUs, up to 15 Android + 15 iOS cloud builds per month, low queue priority. Starter: $19/month, 3,000 MAUs, $45 build credit. Production: $199/month, 50,000 MAUs. Build overage starts at $1 per Android medium build and $2 per iOS medium build. — [Expo pricing](https://expo.dev/pricing) [official]
- Expo's finserv page claims SOC 2 Type 2 and GDPR/CCPA alignment, signing-key control, role-based access and audit trails, and staged rollout by app version or segment. A testimonial says "We release a handful of OTA updates every day." — [Expo for Finserv](https://expo.dev/solutions/financial-services) [vendor]

**Hiring and ecosystem (small team)**
- Expo's page cites the State of React Native 2025 survey: "86%" of respondents used Expo CLI, and "70%" of RN developers use Expo services. — [Expo for Finserv](https://expo.dev/solutions/financial-services) [vendor citing survey; survey itself not fetched]
- Agency blogs put Flutter at about 42–46% of the cross-platform developer market and React Native at about 35–38%. They don't give methodology. — [Kellton](https://www.kellton.com/kellton-tech-blog/flutter-vs-react-native-enterprise-tco); [Cubix](https://www.cubix.co/blog/cross-platform-development-for-startups/) [vendor/agency; search-summary; unreliable]
- A fintech case study (anonymous, unverified) chose Expo over Flutter "mainly because the team already knew TypeScript and React." It reports 340,000 users across iOS, Android and web. — [mpurayil case study](https://mpurayil-com.pages.dev/blog/cross-platform-architecture-case-study) [unverified]

### Inferences

**Comparison matrix.** This is my synthesis from the findings above and in sections 2–5. "Good/OK/Weak" is relative, for this specific app.

| Criterion | Expo / RN 0.88 | Flutter 3.50 | Native Kotlin + Compose (+CMP for iOS) | TWA / PWA | Capacitor 8 / Ionic |
|---|---|---|---|---|---|
| Phone + tablet adaptive UI | Good: flexbox + `useWindowDimensions`, Expo Router layouts; `@expo/ui` split view (see §3) | Good (LayoutBuilder/MediaQuery; not verified this session) | Best on Android (Material 3 adaptive, first-party; not fetched this session) | Good (CSS responsive) | Good (CSS responsive) |
| Startup on Android | Good: best cold/warm start in Dec 2026 benchmark (emulator) | Weakest cold start and startup CPU in the same benchmark | Good; lowest CPU and memory | Depends on Chrome being warm; network-bound unless cached (inference) | WebView-bound (no benchmark found) |
| APK size | Weakest of the native options (about 21.5 MB arm64, about 67 MB universal) | About 16 MB arm64 | Smallest | Tiny shell (inference) | Small shell + web assets (no data) |
| Keystore, biometric, FLAG_SECURE, Play Integrity, pinning | All available (Expo modules + community libs) | Available via plugins | Native, first-class | **FLAG_SECURE, Keystore and biometric-bound keys not reachable from the web layer; host can't see web state** | Available through native plugins, but PHI is rendered in a WebView |
| Push | expo-notifications (FCM/APNs) | firebase_messaging | FCM directly | Android OK via Chrome; iOS restricted | Plugin |
| OTA updates | EAS Update (free tier 1,000 MAU) or self-host | Third-party only (Shorebird; not verified) | None (store updates only) | Instant (web deploy) | Third-party (Capgo/Appflow; not verified) |
| Web dashboard from same code | Yes (RN-Web + Expo Router SSR; DOM components) | Yes (canvas/Wasm; weak for data-dense admin UIs, SEO and accessibility; inference) | No (Compose for Web/Wasm is less mature; not verified) | Yes (it is the web) | Yes (it is the web) |
| iOS path | Same codebase | Same codebase | CMP iOS stable since May 2025, but needs Kotlin skills | iOS PWA limits | Same codebase |
| Fit for a 1–2 person TS/JS team | Best | Must learn Dart | Must learn Kotlin and Android tooling | Best fit, but security gaps | Good fit |

- **TWA/PWA is disqualified for the main patient app.** The requirements (FLAG_SECURE on PHI screens, Keystore-backed token storage, biometric-gated keys, Play Integrity) all live in the native layer. The TWA host "doesn't have direct access to web content" or its storage, so the app could not protect what Chrome renders. iOS PWAs also have push and WebAuthn restrictions. A PWA is still a sensible choice for the **staff dashboard** (browser), and possibly for a no-install patient fallback.
- **Capacitor is viable but weaker.** It gets native plugins, but PHI is rendered and held in a WebView (localStorage/IndexedDB, WebView cache). That enlarges the attack surface compared with RN's native views. Its main advantage (reusing plain JS/HTML from the practice website) matters less, because the website isn't a patient portal.
- **Flutter is a credible alternative.** It has proven banking use (see §4), the smallest arm64 APK of the cross-platform options, and Impeller maturing. Against it: Dart is a new language for this team, the web output is less suited to a staff dashboard, and the benchmark shows the worst Android cold start and startup CPU, which matters on low-end phones. Higher idle memory also hurts low-RAM phones.
- **Native Kotlin + Compose** gives the smallest, leanest app and first-class adaptive and security APIs. But it doubles the work for iOS: Compose Multiplatform requires Kotlin expertise, and its iOS binary is larger (a 10.13 MB .ipa vs 2.27 MB for SwiftUI in the benchmark). It also gives no route to the browser dashboard.

**Recommendation: keep Expo SDK 58 / RN 0.88 / Expo Router / TypeScript.** Reasons:
1. It matches the team's TypeScript skills.
2. One codebase covers Android now, iOS later, and optionally the web.
3. All required native security controls have maintained modules.
4. OTA hotfixes are available.
5. It has competitive startup in the latest benchmark.
6. The New Architecture is now the only architecture, so there are no migration debts (see §2).

**When an alternative would win:**
- **Flutter:** if the team is hiring Dart developers, or the design calls for a heavily custom, pixel-identical UI across platforms. Also if the arm64 APK size difference (about 5 MB) matters more than JS/TS reuse.
- **Native Kotlin/Compose:** if the product stays Android-only (no iOS, no web reuse), or if field testing on the actual low-end target phones shows unacceptable RN memory or jank.
- **PWA (not TWA):** for the staff dashboard, or if the native security requirements are dropped (not advisable for PHI).
- **Capacitor:** only if a substantial existing web patient portal had to be wrapped quickly. That isn't the case here.

### Gaps
- No benchmark on **physical low-end Android hardware** (for example 2–3 GB RAM, Helio/Unisoc SoCs common in South Africa) was found for 2026. The only head-to-head used an emulator with software graphics. The team should profile a release build on 2–3 representative budget phones.
- Not fetched this session (from general knowledge only, so verify): Jetpack Compose Material 3 adaptive APIs (window size classes, list-detail scaffold), Flutter's adaptive guidance, Shorebird (Flutter OTA), Capgo/Appflow (Capacitor OTA) status and pricing in late 2026.
- No source confirmed whether FLAG_SECURE can be applied to TWA-rendered Chrome content. The finding that TWA content is outside host control strongly suggests it can't.
- The State of React Native 2025 and State of JS raw survey pages were not fetched. The 86%/70% Expo figures come via Expo's own marketing page.

---

## 2. What is the state of React Native's New Architecture (Fabric, TurboModules, bridgeless) and Hermes in late 2026?

### Takeaway
The New Architecture is no longer optional. It has been the only runtime since RN 0.82 (Oct 2025), Hermes V1 has been the default engine since RN 0.84 (Feb 2026), and legacy code is being stripped out. An interop layer still runs older libraries. Expo telemetry showed about 83% of SDK 54 projects on the New Architecture by January 2026. Library compatibility is now a solved problem for mainstream packages, but niche or abandoned libraries remain a risk and must be checked.

### Cited Findings
- RN 0.82 made the New Architecture the only runtime option. — [React Native 0.82 blog](https://reactnative.dev/blog/2025/10/08/react-native-0.82); referenced in [RN 0.84 blog](https://reactnative.dev/blog/2026/02/11/react-native-0.84) [official; search-summary]
- RN 0.84 (11 Feb 2026) made Hermes V1 the default JavaScript engine. Legacy Architecture code is no longer included in iOS builds by default, which reduces build time and app size. Removal of legacy code was "still underway" on both platforms. Apps on the New Architecture should see no breakages "because the Interop Layer remains in place." — [React Native 0.84 blog](https://reactnative.dev/blog/2026/02/11/react-native-0.84) [official; search-summary]
- Several secondary blogs claim the legacy architecture was "completely removed" in 0.83. The official 0.84 post contradicts this and describes removal as ongoing. — [Medium RN Journal](https://medium.com/react-native-journal/react-native-new-architecture-in-2026-what-every-developer-must-know-b61a21e06f50) vs [RN 0.84 blog](https://reactnative.dev/blog/2026/02/11/react-native-0.84)
- RN 0.88 (19 Oct 2026) ships W3C-style event dispatching (capture and bubble phases) on by default. The legacy event path "is still present in 0.88 behind an internal flag, but it is expected to be removed." `ReactFragment.fabricEnabled` "no longer has any effect." The release has no user-facing breaking changes. — [React Native 0.88 blog](https://reactnative.dev/blog/2026/10/19/react-native-0.88) [official]
- Expo docs: "as of January 2026, approximately 83% of SDK 54 projects built with Expo Build use the New Architecture." One source reports that SDK 55 removed the `newArchEnabled` option from app.json. — [Expo docs: New Architecture guide](https://docs.expo.dev/guides/new-architecture) [official; search-summary]; [secondary on SDK 55](https://medium.com/react-native-journal/react-native-new-architecture-in-2026-what-every-developer-must-know-b61a21e06f50)
- A Research Square preprint analysing all 2,782 React Native Directory libraries matched to npm found that, of migrated libraries created in 2026, 62% use Expo Modules or Nitro rather than official Codegen TurboModules. — [Research Square preprint rs-11614118](https://www.researchsquare.com/article/rs-11614118) [preprint, not peer-reviewed; search-summary]
- An unsourced guide estimates "~85% of popular React Native packages" are New Architecture-compatible in 2026. — [PkgPulse](https://www.pkgpulse.com/guides/react-native-new-architecture-fabric-turbomodules-expo-2026) [unreliable; no methodology]
- React Native Directory exposes a statistics endpoint (`GET /api/libraries/statistic`) and per-library New Architecture flags. It is the authoritative place to check each dependency. — [react-native-community/directory](https://github.com/react-native-community/directory) [official; search-summary]
- Expo Modules 2.0 (beta in SDK 58): on iOS, synchronous calls are 2.5–5.6× faster than the old DSL (iPhone 16 Pro, Release). On Android, it beats both Expo Modules 1.0 and TurboModules across twelve microbenchmarks. — [Expo SDK 58 changelog](https://expo.dev/changelog/sdk-58) [official, vendor's own microbenchmarks]
- The Dec 2026 benchmark ran RN 0.88.1 with Hermes and Fabric. On Android, Expo had the fastest cold start (232 ms) and RN bare 281 ms, both ahead of Flutter (400 ms) on the emulator. — [dunca/mobile-stack-benchmark](https://github.com/dunca/mobile-stack-benchmark) [indep]

### Inferences
- For a new app started in late 2026, "New Architecture risk" is mostly gone: there is no migration to do, and the platform team has stopped testing legacy paths. The remaining risk is **dependency selection**. Every native dependency (signature pad, PDF viewer, pinning, document picker) should be checked on React Native Directory for New Architecture support and recent maintenance. Expo-maintained modules are preferred where they exist.
- Hermes V1 as default plus R8 by default (SDK 58) both work toward startup on low-end Android. Neither replaces measuring on real devices.
- Because Expo Modules and Nitro are now the dominant authoring paths for new libraries, an Expo-based app is aligned with where the ecosystem is heading. It is not on a side branch.

### Gaps
- No official React Native or Meta figure for the percentage of directory libraries supporting the New Architecture in late 2026 was found. Querying `reactnative.directory` directly would give it.
- No official Hermes V1 performance numbers (startup, memory) were found in this session's sources. The 0.84 post was seen only via search summary.
- No source confirmed whether legacy-architecture code has been fully removed from Android builds as of 0.88.

---

## 3. Expo specifics: Expo Router for tablet layouts, prebuild/CNG and config plugins, development builds vs Expo Go, DOM components, and web support for an admin dashboard

### Takeaway
Expo's tooling fits the app well. CNG plus config plugins let the team add native Android settings (FLAG_SECURE, Play Integrity, network security config, ProGuard rules) without hand-maintaining `android/`. Development builds, not Expo Go, are required once custom native libraries such as pinning come in. Expo Router's SDK 58 web stack (SSR, loaders, middleware) is now stable enough for a staff dashboard. Data-dense admin widgets can use DOM components or a separate web-first app in the same TypeScript monorepo. Tablet layouts are handled with responsive layouts in Expo Router plus `@expo/ui` split-view components, with caveats.

### Cited Findings
**CNG, prebuild and config plugins**
- "Short-lived native projects are generated only when needed, such as when debugging or building." `npx expo prebuild` implements CNG. Config plugins are "functions that perform modifications on native projects during prebuild." Examples include adding permissions to AndroidManifest.xml and editing gradle.properties. — [Expo docs: CNG](https://docs.expo.dev/workflow/continuous-native-generation/) [official]
- The terms "ejecting" and "managed vs bare workflow" are deprecated, and all Expo projects now use CNG. Hand edits to generated folders risk being lost: "you risk losing your changes the next time you run `npx expo prebuild --clean`." For new projects, `android/` and `ios/` are added to .gitignore automatically. — [Expo docs: CNG](https://docs.expo.dev/workflow/continuous-native-generation/) [official]
- CNG cons, per the docs: quick native experiments are slower, some config plugins aren't idempotent (so `--clean` is safest), and not every library has a config plugin yet. — [Expo docs: CNG](https://docs.expo.dev/workflow/continuous-native-generation/) [official]
- "Prebuild is optional and works seamlessly with all Expo tools and services." CNG "is an open pattern that can be adopted by any community." — [Expo docs: CNG](https://docs.expo.dev/workflow/continuous-native-generation/) [official]
- Release-build settings (R8 opt-out, ProGuard rules, cleartext) are configured through `expo-build-properties`. — [Expo SDK 58 changelog](https://expo.dev/changelog/sdk-58); [Expo BuildProperties docs](https://docs.expo.dev/versions/latest/sdk/build-properties/) [official]

**Development builds vs Expo Go**
- "Expo Go only runs projects whose native code has JavaScript fallbacks." — [Expo docs: CNG](https://docs.expo.dev/workflow/continuous-native-generation/) [official]
- The new Expo Go will "support only SDK 58." — [Expo SDK 58 changelog](https://expo.dev/changelog/sdk-58) [official]
- `@expo/app-integrity` is "Included in Expo Go," but App Attest doesn't work on the iOS Simulator. — [Expo docs v58: AppIntegrity](https://docs.expo.dev/versions/v58.0.0/sdk/app-integrity/) [official]
- Local builds without EAS: "To compile your app locally for development with Expo CLI, use `npx expo run:android`." After prebuild, the generated projects can be built "like any native project." — [Expo docs: Local builds](https://docs.expo.dev/build-reference/local-builds/) [official]
- `eas build --local` limitations: one platform at a time, no caching, no custom tool versions. It still requires Expo login, and "**Windows isn't supported**" (WSL may work but is not officially tested). — [Expo docs: Local builds](https://docs.expo.dev/build-reference/local-builds/) [official]

**Expo Router: navigation, tablets, web**
- SDK 58 Router: data loaders, SSR and middleware are stable (no experimental flags). Native tabs, toolbars and the standard navigation integration are stable. The navigation core was reworked for more deterministic state, and much of the forked React Navigation API is gone. Screen error boundaries and React activities and transitions were added. — [Expo SDK 58 changelog](https://expo.dev/changelog/sdk-58) [official]
- SDK 58 web: server output is the default when `web.output` is unset. Async routes are on by default. Safe-area insets use CSS `env()` instead of `react-native-safe-area-context`. — [Expo SDK 58 changelog](https://expo.dev/changelog/sdk-58) [official]
- `NavigationSplitView` in `@expo/ui` adds two- and three-column layouts. The SDK 58 changelog's adaptive-layout discussion focuses on foldables and split view on the inner display. It contains no general tablet-support statement. — [Expo SDK 58 changelog](https://expo.dev/changelog/sdk-58) [official]
- SDK 58 breaking change: `expo-notifications` now shows foreground notifications by default. — [Expo SDK 58 changelog](https://expo.dev/changelog/sdk-58) [official]

**DOM components ('use dom')**
- DOM components let developers "work with modern web code directly in a native app via the `'use dom'` directive." They render in a WebView (`@expo/dom-webview` by default from SDK 56). Props are marshalled as JSON over an async bridge. — [Expo docs: DOM components](https://docs.expo.dev/guides/dom-components/) [official]
- Limitations: DOM code is plain JS, not Hermes bytecode, so it is "slower to parse and start up." Only single-page apps are supported (no SSR or RSC). Children can't be passed in, and native views can't nest inside. Global state isn't shared across JS engines. Native modules are reached only through props and actions. Expo recommends native primitives where possible. — [Expo docs: DOM components](https://docs.expo.dev/guides/dom-components/) [official]
- Intended uses: incremental migration of web code, web-only capabilities (rich text, Markdown, WebGL), and auxiliary screens (help, settings, blog). — [Expo docs: DOM components](https://docs.expo.dev/guides/dom-components/) [official]

### Inferences
- **Native Android settings without ejecting.** Use the following, all reproducible from `app.json`/`app.config.ts`:
  - `expo-screen-capture` for FLAG_SECURE (no manifest work).
  - `expo-build-properties` for R8/ProGuard, cleartext and SDK levels.
  - Community config plugins (for example the pinning library, if it ships one).
  - A small local config plugin (`plugins/withXyz.ts`) for anything bespoke, such as `android:allowBackup="false"` or a `network_security_config.xml`.
  - Keep `android/` out of git.
- **Use development builds from day one.** Pinning, any custom native module, and realistic testing of push, biometrics and integrity all need a dev build. Expo Go is for quick UI spikes only, and it supports only the current SDK.
- **Windows constraint for the developer.** `eas build --local` is unsupported on Windows. Release APKs for QR sideloading can come from (a) EAS cloud builds (the free tier gives 15 Android builds a month), (b) `npx expo prebuild` and then a Gradle release build on Windows (Android Studio), or (c) WSL. Option (b) keeps EAS optional, which reduces lock-in.
- **Tablet layouts.**
  - Expo Router layouts (`_layout.tsx`) can switch between stack (phone) and side-by-side master-detail (tablet) using `useWindowDimensions` breakpoints. This is standard RN practice and not specific to SDK 58.
  - `@expo/ui`'s `NavigationSplitView` is likely a SwiftUI-backed, iOS-oriented component (inferred from its name and from `@expo/ui` wrapping SwiftUI/Compose). Do not depend on it for the Android-first build without checking its Android support.
  - Detailed tablet UX is covered by another researcher.
- **Admin dashboard: one codebase or two.** Expo Router's web target (RN-Web) works well for forms, lists and messaging, the screens shared with the patient app. Data-dense staff views (sortable tables, calendars, charts) are usually easier with web-native libraries. Two options:
  - (a) Render them as DOM components inside the Expo web app. This is acceptable on web, where DOM components are just DOM.
  - (b) Build the dashboard as a separate web app (for example React with Vite or Next.js) in a monorepo sharing TypeScript types, API client, validation (zod) and auth logic.
  - Option (b) also isolates staff-only code from the patient APK. That is a security plus, because staff features should not ship inside the patient app.
- **Server output default.** Server output is now the default for web. If the dashboard is to be hosted as static files (for example behind the practice's existing hosting), set `web.output: "static"` (or `"single"`) explicitly. Otherwise a Node server runtime is required.

### Gaps
- Did not verify whether `@expo/ui` `NavigationSplitView` is available on Android (Jetpack Compose) or iOS-only.
- No independent review of Expo Router web quality for complex admin UIs (accessibility, table performance, bundle size) was found.
- Did not fetch the Expo development-builds introduction page. The Expo Go limitation above comes from the CNG page and the SDK 58 changelog.

---

## 4. Are there notable healthcare or banking apps (security-sensitive) built with React Native/Expo or Flutter?

### Takeaway
Yes, for both frameworks, but the strongest public evidence is in fintech rather than healthcare. Coinbase (React Native) and Nubank (Flutter) are the best-documented security-sensitive examples, and Capital One publishes Flutter production guidance. Healthcare evidence is mostly agency case studies without named clients. Neither framework is disqualified for regulated data. Security comes from implementation (storage, transport, auth, backend authorization), not from the UI framework.

### Cited Findings
- **Coinbase (React Native):** "As of January 2021, the Coinbase iOS and Android apps have transitioned away from native development to React Native, and all mobile engineers are now collaborating in a single codebase." — [Coinbase blog](https://www.coinbase.com/blog/announcing-coinbases-successful-transition-to-react-native) [indep, primary; dated 2021]. Coinbase also published RN performance-optimization work. — [Coinbase: Optimizing React Native](https://www.coinbase.com/pt-pt/blog/optimizing-react-native)
- **Nubank (Flutter):** Nubank's engineering blog reports that Flutter became its "go-to solution for mobile development," with "all new features … written in Flutter, with legacy features migrated over time." An earlier post described a mixed RN, native and Flutter codebase. — [Building Nubank: Scaling with Flutter](https://building.nubank.com/scaling-with-flutter/); [Why Nubank chose Flutter](https://building.nubank.com/why-we-think-flutter-will-help-us-scale-mobile-development-at-nubank/) [indep, primary]
- **Capital One (Flutter):** Capital One published a Flutter production-readiness checklist covering obfuscation, certificate pinning and static analysis. — [Capital One Tech](https://www.capitalone.com/tech/software-engineering/flutter-a-production-ready-checklist) [indep; search-summary]
- **Healthcare (RN):** QBurst describes a React Native re-architecture of a "major healthcare mobile portal." It unified legacy iOS and Android apps, uses remote-config navigation, and keeps "zero on-device PII/PHI storage." The rebuild was driven by avoiding store releases for minor content changes, and by compliance. The client is unnamed. — [QBurst case study](https://www.qburst.com/en-gb/resources/case-studies/cross-platform-react-native-re-architecture-for-a-major-healthcare-mobile-portal/) [vendor/agency]
- **Patient portal on RN + Expo:** an agency proof-of-concept case study. — [Bitcot patient portal PoC](https://www.bitcot.com/patient-portal-app-development/) [vendor/agency]
- Expo's finserv marketing page names **no** financial institutions. It shows unlabeled logos and testimonials only. — [Expo for Finserv](https://expo.dev/solutions/financial-services) [vendor]
- An agency HIPAA guide notes that default RN settings do not satisfy HIPAA. It lists encrypted local storage, biometric auth and certificate pinning as required configuration. — [dev.to healthcare RN agency post](https://dev.to/alichherawalla/best-react-native-development-agency-for-us-healthcare-and-field-operations-in-2026-4o23) [vendor/agency; search-summary]
- No independent, regulator-backed head-to-head of Expo vs Flutter in banking or healthcare production was found. — (search across [Zuehlke](https://www.zuehlke.com/en/insights/mobile-banking-a-guide-to-technology-choice), [Netguru](https://www.netguru.com/blog/12-great-apps-written-with-react-native), and agency sources)

### Inferences
- Large regulated fintechs use both RN (Coinbase) and Flutter (Nubank, with Capital One guidance). So "is RN secure enough for PHI?" is answered by implementation discipline: hardware-backed storage, no PHI at rest where avoidable, TLS (plus pinning on controlled domains), FLAG_SECURE, integrity attestation, server-side authorization. The framework doesn't decide it.
- The QBurst "zero on-device PHI" pattern and the use of OTA/remote config to avoid store cycles match this app's needs (form and content changes without re-sideloading an APK).
- For a POPIA-regulated South African context, no framework-specific certification exists. Evidence for regulators and auditors will come from OWASP MASVS testing (see `mobile_app_security.md`), not from the framework choice.

### Gaps
- Coinbase's evidence dates from 2021. No 2025–2026 primary confirmation of Coinbase's current stack was found.
- No South African bank, insurer or health app with a publicly documented RN, Expo or Flutter stack was found in this session (South African names were not searched, per constraints).
- No named healthcare provider publicly documenting an Expo-based patient app was found from a primary source. Bluesky, Shopify, Discord and Microsoft RN production posts were not fetched this session.

---

## 5. What are the known downsides and risks of Expo for this case, and how can they be mitigated?

### Takeaway
The real risks are:
- an Expo APK larger than bare RN or Flutter (about 21.5 MB arm64, about 67 MB universal in the Dec 2026 benchmark), which matters for sideloading on low-end phones and data-capped users;
- higher memory than native;
- a yearly upgrade treadmill (SDK 58 had several breaking changes);
- JS bundles that are easier to reverse-engineer than compiled native code;
- soft lock-in to EAS for builds and updates.

All of these can be mitigated, and none outweighs the productivity and cross-platform benefits for this team.

### Cited Findings
- **Size:** Expo arm64 split APK 21.51 MB vs RN bare 16.21 MB vs Flutter 15.93 MB. Universal APK: Expo 67.43 MB vs RN bare 52.70 MB vs Flutter 45.19 MB. Expo's `classes*.dex` is 2.35 MB vs 1.36 MB for bare RN, and `lib/arm64-v8a` is 16.30 MB vs 12.95 MB. — [dunca/mobile-stack-benchmark](https://github.com/dunca/mobile-stack-benchmark) [indep, emulator]
- **Memory:** Android foreground PSS is Expo 48.6 MB vs RN bare 43.1 MB vs KMP 22.6 MB vs Flutter 64.8 MB. Expo's foreground idle CPU is 1.85% vs 1.20% for RN bare and 0.10% for Flutter. — [same](https://github.com/dunca/mobile-stack-benchmark)
- **R8** is on by default in SDK 58 release builds. It "reduces app size and improves startup time," and reflection-based libraries may need keep rules. The benchmark author notes that RN bare needed manual ProGuard keep rules under R8. — [Expo SDK 58 changelog](https://expo.dev/changelog/sdk-58); [benchmark](https://github.com/dunca/mobile-stack-benchmark)
- **Upgrade churn (SDK 58 breaking changes):**
  - Strict TypeScript API by default; `InteractionManager` and the `Touchable` root export removed.
  - iOS scene-based lifecycle required.
  - `NODE_ENV` now determines which `.env` file loads.
  - Expo Router navigation core changes, plus server output by default on web.
  - `File.write()` is now async.
  - libSQL removed from `expo-sqlite`.
  - Foreground notifications shown by default.
  - Expo Go supports only SDK 58.

  — [Expo SDK 58 changelog](https://expo.dev/changelog/sdk-58) [official]
- In contrast, RN 0.88 itself had no user-facing breaking changes. — [React Native 0.88 blog](https://reactnative.dev/blog/2026/10/19/react-native-0.88) [official]
- **JS readability:** DOM components ship as plain JavaScript, not Hermes bytecode. — [Expo docs: DOM components](https://docs.expo.dev/guides/dom-components/) [official]. The main bundle is a Hermes bytecode bundle (1.67 MB for Expo on iOS in the benchmark). — [benchmark](https://github.com/dunca/mobile-stack-benchmark)
- **EAS cost and lock-in:**
  - The free plan gives 15 Android + 15 iOS builds a month, low priority, and 1,000 update MAUs (no overage, capped).
  - Starter is $19/month for 3,000 MAUs; Production is $199/month for 50,000 MAUs; MAU overage is $0.005 each.

  — [Expo pricing](https://expo.dev/pricing) [official]
- **Building without EAS:** builds are possible without EAS (`npx expo run:android`, or prebuild and build in Android Studio). "Prebuild is optional." `eas build --local` doesn't support Windows. — [Expo docs: Local builds](https://docs.expo.dev/build-reference/local-builds/); [Expo docs: CNG](https://docs.expo.dev/workflow/continuous-native-generation/) [official]
- **Tooling floor:** SDK 58 tooling requires Node 22.13+, 24.3+ or 26+ (odd releases unsupported). `expo start --tunnel` now requires `expo login`. — [Expo SDK 58 changelog](https://expo.dev/changelog/sdk-58) [official]
- **Expo Modules 2.0** is still in beta in SDK 58. — [Expo SDK 58 changelog](https://expo.dev/changelog/sdk-58) [official]
- **`@expo/app-integrity`** was documented as alpha as of SDK 54. Its SDK 58 status is not stated. — [Expo docs v54](https://docs.expo.dev/versions/v54.0.0/sdk/app-integrity/) [search-summary]; [Expo docs v58](https://docs.expo.dev/versions/v58.0.0/sdk/app-integrity/)

### Inferences
**Risks and mitigations**

| Risk | Mitigation |
|---|---|
| **APK size for QR sideloading on low-end, data-capped phones** | Keep R8 on. Audit dependencies (avoid heavy UI kits, moment, lodash-full, unused Expo modules). Ship an arm64-v8a-only sideload APK where possible; ABI choices are covered by the build-config researcher. Use `npx expo-atlas` or bundle analysis to watch JS size. The size penalty (about 5 MB arm64 vs bare RN or Flutter) is real but modest compared with typical messaging and banking apps. |
| **Memory and jank on 2–3 GB devices** | Use FlashList-style virtualised lists. Avoid DOM components in patient-facing screens (separate JS engine, slower start). Lazy-load routes. Render PDFs natively or hand off to the system viewer rather than embedding WebView viewers. Profile release builds on real budget phones before launch. |
| **Upgrade treadmill** | Pin to one SDK per year (Expo ships roughly three SDKs a year; SDK 58 followed 57 and 56, inferred from version numbering). Upgrade on a branch with `npx expo install --fix`. Keep native customisations in config plugins so `prebuild --clean` stays reproducible. Prefer Expo-maintained modules to minimise third-party breakage. |
| **JS code readability / reverse engineering** | Hermes bytecode is harder to read than plain JS but is not encryption. Never ship secrets or business-critical authorization logic in the client. Enforce everything server-side (RLS, API checks). Use Play Integrity / App Attest attestation for sensitive API calls. Keep PHI out of DOM components and logs. Native Kotlin or Flutter AOT binaries are harder, but not impossible, to reverse. The same server-side principle applies to them. |
| **EAS lock-in and cost** | All core tooling (Expo CLI, Router, prebuild, modules) is open source and works without EAS. Builds can be produced locally with Gradle; on Windows use Android Studio, or WSL for `eas build --local`. EAS Update can be self-hosted using the open `expo-updates` protocol (not verified this session). At patient-portal scale (likely well under 3,000 monthly active devices at first), the Free or Starter tier suffices. Budget about $19/month if OTA is used for more than 1,000 MAUs. |
| **Alpha or beta modules** (`@expo/app-integrity`, Expo Modules 2.0) | Treat Play Integrity as defence-in-depth, not a hard gate, until the module's status is confirmed stable. Don't author custom modules on Modules 2.0 beta APIs unless needed. |
| **Dependency churn on native libraries** (signature pad, pinning, document picker, PDF) | Check New Architecture support and last release date on React Native Directory before adopting. Prefer pure-JS/SVG implementations (for example signature capture via `react-native-svg` paths) over unmaintained native modules. |

**Net assessment.** None of these risks is unique to Expo, or severe enough to change the recommendation. Size and memory are the only areas where Expo measurably trails, and bare RN, Flutter and native all trail on something else (team skills, web reuse, iOS path, OTA).

### Gaps
- Self-hosting EAS Update (the open `expo-updates` protocol or a custom server) was not verified this session.
- No authoritative source on real-world reverse-engineering effort for Hermes bytecode vs Flutter AOT vs R8-obfuscated Kotlin was found.
- No source quantified Expo's annual SDK cadence or long-term support window. Expo publicly supports roughly the last few SDKs, but this was not fetched.
- No measured data on Expo app memory or jank on specific South African budget devices was found.
