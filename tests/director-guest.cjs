// A real local Worker, an independent guest HTTP client and an isolated editor.
// The guest supplies synthetic reference frames and direction. Lukis renders the artwork. No model, site or account is used.
'use strict';
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { setTimeout: sleep } = require('node:timers/promises');

const origin = new URL(process.env.LUKIS_TEST_ORIGIN || 'http://127.0.0.1:18951').origin;
assert(['127.0.0.1', 'localhost'].includes(new URL(origin).hostname), 'Use a local Worker only.');

async function guest(page) {
  const prompt = await page.inputValue('#chatPrompt');
  assert.match(prompt, /director_poll/);
  const url = prompt.match(/https?:\/\/[^\s]+\/api\/ai\/invite\/[a-f0-9-]{36}/)?.[0];
  assert(url && new URL(url).origin === origin, 'Missing local invitation.');
  const guide = await fetch(url, { redirect: 'error' });
  assert.match(await guide.text(), /director_poll/);
  let cookie;
  async function post(target, type, body, expected, authenticated = true) {
    const response = await fetch(target, {
      method: 'POST',
      body,
      redirect: 'error',
      headers: { 'content-type': type, ...(authenticated && cookie ? { cookie } : {}) },
      signal: AbortSignal.timeout(16000),
    });
    const result = await response.json();
    if (expected === 'deny') {
      assert(
        response.status < 500 && response.status !== 429 && result.error,
        'Expected a rejected request, got HTTP ' + response.status,
      );
      return;
    }
    assert.equal(response.status, expected, 'Unexpected guest HTTP status.');
    if (response.headers.has('set-cookie')) cookie = response.headers.get('set-cookie').split(';')[0];
    if (expected === 200) assert(!result.error, result.error);
    return result;
  }
  function call(action, args = {}, expected = 200) {
    return post(url, 'application/json', JSON.stringify({ action, ...args }), expected);
  }
  function upload(job, slot, bytes, expected = 200, auth = true) {
    const target = new URL(url);
    target.search = new URLSearchParams({ job, slot });
    const mime = bytes[0] === 255 ? 'image/jpeg' : 'image/png';
    return post(target, mime, bytes, expected, auth);
  }
  async function next(task, node) {
    for (let n = 0; n < 32; n++) {
      if (await page.locator('#dirError').isVisible()) throw Error(await page.innerText('#dirError'));
      const { data } = await call('director_poll');
      if (data?.waiting) {
        await sleep(250);
        continue;
      }
      assert.match(data.job, /^[a-f0-9-]{36}$/);
      assert.equal(data.task, task);
      assert.equal(data.policy, 'lukis-local-art-v1');
      assert.equal(data.prompt, undefined);
      assert.equal(data.provider, undefined);
      assert.match(data.instructions, /Never use another AI/);
      assert.ok(data.instructions.includes(require('../tools/design-guide.cjs')));
      if (node) assert.equal(data.node, node);
      return data;
    }
    throw Error('No guest job for ' + (node || task));
  }
  const reply = (job, result) => call('director_reply', { job, result: { reply: 'Checked.', ...result } });
  return { call, upload, next, reply };
}

async function images(page) {
  const files = await page.evaluate(() => {
    function raster(w, h, colour, format = 'png') {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const g = c.getContext('2d');
      const gradient = g.createLinearGradient(0, 0, w, h);
      gradient.addColorStop(0, colour);
      gradient.addColorStop(1, '#edc769');
      g.fillStyle = gradient;
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#182942';
      for (let i = 0; i < 18; i++)
        g.fillRect((i * w) / 18, h * 0.65, w / 28, -h * (0.1 + 0.15 * Math.sin(i) ** 2));
      return c.toDataURL('image/' + format).split(',')[1];
    }
    return [
      raster(1200, 760, '#776699', 'jpeg'),
      raster(1200, 760, '#648899', 'jpeg'),
      raster(360, 500, '#ab3210'),
      raster(1080, 1350, '#aabbcc'),
    ];
  });
  return files.map((v) => Buffer.from(v, 'base64'));
}

