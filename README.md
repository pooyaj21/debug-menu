# @pj21/debug-menu

In-app **debug menu** for **Expo / React Native**. Pure JavaScript — no native code — with pluggable pages, shake/tap triggers, and a Metro helper that stubs the package out of production bundles.

- Own page stack, no react-navigation dependency. On iOS with `react-native-screens` installed it is a native stack: pages slide in from the right and swipe back from anywhere. On Android, and without it, a plain JS stack in a `<Modal>`
- Safe-area aware via `react-native-safe-area-context` (approximate fallback insets without it)
- Built-in plugins: log, analytics events, network, Convex, environment, feature flags, info, storage, links, bug report, actions
- Optional peers only: `react-native-screens`, `react-native-safe-area-context`, `react-native-gesture-handler`, `expo-sensors`
- Production exclusion via `withDebugMenu` → noop entry

Using an AI coding agent? Point it to [AGENTS.md](AGENTS.md) (`node_modules/@pj21/debug-menu/AGENTS.md` in your app).

## Installation

```sh
npm install @pj21/debug-menu
```

Optional (any expo-router / react-navigation app already has the first three). With `react-native-gesture-handler` installed, menu taps are recognised on the UI thread, so they still fire while the app's JS thread is busy:

```sh
npx expo install react-native-screens react-native-safe-area-context react-native-gesture-handler
npx expo install expo-sensors
```

|              | Minimum |
| ------------ | ------- |
| React        | 18+     |
| React Native | 0.74+   |

