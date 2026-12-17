// Personal companion tests. Only loopback HTTP and synthetic references are
// used. The injected model and inspection callbacks make no external calls.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const net = require('node:net');
const http = require('node:http');
const path = require('node:path');
const { serveDirector } = require('../tools/serve-director.cjs');

async function setup(t, options = {}) {
  const probe = net.createServer().listen(0, '127.0.0.1');
  await once(probe, 'listening');
  const port = probe.address().port;
  await new Promise((done) => probe.close(done));
  const origin = 'http://127.0.0.1:' + port;
  const calls = [];
  const server = serveDirector({
    port, editor: path.join(__dirname, '../web/index.html'), model: 'sample-model',
    requestModel: async (input) => {
      calls.push(input);
      return { action: 'chat', reply: 'Local response' };
    },
    inspect: async () => { throw Error('Unexpected browser call.'); },
    ...options,
  });
  await once(server, 'listening');
  t.after(() => {
    server.closeAllConnections();
    return new Promise((done) => server.close(done));
  });
  assert.equal(server.address().address, '127.0.0.1');
  let secret;
  function request(value, headers = {}, method = 'POST', url = '/api/director') {
    return new Promise((resolve, reject) => {
      const req = http.request({
        host: '127.0.0.1', port, path: url, method, agent: false,
        headers: {
          origin, 'content-type': 'application/json',
          ...(secret ? { 'x-lukis-director': secret } : {}), ...headers,
        },
      }, (res) => {
        let body = '';
        res.setEncoding('utf8');
        res.on('data', (text) => { body += text; });
        res.on('end', () => {
          try {
            const data = res.headers['content-type']?.startsWith('application/json') ? JSON.parse(body) : body;
            resolve({ status: res.statusCode, data, headers: res.headers });
          } catch (e) { reject(e); }
        });
      });
      req.on('error', reject);
      req.setTimeout(3000, () => req.destroy(Error('Loopback request timed out.')));
      req.end(typeof value === 'string' ? value : JSON.stringify(value));
    });
  }
  const pairing = options.editor === null;
  const editor = await request(undefined, {}, 'GET', pairing ? '/pair' : '/editor');
  assert.equal(editor.status, 200);
  secret = pairing
    ? /'x-lukis-director':'([a-f0-9]{48})'/.exec(editor.data)?.[1]
    : /<meta name="lukis-director" content="([a-f0-9]{48})">/.exec(editor.data)?.[1];
  assert(secret, 'Local editor must contain a private connection nonce.');
  const open = async () => {
    const { data, status } = await request({ op: 'open' });
    assert.equal(status, 200);
    assert.equal(data.provider, 'Claude Code');
    assert.equal(data.art, false);
    assert.match(data.session, /^[a-f0-9]{48}$/);
    assert(data.session !== secret);
    return data.session;
  };
  return { request, editor, open, calls };
}

const turn = (session, extra = {}) => ({ op: 'turn', node: 'type', message: 'Enlarge the heading', session, ...extra });

test('loopback editor rejects wrong host, origin, nonce, type, method and endpoint', async (t) => {
  const { editor, request, calls } = await setup(t);
  const { headers } = editor;
  assert.equal(headers['cache-control'], 'no-store');
  assert.equal(headers['x-frame-options'], 'DENY');
  assert.equal(headers['referrer-policy'], 'no-referrer');
  assert.equal(headers['cross-origin-resource-policy'], 'same-origin');
  assert(!headers['access-control-allow-origin']);
  const op = { op: 'open' };
  for (const header of [{ host: 'unrelated.example' }, { origin: 'null' }, { origin: 'https://unrelated.example' },
    { 'x-lukis-director': 'invalid' }, { 'content-type': 'text/plain' }]) {
    assert.equal((await request(op, header)).status, 403);
  }
  assert.equal((await request(undefined, { host: 'unrelated.example' }, 'GET', '/editor')).status, 403);
  assert.equal((await request(undefined, {}, 'GET')).status, 403);
  assert.equal((await request(op, {}, 'POST', '/api/director/other')).status, 403);
  assert.equal((await request('{')).status, 400);
  assert.equal(calls.length, 0);
});

test('sessions expire, can be revoked independently and have a connection cap', async (t) => {
  const { open, request } = await setup(t);
  assert.equal((await request(turn('unknown'))).status, 401);
  const ids = [];
  for (let n = 0; n < 8; n++) ids.push(await open());
  assert.equal(new Set(ids).size, ids.length);
  assert.equal((await request({ op: 'open' })).status, 400);
  assert.equal((await request({ op: 'close', session: ids[0] })).data.closed, true);
  assert.equal((await request(turn(ids[0]))).status, 401);
  assert.equal((await request(turn(ids[1]))).status, 200);
  const next = await open();
  const later = Date.now() + 31 * 60 * 1000;
  t.mock.method(Date, 'now', () => later);
  assert.equal((await request(turn(next))).status, 401);
  await open();
});

