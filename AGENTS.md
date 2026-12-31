# @pj21/debug-menu: guide for AI agents

Read this before adding the debug menu to an app. It covers version 2. Every option is in [README.md](README.md), and the source ships in `src/`.

## What it is

An in-app menu for testers and developers of Expo / React Native apps. It is pure JavaScript, so it needs no config plugin or native code.

- `DebugMenuProvider` wraps the app and draws the menu over it.
- Each page is a **plugin**: an object made by a factory such as `networkPlugin()`. A plugin knows nothing about the app; you give it functions that read and change app data.
- It opens by shake, repeated taps, an optional floating button, or `DebugMenu.open()`.
- `withDebugMenu` in `metro.config.js` replaces every import with empty stubs, so production bundles don't contain the menu.

## Rules

1. **Look at the app first.** Find its root component, `metro.config.js`, the variable that tells production from other builds, where API clients are created, and how it stores data. Use what is there.
2. **Don't add libraries for the debug menu.** The peers are optional. Without `expo-sensors`, shake does nothing: use taps or the floating button instead.
3. **Add only pages the app can fill.** No feature flags in the app means no feature flags page. Don't invent data.
4. **Keep it out of production.** Use one condition for both `withDebugMenu` and `enabled`. Don't use `__DEV__` if testers get release builds, because it is false there.
5. **Give plugins functions that read live values** from a store or module, not React state (see [Traps](#traps)).
6. **Keep storage view-only** unless the user says what may be edited or deleted. Never make tokens editable.
7. **Ask the user** when you can't tell which builds should have the menu, how it should open, or what "Delete all data" should reset.

## Set it up

### 1. Install

```sh
npm install @pj21/debug-menu
```

Use the app's own package manager. Check that you got 2.x; for an app on 1.x see [Upgrading](#upgrading-from-1x).

### 2. Metro

Wrap the final config. `APP_ENV` stands for whatever variable the app already uses.

```js
const { getDefaultConfig } = require('expo/metro-config');
const { withDebugMenu } = require('@pj21/debug-menu/metro');

const config = getDefaultConfig(__dirname);

module.exports = withDebugMenu(config, {
  enabled: process.env.EXPO_PUBLIC_APP_ENV !== 'production',
});
```

Make sure the variable is set where the bundle is built (EAS profile, CI), or production would include the menu.

### 3. Record API calls

Only wrapped clients appear on the Network page. Wrap each axios instance once, where it is created and before other interceptors:

```ts
import axios from 'axios';
import { logAxios, logFetch } from '@pj21/debug-menu/network';

export const api = logAxios(
  axios.create({ baseURL: 'https://api.example.com' }),
);
export const apiFetch = logFetch(fetch); // the global fetch is not changed
```

### 4. Plugins

Create them once, outside components:

```tsx
import { environmentPlugin } from '@pj21/debug-menu/environment';
import { infoPlugin } from '@pj21/debug-menu/info';
import { networkPlugin } from '@pj21/debug-menu/network';
import { reportPlugin } from '@pj21/debug-menu/report';
import { envStore } from './envStore'; // the app's own store

const info = () => ({ Version: '1.0.0', Environment: envStore.get() });

export const debugPlugins = [
  networkPlugin(),
  environmentPlugin({
    list: [
      { id: 'stage', label: 'Staging' },
      { id: 'prod', label: 'Production' },
    ],
    current: () => envStore.get(),
    onSelect: (id) => envStore.set(id),
  }),
  infoPlugin({ items: info }),
  reportPlugin({ info }),
];
```

### 5. Provider

Put it at the root, around the navigator (`app/_layout.tsx` with expo-router). `enabled` is **false by default**.

```tsx
import type { ReactNode } from 'react';
import { DebugMenuProvider } from '@pj21/debug-menu';
import { debugPlugins } from './debugPlugins';

const triggers = { shake: true }; // needs expo-sensors

export function DebugRoot({ children }: { children: ReactNode }) {
  return (
    <DebugMenuProvider
      enabled={process.env.EXPO_PUBLIC_APP_ENV !== 'production'}
      plugins={debugPlugins}
      triggers={triggers}
      theme={{ colors: { primary: '#ff5a1f' } }} // the app's brand color
    >
      {children}
    </DebugMenuProvider>
  );
}
```

Ways to open it:

| Way             | How                                                                                  |
| --------------- | ------------------------------------------------------------------------------------ |
| Shake           | `triggers={{ shake: true }}`, with `expo-sensors`                                    |
| Repeated taps   | `<TapTrigger count={5}>` around a version label, or `onPress={useTapTrigger()}`      |
| Floating button | `floatingButton` (gear) or `floatingButton="Stage"`; optional, ask before adding it  |
| Code            | `DebugMenu.open()`, or `DebugMenu.open('network')` for one page; `DebugMenu.close()` |

## Pick the pages

| The app has                     | Import from      | Use                                                             |
| ------------------------------- | ---------------- | --------------------------------------------------------------- |
| axios or fetch calls            | `/network`       | `logAxios`, `logFetch`, `networkPlugin()`                       |
| Convex                          | `/convex`        | `webSocketConstructor: loggedWebSocket`, `convexPlugin()`       |
| Analytics                       | `/events`        | `eventsLog.log({ name, params, channels })`, `eventsLog.plugin` |
| Several backends                | `/environment`   | `environmentPlugin({ list, current, onSelect })`                |
| Feature flags                   | `/feature-flags` | `featureFlagsPlugin({ flags, get, set, clear })`                |
| AsyncStorage, MMKV, SecureStore | `/storage`       | `storagePlugin({ stores, onDeleteAllData })`                    |
| Deep links or routes            | `/links`         | `linksPlugin({ links, open })`                                  |
| Version, user or device details | `/info`          | `infoPlugin({ items })`                                         |
| Testers who report bugs         | `/report`        | `reportPlugin({ info })`, `buildReport({ error })`              |
| Handy one-tap jobs              | `/actions`       | `actionsPlugin({ actions })` or `actionsPlugin({ sections })`   |
| Something else worth logging    | `/log`           | `createDebugLog({ id, title, getTitle })`                       |

Every id must be unique. To use a factory twice, pass a different `id` (and `title`).

What the functions must do:

- **Feature flags:** `get` returns `true`, `false`, or `undefined` for "no override". The app must read the override itself; the menu only stores it through `set`.
- **Environment:** `onSelect` must do the whole switch: save the choice, change the API base URL, and clear the session or caches if the app needs that.
- **Storage:** AsyncStorage can be passed as it is. Wrap anything else as `{ getAllKeys, getItem, setItem?, removeItem? }`. SecureStore can't list its keys, so name them.
- **`onDeleteAllData`:** adds a button that deletes every key of every listed store, **ignoring `canDelete`**, and then calls your function to reset what is in memory. Add it only when the user wants it.
- **Links:** the default `open` needs full URLs. For route paths pass `open: (path) => router.push(path)`.

## Your own page

```tsx
import {
  Button,
  Card,
  ListItem,
  Page,
  useDebugMenu,
  type DebugPlugin,
} from '@pj21/debug-menu';

function CartPage() {
  const menu = useDebugMenu(); // push, back, close, open, params
  return (
    <Page title="Cart">
      <Card>
        <ListItem title="Items" subtitle="3" />
      </Card>
      <Button label="Close" onPress={menu.close} />
    </Page>
  );
}

export const cartPlugin: DebugPlugin = {
  id: 'cart',
  title: 'Cart',
  section: 'Playgrounds',
  component: CartPage,
};
```

Build pages from `Page`, `Section`, `Card`, `ListItem`, `Button` and `Text`, so they follow the theme.

## Traps

- **Values that don't update.** An open page keeps the plugin it was opened with. If `current: () => env` captures React state, the page shows the old value until it is reopened. Read from a store, a module or a ref.
- **Missing exports in production.** `useDebugTheme`, `DebugThemeProvider`, `resolveTheme`, `lightColors`, `darkColors` and `defaultFonts` have no stub. Use them only inside debug pages, never in app code or at the top level of a file.
- **No `withDebugMenu`.** Then nothing is stubbed: `logAxios` and `logFetch` keep recording even with `enabled={false}`.
- **Native modals** can cover the floating button, and on iOS the menu too. Close the modal first.
- **RTL apps:** the menu stays left-to-right unless you pass `direction="rtl"` or `"inherit"`.
- **Secrets:** Share hides passwords and tokens, but "Share as cURL" keeps them, and the pages show real values. That is one more reason to keep the menu out of production.
- **React Native 0.74–0.78** can't resolve the subpath imports without `withDebugMenu`.

## Upgrading from 1.x

1. Remove `startNetworkLogging()`, its ignore patterns, and the `react-native-network-logger` package.
2. Wrap the API clients with `logAxios` / `logFetch`. Move `maxRequests` to `networkPlugin({ maxRequests })` and drop `compact`.
3. `getNetworkRequests()` no longer takes a type argument.
4. Check icons passed as `plugin.icon`: they now sit on a light or dark card, not a black button.

See [CHANGELOG.md](CHANGELOG.md) for the rest.

## Check your work

1. The app's type check and lint pass.
2. The menu opens each way you set up, and every page shows real data. Make an API call and find it on the Network page.
3. A production bundle doesn't contain the menu. With the app's production variable set, this must print nothing:

   ```sh
   EXPO_PUBLIC_APP_ENV=production npx expo export --platform ios --clear --output-dir /tmp/debug-menu-check
   grep -rla "__debug_root__" /tmp/debug-menu-check
   ```

Tell the user what you added, how to open the menu, which builds have it, and what you couldn't check.

## Changing this library itself

A new subpath must be added to `exports` and `typesVersions` in `package.json`, to `src/noop/noop.tsx`, to `__tests__/noop-parity.test.ts`, and to the README, this file and the changelog. Before finishing, run `npm run typecheck`, `npm run lint`, `npm run format:check` and `npm test`.
