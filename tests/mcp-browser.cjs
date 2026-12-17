// Run against an isolated local Worker by default. Set LUKIS_TEST_ORIGIN=https://lukis.io
// only for release verification. Simulates two MCP clients, not provider inference.
// These browser sessions never send credentials to a Claude server or a loopback listener.
// Set LUKIS_LIVE_CHAT=1 to include live chat, or =only to run just that scenario.
// Set LUKIS_GATE=only for the direct Art Director entry and disconnect checks.
'use strict';
const { chromium } = require('playwright');
const { createHash, randomBytes } = require('node:crypto');
const { mkdirSync, copyFileSync, readFileSync } = require('node:fs');
const assert = require('node:assert/strict');

const origin = new URL(process.env.LUKIS_TEST_ORIGIN || 'http://127.0.0.1:18858').origin;
assert(origin === 'https://lukis.io' || /^http:\/\/(?:localhost|127\.0\.0\.1):\d+$/.test(origin));
const version = '2025-11-25';
const out = 'proof/browser';
const product = 'mycitysim.app';
let step = 'launch';
async function shot(page, name, folder = out) {
  await page.screenshot({
    path: folder + '/' + name + '.png',
    animations: 'disabled',
    mask: [page.locator('#aiPair:visible'), page.locator('#pair:visible')],
  });
}
async function request(path, init = {}, status = 200, timeout = 35000) {
  const res = await fetch(origin + path, {
    ...init,
    redirect: 'manual',
    signal: AbortSignal.timeout(timeout),
  });
  assert.equal(res.status, status);
  return status === 202 ? null : res.json();
}
async function connect(context, page, agent, chat, beforeApproval) {
  step = agent + ' / PKCE registration';
  const callback =
    agent === 'claude'
      ? 'https://claude.ai/api/mcp/auth_callback'
      : 'http://127.0.0.1:43193/callback';
  const endpoint = origin + '/mcp';
  const discovery = await request('/.well-known/oauth-protected-resource/mcp');
  assert.equal(discovery.resource, endpoint);
  assert(discovery.authorization_servers.includes(origin));
  const reg = await request(
    '/oauth/register',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_name: 'Lukis test client',
        redirect_uris: [callback],
        token_endpoint_auth_method: 'none',
      }),
    },
    201,
  );
  assert(reg.client_id && !reg.client_secret);
  const state = randomBytes(24).toString('base64url');
  const verifier = randomBytes(48).toString('base64url');
  const common = { client_id: reg.client_id, redirect_uri: callback, resource: endpoint };
  const params = new URLSearchParams({
    ...common,
    state,
    response_type: 'code',
    scope: 'design:propose',
    code_challenge_method: 'S256',
    code_challenge: createHash('sha256').update(verifier).digest('base64url'),
  });
  step = agent + ' / same-browser match';
  const consent = await context.newPage();
  const received = Promise.withResolvers();
  await consent.route('**/*', async (route) => {
    const req = route.request(),
      u = new URL(req.url());
    if (u.origin !== origin || u.pathname !== '/oauth/authorize') return route.abort();
    if (req.method() !== 'POST') return route.continue();
    // Stop the browser at the real approval POST. Never follow a redirect with a code.
    try {
      const response = await route.fetch({ maxRedirects: 0 });
      const dest = new URL(response.headers().location);
      const ok =
        response.status() === 303 &&
        dest.origin + dest.pathname === callback &&
        dest.searchParams.get('state') === state;
      received.resolve(ok && dest.searchParams.get('code'));
      await route.fulfill({ status: 200, contentType: 'text/plain', body: 'Callback received.' });
    } catch {
      received.resolve(null);
      await route.abort().catch(() => {});
    }
  });
  await consent.goto(origin + '/oauth/authorize?' + params);
  if (agent === 'codex') {
    await consent.waitForSelector('#openEditor');
    const opening = context.waitForEvent('page');
    await consent.click('#openEditor');
    const waiting = await opening;
    await waiting.waitForSelector('#aiPair', { state: 'attached' });
    await consent.bringToFront();
    await consent.click('#find');
    await consent.waitForSelector('#matched');
    assert(await consent.textContent('#project'));
    await waiting.close();
    await page.bringToFront();
    await page.click('#aiQuick');
    await page.waitForSelector('#aiPair', { state: 'attached' });
    await consent.bringToFront();
    await consent.click('#manualPair');
    await consent.click('#find');
  }
  await consent.waitForSelector('#matched');
  assert(!(await consent.isVisible('#pair')));
  assert(await consent.textContent('#project'));
  assert(await page.locator('#aiPair').count());
  if (beforeApproval) await beforeApproval();
  else if (!chat) await shot(consent, agent + '/consent');
  await consent.click('#allow');
  const code = await Promise.race([
    received.promise,
    consent.waitForTimeout(12000).then(() => null),
  ]);
  assert(code);
  await consent.close();
  await page.bringToFront();
  step = agent + ' / token exchange';
  const token = await request('/oauth/token', {
    method: 'POST',
    body: new URLSearchParams({
      ...common,
      grant_type: 'authorization_code',
      code,
      code_verifier: verifier,
    }),
  });
  assert(token.token_type === 'Bearer' && token.expires_in > 0 && token.expires_in <= 1800);
  let id = 0;
  async function rpc(method, params = {}, notification = false) {
    const body = { jsonrpc: '2.0', method, params, ...(notification ? {} : { id: ++id }) };
    const result = await request(
      '/mcp',
      {
        method: 'POST',
        body: JSON.stringify(body),
        headers: {
          Authorization: 'Bearer ' + token.access_token,
          'MCP-Protocol-Version': version,
          'Content-Type': 'application/json',
          Accept: 'application/json, text/event-stream',
        },
      },
      notification ? 202 : 200,
      params.name === 'lukis_live_chat' ? 120000 : undefined,
    );
    if (notification) return;
    assert(result.jsonrpc === '2.0' && result.id === id && result.result);
    return result.result;
  }
  step = agent + ' / MCP discovery';
  const hello = await rpc('initialize', {
    protocolVersion: version,
    clientInfo: { name: agent, version: '1' },
    capabilities: {},
  });
  assert.equal(hello.protocolVersion, version);
  assert(hello.instructions.includes('lukis_art_director'));
  await rpc('notifications/initialized', {}, true);
  const { tools } = await rpc('tools/list');
  assert.deepEqual(tools.map(t=>t.name).sort(), ['lukis_art_director','lukis_get_selection','lukis_live_chat']);
  if (chat) assert(tools.some((t) => t.name === 'lukis_live_chat'));
  return async (name, args = {}, reject = false) => {
    const result = await rpc('tools/call', { name, arguments: args });
    assert.equal(result.isError, reject);
    if (reject) return;
    assert(result.structuredContent);
    if (name === 'lukis_art_director') {
      const img = result.content.find((v) => v.type === 'image');
      assert(
        img?.mimeType === 'image/png' &&
          Buffer.from(img.data, 'base64').readUInt32BE(0) === 0x89504e47,
      );
    }
    return result.structuredContent;
  };
}

