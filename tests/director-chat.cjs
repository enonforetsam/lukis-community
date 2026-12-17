// Real editor + HTTP companion, with synthetic product captures and model responses.
// This CI path makes no provider calls and never navigates to the supplied domain.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { serveDirector } = require('../tools/serve-director.cjs');
const { mkdtempSync, readdirSync, rmSync } = require('node:fs');
const { join, resolve } = require('node:path');
const { tmpdir } = require('node:os');
const { once } = require('node:events');
const net = require('node:net');

(async () => {
  const probe = net.createServer().listen(0, '127.0.0.1');
  await once(probe, 'listening');
  const port = probe.address().port;
  await new Promise((r) => probe.close(r));
  const folder = mkdtempSync(join(tmpdir(), 'lukis-chat-'));
  const browser = await chromium.launch();
  let server;
  try {
    const page = await browser.newPage({ viewport: { width: 1360, height: 880 } });
    page.setDefaultTimeout(18000);
    const errors = [];
    const jobs = [];
    page.on('request', request => {
      if (request.url().endsWith('/api/director')) jobs.push(request.postDataJSON().op);
    });
    page.on('pageerror', (e) => errors.push(e.message));
    const [screen, mark] = (
      await page.evaluate(() => {
        const image = (w, h, fill, format = 'png') => {
          const c = document.createElement('canvas');
          c.width = w;
          c.height = h;
          const g = c.getContext('2d');
          g.fillStyle = fill;
          g.fillRect(0, 0, w, h);
          return c.toDataURL('image/' + format).split(',')[1];
        };
        return [
          image(420, 300, '#778899', 'jpeg'),
          image(210, 290, '#ab3210'),
        ];
      })
    ).map((s) => Buffer.from(s, 'base64'));
    let views = 0;
    const calls = [];
    server = serveDirector({
      port,
      editor: resolve('dist/Lukis.html'),
      // Even an old companion configuration may not activate an image worker.
      hostDir: folder,
      imageKey: 'unused-test-key',
      inspect: async (_, url) => {
        views++;
        return {
          url,
          frames: [{ bytes: screen }, { bytes: screen }],
          candidates: [{ label: 'Example logo', url: url + 'logo.png', bytes: mark, score: 88 }],
        };
      },
      requestModel: async ({ node, message, images }) => {
        calls.push([node, message, images.length]);
        const reply = 'Checked';
        if (calls.length === 1) return { action: 'ask', reply: 'Which format?' };
        if (calls.length === 2)
          return {
            reply,
            action: 'create',
            matchesBrand: true,
            plan: { theme: 'landscape', seed: 121, light: 'day' },
            brief: {
              title: 'Example',
              subtitle: 'GROW A CITY',
              cta: 'example.com',
              context: 'A river through a city.',
              style: 'Sunrise',
            },
          };
        if (node === 'review') return { reply, action: 'layout', layout: 1 };
        if (node === 'art') return { reply, action: 'art', artDirection: 'Moonlight', plan: { theme: 'landscape', seed: 121, light: 'blue' } };
        if (node === 'type') return { reply, action: 'type', scale: 1.3 };
        throw Error('Unexpected turn.');
      },
    });
    await once(server, 'listening');
    const origin = 'http://127.0.0.1:' + port;
    await page.goto(origin + '/editor#director');
    const click = (selector) => page.click(selector);
    const ask = async (message) => {
      await page.fill('#dirInput', message);
      await click('#dirSend');
    };
    const version = async (n) => {
      const selector = '[data-version="' + n + '"][aria-pressed="true"]';
      await page.waitForSelector(selector + ', #dirRender:enabled, #dirError');
      if (await page.isVisible('#dirRender:enabled')) await click('#dirRender');
      await page.waitForSelector('[data-version="' + n + '"][aria-pressed="true"], #dirError');
      assert.equal((await page.locator('#dirError').allTextContents()).join(''), '');
      return page.evaluate(() =>
        directorSession.graph.get().payload.scene.layers.map((l) => (l.kind === 'image' ? l.text : l.px)),
      );
    };
    await click('#dirConnect');
    await ask('example.com');
    await page.getByText('Which format?').waitFor();
    await ask('Portrait');
    const one = await version(1);
    assert.equal(views, 1);
    assert.deepEqual(calls.slice(0, 2), [
      ['product', 'example.com', 3],
      ['product', 'Portrait', 3],
    ]);
    assert.equal(calls[2][0], 'review');
    await click('[data-node=art]');
    await ask('Night please');
    const two = await version(2);
    assert.ok(one[0] !== two[0]);
    assert.ok(JSON.stringify(one.slice(1)) === JSON.stringify(two.slice(1)));
    await click('[data-node=type]');
    await ask('Larger');
    const three = await version(3);
    assert.ok(two[0] === three[0] && two[1] === three[1] && two[3] < three[3]);
    assert.deepEqual(readdirSync(folder), []);
    assert(!jobs.includes('art'));
    assert.equal(await page.evaluate(() => directorSession.graph.get().payload.method), 'Lukis');
    assert.deepEqual(calls.slice(3), [
      ['art', 'Night please', 1],
      ['type', 'Larger', 1],
    ]);
    await click('[data-version="1"]');
    assert.ok(JSON.stringify(one) === JSON.stringify(await version(1)));
    const closed = page.waitForResponse(
      (r) => r.url() === origin + '/api/director' && r.request().postDataJSON().op === 'close',
    );
    await click('#close');
    assert.equal((await closed).status(), 200);
    assert.deepEqual(errors, []);
    console.log('Passed URL, one clarification, review, art branch, type reuse, restore and disconnect.');
  } finally {
    await browser.close();
    server?.closeAllConnections();
    server?.close();
    rmSync(folder, { recursive: true, force: true });
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
