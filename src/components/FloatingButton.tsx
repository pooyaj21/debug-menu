import React, { useRef, useState } from 'react';
import {
  Animated,
  PanResponder,
  StyleSheet,
  View,
  type PanResponderGestureState,
} from 'react-native';
import { getInitialInsets } from '../optional';
import { useDebugTheme } from '../theme/ThemeContext';
import { Text } from './primitives';

const MARGIN = 8;
const TAP_SLOP = 6;

/** Draggable button that opens the menu and rests on the nearest side. */
export function FloatingButton({
  label,
  onPress,
}: {
  label?: string;
  onPress: () => void;
}) {
  const theme = useDebugTheme();
  const [ready, setReady] = useState(false);
  const position = useRef(new Animated.ValueXY()).current;
  // Where it rests: a side and a share of the height, so it survives rotation.
  const rest = useRef({ right: true, top: 0.7 });
  const start = useRef({ x: 0, y: 0 });
  const area = useRef({ width: 0, height: 0 });
  const size = useRef({ width: 0, height: 0 });
  const onPressRef = useRef(onPress);
  onPressRef.current = onPress;

  const settle = (animated: boolean) => {
    if (!area.current.width || !size.current.width) return;
    const insets = getInitialInsets();
    const lowest =
      area.current.height - size.current.height - insets.bottom - MARGIN;
    const toValue = {
      x: rest.current.right
        ? area.current.width - size.current.width - insets.right - MARGIN
        : insets.left + MARGIN,
      y: Math.max(
        insets.top + MARGIN,
        Math.min(rest.current.top * area.current.height, lowest),
      ),
    };
    if (animated) {
      Animated.spring(position, {
        toValue,
        bounciness: 4,
        useNativeDriver: false,
      }).start();
    } else {
      position.setValue(toValue);
      setReady(true);
    }
  };

  const release = (_: unknown, { dx, dy }: PanResponderGestureState) => {
    if (Math.hypot(dx, dy) < TAP_SLOP) {
      onPressRef.current();
    } else {
      const center = start.current.x + dx + size.current.width / 2;
      rest.current = {
        right: center > area.current.width / 2,
        top: (start.current.y + dy) / area.current.height,
      };
    }
    settle(true);
  };

  const responder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        position.stopAnimation((value) => {
          start.current = value;
        });
      },
      onPanResponderMove: (_, { dx, dy }) =>
        position.setValue({
          x: start.current.x + dx,
          y: start.current.y + dy,
        }),
      onPanResponderRelease: release,
      // Android can cancel a held touch over native screens; still a tap.
      onPanResponderTerminate: release,
    }),
  ).current;

  return (
    <View
      pointerEvents="box-none"
      style={styles.area}
      onLayout={({ nativeEvent }) => {
        area.current = nativeEvent.layout;
        settle(false);
      }}
    >
      <Animated.View
        {...responder.panHandlers}
        accessible
        accessibilityRole="button"
        accessibilityLabel={
          label ? `Open debug menu, ${label}` : 'Open debug menu'
        }
        accessibilityActions={[{ name: 'activate' }]}
        onAccessibilityAction={onPress}
        hitSlop={4}
        onLayout={({ nativeEvent }) => {
          size.current = nativeEvent.layout;
          settle(false);
        }}
        style={[
          styles.button,
          {
            backgroundColor: theme.colors.action,
            opacity: ready ? 0.9 : 0,
            transform: position.getTranslateTransform(),
          },
        ]}
      >
        <Text
          weight="medium"
          numberOfLines={1}
          style={{
            color: theme.colors.onAction,
            fontSize: label ? 13 : 20,
          }}
        >
          {label ?? '\u2699\uFE0E'}
        </Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  // LTR so RTL apps don't mirror `left` against the drag direction.
  area: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    direction: 'ltr',
  },
  button: {
    position: 'absolute',
    left: 0,
    top: 0,
    minWidth: 40,
    maxWidth: 140,
    height: 40,
    paddingHorizontal: 10,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
    shadowColor: '#000000',
    shadowOpacity: 0.25,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
  },
});
