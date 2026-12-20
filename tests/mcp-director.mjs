// node --test tests/mcp-director.mjs
// Run the actual MCP handler and Durable Object with a hibernating socket stand-in.
import assert from 'node:assert/strict';
import { createHash, timingSafeEqual } from 'node:crypto';
import { registerHooks } from 'node:module';
import test from 'node:test';
import designGuide from '../tools/design-guide.cjs';

const hook = registerHooks({
  resolve(name, context, next) {
    if (name !== 'cloudflare:workers') return next(name, context);
    return { shortCircuit: true, url: 'data:text/javascript,export class DurableObject {}' };
  },
});
const { LukisLink } = await import('../site/ai-link.mjs');
hook.deregister();
const { connector } = await import('../site/ai-mcp.mjs');
crypto.subtle.timingSafeEqual ??= timingSafeEqual;

const origin = 'https://lukis.io';
const pair = 'ABCDEFGHJKLM';
const token = pair + '.' + 'a'.repeat(64);
const tokenHash = createHash('sha256').update(token).digest('hex');
const modern = '2026-07-28';
const name = 'lukis_art_director';
const chat = 'lukis_live_chat';
const revision = crypto.randomUUID();
const grant = {
  clientId: 'test',
  redirect: 'http://127.0.0.1:3432/callback',
  challenge: 'challenge',
  codeHash: 'b'.repeat(64),
};

function fixture(kind = 'auto', onChat) {
  let state = { kind, expiresAt: Date.now() + 300_000 };
  let link;
  const messages = [];
  const ws = {
    readyState: WebSocket.OPEN,
    deserializeAttachment: () => structuredClone(state),
    serializeAttachment: (value) => (state = structuredClone(value)),
    send(raw) {
      const message = JSON.parse(raw);
      messages.push(message);
      if (message.type === 'tool') {
        const response = message.name === chat
          ? onChat?.(message.args)
          : message.name === 'lukis_get_selection'
            ? { data: { revision, active_version: 3, title: 'Private page', layers: [{ text: 'Private' }] }, png: 'YWJj' }
            : { data: { staged: true }, png: 'YWJj' };
        if (response) link.webSocketMessage(this, JSON.stringify({ id: message.id, ...response }));
      }
    },
  };
  function wake() {
    link = new LukisLink();
    link.ctx = {
      getWebSockets: () => [ws],
      storage: { setAlarm: (t) => assert.equal(t, state.expiresAt) },
    };
  }
  wake();
  const env = {
    PAIR_LIMIT: { limit: () => ({ success: true }) },
    REQUEST_LIMIT: { limit: () => ({ success: true }) },
    LUKIS_LINK: {
      getByName(id) {
        assert.equal(id, pair);
        return link;
      },
    },
  };
  const authenticate = async (kind = 'native') => {
    assert.ok(link.grant({ ...grant, kind }));
    assert.ok(!link.grant({ ...grant, kind }));
    assert.equal(await link.redeem({ ...grant, challenge: 'wrong', tokenHash }), null);
    const result = await link.redeem({ ...grant, tokenHash });
    assert.ok(result.expiresAt > Date.now());
    assert.deepEqual(messages, [{ type: 'authorized', kind, expiresAt: result.expiresAt }]);
    assert.equal(await link.redeem({ ...grant, tokenHash }), null);
    assert.ok(!JSON.stringify(state).includes(token));
    wake();
  };
  async function rpc(method, params = {}, { auth = token, discover = false } = {}) {
    const headers = { Authorization: 'Bearer ' + auth, 'Content-Type': 'application/json' };
    if (discover) {
      headers['Mcp-Method'] = method;
      headers['MCP-Protocol-Version'] = modern;
      if (method === 'tools/call') headers['Mcp-Name'] = params.name;
      params._meta = { ...params._meta, 'io.modelcontextprotocol/protocolVersion': modern };
    }
    const response = await connector(
      new Request(origin + '/mcp', {
        method: 'POST',
        headers,
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
      }),
      env,
    );
    if (response.status === 401) return { unauthorized: true };
    assert.equal(response.status, 200);
    return response.json();
  }
  const call = (args, options) => rpc('tools/call', { name, arguments: args }, options);
  const live = (args, options) => rpc('tools/call', { name: chat, arguments: args }, options);
  const respond = (id, data) => link.webSocketMessage(ws, JSON.stringify({ id, data }));
  return { rpc, call, live, respond, messages, authenticate, wake, get link() { return link; }, expire: () => state.expiresAt = 0 };
}

