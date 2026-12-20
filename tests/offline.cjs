// Run after python3 site/publish.py: node tests/offline.cjs
// Checks the installable, offline editor served from dist/public, and that the portable file stays plain.
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');

const root = path.resolve('dist/public');
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.wasm': 'application/wasm',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.bin': 'application/octet-stream',
  '.webmanifest': 'application/manifest+json',
};
const editorBytes = fs.readFileSync(path.join(root, 'editor.html'));
const version = crypto.createHash('sha256').update(editorBytes).digest('hex').slice(0, 16);
const newVersion = 'beefbeefbeefbeef';
const worker = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
assert(worker.includes("'" + version + "'"), 'sw.js carries the editor hash');
assert(!worker.includes('__VERSION__') && !worker.includes('__INTEGRITY__'));
const updatedWorker = worker.replace("'" + version + "'", "'" + newVersion + "'");
assert.notEqual(updatedWorker, worker);
let serveUpdate = false;
const server = http.createServer((req, res) => {
  const p = decodeURIComponent(new URL(req.url, 'http://127.0.0.1/').pathname);
  let file;
  if (p === '/sw.js') {
    res.writeHead(200, { 'Content-Type': types['.js'], 'Cache-Control': 'no-cache' });
    return res.end(serveUpdate ? updatedWorker : worker);
  }
  if (p === '/editor') file = 'editor.html';
  else if (p === '/') file = 'index.html';
  else file = p.slice(1);
  const full = path.resolve(root, file);
  if (!full.startsWith(root + path.sep) || !fs.existsSync(full) || !fs.statSync(full).isFile()) {
    res.writeHead(404);
    return res.end();
  }
  res.writeHead(200, {
    'Content-Type': types[path.extname(full)] || 'application/octet-stream',
    'Cache-Control': 'no-cache',
  });
  fs.createReadStream(full).pipe(res);
});
const png = (buf) => {
  assert.equal(buf.subarray(1, 4).toString(), 'PNG');
  return [buf.readUInt32BE(16), buf.readUInt32BE(20)];
};
const booted = (page) => page.waitForFunction(() => !document.getElementById('boot'), null, { timeout: 30000 });

