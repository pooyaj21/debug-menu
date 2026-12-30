import React, { useMemo, useState, useSyncExternalStore } from 'react';
import {
  Button,
  Card,
  Chips,
  HeaderButton,
  ListItem,
  Page,
  SearchInput,
  Section,
  Text,
} from '../components/primitives';
import { byteLength, formatTime, shareText } from '../format';
import { useDebugMenu } from '../menuContext';
import { useDebugTheme } from '../theme/ThemeContext';
import type { DebugPlugin } from '../types';
import {
  clearNetworkLogs,
  getNetworkRequests,
  settings,
  subscribe,
  toCurl,
  type NetworkRequest,
} from './recorder';

export type NetworkPluginOptions = {
  id?: string;
  title?: string;
  section?: string;
  order?: number;
  /** Calls kept, bodies included (oldest dropped). Default 50. */
  maxRequests?: number;
};

type Tab = 'overview' | 'request' | 'response';

const TABS: Array<{ key: Tab; label: string }> = [
  { key: 'overview', label: 'Overview' },
  { key: 'request', label: 'Request' },
  { key: 'response', label: 'Response' },
];

// A longer <Text> makes the page stutter; Share still has the whole body.
const MAX_SHOWN_CHARS = 20_000;

function useNetworkRequests() {
  return useSyncExternalStore(
    subscribe,
    getNetworkRequests,
    getNetworkRequests,
  );
}

function isPending(request: NetworkRequest) {
  return request.status === 0 && request.error === undefined;
}

function isFailed(request: NetworkRequest) {
  return request.status >= 400 || request.error !== undefined;
}

function statusText(request: NetworkRequest) {
  if (request.error !== undefined) return 'ERR';
  return isPending(request) ? '···' : String(request.status);
}