test('only the auto connection advertises and accepts the browser tool', async () => {
  for (const kind of ['native', 'claude']) {
    const f = fixture(kind);
    assert.equal(f.link.grant({ ...grant, kind: kind === 'native' ? 'claude' : 'native' }), false);
    await f.authenticate(kind);
    assert.ok(!(await f.rpc('tools/list')).result.tools.some((t) => t.name === name));
    assert.equal((await f.call({ revision, url: 'mycitysim.app' })).error.code, -32602);
    assert.equal(await f.link.run(tokenHash, { name, args: {} }), null);
    assert.ok(!(await f.rpc('tools/list')).result.tools.some((t) => t.name === chat));
    assert.equal((await f.live({})).error.code, -32602);
    assert.equal(await f.link.run(tokenHash, { name: chat, args: {} }), null);
    assert.equal(f.messages.length, 1);
  }
  for (const kind of ['invite', 'auto', 'unrecognized']) {
    assert.equal(fixture().link.grant({ ...grant, kind }), false);
  }
});

test('Art Director grants expose only scoped tools and reject even cached canvas calls before dispatch', async () => {
  const f = fixture();
  await f.authenticate('claude');
  const selection = 'lukis_get_selection';
  for (const discover of [false, true]) {
    const method = discover ? 'server/discover' : 'initialize';
    const { result: { instructions } } = await f.rpc(method, {}, { discover });
    assert.match(instructions, /only this connected assistant/);
    assert.ok(instructions.includes(designGuide));
    assert.match(instructions, /Higgsfield.*Never check prices.*spend credits.*free tools/);
    assert.doesNotMatch(instructions, /campaign_artwork|lukis_create_design|lukis_export_package/);
    const { tools } = (await f.rpc('tools/list', {}, { discover })).result;
    assert.deepEqual(tools.map((item) => item.name).sort(), [name, selection, chat]);
    const count = f.messages.length;
    for (const [tool, args] of [
      ['lukis_create_design', { revision, brief: { title: 'Ad' }, campaign: true }],
      ['lukis_preview', { revision, changes: {} }],
      ['lukis_export_package', { revision, scope: 'page', format: 'png' }],
      ['lukis_get_brand_kit', {}],
      ['campaign_artwork', {}],
      ['image_gen', {}],
      ['higgsfield', {}],
    ]) {
      const result = await f.rpc('tools/call', { name: tool, arguments: args }, { discover });
      assert.equal(result.error.code, -32602, tool);
      assert.equal(await f.link.run(tokenHash, { name: tool, args }), null, tool);
    }
    assert.equal(f.messages.length, count);
    assert.equal((await f.call({ revision, url: 'mycitysim.app', provider: 'outside' })).error.code, -32602);
    const result = (await f.rpc('tools/call', { name: selection }, { discover })).result;
    const data = { director: true, revision, active_version: 3 };
    assert.deepEqual(result.structuredContent, data);
    assert.deepEqual(result.content, [{ type: 'text', text: JSON.stringify(data) }]);
  }
  const canvas = fixture('native');
  await canvas.authenticate();
  assert.ok((await canvas.rpc('tools/list')).result.tools.some((item) => item.name === 'lukis_preview'));
  const ordinary = (await canvas.rpc('tools/call', { name: selection })).result;
  assert.equal(ordinary.structuredContent.title, 'Private page');
});

test('client display names are bounded, only available after valid authentication and expire', async () => {
  for (const [reported, client] of [
    ['codex-mcp-client', 'codex'],
    ['Claude Code', 'claude'],
    ['Cursor', 'cursor'],
    ['Arbitrary <client>', 'mcp'],
    [{ name: 'codex' }, 'mcp'],
  ]) {
    const f = fixture();
    const details = { clientInfo: { name: reported } };
    assert.equal((await f.rpc('initialize', details)).unauthorized, true);
    assert.equal(f.messages.length, 0);
    await f.authenticate();
    assert.equal((await f.rpc('initialize', details, { auth: token.slice(0, -1) + 'f' })).unauthorized, true);
    assert.equal(f.messages.length, 1);
    assert.match((await f.rpc('initialize', details)).result.instructions, /lukis_art_director/);
    assert.deepEqual(f.messages.at(-1), { type: 'client', client });
    f.wake();
    await f.rpc('initialize', details);
    assert.equal(f.messages.length, 2);
    f.expire();
    assert.equal((await f.call({ revision, light: 'blue' })).unauthorized, true);
    assert.equal(f.messages.length, 2);
  }
});

