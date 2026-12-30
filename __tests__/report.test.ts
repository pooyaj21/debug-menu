import { clearNetworkLogs, logFetch } from '../src/network';
import { redactText } from '../src/network/redact';
import { buildReport } from '../src/report';

const flush = () => new Promise((resolve) => setTimeout(resolve, 10));

beforeEach(() => clearNetworkLogs());

it('hides secrets in JSON, forms, URLs and free text', () => {
  const hidden = [
    '{"user":{"password":"S1"},"tokens":{"access":"S1"},"otp":51,"pin":51}',
    '{"access_token": "S1", "cut off here',
    'grant=x&refresh_token=S1&client_secret=S1',
    'https://a.test/x?api_key=S1#top',
    'password: S1\nname: Ann',
    'failed with Bearer S1.S1',
    '{"data":"eyJhbG.S1.S1"}',
  ];
  for (const text of hidden) {
    expect(redactText(text)).toContain('***');
    expect(redactText(text)).not.toMatch(/S1|51/);
  }
  expect(redactText('{"shipping":"fast","total":5}')).toBe(
    '{"shipping":"fast","total":5}',
  );
});

it('reports info, failed calls and the error without secrets', async () => {
  const api = logFetch(
    async () =>
      new Response('{"message":"Out of stock","token":"S1"}', {
        status: 422,
        headers: { 'content-type': 'application/json' },
      }),
  );
  await api('https://a.test/cart?key=S1', {
    method: 'POST',
    headers: { Authorization: 'Bearer S1' },
    body: '{"id":7,"password":"S1"}',
  });
  await flush();

  const report = buildReport({
    title: 'MyApp',
    info: () => ({ Version: '1.0.0' }),
    error: new Error('Boom'),
  });
  expect(report).toContain('MyApp');
  expect(report).toContain('Version: 1.0.0');
  expect(report).toContain('422 POST https://a.test/cart?key=***');
  expect(report).toContain('Out of stock');
  expect(report).toContain('Error: Boom');
  expect(report).not.toContain('S1');
});

it('still builds when the app info throws', () => {
  const report = buildReport({
    info: () => {
      throw new Error('store is gone');
    },
  });
  expect(report).toContain('info failed: Error: store is gone');
  expect(report).toContain('(none recorded)');
});
