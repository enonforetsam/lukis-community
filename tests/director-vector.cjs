// Browser renderer fallback through a real editor and loopback companion.
// No image worker, credentials, paid image API or external website.
'use strict';
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { readFileSync } = require('node:fs');
const net = require('node:net');
const { resolve } = require('node:path');
const { chromium } = require('playwright');
const { serveDirector } = require('../tools/serve-director.cjs');

const plan = {
  theme: 'still',
  subject: 'coffee',
  light: 'day',
  focal: 'left',
  seed: 217,
  accent: '#ad573e',
};
const brief = {
  title: 'Example',
  subtitle: 'FRESHLY BREWED',
  cta: 'example.com',
  context: 'A coffee cup at a neighbourhood coffee shop.',
  style: 'Daylight on a ceramic cup.',
};

async function referenceFiles(page) {
  const files = await page.evaluate(() => {
    function paint(w, h, colour, type) {
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = colour;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#ffeab8';
      ctx.beginPath();
      ctx.arc(w * 0.5, h * 0.5, w * 0.22, 0, Math.PI * 2);
      ctx.fill();
      return canvas.toDataURL('image/' + type).split(',')[1];
    }
    return [
      paint(960, 640, '#502f22', 'jpeg'),
      paint(960, 640, '#846141', 'jpeg'),
      paint(210, 290, '#ad573e', 'png'),
    ];
  });
  return files.map((file) => Buffer.from(file, 'base64'));
}

