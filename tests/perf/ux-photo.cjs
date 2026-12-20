// node tests/perf/ux-photo.cjs [photo-id ...] — omit IDs for the full catalog.
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

async function fresh(browser, action) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 954 }, reducedMotion: 'reduce' });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('request', r => { if (/^https?:/.test(r.url())) errors.push(r.url()); });
  try {
    await page.goto(pathToFileURL('dist/Lukis.html').href);
    await page.waitForFunction(() => !document.querySelector('#boot') && document.querySelector('#poster svg'));
    await page.evaluate(() => document.querySelector('#rail-photos').click());
    await page.waitForSelector('[data-photo]');
    const result = await page.evaluate(action.fn, action.id);
    assert.deepEqual(errors, []);
    return result;
  } finally {
    await page.close();
  }
}

function measure(id) {
  const button = [...document.querySelectorAll('[data-photo]')].find(b => b.dataset.photo === id);
  const before = design().layers.length;
  return new Promise((resolve, reject) => {
    const poster = document.querySelector('#poster');
    const timer = setTimeout(() => reject(Error(`No painted image for ${id}`)), 15000);
    if (poster.querySelector('svg image')) throw Error('Expected a scene without photos');
    let preview_ms = null;
    function watchPreview() {
      const preview = document.querySelector('.pendingPhoto');
      const img = preview?.matches('img') ? preview : preview?.querySelector('img');
      if (!preview || (img && (!img.complete || !img.naturalWidth)) || !preview.getBoundingClientRect().width) {
        requestAnimationFrame(watchPreview);
        return;
      }
      // Commit can remove a one-frame preview before the next frame callback.
      requestAnimationFrame(() => { preview_ms = +(performance.now() - start).toFixed(2); });
    }
    const seen = new WeakSet();
    new MutationObserver(async () => {
      const target = poster.querySelector('svg image');
      if (!target || seen.has(target) || layer()?.photoId !== id || design().layers.length !== before + 1) return;
      seen.add(target);
      const inserted = performance.now();
      try {
        await target.decode();
        // Approximate first paint with the first frame boundary after a decoded frame.
        await new Promise(requestAnimationFrame);
        await new Promise(requestAnimationFrame);
        const painted = performance.now();
        if (!poster.contains(target) || !target.getBoundingClientRect().width) return;
        clearTimeout(timer);
        resolve({ dom_ms: +(inserted - start).toFixed(2), paint_ms: +(painted - start).toFixed(2), preview_ms });
      } catch (error) {
        if (poster.contains(target)) reject(error);
      }
    }).observe(poster, { childList: true, subtree: true });
    // Pointer entry and focus prewarm the library asset.
    const start = performance.now();
    button.click();
    requestAnimationFrame(watchPreview);
  });
}

function stats(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return {
    n: sorted.length,
    median_ms: +((sorted[mid] + sorted[Math.floor((sorted.length - 1) / 2)]) / 2).toFixed(2),
    p95_ms: sorted[Math.ceil(sorted.length * 0.95) - 1],
  };
}

(async () => {
  const browser = await chromium.launch();
  try {
    const catalog = await fresh(browser, { fn: () => PHOTOS.map(p => p.id) });
    const ids = process.argv.length > 2 ? process.argv.slice(2) : catalog;
    assert(ids.length && ids.every(id => catalog.includes(id)), 'Unknown or empty photo selection');
    const samples = [];
    for (let run = 1; run <= 3; run++) {
      for (const id of ids) {
        samples.push({ run, id, ...await fresh(browser, { fn: measure, id }) });
      }
    }
    const previews = samples.map(s => s.preview_ms).filter(Number.isFinite);
    console.log(JSON.stringify({ engine: browser.version(), dom: stats(samples.map(s => s.dom_ms)),
      paint: stats(samples.map(s => s.paint_ms)), preview: previews.length ? stats(previews) : { n: 0 }, samples }, null, 2));
  } finally {
    await browser.close();
  }
})();
