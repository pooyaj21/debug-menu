import React, { useState } from 'react';
import { Button, ConfirmDialog, Page, Section } from '../components/primitives';
import { useDebugTheme } from '../theme/ThemeContext';
import type { DebugPlugin } from '../types';

export type DebugAction = {
  label: string;
  onPress: () => void | Promise<void>;
  destructive?: boolean;
  /** Button background color, e.g. a warning orange. Wins over `destructive`. */
  color?: string;
  confirm?: string | boolean;
};

export type DebugActionSection = {
  title?: string;
  note?: string;
  actions: DebugAction[];
};

export type ActionsPluginOptions = {
  id?: string;
  title?: string;
  section?: string;
  order?: number;
  /** Shown above the sections. */
  note?: string;
} & (
  | { actions: DebugAction[]; sections?: never }
  | { sections: DebugActionSection[]; actions?: never }
);

export function actionsPlugin(options: ActionsPluginOptions): DebugPlugin {
  const sections: DebugActionSection[] = options.sections ?? [
    { actions: options.actions ?? [] },
  ];

  function ActionsPage() {
    const theme = useDebugTheme();
    const [pending, setPending] = useState<DebugAction | null>(null);

    const run = async (action: DebugAction) => {
      await action.onPress();
      setPending(null);
    };

    return (
      <Page title={options.title ?? 'Actions'}>
        {options.note ? <Section note={options.note} /> : null}
        {sections.map((section, index) => (
          <Section
            key={section.title ?? index}
            title={section.title}
            note={section.note}
          >
            {section.actions.map((action) => (
              <Button
                key={action.label}
                label={action.label}
                destructive={action.destructive}
                // Neutral by default, so colored and destructive ones stand out.
                color={
                  action.color ??
                  (action.destructive ? undefined : theme.colors.surface)
                }
                onPress={() => {
                  if (action.confirm) {
                    setPending(action);
                    return;
                  }
                  void run(action);
                }}
              />
            ))}
          </Section>
        ))}

        <ConfirmDialog
          visible={pending != null}
          message={
            typeof pending?.confirm === 'string'
              ? pending.confirm
              : `Run "${pending?.label}"?`
          }
          onCancel={() => setPending(null)}
          onConfirm={() => {
            if (pending) void run(pending);
          }}
        />
      </Page>
    );
  }

  return {
    id: options.id ?? 'actions',
    title: options.title ?? 'Actions',
    section: options.section ?? 'Controls',
    order: options.order ?? 60,
    component: ActionsPage,
  };
}