React Native 0.74–0.78 needs [`withDebugMenu`](#production-exclusion-via-metro) in `metro.config.js` for the subpath imports to resolve.

## Quick start

```tsx
import { DebugMenuProvider, DebugMenu, TapTrigger } from '@pj21/debug-menu';
import { eventsLog } from '@pj21/debug-menu/events';
import { networkPlugin } from '@pj21/debug-menu/network';
import { environmentPlugin } from '@pj21/debug-menu/environment';
import { featureFlagsPlugin } from '@pj21/debug-menu/feature-flags';
import { infoPlugin } from '@pj21/debug-menu/info';
import { actionsPlugin } from '@pj21/debug-menu/actions';

const plugins = [
  eventsLog.plugin,
  networkPlugin(),
  environmentPlugin({
    list: [
      { id: 'prod', label: 'Production' },
      { id: 'stage', label: 'Staging' },
    ],
    current: () => currentEnv,
    onSelect: (id) => setEnv(id),
  }),
  featureFlagsPlugin({
    flags: [{ key: 'newCheckout' }],
    get: (key) => overrides[key],
    set: (key, value) => setOverride(key, value),
    clear: () => clearOverrides(),
  }),
  infoPlugin({
    items: () => ({
      version: '1.0.0',
      env: currentEnv,
    }),
  }),
  actionsPlugin({
    actions: [
      { label: 'Reset onboarding', onPress: resetOnboarding, confirm: true },
    ],
  }),
  // Or grouped, with any button color:
  actionsPlugin({
    id: 'playground',
    title: 'Playground',
    sections: [
      {
        title: 'Toasts',
        note: 'Shown above the menu',
        actions: [
          { label: 'Warning', color: '#F85E00', onPress: showWarning },
          { label: 'Error', destructive: true, onPress: showError },
        ],
      },
    ],
  }),
];

export function App() {
  return (
    <DebugMenuProvider
      enabled={__DEV__}
      plugins={plugins}
      triggers={{ shake: true }}
    >
      <TapTrigger count={5} windowMs={600}>
        {/* e.g. settings version row */}
      </TapTrigger>
    </DebugMenuProvider>
  );
}

// Imperative
DebugMenu.open();
DebugMenu.open('events');
DebugMenu.close();
```

Record analytics into the built-in events log:

```ts
import { eventsLog } from '@pj21/debug-menu/events';

eventsLog.log({
  name: 'purchase_success',
  params: { total: 12 },
  channels: ['mixpanel', 'ga4'],
});
```

### Network

The Network page records only the clients you wrap, so analytics, images and dev-server traffic never show up. Wrap an axios instance where you create it, before adding your own interceptors, so the log shows the headers actually sent and the untouched response:

```ts
import axios from 'axios';
import { logAxios, logFetch } from '@pj21/debug-menu/network';

export const api = logAxios(axios.create({ baseURL }));

// Calls that use fetch (the global fetch is not changed):
const apiFetch = logFetch(fetch);
```

Each call has an overview, its request and response (headers and body), and can be shared as text or as a cURL command. `networkPlugin({ maxRequests: 50 })` sets how many are kept; bodies are cut at 250,000 characters. "Share" hides passwords, tokens and similar secrets; "Share as cURL" keeps them, so the command works.

In production (`withDebugMenu` → noop entry) both return what you pass in, so no `__DEV__` guard is needed. Without `withDebugMenu`, guard them yourself.

### Storage

Shows what the app has saved. Everything is view-only until you allow more, per store or per key:

```tsx
import { storagePlugin } from '@pj21/debug-menu/storage';

storagePlugin({
  stores: [
    {
      title: 'App',
      storage: AsyncStorage,
      canEdit: (key) => key.startsWith('settings'),
      canDelete: true,
    },
    {
      title: 'Secure',
      // SecureStore can't list its keys, so name them.
      storage: {
        getAllKeys: () => ['access_token'],
        getItem: (key) => SecureStore.getItemAsync(key),
        removeItem: (key) => SecureStore.deleteItemAsync(key),
      },
    },
  ],
  onDeleteAllData: async () => {
    DebugMenu.close();
    await resetApp();
  },
});
```

`onDeleteAllData` adds a **Delete all data** button, like "Clear data" in Android's app settings. After a confirmation it deletes every key of every store above, whatever `canDelete` says, then calls your function to reset what is still in memory. Stores without `removeItem`, files and data you don't list are not touched.

### Links

Type a link, or pick one from your list; the menu closes and the link opens:

```tsx
import { linksPlugin } from '@pj21/debug-menu/links';

linksPlugin({
  links: [{ label: 'Product', url: '/products/12' }],
  // Default is Linking.openURL, for full URLs such as myapp://products/12.
  open: (path) => router.push(path),
});
```

### Bug report

```tsx
import { reportPlugin, buildReport } from '@pj21/debug-menu/report';

reportPlugin({
  title: 'MyApp bug report',
  info: () => ({ Version: '1.0.0', Environment: env, Screen: pathname }),
});

// Same report from an error screen:
Share.share({ message: buildReport({ info, error, componentStack }) });
```

The report holds the platform, your `info` and the last API calls recorded by `logAxios` / `logFetch`, with secrets hidden; failed calls include their bodies. `buildReport` returns an empty string in production (noop).

### Convex

Convex runs queries, mutations and actions over a WebSocket, which the Network page can't see. Pass `loggedWebSocket` to `ConvexReactClient` and add the Convex page: it lists queries (subscriptions and update counts), mutations and actions (args, result or error, duration, server log lines), connection and auth events, and the raw frames. Auth tokens are redacted.

```tsx
import { ConvexReactClient } from 'convex/react';
import { convexPlugin, loggedWebSocket } from '@pj21/debug-menu/convex';

const convex = new ConvexReactClient(process.env.EXPO_PUBLIC_CONVEX_URL!, {
  webSocketConstructor: loggedWebSocket,
});

const plugins = [networkPlugin(), convexPlugin() /* … */];
```

In production (`withDebugMenu` → noop entry) `loggedWebSocket` is the plain `WebSocket`, so no `__DEV__` guard is needed. `ConvexHttpClient` and HTTP actions use `fetch`; wrap it with [`logFetch`](#network) to see them.

## Plugins

| Subpath          | Export                                                                                         | Purpose                                                                                           |
| ---------------- | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `/log`           | `createDebugLog`                                                                               | Generic ring-buffer log + list/detail UI                                                          |
| `/events`        | `eventsLog`                                                                                    | Preset log for `{ name, params?, channels? }`                                                     |
| `/network`       | `networkPlugin`, `logAxios`, `logFetch`, `getNetworkRequests`, `clearNetworkLogs`              | API calls of the clients you wrap: headers, bodies, timing, cURL                                  |
| `/convex`        | `convexPlugin`, `loggedWebSocket`, `withConvexLogging`, `getConvexEvents`, `clearConvexEvents` | Records Convex WebSocket traffic: queries, mutations, actions, auth/connection events, raw frames |
| `/environment`   | `environmentPlugin`                                                                            | Select env via adapter callbacks                                                                  |
| `/feature-flags` | `featureFlagsPlugin`                                                                           | Auto / On / Off overrides                                                                         |
| `/info`          | `infoPlugin`                                                                                   | Key/value dump + share all                                                                        |
| `/storage`       | `storagePlugin`                                                                                | View, edit or delete saved values; delete all data                                                |
| `/links`         | `linksPlugin`                                                                                  | Open a deep link or route, typed or from a list                                                   |
| `/report`        | `reportPlugin`, `buildReport`                                                                  | Shareable bug report: device, info, last API calls, error                                         |
| `/actions`       | `actionsPlugin`                                                                                | Buttons (any color) in sections, optional confirm                                                 |

Plugins receive app data only through the adapter options — the provider can sit above app contexts.

## Custom plugin

```tsx
import type { DebugPlugin } from '@pj21/debug-menu';
import { Page, Button, useDebugMenu } from '@pj21/debug-menu';

const customPlugin: DebugPlugin = {
  id: 'custom',
  title: 'Custom',
  section: 'Playgrounds',
  order: 100,
  component: function CustomPage() {
    const menu = useDebugMenu();
    return (
      <Page title="Custom">
        <Button label="Close" onPress={menu.close} />
      </Page>
    );
  },
};
```

Chrome primitives: `Page`, `Header`, `Card`, `ListItem` / `Row`, `Button`, `Section`, `Text`.

## Theme

Optional. One color is enough to match your app:

```tsx
<DebugMenuProvider enabled plugins={plugins} theme={{ colors: { primary: '#ff5a1f' } }}>
```

Buttons, selected states and the network page follow `primary`; labels on it turn black or white, whichever reads better. Everything else is optional too:

```tsx
theme={{
  mode: 'system', // 'light' | 'dark' | 'system' (default)
  radius: 16, // cards, buttons, inputs; default 12, 0 for square
  colors: { primary: '#ff5a1f', background: '#fff8f5' },
  fonts: { regular: 'MyFont-Regular', medium: 'MyFont-Medium', bold: 'MyFont-Bold', mono: 'Menlo' },
}}
```

All color tokens: `background`, `surface`, `text`, `textMuted`, `primary`, `danger`, `border`, `action` (filled buttons, defaults to `primary`), `onAction`. An override applies to both light and dark, so pin `mode` when you change `background`, `surface` or `text`.

## Direction

The menu is left-to-right by default, even in an RTL app. Pass `direction="rtl"` to mirror it, or `direction="inherit"` to follow the app.

## Triggers

- **Shake** — `triggers={{ shake: true }}` uses `@pj21/debug-menu/shake` (lazy `expo-sensors`). Or pass `{ subscribe }` for a custom source. Core never statically imports `expo-sensors`.
- **Tap** — `<DebugMenu.TapTrigger count={5} windowMs={600}>` (also exported as `TapTrigger`).
  For a row that takes a callback: `onPress: useTapTrigger({ count: 5 })`.

- **Floating button** — off by default. `<DebugMenuProvider floatingButton>` shows a gear over the app; `floatingButton="Stage"` shows a text instead, e.g. the environment name. Drag it out of the way and it rests on the nearest side. Native modals cover it.

## Production exclusion via Metro

`withDebugMenu` also sets `transformer.allowOptionalDependencies: true` when enabled (Expo already does), so bare RN apps build without the optional peers.

```js
// metro.config.js
const { getDefaultConfig } = require('expo/metro-config');
const { withDebugMenu } = require('@pj21/debug-menu/metro');

const config = getDefaultConfig(__dirname);

module.exports = withDebugMenu(config, {
  enabled: process.env.NODE_ENV !== 'production',
});
```

When `enabled` is `false`, every `@pj21/debug-menu` and `@pj21/debug-menu/*` import resolves to the noop entry (existing `resolveRequest` is preserved).

## Noop

`@pj21/debug-menu/noop` exports the same surface as inert stubs: provider renders children, plugin factories return dummies, logs no-op, `TapTrigger` renders children. Types match the real package.

## License

MIT © Pooya Jalali