// Use only Lukis UI and the MCP transport. Browser authentication finishes
// before the user's first message. No selection tool or model call is needed.
async function liveChat(page, call, intact) {
  const dest = 'proof/live-chat';
  mkdirSync(dest, { recursive: true });
  const tool = 'lukis_live_chat';
  const artRequest = 'Move the illustration to blue hour. Keep the layout and logo.';
  const typeRequest = 'Increase the type to 130%. Keep the artwork.';
  const artReply = 'I changed the light to blue hour and kept the layout and logo.';
  const typeReply = 'I set the type to <strong>130%</strong> and kept the artwork.';
  const staleReply = 'Discard this out-of-date reply.';
  const selected = (n) => '[data-version="' + n + '"][aria-pressed="true"]';
  const transcript = () => page.locator('#director').innerText();

  async function version(n) {
    await page.waitForSelector(selected(n) + ',#dirError', { timeout: 32000 });
    assert(!(await page.isVisible('#dirError')));
    assert(await intact());
    assert.equal(await page.locator('[data-version]').count(), n);
    assert(
      await page.evaluate(() => {
        const p = directorSession.graph.get().payload;
        return !p.issues.length && p.scene.layers.length === 7;
      }),
    );
  }
  async function ask(node, message) {
    await page.click('[data-node="' + node + '"]');
    await page.fill('#dirChatInput', message);
    await page.click('#dirChatSend');
    await page.waitForSelector('#dirChatStatus');
    await page.waitForFunction(
      (text) => document.querySelector('#director')?.innerText.includes(text),
      message,
    );
    assert(await intact());
  }
  function received(msg, node, version, text) {
    assert.equal(msg.status, 'message');
    assert(/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(msg.message_id));
    assert.equal(msg.node, node);
    assert.equal(msg.version, version);
    assert.equal(msg.request, text);
    assert(Array.isArray(msg.allowed));
    assert(msg.allowed.includes(node === 'art' ? 'light' : 'scale'));
  }

  step = 'chat / initial preview';
  await page.waitForSelector('#dirUrl');
  await page.fill('#dirUrl', product);
  await page.click('#dirBuild');
  await version(1);
  step = 'chat / message queued before first call';
  await ask('art', artRequest);
  await shot(page, '01-queued', dest);
  const first = await call(tool);
  received(first, 'art', 1, artRequest);

  step = 'chat / live request after relighting';
  // The reply must be visible before the same MCP call returns another message.
  const [second] = await Promise.all([
    call(tool, { message_id: first.message_id, reply: artReply, light: 'blue' }),
    (async () => {
      await version(2);
      await page.waitForFunction(
        (text) => document.querySelector('#director')?.innerText.includes(text),
        artReply,
      );
      assert(
        await page.evaluate(() => {
          const graph = directorSession.graph;
          const a = graph.get(1).payload, b = graph.get(2).payload;
          return b.plan.light === 'blue' && a.art !== b.art &&
            JSON.stringify({ ...a.plan, light: 'blue' }) === JSON.stringify(b.plan) &&
            JSON.stringify(a.scene.layers.slice(1)) === JSON.stringify(b.scene.layers.slice(1));
        }),
      );
      await shot(page, '02-live', dest);
      await ask('type', typeRequest);
    })(),
  ]);
  received(second, 'type', 2, typeRequest);
  assert(first.message_id !== second.message_id);

  step = 'chat / duplicate reply cannot consume pending request';
  await call(tool, { message_id: first.message_id, reply: staleReply, light: 'day', finish: true }, true);
  assert(await page.isVisible(selected(2)));
  assert(!(await transcript()).includes(staleReply));
  assert(await intact());

  step = 'chat / finish on V3 with literal reply text';
  const done = await call(tool, {
    message_id: second.message_id,
    reply: typeReply,
    scale: 1.3,
    finish: true,
  });
  assert.equal(done.status, 'closed');
  await version(3);
  await page.waitForFunction(
    (text) => document.querySelector('#director')?.innerText.includes(text),
    typeReply,
  );
  assert(!(await transcript()).includes(staleReply));
  assert(
    await page.evaluate(() => {
      const graph = directorSession.graph;
      const b = graph.get(2).payload.scene.layers, c = graph.get(3).payload.scene.layers;
      return JSON.stringify(b.slice(0,2)) === JSON.stringify(c.slice(0,2)) &&
        ['subtitle','cta'].every(role => {
          const old = b.find(layer => layer.role === role), edited = c.find(layer => layer.role === role);
          return old.text === edited.text && Math.round(old.px * 1.3) === edited.px;
        });
    }),
  );
  await shot(page, '03-closed', dest);
  assert(await intact());
}

