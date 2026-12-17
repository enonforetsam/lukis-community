// Exercise the standalone editor. No companion, API traffic or external artwork.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { pathToFileURL } = require('node:url');

(async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 960 },
      reducedMotion: 'reduce',
      offline: true,
    });
    const errors = [];
    page.on('request', r => { if (/^https?:/.test(r.url())) errors.push(r.url()); });
    page.on('pageerror', e => errors.push(e.message));
    page.setDefaultTimeout(8000);
    await page.goto(pathToFileURL(resolve('dist/Lukis.html')).href);
    await page.waitForSelector('#poster svg');
    const original = await page.evaluate(async () => {
      if (modal.open) closeDialog();
      addBoard('blank', 'Proofs', 'portrait');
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
      const logo = { id: 'umark', name: 'Logo', kind: 'logo', value: {
        ...image(308, 428, '#F66D33'), width: 308, height: 428,
      } };
      const brief = {
        title: 'Highlands', context: 'A hilltop village above a valley.',
        subtitle: 'FROM HILLSIDE TO CITYSCAPE', cta: 'highlands.app',
      };
      const plan = await studioCampaignPlan({
        logo, brief, source: design(), upload: image(1080, 1350, '#FFF4E2'),
      });
      plan.apply([0]);
      validate(doc);
      return { project: serializeProject(), layers: design().layers, count: doc.boards.length };
    });

    const click = selector => page.locator(selector).click();
    const version = async id => {
      await page.locator('#dirWorking').waitFor({ state: 'hidden' });
      assert.equal((await page.locator('#dirError').allTextContents()).join(''), '');
      assert.equal(await page.locator('#dirVersions [aria-pressed=true]').textContent(), 'V' + id);
      return page.locator('.dirPicture img').evaluate(async img => {
        await img.decode();
        return img.src;
      });
    };
    await click('#commands');
    await page.fill('#findAction', 'Art Director');
    await click('#result0');
    assert.equal(await page.locator('#dirGraph [data-node]').count(), 8);
    await click('#dirPage');
    const first = await version(1);
    await click('[data-node=type]');
    await click('#dirLock');
    assert.equal(await page.textContent('#dirLock'), 'Unlock');
    await click('#dirScale2');
    assert.match(await page.textContent('#dirError'), /Unlock Typography/);
    assert.equal(await page.locator('#dirVersions button').count(), 1);
    await click('#dirLock');
    await click('#dirScale2');
    const larger = await version(2);
    assert.ok(larger !== first, 'Typography must change the rendered preview');

    // Branch from the original. The later version must still restore independently.
    await click('[data-version="1"]');
    assert.ok(await version(1) === first, 'Original preview changed');
    await click('[data-node=brief]');
    await page.fill('#dirHeadline', 'DARI BUKIT KE KOTA');
    await page.fill('#dirAction', 'Jom cuba');
    await click('#dirCopy');
    assert.ok(await version(3) !== first, 'Copy must change the rendered preview');
    assert.match(await page.getAttribute('[data-version="3"]', 'title'), /From V1/);
    await click('[data-version="2"]');
    assert.ok(await version(2) === larger, 'Restoring the type change failed');
    assert.equal(await page.inputValue('#dirAction'), original.layers[6].text);

    const [file] = await Promise.all([page.waitForEvent('download'), click('#dirSave')]);
    assert.equal(file.suggestedFilename(), 'Lukis-V2.lukis');
    const saved = JSON.parse(readFileSync(await file.path(), 'utf8'));
    await page.evaluate(project => { validate(project); }, saved);
    const savedLayers = saved.scenes[saved.focus].layers;
    assert.equal(savedLayers.length, 7);
    assert.equal(savedLayers[3].px, 52);
    assert.equal(savedLayers[6].px, 57);
    assert.deepEqual(savedLayers.slice(0, 2), original.layers.slice(0, 2));
    const unchanged = () => page.evaluate(project => serializeProject() === project, original.project);
    assert.ok(await unchanged(), 'Preview or save changed the project');

    await click('#dirApply');
    await page.locator('#modal').waitFor({ state: 'hidden' });
    const applied = await page.evaluate(() => {
      validate(doc);
      return { count: doc.boards.length, layers: design().layers };
    });
    assert.equal(applied.count, original.count + 1);
    assert.deepEqual(applied.layers, savedLayers);
    await click('#undo');
    assert.ok(await unchanged(), 'Undo failed to restore original boards');
    assert.deepEqual(errors, []);
    console.log('Art Director UI passed offline. Lock, scale, branch, restore, save, add and undo.');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
