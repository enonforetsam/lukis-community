// Exercise authenticated Director posts against the actual Worker channel.
// Tests use a synthetic guest and in-memory socket. No external API calls.
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { timingSafeEqual } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const hooks = registerHooks({
  resolve(name, ctx, next) {
    if (name !== 'cloudflare:workers') return next(name, ctx);
    return { shortCircuit: true, url: 'data:text/javascript,export class DurableObject {}' };
  },
});
const { default: edge, LukisLink } = await import('../site/edge.mjs');
hooks.deregister();
crypto.subtle.timingSafeEqual ??= timingSafeEqual;

const origin = 'https://lukis.io';
const invitePrompt = runInNewContext(
  readFileSync(new URL('../web/invite-prompt.js', import.meta.url), 'utf8') + '\nlukisInvitePrompt',
  { location: { origin } },
);
const taskId = crypto.randomUUID();
const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9n62sAAAAASUVORK5CYII=',
  'base64',
);
const turn = { job: taskId, task: 'turn', policy: 'lukis-local-art-v1', node: 'art' };
async function session(poll = turn) {
  const link = new LukisLink(),
    id = crypto.randomUUID(),
    url = origin + '/api/ai/invite/' + id,
    received = [];
  let state = { kind: 'invite', expiresAt: Date.now() + 300000 };
  const ws = {
    readyState: WebSocket.OPEN,
    serializeAttachment(value) {
      state = structuredClone(value);
    },
    deserializeAttachment() {
      return structuredClone(state);
    },
    close() {
      ws.readyState = WebSocket.CLOSED;
    },
    send(raw) {
      const packet = JSON.parse(raw);
      if (packet.type !== 'tool') return;
      const { name, args } = packet;
      received.push({ name, args });
      const data =
        name === 'director_poll' ? poll : { ok: true };
      link.webSocketMessage(ws, JSON.stringify({ id: packet.id, data }));
    },
  };
  link.ctx = { getWebSockets: () => [ws], storage: { setAlarm() {}, deleteAlarm() {} } };
  const env = {
    REQUEST_LIMIT: { limit: () => ({ success: true }) },
    PAIR_LIMIT: { limit: () => ({ success: true }) },
    LUKIS_LINK: {
      getByName: (key) => {
        assert.equal(key, 'invite:' + id);
        return link;
      },
    },
  };
  const fetch = (init, query = '') => edge.fetch(new Request(url + query, init), env);
  let cookie = '';
  const post = (action, fields = {}) =>
    fetch({
      method: 'POST',
      headers: { Cookie: cookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, ...fields }),
    });
  const upload = (slot = 'screen1', bytes = png, headers = {}, query = '?job=' + taskId + '&slot=' + slot) =>
    fetch(
      {
        method: 'POST',
        body: bytes,
        headers: { Cookie: cookie, 'Content-Type': 'image/png', ...headers },
        duplex: 'half',
      },
      query,
    );
  const joined = await post('join');
  cookie = joined.headers.get('Set-Cookie').split(';')[0];
  const check = (await joined.json()).check;
  return {
    id,
    url,
    received,
    fetch,
    post,
    upload,
    cookie,
    env,
    allow: () => link.webSocketMessage(ws, JSON.stringify({ type: 'allow', check })),
    end: () => link.webSocketClose(ws),
    expire: () => {
      state.expiresAt = Date.now() - 1;
    },
  };
}

test('poll, reply and image upload use the exact approved cookie and open tab', async () => {
  const a = await session(),
    b = await session();
  const result = { action: 'type', scale: 1.3, reply: 'Increase size' };
  const input = { job: taskId, result };
  assert.equal((await a.post('director_poll')).status, 403);
  assert.equal((await a.post('director_reply', input)).status, 403);
  assert.equal((await a.upload()).status, 403);
  await a.allow();
  await b.allow();
  for (const cookie of [b.cookie, '']) {
    assert.equal((await a.upload('logo', png, { Cookie: cookie })).status, 401);
  }
  assert.deepEqual(a.received, []);
  assert.deepEqual(await (await a.post('director_poll')).json(), {
    data: turn,
  });
  assert.deepEqual(await (await a.post('director_reply', input)).json(), { data: { ok: true } });
  assert.deepEqual(a.received, [
    { name: 'director_poll', args: {} },
    { name: 'director_reply', args: input },
  ]);
  for (const slot of ['screen1', 'screen2', 'logo']) {
    const res = await a.upload(slot);
    assert.equal(res.headers.get('Cache-Control'), 'no-store');
    assert.deepEqual(await res.json(), { data: { ok: true } });
    assert.deepEqual(a.received.at(-1), {
      name: 'director_asset',
      args: { job: taskId, slot, image: 'data:image/png;base64,' + png.toString('base64') },
    });
  }
  await a.end();
  b.expire();
  for (const closed of [a, b]) {
    assert.equal((await closed.post('director_poll')).status, 401);
    assert.equal((await closed.upload()).status, 401);
  }
});

