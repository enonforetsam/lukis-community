// node --test tests/ai-auth.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { aiAuth } from '../site/ai-auth.mjs';

const site = 'https://lukis.io',
  resource = site + '/mcp';
const web = 'https://claude.ai/api/mcp/auth_callback';
const native = 'http://127.0.0.1:42830/callback/abc-123_X';
const pair = 'ABCDEFGHJKLM',
  scope = 'design:propose',
  verifier = 'z'.repeat(67);
const sha = (s, fmt = 'hex') => createHash('sha256').update(s).digest(fmt);
const challenge = sha(verifier, 'base64url');
const form = (body, origin = site) => ({
  method: 'POST',
  headers: { Origin: origin },
  body: new URLSearchParams(body),
});
function fixture() {
  let grant, token;
  const env = {
    LUKIS_LINK: {
      getByName(id) {
        return {
          grant(v) {
            if (id !== pair || grant) return false;
            grant = v;
            return true;
          },
          redeem(v) {
            if (
              id !== pair ||
              token ||
              !grant ||
              !['codeHash', 'clientId', 'challenge', 'redirect'].every((k) => v[k] === grant[k])
            )
              return null;
            token = v.tokenHash;
            return { expiresAt: Date.now() + 1200000 };
          },
        };
      },
    },
  };
  const request = (path, init) => aiAuth(new Request(site + path, init), env);
  const register = (uris, extra = {}) =>
    request('/oauth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ redirect_uris: uris, ...extra }),
    });
  const authorize = (p) => request('/oauth/authorize?' + new URLSearchParams(p));
  const post = (args, origin) => request('/oauth/authorize', form(args, origin));
  const exchange = (args) => request('/oauth/token', form(args));
  return { request, register, authorize, post, exchange, grant: () => grant, token: () => token };
}
async function setup(redirect_uri = native) {
  const f = fixture();
  const reg = await f.register([redirect_uri], {
    grant_types: ['authorization_code', 'refresh_token'],
    token_endpoint_auth_method: 'none',
    response_types: ['code'],
  });
  assert.equal(reg.status, 201);
  const data = await reg.json();
  assert.equal(data.token_endpoint_auth_method, 'none');
  assert.equal(data.client_secret, undefined);
  const common = { client_id: data.client_id, redirect_uri, resource };
  const auth = {
    ...common,
    response_type: 'code',
    state: 'session123',
    code_challenge_method: 'S256',
    code_challenge: challenge,
    scope,
  };
  const allow = { ...auth, pair: 'abcd-efgh-jklm', decision: 'allow' };
  return { ...f, auth, allow, common };
}
test('MCP OAuth discovery is limited to the Lukis resource and public PKCE clients', async () => {
  const f = fixture();
  assert.equal(await f.request('/editor'), null);
  for (const path of [
    '/.well-known/oauth-protected-resource',
    '/.well-known/oauth-protected-resource/mcp',
  ]) {
    const data = await (await f.request(path)).json();
    assert.equal(data.resource, resource);
    assert.deepEqual(data.authorization_servers, [site]);
    assert.deepEqual(data.scopes_supported, [scope]);
  }
  const meta = await (await f.request('/.well-known/oauth-authorization-server')).json();
  assert.equal(meta.issuer, site);
  assert.deepEqual(meta.grant_types_supported, ['authorization_code']);
  assert.deepEqual(meta.token_endpoint_auth_methods_supported, ['none']);
  assert.deepEqual(meta.code_challenge_methods_supported, ['S256']);
  assert.equal(meta.registration_endpoint, site + '/oauth/register');
});
for (const redirect of [
  web,
  native,
  'http://localhost:3333/callback',
  'http://[::1]:9999/finish',
]) {
  test('single-use pairing and PKCE grant for ' + redirect, async () => {
    const f = await setup(redirect);
    const consent = await f.authorize(f.auth);
    assert.equal(consent.status, 200);
    assert.equal(consent.headers.get('X-Frame-Options'), 'DENY');
    const page = await consent.text();
    assert.match(page, /id="allow"/);
    assert.match(page, /name="pair"/);
    assert(!page.includes(pair));
    assert(!f.grant());
    const allowed = await f.post(f.allow);
    assert.equal(allowed.status, 303);
    assert.equal(allowed.headers.get('Referrer-Policy'), 'no-referrer');
    const url = new URL(allowed.headers.get('location'));
    assert.equal(url.origin + url.pathname, redirect);
    assert.equal(url.searchParams.get('state'), f.auth.state);
    const code = url.searchParams.get('code');
    assert(code && !code.includes(pair));
    assert.equal(f.grant().codeHash, sha(code));
    assert.equal(f.grant().kind, redirect === web ? 'claude' : 'native');
    assert.equal((await f.post(f.allow)).status, 400);
    const request = {
      ...f.common,
      grant_type: 'authorization_code',
      code,
      code_verifier: verifier,
    };
    for (const bad of [
      { code_verifier: 'a'.repeat(67) },
      { code: 'malformed' },
      { code: 'a'.repeat(103) },
      { resource: site + '/another' },
      { grant_type: 'refresh_token' },
      { client_secret: 'disallowed' },
      { redirect_uri: 'http://localhost:6080/callback' },
    ]) {
      assert.equal((await f.exchange({ ...request, ...bad })).status, 400);
      assert(!f.token());
    }
    const issued = await f.exchange(request);
    assert.equal(issued.status, 200);
    assert.equal(issued.headers.get('cache-control'), 'no-store');
    const token = await issued.json();
    assert.equal(sha(token.access_token), f.token());
    assert.equal(token.scope, scope);
    assert.equal(token.token_type, 'Bearer');
    assert.equal(token.refresh_token, undefined);
    assert(token.expires_in > 0 && token.expires_in <= 1200);
    assert.equal((await f.exchange(request)).status, 400);
  });
}
test('DCR refuses unsupported callback targets and unauthorized metadata', async () => {
  const f = fixture();
  for (const v of [
    'https://example.com/callback',
    'https://claude.ai.bad.example/api/mcp/auth_callback',
    web + '?extra=true',
    'http://localhost/callback',
    native + '#fragment',
    'http://user@127.0.0.1:8000/callback',
    'http://127.1:8000/callback',
    'http://localhost:3000/../oops',
    'http://localhost:3000/?extra=true',
    'http://localhost:71000/',
  ]) {
    assert.equal((await f.register([v])).status, 400);
  }
  assert.equal((await f.register([web], { grant_types: ['password'] })).status, 400);
  assert.equal((await f.register([web], { client_secret: 'fake' })).status, 400);
  assert.equal((await f.register([web], { client_name: 'X'.repeat(20000) })).status, 413);
});
test('cross-origin, no consent, invalid or mismatched credentials cannot issue a grant', async () => {
  const f = await setup();
  assert.equal((await f.post(f.allow, 'https://other.example')).status, 403);
  assert.equal(
    (await f.request('/oauth/authorize', { method: 'POST', body: new URLSearchParams(f.allow) }))
      .status,
    403,
  );
  assert.equal((await f.request('/oauth/token')).status, 405);
  assert.equal(
    (await f.request('/oauth/authorize?scope=design:propose', form(f.allow))).status,
    400,
  );
  for (const invalid of [
    { pair: 'WRONGWRONGXX' },
    { pair: '' },
    { decision: '' },
    { state: '' },
    { resource: site },
    { redirect_uri: web },
    { client_id: 'bad' },
    { scope: 'admin' },
    { code_challenge_method: 'plain' },
    { code_challenge: 'abcd' },
    { response_type: 'token' },
  ]) {
    assert.equal((await f.post({ ...f.allow, ...invalid })).status, 400);
  }
  assert.equal((await f.authorize(f.allow)).status, 400);
  assert.equal(
    (await f.request('/oauth/authorize?' + new URLSearchParams(f.auth) + '&scope=admin')).status,
    400,
  );
  const escaped = await f.authorize({ ...f.auth, state: '"><script>test()</script>' });
  assert(!(await escaped.text()).includes('<script>'));
  const denied = await f.post({ ...f.auth, decision: 'deny' });
  assert.equal(denied.status, 303);
  assert.equal(new URL(denied.headers.get('location')).searchParams.get('error'), 'access_denied');
  assert(!f.grant());
});

