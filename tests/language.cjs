// Run against the standalone app or a hosted editor. One fresh, isolated profile per case.
const { chromium } = require('playwright');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
const url = process.argv[2] || pathToFileURL('dist/Lukis.html').href;

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  async function open(phone, blocked = false) {
    const page = await browser.newPage({
      viewport: { width: phone ? 390 : 1440, height: phone ? 844 : 960 },
      hasTouch: phone, isMobile: phone, reducedMotion: 'reduce',
    });
    page.setDefaultTimeout(12000);
    page.on('pageerror', e => errors.push(e.message));
    if (blocked) await page.addInitScript(() => {
      const write = Storage.prototype.setItem;
      Storage.prototype.setItem = function (k, v) {
        if (k === 'lukis.uiLanguage') throw new DOMException('Disabled', 'SecurityError');
        return write.call(this, k, v);
      };
    });
    await page.goto(url);
    await page.waitForSelector('#poster svg');
    await page.waitForSelector('#uiLanguage .uiFlag svg');
    return page;
  }
  const check = async (p, code, artwork) => {
    const malay = code === 'ms';
    assert.equal(await p.getAttribute('html', 'lang'), code);
    assert.equal(await p.textContent('#uiLanguage b'), malay ? 'BM' : 'EN');
    assert.equal(await p.getAttribute('#uiLanguage', 'aria-expanded'), 'false');
    assert.equal(await p.getAttribute('[data-ui-language=' + code + ']', 'aria-checked'), 'true');
    assert.equal(await p.evaluate(() => lang), artwork);
    assert.equal((await p.textContent('#export')).trim(), malay ? 'Eksport' : 'Export');
  };
  // Compare inside the browser so that failures never dump a project's contents into CI logs.
  const remember = p => p.evaluate(() => {
    window.__languageSnapshot = () => JSON.stringify([
      serializeProject(), key(), selected, [...selection], undo, redo, exportFrame(design()).svg,
    ]);
    window.__languageBefore = window.__languageSnapshot();
  });
  const unchanged = async p => assert(await p.evaluate(() => window.__languageSnapshot() === window.__languageBefore),
    'Changing the interface modified the project, selection, history or exported SVG');
  try {
    const p = await open(false);
    await check(p, 'en', 'en');
    await p.fill('#prodName', 'Save');
    await p.press('#prodName', 'Enter');
    await p.fill('#price', '31.99');
    await p.press('#price', 'Enter');
    await p.waitForFunction(() => row().price_myr === '31.99' && row().name_en === 'Save');
    await remember(p);
    await p.focus('#uiLanguage');
    await p.keyboard.press('Enter');
    await p.keyboard.press('ArrowDown');
    await p.keyboard.press('Enter');
    await check(p, 'ms', 'en');
    assert.equal(await p.evaluate(() => document.activeElement.id), 'uiLanguage');
    assert.equal(await p.evaluate(() => localStorage.getItem('lukis.uiLanguage')), 'ms');
    assert.equal(await p.innerText('#campaignBody .artLanguage'), 'Bahasa karya');
    assert.equal(await p.inputValue('#prodName'), 'Save');
    assert.equal(await p.inputValue('#price'), '31.99');
    await unchanged(p);
    await p.click('#export');
    assert.equal(await p.innerText('#dialogTitle'), 'Eksport fail');
    await p.click('#close');
    await p.reload();
    await p.waitForSelector('#poster svg');
    await check(p, 'ms', 'en');
    await p.click('#ms');
    await check(p, 'ms', 'ms');
    await remember(p);
    await p.click('#uiLanguage');
    await p.click('[data-ui-language=en]');
    await check(p, 'en', 'ms');
    await unchanged(p);
    assert.equal(await p.innerText('#campaignBody .artLanguage'), 'Artwork language');
    await p.click('#rail-templates');
    assert.equal(await p.getAttribute('#query', 'placeholder'), 'Search templates');
    await p.click('#modes [data-mode=site]');
    await p.waitForSelector('#siteExport');
    await remember(p);
    await p.click('#uiLanguage');
    await p.click('[data-ui-language=ms]');
    assert.equal(await p.textContent('#siteExport'), 'Eksport ZIP');
    await unchanged(p);
    await p.click('#modes [data-mode=design]');
    await p.click('#uiLanguage');
    await p.click('[data-ui-language=en]');
    await check(p, 'en', 'ms');
    assert.equal(await p.textContent('#modes [data-mode=design]'), 'Design');
    await p.close();

    const phone = await open(true);
    await phone.tap('#uiLanguage');
    await phone.keyboard.press('Escape');
    await check(phone, 'en', 'en');
    await phone.tap('#uiLanguage');
    await phone.tap('[data-ui-language=ms]');
    await check(phone, 'ms', 'en');
    await phone.tap('#quickEdit');
    assert.equal(await phone.innerText('#quickSheet .artLanguage'), 'Bahasa karya');
    await phone.tap('#quickSheet [data-lang=ms]');
    await phone.tap('#quickDone');
    await check(phone, 'ms', 'ms');
    await phone.tap('#uiLanguage');
    await phone.tap('[data-ui-language=en]');
    await check(phone, 'en', 'ms');
    await phone.close();

    const noStorage = await open(false, true);
    await noStorage.click('#uiLanguage');
    await noStorage.click('[data-ui-language=ms]');
    await check(noStorage, 'ms', 'en');
    assert.deepEqual(errors, []);
    console.log('Language passed: keyboard, touch, reload, blocked preference, independent artwork and unchanged history/SVG.');
  } finally {
    await browser.close();
  }
})().catch(e => { console.error(e); process.exitCode = 1; });