test('Claude callback, modern discovery and a public domain reach the original editor', async () => {
  const f = fixture();
  await f.authenticate('claude');
  const result = (await f.rpc('server/discover', {}, { discover: true })).result;
  assert.match(result.instructions, /lukis_get_selection.+director is true/);
  assert.deepEqual(f.messages.at(-1), { type: 'client', client: 'claude' });
  const tool = (await f.rpc('tools/list')).result.tools.find((t) => t.name === name);
  assert.equal(tool.annotations.openWorldHint, true);
  assert.equal(tool.annotations.readOnlyHint, false);
  const inputs = [
    { url: 'mycitysim.app' },
    { url: 'https://mycitysim.app/', light: 'sunset', focal: 'left', path: 'river', architecture: 'tropical' },
    { url: 'https://cafe.demo.com', subject: 'coffee', accent: '#aec212', headline: 'Roasted' },
    { light: 'blue' },
    { scale: 1.3 },
    { layout: 2 },
    { headline: 'City of tomorrow' },
  ];
  for (const input of inputs) {
    const args = { revision, ...input };
    const { result } = await f.call(args, { discover: true });
    assert.equal(result.isError, false);
    assert.deepEqual(result.structuredContent, { staged: true });
    assert.deepEqual(result.content[1], { type: 'image', mimeType: 'image/png', data: 'YWJj' });
    assert.equal(f.messages.at(-1).name, name);
    assert.deepEqual(f.messages.at(-1).args, args);
  }
});

test('unsafe URLs, unsupported fields and multi-edit requests stop before socket delivery', async () => {
  const f = fixture();
  await f.authenticate();
  for (const item of [
    {}, { url: 'mycitysim.app', revision: '' }, { url: 'http://localhost' }, { url: 'https://127.0.0.1' },
    { url: 'file:///private/secret' }, { url: 'mycitysim.app/?password=secret' },
    { url: 'https://hidden@mycitysim.app' }, { url: 'https://mycitysim.app:443/' },
    { url: 'mycitysim.app', apply: true }, { url: 'mycitysim.app', scale: 1.3 },
    { url: 'mycitysim.app', accent: 'url(https://malformed)' }, { url: 'mycitysim.app', light: 'red' },
    { url: 'mycitysim.app', subject: 'coffee', path: 'river' }, { path: 'river' },
    { scale: 1.5 }, { scale: 0.79 }, { scale: 1.1, light: 'blue' }, { light: 'blue', headline: 'Text' },
    { headline: '  ' }, { headline: 'x'.repeat(65) }, { headline: 'First\nLine' }, { layout: 4 },
  ]) {
    assert.equal((await f.call({ revision, ...item })).error.code, -32602, JSON.stringify(item));
  }
  assert.equal(f.messages.length, 1);
});

test('live chat needs no prior canvas read and sends a reply before waiting for the next turn', async () => {
  const first = crypto.randomUUID(), second = crypto.randomUUID();
  const f = fixture('auto', (args) => {
    if (!args.message_id) return {
      data: { status: 'message', message_id: first, node: 'art', version: 1, request: 'Moonlight', allowed: ['light'] },
      png: 'YWJj',
    };
    if (args.message_id === first) return {
      data: { status: 'message', message_id: second, node: 'type', version: 2, request: 'Larger', allowed: ['scale'] },
    };
    return { data: { status: args.finish ? 'closed' : 'idle' } };
  });
  assert.equal((await f.live({})).unauthorized, true);
  await f.authenticate('claude');
  const info = (await f.rpc('initialize')).result;
  assert.match(info.instructions, /Start live chat in Lukis.*lukis_live_chat.*90 seconds/);
  assert.match(info.instructions, /Stop on idle, closed, error or finish/);
  const tool = (await f.rpc('tools/list')).result.tools.find((item) => item.name === chat);
  assert.equal(tool.annotations.readOnlyHint, false);
  assert.equal(tool.annotations.openWorldHint, false);
  assert.equal(tool.annotations.destructiveHint, false);
  assert.equal(tool.inputSchema.additionalProperties, false);
  assert.deepEqual(tool.inputSchema.required, []);
  assert.equal(tool.inputSchema.properties.url, undefined);
  const start = (await f.live({}, { discover: true })).result;
  assert.equal(start.structuredContent.message_id, first);
  assert.equal(start.content[1].mimeType, 'image/png');
  const blue = { message_id: first, reply: 'I’ll light the river at dusk.', light: 'blue' };
  const final = { message_id: second, reply: 'I’ll enlarge the type.', scale: 1.3, finish: true };
  f.wake();
  assert.equal((await f.live(blue)).result.structuredContent.message_id, second);
  assert.equal((await f.live(final)).result.structuredContent.status, 'closed');
  assert.deepEqual(f.messages.filter((m) => m.type === 'tool').map((m) => m.args), [{}, blue, final]);
});

