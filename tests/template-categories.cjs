// Run against dist/Lukis.html or pass the URL of a hosted editor.
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
const app = process.argv[2] || pathToFileURL('dist/Lukis.html').href;

async function check(browser, width, height, language) {
  const touch = width <= 980;
  const page = await browser.newPage({
    viewport: { width, height }, isMobile: touch, hasTouch: touch, reducedMotion: 'reduce',
  });
  try {
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.setDefaultTimeout(15000);
    await page.addInitScript(l => localStorage.setItem('lukis.uiLanguage', l), language);
    await page.goto(app);
    await page.waitForSelector('#poster svg');
    const activate = locator => touch ? locator.tap() : locator.click();
    if (touch) await page.tap('#openLeft');
    const menu = page.locator('#cats');
    const clear = page.locator('#clearCategory');
    const search = page.locator('#query');
    const ms = language === 'ms';
    await menu.waitFor();
    await page.waitForSelector('#tiles .template img[src]');
    const labels = () => menu.locator('option:checked').textContent();
    assert.equal(await labels(), ms ? 'Semua kategori' : 'All categories');
    assert.equal(await menu.getAttribute('aria-label'), ms ? 'Kategori templat' : 'Template categories');
    assert(await clear.isHidden());
    const layout = await page.evaluate(() => {
      const box = id => document.getElementById(id).getBoundingClientRect();
      const tiles = box('tiles'), filter = box('cats');
      return { row: filter.height, space: tiles.height, offset: tiles.top - box('query').bottom };
    });
    assert(layout.row >= (touch ? 44 : 32) && layout.offset <= 80, JSON.stringify(layout));
    if (height < 400) assert(layout.space >= 120, JSON.stringify(layout));

    const library = await page.evaluate(() => TEMPLATES.map(t => [t.category, t.id]));
    const categories = [...new Set(library.map(([category]) => category))];
    const values = await menu.locator('option').evaluateAll(nodes => nodes.map(node => node.value));
    assert.deepEqual(values.slice().sort(), ['All', ...categories].sort());
    if (!touch) {
      for (const category of categories) {
        await menu.selectOption(category);
        const shown = await page.locator('#tiles [data-template]').evaluateAll(cards => cards.map(c => c.dataset.template));
        assert.deepEqual(shown, library.filter(([key]) => key === category).map(([, id]) => id));
      }
      await activate(clear);
      await menu.press('Enter');
      await page.keyboard.press('End');
      await page.keyboard.press('Escape');
      assert.equal(await menu.inputValue(), 'All');
      assert(await menu.evaluate(el => document.activeElement === el));
    }
    await activate(menu);
    const list = page.getByRole('listbox');
    const last = list.getByRole('option', { name: 'Google Business', exact: true });
    await activate(last);
    assert.equal(await menu.inputValue(), 'Google Business');
    assert(await list.isHidden());
    if (touch) assert((await clear.boundingBox()).width >= 44);
    await activate(clear);
    await search.fill('roti');
    await page.waitForSelector('#tiles [data-template="roti-sabtu"]');
    await activate(menu);
    await activate(list.getByRole('option', { name: ms ? 'Makanan' : 'Food', exact: true }));
    assert.equal(await menu.inputValue(), 'Food');
    if (!touch) {
      await page.click('#uiLanguage');
      await page.click(ms ? '[data-ui-language=en]' : '[data-ui-language=ms]');
      assert.equal(await labels(), ms ? 'Food' : 'Makanan');
      assert.equal(await menu.inputValue(), 'Food');
    }
    await activate(clear);
    assert.equal(await menu.inputValue(), 'All');
    assert.equal(await search.inputValue(), 'roti');
    assert(await clear.isHidden());
    assert(await page.locator('#tiles [data-template="roti-sabtu"]').isVisible());
    assert.deepEqual(errors, []);
    console.log('PASS', width, height, language, categories.length, 'categories, result space', Math.round(layout.space));
  } finally {
    await page.close();
  }
}

(async () => {
  const browser = await chromium.launch();
  try {
    for (const [w, h, lang] of [[1440, 900, 'ms'], [1024, 768, 'en'], [390, 844, 'ms'], [320, 568, 'en'], [568, 320, 'ms']])
      await check(browser, w, h, lang);
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
