import React from 'react';
import {
  act,
  create,
  type ReactTestInstance,
  type ReactTestRenderer,
} from 'react-test-renderer';
import { DebugMenu, DebugMenuProvider } from '../src';
import { storagePlugin, type DebugStore } from '../src/storage';

jest.mock('../src/optional', () => ({
  getScreens: () => null,
  getSafeArea: () => null,
  getGestureHandler: () => null,
  useSafeInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

function memoryStore(
  data: Record<string, string>,
  rules: Partial<DebugStore> = {},
): DebugStore {
  return {
    title: 'App',
    storage: {
      getAllKeys: async () => Object.keys(data),
      getItem: async (key) => data[key] ?? null,
      setItem: async (key: string, value: string) => {
        data[key] = value;
      },
      removeItem: async (key: string) => {
        delete data[key];
      },
    },
    ...rules,
  };
}

let renderer: ReactTestRenderer;

async function openStorage(stores: DebugStore[], onDeleteAllData?: () => void) {
  const plugins = [storagePlugin({ stores, onDeleteAllData })];
  await act(async () => {
    renderer = create(
      <DebugMenuProvider enabled plugins={plugins}>
        <></>
      </DebugMenuProvider>,
    );
  });
  await act(async () => DebugMenu.open('storage'));
}

const textOf = (node: ReactTestInstance | string): string =>
  typeof node === 'string' ? node : node.children.map(textOf).join('');

const buttons = (label: string) =>
  renderer.root.findAll(
    (node) =>
      node.props.accessibilityRole === 'button' &&
      typeof node.props.onPress === 'function' &&
      textOf(node).startsWith(label),
  );

const press = (label: string) =>
  act(async () => {
    const [button] = buttons(label);
    (button!.props.onPress as () => void)();
  });

afterEach(() => act(() => renderer.unmount()));

it('is view-only by default', async () => {
  await openStorage([memoryStore({ lang: 'en' })]);
  await press('lang');
  expect(textOf(renderer.root)).toContain('View only.');
  expect(buttons('Save')).toHaveLength(0);
  expect(buttons('Delete')).toHaveLength(0);
});

it('edits and deletes only the allowed keys', async () => {
  const data = { lang: 'en', token: 'abc' };
  await openStorage([
    memoryStore(data, {
      canEdit: (key) => key === 'lang',
      canDelete: (key) => key === 'token',
    }),
  ]);

  await press('lang');
  expect(buttons('Delete')).toHaveLength(0);
  const input = renderer.root.findAll(
    (node) => node.props.accessibilityLabel === 'Value',
  )[0]!;
  act(() => (input.props.onChangeText as (text: string) => void)('ar'));
  await press('Save');
  expect(data.lang).toBe('ar');

  await press('token');
  expect(buttons('Save')).toHaveLength(0);
  await press('Delete');
  expect(data.token).toBe('abc');
  // The dialog's own button is the last one.
  await act(async () => {
    (buttons('Delete').pop()!.props.onPress as () => void)();
  });
  expect(data).toEqual({ lang: 'ar' });
  expect(buttons('token')).toHaveLength(0);
});

it('deletes everything after confirmation, then resets the app', async () => {
  const app = { lang: 'en' };
  const secure = { token: 'abc' };
  const onDeleteAllData = jest.fn(() =>
    expect([app, secure]).toEqual([{}, {}]),
  );
  await openStorage(
    [memoryStore(app), memoryStore(secure, { title: 'Secure' })],
    onDeleteAllData,
  );

  await press('Delete all data');
  expect(app).toEqual({ lang: 'en' });
  await act(async () => {
    (buttons('Delete').pop()!.props.onPress as () => void)();
  });
  expect(onDeleteAllData).toHaveBeenCalledTimes(1);
  expect([app, secure]).toEqual([{}, {}]);
});

it('has no delete-all button unless asked for', async () => {
  await openStorage([memoryStore({ lang: 'en' })]);
  expect(buttons('Delete all data')).toHaveLength(0);
});