// Match the editor's theme switch without reopening the dialog or storing a
// preference. Composite the flat UI colours so transparent labels, tinted
// controls and color-mix() values all use the same sRGB contrast check.
async function checkDirectorThemes(page, selectors) {
  const samples = await page.evaluate((selectors) => {
    const root = document.documentElement;
    const saved = root.dataset.theme;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const paint = (colour) => {
      ctx.fillStyle = colour;
      ctx.fillRect(0, 0, 1, 1);
    };
    const pixel = () => '#' + [...ctx.getImageData(0, 0, 1, 1).data]
      .slice(0, 3).map((v) => v.toString(16).padStart(2, '0')).join('');
    try {
      return editorThemeNames.flatMap((name) => {
        const theme = root.dataset.theme = name.toLowerCase();
        return selectors.map((selector) => {
          const el = document.querySelector(selector);
          const colours = [];
          for (let node = el; node; node = node.parentElement)
            colours.unshift(getComputedStyle(node).backgroundColor);
          ctx.clearRect(0, 0, 1, 1);
          colours.forEach(paint);
          const background = pixel();
          paint(getComputedStyle(el).color);
          return { selector, theme, background, ratio: inspectionRatio(pixel(), background) };
        });
      });
    } finally {
      root.dataset.theme = saved;
    }
  }, selectors);
  for (const { selector, theme, ratio } of samples) {
    step = 'theme / ' + theme + ' / ' + selector + ' / contrast ' + ratio.toFixed(2);
    assert(ratio >= 4.5);
  }
  for (const selector of selectors) {
    step = 'theme / distinct backgrounds for ' + selector;
    const palette = samples.filter((s) => s.selector === selector && ['volt', 'sorbet', 'midnight'].includes(s.theme));
    assert.equal(new Set(palette.map((s) => s.background)).size, 3);
  }
}

