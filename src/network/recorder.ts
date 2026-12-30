import { byteLength } from '../format';

export type NetworkRequest = {
  id: string;
  method: string;
  url: string;
  startTime: number;
  requestHeaders: Record<string, string>;
  /** Request body as text. */
  dataSent?: string;
  /** Multipart fields, for the cURL export. Files are `@name`. */
  formData?: Array<[string, string]>;
  /** 0 until a response arrives, and when none ever does (see `error`). */
  status: number;
  duration: number;
  responseHeaders: Record<string, string>;
  /** Response body as text. */
  response?: string;
  /** Response body size before truncation, in bytes. */
  responseSize?: number;
  /** Why the request got no response: offline, timeout, cancelled... */
  error?: string;
};

// Bodies live in the JS heap, so one huge response must not stay there whole.
const MAX_BODY_CHARS = 250_000;

export const settings = { maxRequests: 50 };

let requests: NetworkRequest[] = [];
let nextId = 1;
const listeners = new Set<() => void>();

function setRequests(next: NetworkRequest[]) {
  requests = next;
  listeners.forEach((listener) => listener());
}

export function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Recorded API calls, newest first. */
export function getNetworkRequests(): NetworkRequest[] {
  return requests;
}

export function clearNetworkLogs(): void {
  setRequests([]);
}

/** Logging must never break the app's request. */
function safely<T>(fn: () => T): T | undefined {
  try {
    return fn();
  } catch {
    return undefined;
  }
}

function start(
  request: Pick<NetworkRequest, 'method' | 'url' | 'requestHeaders'>,
  body: unknown,
): string {
  const id = String(nextId++);
  const formData = formFields(body);
  const text = formData
    ? formData.map(([name, value]) => `${name}: ${value}`).join('\n')
    : bodyText(body);
  setRequests(
    [
      {
        ...request,
        id,
        method: request.method.toUpperCase(),
        startTime: Date.now(),
        dataSent: truncate(text),
        formData,
        status: 0,
        duration: 0,
        responseHeaders: {},
      },
      ...requests,
    ].slice(0, settings.maxRequests),
  );
  return id;
}

function update(id: string, patch: Partial<NetworkRequest>) {
  setRequests(
    requests.map((request) =>
      request.id === id ? { ...request, ...patch } : request,
    ),
  );
}

function elapsed(id: string) {
  const request = requests.find((item) => item.id === id);
  return request ? Date.now() - request.startTime : 0;
}

function responseBody(body: unknown): Partial<NetworkRequest> {
  const text = bodyText(body);
  return {
    response: truncate(text),
    responseSize: text === undefined ? undefined : byteLength(text),
  };
}

function truncate(text: string | undefined) {
  return text !== undefined && text.length > MAX_BODY_CHARS
    ? `${text.slice(0, MAX_BODY_CHARS)}\n… truncated`
    : text;
}

function bodyText(body: unknown): string | undefined {
  if (body == null || body === '') return undefined;
  if (typeof body === 'string') return body;
  if (body instanceof URLSearchParams) return body.toString();
  const { byteLength: bytes, size } = body as {
    byteLength?: unknown;
    size?: unknown;
  };
  if (body instanceof ArrayBuffer || ArrayBuffer.isView(body)) {
    return `<binary, ${String(bytes)} B>`;
  }
  if (typeof Blob !== 'undefined' && body instanceof Blob) {
    return `<binary, ${String(size)} B>`;
  }
  return safely(() => JSON.stringify(body)) ?? String(body);
}

function formFields(body: unknown): Array<[string, string]> | undefined {
  // React Native's FormData can't be iterated; `_parts` holds [name, value].
  const parts = (body as { _parts?: unknown } | null | undefined)?._parts;
  if (!Array.isArray(parts)) return undefined;
  return (parts as Array<[string, unknown]>).map(([name, value]) => {
    if (typeof value !== 'object' || value === null) {
      return [name, String(value)];
    }
    const file = value as { name?: string; uri?: string };
    return [name, `@${file.name ?? file.uri ?? 'file'}`];
  });
}

function plainHeaders(headers: unknown): Record<string, string> {
  if (!headers) return {};
  const source = headers as {
    toJSON?: () => Record<string, unknown>;
    forEach?: (callback: (value: string, key: string) => void) => void;
  };
  const result: Record<string, string> = {};
  if (typeof source.toJSON !== 'function' && source.forEach) {
    source.forEach((value, key) => {
      result[key] = value;
    });
    return result;
  }
  // AxiosHeaders has toJSON; anything else is already a plain object.
  const entries = Object.entries(source.toJSON?.() ?? headers);
  for (const [key, value] of entries) {
    if (value != null) result[key] = String(value);
  }
  return result;
}