(async () => {
  const probe = net.createServer().listen(0, '127.0.0.1');
  await once(probe, 'listening');
  const port = probe.address().port;
  await new Promise((done) => probe.close(done));
  const origin = 'http://127.0.0.1:' + port;
  const browser = await chromium.launch();
  let server;
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 960 }, reducedMotion: 'reduce' });
    page.setDefaultTimeout(18000);
    const errors = [];
    const calls = [];
    const views = [];
    const requests = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.route('**/*', (route) => {
      const req = route.request();
      const target = new URL(req.url());
      if (/^https?:$/.test(target.protocol) && target.origin !== origin) {
        errors.push('Unexpected network request to ' + target.origin);
        return route.abort();
      }
      if (target.pathname === '/api/director' && req.method() === 'POST') {
        requests.push(req.postDataJSON().op);
      }
      return route.continue();
    });
    const [first, second, mark] = await referenceFiles(page);
    server = serveDirector({
      port,
      editor: resolve('dist/Lukis.html'),
      inspect: async (_, url) => {
        views.push(url);
        return {
          url,
          frames: [{ bytes: first }, { bytes: second }],
          candidates: [{ label: 'Example logo', url: url + 'logo.png', bytes: mark, score: 88 }],
        };
      },
      requestModel: async ({ node, message, images }) => {
        calls.push([node, message, images.length]);
        const reply = 'Reviewed.';
        if (node === 'product') return { reply, action: 'create', matchesBrand: true, brief, plan };
        if (node === 'review') return { reply, action: 'layout', layout: 1 };
        if (node === 'art')
          return {
            reply,
            action: 'art',
            artDirection: 'Blue hour on the same cup.',
            plan: { ...plan, light: 'blue' },
          };
        if (node === 'type') return { reply, action: 'type', scale: 1.3 };
        throw Error('Unexpected model turn.');
      },
    });
    await once(server, 'listening');
    await page.goto(origin + '/editor#director');
    await page.waitForSelector('#dirConnect');
    const before = await page.evaluate(() => serializeProject());
    const unchanged = () => page.evaluate((saved) => serializeProject() === saved, before);
    async function version(n) {
      const selected = '[data-version="' + n + '"][aria-pressed="true"]';
      await page.waitForSelector(selected + ',#dirRender:enabled,#dirError');
      if (await page.locator('#dirRender:enabled').isVisible()) await page.click('#dirRender');
      await page.waitForSelector(selected + ',#dirError');
      assert.equal((await page.locator('#dirError').allTextContents()).join(''), '');
      assert(await unchanged(), 'Unapproved preview changed the document.');
      return page.evaluate(async () => {
        const { plan, scene, issues, proof, art, logo } = directorSession.graph.get().payload;
        const img = document.querySelector('.dirPicture img');
        await img.decode();
        const layers = scene.layers;
        return {
          plan,
          issues,
          proofVisible: img.src === proof && img.naturalWidth > 0,
          layerCount: layers.length,
          isolated: layers[0].text === art && art !== logo && layers[1].text === logo,
          text: [layers[3].text, layers[6].text],
          sizes: [layers[3].px, layers[6].px],
        };
      });
    }
    async function ask(message, n) {
      await page.fill('#dirInput', message);
      await page.click('#dirSend');
      return version(n);
    }
    await page.click('#dirConnect');
    const day = await ask('example.com', 1);
    assert.deepEqual(views, ['https://example.com/']);
    assert.deepEqual(calls[0], ['product', 'example.com', 3]);
    assert.equal(day.layerCount, 7);
    assert(day.isolated && day.proofVisible, 'Missing artwork, logo or rendered proof.');
    assert.deepEqual(day.text, [brief.subtitle, brief.cta]);
    assert.deepEqual(day.issues, []);
    for (const key of ['theme', 'subject', 'light', 'focal', 'seed']) assert.equal(day.plan[key], plan[key]);
    assert.equal(day.plan.accent.toLowerCase(), plan.accent);
    const [file] = await Promise.all([page.waitForEvent('download'), page.click('#dirSave')]);
    const saved = JSON.parse(readFileSync(await file.path(), 'utf8'));
    assert(
      await page.evaluate((project) => {
        validate(project);
        return (
          JSON.stringify(project.scenes[project.focus].layers) ===
          JSON.stringify(directorSession.graph.get().payload.scene.layers)
        );
      }, saved),
      'Saved layers differ from the preview.',
    );

    await page.click('[data-node=art]');
    const blue = await ask('Change only the lighting to blue hour.', 2);
    assert.deepEqual(blue.plan, { ...day.plan, light: 'blue' });
    assert.deepEqual(blue.issues, []);
    assert(
      await page.evaluate(() => {
        const graph = directorSession.graph;
        const a = graph.get(1).payload,
          b = graph.get(2).payload;
        return (
          a.art !== b.art &&
          a.proof !== b.proof &&
          a.scene.layers[0].text !== b.scene.layers[0].text &&
          JSON.stringify(a.scene.layers.slice(1)) === JSON.stringify(b.scene.layers.slice(1))
        );
      }),
      'Blue hour should change just the illustration.',
    );

    await page.click('[data-node=type]');
    const larger = await ask('Increase the type to 130%.', 3);
    assert.deepEqual(
      larger.sizes,
      blue.sizes.map((px) => Math.round(px * 1.3)),
    );
    assert.deepEqual(larger.text, day.text);
    assert.deepEqual(larger.plan, blue.plan);
    assert(
      await page.evaluate(() => {
        const graph = directorSession.graph;
        const a = graph.get(2).payload,
          b = graph.get(3).payload;
        return (
          a.proof !== b.proof &&
          JSON.stringify(a.scene.layers.slice(0, 2)) === JSON.stringify(b.scene.layers.slice(0, 2))
        );
      }),
      'Typography changed the logo or rendered artwork.',
    );
    assert(!requests.includes('art'), 'Built-in renderer used an image provider.');
    assert.deepEqual(
      calls.filter((c) => c[0] !== 'review').map((c) => c[0]),
      ['product', 'art', 'type'],
    );

    await page.click('[data-version="1"]');
    assert.deepEqual(await version(1), day);
    assert(
      await page.evaluate(
        (project) =>
          JSON.stringify(project.scenes[project.focus].layers) ===
          JSON.stringify(directorSession.graph.get().payload.scene.layers),
        saved,
      ),
      'V1 changed after restoration.',
    );
    await page.click('[data-version="3"]');
    await version(3);
    const expected = await page.evaluate(() =>
      JSON.stringify(directorSession.graph.get().payload.scene.layers),
    );
    await page.click('#dirApply');
    await page.waitForSelector('#modal', { state: 'hidden' });
    assert(
      await page.evaluate((layers) => JSON.stringify(design().layers) === layers, expected),
      'Wrong board applied.',
    );
    await page.click('#undo');
    assert(await unchanged(), 'Undo did not restore the document.');
    assert.deepEqual(errors, []);
    console.log('Passed provider-free rendering, save, blue-hour branch, 130% type, restore, add and undo.');
  } finally {
    await browser.close();
    server?.closeAllConnections();
    server?.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
