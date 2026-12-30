import { TapTrigger } from './components/TapTrigger';
import { DebugMenu as DebugMenuController } from './controller';

export { DebugMenuProvider, useDebugMenu } from './context';
export type { DebugMenuProviderProps } from './context';
export { TapTrigger, useTapTrigger } from './components/TapTrigger';
export type {
  TapTriggerProps,
  TapTriggerOptions,
} from './components/TapTrigger';
export {
  Page,
  Header,
  Card,
  ListItem,
  Row,
  Button,
  Section,
  Text,
} from './components/primitives';
export { useDebugTheme, DebugThemeProvider } from './theme/ThemeContext';
export {
  resolveTheme,
  lightColors,
  darkColors,
  defaultFonts,
} from './theme/theme';

export type {
  DebugPlugin,
  DebugThemeConfig,
  DebugThemeColors,
  DebugThemeFonts,
  DebugThemeTokens,
  DebugThemeMode,
  DebugDirection,
  DebugTriggers,
  DebugMenuApi,
  DebugPageParams,
  PushTarget,
  CustomPage,
  ShakeSubscribe,
} from './types';

export const DebugMenu = Object.assign(DebugMenuController, {
  TapTrigger,
});