async function connectionGate(context, page, inputs) {
  const product = process.env.LUKIS_GATE_SITE === 'rapid' ? 'rapidscreen.io' : 'mycitysim.app';
  const dest = product === 'rapidscreen.io' ? 'proof/rapid' : 'proof/gate';
  mkdirSync(dest, { recursive: true });
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin });
  step = 'gate / fresh editor';
  await page.goto(origin + '/editor#director');
  await page.waitForSelector('#dirGate');
  const before = await page.evaluate(() => serializeProject());
  const locked = async () => {
    assert.equal(await page.locator('#dirGraph [data-node], #dirUrl, #dirBuild, #dirApply').count(), 0);
    assert(await page.evaluate((s) => serializeProject() === s, before));
  };
  assert.equal(await page.locator('#aiPair').count(), 0);
  for (const [width, height] of [[320, 720], [390, 844], [650, 660], [700, 950], [1490, 965]]) {
    step = 'gate / ' + width + 'px';
    await page.setViewportSize({ width, height });
    await page.waitForSelector('#dirQuick');
    await locked();
    assert.match(await page.innerText('#dirQuick'), /Copy MCP URL/i);
    // The underlying canvas can pan. The dialog and its controls must fit the viewport.
    assert(
      await page.evaluate(async () => {
        await document.fonts.ready;
        const modal = document.getElementById('modal').getBoundingClientRect();
        const content = document.getElementById('dialogBody').getBoundingClientRect();
        if (modal.bottom - content.bottom > 3) return false;
        // The screen print bleeds to the edge. The full Lukis lettering should always fit.
        const cover = document.querySelector('#dirGate .dirCover').getBoundingClientRect();
        const logo = document.querySelector('.dirSignature g').getBoundingClientRect();
        if (logo.width < 100 || logo.top < cover.top || logo.bottom > cover.bottom ||
            logo.left < cover.left || logo.right > cover.right) return false;
        return ['modal', 'dialogBody', 'dirGate', 'dirQuick'].every((id) => {
          const el = document.getElementById(id);
          const box = el.getBoundingClientRect();
          return box.left >= -1 && box.right <= innerWidth + 1 && el.scrollWidth <= el.clientWidth + 1;
        });
      }),
    );
    await shot(page, 'gate-' + width, dest);
  }
  await checkDirectorThemes(page, ['#dirGateTitle', '#dirQuick']);
  step = 'gate / waiting for consent';
  await page.click('#dirQuick');
  await page.waitForSelector('#aiPanel[data-state="pairing"] #aiPair', { state: 'attached' });
  assert(await page.evaluate(() => /^[A-Z0-9]{4}(-[A-Z0-9]{4}){2}$/.test(document.querySelector('#aiPair').textContent)));
  assert(!(await page.isVisible('#aiPair')));
  assert.match(await page.innerText('#aiPanel [role="status"]'), /waiting/i);
  await page.waitForFunction(async (url) => (await navigator.clipboard.readText()) === url, origin + '/mcp');
  await locked();
  await shot(page, 'waiting', dest);
  await connect(context, page, 'claude', false, async () => {
    step = 'gate / matched but unapproved';
    await locked();
    assert.equal(inputs.length, 0);
  });
  step = 'gate / approved preview';
  await page.waitForSelector('#dirUrl');
  await page.waitForSelector('#dirBuild');
  await page.waitForSelector('#dirGraph [data-node]');
  assert(!(await page.isVisible('#dirGate')));
  await checkDirectorThemes(page, ['#dirBar > strong', '#dirGraph [aria-pressed="true"] strong', '#dirBuild']);
  step = 'gate / build';
  assert.equal(inputs.length, 0);
  await page.fill('#dirUrl', product);
  await page.click('#dirBuild');
  await page.waitForSelector('[data-version="1"][aria-pressed="true"], #dirError', { timeout: 32000 });
  assert(!(await page.isVisible('#dirError')));
  assert.equal(inputs.length, 1);
  assert([product, 'https://' + product, 'https://' + product + '/'].includes(inputs[0]));
  const layers = await page.evaluate(() => JSON.stringify(directorSession.graph.get().payload.scene.layers));
  await shot(page, 'preview', dest);
  assert(await page.locator('.dirPolicy').isVisible());
  assert.equal(await page.locator('#dirOwn').count(),0);
  await page.click('#dirToggle');
  assert.equal(await page.locator('.dirNodes [data-node]').count(),8);
  await page.click('[data-node="art"]');
  await shot(page,'map',dest);
  await page.click('#dirToggle');
  await page.click('#dirZoom');
  assert(!(await page.isVisible('#dirGraph')));
  await page.click('#dirZoom');
  await page.evaluate(()=>document.documentElement.dataset.theme='plum');
  await shot(page,'plum',dest);
  await page.setViewportSize({width:390,height:844});
  await page.waitForSelector('.dirPicture img');
  await page.click('[data-node=type]');
  await page.waitForSelector('#dirScale2');
  assert(await page.evaluate(()=>['modal','dirStage','dirPanel','director'].every(id=>{
    const e=document.getElementById(id);return e.scrollWidth<=e.clientWidth+1;
  })));
  await shot(page,'mobile',dest);
  await page.setViewportSize({width:1490,height:965});
  await page.evaluate(()=>document.documentElement.dataset.theme='volt');
  assert(await page.evaluate(s=>serializeProject()===s,before));

  step = 'gate / disconnected';
  await page.click('#dirDisconnect');
  await page.waitForSelector('#dirGate');
  await page.waitForSelector('#dirQuick');
  await locked();
  await shot(page, 'disconnected', dest);
  await page.waitForSelector('#dirSave');
  const [file] = await Promise.all([page.waitForEvent('download'), page.click('#dirSave')]);
  const saved = JSON.parse(readFileSync(await file.path(), 'utf8'));
  assert(JSON.stringify(saved.scenes[saved.focus].layers) === layers);
  await locked();

  step = 'gate / reconnect';
  await page.click('#dirQuick');
  await page.waitForSelector('#aiPanel[data-state="pairing"] #aiPair', { state: 'attached' });
  await connect(context, page, 'claude', false, locked);
  await page.waitForSelector('[data-version="1"][aria-pressed="true"]');
  assert(await page.isVisible('#dirGraph'));
  assert(await page.isVisible('#dirDisconnect'));
  assert(await page.evaluate((s) => serializeProject() === s, before));
  assert((await page.evaluate(() => JSON.stringify(directorSession.graph.get().payload.scene.layers))) === layers);
  assert.equal(inputs.length, 1);
  await page.click('#dirDisconnect');
  await page.waitForSelector('#dirGate');
}

