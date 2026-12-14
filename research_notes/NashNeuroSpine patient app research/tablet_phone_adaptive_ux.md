# Phone + Tablet Adaptive UX for an Expo SDK 58 / Expo Router Patient Portal, plus Shared Clinic Intake Tablets (research as of 14 Dec 2026)

Scope notes: covers adaptive layout rules, component patterns, accessibility, kiosk operation and a device test matrix. It does not cover framework choice or Android build configuration (APK/AAB, ABIs, signing). Sources were read 14 Dec 2026. Where a source was a search-engine summary rather than a page I read in full, this is flagged.

Version context: Expo SDK 58 was released 15 Oct 2026, moving React Native from 0.86 to 0.88 ([Expo SDK 58 changelog](https://expo.dev/changelog/sdk-58)). The React Native docs site currently shows 0.89 as the latest release ([RN Text docs](https://reactnative.dev/docs/text)). Expo Router 58 notes are dated 30 Nov 2026 ([Expo blog](https://expo.dev/blog/expo-router-sdk-58-even-more-native)).

---

## 1. Google's Android adaptive app quality guidelines (Tiers 1-3) and window size classes

### Takeaway
Google's "adaptive app quality guidelines" replaced the older "large screen app quality guidelines". Tier 3 ("Adaptive ready") is the baseline Google Play expects on large screens. It requires: running full screen with no letterboxing, keeping state across rotation, fold and resize (including typed text and scroll position), working in multi-window mode, and basic keyboard, mouse and stylus support. Tier 2 ("Adaptive optimized") adds layouts driven by window size classes (compact <600dp, medium 600-839dp, expanded 840-1199dp, plus new large and extra-large classes), navigation rails, form fields that don't stretch to full width, 48dp touch targets and Tab/arrow-key navigation.

### Cited Findings
**Structure and status of the guidelines**
- The adaptive app quality guidelines "replace and extend the guidance formerly provided in the large screen app quality guidelines". The archive lists "2026-01-21 — Large screen app quality guidelines" and "2026-04-07 — Tier 2" as previous versions, so the current text dates from after April 2026 — [Android Developers: Adaptive app quality](https://developer.android.com/docs/quality-guidelines/adaptive-app-quality)
- Tier 3 (basic) "Adaptive ready": "Your app runs full screen (or full window in multi-window mode) on all devices, but app layout might not be ideal. The app is not letterboxed; it does not run in compatibility mode. Users can complete critical task flows… The app provides basic support for external input devices, including keyboard, mouse, trackpad, and stylus." Tier 3 "defines the baseline quality standard for apps on foldables and large screens on Google Play". Tiers 2 and 1 "help your app qualify for enhanced promotion and store badging" — [Adaptive app quality](https://developer.android.com/docs/quality-guidelines/adaptive-app-quality)
- Tier 2 (better) "Adaptive optimized": "layout optimizations for all screen sizes and device configurations along with enhanced support for external input devices". Tier 1 (best) "Adaptive differentiated": "supports multitasking, foldable postures, drag and drop, and stylus input". Completing Tier 2 or Tier 1 makes an app eligible for a "Google Play Large Screen Badge" — [Adaptive app quality](https://developer.android.com/docs/quality-guidelines/adaptive-app-quality)
- Google asks developers to upload tablet and foldable screenshots to the Play listing, in both square (1:1) and wide (4:3 landscape or 3:4 portrait) formats — [Adaptive app quality](https://developer.android.com/docs/quality-guidelines/adaptive-app-quality)

**Tier 3 requirements (baseline)**
- Config_Changes: "App fills the available display area… Content does not overflow… App is not letterboxed… App handles configuration changes and retains or restores its state as the device goes through configuration changes such as device rotation, folding and unfolding, and window resizing in split-screen and desktop windowing modes". Examples given: "Scroll position of scrollable fields is maintained; Text typed into text fields is retained and the keyboard state is restored" — [Tier 3](https://developer.android.com/docs/quality-guidelines/adaptive-app-quality/tier-3)
- Config_Combinations: the app must handle combinations, e.g. "window resizing followed by device rotation". Test T-Config_State: "Text entry fields: Enter text in multiple fields. Rotate the device… resize the app window in multi-window mode… Verify… Previously entered text is retained in input fields" — [Tier 3](https://developer.android.com/docs/quality-guidelines/adaptive-app-quality/tier-3)
- Multi-Window_Functionality: "App is fully functional in multi-window mode." Multi-Resume: the app keeps updating when it is not the top focused app, and it releases and regains the camera and microphone in multi-window mode — [Tier 3](https://developer.android.com/docs/quality-guidelines/adaptive-app-quality/tier-3)
- Camera_Preview: "App provides camera preview in landscape and portrait orientations… and multi-window mode. Preview is properly proportioned and in the correct orientation". This matters if the app photographs ID or medical aid cards — [Tier 3](https://developer.android.com/docs/quality-guidelines/adaptive-app-quality/tier-3)
- Keyboard_Input: "App supports text input using external keyboard and switches between physical and virtual keyboards without relaunching the app". Mouse_Trackpad_Basic: click, select (radio buttons, checkboxes, text) and scroll — [Tier 3](https://developer.android.com/docs/quality-guidelines/adaptive-app-quality/tier-3)
- Stylus_Basic: "Basic stylus input is the same as touch input… automatically enabled for all apps". Stylus_Text_Input: "On Android 14 (API level 34) and higher, users can write and edit text in text input fields using a stylus… EditText components support input using a stylus by default". The test expects that "The software keyboard shouldn't appear" during stylus handwriting — [Tier 3](https://developer.android.com/docs/quality-guidelines/adaptive-app-quality/tier-3)
- T-Config_Orientation says to test on sw ≥ 600dp devices, including the 1:1 and 4:3 foldable emulators, which support "All device orientations regardless of orientation restrictions set with the android:screenOrientation" — [Tier 3](https://developer.android.com/docs/quality-guidelines/adaptive-app-quality/tier-3)

**Tier 2 requirements (optimized)**
- Responsive_adaptive_layouts: "Implementation of adaptive layouts is determined by window size classes". Suggested patterns: "Leading-edge navigation rails that expand on larger window sizes into full navigation panels; Grid layouts that scale the number of columns…; Columns of text on large screens… Create multi-pane layouts (where appropriate)" (canonical layouts such as list-detail) — [Tier 2](https://developer.android.com/docs/quality-guidelines/adaptive-app-quality/tier-2)
- UI_Secondary_Elements: "Bottom sheets are not full width on large screens. (Apply a maximum width to avoid stretching.)… Buttons are not full width on large screens… Text fields and boxes don't stretch to full width on large screens… Small edit menus or modals don't cover the entire screen… Navigation rails replace navigation bars for better ergonomics on large screens… Navigation drawers are updated to expanded navigation rails" — [Tier 2](https://developer.android.com/docs/quality-guidelines/adaptive-app-quality/tier-2)
- Touch_Targets: "Touch targets are at least 48dp". Drawable_Focus: custom interactive elements need a visible focused state when not in touch mode — [Tier 2](https://developer.android.com/docs/quality-guidelines/adaptive-app-quality/tier-2)
- Keyboard_Navigation: "The main task flows in the app support keyboard navigation, including Tab and arrow key navigation". Keyboard_Shortcuts: select/cut/copy/paste/undo/redo. Keyboard_Exit: Esc "Closes modals, dialogs, pop-ups, and menus". Also required: Context_Menus on right-click, Content_Zoom (Ctrl+scroll and pinch) and Hover_States — [Tier 2](https://developer.android.com/docs/quality-guidelines/adaptive-app-quality/tier-2)

**Window size classes**
- Width classes: Compact <600dp ("99.96% of phones in portrait"); Medium 600-839dp ("93.73% of tablets in portrait, most large unfolded inner displays in portrait"); Expanded 840-1199dp ("97.22% of tablets in landscape"); Large 1200-1599dp ("Large tablet displays"); Extra-large ≥1600dp ("Desktop displays") — [Android Developers: Use window size classes](https://developer.android.com/develop/ui/compose/layouts/adaptive/use-window-size-classes)
- Height classes: Compact <480dp ("99.78% of phones in landscape"); Medium 480-899dp; Expanded ≥900dp ("94.25% of tablets in portrait"). Google notes: "Most apps can build an adaptive UI by considering only the width window size class. However, also consider the height… for… phones… in landscape… two pane layouts are not practical" — [Use window size classes](https://developer.android.com/develop/ui/compose/layouts/adaptive/use-window-size-classes)
- "Window size classes are not intended for isTablet-type logic… Physical devices do not guarantee a specific window size class… The window size class can change throughout the lifetime of your app." Recommended order of work: "first optimize your layout for the expanded width size class… Then decide what layout makes sense for the medium width size class" — [Use window size classes](https://developer.android.com/develop/ui/compose/layouts/adaptive/use-window-size-classes)
- The large and extra-large breakpoints are additions. Compact, medium and expanded "map to the… Material Design layout guidance" — [Use window size classes](https://developer.android.com/develop/ui/compose/layouts/adaptive/use-window-size-classes)
- Navigation: "In compact windows… navigation bar at the bottom… In an expanded window… a navigation rail… is usually a better choice since the navigation controls are easier to reach while holding the left and right sides of the device." NavigationSuiteScaffold's default is a "Navigation bar if the width or height is compact or if the device is in tabletop posture; Navigation rail for everything else". Its docs also show a permanent navigation drawer at expanded width as an optional customisation — [Android Developers: Build adaptive navigation](https://developer.android.com/develop/ui/compose/layouts/adaptive/build-adaptive-navigation)
- Recommended layout and UX test devices: Foldable 1:1 inner (802x802 dp), Foldable 4:3 inner (1024x768 dp), "8-inch tablet (1024x640 dp)", "10.5-inch tablet (1280x800 dp)", 13-inch Chromebook (1600x900 dp). Recommended emulators: Foldable (1:1), Foldable (4:3), Pixel Fold, "Tablet > Medium Tablet", Desktop (Preview), plus the resizable emulator — [Adaptive app quality](https://developer.android.com/docs/quality-guidelines/adaptive-app-quality)

### Inferences
- Target Tier 3 for every screen and Tier 2 for the patient-facing intake and appointment flows. Tier 2's rules (no full-width fields or buttons, navigation rail, 48dp targets, keyboard Tab order) are also the accessibility rules this audience needs, so the extra work counts twice.
- Use Android's breakpoints in dp as the single source of truth across native and web: `compact <600`, `medium 600-839`, `expanded 840-1199`, `large ≥1200`, plus `heightCompact <480`. Avoid the 768/1024 web-style breakpoints from React Navigation examples and Tailwind defaults: a 601dp-wide portrait Galaxy Tab would miss a 768 breakpoint entirely (see Q6).
- A rule set for the patient app:
  - **Compact**: bottom tab bar, one column, full-width primary button pinned at the bottom (above the keyboard), form fields full width minus 16dp margins.
  - **Medium**: navigation rail on the left, one centred content column with max width ≈ 600-640dp, 24dp margins, buttons sized to their content and right-aligned (or centred for kiosk), list-detail still stacked.
  - **Expanded and above**: navigation rail (or expanded rail/permanent drawer at ≥1200), list-detail side by side (list ≈ 320-400dp, detail flexible with a max width), forms in a centred column of max ≈ 720dp with optional two-column rows for short paired fields.
  - **heightCompact** (phone landscape): keep the bottom bar or hide it, never two panes, and make sure the focused field plus the action button fit above the keyboard.
- Test "split-screen half" on the 11" tablet (≈640dp wide, medium) and "one-third" (compact) as part of normal QA, because Tier 3 requires full function in multi-window.

### Gaps
- m3.material.io pages render client-side and could not be fetched (404 to the fetcher), so exact Material 3 margin and pane values per class (e.g. 16dp/24dp margins) are not quoted here. The values in Inferences are conventional, not cited.
- I did not fetch the Tier 1 page in detail. It is not needed for this app.

---

## 2. Android 16 (API 36): orientation, aspect-ratio and resizability restrictions ignored on ≥600dp. What it means for Expo

### Takeaway
For apps targeting API 36, Android ignores `screenOrientation`, `setRequestedOrientation()`, `resizeableActivity`, `minAspectRatio` and `maxAspectRatio` on displays with smallest width ≥600dp. So an Expo app's `"orientation": "portrait"` is honoured on phones but not on tablets. A temporary per-activity or per-app opt-out property exists, but it stops working once the app targets API 37. Google Play requires targeting API 36 from August 2026 and API 37 from August 2027. On iOS 27, Expo SDK 58 likewise treats orientation locks as preferences while the app is resizable. Design every screen for both orientations. The Expo Android template already avoids activity recreation on rotation and resize, so React state survives those changes.

### Cited Findings
- "For apps targeting Android 16 (API level 36), orientation, resizability, and aspect ratio restrictions no longer apply on displays with smallest width >= 600dp. Apps fill the entire display window, regardless of aspect ratio or a user's preferred orientation, and pillarboxing isn't used." — [Android 16 behavior changes](https://developer.android.com/about/versions/16/behavior-changes-16)
- Ignored on large screens: `screenOrientation`, `resizableActivity`, `minAspectRatio`, `maxAspectRatio`, `setRequestedOrientation()`, `getRequestedOrientation()`. Ignored values: portrait, reversePortrait, sensorPortrait, userPortrait, landscape, reverseLandscape, sensorLandscape, userLandscape — [Android 16 behavior changes](https://developer.android.com/about/versions/16/behavior-changes-16)
- Exceptions: games (via `android:appCategory`), "Users explicitly opting in to the app's default behavior in aspect ratio settings of the device", and "Screens that are smaller than sw600dp" — [Android 16 behavior changes](https://developer.android.com/about/versions/16/behavior-changes-16)
- Temporary opt-out: `<property android:name="android.window.PROPERTY_COMPAT_ALLOW_RESTRICTED_RESIZABILITY" android:value="true" />` on an `<activity>` or the `<application>`. "The opt-out is temporary and won't apply when targeting API level 37… for apps targeting API level 37, orientation, resizability, and aspect ratio restrictions are ignored on displays that are at least sw600dp." — [Android 16 behavior changes](https://developer.android.com/about/versions/16/behavior-changes-16)
- Google lists these "Common breaking changes": "stretched layouts and off-screen animations and components… Allowing device rotation results in more activity re-creation, which can result in losing user state if not properly preserved." It also links to a compat flag for testing, `UNIVERSAL_RESIZABLE_BY_DEFAULT` — [Android 16 behavior changes](https://developer.android.com/about/versions/16/behavior-changes-16)
- Timeline (blog post of 23 Jan 2025): opt-out available on Android 16, then "Android release in 2026 (API 37)… Developers will not have an option to opt-out." Google Play: "targeting API 36 will be required in August 2026 and targeting API 37 will be required in August 2027." — [Android Developers Blog](https://android-developers.googleblog.com/2025/01/orientation-and-resizability-changes-in-android-16.html)
- Also for apps targeting API 36: the edge-to-edge opt-out (`windowOptOutEdgeToEdgeEnforcement`) is disabled, and predictive back is on by default, so "`onBackPressed` is not called and `KeyEvent.KEYCODE_BACK` is not dispatched anymore" unless the app opts out with `android:enableOnBackInvokedCallback="false"` — [Android 16 behavior changes](https://developer.android.com/about/versions/16/behavior-changes-16)
- Expo app config `orientation` takes the enum `default | portrait | landscape`. It "Locks your app to a specific orientation", defaulting to "no lock". The docs do not mention Android 16 or large-screen behaviour — [Expo app config (v58)](https://docs.expo.dev/versions/v58.0.0/config/app/)
- Expo SDK 58 changelog: "ScreenOrientation.lockAsync may have no effect while the app is resizable." On iOS 27, `requireFullScreen` no longer opts an app out of resizing — [Expo SDK 58 changelog](https://expo.dev/changelog/sdk-58)
- expo-screen-orientation (v58) docs: "While an app is resizable, the system treats a supported orientation as a preference rather than a requirement… The system can refuse the request, and your app stays resizable". In debug builds the library logs a warning when iOS 27+ refuses a lock. Per-screen orientation in Expo Router uses the `orientation` option on `Stack.Screen`, powered by react-native-screens. `OrientationLock.DEFAULT` on Android "lets the system decide the best orientation" — [expo-screen-orientation v58](https://docs.expo.dev/versions/v58.0.0/sdk/screen-orientation/)
- The Expo Android template's MainActivity declares `android:configChanges="keyboard|keyboardHidden|orientation|screenSize|screenLayout|uiMode|smallestScreenSize|assetsPaths"`, `android:windowSoftInputMode="adjustResize"` and `launchMode="singleTask"`, with no `screenOrientation` and no `resizeableActivity` — [expo/expo template AndroidManifest.xml (main branch)](https://github.com/expo/expo/blob/main/templates/expo-template-bare-minimum/android/app/src/main/AndroidManifest.xml)
- The Expo SDK 58 changelog does not state the default targetSdkVersion or say anything about Android 16/17 large-screen handling — [Expo SDK 58 changelog](https://expo.dev/changelog/sdk-58) (gap noted by a search summary as well)

### Inferences
- **Practical meaning for this app.** Any build published to Play after Aug 2026 must target API ≥36. On every tablet the clinic or patients use (sw ≥600dp), a portrait lock in app.json will be silently ignored. Phones (<600dp) still honour it. The opt-out property buys time only until the API 37 requirement (Aug 2027). It would also put the app in compatibility mode (letterboxed), which fails Tier 3. Do not rely on it.
- **Recommended app.json stance.** Set `"orientation": "default"` for the whole app, so phones also rotate if the user wants. If phone portrait-only is preferred for v1, `"portrait"` is acceptable on phones, but tablet layouts must still work in both orientations. Per-screen `Stack.Screen orientation: 'landscape'` for signatures will be honoured on phones but is not guaranteed on tablets (Android 16) or iOS 27 (resizable apps).
- **State through rotation.** The Expo template's `configChanges` list includes orientation, screenSize, smallestScreenSize and screenLayout. Android therefore delivers rotation, fold/unfold and multi-window resizes to the existing activity instead of recreating it. React component state, form state and scroll positions should survive, and React re-renders with new `useWindowDimensions()` values. Verify on the actual SDK 58 prebuild, since I read the main-branch template.
  - The remaining risk is **process death**. Low-RAM phones may kill the app while a patient switches to the camera, a banking or medical aid app, or WhatsApp. On the patient's own phone, persist in-progress form drafts (encrypted, scoped to the signed-in user, cleared on submit or logout).
  - On the shared kiosk, do the opposite. Keep drafts in memory only, or encrypt them and wipe on timeout. See Q5.
- **Layout-switch pitfalls on rotation.** The danger is not data loss but structural remounts. For example, switching a `<Stack/>` to a side-by-side list + `<Slot/>` when the width crosses 840dp can remount screens. Keep form state in a store above the navigator (react-hook-form with a context/zustand store, or a keyed store per form) so remounts don't reset fields. Never key components on `width`.
- **Kiosk orientation.** The clinic tablet sits in a fixed stand, so the practical control is physical. Mount it in the chosen orientation and turn off auto-rotate in system settings (quick settings or MDM). The Android 16 doc lists a user-side exception ("app's default behavior in aspect ratio settings"), but using it would reintroduce letterboxing. Better to make the intake UI work in both orientations. This is my interpretation and needs testing on Samsung One UI with lock task mode.
- **Predictive back.** Intake forms that intercept Back to show "Discard your answers?" must use the supported back APIs (React Native's BackHandler and react-native-screens' gesture handling, as wired by Expo). Otherwise, on API 36, back may simply leave the screen. Test this on Android 16 devices.

### Gaps
- I did not find Expo's SDK 58 default `targetSdkVersion`, or any Expo config plugin that exposes `PROPERTY_COMPAT_ALLOW_RESTRICTED_RESIZABILITY`. A custom config plugin would be required. Not recommended.
- I could not confirm whether Android 17 (API 37) adds further large-screen changes beyond removing the opt-out.
- I did not verify that the SDK 58 template's `configChanges` line exactly matches main.

---

## 3. React Native / Expo Router implementation: breakpoints, libraries, navigation patterns, forms, keyboard and signatures

### Takeaway
Build a small `useWindowClass()` hook on `useWindowDimensions()` using Android's dp breakpoints. On Android, assemble the tablet patterns yourself:
- **Navigation**: Expo Router's (React Navigation-based) Tabs can render as a left sidebar or Material-style rail via `tabBarPosition: 'left'`. Drawer offers `drawerType: 'permanent'`.
- **List-detail**: Expo Router's `SplitView` is alpha and iOS-only, and falls back to a plain `Slot` elsewhere. On Android, build list-detail as a conditional layout.
- **Forms**: keep forms in a centred column of limited width, use react-native-keyboard-controller (documented by Expo) for keyboard handling, and use either a WebView-based or a Skia-based signature pad that works in both orientations.
- **Styling libraries** (Unistyles 3, Uniwind/NativeWind) can supply breakpoints. Check whether they measure in dp or physical pixels.

### Cited Findings
**Dimensions and breakpoints**
- "`useWindowDimensions` automatically updates all of its values when screen size or font scale changes." It returns `width`, `height`, `scale` and `fontScale`. The docs call width and height "pixels", but they are density-independent units in practice. The docs suggest font scale "can be leveraged to dynamically adjust the sizes of UI elements, such as padding, margins, and container heights" — [RN useWindowDimensions](https://reactnative.dev/docs/usewindowdimensions)
- Unistyles 3: breakpoints are user-defined (`StyleSheet.configure({ breakpoints })`), "The first breakpoint **must** start with `0`", and any style value can be a breakpoint-keyed object. `UnistylesRuntime.breakpoint` exposes the current breakpoint. `Display`/`Hide` components use the `mq` helper. Built-in `portrait`/`landscape` breakpoints apply on native "only if you haven't registered your own breakpoints" — [Unistyles v3 breakpoints](https://www.unistyl.es/v3/references/breakpoints)
- Unistyles `nativeBreakpointsMode`: the default is `'pixels'`; `'points'` divides screen dimensions by the pixel ratio before comparing. A fetched summary of the docs page says the default compares against `UnistylesRuntime.screen` in density-independent units [Unistyles v3 breakpoints](https://www.unistyl.es/v3/references/breakpoints). A search summary of the same docs says the default computes from "mobile screen pixels". **These conflict, so verify on a device.**
- Unistyles 3 requirements as reported in search results (not verified on the page): RN 0.78+ with the New Architecture, React 19+, react-native-nitro-modules and react-native-edge-to-edge — [react-native-unistyles GitHub](https://github.com/jpudysz/react-native-unistyles)
- Uniwind (a Tailwind-style styling library for RN, separate from Unistyles) uses semantic breakpoint names (tablet, desktop…) and suggests "3-5 breakpoints maximum" — [Uniwind breakpoints](https://docs.uniwind.dev/breakpoints) (via search summary)

**Navigation on large screens (Expo Router / React Navigation 7)**
- React Navigation 7 bottom tabs: `tabBarPosition` takes `bottom | top | left | right`. On left or right "the bar is styled as a sidebar". The docs' tablet example: `tabBarPosition: dimensions.width >= 768 ? 'left' : 'bottom'`. `tabBarVariant: 'material'` (Material Design styling) is only supported with left or right positions. `tabBarLabelPosition: 'below-icon'` with the material variant gives a compact sidebar, i.e. a navigation rail. Label position is chosen automatically by device width: `below-icon` is typical for phones and `beside-icon` for tablets — [React Navigation: Bottom tabs](https://reactnavigation.org/docs/bottom-tab-navigator/)
- React Navigation 7 drawer: `drawerType` is `front | back | slide | permanent`, where `permanent` is "a fixed sidebar that stays visible, useful on larger screens". The docs' example is `drawerType: dimensions.width >= 768 ? 'permanent' : 'front'`. The default is `slide` on iOS and `front` elsewhere — [React Navigation: Drawer](https://reactnavigation.org/docs/drawer-navigator/)
- Expo Router 58: Native Tabs (`expo-router/native-tabs`), Stack and `Stack.Toolbar` are stable, "built on native primitives", and "automatically adapt to new form factors". The example given is a vertical tab bar on the announced "iPhone Duo". Foldables are named as the next target. Split view, sidebars, drawers and Android navigation rails are not mentioned — [Expo Router 58 blog](https://expo.dev/blog/expo-router-sdk-58-even-more-native)
- Expo Router `SplitView` (`expo-router/unstable-split-view`): "subject to breaking changes and is not ready for production usage yet", iOS-only. It supports up to two `SplitView.Column`s plus `SplitView.Inspector` (iOS 26+). Only one may exist in the hierarchy, at the root layout. Column headers cannot be customised yet. "On iPhone, SplitView automatically collapses all columns into a single view". "On other platforms, the SplitView component automatically falls back to rendering as a standard `Slot` navigator." — [Expo Router SplitView (v58)](https://docs.expo.dev/versions/v58.0.0/sdk/router/split-view/)
- Expo UI `NavigationSplitView` (`@expo/ui/swift-ui`) gives two- and three-column layouts on iOS 16+/tvOS only. SDK 58 also adds `ArrangementView` (primary and secondary "side by side or as an overlay") and anchored popovers on regular-width displays — [Expo SDK 58 changelog](https://expo.dev/changelog/sdk-58); [Expo UI NavigationSplitView docs](https://docs.expo.dev/versions/v58.0.0/sdk/ui/swift-ui/navigationsplitview/) (platform per search summary)
- SDK 58 note: you may need `<SafeAreaView>` "in more places, such as inside scrollviews", for horizontal insets — [Expo SDK 58 changelog](https://expo.dev/changelog/sdk-58)

**Keyboard handling**
- Expo app config `android.softwareKeyboardLayoutMode` takes `resize | pan`, default `resize`, and maps to `android:windowSoftInputMode` — [Expo app config v58](https://docs.expo.dev/versions/v58.0.0/config/app/). The template sets `adjustResize` — [template manifest](https://github.com/expo/expo/blob/main/templates/expo-template-bare-minimum/android/app/src/main/AndroidManifest.xml)
- Expo's keyboard guide recommends react-native-keyboard-controller. It needs a development build (not in Expo Go), react-native-reanimated, and a `KeyboardProvider` wrapper. Use `KeyboardAwareScrollView` for forms and `KeyboardToolbar` for previous/next/done field navigation — [Expo keyboard handling guide](https://docs.expo.dev/guides/keyboard-handling/)
- `KeyboardAwareScrollView` props include `bottomOffset` (gap between keyboard and focused input) and `mode` (`"insets"` or `"layout"`) — [keyboard-controller types (v1.22.5)](https://app.unpkg.com/react-native-keyboard-controller@1.22.5/files/src/components/KeyboardAwareScrollView/types.ts)
- Tier 3 requires switching between physical and virtual keyboards without relaunching — [Tier 3](https://developer.android.com/docs/quality-guidelines/adaptive-app-quality/tier-3). The Expo template's `configChanges` includes `keyboard|keyboardHidden` — [template manifest](https://github.com/expo/expo/blob/main/templates/expo-template-bare-minimum/android/app/src/main/AndroidManifest.xml)

**Readable forms**
- Tier 2: "Text fields and boxes don't stretch to full width on large screens… Buttons are not full width on large screens… Bottom sheets are not full width on large screens (Apply a maximum width…)" — [Tier 2](https://developer.android.com/docs/quality-guidelines/adaptive-app-quality/tier-2)
- WCAG SC 1.4.8 (AAA): "Width is no more than 80 characters or glyphs". Line spacing at least 1.5 within paragraphs. Text resizable to 200% without horizontal scrolling — [W3C Understanding 1.4.8](https://www.w3.org/WAI/WCAG22/Understanding/visual-presentation.html)
- Apple: the system provides layout guides to "restrict the width of text for optimal readability". "Determine layout based on size classes, not device type or orientation." "Keep functionality the same as size classes change… Consider taking advantage of larger spaces to switch from a tab bar to a sidebar" — [Apple HIG: Layout](https://developer.apple.com/design/human-interface-guidelines/layout)

**Signature capture**
- react-native-signature-canvas is WebView-based, "pure JavaScript with no native dependencies", built on signature_pad.js, outputs a base64 PNG, and supports Android, iOS and Expo — [npm: react-native-signature-canvas](https://npmjs.com/package/react-native-signature-canvas) (via search summary)
- Skia-based options: `@noxother/signature` needs react-native-reanimated, react-native-gesture-handler and @shopify/react-native-skia. Its README warns that Expo users need a development build because Expo's default Skia version is incompatible. `@equinor/react-native-skia-draw` includes a ready-made Signature Pad with clear and snapshot — [npm: @noxother/signature](https://NPMJS.com/package/@noxother/signature); [npm: @equinor/react-native-skia-draw](https://www.npmjs.com/package/@equinor/react-native-skia-draw) (via search summary; maintenance status not verified)
- Stylus input is handled as touch by default on Android, and EditText supports stylus handwriting on Android 14+ — [Tier 3](https://developer.android.com/docs/quality-guidelines/adaptive-app-quality/tier-3)

### Inferences (concrete patterns)
- **One hook, used everywhere:**
  ```ts
  // src/ui/useWindowClass.ts
  import { useWindowDimensions } from 'react-native';
  export type WidthClass = 'compact' | 'medium' | 'expanded' | 'large';
  export function useWindowClass() {
    const { width, height, fontScale } = useWindowDimensions();
    const widthClass: WidthClass =
      width < 600 ? 'compact' : width < 840 ? 'medium' : width < 1200 ? 'expanded' : 'large';
    const heightCompact = height < 480;
    // At very large text sizes, behave one class "smaller" so content doesn't cram.
    const effective: WidthClass =
      fontScale >= 1.6 && widthClass !== 'compact'
        ? (widthClass === 'medium' ? 'compact' : 'medium')
        : widthClass;
    return { width, height, fontScale, widthClass, effective, heightCompact };
  }
  ```
  Base layout decisions on `effective`. Never use `Platform.isPad` or device-model checks. Both Android and Apple say to decide by available window space, not device type.
- **Navigation shell (`app/(patient)/_layout.tsx`).** Use Expo Router `<Tabs>` (JS tabs, React Navigation based) with:
  ```ts
  screenOptions={{
    tabBarPosition: widthClass === 'compact' || heightCompact ? 'bottom' : 'left',
    tabBarVariant: widthClass === 'compact' || heightCompact ? 'uikit' : 'material',
    tabBarLabelPosition: 'below-icon',
  }}
  ```
  This gives a bottom bar on phones and a Material navigation rail on tablets, matching Google's NavigationSuiteScaffold defaults. Keep 4-5 destinations (Home, Appointments, Forms, Messages/Documents, Profile). Use `drawerType: 'permanent'` only if the staff dashboard needs many destinations at ≥1200dp.
  - NativeTabs is attractive on iOS (iPad sidebar, Liquid Glass). I found no confirmation that NativeTabs becomes a rail on Android tablets, so JS Tabs with `tabBarPosition` is the safer cross-platform choice for an Android-first app today.
- **List-detail on Android tablets (appointments, documents, messages).** In `app/(patient)/appointments/_layout.tsx`:
  - when the width class is `expanded` or larger, render `<View style={{flexDirection:'row', flex:1}}><AppointmentList style={{width:360}}/><View style={{flex:1}}><Slot/></View></View>`;
  - otherwise render `<Stack/>`.
  - The index route shows a "Select an appointment" placeholder in the detail pane on wide screens and the list on narrow screens.
  - Because the route (URL) is the source of truth, rotating from landscape (two panes) to portrait (601dp, stack) should keep the selected appointment open. Test that the back stack still makes sense.
  - Adopt `expo-router/unstable-split-view` only for iPad, and only when it leaves alpha.
- **Forms (intake, history, consent):**
  - Wrap in `KeyboardAwareScrollView` with `bottomOffset ≈ 24-32` and `contentContainerStyle={{ alignItems: 'center', paddingBottom: … }}`.
  - Inner container: `width: '100%'`, `maxWidth: 640` (medium) or `720` (expanded), padding 16/24.
  - Labels above fields (not floating-only). One question per row.
  - Two columns only for short paired fields (first/surname, medical aid scheme/plan, date of birth/ID number) and only when `effective === 'expanded' || 'large'`.
  - Keep reading order identical in one- and two-column modes: render pairs as a row inside a single column flow, not as two independent columns, so TalkBack order and Tab order stay logical.
  - Use a sticky footer with Back/Next and a step indicator ("Step 2 of 5"). Split long questionnaires into short sections that save state per section.
  - On tablets, buttons are content-width (min 120dp wide, min 56dp tall for this audience) and right-aligned or centred, never full-bleed.
  - Bottom sheets and modals on tablets: max width ≈ 560-640dp, centred. Use dialogs rather than full-screen sheets.
- **Keyboard on tablets.** The soft keyboard covers ~40-50% of a landscape tablet. Use `KeyboardToolbar` (next/previous/done) so patients don't have to dismiss and re-tap. Set `returnKeyType="next"` with `onSubmitEditing` focusing the next field. Use correct `keyboardType`/`inputMode` (numeric for SA ID numbers, phone pad for cell numbers, email). Test with a Bluetooth keyboard (Tier 3) and with stylus handwriting on Samsung tablets.
- **Signature capture.**
  - Use a fixed-aspect signature box of roughly 3:1, sized to the available width (e.g. `min(width - 48, 720)` by about a third of that). It then works in both orientations without forcing rotation. Forcing rotation is unreliable on Android 16 tablets and iOS 27 anyway.
  - On phones in portrait, offer a "Sign in a larger box" button that opens a full-screen modal. In that modal, request landscape via `Stack.Screen orientation` (honoured on <600dp phones), but lay it out to work if the request is refused.
  - Provide Clear and Undo, a visible baseline and an "X", and a typed-name field and date alongside.
  - Store the PNG plus stroke data and a timestamp server-side. Never leave signature images in the device's image cache (see Q5).
  - Prefer the Skia-based pad if the app already uses Skia or Reanimated. Otherwise react-native-signature-canvas is simplest, but WebView signature latency on low-end phones should be tested.
  - Encourage a stylus at the kiosk (Q5).
- **Edge-to-edge.** With API 36 enforcing edge-to-edge, use react-native-safe-area-context insets on all four sides. In landscape tablets and phones, left and right insets matter (camera cutouts, rail).

### Gaps
- No primary source confirmed how Tamagui or Shopify Restyle breakpoints behave on Android tablets in 2026. They were not researched in depth. NativeWind specifics also were not verified, only Uniwind via a search summary.
- No source confirmed whether Expo Router NativeTabs renders a Material navigation rail on Android tablets.
- No data on WebView signature-pad latency on low-end Android. Needs in-house testing.
- Whether react-native-keyboard-controller behaves differently in Android split-screen or floating keyboards on Samsung tablets: no source found.

---

## 4. Accessibility for patients in pain or with limited mobility (font scaling, targets, TalkBack, contrast, reduced motion)

### Takeaway
Assume large text and imprecise touch:
- support Android 14+ nonlinear font scaling up to 200% and iOS Dynamic Type at 200%+, using `allowFontScaling` (default true) and only targeted `maxFontSizeMultiplier` caps;
- use touch targets of at least 48dp (Android) or 44pt (Apple), and bigger for primary actions;
- meet 4.5:1 contrast for body text;
- label everything for TalkBack;
- honour Reduce Motion;
- avoid short timeouts, which pulls against kiosk auto-reset (see Q5).

### Cited Findings
- Android 14: "the system supports font scaling up to 200%… applies a nonlinear scaling curve… large text doesn't scale at the same rate as smaller text." "Perform UI testing with the maximum font size enabled (200%)." "Don't use sp units for padding or define view heights assuming implicit padding… 4sp + 20sp might not equal 24sp." "The `fontScale` field should be used for informational purposes only because fonts are no longer scaled with a single scalar value." Line height should scale with text — [Android 14 features](https://developer.android.com/about/versions/14/features)
- RN `Text`: `allowFontScaling` "Specifies whether fonts should scale to respect Text Size accessibility settings", default `true`. `maxFontSizeMultiplier`: "`null/undefined`: inherit from the parent node or the global default (0); `0`: no max…; `>= 1`: sets the `maxFontSizeMultiplier` of this node". `adjustsFontSizeToFit` and `minimumFontScale` are also available — [RN Text docs (0.89)](https://reactnative.dev/docs/text)
- A common RN pattern is setting `Text.defaultProps.maxFontSizeMultiplier = 1`, which disables scaling app-wide. No RN documentation was found on how `maxFontSizeMultiplier` interacts with Android 14's nonlinear curve — [search summary citing spin.atomicobject.com and gists](https://spin.atomicobject.com/3-ways-scale-react-native-app/)
- Apple: "Ideally, give people the option to enlarge text by at least 200 percent". iOS/iPadOS default text size 17pt, minimum 11pt. Default control size 44x44pt, minimum 28x28pt. "about 12 points of padding around elements that include a bezel… about 24 points… without a bezel" — [Apple HIG: Accessibility](https://developer.apple.com/design/human-interface-guidelines/accessibility)
- Android: touch targets "at least 48dp x 48dp. Larger is even better." Contrast: text smaller than 18sp (or bold smaller than 14sp) needs at least 4.5:1, other text 3:1. Use Accessibility Scanner to check. Descriptions should convey purpose, not visuals ("Submit", not "Submit button"), and be unique within lists — [Android: Make apps more accessible](https://developer.android.com/guide/topics/ui/accessibility/apps)
- Apple contrast guidance matches WCAG AA: 4.5:1 up to 17pt, 3:1 at 18pt+ or bold. Provide a higher-contrast scheme when "Increase Contrast" is on, and check both light and dark appearances — [Apple HIG: Accessibility](https://developer.apple.com/design/human-interface-guidelines/accessibility)
- Reduce Motion (Apple): when it is on, reduce "automatic and repetitive animations, including zooming, scaling, and peripheral motion". Replace axis transitions with fades and avoid animating blurs — [Apple HIG: Accessibility](https://developer.apple.com/design/human-interface-guidelines/accessibility)
- Time limits (Apple): "Minimize use of time-boxed interface elements. Views and controls that auto-dismiss on a timer can be problematic for people who need longer to process information… Prefer dismissing views with an explicit action." — [Apple HIG: Accessibility](https://developer.apple.com/design/human-interface-guidelines/accessibility)
- RN accessibility props: `accessibilityLabel` (otherwise RN concatenates child Text), `accessibilityHint` ("hints cannot be turned off on Android"), `role` (takes precedence over `accessibilityRole`), `accessibilityState` (disabled/selected/checked/busy/expanded). Android-only: `importantForAccessibility` (`no-hide-descendants`) and `accessibilityLiveRegion` (`polite`/`assertive`) to announce changes such as validation errors. `accessibilityActions` with `onAccessibilityAction` — [RN Accessibility](https://reactnative.dev/docs/accessibility)
- TalkBack testing: "Android emulators don't have TalkBack installed by default". Install it from Play on a Play-enabled emulator. Toggle by pressing both volume keys for 3 seconds — [RN Accessibility](https://reactnative.dev/docs/accessibility)
- The `AccessibilityInfo` API detects screen-reader state (details are on a separate page) — [RN Accessibility](https://reactnative.dev/docs/accessibility)
- `useWindowDimensions().fontScale` updates when the user changes font size — [RN useWindowDimensions](https://reactnative.dev/docs/usewindowdimensions)
- Tier 2 asks for keyboard Tab/arrow navigation through main flows and visible focus states, which also benefits switch-access and keyboard users — [Tier 2](https://developer.android.com/docs/quality-guidelines/adaptive-app-quality/tier-2)

### Inferences
- **Font scaling policy.**
  - Keep `allowFontScaling` on everywhere. Don't set a global `maxFontSizeMultiplier = 1`.
  - Apply caps only where layout physically can't grow: tab and rail labels and badges at ~1.3-1.5, large display headings at ~1.5-2.0.
  - Body text, labels, form inputs, error messages and consent text: no cap (or 0).
  - Size containers by content (no fixed heights on rows, buttons or inputs; use `minHeight`). Let rows wrap.
  - At `fontScale ≥ ~1.6`, drop two-column form rows to one column and stack label/value pairs vertically (the `effective` class in Q3).
  - Because Android's curve is nonlinear, don't compute layout as `fontSize * fontScale`. Measure with `onLayout` or design for wrapping.
- **Touch targets for post-surgery patients.** 48dp is the floor, not the goal. Use ≥56dp height for primary buttons and choice chips, at least 8-12dp spacing between targets, and full-row tap areas for radio and checkbox options (the whole row, not the 20dp circle). Avoid gestures that need precision or sustained contact (swipe-to-delete, long-press, drag) unless a visible button alternative exists. Put primary actions in the bottom area of tablets, reachable while seated, never top corners. Navigation rails help ergonomics per Google (Q1).
- **Cognitive load and pain.** Plain language, one task per screen, progress indicator, autosave per section on the phone, explicit "Save and finish later". Confirmation screens should summarise answers in large type before submit. Error messages should sit next to the field, be announced via `accessibilityLiveRegion="polite"`, and not rely on colour alone.
- **Screen readers.** Group label + input + helper + error into one accessible unit, or link them clearly. Give each repeated list item a unique label ("Appointment 12 March, 10:00, Dr …"). Mark decorative icons hidden. Make the signature pad accessible with a role and label, and offer a staff-assisted or typed-name path for patients who can't sign on glass.
- **Reduced motion.** Read `AccessibilityInfo.isReduceMotionEnabled()` (or Reanimated's reduced-motion hook) and swap slide or scale transitions for fades or none. Avoid auto-advancing carousels entirely.
- **Timeouts vs accessibility.** Kiosk inactivity resets are required for privacy (Q5), but Apple warns against time-boxed UI. The compromise: a generous inactivity window (e.g. 2-3 minutes on question screens), a large, clearly announced warning dialog with an "I need more time" button and a 30-60 s countdown, reset of the timer by any touch, scroll or keystroke, and staff ability to extend or pause a session. The same applies to phone session expiry: warn before logging out mid-form and preserve the draft.
- **Test settings to include in QA:** font size max (200%) plus display size max on a low-end phone; TalkBack on; high contrast text on; dark mode; Reduce animations (Android "Remove animations"); external keyboard.

### Gaps
- I didn't fetch WCAG 2.2 SC 2.5.8 (target size minimum) or SC 2.2.1 (timing adjustable) text. Their exact values are therefore not cited. The timeout pattern above follows the spirit of 2.2.1, but that is uncited.
- No RN-specific primary documentation was found on Android 14 nonlinear scaling interacting with `maxFontSizeMultiplier`, or on what RN's `fontScale` reports under the nonlinear curve.
- No published research specific to UI for post-spinal-surgery patients was found. The mobility inferences are general ergonomic reasoning.

---

## 5. Shared in-clinic intake tablet: kiosk mode, MDM options and costs, session isolation, hygiene and physical setup, lessons from check-in vendors

### Takeaway
- **Lock-in.** Screen pinning is free but patients can exit it. Use Android Enterprise "dedicated device" lock task (kiosk) mode through an MDM. Building directly on the Android Management API isn't permitted for a practice's internal use. Affordable MDMs for 1-5 tablets range from free (ManageEngine ≤25 devices; Headwind community, self-hosted) to about US$2-5 per device per month (Scalefusion, Hexnode) or about US$30 per device per year (Samsung Knox Suite Essentials).
- **Session isolation.** The app itself must enforce this: an inactivity timeout with a warning, reset after submit, nothing persisted on the device, caches cleared, FLAG_SECURE on.
- **Physical setup.** Privacy screen filter, fixed stand, tethered stylus, wipeable surfaces.
- **Vendor lesson.** The industry has moved toward patients checking in on their own phones, with the tablet as a fallback.

### Cited Findings
**Screen pinning vs lock task mode**
- "Lock task mode and screen pinning are sometimes used interchangeably. Screen pinning appears similar… but the person using the device can exit the mode whenever they want." "Only apps that have been allowlisted by a device policy controller (DPC) can run when the system is in lock task mode." — [Android Developers: Lock task mode](https://developer.android.com/work/dpc/dedicated-devices/lock-task-mode)
- App pinning: Settings → Security → Advanced → App pinning. Unpin with swipe-up-and-hold (gestures) or Back+Overview (3-button). "When app pinning is on, you need to enter your PIN, pattern, or password before you can unpin." — [Google Android Help: Pin screens](https://support.google.com/android/answer/9455138)
- In lock task mode: "The status bar is blank… The Home and Overview buttons are hidden. Other apps can't launch new activities. The lock screen (if set) is disabled." A DPC can selectively re-enable features via `setLockTaskFeatures` (HOME, OVERVIEW, GLOBAL_ACTIONS, NOTIFICATIONS, SYSTEM_INFO, KEYGUARD, NONE). `GLOBAL_ACTIONS` (power menu) "is the only feature that's enabled when setLockTaskFeatures() hasn't been called". `KEYGUARD` is "Typically not suitable for devices with public users" — [Lock task mode](https://developer.android.com/work/dpc/dedicated-devices/lock-task-mode)
- A DPC can block toasts and overlays from other apps with the `DISALLOW_CREATE_WINDOWS` user restriction. An app can declare `android:lockTaskMode="if_whitelisted"` so it auto-enters lock task when allowlisted. "Don't start lock task mode when the device is locked." — [Lock task mode](https://developer.android.com/work/dpc/dedicated-devices/lock-task-mode)
- If `startLockTask()` is called by a non-allowlisted app, the activity goes into screen pinning instead — [Lock task mode](https://developer.android.com/work/dpc/dedicated-devices/lock-task-mode)

**Android Management API (AMAPI) dedicated devices**
- Dedicated devices are "company-owned devices that fulfill a single use case". The recommended policy disables safe boot, screen capture, factory reset and camera, and schedules system updates in a daily 2-4 am window. With `installType: KIOSK` the app "launches automatically at boot, runs full-screen, and is pinned". "A device can only have a single designated kiosk app". `kioskCustomLauncherEnabled` is for multi-app home screens. `keyguardDisabled` keeps the device unlocked for public kiosks. Web apps can be kiosked through Chrome with a `URLBlocklist: ["*"]` and `URLAllowlist` managed configuration. `statusBarDisabled` and `lockTaskAllowed` are deprecated — [AMAPI: Dedicated devices](https://developers.google.com/android/management/policies/dedicated-devices)
- AMAPI use "is restricted to commercial EMM developers and Device Trust solution providers who build and offer… solutions to external end customers". Default quota is 500 devices per project. No official price list was found. Community forum posts say it is free — [AMAPI: Permissible usage](https://developers.google.com/android/management/permissible-usage) (via search summary); [Android Enterprise community forum](https://www.androidenterprise.community/discussions/conversations/android-management-api-limit-extension/10745)

**MDM options and approximate costs (verify current pricing; several figures come from aggregators)**
- Samsung Knox Suite Essentials (includes Knox Manage, with a kiosk wizard for single- or multi-app kiosks): listed at US$30 per device for 1 year on Samsung's US store. CDW lists a 2-year Essentials licence at US$38.99, and CDW Canada a 1-year Knox Manage licence at CAD 31.99. 2020 MSRP sheets showed US$24 per year — [Samsung US: Knox Suite Essentials](https://www.samsung.com/us/business/software/knox/knox-manage/knox-suite-essentials-plan-1-year-mi-kxkmswwc210); [CDW listing](https://www.cdw.com/product/samsung-knox-manage-2y/7372691) (via search summary)
- ManageEngine Mobile Device Manager Plus: free for up to 25 devices. Paid cloud from US$1.28 per device per month, on-premises from US$9.90 per device per year — [ManageEngine: How much does MDM cost](https://www.manageengine.com/mobile-device-management/articles/how-much-does-mdm-cost.html) (via search summary)
- Scalefusion: Essential about US$2 per device per month (billed annually) and includes Android Kiosk Mode. Higher tiers are about $3.50-6 — [Scalefusion blog: MDM pricing 2026](https://blog.scalefusion.com/mdm-pricing/) (via search summary)
- Hexnode: from US$2.20 per device per month. Aggregators conflict on tier names and prices ($2.20-$7.99) — [Hexnode pricing breakdown](https://www.hexnode.com/blogs/hexnode-uem-pricing-breakdown/) (via search summary)
- Headwind MDM: community edition free (self-hosted), cloud about US$19 per device per year, Premium US$2,990 one-time for up to 300 devices — [Headwind MDM](https://h-mdm.com/?p=4601) (via search summary; verify)

**Session isolation and privacy practices from check-in vendors**
- Ocean (Canadian clinic check-in platform): set the kiosk "timeout window" so "a patient's contact information will not remain visible on the screen" if forms are left unfinished. Its other recommendations:
  - install "remote wipe" software;
  - use "specific keyboards to prevent 'predictive text' from appearing";
  - put privacy barriers around kiosks and use "Anti-Spy Privacy Screen Protectors";
  - move clinical forms off the front-desk kiosk to a floating tablet or exam-room tablets;
  - optionally have patients leave ID in exchange for a tablet.
  
  — [OceanMD: Patient privacy at your check-in kiosk](https://www.oceanmd.com/news/patient-privacy-ocean-check-in-kiosk/)
- One Ocean portal setting resets the tablet after 30 s of no interaction. This is a vendor default and comes from a search snippet only — [Ocean support: Kiosk tablet settings](https://support.cognisantmd.com/hc/en-us/articles/115003578371-Configure-Your-Kiosk-Tablet-Settings-in-the-Ocean-Portal)
- Jotform Mobile kiosk mode:
  - configurable inactivity timeout (preset or custom minutes);
  - respondents get "a warning during the last 10 seconds, with the option to keep filling out the form or reset immediately";
  - reset "clears any input or selected options";
  - Kiosk Lock requires a PIN to exit, and the Exit button can be hidden.
  
  A July 2026 support thread reports the form staying on a blank page after a signature submission instead of resetting — [Jotform: Kiosk mode](https://www.jotform.com/help/571-how-touse-kiosk-mode-in-jotform-mobile-forms); [Jotform answers thread](https://www.jotform.com/answers/40091151-assistance-needed-with-form-reset-issue) (via search summary)
- A compliance guide recommends automatic logoff after inactivity suited to risk, returning to a neutral start state, and clearing session data "including browser state and temporary files". It also recommends locking the device to the check-in app so patients can't "accidentally view another patient's data" — [AccountableHQ: Urgent care self check-in kiosks](https://www.accountablehq.com/post/how-urgent-care-clinics-can-stay-hipaa-compliant-with-self-check-in-kiosks); [Hexnode: Kiosk management in healthcare](https://www.hexnode.com/blogs/kiosk-management-in-healthcare-compliance-patient-check-in-security/) (via search summary)
- Phreesia (US intake vendor) promotes mobile-first check-in on patients' own devices, with "PhreesiaPad" tablets and an "Arrivals Kiosk" for patients without a phone. It claims mobile "reduces the need to buy, maintain, and troubleshoot check-in hardware". Its vendor-reported survey: 84% of patients used a mobile device to check in over the past 12 months — [Phreesia white paper: 7 reasons going mobile-first](https://www.phreesia.com/wp-content/uploads/2022/07/White-Paper-7-Reasons-Going-Mobile-First.pdf); [Phreesia modalities](https://www.phreesia.com/modalities/) (vendor marketing)

**App-level tools in Expo for isolation**
- expo-screen-capture `preventScreenCaptureAsync()` uses Android's `FLAG_SECURE`, "which shows a blank screen in the recent apps preview", and "Prevents screenshots and screen recordings until `allowScreenCaptureAsync` is called or the app is restarted". The `usePreventScreenCapture` hook applies while the component is mounted. On iOS it prevents recordings and screenshots, with a separate iOS-only app-switcher blur — [expo-screen-capture v58](https://docs.expo.dev/versions/v58.0.0/sdk/screen-capture/)
- expo-image: `Image.clearDiskCache()` and `Image.clearMemoryCache()` (may resolve `false` on Android if the activity is gone). `cachePolicy: 'none'` means "Image is not cached at all" — [expo-image v58](https://docs.expo.dev/versions/v58.0.0/sdk/image/)

### Inferences (recommended operating model)
- **Offer phone-first intake with the tablet as fallback** (the Phreesia lesson). Send a pre-visit SMS/WhatsApp link or QR code so most patients finish forms at home on their own phone, where they can rest and take their time (important after spinal surgery). The reception tablet then serves walk-ins, patients without data or smartphones, and signature-only steps. This cuts hygiene, queueing and privacy exposure at reception.
- **Kiosk lock-in, in order of preference:**
  1. Fully managed dedicated device via an MDM, with the intake app as the single kiosk app (lock task). Status bar, notifications, Home/Overview, safe boot, factory reset and screen capture disabled. Keyguard off while in kiosk. Overlays blocked. Updates in a 2-4 am window. Remote wipe enabled.
  2. For a pilot of 1-2 tablets: Samsung tablets with Knox Suite Essentials (about US$30 per device per year), ManageEngine free tier, or Headwind community, depending on whether staff want cloud or self-hosted.
  3. Screen pinning plus a device PIN is a zero-cost stopgap only. A patient can exit and land on the device's PIN prompt. Acceptable for a supervised pilot at the reception counter, not for unattended use.
  
  Don't build a custom DPC. AMAPI terms restrict direct use to EMM vendors.
- **Kiosk flavour of the same app, not a separate app.** Use one Expo codebase with a build-time or remote-config "kiosk mode" (e.g. a separate EAS build profile or a device-enrolment flag). In kiosk mode:
  - **Device identity, not patient login.** Staff enrol the tablet once. It holds a device credential (rotatable, revocable server-side) that can only create intake submissions or attach them to today's booked appointments. It cannot browse records.
  - **Patient lookup with minimal disclosure.** For example: surname + date of birth → show "Is this you? First name + initial, appointment time" → confirm. Never show lists of other patients.
  - **Session lifecycle.** Attract or welcome screen, then "Start", then the form, then the signature, then "Thank you, please hand the tablet back", then an automatic return to the welcome screen after about 10-15 s. Run an inactivity timer on every screen (reset on any touch, scroll or keystroke via a root `onTouchStart`/`onStartShouldSetResponderCapture` listener plus TextInput change events). Show a large warning dialog with a countdown and an "I need more time" button (2-3 min idle + 30-60 s warning). After 2-3 warnings, or on explicit "Cancel", reset.
  - **Reset routine, all on every reset and every submit:**
    - discard all in-memory form state (reset react-hook-form, clear zustand or other stores);
    - clear the server-state cache (e.g. React Query `queryClient.clear()`);
    - delete any kiosk-namespace keys from SecureStore, MMKV or AsyncStorage;
    - `Image.clearMemoryCache()` and `Image.clearDiskCache()`;
    - `router.replace()` / dismiss to the root so no back history remains;
    - revoke the per-session server token;
    - optionally reload the JS bundle (`expo-updates` `reloadAsync`) as a belt-and-braces wipe of JS memory.
  - **No on-device persistence of patient data on the kiosk.** Submit directly to the server. If offline, block submission with a staff-assist message rather than queueing PHI locally. If an offline queue is unavoidable, encrypt it and purge it on successful upload or at end of day.
  - **Capture and caches.** Keep `usePreventScreenCapture()` mounted for the whole kiosk session (FLAG_SECURE also blanks the recents thumbnail). Use `cachePolicy: 'none'` on any image of ID or medical aid cards or signatures.
  - **Keyboard privacy.** Set `autoCorrect={false}`, `spellCheck={false}` and `autoComplete="off"` (plus `importantForAutofill="no"` on Android) for identity, medical history and medical aid fields, so the keyboard doesn't learn or suggest a previous patient's data (Ocean's "predictive text" concern). Have the MDM configure Gboard or Samsung Keyboard to disable personalised suggestions where supported (unverified; see Gaps).
  - **Staff controls.** A hidden staff exit (e.g. a long-press on the logo plus a staff PIN) to pause or extend a session, assist a patient, or exit kiosk. The MDM PIN is the real exit.
  - **Keep the screen on** while in kiosk (e.g. expo-keep-awake, or an MDM "stay awake while charging" setting). Mains-powered stand.
- **Physical setup and hygiene** (practical reasoning; see Gaps for sources):
  - Lockable, height- and tilt-adjustable stand at seated eye height, so patients with neck or back restrictions don't look down. A swivel mount also helps because the app supports both orientations.
  - Privacy filter on the screen (per Ocean). Positioned away from the queue.
  - Tethered passive capacitive stylus for signatures and for patients with tremor or limited finger dexterity. Clean it between patients.
  - Rugged wipeable case with no fabric. Wipe the screen and stylus between patients following the manufacturer's disinfectant guidance. Hand sanitiser next to the stand.
  - A chair at the kiosk. Many post-op spinal patients cannot stand for long.
  - A spare charged tablet, and a paper fallback.
- **Staff dashboard on tablets and browsers.** Reuse the same breakpoints. If the dashboard is a web app on a shared reception tablet, AMAPI-style Chrome kiosk with a URL allowlist is an option. Require staff authentication with short idle timeouts, and keep it on a separate device from the patient kiosk.

### Gaps
- No primary info was found on Epic Welcome kiosk configuration (not researched), or published timeout defaults from Phreesia.
- The HotDoc kiosk-sanitising article returned 403, so no authoritative cleaning protocol was fetched. Check Samsung or Lenovo device-cleaning guidance and local infection-control policy.
- I didn't verify whether Gboard or Samsung Keyboard expose MDM-managed settings to disable personalised learning, or whether RN exposes Android's `IME_FLAG_NO_PERSONALIZED_LEARNING`.
- MDM prices are mostly from aggregators or vendor blogs in USD. No South African reseller (ZAR) quotes were found.
- Samsung Knox Manage's exact kiosk feature set at the Essentials tier was not verified on Samsung's own page.
- South African legal requirements (POPIA, electronic signature validity under ECTA) are out of scope here and were not researched.

---

## 6. Device test matrix for South Africa (phones, tablets, emulators, cloud device labs)

### Takeaway
South Africa is Samsung-dominated: about 50% of mobile devices, then Apple about 18%, Honor about 9%, Huawei about 8% and Xiaomi about 4% (Oct 2026). The most common phone viewports are 384x832, 360x800 and 414x896. The most common tablet viewport is 601x1007, which sits just above the 600dp threshold, so an 8.7" Galaxy Tab in portrait must render the medium layout well and is subject to the Android 16 orientation rule.

Cover these physically: a low-end Galaxy A0x (360dp), a mainstream Galaxy A1x/A2x (384dp), one Honor or Huawei and one Xiaomi phone, an 8.7" Galaxy Tab A9/A11, and an 11" Galaxy Tab A9+/A11+ (the likely kiosk). Use emulators for foldables and size sweeps. Firebase Test Lab shuts down on 30 Sep 2027; Google's Developer Device Platform replaces it.

### Cited Findings
**Market share**
- Statcounter, South Africa, mobile and device vendor share, Oct 2026: Samsung 50.17%, Apple 18.21%, Honor 9.25%, Huawei 7.6%, Xiaomi 3.92%, Oppo 2.91%. An "all platforms" view for Nov 2026 shows 22.82% "Unknown" — [Statcounter: Mobile vendor market share, South Africa](https://gs.statcounter.com/vendor-market-share/mobile/south-africa) (figures via search summary of Statcounter pages)
- Statcounter, mobile + tablet + console OS share, Oct 2026: Android about 81.78%, iOS about 18.21% — [Statcounter OS share, South Africa](https://gs.statcounter.com/os-market-share/mobile-tablet-console/south-africa) (via search summary)

**Screen sizes**
- Statcounter, South Africa top mobile screen resolutions, Nov 2026: 384x832 (16.1%), 360x800 (10.88%), 414x896 (10.43%), 385x854 (8.03%), 390x844 (4.45%), 384x854 (4.37%). The page doesn't state units. These are browser-reported viewport sizes, i.e. CSS px ≈ dp/pt — [Statcounter: Mobile screen resolution, South Africa](https://gs.statcounter.com/screen-resolution-stats/mobile/south-africa)
- Statcounter, South Africa top tablet screen resolutions, Nov 2026: 601x1007 (9.42%), 768x1024 (7.95%), 1280x800 (7.57%), 800x1280 (6.29%), 601x962 (6.29%), 686x1098 (3.14%) — [Statcounter: Tablet screen resolution, South Africa](https://gs.statcounter.com/screen-resolution-stats/tablet/south-africa)

**Popular models and prices**
- Popular phone models (commercial guides, indicative only): the Galaxy A16 tops Phonefinder's 2026 list. Mondo's April 2026 guide names the Galaxy A06, A16 and A26 as best-value and popular on contract. Samsung's SA site lists the Galaxy A37 5G and A57 5G as launched in SA on 24 Apr 2026 — [Phonefinder: Top-selling phones SA 2026](https://phonefinder.co.za/blogs/articles/top-selling-mobile-phones-in-south-africa-2026); [Mondo: SA smartphone market April 2026](https://mondo.co.za/blog/south-africa-smartphone-market-april-2026); [Samsung ZA Galaxy A](https://www.samsung.com/za/smartphones/galaxy-a/) (via search summary)
- Tablets on sale in SA (Dec 2026): Galaxy Tab A11 (8.7", Wi-Fi 64GB) on Samsung ZA. Galaxy Tab A11+ (11", 1920x1200 WUXGA) from about R5,499 (Wi-Fi 6/128GB per PriceCheck), with 5G variants about R5,435-R6,930 at various retailers. Galaxy Tab A9+ 5G still listed on Samsung ZA. The Lenovo Tab M11 is described as an "everyday winner under R6,000" by an SA retailer blog — [Samsung ZA Galaxy Tab A11](https://www.samsung.com/za/tablets/galaxy-tab-a/galaxy-tab-a11-gray-64gb-sm-x133nzaaafa/); [ComX: Galaxy Tab A11+ 11" 1920x1200](https://www.comx-computers.co.za/SM-X230-Samsung-Galaxy-Tab-A11-11-0-WUXGA-1920x1200-Buy-p-333527.php); [PriceCheck listing](https://www.pricecheck.co.za/offers/255051556); [Samsung ZA Galaxy Tab A9+ 5G](https://www.samsung.com/za/tablets/galaxy-tab-a/galaxy-tab-a9-plus-5g-graphite-64gb-sm-x216bzaaafa/); [Evezone (Evetech) tablet guide](https://evezone.evetech.co.za/build-lab/best-tablet-under-r10000-in-south-africa) (prices via search summary; verify live)
- Galaxy Tab A9+: 11", 1920x1200, up to 90 Hz — [Notebookcheck review](https://www.notebookcheck.net/Samsung-Galaxy-Tab-A9-Plus-review-Good-tablet-with-a-few-areas-to-wish-for.804144.0.html) (via search summary). Its density bucket or dp width was not found in sources.

**Emulator profiles and device labs**
- Google's recommended adaptive test profiles: 8-inch tablet (1024x640 dp), 10.5-inch tablet (1280x800 dp), Foldable 1:1 (802x802 dp), Foldable 4:3 (1024x768 dp), Chromebook (1600x900 dp). Emulators: Foldable 1:1, Foldable 4:3, Pixel Fold, Medium Tablet, Desktop (Preview), resizable emulator — [Adaptive app quality](https://developer.android.com/docs/quality-guidelines/adaptive-app-quality)
- Firebase Test Lab: test executions are "supported in Firebase Test Lab until September 30, 2027", after which "you won't be able to run any workflows". Google recommends "migrating to the Developer Device Platform as soon as possible". Developer Device Platform pricing matches Test Lab "through April 30, 2027", then moves to pay-per-use or per-device slot subscriptions. It "requires your project to have billing enabled". "Android Device Streaming is not being deprecated" and is part of the platform — [Firebase Test Lab migration FAQ](https://firebase.google.com/docs/test-lab/migrate-faq)
- The Test Lab catalog (snippets) includes the Galaxy A51, A02s and A03s (added Nov 2025) and an old Galaxy Tab A (2016). No recent Galaxy Tab A9/A11 was seen — [Firebase Test Lab available devices](https://firebase.google.com/docs/test-lab/android/available-testing-devices) (via search summary; check the live catalog with `gcloud firebase test android models list` or the Developer Device Platform catalog)
- Tier 3 T-Config_Orientation: test on sw ≥600dp devices on Android 12+, including the 1:1 and 4:3 foldable emulators — [Tier 3](https://developer.android.com/docs/quality-guidelines/adaptive-app-quality/tier-3)

### Inferences (recommended matrix)
- **Interpreting the viewports (my calculations, verify on devices):**
  - 384x832 ≈ 1080x2340 px at density 2.8125: Samsung Galaxy A-series FHD+ at the default display size.
  - 360x800 ≈ 720x1600 px at density 2.0: HD+ budget phones such as the Galaxy A0x/A1x HD+ models and many Honor, Xiaomi Redmi and Hisense entry devices.
  - 414x896 and 390x844 are iPhones.
  - 601x1007 ≈ 800x1340 px at about 213 dpi (density ~1.33): an 8.7" Galaxy Tab A9/A11-class tablet in portrait. Smallest width ≈601dp is just at the threshold, so it counts as large-screen for the Android 16 orientation rule and is "medium" width in portrait, about 1007dp "expanded" in landscape.
  - 1280x800 / 800x1280 ≈ 10-11" tablets such as the 1920x1200 Galaxy Tab A9+/A11+ or Lenovo Tab M11 at density 1.5. This matches Google's "10.5-inch tablet (1280x800 dp)" profile.
  - 768x1024 is iPad.
- **Physical devices to own or borrow (minimum set, about 6):**
  1. **Low-end Android phone**: Galaxy A06 or A05-class (≈360x800 dp, 4GB RAM or less, Android 14-16). Test performance, process death, font 200% plus display size max, and TalkBack.
  2. **Mainstream Samsung phone**: Galaxy A16 or A26 (≈384x832 dp, One UI on Android 15/16).
  3. **Honor or Huawei phone.** Huawei devices sold since the 2019 US restrictions generally lack Google Mobile Services, so check push notifications, Google sign-in and Play-dependent libraries, or decide not to support them. Honor devices ship with Google services. This is widely reported background, not sourced in this research; verify.
  4. **Xiaomi Redmi phone** (HyperOS). Test aggressive background killing and battery optimisation behaviour, i.e. draft persistence after process death.
  5. **Galaxy Tab A9 or A11, 8.7"** (≈601x1007 dp). This is the "barely medium" stress case. Test portrait medium layout, landscape expanded layout and split-screen.
  6. **Galaxy Tab A9+ or A11+, 11"** (≈800x1280 / 1280x800 dp). This is the probable kiosk device. Test landscape in a stand, lock task via MDM, stylus signature, Bluetooth keyboard, and the session reset routine.
  - Plus one iPhone (390x844 class) now, and one iPad (10th or 11th gen) when the iPad build begins. Set `ios.supportsTablet: true` at that point; it defaults to `false` per [Expo app config](https://docs.expo.dev/versions/v58.0.0/config/app/).
- **Android Studio emulator profiles to keep in CI or manual QA:**
  - "Small Phone"/custom 360x640 dp (heightCompact in landscape).
  - Medium Phone (≈412x915).
  - A custom AVD 720x1600 @ 320 dpi (360x800 dp).
  - A custom AVD 800x1340 @ 213 dpi (601x1007 dp, a Tab A9 stand-in).
  - Medium Tablet (Google profile).
  - 10.5" tablet 1280x800 dp.
  - Foldable 1:1 and 4:3 inner, Pixel Fold (fold/unfold continuity).
  - Resizable emulator for window sweeps across 599/600/839/840 dp.
  - Run all on API 36 (Android 16) images, plus one API 34 (Android 14) image for the minimum supported version. Use a Play Store image so TalkBack can be installed.
- **Per-build test checklist (derived from Tier 3/2):**
  - rotate mid-form, then confirm typed text, scroll position and keyboard state are retained;
  - split-screen ½ and ⅓ on the tablet;
  - external keyboard Tab-through of intake;
  - stylus handwriting into fields;
  - font 200% plus display size max;
  - TalkBack walk-through of intake and consent;
  - dark mode;
  - remove animations;
  - background the app to the camera and back on the low-end phone (process death);
  - kiosk: idle timeout, warning, reset, verify nothing restorable (back stack, recents thumbnail, image cache, keyboard suggestions).
- **Cloud devices.**
  - Firebase Test Lab is still usable for Robo or instrumentation runs until Sep 2027, but new pipelines should target Google's Developer Device Platform (billing required). Android Device Streaming is useful for quick manual checks on real Samsung tablets if the catalog has them.
  - BrowserStack and AWS Device Farm are commercial alternatives (not researched here).
  - Cloud devices complement, not replace, the physical low-end phone and the actual kiosk tablet model.

### Gaps
- No reliable 2026 model-level sales ranking for South Africa was found (only commercial blogs). No Hisense-specific market share data appeared in Statcounter's top list. Huawei's GMS status was not sourced in this research.
- Exact dp widths for the Galaxy Tab A9/A11/A9+/A11+ and Lenovo Tab M11 were not found. The mappings above are calculations and need verifying via `adb shell wm size` and `wm density`.
- The Developer Device Platform device catalog (which Samsung tablets are available) and its post-April-2027 pricing were not retrieved. BrowserStack's SA-relevant device coverage and pricing were not researched.
- Statcounter South Africa tablet vendor share was not retrieved.