/* eslint-disable @typescript-eslint/no-explicit-any -- structural, so axios is not a dependency */
type AxiosLike = {
  interceptors: {
    request: { use: (onRequest: (config: any) => any) => number };
    response: {
      use: (
        onResponse: (response: any) => any,
        onError: (error: any) => any,
      ) => number;
    };
  };
  getUri: (config?: any) => string;
};

/**
 * Records every call made by an axios instance. Wrap it right where it is
 * created: axios runs the first-added request interceptor last and the
 * first-added response interceptor first, so the log then shows the headers
 * actually sent and the response before the app touches it.
 */
export function logAxios<T extends AxiosLike>(api: T): T {
  // Axios hands the same config object back on the response or error.
  const ids = new WeakMap<object, string>();

  const finish = (config: any, patch: () => Partial<NetworkRequest>) =>
    safely(() => {
      const id = config && ids.get(config);
      if (!id) return;
      update(id, {
        // Axios adds Content-Type after the request interceptors.
        requestHeaders: plainHeaders(config.headers),
        duration: elapsed(id),
        ...patch(),
      });
    });
  const answered = (response: any) => (): Partial<NetworkRequest> => ({
    status: response.status,
    responseHeaders: plainHeaders(response.headers),
    ...responseBody(response.data),
  });

  api.interceptors.request.use((config) => {
    safely(() => {
      const id = start(
        {
          method: config.method ?? 'get',
          url: api.getUri(config),
          requestHeaders: plainHeaders(config.headers),
        },
        config.data,
      );
      ids.set(config, id);
    });
    return config;
  });
  api.interceptors.response.use(
    (response) => {
      finish(response.config, answered(response));
      return response;
    },
    (error) => {
      finish(
        error?.config,
        error?.response
          ? answered(error.response)
          : () => ({ error: error?.message || 'Request failed' }),
      );
      return Promise.reject(error);
    },
  );
  return api;
}
/* eslint-enable @typescript-eslint/no-explicit-any */

const TEXT_TYPE = /json|xml|html|urlencoded|text\/(?!event-stream)/i;

/** Returns a `fetch` that records its calls. The global one is not changed. */
export function logFetch(base: typeof fetch): typeof fetch {
  return async (input: RequestInfo | URL, init?: RequestInit) => {
    const id = safely(() => {
      const request =
        typeof input === 'object' && 'url' in input ? input : undefined;
      return start(
        {
          method: init?.method ?? request?.method ?? 'GET',
          url: request?.url ?? String(input),
          requestHeaders: plainHeaders(
            new Headers(init?.headers ?? request?.headers),
          ),
        },
        init?.body,
      );
    });

    let response: Response;
    try {
      response = await base(input, init);
    } catch (error) {
      if (id) {
        const message = error instanceof Error ? error.message : String(error);
        update(id, { duration: elapsed(id), error: message });
      }
      throw error;
    }

    if (id) {
      safely(() => {
        const type = response.headers.get('content-type') ?? '';
        update(id, {
          status: response.status,
          duration: elapsed(id),
          responseHeaders: plainHeaders(response.headers),
          response: type && !TEXT_TYPE.test(type) ? `<${type}>` : undefined,
        });
        // Streams and binaries are left alone: reading a copy would buffer them.
        if (!TEXT_TYPE.test(type)) return;
        response
          .clone()
          .text()
          .then((text) => update(id, responseBody(text)))
          .catch(() => undefined);
      });
    }
    return response;
  };
}

const quote = (value: string) => `'${value.replace(/'/g, `'\\''`)}'`;

export function toCurl(request: NetworkRequest): string {
  const { method, url, requestHeaders, dataSent, formData } = request;
  const lines = [`curl -X ${method} ${quote(url)}`];
  for (const [name, value] of Object.entries(requestHeaders)) {
    // curl writes its own multipart header, with the boundary.
    if (formData && name.toLowerCase() === 'content-type') continue;
    lines.push(`-H ${quote(`${name}: ${value}`)}`);
  }
  if (formData) {
    formData.forEach(([name, value]) =>
      lines.push(`-F ${quote(`${name}=${value}`)}`),
    );
  } else if (dataSent !== undefined) {
    lines.push(`--data-raw ${quote(dataSent)}`);
  }
  return lines.join(' \\\n  ');
}