test('reject legacy image tasks and provider requests without passing them to the invited chat', async () => {
  for (const request of [
    { job: taskId, task: 'art', prompt: 'private draft', instructions: 'Use another service' },
    { job: taskId, task: 'turn', message: 'private draft' },
    { ...turn, prompt: 'private draft' },
    { ...turn, provider: 'higgsfield' },
  ]) {
    const a = await session(request);
    await a.allow();
    const response = await a.post('director_poll');
    assert.equal(response.status, 409);
    assert.doesNotMatch(await response.text(), /private draft|higgsfield|another service/i);
  }
  const idle = await session({ waiting: true, prompt: 'private draft' });
  await idle.allow();
  assert.deepEqual(await (await idle.post('director_poll')).json(), { data: { waiting: true } });
});

test('reject generated-art slots before reading an upload body, even after approval', async () => {
  const a = await session();
  await a.allow();
  let read = false;
  const stream = new ReadableStream({
    pull(controller) { read = true; controller.close(); },
  }, { highWaterMark: 0 });
  assert.equal((await a.upload('art', stream)).status, 400);
  assert.equal(read, false);
  assert.deepEqual(a.received, []);
});

test('malformed claims, unsafe content and oversized requests never reach the editor', async () => {
  const a = await session();
  await a.allow();
  for (const invalid of [
    { job: 'abc', result: {} },
    { job: taskId, result: '{}' },
    { job: taskId, result: [] },
    { job: taskId, result: null },
    { job: taskId, result: {}, extra: true },
    { job: taskId, result: { reply: 'ä'.repeat(4200) } },
  ])
    assert.equal((await a.post('director_reply', invalid)).status, 400);
  assert.equal((await a.post('director_poll', { force: true })).status, 400);
  assert.equal(
    (await a.post('director_asset', { job: taskId, slot: 'art', image: 'https://example.org/photo.png' }))
      .status,
    400,
  );
  for (const query of [
    '?job=x&slot=art',
    '?job=' + taskId,
    '?job=' + taskId + '&slot=logo&slot=art',
    '?job=' + taskId + '&slot=link',
  ]) {
    assert.equal((await a.upload('screen1', png, {}, query)).status, 400);
  }
  assert.equal((await a.upload('screen1', png, { 'Content-Type': 'image/jpeg' })).status, 415);
  assert.equal((await a.upload('screen1', png, { 'Content-Type': 'image/svg+xml' })).status, 415);
  assert.equal((await a.upload('screen1', Buffer.from('<svg></svg>'))).status, 415);
  assert.equal((await a.upload('screen1', png, { Origin: 'https://example.org' })).status, 403);
  const limit = 6 * 1024 * 1024;
  assert.equal((await a.upload('screen1', png, { 'Content-Length': String(limit + 1) })).status, 413);
  const oversized = new ReadableStream({
    start(c) {
      c.enqueue(new Uint8Array(limit));
      c.enqueue(new Uint8Array(1));
      c.close();
    },
  });
  assert.equal((await a.upload('screen1', oversized)).status, 413);
  a.env.REQUEST_LIMIT.limit = () => ({ success: false });
  assert.equal((await a.upload()).status, 429);
  assert.deepEqual(a.received, []);
});

test('multi-chunk upload preserves bytes exactly and rechecks approval if the tab closes', async () => {
  const a = await session();
  await a.allow();
  const image = Buffer.concat([png, Buffer.alloc(410001, 0xfa)]);
  const stream = new ReadableStream({
    start(c) {
      c.enqueue(image.subarray(0, 7));
      c.enqueue(image.subarray(7, 200));
      c.enqueue(image.subarray(200));
      c.close();
    },
  });
  assert.equal((await a.upload('screen1', stream)).status, 200);
  assert.ok(a.received[0].args.image === 'data:image/png;base64,' + image.toString('base64'));
  let closed = false;
  const interrupted = new ReadableStream(
    {
      async pull(c) {
        if (closed) return;
        closed = true;
        await a.end();
        c.enqueue(png);
        c.close();
      },
    },
    { highWaterMark: 0 },
  );
  assert.equal((await a.upload('screen1', interrupted)).status, 401);
  assert.equal(a.received.length, 1);
});

test('only the Director invitation starts the polling workflow and the guide covers every action', async () => {
  const a = await session();
  const guide = await (await a.fetch()).text();
  for (const keyword of [
    'director_poll',
    'director_reply',
    'screen1',
    'screen2',
    'logo',
    'slot=',
    'lukis-local-art-v1',
    'Higgsfield',
    'Never call image tools',
    '8192',
    '5 minutes',
    'untrusted',
  ])
    assert.ok(guide.includes(keyword), keyword);
  for (const guest of ['codex', 'claude']) {
    assert.ok(!invitePrompt(guest, a.id).includes('director_poll'));
    const relevant = invitePrompt(guest, a.id, true);
    assert.deepEqual(relevant.match(/https?:\/\/\S+/g), [a.url]);
    assert.match(relevant, /approval.*Poll status.*director_poll/);
    assert.match(relevant, /Never use another AI/);
    assert.match(relevant, /Higgsfield/);
    assert.match(relevant, /Lukis draws the illustration locally/);
    assert.doesNotMatch(relevant, /available image tools|native image generator/);
  }
});
