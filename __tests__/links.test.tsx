import React from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { Alert } from 'react-native';
import { DebugMenuContext } from '../src/menuContext';
import { linksPlugin } from '../src/links';

jest.mock('../src/optional', () => ({
  getScreens: () => null,
  getSafeArea: () => null,
  getGestureHandler: () => null,
  useSafeInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

const calls: string[] = [];
const menu = {
  push: () => undefined,
  back: () => undefined,
  open: () => undefined,
  close: () => void calls.push('close'),
  params: {},
};

function mount(open: (url: string) => unknown) {
  const Page = linksPlugin({
    links: [{ label: 'Product', url: '/products/12' }],
    open,
  }).component;
  let renderer!: ReactTestRenderer;
  act(() => {
    renderer = create(
      <DebugMenuContext.Provider value={menu}>
        <Page />
      </DebugMenuContext.Provider>,
    );
  });
  return renderer;
}

beforeEach(() => calls.splice(0));

it('closes the menu, then opens a typed or listed link', async () => {
  const { root, unmount } = mount((url) => calls.push(url));
  const submit = () =>
    act(async () => {
      const input = root.findAll((node) => !!node.props.onSubmitEditing)[0]!;
      (input.props.onSubmitEditing as () => void)();
    });

  await submit();
  expect(calls).toEqual([]);

  const input = root.findAll((node) => !!node.props.onChangeText)[0]!;
  act(() => (input.props.onChangeText as (t: string) => void)(' app://x '));
  await submit();
  expect(calls).toEqual(['close', 'app://x']);

  const row = root.findAll((node) => node.props.title === 'Product')[0]!;
  await act(async () => (row.props.onPress as () => void)());
  expect(calls.slice(2)).toEqual(['close', '/products/12']);
  act(unmount);
});

it('says so when a link cannot be opened', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  const { root, unmount } = mount(async () => {
    throw new Error('No app for it');
  });
  const row = root.findAll((node) => node.props.title === 'Product')[0]!;
  await act(async () => (row.props.onPress as () => void)());
  expect(alert).toHaveBeenCalledWith('Could not open link', 'No app for it');
  act(unmount);
});
