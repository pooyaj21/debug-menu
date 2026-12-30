import { processColor } from 'react-native';
import type {
  DebugThemeColors,
  DebugThemeConfig,
  DebugThemeFonts,
  DebugThemeTokens,
} from '../types';

export const lightColors: DebugThemeColors = {
  background: '#f2f2f7',
  surface: '#ffffff',
  text: '#1c1c1e',
  textMuted: '#6b6b70',
  primary: '#4f46e5',
  danger: '#d70015',
  border: '#e5e5ea',
  action: '#4f46e5',
  onAction: '#ffffff',
};

export const darkColors: DebugThemeColors = {
  background: '#000000',
  surface: '#1c1c1e',
  text: '#f5f5f7',
  textMuted: '#98989f',
  primary: '#818cf8',
  danger: '#ff453a',
  border: '#38383a',
  action: '#818cf8',
  onAction: '#000000',
};

export const defaultFonts: DebugThemeFonts = {
  regular: 'System',
  mono: 'Courier',
};

const DEFAULT_RADIUS = 12;

/** Black or white, whichever has the higher WCAG contrast on `background`. */
export function onColor(background: string): '#ffffff' | '#000000' {
  const argb = processColor(background);
  if (typeof argb !== 'number') return '#ffffff';
  const channel = (shift: number) => {
    const value = ((argb >>> shift) & 0xff) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  const luminance =
    0.2126 * channel(16) + 0.7152 * channel(8) + 0.0722 * channel(0);
  // Contrast with black and with white is equal at this luminance.
  return luminance > 0.179 ? '#000000' : '#ffffff';
}

export function resolveTheme(
  scheme: 'light' | 'dark',
  config?: DebugThemeConfig,
): DebugThemeTokens {
  const base = scheme === 'dark' ? darkColors : lightColors;
  const primary = config?.colors?.primary ?? base.primary;
  const action = config?.colors?.action ?? primary;
  const onAction = config?.colors?.onAction ?? onColor(action);
  return {
    colors: { ...base, ...config?.colors, primary, action, onAction },
    fonts: { ...defaultFonts, ...config?.fonts },
    radius: config?.radius ?? DEFAULT_RADIUS,
  };
}