async function run(browser, agent, chat = false, gate = false) {
  const direct = agent === 'codex';
  mkdirSync(out + '/' + agent, { recursive: true });
  const context = await browser.newContext({
    viewport: { width: 1490, height: 965 },
    reducedMotion: 'reduce',
    serviceWorkers: 'block',
  });
  context.setDefaultTimeout(15000);
  const errors = [],
    inputs = [];
  context.on('page', (p) => p.on('pageerror', () => errors.push('page error')));
  const page = await context.newPage();
  try {
    step = agent + ' / open editor';
    await page.route('**/*', (r) => {
      const req = r.request(),
        u = new URL(req.url());
      if (u.protocol === 'blob:' || u.protocol === 'data:') return r.continue();
      if (u.origin !== origin || u.pathname === '/api/director' || u.pathname.endsWith('.zip')) {
        errors.push('unexpected external or companion request');
        return r.abort();
      }
      if (u.pathname === '/api/brand-read') inputs.push(req.postDataJSON().url);
      return r.continue();
    });
    if (gate) {
      await connectionGate(context, page, inputs);
      assert.deepEqual(errors, []);
      console.log('Passed Art Director gate, five viewport widths, consent before brand read, preview, save and reconnect.');
      return;
    }
    await page.goto(origin + '/editor#connect');
    await page.waitForSelector('#aiQuick');
    const before = await page.evaluate(() => serializeProject());
    const intact = () => page.evaluate((s) => serializeProject() === s, before);
    if (!direct && !chat) await shot(page, 'start');
    assert(await page.locator('#aiQuick').evaluate((button) => {
      const s = getComputedStyle(button);
      return s.backgroundColor !== s.color;
    }));
    if (agent !== 'codex') {
      await page.click('#aiQuick');
      await page.waitForSelector('#aiPair', { state: 'attached' });
      if (!chat) await shot(page, agent + '/waiting');
    }
    const call = await connect(context, page, agent, chat);
    if (chat) {
      await liveChat(page, call, intact);
      assert.equal(inputs.length, 1);
      assert([product, 'https://' + product, 'https://' + product + '/'].includes(inputs[0]));
      assert.deepEqual(errors, []);
      console.log('Passed simulated live chat, queued and live requests, stale refusal, literal reply, three previews and unchanged canvas.');
      return;
    }
    step = agent + ' / visible connection';
    const selection = await call('lukis_get_selection');
    assert(selection.director && selection.revision);
    assert.deepEqual(Object.keys(selection).sort(), ['active_version','director','revision']);
    await page.waitForSelector('#director');
    await page.waitForFunction(
      (name) => document.querySelector('#director')?.innerText.toLowerCase().includes(name),
      agent,
    );
    assert(await intact());
    await shot(page, agent + '/connected');
    if (!direct) copyFileSync(out + '/' + agent + '/connected.png', out + '/connected.png');
    step = agent + ' / explicit chat intent';
    await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin });
    await page.fill('#dirUrl', 'https://example.org/?private=true');
    assert(!(await page.isVisible('#dirRequest')));
    await page.fill('#dirUrl', product);
    await page.click('#dirRequest');
    await page.waitForFunction(() => document.querySelector('#dirCopyFeedback')?.innerText.includes('Copied.'));
    assert.equal(
      await page.evaluate(() => navigator.clipboard.readText()),
      'Make an ad in Lukis for https://mycitysim.app/ using the Lukis Art Director tool. Use only this assistant and Lukis. No other tools, providers, uploads or credits. Show me the editable preview in my connected tab.',
    );
    await shot(page, agent + '/prompt');
    await page.fill('#dirUrl', '');
    assert(!(await page.isVisible('#dirRequest')));
    assert(await intact());
    let revision = selection.revision;
    async function remote(fields, number) {
      const result = await call('lukis_art_director', { revision, ...fields });
      assert(result.status === 'preview' && result.version === number && result.layer_count === 7);
      assert(result.revision && result.revision !== revision);
      if (number === 2) assert.equal(result.light, 'blue');
      if (number === 3) assert.equal(result.scale, 1.3);
      revision = result.revision;
    }
    const selected = (n) => '[data-version="' + n + '"][aria-pressed="true"]';
    async function save(number) {
      const name = 'V' + number;
      await page.waitForSelector(selected(number) + ',#dirError', { timeout: 32000 });
      assert(!(await page.isVisible('#dirError')));
      assert(await intact());
      assert(
        await page.evaluate(async () => {
          const { scene, issues, art, logo, proof } = directorSession.graph.get().payload;
          const preview = document.querySelector('.dirPicture img');
          await preview.decode();
          return (
            !issues.length &&
            scene.layers.length === 7 &&
            art !== logo &&
            scene.layers[0].text === art &&
            scene.layers[1].text === logo &&
            preview.src === proof &&
            preview.naturalWidth > 0
          );
        }),
      );
      await shot(page, agent + '/' + name);
      const [file] = await Promise.all([page.waitForEvent('download'), page.click('#dirSave')]);
      const path = out + '/' + agent + '/' + name + '.lukis';
      await file.saveAs(path);
      const doc = JSON.parse(readFileSync(path, 'utf8'));
      return doc.scenes[doc.focus].layers;
    }
    step = agent + ' / URL only';
    if (direct) {
      await page.fill('#dirUrl', product);
      await page.click('#dirBuild');
    } else await remote({ url: product }, 1);
    const first = await save(1);
    assert.equal(first.find((l) => l.role === 'cta').text.toLowerCase(), product);
    const [hero] = first;
    assert(hero.lukisIllustration);
    step = agent + ' / lighting';
    if (direct) {
      await page.click('[data-node="art"]');
      await page.click('#dirLight2');
    } else await remote({ light: 'blue' }, 2);
    const second = await save(2);
    assert.deepEqual(second[0].lukisIllustration, { ...hero.lukisIllustration, light: 'blue' });
    assert(hero.text !== second[0].text);
    assert(JSON.stringify(first.slice(1)) === JSON.stringify(second.slice(1)));
    step = agent + ' / reject a stale revision';
    await call('lukis_art_director', { revision: selection.revision, scale: 1.1 }, true);
    assert(await page.isVisible(selected(2)));
    assert.equal(await page.locator('[data-version]').count(), 2);
    step = agent + ' / typography';
    if (direct) {
      await page.click('[data-node="type"]');
      await page.click('#dirScale2');
    } else await remote({ scale: 1.3 }, 3);
    const third = await save(3);
    assert(JSON.stringify(second.slice(0, 2)) === JSON.stringify(third.slice(0, 2)));
    for (const role of ['subtitle', 'cta']) {
      const old = second.find((l) => l.role === role),
        edited = third.find((l) => l.role === role);
      assert.equal(edited.text, old.text);
      assert.equal(edited.px, Math.round(old.px * 1.3));
    }
    assert.equal(inputs.length, 1);
    assert([product, 'https://' + product, 'https://' + product + '/'].includes(inputs[0]));
    step = agent + ' / restore and add';
    await page.click('[data-version="1"]');
    await page.waitForSelector(selected(1));
    assert(
      await page.evaluate(
        (l) =>
          JSON.stringify(directorSession.graph.get().payload.scene.layers) === JSON.stringify(l),
        first,
      ),
    );
    await page.click('[data-version="3"]');
    await page.click('[data-node="proof"]');
    await shot(page, agent + '/proof');
    assert(await intact());
    await page.click('#dirApply');
    await page.waitForSelector('#modal', { state: 'hidden' });
    assert(
      await page.evaluate((l) => JSON.stringify(design().layers) === JSON.stringify(l), third),
    );
    await shot(page, agent + '/applied');
    await page.click('#undo');
    assert(await intact());
    assert.deepEqual(errors, []);
    console.log(
      'Passed ' +
        agent +
        ' MCP simulation, ' +
        (direct ? 'editor controls' : 'remote tool calls') +
        ', URL only, relight, stale refusal, type reuse, restoration, one board and exact undo.',
    );
  } finally {
    await context.close();
  }
}

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.PLAYWRIGHT_CHROME || undefined,
  });
  try {
    if (process.env.LUKIS_GATE === 'only') return await run(browser, 'claude', false, true);
    const mode = process.env.LUKIS_LIVE_CHAT;
    if (mode !== 'only') {
      for (const agent of ['claude', 'codex']) await run(browser, agent);
      await run(browser, 'claude', false, true);
    }
    if (mode === '1' || mode === 'only') await run(browser, 'claude', true);
  } finally {
    await browser.close();
  }
})().catch((e) => {
  // Do not print exception bodies, HTTP headers, redirect URLs or authorization credentials.
  const at = e.stack?.match(/mcp-browser\.cjs:\d+:\d+/)?.[0];
  console.error('Failed at ' + step + ' (' + e.name + ')' + (at ? ' ' + at : ''));
  process.exitCode = 1;
});