(async () => {
  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext({
      viewport: { width: 1440, height: 960 },
      permissions: ['clipboard-read', 'clipboard-write'],
      reducedMotion: 'reduce',
    });
    const page = await ctx.newPage();
    page.setDefaultTimeout(14000);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await ctx.route('**/*', (route) => {
      const target = new URL(route.request().url());
      if (/^https?:$/.test(target.protocol) && target.origin !== origin) {
        errors.push('Unexpected outgoing request to ' + target.origin);
        return route.abort();
      }
      return route.continue();
    });
    await page.goto(origin + '/editor#director');
    await page.click('#dirOther summary');
    const invite = process.env.LUKIS_GUEST==='claude'?'#dirInviteClaude':'#dirInviteCodex';
    await page.waitForSelector(invite);
    const before = await page.evaluate(() => serializeProject());
    const [one, two, logo, day] = await images(page);
    await page.click(invite);
    await page.click('#copyChat');
    const { call, upload, next, reply } = await guest(page);
    const bogus = randomUUID();
    await upload(bogus, 'logo', logo, 401, false);
    const join = await call('join');
    assert.equal(join.status, 'awaiting_approval');
    await page.waitForSelector('#guestCheck');
    assert.equal((await page.innerText('#guestCheck')).replace(/\s/g, ''), join.check);
    await call('director_poll', {}, 403);
    await upload(bogus, 'art', day, 'deny');
    assert.equal(await page.isChecked('#guestRead'), false);
    await page.click('#allowChat');
    await page.waitForSelector('#dirInput');
    assert.equal((await call('status')).data.status, 'authorized');
    await call('read', {}, 'deny');
    await upload(bogus, 'art', day, 'deny');

    async function ask(message) {
      await page.fill('#dirInput', message);
      await page.click('#dirSend');
    }
    async function version(n) {
      await page.waitForSelector('[data-version="' + n + '"][aria-pressed="true"], #dirError');
      assert.equal((await page.locator('#dirError').allTextContents()).join(''), '');
      assert(
        await page.evaluate((snapshot) => serializeProject() === snapshot, before),
        'Canvas mutated before add.',
      );
      return page.evaluate(() => directorSession.graph.get().payload.scene.layers);
    }

    assert.equal(await page.locator('#dirOwn').count(),0);
    await page.fill('#dirUrl','example.com');
    await page.click('#dirBuild');
    const product = await next('turn', 'product');
    assert.equal(product.message, 'example.com');
    await upload(product.job, 'art', day, 'deny'); // Art uploads are never accepted.
    await upload(product.job, 'screen1', Buffer.alloc(40), 415);
    await upload(product.job, 'screen1', one);
    await upload(product.job, 'screen2', two);
    await upload(product.job, 'logo', logo);
    await reply(product.job, {
      action: 'create',
      matchesBrand: true,
      brief: {
        title: 'Example',
        subtitle: 'GROW A CITY',
        cta: 'example.com',
        context: 'A river through a city.',
        style: 'Sunrise',
      },
    });
    await upload(product.job, 'logo', logo, 'deny'); // Closed product job.
    const review = await next('turn', 'review');
    await reply(review.job, { action: 'layout', layout: 1 });
    const v1 = await version(1);
    assert.equal(v1.length, 7);
    assert.equal(v1[0].lukisIllustration.light, 'sunset');
    assert.equal(v1[1].role, 'title');
    assert.equal(v1[1].kind, 'image');

    await page.click('[data-node=art]');
    const tip = page.locator('.dirIdeas button').first();
    await tip.click();
    assert(await page.inputValue('#dirInput'));
    await page.click('[data-node=type]');
    assert.equal(await page.inputValue('#dirInput'),'');
    await page.click('[data-node=art]');
    assert(await page.inputValue('#dirInput'));
    await ask('Blue hour please');
    const edit = await next('turn', 'art');
    assert.equal(edit.message, 'Blue hour please');
    await reply(edit.job, { action: 'art', artDirection: 'Moonlight and blue shadows.' });
    await upload(edit.job, 'art', day, 'deny');
    const v2 = await version(2);
    assert.equal(v2[0].lukisIllustration.light, 'blue');
    assert.deepEqual((await call('director_poll')).data, { waiting: true });
    assert(v1[0].text !== v2[0].text, 'The illustration should change.');
    assert(JSON.stringify(v1.slice(1)) === JSON.stringify(v2.slice(1)), 'Other layers should be identical.');
    await page.click('[data-version="1"]');
    assert(JSON.stringify(await version(1)) === JSON.stringify(v1), 'Could not restore V1.');
    await page.click('[data-version="2"]');
    await page.click('#dirApply');
    await page.waitForSelector('#modal', { state: 'hidden' });
    assert(await page.evaluate((expected) => design().layers[0].text === expected, v2[0].text));
    await page.click('#undo');
    assert(await page.evaluate((snapshot) => serializeProject() === snapshot, before), 'Undo failed.');
    assert.deepEqual(errors, []);
    console.log(
      'Passed local hosted invitation, scope, reference uploads, local illustration, review, stale refusal, branch, add and undo.',
    );
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
