import React, { useContext, type ReactNode } from 'react';
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text as RNText,
  TextInput,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { useDebugTheme } from '../theme/ThemeContext';
import { onColor } from '../theme/theme';
import { DirectionContext, useDebugMenu } from '../menuContext';
import { getGestureHandler, useSafeInsets } from '../optional';
import type { DebugThemeTokens } from '../types';
import { DebugPressable } from './DebugPressable';

type Weight = 'regular' | 'medium' | 'bold';

const WEIGHTS: Record<Weight, TextStyle['fontWeight']> = {
  regular: '400',
  medium: '500',
  bold: '700',
};

// A custom family already encodes its weight; only the system font gets fontWeight.
function fontFor(theme: DebugThemeTokens, weight: Weight): TextStyle {
  const family = theme.fonts[weight] ?? theme.fonts.regular;
  return family === 'System'
    ? { fontWeight: WEIGHTS[weight] }
    : { fontFamily: family };
}

export function Text({
  children,
  muted,
  mono,
  weight = 'regular',
  style,
  numberOfLines,
  selectable,
}: {
  children: ReactNode;
  muted?: boolean;
  mono?: boolean;
  weight?: Weight;
  style?: StyleProp<TextStyle>;
  numberOfLines?: number;
  selectable?: boolean;
}) {
  const theme = useDebugTheme();
  return (
    <RNText
      numberOfLines={numberOfLines}
      selectable={selectable}
      style={[
        {
          color: muted ? theme.colors.textMuted : theme.colors.text,
          fontSize: 15,
        },
        mono ? { fontFamily: theme.fonts.mono } : fontFor(theme, weight),
        style,
      ]}
    >
      {children}
    </RNText>
  );
}

/**
 * Back arrow drawn with views, so the core needs no SVG dependency. The box is
 * pinned to LTR (RN swaps `left` in RTL, which would break the strokes) and
 * mirrored as a whole in RTL, where "back" points right.
 */
function BackIcon({ color }: { color: string }) {
  const direction = useContext(DirectionContext);
  return (
    <View
      style={[
        styles.icon,
        direction === 'rtl' ? styles.iconMirrored : undefined,
      ]}
    >
      <View style={[styles.iconShaft, { backgroundColor: color }]} />
      <View
        style={[styles.iconHead, styles.iconHeadUp, { backgroundColor: color }]}
      />
      <View
        style={[
          styles.iconHead,
          styles.iconHeadDown,
          { backgroundColor: color },
        ]}
      />
    </View>
  );
}

/** Points to the end side: right in LTR, mirrored in RTL. */
export function Chevron() {
  const theme = useDebugTheme();
  const direction = useContext(DirectionContext);
  return (
    <View
      style={[
        styles.chevron,
        { borderColor: theme.colors.textMuted },
        { transform: [{ rotate: direction === 'rtl' ? '-135deg' : '45deg' }] },
      ]}
    />
  );
}

/** Text button for the `right` slot of `Page` / `Header`. */
export function HeaderButton({
  label,
  onPress,
}: {
  label: string;
  onPress: () => void;
}) {
  const theme = useDebugTheme();
  return (
    <DebugPressable
      accessibilityRole="button"
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => [
        styles.headerButton,
        {
          backgroundColor: theme.colors.surface,
          borderRadius: theme.radius,
          opacity: pressed ? 0.6 : 1,
        },
      ]}
    >
      <Text weight="medium">{label}</Text>
    </DebugPressable>
  );
}

export function SearchInput({
  value,
  onChangeText,
  placeholder = 'Search',
  onSubmit,
}: {
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
  onSubmit?: () => void;
}) {
  const theme = useDebugTheme();
  return (
    <TextInput
      value={value}
      onChangeText={onChangeText}
      onSubmitEditing={onSubmit}
      placeholder={placeholder}
      accessibilityLabel={placeholder}
      placeholderTextColor={theme.colors.textMuted}
      autoCapitalize="none"
      autoCorrect={false}
      style={[
        styles.search,
        {
          backgroundColor: theme.colors.surface,
          color: theme.colors.text,
          borderRadius: theme.radius,
        },
        fontFor(theme, 'regular'),
      ]}
    />
  );
}

