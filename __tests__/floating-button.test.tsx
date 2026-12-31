import React from 'react';
import {
  act,
  create,
  type ReactTestInstance,
  type ReactTestRenderer,
} from 'react-test-renderer';
import { PanResponder, Text, type PanResponderCallbacks } from 'react-native';
import { DebugMenuProvider } from '../src';

jest.mock('../src/optional', () => {
  const insets = { top: 50, bottom: 30, left: 0, right: 0 };
  return {
    getScreens: () => null,
    getSafeArea: () => null,
    getGestureHandler: () => null,
    useSafeInsets: () => insets,
    getInitialInsets: () => insets,
  };
});

let renderer: ReactTestRenderer;
let gesture: PanResponderCallbacks;

function mount(floatingButton?: boolean | string) {
  const createResponder = PanResponder.create;
  jest.spyOn(PanResponder, 'create').mockImplementation((config) => {
    gesture = config;
    return createResponder(config);
  });
  act(() => {
    renderer = create(
      <DebugMenuProvider enabled plugins={[]} floatingButton={floatingButton}>
        <Text>app</Text>
      </DebugMenuProvider>,
    );
  });
}

const find = (test: (node: ReactTestInstance) => boolean) =>
  renderer.root.findAll(test);
const button = () =>
  find((node) =>
    String(node.props.accessibilityLabel).startsWith('Open debug menu'),
  );
const layout = (node: ReactTestInstance, width: number, height: number) =>
  act(() =>
    (node.props.onLayout as (event: unknown) => void)({
      nativeEvent: { layout: { x: 0, y: 0, width, height } },
    }),
  );
const drag = (dx: number, dy: number) =>
  act(() => {
    const state = { dx, dy } as never;
    gesture.onPanResponderGrant!({} as never, state);
    gesture.onPanResponderMove!({} as never, state);
    gesture.onPanResponderRelease!({} as never, state);
    jest.runAllTimers();
  });
const menuIsOpen = () =>
  find((node) => node.props.children === 'No plugins registered.').length > 0;
/** Resting place, read from the host view's transform. */
const place = () => {
  const host = button().filter((node) => typeof node.type === 'string')[0]!;
  const style = Object.assign(
    {},
    ...[host.props.style as object[]].flat(Infinity),
  ) as { transform: Array<Record<string, number>> };
  const { translateX, translateY } = Object.assign(
    {},
    ...style.transform,
  ) as Record<string, number>;
  return { x: Math.round(translateX!), y: Math.round(translateY!) };
};

beforeEach(() => jest.useFakeTimers());
afterEach(() => {
  act(() => renderer.unmount());
  jest.restoreAllMocks();
  jest.useRealTimers();
});

it('is not there unless asked for', () => {
  mount();
  expect(button()).toHaveLength(0);
});

it('rests on the nearest side inside the safe area, and a tap opens the menu', () => {
  mount('Stage');
  const area = find(
    (node) => node.props.pointerEvents === 'box-none' && !!node.props.onLayout,
  )[0]!;
  layout(area, 400, 800);
  layout(button()[0]!, 60, 40);
  expect(place()).toEqual({ x: 332, y: 560 });

  drag(-250, -100);
  expect(place()).toEqual({ x: 8, y: 460 });
  drag(50, 900);
  expect(place()).toEqual({ x: 8, y: 722 });
  expect(menuIsOpen()).toBe(false);

  // Rotation keeps the side.
  layout(area, 800, 400);
  expect(place()).toEqual({ x: 8, y: 322 });

  drag(2, 1);
  expect(menuIsOpen()).toBe(true);
});