function splitUrl(url: string) {
  const match = /^(?:[a-z]+:)?\/\/([^/?#]+)(.*)$/i.exec(url);
  return match
    ? { host: match[1]!, path: match[2] || '/' }
    : { host: '', path: url };
}

function formatSize(bytes: number) {
  return bytes < 1024 ? `${bytes} B` : `${(bytes / 1024).toFixed(1)} kB`;
}

function pretty(body: string) {
  try {
    return JSON.stringify(JSON.parse(body), null, 2);
  } catch {
    return body;
  }
}

function rowSubtitle(request: NetworkRequest) {
  return [
    splitUrl(request.url).host,
    formatTime(request.startTime),
    isPending(request) ? undefined : `${request.duration} ms`,
    request.responseSize === undefined
      ? undefined
      : formatSize(request.responseSize),
  ]
    .filter(Boolean)
    .join(' · ');
}

function overview(request: NetworkRequest): Array<[string, string]> {
  const rows: Array<[string, string | undefined]> = [
    ['URL', request.url],
    ['Method', request.method],
    ['Status', isPending(request) ? 'Waiting for response' : undefined],
    ['Status', request.status ? String(request.status) : undefined],
    ['Error', request.error],
    ['Time', new Date(request.startTime).toLocaleString()],
    ['Duration', isPending(request) ? undefined : `${request.duration} ms`],
    [
      'Request size',
      request.dataSent && !request.formData
        ? formatSize(byteLength(request.dataSent))
        : undefined,
    ],
    [
      'Response size',
      request.responseSize === undefined
        ? undefined
        : formatSize(request.responseSize),
    ],
  ];
  return rows.filter((row): row is [string, string] => row[1] !== undefined);
}

function toText(request: NetworkRequest) {
  const lines = (rows: Array<[string, string]>) =>
    rows.map(([key, value]) => `${key}: ${value}`).join('\n');
  const part = (
    title: string,
    headers: Record<string, string>,
    body: string | undefined,
  ) =>
    `--- ${title} ---\n${lines(Object.entries(headers))}\n\n${
      body === undefined ? '(no body)' : pretty(body)
    }`;
  return [
    lines(overview(request)),
    part('Request', request.requestHeaders, request.dataSent),
    part('Response', request.responseHeaders, request.response),
  ].join('\n\n');
}

function Rows({ rows }: { rows: Array<[string, string]> }) {
  return (
    <Card style={{ padding: 16, gap: 12 }}>
      {rows.map(([key, value]) => (
        <Text key={key} selectable style={{ fontSize: 13 }}>
          <Text muted style={{ fontSize: 13 }}>
            {key}
          </Text>
          {`\n${value}`}
        </Text>
      ))}
    </Card>
  );
}

function Message({
  headers,
  body,
}: {
  headers: Record<string, string>;
  body?: string;
}) {
  const text = useMemo(
    () => (body === undefined ? undefined : pretty(body)),
    [body],
  );
  const headerRows = Object.entries(headers);
  return (
    <>
      <Section
        title="Body"
        note={
          text !== undefined && text.length > MAX_SHOWN_CHARS
            ? 'Only the start is shown. Share has the rest.'
            : undefined
        }
      >
        <Card style={{ padding: 16 }}>
          {text === undefined ? (
            <Text muted>No body.</Text>
          ) : (
            <Text mono selectable style={{ fontSize: 13 }}>
              {text.slice(0, MAX_SHOWN_CHARS)}
            </Text>
          )}
        </Card>
      </Section>
      {headerRows.length > 0 ? (
        <Section title="Headers">
          <Rows rows={headerRows} />
        </Section>
      ) : null}
    </>
  );
}

function DetailPage() {
  const menu = useDebugMenu();
  const requests = useNetworkRequests();
  const [tab, setTab] = useState<Tab>('overview');
  const request = requests.find((item) => item.id === menu.params.requestId);

  if (!request) {
    return (
      <Page title="Request">
        <Text muted>Request not found. It may have been cleared.</Text>
      </Page>
    );
  }

  return (
    <Page
      title={`${request.method} ${splitUrl(request.url).path}`}
      right={
        <HeaderButton
          label="Share"
          onPress={() => shareText(toText(request))}
        />
      }
    >
      <Chips items={TABS} selected={tab} onSelect={setTab} />
      {tab === 'overview' ? (
        <>
          <Rows rows={overview(request)} />
          <Button
            label="Share as cURL"
            onPress={() => shareText(toCurl(request))}
          />
        </>
      ) : tab === 'request' ? (
        <Message headers={request.requestHeaders} body={request.dataSent} />
      ) : (
        <Message headers={request.responseHeaders} body={request.response} />
      )}
    </Page>
  );
}

function ListPage({ title }: { title: string }) {
  const theme = useDebugTheme();
  const menu = useDebugMenu();
  const requests = useNetworkRequests();
  const [query, setQuery] = useState('');

  const q = query.trim().toLowerCase();
  const filtered = requests.filter((request) =>
    `${request.method} ${request.url} ${statusText(request)}`
      .toLowerCase()
      .includes(q),
  );

  return (
    <Page
      title={title}
      right={
        requests.length > 0 ? (
          <HeaderButton label="Clear" onPress={clearNetworkLogs} />
        ) : undefined
      }
    >
      <SearchInput value={query} onChangeText={setQuery} />
      {filtered.length === 0 ? (
        <Text muted>
          {requests.length === 0
            ? 'No calls yet. Only clients wrapped with logAxios or logFetch show up here.'
            : 'No matches.'}
        </Text>
      ) : (
        <Card>
          {filtered.map((request) => (
            <ListItem
              key={request.id}
              icon={
                <Text
                  weight="medium"
                  muted={isPending(request)}
                  style={[
                    { minWidth: 32 },
                    isFailed(request)
                      ? { color: theme.colors.danger }
                      : undefined,
                  ]}
                >
                  {statusText(request)}
                </Text>
              }
              title={`${request.method} ${splitUrl(request.url).path}`}
              subtitle={rowSubtitle(request)}
              destructive={isFailed(request)}
              onPress={() =>
                menu.push(
                  { component: DetailPage, title: 'Request' },
                  { requestId: request.id },
                )
              }
            />
          ))}
        </Card>
      )}
    </Page>
  );
}

/** Page listing the API calls recorded by `logAxios` and `logFetch`. */
export function networkPlugin(options: NetworkPluginOptions = {}): DebugPlugin {
  const title = options.title ?? 'Network';
  settings.maxRequests = options.maxRequests ?? 50;

  function NetworkPage() {
    return <ListPage title={title} />;
  }

  return {
    id: options.id ?? 'network',
    title,
    section: options.section ?? 'Inspect',
    order: options.order ?? 10,
    badge: () => getNetworkRequests().filter(isFailed).length || undefined,
    component: NetworkPage,
  };
}