export function ConfirmDialog({
  visible,
  message,
  confirmLabel = 'Confirm',
  onCancel,
  onConfirm,
}: {
  visible: boolean;
  message: string;
  confirmLabel?: string;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const theme = useDebugTheme();
  // On Android a Modal is its own window, so taps need their own gesture root.
  const Root = getGestureHandler()?.GestureHandlerRootView ?? View;
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onCancel}
    >
      <Root style={styles.dialogBackdrop}>
        <View
          style={[
            styles.dialog,
            {
              backgroundColor: theme.colors.surface,
              borderRadius: theme.radius,
            },
          ]}
        >
          <Text weight="bold" style={{ fontSize: 17 }}>
            Confirm
          </Text>
          <Text muted>{message}</Text>
          <View style={styles.dialogButtons}>
            <DebugPressable
              accessibilityRole="button"
              hitSlop={12}
              onPress={onCancel}
            >
              <Text>Cancel</Text>
            </DebugPressable>
            <DebugPressable
              accessibilityRole="button"
              hitSlop={12}
              onPress={onConfirm}
            >
              <Text weight="bold" style={{ color: theme.colors.danger }}>
                {confirmLabel}
              </Text>
            </DebugPressable>
          </View>
        </View>
      </Root>
    </Modal>
  );
}

/** Single-choice row of pills: filters and tabs. */
export function Chips<K extends string>({
  items,
  selected,
  onSelect,
}: {
  items: Array<{ key: K; label: string }>;
  selected: K;
  onSelect: (key: K) => void;
}) {
  const theme = useDebugTheme();
  const { primary, border, surface, text } = theme.colors;
  return (
    <View style={styles.chips}>
      {items.map((item) => {
        const active = item.key === selected;
        return (
          <DebugPressable
            key={item.key}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            onPress={() => onSelect(item.key)}
            style={[
              styles.chip,
              {
                borderColor: active ? primary : border,
                backgroundColor: active ? primary : surface,
                borderRadius: theme.radius,
              },
            ]}
          >
            <Text
              style={{ fontSize: 13, color: active ? onColor(primary) : text }}
            >
              {item.label}
            </Text>
          </DebugPressable>
        );
      })}
    </View>
  );
}

export function Header({ title, right }: { title: string; right?: ReactNode }) {
  const theme = useDebugTheme();
  const menu = useDebugMenu();

  return (
    <View style={[styles.header, { backgroundColor: theme.colors.background }]}>
      <DebugPressable
        accessibilityRole="button"
        accessibilityLabel="Back"
        onPress={menu.back}
        hitSlop={8}
        style={({ pressed }) => [
          styles.backButton,
          {
            backgroundColor: theme.colors.surface,
            borderRadius: theme.radius,
            opacity: pressed ? 0.6 : 1,
          },
        ]}
      >
        <BackIcon color={theme.colors.text} />
      </DebugPressable>
      <RNText
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.8}
        style={[
          styles.headerTitle,
          { color: theme.colors.text },
          fontFor(theme, 'medium'),
        ]}
      >
        {title}
      </RNText>
      {right ? <View style={styles.headerRight}>{right}</View> : null}
    </View>
  );
}

export function Page({
  title,
  right,
  children,
  scroll = true,
  padded = true,
}: {
  title: string;
  right?: ReactNode;
  children: ReactNode;
  scroll?: boolean;
  /** false: content runs edge to edge (only the safe-area bottom is kept). */
  padded?: boolean;
}) {
  const theme = useDebugTheme();
  const insets = useSafeInsets();
  const contentStyle = padded ? styles.pageContent : undefined;

  return (
    <View
      style={[
        styles.page,
        { backgroundColor: theme.colors.background, paddingTop: insets.top },
      ]}
    >
      <Header title={title} right={right} />
      {scroll ? (
        <ScrollView
          style={styles.flex}
          contentContainerStyle={[
            contentStyle,
            { paddingBottom: (padded ? 20 : 0) + insets.bottom },
          ]}
          keyboardShouldPersistTaps="handled"
        >
          {children}
        </ScrollView>
      ) : (
        <View
          style={[styles.flex, contentStyle, { paddingBottom: insets.bottom }]}
        >
          {children}
        </View>
      )}
    </View>
  );
}

export function Section({
  title,
  note,
  children,
}: {
  title?: string;
  note?: string;
  children?: ReactNode;
}) {
  return (
    <View style={styles.section}>
      {title ? (
        <Text muted weight="medium" style={styles.sectionTitle}>
          {title}
        </Text>
      ) : null}
      {note ? (
        <Text muted style={styles.note}>
          {note}
        </Text>
      ) : null}
      {children}
    </View>
  );
}

