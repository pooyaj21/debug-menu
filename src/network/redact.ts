import type { NetworkRequest } from './recorder';

const HIDDEN = '***';
const NAMES =
  'pass(?:word|code|wd)|token|secret|otp|authorization|cookie|api[_-]?key|cvv|cvc|card[_-]?number|session[_-]?id';
const SECRET_NAME = new RegExp(`${NAMES}|^pin$`, 'i');
// For text that isn't valid JSON: `"name": value`, `name=value`, `name: value`.
const SECRET_JSON = new RegExp(
  `("[^"]*(?:${NAMES})[^"]*"\\s*:\\s*)(?:"(?:[^"\\\\]|\\\\.)*"?|[\\w.-]+)`,
  'gi',
);
const SECRET_PAIR = new RegExp(
  `([\\w.\\[\\]-]*(?:${NAMES})[\\w.\\[\\]-]*(?:=|: ))[^&\\s#]+`,
  'gi',
);
const CREDENTIAL =
  /\b(?:Bearer|Basic) [\w.~+/=-]+|\beyJ[\w-]+\.[\w-]+\.[\w-]*/g;

/** Hides passwords, tokens and similar values, for text that leaves the device. */
export function redactText(text: string): string {
  let result = text;
  try {
    const parsed: unknown = JSON.parse(text);
    if (typeof parsed === 'object' && parsed !== null) {
      result = JSON.stringify(parsed, (key, value: unknown) =>
        value != null && SECRET_NAME.test(key) ? HIDDEN : value,
      );
    }
  } catch {
    result = text
      .replace(SECRET_JSON, `$1"${HIDDEN}"`)
      .replace(SECRET_PAIR, `$1${HIDDEN}`);
  }
  return result.replace(CREDENTIAL, HIDDEN);
}

function redactHeaders(headers: Record<string, string>) {
  return Object.fromEntries(
    Object.entries(headers).map(([name, value]) => [
      name,
      SECRET_NAME.test(name) ? HIDDEN : value.replace(CREDENTIAL, HIDDEN),
    ]),
  );
}

export function redactRequest(request: NetworkRequest): NetworkRequest {
  const body = (text?: string) =>
    text === undefined ? text : redactText(text);
  return {
    ...request,
    // `key=` is how Google APIs take their key.
    url: redactText(request.url).replace(/([?&]key=)[^&#]+/gi, `$1${HIDDEN}`),
    requestHeaders: redactHeaders(request.requestHeaders),
    dataSent: body(request.dataSent),
    responseHeaders: redactHeaders(request.responseHeaders),
    response: body(request.response),
  };
}
