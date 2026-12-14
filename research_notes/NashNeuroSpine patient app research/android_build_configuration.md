# Android build configuration for the patient app: sideloaded APK first, then a Play AAB (Expo SDK 58, RN 0.88, Hermes, New Architecture). Notes as of 14 Dec 2026

Scope note: these notes cover only build configuration. Distribution policy is in `distribution_apk_play_ios.md`: Android developer verification, hosting the APK and the QR page, the Play health app policy, and the risk of signing with mismatched keys. They are referenced here only where they affect build settings.

What the repo has today, read from the repo on 14 Dec 2026:
- `package.json` pins `expo ~58.1.3` and `react-native 0.88.2`.
- `app.json`:
  - The Android package is `za.co.nashneurospine.patients`, with `orientation: "default"`, `allowBackup: false` and `predictiveBackGestureEnabled: false`.
  - `blockedPermissions` lists only `SYSTEM_ALERT_WINDOW` and `RECORD_AUDIO`.
  - There is no `expo-build-properties` plugin yet.
- `eas.json`:
  - `appVersionSource: "remote"`.
  - The `preview` profile builds an APK with `distribution: internal`.
  - The `production` profile builds an AAB with `autoIncrement: true`.
  - No `channel` is set on any profile.

---

## 1. APK vs AAB: universal APK or ABI-split APKs for sideloading, how to build each with EAS, bundletool universal APKs, and what Play does with AABs

### Takeaway
For QR-code sideloading, ship **one universal, signed release APK** built by EAS (`android.buildType: "apk"`). Trim it to the ABIs that real phones and tablets use. Per-ABI split APKs are smaller, but a browser QR flow can't reliably pick the right ABI, and each split needs its own versionCode. For Google Play, use the AAB (`buildType: "app-bundle"`): Play generates per-device split APKs, so extra ABIs cost users nothing there. bundletool can turn the same AAB into a universal APK (`--mode=universal`). Once the app is on Play with your own signing key, Play Console can also give you a Play-signed universal APK.