/** Rounded surface that groups `ListItem`s or any other content. */
export function Card({
  children,
  style,
}: {
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const theme = useDebugTheme();
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: theme.colors.surface, borderRadius: theme.radius },
      ]}
    >
      <View style={[styles.cardContent, style]}>{children}</View>
    </View>
  );
}

export function ListItem({
  title,
  subtitle,
  icon,
  right,
  onPress,
  destructive,
}: {
  title: string;
  subtitle?: string;
  icon?: ReactNode;
  /** Defaults to a chevron when `onPress` is set. */
  right?: ReactNode;
  onPress?: () => void;
  destructive?: boolean;
}) {
  const theme = useDebugTheme();
  const content = (
    <View style={[styles.row, { borderBottomColor: theme.colors.border }]}>
      {icon}
      <View style={styles.rowBody}>
        <Text
          weight="medium"
          numberOfLines={1}
          style={destructive ? { color: theme.colors.danger } : undefined}
        >
          {title}
        </Text>
        {subtitle ? (
          <Text muted numberOfLines={2} style={styles.rowSubtitle}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {right === undefined && onPress ? <Chevron /> : right}
    </View>
  );

  if (!onPress) return content;
  return (
    <DebugPressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
    >
      {content}
    </DebugPressable>
  );
}

export const Row = ListItem;

export function Button({
  label,
  onPress,
  destructive,
  color,
  icon,
  style,
}: {
  label: string;
  onPress: () => void;
  destructive?: boolean;
  /** Background color; wins over `destructive`. The label turns black or white to stay readable. */
  color?: string;
  icon?: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const theme = useDebugTheme();
  const fill = color ?? (destructive ? theme.colors.danger : undefined);
  return (
    <DebugPressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: fill ?? theme.colors.action,
          borderRadius: theme.radius,
          opacity: pressed ? 0.8 : 1,
        },
        style,
      ]}
    >
      {icon}
      <Text
        weight="medium"
        style={{
          color: fill ? onColor(fill) : theme.colors.onAction,
          textAlign: 'center',
        }}
      >
        {label}
      </Text>
    </DebugPressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  page: { flex: 1 },
  pageContent: { padding: 20, gap: 24 },
  header: {
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    gap: 8,
  },
  backButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { flex: 1, fontSize: 18, marginEnd: 8 },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  // 24x24 box: shaft (5,12)->(19,12), head strokes (5,12)->(10,7) and (10,17).
  icon: { width: 24, height: 24, direction: 'ltr' },
  iconMirrored: { transform: [{ scaleX: -1 }] },
  iconShaft: {
    position: 'absolute',
    left: 4,
    top: 11,
    width: 16,
    height: 2,
    borderRadius: 1,
  },
  iconHead: {
    position: 'absolute',
    left: 2.97,
    width: 9.07,
    height: 2,
    borderRadius: 1,
  },
  iconHeadUp: { top: 8.5, transform: [{ rotate: '-45deg' }] },
  iconHeadDown: { top: 13.5, transform: [{ rotate: '45deg' }] },
  section: { gap: 10 },
  sectionTitle: { fontSize: 13, paddingHorizontal: 16 },
  note: { fontSize: 13, paddingHorizontal: 16 },
  chevron: {
    width: 8,
    height: 8,
    borderTopWidth: 2,
    borderRightWidth: 2,
    // Keeps the drawn corner fixed; RTL would swap the right border.
    direction: 'ltr',
  },
  headerButton: { paddingHorizontal: 12, paddingVertical: 8 },
  search: { paddingHorizontal: 16, paddingVertical: 12, fontSize: 15 },
  dialogBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  dialog: { width: '100%', maxWidth: 360, padding: 20, gap: 16 },
  dialogButtons: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 24,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderWidth: 1, paddingHorizontal: 12, paddingVertical: 6 },
  card: { overflow: 'hidden' },
  // Pushes the last row's divider out of the clipped card.
  cardContent: { marginBottom: -StyleSheet.hairlineWidth },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 48,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rowBody: { flex: 1 },
  rowSubtitle: { marginTop: 2, fontSize: 13 },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 48,
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
});
