// Uses the editor's actual renderer and campaign compositor, no outside artwork.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { resolve } = require('node:path');
const { pathToFileURL } = require('node:url');

(async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('request', (r) => { if (/^https?:/.test(r.url())) errors.push(r.url()); });
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(pathToFileURL(resolve('dist/Lukis.html')).href);
    await page.waitForSelector('#poster svg');
    if (await page.evaluate(() => typeof directorRevise !== 'function'))
      await page.addScriptTag({ path: resolve('web/director-edit.js') });
    const result = await page.evaluate(async () => {
      addBoard('blank', 'Proofs', 'portrait');
      const before = serializeProject();
      const check = (ok, message) => { if (!ok) throw Error(message); };
      let refusals = 0;
      const rejects = async (fn, pattern) => {
        try { await fn(); } catch (e) {
          check(pattern.test(e.message), e.message);
          refusals++;
          return;
        }
        throw Error('Expected rejection ' + pattern);
      };
      function image(w, h, colour) {
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const ctx = c.getContext('2d');
        ctx.fillStyle = colour;
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#191102';
        ctx.fillRect(0, h * 0.72, w, h * 0.28);
        return shape('image', c.toDataURL(), '#000000', 0, 0, w, h);
      }
      const mark = image(308, 428, '#F66D33');
      const logo = { id: 'umark', name: 'Logo', kind: 'logo', value: {
        ...mark, width: mark.w, height: mark.h,
      } };
      const brief = {
        title: 'Highlands', context: 'A hilltop village above a valley.',
        subtitle: 'FROM HILLSIDE TO CITYSCAPE', cta: 'highlands.app',
      };
      const larger = { action: 'type', scale: 1.3 };
      const output = [];
      let example, version;
      for (const size of ['portrait', 'square', 'story']) {
        const plan = await studioCampaignPlan({
          logo, brief, source: { ...design(), size }, upload: image(1080, SIZES[size], '#FFF4E2'),
        });
        const scene = plan.items[0].scene;
        const snapshot = JSON.stringify(scene);
        const { scene: scaled } = await directorRevise(scene, larger);
        const { layers } = scaled;
        check(layers.length === 7, 'Expected seven editable layers');
        check(sameValues(layers.slice(0, 2), scene.layers.slice(0, 2)), 'Artwork or wordmark changed');
        check(layers[0] !== scene.layers[0], 'Mutable artwork reference reused');
        check([2, 3, 4, 5, 6].every((i) => layers[i].w > scene.layers[i].w), 'Plate or text failed to grow');
        check(layers[3].px === 52 && layers[6].px === 57, 'Expected scaled text');
        check(layers[2].y === scene.layers[2].y, 'Caption collided with logo');
        check(layers[4].y + layers[4].h === scene.layers[4].y + scene.layers[4].h, 'Shadow moved past inset');
        if (size === 'story') check(layers.every((l, i) => !i || (l.y >= 240 && l.y + l.h <= 1600)), 'Unsafe Story crop');
        const { scene: translated } = await directorRevise(scaled, {
          action: 'copy', brief: { subtitle: 'DARI BUKIT KE KOTA', cta: 'Jom cuba' },
        });
        check(translated.layers[3].text === 'DARI BUKIT KE KOTA', 'Caption missing');
        check(translated.layers[6].text === 'Jom cuba' && translated.cta === 'Jom cuba', 'Action missing');
        check(translated.layers[3].px === 52, 'Copy reverted the size');
        check(sameValues(translated.layers.slice(0, 2), layers.slice(0, 2)), 'Copy changed artwork');
        check(JSON.stringify(scene) === snapshot && serializeProject() === before, 'Original mutated');
        if (size === 'portrait') { example = scene; version = scaled; }
        output.push(size);
      }
      const headline = { ...shape('text', 'TRAIL', '#000000', 50, 250, 980, 220), role: 'title' };
      const plain = await directorRevise({ ...design(), layers: [headline] }, larger);
      check(plain.scene.layers[0].px === 117 && headline.px === 90, 'Typed title failed');
      for (const scale of [0.79, NaN, 1.46, '1.3'])
        await rejects(() => directorRevise(example, { action: 'type', scale }), /80%/);
      for (const subtitle of ['', 'x'.repeat(65), 'a\nb'])
        await rejects(() => directorRevise(example, { action: 'copy', brief: { subtitle } }), /single line/);
      const locked = copyScene(example);
      locked.layers[4].locked = true;
      await rejects(() => directorRevise(locked, larger), /Unlock/);
      const stale = copyScene(example);
      const request = directorRevise(stale, larger);
      stale.layers[0].x++;
      await rejects(() => request, /source changed/);
      const lowContrast = copyScene(example);
      lowContrast.layers[3].fill = lowContrast.layers[2].fill;
      await rejects(() => directorRevise(lowContrast, larger), /contrast/);
      const pending = studioPlan([await studioItem({ scene: version, name: 'Type revision' }, false)],
        { current: studioGuard() });
      pending.apply([0]);
      check(row().independent && design().layers[3].px === 52, 'Insertion failed');
      validate(doc);
      await rejects(() => pending.apply([0]), /changed/);
      $('undo').click();
      check(serializeProject() === before, 'Undo failed');
      return { formats: output, refusals };
    });
    assert.deepEqual(errors, []);
    console.log('Editable branches, original artwork, copy, proof, insertion and undo passed', result);
  } finally { await browser.close(); }
})().catch((e) => { console.error(e); process.exitCode = 1; });
