// node --test tests/brand-read.mjs
// Set LUKIS_TEST_ORIGIN to an isolated running Worker to include a live product check.
import test from 'node:test';
import assert from 'node:assert/strict';
import { publicLink, readBrand, staticWordmark } from '../site/brand-read.mjs';

const base = 'https://lukis.io';
const sample = 'example.com';
const request = (body = { url: sample }, headers = {}, path = '') =>
  new Request(base + '/api/brand-read' + path, {
    method: 'POST',
    headers: { Origin: base, 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
const env = { PAIR_LIMIT: { limit: async () => ({ success: true }) } };

test('domain and absolute public links normalize identically', () => {
  assert.equal(publicLink('Example.COM').href, 'https://example.com/');
  assert.equal(publicLink('https://example.com/coffee/menu/').href, 'https://example.com/coffee/menu/');
  assert.equal(publicLink('MY-city.app').hostname, 'my-city.app');
});

test('reject credentials, sensitive paths, extra parameters and private names', () => {
  for (const raw of [
    null,
    {},
    '',
    [],
    1,
    'http://example.com',
    'http:example.com',
    'https://user:pwd@example.com',
    'https://@example.com',
    'example.com:443',
    'example.com:8080',
    'example.com/path#',
    'example.com/?id=2',
    'example.com?#',
    'example.com/../admin',
    'example.com/%2e%2e',
    'example.com/%252fsecret',
    'example.com/redirect/login',
    'example.com/iNvItE/key',
    'example.com/session/init',
    'example.com/oauth/token',
    'example.com/.git',
    'example.com//next',
    'example.com\\some',
    'example.com/' + 'a'.repeat(81),
    'example.com/' + 'z/'.repeat(300),
    'localhost',
    'localhost.localdomain',
    'printer.local',
    'foo.home.arpa',
    'metadata.google.internal',
    '127.0.0.1',
    '[::1]',
    '0x7f000001',
    '127.1',
    'https://253647891',
    'https://p.127.0.0.1.nip.io',
    'office.internal',
    'example.com.\n',
    'example.com\n',
    '/example.com',
    'example.com \\',
    '//example.com',
  ])
    assert.throws(() => publicLink(raw), Error, String(raw));
});

test('only same-origin POST with one small JSON link can start an inspection', async () => {
  const noFetch = { PAIR_LIMIT: { limit: async () => assert.fail('unexpected fetch') } };
  for (const [input, status] of [
    [new Request(base + '/api/brand-read'), 405],
    [request(undefined, { Origin: 'https://other.site' }), 403],
    [request(undefined, { 'Content-Type': 'text/plain' }), 415],
    [request(undefined, {}, '?url=bad'), 403],
    [request({ url: sample, extra: 1 }), 400],
    [request('a'.repeat(4096)), 400],
    [request({ url: 'https://example.com/secret?token=123' }), 400],
  ]) {
    const res = await readBrand(input, noFetch);
    assert.equal(res.status, status);
    assert.equal(res.headers.get('cache-control'), 'no-store');
    assert.equal(typeof (await res.json()).error, 'string');
  }
});

test('enforce rate limits and refuse if the binding is unavailable', async () => {
  let key;
  const res = await readBrand(request(undefined, { 'CF-Connecting-IP': '203.0.113.1' }), {
    PAIR_LIMIT: {
      limit: async (args) => {
        key = args.key;
        return { success: false };
      },
    },
  });
  assert.equal(res.status, 429);
  assert.equal(key, 'brand:203.0.113.1');
  assert.equal((await readBrand(request(), {})).status, 503);
});

function mockDNS(t, v4, v6, respond) {
  const called = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(options.method, 'GET');
    assert.equal(options.credentials, 'omit');
    assert.equal(options.redirect, 'manual');
    assert.deepEqual(Object.keys(options.headers), ['Accept']);
    const u = new URL(url);
    called.push(u.hostname);
    if (u.hostname === 'cloudflare-dns.com') {
      const a = u.searchParams.get('type') === 'A';
      return new Response(
        JSON.stringify({ Status: 0, Answer: (a ? v4 : v6).map((data) => ({ type: a ? 1 : 28, data })) }),
        { headers: { 'Content-Type': 'application/dns-json' } },
      );
    }
    return respond();
  });
  return called;
}

test('no origin fetch with private addresses or mixed DNS answers', async (t) => {
  for (const [v4, v6] of [
    [[], []],
    [['10.3.4.5'], []],
    [['192.168.0.22'], []],
    [['127.0.0.1'], ['2606:4700::1111']],
    [['1.1.1.1', '169.254.169.254'], []],
    [['1.1.1.1'], ['fc00::1']],
    [['1.1.1.1'], ['::ffff:127.0.0.1']],
    [[], ['::1']],
  ]) {
    const called = mockDNS(t, v4, v6, () => assert.fail());
    assert.equal((await readBrand(request(), env)).status, 422);
    assert.deepEqual(called, ['cloudflare-dns.com', 'cloudflare-dns.com']);
    t.mock.restoreAll();
  }
});

test('never forward credentials, follow redirects or expose oversized pages', async (t) => {
  for (const response of [
    () => new Response(null, { status: 302, headers: { Location: 'https://redirect.com/' } }),
    () => new Response('bad', { headers: { 'Content-Type': 'application/javascript' } }),
    () => new Response('a'.repeat(800_000), { headers: { 'Content-Type': 'text/html' } }),
  ]) {
    const called = mockDNS(t, ['1.1.1.1'], ['2606:4700::1111'], response);
    const res = await readBrand(request(undefined, { Authorization: 'test', Cookie: 'demo=cookie' }), env);
    assert.equal(res.status, 422);
    assert.deepEqual(called, ['cloudflare-dns.com', 'cloudflare-dns.com', sample]);
    assert.doesNotMatch(await res.text(), /cookie|redirect\.com/);
    t.mock.restoreAll();
  }
});

const testOrigin = process.env.LUKIS_TEST_ORIGIN;
test(
  'live Worker resolves first-party MYCitySim evidence from the bare link',
  { skip: !testOrigin },
  async () => {
    const origin = new URL(testOrigin).origin;
    const res = await fetch(origin + '/api/brand-read', {
      method: 'POST',
      headers: {
        Origin: origin,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ url: 'mycitysim.app' }),
    });
    assert.equal(res.status, 200);
    const d = await res.json();
    assert.equal(d.title, 'MYCitySim');
    assert.match(d.headline, /kampung.+metropolis/i);
    assert.equal(d.url, 'https://mycitysim.app/');
    for (const key of ['mark', 'cover']) {
      assert.equal(new URL(d[key + 'Url']).origin, 'https://mycitysim.app');
      assert.match(d[key], /^data:image\/(?:png|jpeg|webp);base64,/);
      assert.ok(d[key].length > 500);
    }
  },
);

