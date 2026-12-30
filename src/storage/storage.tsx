import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { Alert, TextInput } from 'react-native';
import {
  Button,
  Card,
  ConfirmDialog,
  ListItem,
  Page,
  SearchInput,
  Section,
  Text,
} from '../components/primitives';
import { prettyJson } from '../format';
import { useDebugMenu } from '../menuContext';
import { useDebugTheme } from '../theme/ThemeContext';
import type { DebugPlugin } from '../types';

/** AsyncStorage fits as is; wrap anything else. */
export type DebugStorage = {
  getAllKeys: () => readonly string[] | Promise<readonly string[]>;
  getItem: (
    key: string,
  ) => string | null | undefined | Promise<string | null | undefined>;
  setItem?: (key: string, value: string) => unknown;
  removeItem?: (key: string) => unknown;
};

type Permission = boolean | ((key: string) => boolean);

export type DebugStore = {
  title: string;
  storage: DebugStorage;
  /** Default false: values are view-only. */
  canEdit?: Permission;
  /** Default false: values can't be deleted one by one. */
  canDelete?: Permission;
};

export type StoragePluginOptions = {
  id?: string;
  title?: string;
  section?: string;
  order?: number;
  stores: DebugStore[];
  /**
   * Adds a "Delete all data" button. It deletes every key of every store,
   * ignoring `canDelete`, then calls this to reset what is still in memory.
   */
  onDeleteAllData?: () => void | Promise<void>;
};

type Entry = { key: string; value: string | null | undefined };

const PREVIEW_CHARS = 120;
const MAX_SHOWN_CHARS = 20_000;

const allows = (permission: Permission | undefined, key: string) =>
  typeof permission === 'function' ? permission(key) : permission === true;

const messageOf = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

const isJson = (text: string) => {
  try {
    JSON.parse(text);
    return true;
  } catch {
    return false;
  }
};

async function readAll(storage: DebugStorage): Promise<Entry[]> {
  const keys = [...(await storage.getAllKeys())].sort();
  return Promise.all(
    keys.map(async (key) => ({ key, value: await storage.getItem(key) })),
  );
}