test('authorization pages use fresh script/style nonces and keep consent explicit', async () => {
  const f = await setup(web);
  const first = await f.authorize(f.auth);
  const page = await first.text();
  const policy = first.headers.get('Content-Security-Policy');
  const [, nonce] = page.match(/<script nonce="([0-9a-f]{64})">/);
  assert(policy.includes("script-src 'nonce-" + nonce + "'"));
  assert(policy.includes("style-src 'nonce-" + nonce + "'"));
  assert(policy.includes("frame-ancestors 'none'"));
  assert(policy.includes("form-action 'self' https://claude.ai"));
  assert(!policy.includes('unsafe-inline'));
  assert(!policy.includes('unsafe-eval'));
  const second = await f.authorize(f.auth);
  assert(!(await second.text()).includes(nonce));
  assert(page.includes('data-kind="claude"'));
  assert.equal(first.headers.get('Cache-Control'), 'no-store');
  assert(!f.grant());
});

// Run LUKIS_AUTH_BROWSER=1 node --test tests/ai-auth.mjs with Playwright.
// Both pages run on a mock HTTPS origin. No MCP client or external traffic.
test(
  'same-browser consent requires a unique waiting tab and a real approval',
  {
    skip: !process.env.LUKIS_AUTH_BROWSER,
    timeout: 30000,
  },
  async () => {
    const { createRequire } = await import('node:module');
    const { chromium } = createRequire(import.meta.url)('playwright');
    const browser = await chromium.launch();
    try {
      const context = await browser.newContext({ viewport: { width: 360, height: 760 } });
      const errors = [],
        approvals = [];
      let f = await setup(web);
      await context.route('**/*', async (route) => {
        const req = route.request();
        const url = new URL(req.url());
        if (url.origin !== site) {
          errors.push('unexpected network access');
          return route.abort();
        }
        if (url.pathname === '/editor')
          return route.fulfill({ contentType: 'text/html', body: 'Editor' });
        assert.equal(url.pathname, '/oauth/authorize');
        assert(!url.href.includes(pair));
        if (req.method() === 'POST') {
          assert.equal(req.headers().origin, site);
          const body = new URLSearchParams(req.postData());
          const response = await f.post(body, req.headers().origin);
          approvals.push([body.get('decision'), body.get('pair'), response.status]);
          // Do not follow callback redirects.
          return route.fulfill({ status: 200, contentType: 'text/plain', body: 'finished' });
        }
        const res = await f.authorize(url.searchParams);
        return route.fulfill({
          status: res.status,
          headers: Object.fromEntries(res.headers),
          body: await res.text(),
        });
      });
      async function waiting(id) {
        const editor = await context.newPage();
        await editor.goto(site + '/editor');
        await editor.evaluate((pair) => {
          window.mode = 'active';
          window.link = new BroadcastChannel('lukis-pair-v1');
          link.onmessage = ({ data }) => {
            if (data.type !== 'discover' || !['native', 'claude'].includes(data.kind)) return;
            window.probe = data;
            const reply = {
              type: 'waiting',
              challenge: data.challenge,
              pair,
              expiresAt: Date.now() + 240000,
              design: '<svg onload=alert(0)> & my label',
              scope: 'page',
              brand: true,
            };
            link.postMessage({ ...reply, challenge: 'old' });
            link.postMessage({ ...reply, expiresAt: Date.now() - 100 });
            link.postMessage({ ...reply, scope: 'unknown' });
            if (window.mode !== 'active') return;
            link.postMessage(reply);
            link.postMessage(reply);
          };
        }, id);
        return editor;
      }
      const editor = await waiting(pair);
      const consent = await context.newPage();
      consent.setDefaultTimeout(4500);
      consent.on('pageerror', (e) => errors.push(e.name));
      const open = () => consent.goto(site + '/oauth/authorize?' + new URLSearchParams(f.auth));
      const finish = async (selector) => {
        await consent.click(selector);
        await consent.getByText('finished').waitFor();
      };
      await open();
      await consent.waitForSelector('#matched');
      assert.equal(await editor.evaluate(() => window.probe.kind), 'claude');
      assert.equal(await consent.textContent('#project'), '<svg onload=alert(0)> & my label');
      assert.equal(await consent.locator('#project svg').count(), 0);
      assert.equal(await consent.textContent('#scope'), 'Current page · Brand Kit');
      assert.equal(await consent.inputValue('#pair'), '');
      assert.equal(await consent.isVisible('#pair'), false);
      assert.equal(await consent.evaluate(() => localStorage.length + sessionStorage.length), 0);
      assert.equal(await consent.evaluate(() => document.body.scrollWidth <= innerWidth), true);
      assert(!f.grant());
      assert.deepEqual(approvals, []);
      await finish('button[value=deny]');
      assert.deepEqual(approvals.pop(), ['deny', null, 303]);
      assert(!f.grant());

      const other = await waiting('XXXXYYYYZZZZ');
      await open();
      await consent.waitForSelector('#pair');
      assert.match(await consent.textContent('#status'), /Several designs/);
      assert.equal(await consent.inputValue('#pair'), '');
      assert(!f.grant());
      await other.close();
      await editor.evaluate(() => (window.mode = 'expired'));
      await consent.click('#find');
      await consent.waitForSelector('#pair');
      assert.match(await consent.textContent('#status'), /No waiting design/);
      await editor.evaluate(() => (window.mode = 'active'));
      await consent.click('#find');
      await consent.waitForSelector('#matched');
      await consent.click('#manualPair');
      assert(await consent.isVisible('#pair'));
      await consent.fill('#pair', pair);
      await finish('#allow');
      assert.deepEqual(approvals.pop(), ['allow', pair, 303]);
      assert(f.grant());

      f = await setup(native);
      await open();
      await consent.waitForSelector('#matched');
      assert.equal(await editor.evaluate(() => window.probe.kind), 'native');
      assert(!f.grant());
      await finish('#allow');
      assert.deepEqual(approvals.pop(), ['allow', pair, 303]);
      assert(f.grant());
      assert.deepEqual(errors, []);
    } finally {
      await browser.close();
    }
  },
);
