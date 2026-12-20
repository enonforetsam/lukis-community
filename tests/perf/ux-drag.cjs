const assert = require('node:assert/strict');
const { resolve } = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

function stats(samples) {
  const sorted = samples.slice().sort((a, b) => a - b);
  const percentile = (p) => +sorted[Math.ceil(p * sorted.length) - 1].toFixed(2);
  return { n: sorted.length, median_ms: percentile(0.5),
    ...(sorted.length < 20 ? { max_ms: sorted.at(-1) } : { p95_ms: percentile(0.95) }) };
}

async function measure(browser, file) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(pathToFileURL(resolve(file)).href);
  await page.waitForFunction(() => !document.querySelector('#boot') && document.querySelector('#poster svg'));
  await page.evaluate(() => {
    go('K17-ms-story');
    const scene = changeScene();
    const template = scene.layers.find((l) => l.id === 'art');
    scene.layers = Array.from({ length: 90 }, (_, i) => ({
      ...template,
      id: `dense-${i}`,
      kind: 'rect',
      text: '',
      x: 110 + (i % 10) * 88,
      y: 320 + Math.floor(i / 10) * 144,
      w: 68,
      h: 104,
      locked: false,
    }));
    pick('dense-44');
    window.dragTimes = { pointermove: [], pointerup: [] };
    for (const type of Object.keys(window.dragTimes)) {
      let start;
      window.addEventListener(type, () => (start = performance.now()), true);
      window.addEventListener(type, (e) => {
        if (type === 'pointerup' || e.buttons === 1)
          window.dragTimes[type].push(performance.now() - start);
      });
    }
  });
  const snapshot = () => page.evaluate(() => ({ scene: design(), depth: undo.length }));
  const moves = [], releases = [];
  for (let trial = 0; trial < 6; trial++) {
    await page.keyboard.press('Control+a');
    assert.equal(await page.locator('.target.selected').count(), 90);
    const before = await snapshot();
    const box = await page.locator('.target[data-id="dense-44"]').boundingBox();
    const x = box.x + box.width / 2, y = box.y + box.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 30, y + 24, { steps: 15 });
    await page.mouse.up();
    const after = await snapshot();
    assert.equal(after.depth, before.depth + 1);
    assert.equal(after.scene.layers.length, 90);
    const dx = after.scene.layers[0].x - before.scene.layers[0].x;
    const dy = after.scene.layers[0].y - before.scene.layers[0].y;
    assert.ok(dx > 0 && dy > 0);
    after.scene.layers.forEach((l, i) => {
      const old = before.scene.layers[i];
      assert.deepEqual([l.id, l.x, l.y, l.w, l.h], [old.id, old.x + dx, old.y + dy, old.w, old.h]);
    });
    await page.keyboard.press('Control+z');
    assert.deepEqual(await snapshot(), before, 'One undo must restore the entire scene');
    const times = await page.evaluate(() => ({
      moves: window.dragTimes.pointermove.splice(0),
      releases: window.dragTimes.pointerup.splice(0),
    }));
    assert.equal(times.moves.length, 15);
    assert.equal(times.releases.length, 1);
    if (trial > 0) {
      moves.push(...times.moves);
      releases.push(...times.releases);
    }
  }
  assert.deepEqual(errors, []);
  await page.close();
  return { file, layers: 90, synchronousMove: stats(moves), synchronousRelease: stats(releases) };
}

(async () => {
  const files = process.argv.slice(2);
  const browser = await chromium.launch();
  try {
    for (const file of files.length ? files : ['dist/Lukis.html'])
      console.log(JSON.stringify(await measure(browser, file)));
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