test('invalid inputs fail before the model runs and the next valid message keeps only recent context', async (t) => {
  const { open, request, calls } = await setup(t);
  const session = await open();
  for (const change of [
    { op: 'unknown' }, { op: 'art' }, { message: 'x'.repeat(1601) }, { node: 'x'.repeat(25) },
    { brief: { title: 'x'.repeat(361) } }, { history: [{ role: 'user', text: 5 }] },
    { preview: '/local/file' }, { preview: 'data:image/png;base64,/9j/' },
    { preview: 'data:image/png;base64,' + 'a'.repeat(1800001) },
    { url: 'https://product.example/' }, { node: 'product', url: 'https://product.example/', message: 'elsewhere.example' },
  ]) assert.equal((await request(turn(session, change))).status, 400);
  assert.equal(calls.length, 0);
  const history = Array.from({ length: 12 }, (_, i) => ({ role: 'user', text: String(i), unnecessary: 'ignored' }));
  const next = await request(turn(session, { history, model: 'untrusted-overwrite', ignored: 'private' }));
  assert.equal(next.status, 200);
  assert.deepEqual(next.data, { action: 'chat', reply: 'Local response' });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].model, 'sample-model');
  assert.equal(calls[0].history.length, 8);
  assert.deepEqual(calls[0].history[0], { role: 'user', text: '4' });
  assert(!('session' in calls[0]) && !('ignored' in calls[0]));
});

test('overlapping requests are rejected and disconnect aborts the active turn', async (t) => {
  const started = Promise.withResolvers();
  const { open, request } = await setup(t, {
    requestModel: ({ signal }) => new Promise((_, reject) => {
      signal.addEventListener('abort', () => reject(Error('Cancelled.')), { once: true });
      started.resolve(signal);
    }),
  });
  const session = await open();
  const active = request(turn(session));
  const signal = await Promise.race([started.promise, active.then(() => { throw Error('Turn never started.'); })]);
  assert.equal(signal.aborted, false);
  const concurrent = await request(turn(session));
  assert.equal(concurrent.status, 400);
  assert.match(concurrent.data.error, /Wait/);
  const closed = await request({ op: 'close', session });
  assert.equal(closed.status, 200);
  assert.equal(signal.aborted, true);
  assert.equal((await active).status, 400);
  assert.equal((await request(turn(session))).status, 401);
});

test('a single session has a bounded turn budget', async (t) => {
  const { request, open, calls } = await setup(t);
  const session = await open();
  for (let n = 0; n < 70; n++) assert.equal((await request(turn(session))).status, 200);
  const extra = await request(turn(session));
  assert.equal(extra.status, 400);
  assert.match(extra.data.error, /limit/);
  assert.equal(calls.length, 70);
  assert.equal((await request(turn(await open()))).status, 200);
});

test('one provider per grant, even with old dual settings and a spoofed art request', async (t) => {
  const { editor, request, calls } = await setup(t, { editor: null, imageKey: 'legacy' });
  assert.doesNotMatch(editor.data, /id="both"|Use two accounts|Claude Code with Codex images/);
  for (const mode of ['both', 'higgsfield', 'openai', 'host', undefined]) {
    assert.equal((await request({op:'open', mode})).status, 400);
  }
  const claude = await request({op:'open', mode:'claude'});
  assert.equal(claude.status, 200);
  assert.equal(claude.data.art, false);
  assert.equal(claude.data.imageProvider, null);
  const codex = await request({op:'open', mode:'codex'});
  assert.equal(codex.status, 200);
  assert.equal(codex.data.art, true);
  assert.equal(codex.data.imageProvider, 'codex');
  const art = (session, provider) => request({op:'art', session, provider, prompt:'Create one original scene.'});
  for (const provider of ['codex', 'openai', 'host', 'higgsfield', undefined]) {
    const denied = await art(claude.data.session, provider);
    assert.equal(denied.status, 400);
    assert.match(denied.data.error, /Only a Codex connection/);
    if (provider !== 'codex') assert.match((await art(codex.data.session, provider)).data.error, /Only a Codex connection/);
  }
  assert.match((await art(codex.data.session, 'codex')).data.error, /Prepare an art brief/);
  assert.equal(calls.length, 0);
});

test('an unavailable client cannot silently select another provider', async (t) => {
  const { request } = await setup(t, { editor: null, available: { claude: true, codex: false } });
  assert.equal((await request({ op:'open', mode:'codex' })).status, 400);
  assert.equal((await request({ op:'open', mode:'claude' })).data.provider, 'Claude Code');
});
