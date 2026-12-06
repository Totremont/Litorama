# Litorama - Agent guide

## Stack
- Expo + React Native + TypeScript, with Expo Router. Appwrite is the backend (not part of this repository).
- The data the app shows is produced by support processes that are private in the original project. The app only depends on the data format, not on its source; `docs/BACKEND.md` describes the tables, the assistant function and the notification payload that a new implementation must provide. Keep it in sync when changing `utils/types/database.ts`, table IDs or the assistant/push contracts.
- Testing: **Jest** with the `jest-expo` preset (configured in `package.json`).

## Commands
- `npm test` — Jest in watch mode.
- `npm run test:ci` — all tests once.
- `npm run test:services` — service tests only; `npm run test:coverage` adds coverage.
- `npm run typecheck` — `tsc --noEmit`. Needs the untracked `expo-env.d.ts` and `.expo/types`, which `npx expo start` generates.
- `npm run lint` — ESLint via `expo lint`.
- `npx expo-doctor` — checks dependency alignment with the Expo SDK.
- `npm run build` — exports the PWA to `dist/`.
- `npm install --legacy-peer-deps` is required because of peer dependency conflicts between `react-native-appwrite` and Expo SDK 57.

## Configuration
- Every backend-specific value comes from the environment; see `.env.example`. Never hardcode endpoints, project IDs, database/bucket/function IDs or Firebase config.
- `EXPO_PUBLIC_*` values are embedded in the client bundle, so they must never hold private credentials.
- `app.config.js` extends `app.json` with environment values: the OAuth scheme (`appwrite-callback-<project id>`, required by Appwrite for native OAuth), the Android `google-services.json` (`GOOGLE_SERVICES_JSON` or `cloud/google-services.json`, both untracked) and the EAS project ID (`EAS_PROJECT_ID`).
- The service worker cannot read `EXPO_PUBLIC_*` variables: `scripts/write-firebase-sw-config.js` writes `public/firebase-config.js` (untracked) before `npm run web` and `npm run build`. Without it the worker skips Firebase but still handles push events.

## Service tests
- One `.test.ts` per service (or per platform variant) in `__tests__/services/`. The `@/*` alias resolves from `tsconfig.json`.
- Define mocks inside the `jest.mock(...)` factory (not as outer variables) to avoid hoisting issues, then import the mocked module and cast to `jest.Mock`.
- Use `jest.resetAllMocks()` in `beforeEach`. It clears `mockReturnValue` set in factories (e.g. `makeRedirectUri`), so restore those in `beforeEach`.
- Import platform variants directly (e.g. `@/services/calendar-service.web`) instead of going through the `Platform.OS` dispatcher.
- Web tests that use `window`/`navigator`/`URL` need a `@jest-environment jsdom` docblock. Polyfill `URL`/`TextEncoder`/`TextDecoder` from Node's `util`/`url`, since jest-expo + jsdom do not expose them as globals.
- For code that uses `Date.now()`, use `jest.useFakeTimers()` + `jest.setSystemTime()`.
- `turf` works in Node; no need to mock it.
- Private `data-service` helpers (parsers, hydration) are tested through the exported functions by mocking `tablesDb.listRows`.

## Lint rules (React 19 / React Compiler)
`eslint-config-expo` includes React Compiler rules. Avoid:
- Reading `ref.current` during render: use state, or sync it from an effect.
- Calling setState synchronously in effects: wrap it in `setTimeout(() => setX(...), 0)` with a `clearTimeout` cleanup.
- Impure calls in render (`Date.now()`, `Math.random()`): use a lazy `useState(() => ...)` initializer.
- Declaring components inside render: define them outside the parent or call them as functions (`{MyComp()}`).
- Mutating local variables after render: move them to state or a ref.

## PWA and push notifications
The app is exported as an installable PWA (Android/desktop/iOS) with push notifications through Firebase Cloud Messaging, using the same Appwrite push targets as the native app.