(async () => {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const origin = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch();
  const errors = [];
  const step = (name) => console.log('ok - ' + name);
  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
    const page = await context.newPage();
    page.setDefaultTimeout(20000);
    page.on('pageerror', (e) => errors.push(String(e)));
    assert.equal((await page.goto(origin + '/editor')).status(), 200);
    await booted(page);
    await page.evaluate(() => navigator.serviceWorker.ready);
    if (!(await page.evaluate(() => !!navigator.serviceWorker.controller))) {
      await page.reload();
      await booted(page);
    }
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    step('service worker ready and controlling');

    const cached = await page.evaluate(async () => ({
      keys: await caches.keys(),
      has: !!(await (await caches.open((await caches.keys()).find((k) => k.startsWith('lukis-editor-')))).match('/editor')),
    }));
    assert.deepEqual(cached.keys.filter((k) => k.startsWith('lukis-editor-')), ['lukis-editor-' + version]);
    assert(cached.has, 'editor cached under /editor');
    step('editor cache lukis-editor-' + version);

    const cdp = await context.newCDPSession(page);
    const { installabilityErrors } = await cdp.send('Page.getInstallabilityErrors');
    assert.deepEqual(installabilityErrors, []);
    step('installable (no installability errors)');

    const manifest = await page.evaluate(async () =>
      (await fetch(document.querySelector('link[rel="manifest"]').href)).json(),
    );
    assert.equal(manifest.id, '/editor');
    assert.equal(manifest.name, 'Lukis');
    assert.equal(manifest.short_name, 'Lukis');
    assert.equal(manifest.start_url, '/editor');
    assert.equal(manifest.scope, '/editor');
    assert.equal(manifest.display, 'standalone');
    assert.equal(manifest.background_color, '#11248b');
    assert.equal(manifest.theme_color, '#11145e');
    assert.deepEqual(manifest.launch_handler, { client_mode: 'focus-existing' });
    assert.deepEqual(manifest.file_handlers, [
      { action: '/editor', accept: { 'application/x-lukis': ['.lukis'] } },
    ]);
    assert.deepEqual(manifest.categories, ['design', 'graphics', 'productivity']);
    const want = [[192, 'any'], [512, 'any'], [512, 'maskable']];
    assert.equal(manifest.icons.length, 3);
    for (const [i, [size, purpose]] of want.entries()) {
      const icon = manifest.icons[i];
      assert.equal(icon.sizes, size + 'x' + size);
      assert.equal(icon.purpose, purpose);
      assert.equal(icon.type, 'image/png');
      const res = await context.request.get(origin + icon.src);
      assert.equal(res.status(), 200);
      assert.deepEqual(png(await res.body()), [size, size]);
    }
    assert.equal(await page.locator('meta[name="theme-color"]').getAttribute('content'), '#11145e');
    assert.equal(await page.locator('link[rel="apple-touch-icon"]').count(), 1);
    step('manifest fields and icon sizes');

    // Background removal files are kept after first use. Skip the 44 MB models here.
    const hit = await page.evaluate(async () => {
      const r = await fetch('/cutout-v1/worker.js');
      return [r.status, (await (await caches.open('lukis-cutout-v1')).keys()).map((k) => new URL(k.url).pathname)];
    });
    assert.equal(hit[0], 200);
    assert.deepEqual(hit[1], ['/cutout-v1/worker.js']);
    step('cutout worker cached');

    // Offline: the editor starts from the saved copy.
    await context.setOffline(true);
    await page.reload();
    await booted(page);
    await page.waitForSelector('#netStatus', { state: 'visible' });
    assert.match(await page.locator('#netStatus').getAttribute('title'), /No internet/);
    const offlineFetch = await page.evaluate(async () => (await fetch('/cutout-v1/worker.js')).status);
    assert.equal(offlineFetch, 200);
    await page.setViewportSize({ width: 375, height: 812 });
    const fit = await page.evaluate(() => {
      const h = document.querySelector('header');
      return [h.scrollWidth, h.clientWidth, document.documentElement.scrollWidth];
    });
    assert(fit[0] <= fit[1] && fit[2] <= 375, 'header fits at 375 px with the badge: ' + fit);
    const seen = await page.evaluate(() => {
      const r = document.getElementById('netStatus').getBoundingClientRect();
      const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      return [r.width > 0 && r.right <= 375, top?.id];
    });
    assert.deepEqual(seen, [true, 'netStatus'], 'badge is visible on a phone');
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.screenshot({ path: 'proof/offline-editor.png' }).catch(() => {});
    await context.setOffline(false);
    await page.waitForSelector('#netStatus', { state: 'hidden' });
    assert.deepEqual(errors, []);
    step('offline reload starts the editor; badge follows connection');

    // Install item.
    await page.click('#project');
    await page.click('#installApp');
    const dialogText = await page.locator('#modal').innerText();
    assert.match(dialogText, /Install Lukis/);
    assert.match(dialogText, /so it opens without internet/);
    assert.match(dialogText, /install icon at the right of the address bar/);
    assert.doesNotMatch(dialogText, /service worker|PWA|cache/i);
    await page.click('#installDone');
    assert.equal(await page.locator('#modal').evaluate((d) => d.open), false);
    step('Install Lukis app opens instructions');

    // Update: a worker with another version takes over and offers a restart.
    serveUpdate = true;
    await page.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update());
    await page.waitForSelector('#appUpdate');
    const chip = await page.locator('#appUpdate button').boundingBox();
    assert(chip.height >= 44 && chip.width >= 44, 'Restart tap target');
    assert.match(await page.locator('#appUpdate').innerText(), /Lukis has been updated\s*Restart/);
    await page.setViewportSize({ width: 375, height: 812 });
    const phone = await page.locator('#appUpdate').boundingBox();
    assert(phone.x >= 0 && phone.x + phone.width <= 375 && phone.y + phone.height <= 812 - 100, 'chip sits above the bottom bar');
    await page.setViewportSize({ width: 1280, height: 800 });
    // Restart must stay on this page if the write failed, even after the
    // queue empties. A later retry waits for the actual in-flight write.
    await page.evaluate(async () => {
      window.originalPut = Storage.prototype.setItem;
      Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); };
      edit(() => (doc.name = 'Unsaved draft'));
      await flushAutosave();
      Storage.prototype.setItem = window.originalPut;
    });
    await page.click('#appUpdate button');
    await page.waitForFunction(() => $('toast').textContent.includes('Restart paused'));
    assert.equal(await page.evaluate(() => doc.name), 'Unsaved draft');
    await page.evaluate(() => {
      const db = draftDB;
      const gate = new Promise((release) => { window.resumeWrite = release; });
      draftDB = async () => { await gate; return db(); };
      Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); };
      edit(() => (doc.name = 'Saved before restart'));
      Storage.prototype.setItem = window.originalPut;
    });
    await page.waitForFunction(() => draftWriting?.inline === null);
    await page.click('#appUpdate button');
    assert(await page.isDisabled('#appUpdate button'));
    await Promise.all([page.waitForNavigation(), page.evaluate(() => window.resumeWrite())]);
    await booted(page);
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    const after = await page.evaluate(async () => ({
      keys: (await caches.keys()).sort(),
      cutout: (await (await caches.open('lukis-cutout-v1')).keys()).map((k) => new URL(k.url).pathname),
      chip: !!document.getElementById('appUpdate'),
    }));
    assert.deepEqual(after.keys, ['lukis-cutout-v1', 'lukis-editor-' + newVersion]);
    assert.deepEqual(after.cutout, ['/cutout-v1/worker.js']);
    assert.equal(after.chip, false);
    assert.equal(await page.evaluate(() => doc.name), 'Saved before restart');
    assert.deepEqual(errors, []);
    step('update chip, restart, old cache removed, cutout cache kept');
    await context.close();

    // Portable file: no manifest, no install item.
    const local = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
    const file = await local.newPage();
    file.setDefaultTimeout(20000);
    file.on('pageerror', (e) => errors.push(String(e)));
    await file.goto(pathToFileURL(path.resolve('dist/Lukis.html')).href);
    await booted(file);
    assert.equal(await file.locator('link[rel="manifest"]').count(), 0);
    await file.click('#project');
    assert.equal(await file.locator('#installApp').count(), 0);
    assert(await file.locator('#saveAs').count());
    await file.click('#close');
    await local.setOffline(true);
    await file.waitForSelector('#netStatus', { state: 'visible' });
    await local.close();
    assert.deepEqual(errors, []);
    step('portable file has no manifest or install item');
    console.log('offline tests passed');
  } catch (e) {
    console.error(e);
    process.exitCode = 1;
  } finally {
    await browser.close();
    server.close();
  }
})();
