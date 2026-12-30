import React from 'react';
import {
  act,
  create as render,
  type ReactTestRenderer,
} from 'react-test-renderer';
import axios, {
  AxiosError,
  type AxiosResponse,
  type InternalAxiosRequestConfig,
} from 'axios';
import {
  clearNetworkLogs,
  getNetworkRequests,
  logAxios,
  logFetch,
  networkPlugin,
} from '../src/network';
import { toCurl } from '../src/network/recorder';

jest.mock('../src/optional', () => ({
  getScreens: () => null,
  getSafeArea: () => null,
  getGestureHandler: () => null,
  useSafeInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

/** Axios adapter answering with `status`, or failing when it is 0. */
const answer =
  (status: number, data: unknown = { ok: true }) =>
  async (config: InternalAxiosRequestConfig): Promise<AxiosResponse> => {
    if (status === 0) {
      throw new AxiosError('Network Error', 'ERR_NETWORK', config);
    }
    const response = {
      status,
      data,
      config,
      statusText: '',
      headers: { 'x-from': 'server' },
    };
    if (status >= 400) {
      throw new AxiosError('Bad', undefined, config, null, response);
    }
    return response;
  };

beforeEach(() => {
  networkPlugin();
  clearNetworkLogs();
});

describe('logAxios', () => {
  it('records final headers and the raw response around app interceptors', async () => {
    const api = logAxios(
      axios.create({ baseURL: 'https://api.test/v1', adapter: answer(200) }),
    );
    api.interceptors.request.use(async (config) => {
      config.headers.Authorization = 'Bearer abc';
      return config;
    });
    api.interceptors.response.use((response) => ({
      ...response,
      data: 'changed by app',
    }));

    const result = await api.post('/orders', { id: 1 }, { params: { q: 'a' } });

    expect(result.data).toBe('changed by app');
    expect(getNetworkRequests()).toHaveLength(1);
    expect(getNetworkRequests()[0]).toMatchObject({
      method: 'POST',
      url: 'https://api.test/v1/orders?q=a',
      status: 200,
      dataSent: '{"id":1}',
      response: '{"ok":true}',
      responseSize: 11,
      responseHeaders: { 'x-from': 'server' },
    });
    expect(getNetworkRequests()[0]!.requestHeaders).toMatchObject({
      Authorization: 'Bearer abc',
      'Content-Type': 'application/json',
    });
  });

  it('records failures and still rejects with the original error', async () => {
    const bad = logAxios(axios.create({ adapter: answer(422, { no: 1 }) }));
    await expect(bad.get('https://a.test/x')).rejects.toMatchObject({
      response: { status: 422 },
    });
    const offline = logAxios(axios.create({ adapter: answer(0) }));
    await expect(offline.get('https://a.test/y')).rejects.toMatchObject({
      code: 'ERR_NETWORK',
    });

    const [second, first] = getNetworkRequests();
    expect(first).toMatchObject({ status: 422, response: '{"no":1}' });
    expect(second).toMatchObject({ status: 0, error: 'Network Error' });
    expect(networkPlugin().badge?.()).toBe(2);
  });

  it('settles a cancelled request', async () => {
    const api = logAxios(axios.create({ adapter: answer(200) }));
    const controller = new AbortController();
    const call = api.get('https://a.test/x', { signal: controller.signal });
    controller.abort();
    await expect(call).rejects.toBeDefined();
    expect(getNetworkRequests()[0]).toMatchObject({ error: 'canceled' });
  });

  it('never breaks a request it cannot log', async () => {
    const api = logAxios(axios.create({ adapter: answer(200) }));
    api.getUri = () => {
      throw new Error('boom');
    };
    await expect(api.get('https://a.test/x')).resolves.toMatchObject({
      status: 200,
    });
  });

  it('keeps the newest maxRequests and cuts huge bodies', async () => {
    networkPlugin({ maxRequests: 2 });
    const api = logAxios(
      axios.create({ adapter: answer(200, 'x'.repeat(300_000)) }),
    );
    for (const path of ['1', '2', '3']) await api.get(`https://a.test/${path}`);
    const requests = getNetworkRequests();
    expect(requests.map((item) => item.url)).toEqual([
      'https://a.test/3',
      'https://a.test/2',
    ]);
    expect(requests[0]!.response!.length).toBeLessThan(251_000);
    expect(requests[0]!.responseSize).toBe(300_000);
  });
});

describe('logFetch', () => {
  const flush = () => new Promise((resolve) => setTimeout(resolve, 10));

  it('records the call and leaves the body readable', async () => {
    const base = jest.fn(
      async () =>
        new Response('{"a":1}', {
          status: 201,
          headers: { 'content-type': 'application/json' },
        }),
    );
    const response = await logFetch(base)('https://a.test/f', {
      method: 'put',
      headers: { 'X-Key': '1' },
      body: 'hi',
    });
    expect(await response.json()).toEqual({ a: 1 });
    await flush();
    expect(getNetworkRequests()[0]).toMatchObject({
      method: 'PUT',
      url: 'https://a.test/f',
      status: 201,
      dataSent: 'hi',
      response: '{"a":1}',
      requestHeaders: { 'x-key': '1' },
    });
  });

  it('does not read binary bodies, and rethrows failures', async () => {
    const image = new Response('bytes', {
      headers: { 'content-type': 'image/png' },
    });
    const clone = jest.spyOn(image, 'clone');
    await logFetch(async () => image)('https://a.test/i.png');
    expect(clone).not.toHaveBeenCalled();
    expect(getNetworkRequests()[0]!.response).toBe('<image/png>');

    const failing = logFetch(async () => {
      throw new Error('offline');
    });
    await expect(failing('https://a.test/f')).rejects.toThrow('offline');
    expect(getNetworkRequests()[0]!.error).toBe('offline');
  });
});

it('exports multipart and quoted bodies as cURL', async () => {
  const fake = logFetch(async () => new Response(''));
  await fake('https://a.test/f', { method: 'POST', body: "it's" });
  expect(toCurl(getNetworkRequests()[0]!)).toContain(`--data-raw 'it'\\''s'`);

  // Shape of React Native's FormData.
  const form = {
    _parts: [
      ['name', 'Ann'],
      ['photo', { uri: 'file:///p.jpg', name: 'p.jpg' }],
    ],
  };
  await fake('https://a.test/f', {
    method: 'POST',
    headers: { 'Content-Type': 'multipart/form-data' },
    body: form as unknown as FormData,
  });
  const curl = toCurl(getNetworkRequests()[0]!);
  expect(curl).toContain(`-F 'name=Ann'`);
  expect(curl).toContain(`-F 'photo=@p.jpg'`);
  expect(curl.toLowerCase()).not.toContain('content-type');
});

it('lists calls and updates while the page is open', async () => {
  const Page = networkPlugin().component;
  let renderer!: ReactTestRenderer;
  act(() => {
    renderer = render(<Page />);
  });
  const api = logAxios(axios.create({ adapter: answer(500) }));
  await act(async () => {
    await api.get('https://a.test/orders').catch(() => undefined);
  });
  const text = JSON.stringify(renderer.toJSON());
  expect(text).toContain('GET /orders');
  expect(text).toContain('500');
  act(() => renderer.unmount());
});