### Push architecture
- **Native (Android)**: `expo-notifications` → FCM token → `account.createPushTarget`.
- **Web (PWA)**: Firebase JS SDK (`services/push-service.web.ts`) → FCM token (VAPID) → `account.createPushTarget`.
- **Notifications support process** (not included; see `docs/BACKEND.md`): sends to Appwrite Messaging push targets; Appwrite delivers to the FCM token, and on web `public/firebase-messaging-sw.js` receives it. It should clear `UserData.targetId` when Appwrite reports the target as missing.
- **Canonical `data` payload**: `type` + `mapId`/`mapTypes` (legacy `itemId`/`filterTypes` aliases are still supported). Appwrite/FCM do not map `icon`/`action` to webpush, so the service worker resolves icon, badge and click target itself.
- The service worker registers its `push`/`notificationclick` handlers **before** loading Firebase and calls `stopImmediatePropagation()`. With visible clients it posts `HUELLA_PUSH_MESSAGE` to the app; otherwise it shows a system notification whose click focuses or navigates a same-origin client, or opens a new window with an absolute URL.
- **Push targets are bound to the session that created them**: deleting a session deletes its targets, so `UserData.targetId` can dangle. The app clears `targetId` before replacing an anonymous session (`clearAnonymousPushTarget` in `services/push-target-service.ts`) and when requesting account removal. It is not cleared on a regular logout because the target may belong to a live session on another device.
- **The FCM token belongs to the device and is unique across accounts**: a second user cannot register the same token while the previous target exists. Before ending a session (`closeCurrentSession` and anonymous/OAuth session replacement) the app calls `releaseSessionPushTarget`, which deletes the target matching the current token (`releaseDevicePushTarget`) and, on web, also deletes the FCM token. As a fallback for sessions lost without logout, `registerWebPushTarget` retries once with a rotated token when Appwrite reports `already_exists`.
- **Web push layering**: `services/firebase-client.web.ts` is a leaf module (Firebase + DOM only: config, tokens, `deleteWebPushToken`, `getPushAvailability`, `onForegroundMessage`) and must not import app services, so `auth-service.web` can use it without cycles. `services/push-service.web.ts` holds the Appwrite operations and re-exports the client helpers.

### Location
- `services/location-service.ts` `getUserPosition()` uses the last known position and falls back to `getCurrentPositionAsync` (browsers have no last-known cache). On web the current position request must be triggered from the user gesture in `PermissionHandler.web`, not from effects.
- `PermissionHandler.web.tsx` saves `userdata.lastKnownLocation` only for authenticated users with granted permission and valid coordinates, throttled per user to ten minutes; `updateUserLocation` only updates that field. The native `PermissionHandler.tsx` follows the same rules and, since it is also mounted on the login screen, must not look up the user before `authenticationState === 'authenticated'`.

### Key files
- `app/+html.tsx` — web HTML template: manifest link, iOS meta tags, `theme-color`, service worker registration. Keep it free of a hardcoded title; `expo-router/head` in `app/_layout.tsx` sets titles.
- `public/manifest.json` — installable manifest (maskable + any icons).
- `public/firebase-messaging-sw.js` — background push, `notificationclick` (navigates to `/home` or `/map?itemId=...&filterTypes=...`) and a `fetch` handler for installability and the offline shell.
- `public/icons/` — generated with `scripts/generate-pwa-icons.js`.
- `components/shared/NotificationHandler.web.tsx` — foreground notifications and navigation on tap.
- `components/shared/PermissionHandler.web.tsx` — the "Notificaciones" button that subscribes **inside the user gesture** (required on iOS).
- Legal pages live in `public/{about,privacy,terms}.html`. Open them with `utils/legal.ts`: web uses the current origin in the same tab, native uses the production domain. Do not route to them through Expo Router.

### Deploying the PWA
- Static hosting of `dist/` (install `npm ci --legacy-peer-deps`, build `npm run build`).
- Configure an SPA fallback to `index.html`, or reloading a route such as `/home` returns 404.
- `firebase-messaging-sw.js` and `manifest.json` must be served from the domain root (scope `/`).
- HTTPS is required for service workers and Web Push.

