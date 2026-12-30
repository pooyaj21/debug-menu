import React, { useMemo } from 'react';
import { StyleSheet } from 'react-native';
import { useDebugMenu, useDebugPlugins } from '../menuContext';
import { Card, Chevron, ListItem, Page, Section, Text } from './primitives';
import type { DebugPlugin } from '../types';

function groupPlugins(plugins: DebugPlugin[]) {
  const sorted = [...plugins].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  const groups = new Map<string, DebugPlugin[]>();
  for (const plugin of sorted) {
    const section = plugin.section ?? 'General';
    const list = groups.get(section) ?? [];
    list.push(plugin);
    groups.set(section, list);
  }
  return [...groups.entries()];
}

export function HomePage() {
  const plugins = useDebugPlugins();
  const menu = useDebugMenu();
  const groups = useMemo(() => groupPlugins(plugins), [plugins]);

  return (
    <Page title="Debug">
      {groups.length === 0 ? (
        <Text muted>No plugins registered.</Text>
      ) : (
        groups.map(([section, items]) => (
          <Section key={section} title={section}>
            <Card>
              {items.map((plugin) => {
                const badge = plugin.badge?.();
                return (
                  <ListItem
                    key={plugin.id}
                    title={plugin.title}
                    icon={plugin.icon}
                    right={
                      badge != null ? (
                        <>
                          <Text muted numberOfLines={1} style={styles.badge}>
                            {badge}
                          </Text>
                          <Chevron />
                        </>
                      ) : undefined
                    }
                    onPress={() => menu.push(plugin.id)}
                  />
                );
              })}
            </Card>
          </Section>
        ))
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  badge: { maxWidth: '50%' },
});