test('only numeric, bounded drawing commands leave an identified monochrome wordmark', () => {
  const raw =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="2 0 300 30" width="300" height="30">' +
    '<title>Mocha</title><g id="logo" fill="currentColor">' +
    '<path transform="translate(0.5, 12)" d="M0 1 C 1 2 3 4 5 6 L-3 7 Z"/>' +
    '<path d="M 10 10 L 12 14 L 18 5 Z"/></g></svg>';
  const read = (input) => staticWordmark(input, 'logo', '2 0 300 30', 'mocha');
  assert.deepEqual(read(raw), {
    viewBox: [2, 0, 300, 30],
    fill: '#111111',
    paths: [
      { x: 0.5, y: 12, d: 'M 0 1 C 1 2 3 4 5 6 L -3 7 Z' },
      { x: 0, y: 0, d: 'M 10 10 L 12 14 L 18 5 Z' },
    ],
  });
  assert.equal(read(raw.replace('currentColor', '#995522')).fill, '#995522');
  for (const [from, to] of [
    ['Mocha', 'Elsewhere'],
    ['id="logo"', 'id="other"'],
    ['300 30', '3000000 30'],
    ['currentColor', 'url(#paint)'],
    ['<svg', '<!DOCTYPE svg><svg'],
    ['<title>', '<script>alert(1)</script><title>'],
    ['<path', '<use href="https://example.com/logo"/><path'],
    ['<path', '<path onload="run"'],
    ['<path', '<path style="color:red"'],
    ['translate(0.5, 12)', 'rotate(22)'],
    ['translate(0.5, 12)', 'translate(0, 90000)'],
    ['M0 1', 'M0 NaN'],
    ['M0 1', 'M0 1 Z <script/>'],
    ['M0 1', 'M0 1e9'],
    ['M0 1', 'M1'],
    ['M0 1', 'M1 2'.repeat(17000)],
    ['<g id', '<g id="logo" id'],
  ])
    assert.throws(() => read(raw.replace(from, to)), Error, from);
});

test(
  'live Worker returns only geometry for a linked first-party vector wordmark',
  { skip: !testOrigin },
  async () => {
    const origin = new URL(testOrigin).origin;
    const res = await fetch(origin + '/api/brand-read', {
      method: 'POST',
      headers: { Origin: origin, 'content-type': 'application/json' },
      body: JSON.stringify({ url: 'rapidscreen.io' }),
    });
    assert.equal(res.status, 200);
    const d = await res.json();
    assert.equal(d.title, 'RapidScreen AI Labs');
    assert.ok(d.headline?.length > 0);
    assert.equal(new URL(d.markUrl).origin, 'https://rapidscreen.io');
    assert.equal(new URL(d.markUrl).hash, '#wordmark');
    assert.equal(d.mark, undefined);
    assert.equal(d.vector, undefined);
    assert.match(d.markPaths.fill, /^#[a-fA-F0-9]{6}$/);
    assert.ok(d.markPaths.paths.length > 0);
    for (const path of d.markPaths.paths) {
      assert.match(path.d, /^[MLCZ0-9. -]+$/);
      assert.ok(Number.isFinite(path.x) && Number.isFinite(path.y));
    }
  },
);