### iOS limitations
- Web Push only works when the PWA is installed on the Home Screen (iOS 16.4+). In a Safari tab `PushManager` does not exist and `getPushAvailability()` returns `ios-not-installed`.
- `Notification.requestPermission()` must run inside a user gesture, so subscribing is triggered from a button, never from `useEffect`.
- No silent push (`userVisibleOnly` is mandatory) and notification `actions` are ignored. Removing the Home Screen icon drops the subscription.
- The iOS Simulator does not support web push; test on a real iPhone.

## Build notes
- `orientation: "portrait"` makes Google Play infer `android.hardware.screen.portrait` as required. `plugins/with-optional-screen-orientation.js` declares both orientations as optional; keep it in `app.json`. With targetSdk 36, Android 16 ignores the orientation lock on large screens (≥600dp).
- The layout does not support text scaling: `plugins/with-fixed-font-scale.js` pins `fontScale = 1` on Android (as on web) by overriding `attachBaseContext` in `MainApplication` (React Native converts sp to px with the application context metrics) and `MainActivity` (Fabric surface font scale). The override configuration only sets `fontScale`; copying the full configuration would freeze dark mode and locale. `Text.defaultProps.allowFontScaling` does not work with React 19 because `Text` is a function component.
- R8 (minify + shrink resources) is enabled in release through `expo-build-properties` because Google Play requires DEX obfuscation. If a native library fails only in release (reflection), add `extraProguardRules` instead of disabling it.
- `postinstall` generates `assets/fonts/MaterialCommunityIcons.ttf` from `@expo/vector-icons` (ignored; registered as `material-community` in the root font map). If install scripts were skipped, run `node scripts/copy-icon-font.js` before builds or tests. The web export must serve the font from `/assets/assets/fonts/`, not `/assets/node_modules/`.
- `firebase` (v11) resolves to its CJS build through `main`, which works with `unstable_enablePackageExports = false`.
- `@react-native/jest-preset` (`^0.86.0`) is a peer dependency of `jest-expo` 57. If an install removes it, reinstall it with `npm i -D @react-native/jest-preset@^0.86.0`, or tests fail with "Could not locate module react-native/setup-env".
- `@shopify/flash-list` stays pinned to `^2.0.2`. Since 2.3.1 `maintainVisibleContentPosition` is enabled by default for horizontal lists, which on Android makes scrolling back jump to the first item and breaks programmatic `scrollToIndex` (Shopify/flash-list#2250).
- `maplibre-gl` v6 is ESM-only: `MapCanvas.web.tsx` imports `maplibre-gl/dist/maplibre-gl.mjs` by path (typed in `types/maplibre-gl.d.ts`) and calls `setWorkerUrl('/maplibre-gl-worker.mjs')`. `postinstall` (`scripts/copy-maplibre-worker.js`) copies `maplibre-gl-worker.mjs` and `maplibre-gl-shared.mjs` to `public/`; both are required.
- `npm audit` stays clean through targeted `overrides` in `package.json`. Prefer new targeted overrides over `npm audit fix --force`, which breaks expo-router/maplibre.

## Web / React Native Web quirks
- RNW renders `RefreshControl` as an inert View, so web pull-to-refresh is implemented in `GlobalWrapper` with touch listeners on `getScrollableNode()`; keep `refreshControl={undefined}` on web. iOS claims downward pans at the scroll top and fires `touchcancel`, so the handler calls `preventDefault()` on the first vertically dominant downward `touchmove` and sets `overscrollBehaviorY: 'none'` (`'contain'` still allows the elastic bounce).
- RNW `ScrollView`/`FlatList` ignore `snapToInterval`: `Carousel` uses CSS `scrollSnapType`/`scrollSnapAlign` on web (never `pagingEnabled`, which snaps on virtualized spacers).
- `expo-image-picker` `launchCameraAsync` on web opens a file input and must run inside the user gesture, so do not await permissions first.
- MapLibre GL web markers must keep `position: absolute; top: 0; left: 0`; an inline `position: relative` stacks sibling markers in normal flow.
- Paper `Menu` runs its hide animation on the initial `visible={false}` mount and focuses the anchor's first focusable node, so hidden menus steal focus/scroll on web. `components/shared/DeferredMenu.tsx` renders only the anchor on web until the first `visible={true}`; BadgeList's hidden overflow `Pressable` is also disabled and hidden from accessibility while `overflown === 0`.
- A PWA can only color the status bar (`theme-color`), kept in sync by `app/_layout.tsx` with defaults in `app/+html.tsx`/`manifest.json`. A reported `insets.bottom` is not trustworthy on web; use `useEffectiveBottomInset()` from `utils/platform.ts`: always on native; in a browser unless the viewport is occluded (keyboard, multi-window); in an installed PWA only while `innerHeight` reaches `screen.height`, except iOS Home Screen apps (`isIosStandaloneDisplayMode()`), where the inset is always applied.
- iOS standalone PWAs get a viewport shorter than the screen (WebKit bug 313800). `STANDALONE_HEIGHT_CSS` in `app/+html.tsx` sets `html, body, #root { height: 100lvh }` in standalone mode and must come after `ScrollViewStyleReset`. `CustomTabBar` also paints the document background with `elevation.level3` in standalone as a fallback.
- The static web export always renders the light theme, so `app/_layout.tsx` must start with the LIGHT theme on web regardless of `useColorScheme()`; a dark first render is not patched during hydration.
- Use `utils/useDesktopScrollControls.ts` for horizontal web scrollbars and the Carousel Next button: hidden only for a coarse primary pointer with no fine pointer. The iOS Simulator reports a fine pointer (the host mouse), so verify on real hardware.
- Paper `ProgressBar` grows to fill auto-height flex columns on web and pushes siblings out of view. Always use `components/shared/CustomProgressBar`.
- `SCROLLBAR_CSS` in `app/+html.tsx` styles desktop scrollbars under `@media (any-pointer: fine)`: `::-webkit-scrollbar` browsers use `scrollbar-width/color: auto` (non-auto standard properties override the pseudo-elements), Firefox uses the standard properties. Keep RNW's `scrollbar-width: none` classes for hidden indicators.
- In Jest, the dynamic `import('maplibre-gl/dist/maplibre-gl.mjs')` in `MapCanvas.web` fails without `--experimental-vm-modules`. `jest/babelTransform.js` rewrites it to `require`, scoped to that file by `jest.transform` in `package.json`.

## Base map and attribution
- `resolveMapTileProvider` (`services/map-service.ts`) requests a test tile from MapTiler every time a map is created. On an error response (quota, revoked key) it falls back to the public OpenStreetMap servers; without a response (offline/timeout) it keeps MapTiler. Native starts with MapTiler and switches the source without remounting; web resolves in parallel with the maplibre import.
- On native, `registerOpenStreetMapUserAgent` sends a custom `User-Agent` only to `tile.openstreetmap.org`, as its tile policy requires.
- Attribution is mandatory (OpenStreetMap ODbL and MapTiler terms; the free plan also requires the MapTiler logo). `MapCanvas` reports the provider through `onTileProviderChange`, `MapAttribution` shows a credit line at the top edge of the map and the app bar button opens `MapCreditsOverlay`. Do not hide the credit line.

## Native sprites
- MapLibre RN `Images` does not expose `stretchX`/`stretchY`; stretchable backgrounds use the metadata of a local sprite. `prepareMarkerSprite` in `MapCanvas.native.tsx` caches `assets/icons/map-pills.{png,json}` with the normal and `@2x` pairs; keep `pixelRatio` and the stretch zones when editing the atlas.

## Native gestures
- In `SheetView` (`app/(tabs)/map.tsx`), content measurements can call `moveSheet` while a pan ends. Keep `dragActive` locked until `sheetState.current` is updated inside the same `scheduleOnRN` callback; releasing it earlier makes the sheet bounce back on Android.
