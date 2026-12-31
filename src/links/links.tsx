import React, { useState } from 'react';
import { Alert, Linking } from 'react-native';
import {
  Button,
  Card,
  ListItem,
  Page,
  SearchInput,
  Section,
} from '../components/primitives';
import { useDebugMenu } from '../menuContext';
import type { DebugPlugin } from '../types';

export type DebugLink = {
  label: string;
  /** Whatever `open` takes: a full URL, or a route path with a router. */
  url: string;
};

export type LinksPluginOptions = {
  id?: string;
  title?: string;
  section?: string;
  order?: number;
  links?: DebugLink[];
  /** Default `Linking.openURL`. Pass e.g. `router.push` to use route paths. */
  open?: (url: string) => unknown;
};

/** Page that opens a typed or listed link, closing the menu first. */
export function linksPlugin(options: LinksPluginOptions = {}): DebugPlugin {
  const title = options.title ?? 'Open link';
  const links = options.links ?? [];

  function LinksPage() {
    const menu = useDebugMenu();
    const [typed, setTyped] = useState('');

    const open = async (url: string) => {
      menu.close();
      try {
        await (options.open ?? ((link) => Linking.openURL(link)))(url);
      } catch (error) {
        Alert.alert(
          'Could not open link',
          error instanceof Error ? error.message : String(error),
        );
      }
    };
    const openTyped = () => {
      const url = typed.trim();
      if (url) void open(url);
    };

    return (
      <Page title={title}>
        <Section>
          <SearchInput
            value={typed}
            onChangeText={setTyped}
            placeholder="Link"
            onSubmit={openTyped}
          />
          <Button label="Open" onPress={openTyped} />
        </Section>
        {links.length > 0 ? (
          <Section title="Links">
            <Card>
              {links.map((link) => (
                <ListItem
                  key={link.label}
                  title={link.label}
                  subtitle={link.url}
                  onPress={() => void open(link.url)}
                />
              ))}
            </Card>
          </Section>
        ) : null}
      </Page>
    );
  }

  return {
    id: options.id ?? 'links',
    title,
    section: options.section ?? 'Controls',
    order: options.order ?? 45,
    component: LinksPage,
  };
}