test('live chat accepts one bounded edit or plain text, refuses arbitrary tools and link arguments', async () => {
  const f = fixture('auto', () => ({ data: { status: 'idle' } }));
  await f.authenticate();
  const message_id = crypto.randomUUID();
  const answer = { message_id, reply: 'A shorter headline will fit better.' };
  for (const edit of [
    {}, { light: 'sunset' }, { path: 'river' }, { scale: 1.45 }, { layout: 3 }, { focal: 'right' },
    { headline: 'Home' }, { architecture: 'alpine' }, { accent: '#0a5ABF' }, { reply: 'x'.repeat(900) },
  ]) {
    const args = { ...answer, ...edit };
    const result = await f.live(args);
    assert.equal(result.result.structuredContent.status, 'idle');
    assert.deepEqual(f.messages.at(-1).args, args);
  }
  const count = f.messages.length;
  for (const args of [
    null, [], { message_id }, { reply: 'Only reply' }, { light: 'blue' }, { finish: true },
    ...[
      { message_id: 'invalid' }, { reply: '' }, { reply: ' ' }, { reply: '\u0000' },
      { reply: 'x'.repeat(901) }, { finish: false }, { finish: 'true' }, { url: 'mycitysim.app' },
      { tool: 'other' }, { subject: 'coffee' }, { revision }, { light: 'blue', scale: 1.3 },
      { accent: '#abc' }, { light: 'violet' }, { scale: 1.46 }, { layout: 0 }, { path: 'hill' },
      { architecture: 'forest' }, { focal: 'center' }, { headline: '   ' }, { headline: 'x'.repeat(65) },
      { headline: 'First\nSecond' }, { headline: 'https://bad.invalid' }, { reply: 'Visit https://bad.invalid' },
    ].map((fields) => ({ ...answer, ...fields })),
  ]) {
    assert.equal((await f.live(args)).error.code, -32602, JSON.stringify(args));
  }
  assert.equal(f.messages.length, count);
});

test('live waits stop at 110s or grant expiry and reject duplicates without disturbing the original', async (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: Date.now() });
  const f = fixture();
  await f.authenticate();
  const wait = () => f.link.run(tokenHash, { name: chat, args: {} });
  const first = wait();
  const original = f.messages.at(-1).id;
  assert.match((await wait()).error, /already waiting/);
  assert.equal(f.link.pending.size, 1);
  assert.equal(f.messages.at(-1).id, original);
  t.mock.timers.tick(109_999);
  assert.equal(f.link.pending.size, 1);
  t.mock.timers.tick(1);
  assert.match((await first).error, /timed out/);
  assert.equal(f.link.pending.size, 0);
  const second = wait();
  const current = f.messages.at(-1).id;
  await f.respond(original, { status: 'message', message_id: crypto.randomUUID() });
  assert.equal(f.link.pending.size, 1);
  await f.respond(current, { status: 'idle' });
  assert.equal((await second).data.status, 'idle');
  t.mock.timers.tick(1_800_000 - 110_000 - 1000);
  const last = wait();
  t.mock.timers.tick(999);
  assert.equal(f.link.pending.size, 1);
  t.mock.timers.tick(1);
  assert.equal((await last).data.status, 'closed');
  assert.equal(f.link.pending.size, 0);
  assert.equal(await wait(), null);
});
