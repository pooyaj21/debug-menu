import React, { useState } from 'react';
import { Platform } from 'react-native';
import { Button, Card, Page, Text } from '../components/primitives';
import { shareText } from '../format';
import type { InfoItems } from '../info';
import { getNetworkRequests, type NetworkRequest } from '../network/recorder';
import { redactRequest, redactText } from '../network/redact';
import type { DebugPlugin } from '../types';

export type ReportOptions = {
  /** First line of the report. Default "Bug report". */
  title?: string;
  /** App details worth reporting: version, environment, user, screen... */
  info?: InfoItems;
  error?: unknown;
  componentStack?: string | null;
  /** Latest API calls to include. Default 6. */
  maxCalls?: number;
};

export type ReportPluginOptions = Pick<
  ReportOptions,
  'title' | 'info' | 'maxCalls'
> & {
  id?: string;
  section?: string;
  order?: number;
};

const MAX_BODY_CHARS = 240;
const MAX_STACK_CHARS = 1800;

const oneLine = (body: string) =>
  clamp(body.replace(/\s+/g, ' ').trim(), MAX_BODY_CHARS);

function clamp(text: string, max: number) {
  return text.length > max
    ? `${text.slice(0, max)}… (+${text.length - max} chars)`
    : text;
}

function callLines(raw: NetworkRequest, index: number) {
  const request = redactRequest(raw);
  const failed = request.status >= 400 || request.error !== undefined;
  const status = request.error ?? (request.status || 'pending');
  const time = new Date(request.startTime).toISOString().slice(11, 19);
  const lines = [
    `${index + 1}. ${status} ${request.method} ${request.url} · ${request.duration} ms · ${time}`,
  ];
  if (failed && request.dataSent) {
    lines.push(`   → ${oneLine(request.dataSent)}`);
  }
  if (failed && request.response) {
    lines.push(`   ← ${oneLine(request.response)}`);
  }
  return lines;
}

function infoLines(info: InfoItems | undefined) {
  try {
    const items = typeof info === 'function' ? info() : (info ?? {});
    return Object.entries(items).map(
      ([key, value]) => `${key}: ${value ?? ''}`,
    );
  } catch (error) {
    // The report matters most when the app is already broken.
    return [`info failed: ${String(error)}`];
  }
}

function errorLines({ error, componentStack }: ReportOptions) {
  if (error == null) return [];
  const { stack } = error as { stack?: unknown };
  const lines = ['', '--- Error ---', String(error)];
  if (typeof stack === 'string') lines.push(clamp(stack, MAX_STACK_CHARS));
  if (componentStack) {
    lines.push('', clamp(componentStack.trim(), MAX_STACK_CHARS));
  }
  return [redactText(lines.join('\n'))];
}

/** Plain-text report for an error screen; the Bug report page uses it too. */
export function buildReport(options: ReportOptions = {}): string {
  const calls = getNetworkRequests().slice(0, options.maxCalls ?? 6);
  return [
    options.title ?? 'Bug report',
    `Time: ${new Date().toISOString()} (UTC)`,
    `Platform: ${Platform.OS} ${Platform.Version}`,
    ...infoLines(options.info),
    '',
    '--- Last API calls ---',
    ...(calls.length > 0 ? calls.flatMap(callLines) : ['(none recorded)']),
    ...errorLines(options),
  ].join('\n');
}

/** Page previewing a bug report, with a button to share it. */
export function reportPlugin(options: ReportPluginOptions = {}): DebugPlugin {
  function ReportPage() {
    const [report] = useState(() => buildReport(options));
    return (
      <Page title="Bug report">
        <Button label="Share report" onPress={() => shareText(report)} />
        <Card style={{ padding: 16 }}>
          <Text mono selectable style={{ fontSize: 12 }}>
            {report}
          </Text>
        </Card>
      </Page>
    );
  }

  return {
    id: options.id ?? 'report',
    title: 'Bug report',
    section: options.section ?? 'Diagnostics',
    order: options.order ?? 70,
    component: ReportPage,
  };
}
