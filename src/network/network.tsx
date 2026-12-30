import React from 'react';
import { View } from 'react-native';
import { Page, Text } from '../components/primitives';
import { useDebugTheme } from '../theme/ThemeContext';
import { onColor } from '../theme/theme';
import type { DebugPlugin } from '../types';

export type NetworkPluginOptions = {
  id?: string;
  title?: string;
  section?: string;
  order?: number;
  compact?: boolean;
};

type NetworkLoggerModule = {
  default: React.ComponentType<{
    compact?: boolean;
    theme?: { colors: Record<string, string> };
  }>;
  startNetworkLogging?: (options?: Record<string, unknown>) => void;
  clearRequests?: () => void;
  getRequests?: () => unknown[];
};

function loadNetworkLogger(): NetworkLoggerModule | null {
  try {
    // Optional peer — absent installs must not crash the menu.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('react-native-network-logger') as NetworkLoggerModule;
  } catch {
    return null;
  }
}

export function startNetworkLogging(options?: Record<string, unknown>): void {
  const mod = loadNetworkLogger();
  mod?.startNetworkLogging?.(options);
}

export function clearNetworkLogs(): void {
  const mod = loadNetworkLogger();
  mod?.clearRequests?.();
}

/**
 * Logged requests, newest first. Use this instead of importing
 * `react-native-network-logger` directly so production (noop) bundles stay free
 * of the package. Pass its `NetworkRequestInfo` type as `T` (type-only import).
 */
export function getNetworkRequests<T = unknown>(): T[] {
  const mod = loadNetworkLogger();
  return (mod?.getRequests?.() ?? []) as T[];
}

function MissingNetworkLogger() {
  return (
    <Page title="Network">
      <Text muted>
        Install `react-native-network-logger` to use the network plugin.
      </Text>
    </Page>
  );
}

export function networkPlugin(options: NetworkPluginOptions = {}): DebugPlugin {
  const title = options.title ?? 'Network';
  const compact = options.compact ?? true;

  function NetworkPage() {
    const { colors } = useDebugTheme();
    const mod = loadNetworkLogger();
    if (!mod?.default) {
      return <MissingNetworkLogger />;
    }
    const Logger = mod.default;
    return (
      <Page title={title} scroll={false} padded={false}>
        <View style={{ flex: 1 }}>
          <Logger
            compact={compact}
            theme={{
              colors: {
                background: colors.background,
                card: colors.surface,
                text: colors.text,
                muted: colors.textMuted,
                link: colors.primary,
                secondary: colors.primary,
                onSecondary: onColor(colors.primary),
              },
            }}
          />
        </View>
      </Page>
    );
  }

  return {
    id: options.id ?? 'network',
    title,
    section: options.section ?? 'Inspect',
    order: options.order ?? 10,
    component: NetworkPage,
  };
}