### Cited Findings
- EAS `buildType` "controls which Gradle task will be used". `app-bundle` maps to `:app:bundleRelease` and `apk` maps to `:app:assembleRelease`. `gradleCommand` overrides `buildType`, but Expo says it is "not recommended unless you need to run a task that `buildType` does not support". `applicationArchivePath` defaults to `android/app/build/outputs/**/*.{apk,aab}`. The docs don't say what happens when several files match — [Expo eas.json reference](https://docs.expo.dev/eas/json/)
- `distribution: "internal"` gives build URLs you can share with anyone. With `"store"`, the build URLs are not shareable. `channel` sets the EAS Update channel a build listens to. `resourceClass` defaults to `medium`, and `large` is not on the free plan — [Expo eas.json reference](https://docs.expo.dev/eas/json/)
- The Expo APK guide lists four ways to get an .apk: `developmentClient: true`, `distribution: internal`, `android.buildType: apk`, or `android.gradleCommand` set to `:app:assembleRelease` or `:app:assembleDebug`. `:app:assembleDebugOptimized` is available from SDK 54. You install with the build-page URL, `eas build:run -p android --latest`, or `adb install`. The guide does not cover universal vs split APKs or ABIs — [Expo: Build APKs for Android emulators and devices](https://docs.expo.dev/build-reference/apk/)
- React Native docs (0.89, updated 9 Dec 2026): "By default, the generated APK has the native code for both `x86`, `x86_64`, `ARMv7a` and `ARM64-v8a` CPU architectures." For per-CPU APKs you add `splits { abi { reset(); enable true; universalApk false; include "armeabi-v7a", "arm64-v8a", "x86", "x86_64" } }` to `android/app/build.gradle`. The docs say you then "have to configure distinct version codes". `universalApk true` adds a universal APK alongside the splits — [React Native: Publishing to Google Play Store](https://reactnative.dev/docs/signed-apk-android)
- In `expo-build-properties`, `android.buildArchs` "overrides the default `reactNativeArchitectures`". Its default is `["armeabi-v7a", "arm64-v8a", "x86", "x86_64"]` — [Expo build-properties (SDK 58)](https://docs.expo.dev/versions/latest/sdk/build-properties/)
- `bundletool build-apks --bundle=app.aab --output=app.apks --mode=universal --ks=... --ks-key-alias=... --ks-pass=file:... --key-pass=file:...` builds "a single APK that includes all of your app's code and resources", compatible with every configuration the app supports. Google adds that such APKs "are larger than those optimized for a particular device configuration". Without `--ks`, bundletool signs with a debug key. `bundletool get-size total --apks=...` estimates download sizes per ABI, density and language — [Android Developers: bundletool](https://developer.android.com/tools/bundletool)
- Play App Signing: if you distribute outside Play and want one signing key everywhere, you can either (a) let Google generate the key and "download a signed universal APK from Play Console or the Play Developer API", or (b) generate the key yourself and give Google a copy — [Play Console Help: Use Play App Signing](https://support.google.com/googleplay/android-developer/answer/9842756)
- The bundletool alignment check is `bundletool dump config --bundle=<aab> | grep alignment`. It should show `PAGE_ALIGNMENT_16K` — [Android Developers: 16 KB page sizes](https://developer.android.com/guide/practices/page-sizes)

### Inferences
- **Why a universal APK for QR sideloading:**
  - A patient scans one QR code that leads to one stable URL. A web page can't reliably tell a 32-bit Android userspace from a 64-bit one from the browser's user agent, so serving split APKs risks handing a phone the wrong ABI. That causes an install failure or a crash at startup.
  - The cost of a universal APK is extra download size, roughly the size of one extra copy of the native libraries for each added ABI.
- **ABI set:**
  - The sideloaded APK: `["armeabi-v7a", "arm64-v8a"]`. Drop `x86` and `x86_64`, because SA phones and practice tablets are ARM devices.
  - The Play AAB: keep the default four ABIs, or at least add `x86_64` for Chromebooks and emulators. Play splits by ABI anyway.
  - Internal QA builds: keep `x86_64` in the `preview` profile so the APK runs on desktop emulators.
- **How to vary ABIs per profile:** `buildArchs` is a single app-config value. Convert `app.json` to `app.config.ts` and switch on the EAS build profile environment variable (`EAS_BUILD_PROFILE`; not re-verified in this session), for example:
  ```ts
  // app.config.ts (sketch)
  const profile = process.env.EAS_BUILD_PROFILE;
  const buildArchs = profile === "sideload" ? ["armeabi-v7a","arm64-v8a"]
                   : profile === "preview"  ? ["arm64-v8a","x86_64"]
                   : ["armeabi-v7a","arm64-v8a","x86","x86_64"];
  // plugins: [["expo-build-properties", { android: { buildArchs, ... } }]]
  ```
- **If you ever need split APKs** (for example, a separate "lite" download link for Android Go phones):
  - Add a config plugin (`withAppBuildGradle`) that injects `splits.abi`.
  - Give each ABI its own versionCode, for example `versionCode*10 + abiIndex`.
  - Set `applicationArchivePath` or `buildArtifactPaths` so EAS uploads all the APKs.
  - This is more complex than a universal APK and isn't recommended unless size proves to be a real barrier.
- **Proposed `eas.json`.** Keep `preview` for QA and add a dedicated `sideload` release profile that mirrors production but outputs an APK:
  ```json
  {
    "cli": { "version": ">= 16.0.0", "appVersionSource": "remote" },
    "build": {
      "base": { "node": "22.13.0" },
      "preview":   { "extends": "base", "distribution": "internal", "channel": "preview",
                     "environment": "preview", "android": { "buildType": "apk" } },
      "sideload":  { "extends": "base", "distribution": "internal", "channel": "production",
                     "environment": "production", "autoIncrement": true,
                     "android": { "buildType": "apk" } },
      "production":{ "extends": "base", "distribution": "store", "channel": "production",
                     "environment": "production", "autoIncrement": true,
                     "android": { "buildType": "app-bundle" } }
    }
  }
  ```
  - The `node` pin follows the RN 0.87+ minimum of Node 22.13 noted in Section 3.
  - `sideload` and `production` share the `production` channel, so one EAS Update reaches both populations. This only works if their runtime versions match (see Section 10).

### Gaps
- The Expo docs don't say how EAS handles several APKs that all match `applicationArchivePath`, for example from ABI splits. Test this before relying on split APKs.
- No measured Expo SDK 58 APK sizes were found, either for universal vs per-ABI builds or for 2 vs 4 ABIs. Measure the first release build with APK Analyzer or `bundletool get-size total`.

---

## 2. Which ABIs to ship in 2026: share of 32-bit-only (armeabi-v7a) devices in South Africa and Africa, and whether RN 0.88 and Expo SDK 58 still support armeabi-v7a

### Takeaway
Expo SDK 58 and React Native still build `armeabi-v7a` by default, so 32-bit support costs nothing in tooling. No reliable primary figure for the 32-bit-only device share in South Africa was found. Low-end and Android Go phones are a known 32-bit stronghold, and the app's patients are likely to include people on budget phones. Keep `armeabi-v7a` in the sideloaded APK. After the Play launch, check the Play Console's real ABI data before dropping it.

### Cited Findings
- `expo-build-properties` (SDK 58): the default `buildArchs` is `["armeabi-v7a", "arm64-v8a", "x86", "x86_64"]` — [Expo build-properties](https://docs.expo.dev/versions/latest/sdk/build-properties/)
- SDK 58's `expo-modules-core` "ships precompiled native libraries for Android", with `.so` files "for all four ABIs" in debug and release. The changelog doesn't name the four, but the default `buildArchs` above implies they include `armeabi-v7a`. In Expo's test, a clean four-ABI debug build fell from about 80 s to about 39 s — [Expo SDK 58 changelog (15 Oct 2026)](https://expo.dev/changelog/sdk-58)
- React Native docs (0.89, Dec 2026): by default the APK contains `x86`, `x86_64`, `ARMv7a` and `ARM64-v8a` code — [React Native: signed APK](https://reactnative.dev/docs/signed-apk-android)
- No official 2026 React Native announcement about dropping 32-bit ABIs was found. Individual RN projects have chosen to ship only 64-bit ABIs. One example is a Software Mansion app whose 32-bit-only phones were crashing on start because a native dependency had no 32-bit build — [GitHub PR: ship only 64-bit ABIs](https://github.com/software-mansion-labs/private-mind/pull/556)
- A third-party blog says about 54% of 28,077 Google Play device-catalog models list `armeabi-v7a` as their primary ABI. **Caveat:** this counts device models in the catalog, not active installs, and the claim about emerging-market install bases in the same post is unsourced — [Soft9 blog](https://soft9.us/blog/android-is-still-54-percent-32-bit)
- Android Go lists both arm64-v8a and armeabi-v7a as supported platforms — [Wikipedia: Android Go](https://en.wikipedia.org/wiki/Android_Go)
- A user-filed React Native issue says some core 32-bit `.so` files, including `libhermes.so`, were not 16 KB-aligned while the 64-bit builds were. This matters little, because the 16 KB requirement applies to 64-bit devices only (see Section 4) — [RN issue #52594](https://github.com/react/react-native/issues/52594); [Android 16 KB guide](https://developer.android.com/guide/practices/page-sizes)
- Ingress (Niantic) ended 32-bit Android support on Google Play in June 2025 to "streamline our development process". The post gives no share figures — [Ingress news](https://ingress.com/news/2025-deprecate32bitclients)

### Inferences
- **Keep `armeabi-v7a` in the sideloaded APK.**
  - The cost is bigger native libraries, roughly one extra copy of Hermes, React Native and Expo `.so` files.
  - The benefit is not locking out patients on budget phones. Many low-end phones run a 32-bit userspace even on 64-bit chips. That last point is common knowledge in Android development, not something found in a source this session.
- **Drop `x86` and `x86_64` from the sideloaded APK**, as they are practically irrelevant for SA phones and tablets.
- **Decide on 32-bit using real data.**
  - After the Play launch, use the Play Console device catalog and the ABI stats in Android vitals.
  - For the sideloaded channel, log `Platform.constants` and the ABI to your backend at first run, without any PII, so you have your own measurement.
- **Check every native dependency** you add (crypto, PDF, camera and similar) for `armeabi-v7a` prebuilts. The private-mind case shows that a missing 32-bit build crashes 32-bit-only phones at startup.

### Gaps
- **No primary dataset was found** for the share of 32-bit-only Android devices in active use in South Africa or Africa in 2026. Candidates such as AppBrain, Counterpoint and the Play Console were not publicly accessible, or didn't turn up.
- No official RN 0.88 or 0.89 statement on how long `armeabi-v7a` will stay supported was found.

---

## 3. minSdkVersion and targetSdkVersion: Expo SDK 58 defaults, the 2026 Play target API requirement, and Android version share in South Africa

### Takeaway
- SDK 58 defaults are min Android 7 (API 24), target 36 and compile 37. Target 36 meets Play's August 2026 rule.
- In South Africa (StatCounter, Nov 2026, mobile and tablet), Android 7.x and older is about 0.35% of Android page views.
- Raising minSdk would exclude:
  - 26 (Android 8): about 0.35%
  - 28 (Android 9): about 1.4%
  - 29 (Android 10): about 2.4%
  - 30 (Android 11): about 7.3%
- Keep the default minSdk 24, or at most raise it to 26. Leave targetSdk at 36.

### Cited Findings
- Expo SDK reference table: SDK 58.0.0 supports Android 7+, with `compileSdkVersion` 37 and `targetSdkVersion` 36 — [Expo SDK reference](https://docs.expo.dev/versions/latest/) (as quoted in search results). An independent SDK 58 upgrade PR confirms minSdk 24 is unchanged and compileSdk moved 36 → 37 — [react-native-mlkit PR #270](https://github.com/infinitered/react-native-mlkit/pull/270)
- SDK 58 was released on 15 Oct 2026 and moves React Native from 0.86 to 0.88. RN 0.87 raised the minimum Node.js to 22.13 — [Expo SDK 58 changelog](https://expo.dev/changelog/sdk-58); Node detail via search summary of the same changelog
- React Native's current docs version is 0.89 (page updated 9 Dec 2026), so SDK 58 is one RN minor behind — [React Native docs](https://reactnative.dev/docs/signed-apk-android)
- **Google Play rules from 31 Aug 2026:**
  - New apps and app updates must target Android 16 (API 36) or higher.
  - Existing apps must target API 35 or higher to stay available to new users on newer Android versions.
  - Extensions to 1 Nov 2026 were available.
  - "Permanently private apps … intended for internal distribution only" are exempt.
  - Source: [Android Developers: Meet Google Play's target API level requirement](https://developer.android.com/google/play/requirements/target-sdk)
- Play Protect shows an "Android App Compatibility Too Low" warning when an app's `targetSdkVersion` is more than two API levels below the device's API level. This applies to **sideloaded** apps too — [Google: Play Protect warning developer guidance](https://developers.google.com/android/play-protect/warning-dev-guidance)
- **StatCounter, South Africa, Android version share for mobile and tablet, November 2026** (CSV export of page views):

  | Version | Share |
  |---|---|
  | 16 | 32.39% |
  | 17 | 14.43% |
  | 15 | 14.06% |
  | 14 | 12.68% |
  | 13 | 9.23% |
  | 12 | 7.63% |
  | 10 | 4.94% |
  | 11 | 2.27% |
  | 9 | 0.93% |
  | 8.1 | 0.76% |
  | 8.0 | 0.32% |
  | 7.0 | 0.16% |
  | 6.0 | 0.08% |
  | 7.1 | 0.04% |
  | 5.1 | 0.04% |
  | 4.4 | 0.02% |
  | 5.0 | 0.01% |

  Source: [StatCounter CSV (ZA, Nov 2026)](https://gs.statcounter.com/chart.php?device=Mobile%20%26%20Tablet&device_hidden=mobile%2Btablet&statType_hidden=android_version&region_hidden=ZA&granularity=monthly&statType=Android%20Version&region=South%20Africa&fromInt=202611&toInt=202611&fromMonthYear=2026-11&toMonthYear=2026-11&csv=1); [StatCounter page](https://gs.statcounter.com/android-version-market-share/mobile-tablet/south-africa)
- StatCounter **tablet-only** figures for South Africa are spread more widely. The September 2026 figures below come from a search-result summary, not a direct fetch:

  | Version | Share |
  |---|---|
  | 16 | 25.33% |
  | 14 | 18.79% |
  | 13 | 12.03% |
  | 15 | 11.12% |
  | 12 | 9.98% |
  | 11 | 5.78% |

  Source: [StatCounter tablet ZA](https://gs.statcounter.com/android-version-market-share/tablet/south-africa)
- Android is about 81.7–81.8% of mobile OS page views in South Africa (Oct 2026) — [StatCounter mobile OS ZA](https://gs.statcounter.com/os-market-share/mobile/south-africa)

### Inferences
- **Cumulative share each minSdk would exclude**, computed from the Nov 2026 CSV:

  | minSdk | Excludes Android versions | Share excluded |
  |---|---|---|
  | 24 | ≤6.0 | ~0.15% |
  | 26 | ≤7.1 | ~0.35% |
  | 28 | ≤8.1 | ~1.43% |
  | 29 | ≤9 | ~2.36% |
  | 30 | ≤10 | ~7.30% |
  | 31 | ≤11 | ~9.57% |
  | 32/33 | ≤12 | ~17.2% |

  These are shares of page views, which skew toward heavier browser users. The real share of devices is likely somewhat higher for old versions.
- **minSdk choice:**
  - Keep `minSdkVersion` 24, the SDK 58 default.
  - Raising it to 26 is defensible. It excludes about 0.35% of devices, and developer-verification enforcement starts at Android 8 / API 26 (see the distribution notes). In practice it gains very little, though.
  - Don't raise it above 26 without a dependency forcing it.
- **targetSdk:** keep 36, the default. Don't lower it to dodge the Android 16 behaviour changes in Section 5:
  - Play requires 36.
  - Sideloaded installs would show the "compatibility too low" warning once devices are more than two levels ahead.
- **Next target bump:**
  - Expect Play to require API 37 around Aug 2027, by analogy with the yearly cadence. This is not announced.
  - An SDK 59 or 60 upgrade will likely move targetSdk to 37. At that point the large-screen opt-out disappears (Section 5).
- **Practice tablets:** tablet OS versions in SA lag phones, with about 6% still on Android 11 in Sept 2026. The practice should buy tablets that ship with Android 15 or 16 and have a stated update policy. That makes them 16 KB-capable and current, and avoids old-OS bugs.
- **Android 17's share looks high:** 14.4% in SA only months after its 2026 release. It may reflect fast Samsung or Pixel rollouts, or a labelling quirk in StatCounter. Treat it with caution.

### Gaps
- The Expo docs table was seen only through a search summary. Before release, confirm `minSdkVersion` 24, target 36 and compile 37 in the generated `android/build.gradle`, for example by running `npx expo prebuild` locally.
- No official date for the API 37 Play requirement exists yet.

---

## 4. The 16 KB memory page size requirement: does it apply to sideloaded APKs, and are Expo SDK 58 / RN 0.88 compliant?

### Takeaway
16 KB support is a **device and OS requirement, not only a Play rule**. On 16 KB devices, unaligned native libraries run in a "compat mode" that shows a warning when the app first launches, and Google says they "won't work … in future Android releases". The sideloaded APK must therefore be compliant too. React Native has been 16 KB-ready since 0.77 (Jan 2025), and SDK 58's toolchain supports AGP 9, well past AGP 8.5.1. A default SDK 58 build should comply, but verify every release with `zipalign -c -P 16` and the APK Analyzer. This matters most for any third-party native library.

### Cited Findings
- "All apps targeting Android 15 (API level 35) and higher must support 16 KB memory page sizes on 64-bit devices on Google Play. Starting **February 1, 2027**, if your app updates don't support 16 KB memory page sizes, you won't be able to release these updates" (page as fetched Dec 2026) — [Android Developers: Support 16 KB page sizes](https://developer.android.com/guide/practices/page-sizes)
  - This **conflicts** with the earlier blog statement that "starting November 1st, 2025, new apps and updates using native C/C++ code targeting Android 15+ must support 16 KB page sizes". The current page reads as if Play's hard block on updates is now 1 Feb 2027 — [Android Developers Blog (May 2025)](https://android-developers.googleblog.com/2025/05/prepare-play-apps-for-devices-with-16kb-page-size.html)
- "If your app uses any NDK libraries, either directly or indirectly through an SDK, then you will need to rebuild your app for it to work on these 16 KB devices … Without recompiling, apps won't work on 16 KB devices in future Android releases." An app built by "a third-party app builder that uses native libraries on device" counts as using native code. React Native and Hermes fall in this category — [Android 16 KB guide](https://developer.android.com/guide/practices/page-sizes)
- **16 KB backcompat mode:** on a 16 KB kernel, apps with 4 KB-aligned ELF LOAD segments or 4 KB zip-aligned uncompressed `.so` files run in backcompat mode. They "display a warning when [the app is] first launched". The manifest property `android:pageSizeCompat` can suppress the warning. On Android 17 the system can be set to abort incompatible binaries (`bionic.linker.16kb.app_compat.enabled fatal`) — [Android 16 KB guide](https://developer.android.com/guide/practices/page-sizes)
- **Tooling:**
  - "If you update your tools to the latest versions (AGP version 8.5.1 or higher and NDK version r28 or higher) and use 16 KB-compatible prebuilt dependencies, then your app is 16 KB compatible by default."
  - NDK r28+ compiles with 16 KB alignment by default.
  - AGP ≤8.5 can fall back to `useLegacyPackaging true` (compressed `.so` files). Google warns that this makes the app take "more space when installed" and makes installs fail more often on low-storage devices.
  - Source: [Android 16 KB guide](https://developer.android.com/guide/practices/page-sizes)
- **Verification methods:**
  - The Android Studio APK Analyzer's Alignment column.
  - `check_elf_alignment.sh APK_NAME.apk`.
  - `llvm-objdump -p lib.so | grep LOAD`, where the alignment must be `2**14`.
  - `zipalign -v -c -P 16 4 APK_NAME.apk`, which should report "Verification successful".
  - On a test device, `adb shell getconf PAGE_SIZE` should return `16384`.
  - Test environments: 16 KB emulator images, or a Pixel 8 or later in developer-option 16 KB mode.
  - Source: [Android 16 KB guide](https://developer.android.com/guide/practices/page-sizes)
- React Native 0.77 (Jan 2025) is "ready to fully support 16 KB page size" — [React Native 0.77 release blog](https://reactnative.dev/blog/2025/01/21/version-0.77)
- Expo SDK 58 changelog: "Expo modules tooling is compatible with Android Gradle Plugin 9 (AGP 9)". `expo-modules-core` now ships precompiled `.so` files. The changelog makes no explicit 16 KB statement — [Expo SDK 58 changelog](https://expo.dev/changelog/sdk-58)
- `expo-build-properties` `useLegacyPackaging` (default `false`) "compresses native libraries in the APK using the legacy packaging system" — [Expo build-properties](https://docs.expo.dev/versions/latest/sdk/build-properties/)
- Expo has an FYI page on Android 16 KB page sizes — [expo/fyi android-16kb-page-sizes](https://github.com/expo/fyi/blob/main/android-16kb-page-sizes.md) (listed in search results, not fetched)

### Inferences
- **Treat 16 KB compliance as mandatory for the sideloaded APK as well as Play.** Practice tablets and newer patient phones from 2026 onwards may ship with 16 KB kernels. A compat-mode warning dialog on a medical app undermines trust.
- **Keep `useLegacyPackaging: false`**, the default.
  - With `true`, compressed `.so` files shrink the APK download. That's tempting given SA data costs.
  - But the libraries are then extracted on install, which raises installed size and risks failed installs on low-storage Android Go phones, which Google warns about.
  - Prefer trimming ABIs (Section 1) to cut download size.
- **Add a CI release gate** that runs on every release APK and AAB:
  - `zipalign -c -P 16 -v 4 app.apk`.
  - `check_elf_alignment.sh app.apk`.
  - `bundletool dump config --bundle=app.aab | grep alignment`, which should show `PAGE_ALIGNMENT_16K`.
  - Fail the release if any `arm64-v8a` or `x86_64` library is UNALIGNED.
- Third-party native modules are the realistic risk, for example SQLCipher or Realm-type databases, PDF renderers and crypto libraries. A Realm issue reported misaligned ELF files on RN 0.79.5 (see the search results).

### Gaps
- No Expo or EAS statement was found on which NDK version the SDK 58 EAS build image uses. You can set `ndk` in `eas.json`, but its default was not found. Verify the built artifacts rather than assuming.
- The exact Play enforcement timeline is inconsistent between Google sources: Nov 2025 vs 1 Feb 2027 for blocking updates. Re-check the Play Console's warning banner at upload time.

---

## 5. Android 15/16 behaviour changes for a React Native app: edge-to-edge, predictive back, and Android 16's large-screen orientation and resizability changes

### Takeaway
- **Edge-to-edge:** always on with targetSdk 36. Expo SDK 54+ builds it into React Native, the old `edgeToEdgeEnabled` flag no longer does anything, and you can't opt out on Android 16. Use safe-area insets everywhere.
- **Predictive back:** turned on by the system for API 36 apps on Android 16. Expo's `predictiveBackGestureEnabled` defaults to `false`, which is a temporary opt-out.
- **Large screens:** on displays of **sw600dp and up** (most tablets), Android 16 ignores `screenOrientation` portrait or landscape locks, `resizeableActivity=false` and aspect-ratio limits for API 36 apps. A manifest opt-out exists only until the app targets API 37. The app's current `orientation: "default"` is the right choice: make tablet layouts responsive rather than locking portrait.

### Cited Findings
- **Edge-to-edge:**
  - Android 15 enforced edge-to-edge for apps targeting API 35, with an opt-out through `windowOptOutEdgeToEdgeEnforcement`.
  - For apps targeting API 36, that attribute "is deprecated and disabled, and your app can't opt-out". It still works when an API 36 app runs on an Android 15 device.
  - Source: [Android 16 behavior changes (apps targeting 16)](https://developer.android.com/about/versions/16/behavior-changes-16)
- With Expo SDK 54 and RN 0.81 targeting Android 16, "edge-to-edge will be enabled in all Android apps, and cannot be disabled", and the `edgeToEdgeEnabled` app.json property "will have no effect". Expo moved off `react-native-edge-to-edge` to React Native's built-in `enableEdgeToEdge` Gradle property — [Expo SDK 54 changelog](https://expo.dev/changelog/sdk-54); [Expo blog: edge-to-edge streamlined](https://expo.dev/blog/edge-to-edge-display-now-streamlined-for-android)
- The SDK 58 app-config reference no longer lists `edgeToEdgeEnabled` — [Expo app config reference (v58)](https://docs.expo.dev/versions/latest/config/app/)
- **Predictive back:**
  - For API 36 apps on Android 16+, the "predictive back system animations (back-to-home, cross-task, and cross-activity) are enabled by default". `onBackPressed` is not called, and `KEYCODE_BACK` is no longer dispatched.
  - You can opt out temporarily with `android:enableOnBackInvokedCallback="false"`.
  - Source: [Android 16 behavior changes](https://developer.android.com/about/versions/16/behavior-changes-16)
- Expo `android.predictiveBackGestureEnabled`: "Enable your app to use the predictive back gesture on Android 13 (API level 33) and later". It defaults to `false` — [Expo app config reference](https://docs.expo.dev/versions/latest/config/app/)
- **Large screens:**
  - For apps targeting API 36, "orientation, resizability, and aspect ratio restrictions no longer apply on displays with smallest width >= 600dp".
  - Ignored: `screenOrientation`, `resizableActivity`, `minAspectRatio`, `maxAspectRatio`, `setRequestedOrientation()` and `getRequestedOrientation()`. Portrait and landscape values, including the sensor and user variants, are ignored.
  - Exceptions: games (by `android:appCategory`), users who opt in through the device's aspect-ratio settings, and screens below sw600dp.
  - Temporary opt-out: `<property android:name="android.window.PROPERTY_COMPAT_ALLOW_RESTRICTED_RESIZABILITY" android:value="true"/>` on an activity or the application. It "won't apply when targeting API level 37".
  - Allowing rotation "results in more activity re-creation", so preserve UI state.
  - Source: [Android 16 behavior changes](https://developer.android.com/about/versions/16/behavior-changes-16)
- **Other API 36 changes that could matter:**
  - `elegantTextHeight` is ignored.
  - `scheduleAtFixedRate` runs at most one missed execution.
  - `BODY_SENSORS` is replaced by granular `android.permissions.health.*` permissions.
  - Local Network Protection is opt-in now, with enforcement planned in a later release. It affects LAN traffic such as `192.168.x.x` APIs. This matters if the tablets ever talk to an on-premises server.
  - Source: [Android 16 behavior changes](https://developer.android.com/about/versions/16/behavior-changes-16)

### Inferences
- **Edge-to-edge:**
  - Remove any `react-native-edge-to-edge` dependency or `edgeToEdgeEnabled` setting.
  - Wrap screens with `react-native-safe-area-context` (`SafeAreaProvider` and `useSafeAreaInsets`).
  - Test with 3-button navigation as well as gesture navigation on Android 15 and 16. Bottom buttons hidden under the navigation bar are the classic bug.
- **Predictive back:**
  - The current `predictiveBackGestureEnabled: false` is a valid short-term opt-out on Android 16, because it presumably maps to `enableOnBackInvokedCallback=false`.
  - Plan to switch it to `true` once expo-router or react-navigation back handling has been tested. That's especially important for any screen that intercepts back with `BackHandler`, such as an unsaved-form confirmation in patient questionnaires.
  - Google calls the opt-out temporary, so it may stop working at a future target SDK.
- **Tablets:**
  - Don't add a portrait lock expecting it to hold on tablets. It is ignored on sw600dp+ for target 36, and the opt-out dies at target 37.
  - Keep `orientation: "default"` and build layouts that work in both orientations. Make sure form state survives rotation, because activity re-creation will happen.
  - A portrait lock for phones only (below 600dp) is still possible at runtime if wanted.
- If a temporary large-screen opt-out is ever needed, it takes a small config plugin (`withAndroidManifest`) that adds the `<property>` under `<application>`. Expo has no first-class field for it.

### Gaps
- No source confirmed exactly what manifest output Expo's `predictiveBackGestureEnabled: false` produces, or how RN 0.88's `BackHandler` behaves with predictive back turned on. Test on an Android 16 device.
- No Expo SDK 58 statement was found on built-in support for Android 16 large-screen changes beyond app-config `orientation`.

---

## 6. APK size and performance: Hermes, R8 and resource shrinking, trimming assets, image formats, typical size, and startup on low-end devices

### Takeaway
SDK 58 turns on R8 minification for release builds by default. Add `enableShrinkResourcesInReleaseBuilds: true`. Keep `enableBundleCompression: false` so the Hermes bytecode stays uncompressed for faster startup. Trim ABIs in the sideloaded APK. Use one variable font instead of many weights, now supported in SDK 58. Use WebP or AVIF assets through `expo-image`. Biggest size levers, roughly in order: ABIs, then native dependencies, then assets.

### Cited Findings
- SDK 58: "R8 is enabled by default for release builds via `android.enableMinifyInReleaseBuilds=true` in `gradle.properties`", using `proguard-android-optimize.txt`. You can opt out with `enableMinifyInReleaseBuilds: false`. "Libraries that rely on reflection may need ProGuard keep rules" — [Expo SDK 58 changelog](https://expo.dev/changelog/sdk-58)
- **`expo-build-properties` (SDK 58) Android options:**
  - `enableShrinkResourcesInReleaseBuilds`: removes unused resources; use it with minify.
  - `enablePngCrunchInReleaseBuilds`: default `true`, and it "may inflate already-compressed PNGs".
  - `enableBundleCompression`: default `false`. It compresses the JS bundle, giving a "smaller APK, possibly slower startup".
  - `extraProguardRules`: appends keep rules.
  - `packagingOptions` (`exclude`, `pickFirst`, `doNotStrip`, `merge`).
  - `webpEnabled`: default `true`. It applies to RN `<Image>` and "doesn't affect `expo-image`".
  - `useHermesV1`: default `true`. Legacy Hermes requires building React Native from source.
  - `buildExpoModulesCoreFromSource`: default `false`, so precompiled libraries are used.
  - Source: [Expo build-properties](https://docs.expo.dev/versions/latest/sdk/build-properties/)
- **Other SDK 58 changes:**
  - `expo-font` adds variable-font support on Android, iOS and web.
  - Expo Modules 2.0 (beta) beat TurboModules in all twelve Android microbenchmarks; a no-argument call took 112 ns vs 2,837 ns.
  - `LazyColumn` and `LazyRow` now virtualize.
  - `expo-updates` adds `maxUpdatesToKeep`.
  - Source: [Expo SDK 58 changelog](https://expo.dev/changelog/sdk-58)
- React Native docs: ProGuard or R8 "can slightly reduce the size of the APK", and "often requires configuration specific to each native library" — [React Native: signed APK](https://reactnative.dev/docs/signed-apk-android)
- With 16 KB ELF alignment and `extractNativeLibs=false`, there is "a slight increase in your app's binary size" — [Android 16 KB guide](https://developer.android.com/guide/practices/page-sizes)

### Inferences
- **Proposed `expo-build-properties` block:**
  ```json
  ["expo-build-properties", {
    "android": {
      "enableMinifyInReleaseBuilds": true,
      "enableShrinkResourcesInReleaseBuilds": true,
      "enablePngCrunchInReleaseBuilds": false,
      "enableBundleCompression": false,
      "useLegacyPackaging": false,
      "usesCleartextTraffic": false,
      "networkInspector": false,
      "buildArchs": ["armeabi-v7a", "arm64-v8a"]
    }
  }]
  ```
  - `enablePngCrunchInReleaseBuilds: false` assumes the assets are pre-optimized.
  - `networkInspector: false` is worth checking: the docs say only that it "enables the Network Inspector" (default `true`). Turning it off in release is a hardening and size choice; confirm it has no effect on functionality.
  - `buildArchs` should be set per profile through `app.config.ts`, as in Section 1.
- **R8 keep rules:** test the release APK thoroughly, because R8 is now on by default. Add `extraProguardRules` for any reflection-based library that breaks. Crash reporting needs the R8 mapping file uploaded, for example from Sentry's Expo plugin.
- **Locales:** if the app ships only English, plus perhaps Afrikaans, isiZulu and isiXhosa, AndroidX and Play-services resources for about 80 other languages can be stripped. That needs a config plugin that adds Gradle `androidResources { localeFilters ... }` (older AGP used `resConfigs`). This is unverified for AGP 9; check the AGP docs. Use the app config `locales` field for a localized app name.
- **Assets:**
  - Convert large PNG and JPEG images to WebP, or AVIF on Android 12+, and display them with `expo-image`.
  - Use a single variable font file instead of 4–6 static weights.
  - Use an icon font subset or SVGs instead of a full icon pack's TTF. Full packs often add hundreds of kB; that figure is general knowledge, not sourced here.
- **Low-end and Android Go startup** (2–3 GB RAM). These tips come from general RN practice and were not re-verified this session:
  - Keep the Hermes bytecode bundle uncompressed (above).
  - Defer non-critical module initialization out of the root layout.
  - Avoid large static JSON in the bundle.
  - Use list virtualization (FlashList or LegendList).
  - Keep the splash screen visible until fonts and auth state are ready.
  - Avoid heavy blur, shadow and animation work on first render.
  - Profile on a real low-end device. Measure with `adb shell am start -W` and look at cold-start TotalTime.
  - Consider Baseline Profiles only if they're supported for your setup. This is unverified.

### Gaps
- **No authoritative "typical Expo SDK 58 APK size" figure was found.** Measure the first release build per ABI with APK Analyzer.
- No official Expo guidance was found on locale filtering for SDK 58 / AGP 9, or on Baseline Profile support in Expo.
- No published startup benchmarks for SDK 58 on Android Go-class devices were found.

---

## 7. Signing: APK signature schemes v2, v3 and v4, the EAS-managed keystore and its backup, reusing the key as the Play app signing key, and a versionCode strategy across sideload and Play

### Takeaway
The single most important decision: **the keystore that signs the first sideloaded APK must become the Play App Signing key**. New Play apps are auto-enrolled with a Google-generated key unless you change it before the first open-testing or production rollout. If that happens, Play can never update the sideloaded installs. Back up the EAS keystore offline on day one. Keep one monotonically increasing `versionCode` shared by sideload and Play builds of the same package.

### Cited Findings
- **Play App Signing for new apps:**
  - New apps "are automatically enrolled in quantum-ready hybrid signing with Google-generated keys".
  - Before a release rolls out to open testing or production, you can change this to reuse another app's key or "provide a copy of your app signing key", using the encrypted export from the **PEPK tool**.
  - "For maximum security, your upload key and app signing key should be different."
  - A self-managed app signing key "cannot be reset if you manage it yourself and lose it."
  - Source: [Play Console Help: Use Play App Signing](https://support.google.com/googleplay/android-developer/answer/9842756)
- **Key requirements:** upload key RSA ≥2048 bits; Google-generated app signing key RSA 4096; custom app signing key RSA ≥2048 — [Play App Signing](https://support.google.com/googleplay/android-developer/answer/9842756)
- **Key upgrades:** you can request a key upgrade "for all installs on Android 17 (API level 37) or higher". Rotation is enforced through v3.1 on Android 13–16 and v3.2 on Android 17+. API providers authenticate by the app signing key fingerprint, so register the Google-held fingerprint — [Play App Signing](https://support.google.com/googleplay/android-developer/answer/9842756)
- **EAS:**
  - `eas build` produces an artifact "signed with the keystore currently associated with your application".
  - Download it with `eas credentials` → Android → profile → `credentials.json: Upload/Download…` → "Download credentials from EAS to credentials.json".
  - Keep the keystore private and never commit it.
  - Under Play App Signing, a lost upload key can be reset through Google support, and the new certificate becomes valid 72 hours later.
  - Source: [Expo: App credentials](https://docs.expo.dev/app-signing/app-credentials/)
- **EAS `credentialsSource`:** `remote` (EAS-managed, the default) or `local` (`credentials.json`) — [Expo eas.json reference](https://docs.expo.dev/eas/json/)
- **apksigner** picks signature schemes v1, v2, v3 and v4 by default based on `--min-sdk-version` and `--max-sdk-version`, which default to the manifest `minSdkVersion`:
  - v3 supports key rotation through a signing-certificate lineage (`apksigner rotate`). Rotated keys are used with the v3.1 block on Android 13+ by default.
  - v4 "produces a signature in a separate file (`apk-name.apk.idsig`)".
  - Check with `apksigner verify [--print-certs] app.apk`.
  - Source: [Android Developers: apksigner](https://developer.android.com/tools/apksigner)
- Android 11 requires APK Signature Scheme v2 for apps targeting API 30+ — [Android target-SDK migration notes](https://developer.android.com/google/play/requirements/target-sdk)
- **EAS versioning:**
  - With `cli.appVersionSource: "remote"`, EAS stores `android.versionCode`, and app-config values are ignored.
  - `autoIncrement` bumps it.
  - `eas build:version:set` seeds it, and `eas build:version:sync` writes it back locally.
  - Set the user-facing `version` manually. Expo warns that duplicate version numbers are a common cause of store rejections.
  - Source: [Expo: App version management](https://docs.expo.dev/build-reference/app-versions/)
- **Distribution notes** (cross-reference): developer verification requires registering the package name and signing-key SHA-256, and "If you lose your signing key you won't be able to register your packages" — see `distribution_apk_play_ios.md` citing [Android developer verification FAQ](https://developer.android.com/developer-verification/guides/faq)

### Inferences
- **Key plan:**
  1. Let EAS generate keystore **A** on the first sideload build, or generate it yourself with RSA 4096 and upload it to EAS.
  2. On day one, download `credentials.json` and the `.jks`. Store them in two places: the practice's password manager or vault, plus an encrypted offline copy. Record the alias, both passwords and the SHA-256 fingerprint from `keytool -list -v` or `apksigner verify --print-certs`.
  3. Register keystore A's SHA-256 for developer verification.
  4. When creating the Play app, **before any open-testing or production rollout**, choose "provide a copy of your app signing key" and upload A with PEPK.
  5. Optionally create upload key **B**, which Google recommends, for AAB uploads. Keep A for sideloaded APKs. In EAS this means the `production` profile uses `credentialsSource: "local"` with B, or a second EAS credential set, while `sideload` keeps A. The simpler but less secure alternative is to keep using A as the upload key.
  6. After the Play launch, you could stop building sideloaded APKs on EAS and distribute Play's signed universal APK (from Play Console), which carries the same key A.
- **Signature schemes:** with minSdk 24, v1 (JAR) signing is unnecessary for platform verification. AGP and EAS will produce v2 and/or v3. v4 only matters for `adb` incremental installs and isn't needed for sideloading. Verify each release with `apksigner verify --verbose --print-certs app.apk`, and publish the certificate SHA-256 on the download page.
- **Don't request a Play key upgrade** while sideloaded installs exist, at least until you've confirmed that rotated-key Play builds still upgrade APKs signed with A. Rotation lineage (v3.x) is designed to allow this, but that was not verified for this flow.
- **versionCode strategy:**
  - Use **one shared, monotonically increasing `versionCode` per package** for both sideload and Play builds. Android refuses installs with a lower versionCode (a downgrade). That's general Android behaviour, not re-sourced here.
  - EAS remote versioning should share the counter across profiles for the same application ID, but the Expo docs don't say so explicitly. Verify on the second build.
  - Put `autoIncrement: true` on both `sideload` and `production`.
  - Never make a Play build with a versionCode below the latest sideloaded APK. Seed with `eas build:version:set` if needed.
  - Keep `version` (for example `1.4.0`) identical between the sideload APK and the Play AAB that ship the same native code. That makes support and the minimum-version check (Section 10) simple.

### Gaps
- The Play App Signing page no longer names the "Export and upload a key from Java keystore" option explicitly; it describes PEPK and "provide a copy". Confirm the current Play Console UI when creating the app.
- It isn't confirmed whether EAS remote `versionCode` is one counter per application ID or per profile.
- No source was found on exactly which signature schemes EAS release APKs carry for minSdk 24. Check with `apksigner verify -v`.

---

## 8. Sideload install experience on Android 14–16: per-source "install unknown apps", Play Protect scanning and warnings, the South Africa fraud-protection pilot, checksums, and hosting

### Takeaway
Play Protect sees a new, low-install, sideloaded app as "unknown". Patients will likely get an **"App Scan Recommended"** or **"Send App for Security Check"** prompt, which appeals can't remove. South Africa is in the **enhanced fraud protection pilot** (since early 2025). It **hard-blocks** sideloaded installs from browsers, messaging apps and file managers if the app declares `RECEIVE_SMS`, `READ_SMS`, a notification listener or accessibility services. The build must never contain those permissions, so block them explicitly in `app.json`. Keep targetSdk current and permissions minimal. File a Play Protect appeal only if the app is actually flagged as harmful.

### Cited Findings
- **Play Protect warning types and triggers for apps installed outside Play:**
  - **App Scan Recommended:** "Play Protect hasn't seen this app before."
  - **Send App for Security Check:** for unknown apps. Appeals "are not relevant and won't remove this message".
  - **Harmful App Blocked:** for apps identified as Potentially Harmful Applications.
  - **App Blocked to Protect Your Device:** for apps from internet-sideloading sources (browsers, messaging apps, file managers) that declare RECEIVE_SMS, READ_SMS, a notification listener or accessibility permissions.
  - **Android App Compatibility Too Low:** when targetSdk is more than two levels below the device.
  - Source: [Google: Play Protect warning developer guidance](https://developers.google.com/android/play-protect/warning-dev-guidance)
- **Recommendations from Google:** target the latest API level; request minimum permissions; use the SMS Retriever or User Consent APIs instead of READ_SMS; declare `isAccessibilityTool` only when the app really is one; use valid standard APK and ZIP headers — [Play Protect developer guidance](https://developers.google.com/android/play-protect/warning-dev-guidance)
- **Appeals:** apps not on Play use https://support.google.com/googleplay/android-developer/contact/protectappeals, and only after confirming the app isn't PHA or MUwS. Apps on Play use https://support.google.com/googleplay/android-developer/answer/2477981 — [Play Protect developer guidance](https://developers.google.com/android/play-protect/warning-dev-guidance)
- **The fraud-protection pilot:**
  - In early 2025 Google expanded the enhanced fraud protection pilot, built with Singapore's CSA, to markets including **South Africa**, Brazil, India, Kenya and Nigeria.
  - It auto-blocks installs of apps that request permissions often abused for financial fraud, such as SMS and notification or accessibility access, when installed from internet sources.
  - Google reported "10 million devices" protected from "36 million risky installation attempts".
  - These are secondary press summaries — [Certo Software](https://www.certosoftware.com/insights/google-cracks-down-on-sideloaded-apps-with-new-ai-powered-security/); [9to5Google (Jan 2025)](https://9to5google.com/2025/01/29/google-play-protect-calls/); [Business Standard](https://www.business-standard.com/technology/tech-news/google-play-protect-s-new-tools-enhances-app-security-on-android-details-125013000970_1.html)
- **Anecdotal:** one developer reports a sideloaded APK hard-blocked in a pilot market because it declared a NotificationListener. The fix was to omit that service from the sideloaded build — [GitHub PR (LFM3Pocket #348)](https://github.com/NotCherry/LFM3Pocket/pull/348)
- Play Protect "automatically scans every app … no matter the download source". Hosting, QR and SHA-256 practices are in the distribution notes — `distribution_apk_play_ios.md`

### Inferences
- **Build-config actions:**
  - Extend `android.blockedPermissions` so that no library can add risky permissions:
    - `android.permission.READ_SMS`
    - `android.permission.RECEIVE_SMS`
    - `android.permission.SEND_SMS`
    - `android.permission.BIND_NOTIFICATION_LISTENER_SERVICE`
    - `android.permission.BIND_ACCESSIBILITY_SERVICE`
    - `android.permission.REQUEST_INSTALL_PACKAGES` (unless chosen per Section 10)
    - `android.permission.QUERY_ALL_PACKAGES`
    - `android.permission.READ_CALL_LOG`
    - Keep the existing `SYSTEM_ALERT_WINDOW` and `RECORD_AUDIO`.
  - Check the merged manifest of every release with `aapt2 dump permissions app.apk` or APK Analyzer.
  - For OTP login, use the SMS Retriever or User Consent API, or email or WhatsApp links, never READ_SMS.
- **Reducing "unknown app" friction:**
  - Keep the same signing key and package name over time.
  - Register the package and key for developer verification.
  - Target the latest API level.
  - Get onto Play as soon as practical. A Play-listed package with installs builds Play Protect familiarity.
  - On the QR landing page, tell patients they may see a "scan app" prompt and should tap scan or send. Show screenshots.
- **Integrity on the download page:** publish the APK's SHA-256 (`Get-FileHash app.apk -Algorithm SHA256` or `sha256sum`) and the signing-certificate SHA-256 (`apksigner verify --print-certs`). Practice staff can check both at install time on tablets.
- **Hosting:** EAS `distribution: internal` gives a shareable expo.dev URL, but the distribution notes recommend a practice-domain HTTPS page with a stable "latest" redirect. This config supports either: download the EAS artifact and re-host it.

### Gaps
- No official 2026 Google page was found that lists the current pilot countries and exact permission triggers. The developer guidance page lists the permissions but no countries.
- No published processing time for Play Protect appeals was found.
- The wording of Android 14–16 per-source "Install unknown apps" prompts is not re-verified here; see the distribution notes.

---

## 9. In-app updates for sideloaded APKs: EAS Update for JavaScript, a minimum-version check for native changes, and REQUEST_INSTALL_PACKAGES with its Play policy implications

### Takeaway
- **JavaScript-only changes:** use **EAS Update**, with a `channel` on each build profile and a `runtimeVersion` policy of `fingerprint` (or `appVersion`). Incompatible JS then never reaches an old native build.
- **Native changes in the sideloaded build:** use a server-side minimum-version check that opens the HTTPS download page with `Linking.openURL`. That needs no special permission.
- **Avoid an in-app APK installer.** `REQUEST_INSTALL_PACKAGES` is not a permitted use for self-updating on Play, and Play policy targets apps that "self update using any method other than Google Play". If you build one for the sideloaded build anyway, strip it from the Play build at config time.

### Cited Findings
- **Runtime versions:**
  - The runtime version "guarantees that an update is compatible with a build's native code".
  - Policies include `appVersion`, which bumps whenever the app version changes, and `fingerprint`, which bumps "whenever anything that may impact the native runtime changes" and makes incompatible updates "extremely unlikely" at the cost of more builds.
  - You can also set a manual string, and per-platform values override the top-level one.
  - If an incompatible update loads, `expo-updates` "may detect an error and attempt to roll back".
  - Source: [Expo: Runtime versions](https://docs.expo.dev/eas-update/runtime-versions/)
- EAS `channel`: "The Expo Update channel where this build will look for updates" (no effect for development clients) — [Expo eas.json reference](https://docs.expo.dev/eas/json/)
- SDK 58 adds `updates.maxUpdatesToKeep` — [Expo SDK 58 changelog](https://expo.dev/changelog/sdk-58)
- **Play policy on REQUEST_INSTALL_PACKAGES:**
  - Permitted core purposes: web browsing or search; communication with attachments; file sharing, transfer or management; enterprise device management; backup and restore; device migration.
  - Core functionality must include "Sending or receiving app packages, AND enabling user-initiated installation".
  - Use of the permission requires a Permissions Declaration Form, and violations "may be removed from Google Play".
  - The FAQ cites "protecting users from apps that self update using any method other than Google Play's update mechanism".
  - Self-updating is **not** a permitted use.
  - Source: [Play Console Help: REQUEST_INSTALL_PACKAGES policy](https://support.google.com/googleplay/android-developer/answer/12085295)

### Inferences
- **Recommended update architecture:**
  1. `runtimeVersion: { "policy": "fingerprint" }`, or `appVersion` if you prefer human-readable control. Use the same value for `sideload` and `production` builds of the same native code, so both receive the same OTA.
  2. `sideload` and `production` both use `channel: "production"`, and `preview` uses `channel: "preview"`. Stage risky OTAs with EAS Update rollouts.
  3. A backend endpoint such as `GET /app/min-version?platform=android&dist=sideload|play` returns `{minVersionCode, latestVersionCode, downloadUrl}`.
     - On launch and on resume, compare against `expo-application`'s `nativeBuildVersion`.
     - If the installed build is below the minimum, show a blocking screen. If it's only below the latest, show a soft prompt.
     - The prompt opens the HTTPS download page with `Linking.openURL` on the sideload build, or `market://details?id=…` and Play In-App Updates on the Play build.
  4. Handle the move from sideload to Play: once the Play app exists with the same key (Section 7), the sideload build's prompt can point patients to the Play listing. Installing from Play then upgrades in place, because the signature and package match and the versionCode is higher.
- **If you still want in-app download and install for the sideloaded build**, for example on practice tablets:
  - You need `REQUEST_INSTALL_PACKAGES`, a `FileProvider`, and an `ACTION_VIEW`/`PackageInstaller` intent through `expo-intent-launcher` or a small native module.
  - The user must also grant "Install unknown apps" to your app.
  - Gate the permission through `app.config.ts`: add it only when `EAS_BUILD_PROFILE === "sideload"`, and put it in `blockedPermissions` for `production`. That keeps the Play AAB clean.
  - The extra permission also increases the risk of Play Protect suspicion. For managed practice tablets, an MDM is the cleaner route.

### Gaps
- No current Expo-maintained library for installing APKs in-app was found. Libraries such as `react-native-apk-installer` were not evaluated for New Architecture or SDK 58 compatibility.
- The full wording of Play's Device and Network Abuse policy on self-updating wasn't fetched. Only the REQUEST_INSTALL_PACKAGES FAQ wording is cited.

### Consolidated release checklist (from Sections 1–9)
1. **Config:**
   - Add `expo-build-properties` with the Section 6 block.
   - Convert to `app.config.ts` for per-profile `buildArchs`, permissions and env.
   - Add `channel` and `runtimeVersion`.
   - Extend `blockedPermissions` (Section 8).
   - Keep `orientation: "default"` and `allowBackup: false`.
2. **SDK levels:** confirm minSdk 24 (or 26), target 36 and compile 37 in the prebuild output.
3. **Signing:**
   - Back up keystore A offline and record its SHA-256.
   - Register it for developer verification.
   - When creating the Play app, provide key A as the app signing key before any open or production rollout.
4. **Versioning:**
   - `appVersionSource: remote` with `autoIncrement` on the `sideload` and `production` profiles.
   - Confirm the versionCode increases across profiles.
   - Bump `version` manually for each native release.
5. **Build:** run `eas build -p android --profile sideload` for the APK and `--profile production` for the AAB.
6. **Verify each artifact:**
   - `apksigner verify --verbose --print-certs` checks the expected certificate SHA-256.
   - `zipalign -c -P 16 -v 4` should report "Verification successful".
   - `check_elf_alignment.sh` should report ALIGNED.
   - `aapt2 dump permissions` should show no SMS, notification-listener, accessibility or install permissions.
   - Check the size in APK Analyzer.
   - For the AAB, `bundletool dump config` should show `PAGE_ALIGNMENT_16K`.
7. **Test matrix:**
   - A low-end 32-bit Android Go phone.
   - A mid-range phone on Android 14.
   - An Android 16 phone with gesture navigation and one with 3-button navigation.
   - An sw600dp+ tablet on Android 16, rotated both ways mid-form.
   - A 16 KB device or emulator (`getconf PAGE_SIZE` = 16384), checking that no compat dialog appears.
   - A fresh sideload install from the QR page in Chrome, to see the Play Protect prompts.
   - An upgrade install over the previous APK.
   - An R8 release smoke test of every screen.
8. **Publish:**
   - Upload the APK to the practice HTTPS page.
   - Update the "latest" redirect and the QR code.
   - Publish the APK SHA-256 and certificate SHA-256.
   - Bump `minVersionCode` on the backend only after the APK is live.
9. **OTA:** run `eas update --channel production` for JS-only fixes, and confirm that runtime-version matching reaches both sideloaded and Play installs.