export function storagePlugin(options: StoragePluginOptions): DebugPlugin {
  const title = options.title ?? 'Storage';

  // Bumped after every change, so the list under a value page reloads.
  let version = 0;
  const listeners = new Set<() => void>();
  const getVersion = () => version;
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  };
  const changed = () => {
    version += 1;
    listeners.forEach((listener) => listener());
  };

  async function deleteAllData() {
    const failed: string[] = [];
    for (const { title: name, storage } of options.stores) {
      if (!storage.removeItem) continue;
      try {
        for (const key of await storage.getAllKeys()) {
          try {
            await storage.removeItem(key);
          } catch {
            failed.push(key);
          }
        }
      } catch {
        failed.push(name);
      }
    }
    changed();
    if (failed.length > 0) {
      Alert.alert('Some data was not deleted', failed.join(', '));
    }
    try {
      await options.onDeleteAllData?.();
    } catch (error) {
      Alert.alert('Reset failed', messageOf(error));
    }
  }

  function ValuePage() {
    const theme = useDebugTheme();
    const menu = useDebugMenu();
    const { store, entry } = menu.params as { store: DebugStore; entry: Entry };
    const { storage } = store;
    const saved = entry.value ?? '';
    const [draft, setDraft] = useState(saved);
    const [confirming, setConfirming] = useState(false);
    const editable = storage.setItem && allows(store.canEdit, entry.key);
    const deletable = storage.removeItem && allows(store.canDelete, entry.key);
    const shown = prettyJson(saved);

    const run = async (change: () => unknown) => {
      try {
        await change();
        changed();
        menu.back();
      } catch (error) {
        Alert.alert('Not saved', messageOf(error));
      }
    };

    return (
      <Page title={entry.key}>
        {editable ? (
          <>
            <Card>
              <TextInput
                value={draft}
                onChangeText={setDraft}
                multiline
                autoCapitalize="none"
                autoCorrect={false}
                spellCheck={false}
                accessibilityLabel="Value"
                style={{
                  padding: 16,
                  minHeight: 120,
                  textAlignVertical: 'top',
                  color: theme.colors.text,
                  fontFamily: theme.fonts.mono,
                  fontSize: 13,
                }}
              />
            </Card>
            {isJson(saved) && !isJson(draft) ? (
              <Text style={{ color: theme.colors.danger }}>
                This was valid JSON and no longer is. The app may fail to read
                it.
              </Text>
            ) : null}
            <Button
              label="Save"
              onPress={() =>
                void run(() => storage.setItem?.(entry.key, draft))
              }
            />
          </>
        ) : (
          <Section
            note={
              shown.length > MAX_SHOWN_CHARS
                ? 'View only. Only the start is shown.'
                : 'View only.'
            }
          >
            <Card style={{ padding: 16 }}>
              <Text mono selectable style={{ fontSize: 13 }}>
                {entry.value == null
                  ? 'Not set'
                  : shown.slice(0, MAX_SHOWN_CHARS)}
              </Text>
            </Card>
          </Section>
        )}
        {deletable ? (
          <Button
            label="Delete"
            destructive
            onPress={() => setConfirming(true)}
          />
        ) : null}
        <ConfirmDialog
          visible={confirming}
          message={`Delete "${entry.key}"?`}
          confirmLabel="Delete"
          onCancel={() => setConfirming(false)}
          onConfirm={() => {
            setConfirming(false);
            void run(() => storage.removeItem?.(entry.key));
          }}
        />
      </Page>
    );
  }

  function StoreSection({
    store,
    query,
  }: {
    store: DebugStore;
    query: string;
  }) {
    const menu = useDebugMenu();
    const current = useSyncExternalStore(subscribe, getVersion, getVersion);
    const [entries, setEntries] = useState<Entry[]>();
    const [error, setError] = useState<string>();

    useEffect(() => {
      let stale = false;
      readAll(store.storage).then(
        (next) => {
          if (stale) return;
          setEntries(next);
          setError(undefined);
        },
        (reason) => {
          if (!stale) setError(messageOf(reason));
        },
      );
      return () => {
        stale = true;
      };
    }, [store, current]);

    const filtered = entries?.filter(({ key, value }) =>
      `${key} ${value ?? ''}`.toLowerCase().includes(query),
    );

    return (
      <Section title={store.title} note={error}>
        {filtered && filtered.length > 0 ? (
          <Card>
            {filtered.map((entry) => (
              <ListItem
                key={entry.key}
                title={entry.key}
                subtitle={
                  entry.value == null
                    ? 'Not set'
                    : entry.value.slice(0, PREVIEW_CHARS)
                }
                onPress={() =>
                  menu.push(
                    { component: ValuePage, title: entry.key },
                    { store, entry },
                  )
                }
              />
            ))}
          </Card>
        ) : filtered && !error ? (
          <Text muted style={{ paddingHorizontal: 16 }}>
            {query ? 'No matches.' : 'Empty.'}
          </Text>
        ) : null}
      </Section>
    );
  }

  function StoragePage() {
    const [query, setQuery] = useState('');
    const [confirming, setConfirming] = useState(false);

    return (
      <Page title={title}>
        <SearchInput value={query} onChangeText={setQuery} />
        {options.stores.map((store) => (
          <StoreSection
            key={store.title}
            store={store}
            query={query.trim().toLowerCase()}
          />
        ))}
        {options.onDeleteAllData ? (
          <Button
            label="Delete all data"
            destructive
            onPress={() => setConfirming(true)}
          />
        ) : null}
        <ConfirmDialog
          visible={confirming}
          message="All of this app's saved data will be deleted, including view-only values. This can't be undone."
          confirmLabel="Delete"
          onCancel={() => setConfirming(false)}
          onConfirm={() => {
            setConfirming(false);
            void deleteAllData();
          }}
        />
      </Page>
    );
  }

  return {
    id: options.id ?? 'storage',
    title,
    section: options.section ?? 'Inspect',
    order: options.order ?? 55,
    component: StoragePage,
  };
}
