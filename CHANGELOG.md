# @pj21/debug-menu

## Unreleased

### Major Changes

- The Network page is now built in and records only the clients you wrap: `logAxios(axiosInstance)` and `logFetch(fetch)`. Each call shows an overview, request and response, and can be shared as text or cURL.
- Removed `startNetworkLogging` and the `react-native-network-logger` peer; uninstall that package. `maxRequests` moved to `networkPlugin({ maxRequests })`, and ignore patterns are no longer needed. `networkPlugin`'s `compact` option is gone.
- `getNetworkRequests()` returns this package's own `NetworkRequest` type and no longer takes a type argument. `method`, `url`, `status`, `duration`, `startTime`, `dataSent` and `response` keep their names.

### Minor Changes

- New `/storage` subpath: `storagePlugin` shows saved values, view-only unless `canEdit` / `canDelete` allow more per store or key. `onDeleteAllData` adds a "Delete all data" button.
- New `/links` subpath: `linksPlugin` opens a typed or listed deep link or route.
- New `floatingButton` prop on `DebugMenuProvider`: an optional draggable button that opens the menu, with a gear or your own text.
- `AGENTS.md`, shipped with the package: a guide for AI agents adding the menu to an app.
- Buttons that open the share sheet now say "Share" instead of "Copy".
- New `/report` subpath: `reportPlugin` shares a bug report with your info and the last API calls, and `buildReport` builds the same text for error screens. Secrets are hidden.
- Fixed the Android back button not closing the confirm dialog, and gave the dialog its own gesture root so its buttons get taps on Android.
- New default look: grouped cards on a soft background in light and dark. The home page lists plugins as rows with the badge and a chevron on the right, and `actionsPlugin` buttons are neutral unless colored or destructive.
- One color themes the menu: `colors.action` now follows `colors.primary`, and labels on colored fills turn black or white for contrast. New `theme.radius` for cards, buttons and inputs.
- New `Card` primitive for custom pages. `ListItem` takes an `icon`, has horizontal padding, and shows a chevron when pressable without `right`.
- `plugin.icon` now sits on `surface` instead of a filled button; recolor icons drawn for the old black button.
- Fixed the selected feature-flag choice being white on near-white in dark mode, and custom fonts being ignored or double-weighted in some titles and search fields.

## 1.3.0

### Minor Changes

- Expo SDK 58 / React Native 0.88 / React 19.3 / TypeScript 6 support. Apps no longer type-check this package's raw source: every `exports` entry lists `types` before `react-native` (Metro still resolves the source), and the appearance listener accepts the `null` color scheme React Native 0.88 can send.
- Fixed `Unable to resolve module @pj21/debug-menu/…` on React Native 0.74–0.78, where Metro ignores package `exports` by default: subpaths, and everything with `enabled: false`, failed to bundle. `withDebugMenu` now turns `exports` on for this package's imports only.
- Documented: Metro's `XHRInterceptor` warning comes from `react-native-network-logger` 2.x (use 3+), and Expo SDK 56+ needs `EXPO_PUBLIC_USE_RN_FETCH=1` for global `fetch` calls to appear on the Network page.

## 1.2.0

### Minor Changes

- New `/convex` subpath: Convex runs queries, mutations and actions over a WebSocket, which the Network page can't see. Pass `loggedWebSocket` as `ConvexReactClient`'s `webSocketConstructor` and add `convexPlugin()` for a Convex page listing queries (subscriptions and update counts), mutations and actions (args, result or error, duration, server log lines), connection and auth events, and raw frames, with auth tokens redacted. In the noop entry `loggedWebSocket` is the plain `WebSocket`, so production needs no `__DEV__` guard.

## 1.1.4

### Patch Changes

- Fixed menu taps being dropped under heavy app load on Android and iOS: React Native's `Pressable` is recognised on the JS thread, so with the thread busy a slight finger drift let the scroll view take the touch and `onPress` never fired. With `react-native-gesture-handler` installed (new optional peer), menu buttons now use its `Pressable`, recognised on the UI thread, and the menu is wrapped in its own `GestureHandlerRootView` (the Android `<Modal>` is a separate window). Without it, presses fall back to RN `Pressable` with `cancelable={false}`.

## 1.1.3

### Patch Changes

- Fixed buttons not responding on Android: the overlay shared the app's window, and any press held longer than an instant tap was cancelled by the app underneath, so real finger taps never opened a page. Android now renders the menu with the JS stack inside a `<Modal>` (its own window); iOS keeps the native `react-native-screens` stack.

## 1.1.2

### Patch Changes

- The menu is laid out left-to-right by default, also inside RTL apps. New `direction` prop on `DebugMenuProvider`: `'ltr'` (default), `'rtl'` or `'inherit'`.
- Fixed the back arrow coming out reversed in RTL: React Native swapped its `left` offsets but not its stroke rotations. The icon is now pinned to LTR internally and mirrored as a whole when the menu is RTL.

## 1.1.1

### Patch Changes

- `useTapTrigger({ count, windowMs, onTrigger })` returns an `onPress` for rows that take a callback instead of children; `TapTrigger` now uses it.
- `getNetworkRequests<T>()` from `/network` reads the logged requests (`[]` in the noop entry), so apps no longer import `react-native-network-logger` directly and production bundles stay free of it.

## 1.1.0

### Minor Changes

- `actionsPlugin` accepts `sections: [{ title, note, actions }]` (instead of a flat `actions` list) and a page-level `note`.
- Actions and `Button` take a `color` for the background, so buttons are no longer limited to default / destructive red.

### Patch Changes

- Network page runs edge to edge: `Page` takes `padded={false}`, and the network logger no longer sits inside the 20pt content padding.
- `environmentPlugin` shows the selected item's label (not its id) in the home badge and the "Current" line, so numeric ids no longer appear as "Environment (1)".

## 1.0.0

### Major Changes

- First stable release.
- `DebugMenuProvider` shell with plugins (`{ id, title, section, icon, order, badge, component }`), `useDebugMenu()` (`push`, `back`, `close`, `open`, `params`) and `DebugMenu.open()` / `DebugMenu.close()`.
- Built-in plugins: generic logs (`createDebugLog`), analytics events, network (via `react-native-network-logger`), environment, feature flags, info, actions.
- Navigation: with the optional peer `react-native-screens`, a native stack rendered as an overlay in the app root — pages slide in from the right, full-screen swipe-back, Android hardware back via `BackHandler`. Without it, a JS stack in a full-screen `Modal`.
- Safe-area aware pages via the optional peer `react-native-safe-area-context` (approximate fallback insets without it).
- Toolbar with rounded back button and left-aligned title; home entries as filled buttons grouped by section; divider-separated rows.
- Optional theme: light / dark / system, partial color overrides (including `action` / `onAction`), font tokens (`regular`, `medium`, `bold`, `mono`).
- Triggers: shake (`expo-sensors`, optional) and `DebugMenu.TapTrigger`.
- Production exclusion: `withDebugMenu(metroConfig, { enabled })` from `/metro` maps every import to the inert `/noop` entry; when enabled it turns on Metro optional dependencies.
