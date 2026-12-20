// Build the portable editor first. All checks use its embedded offline assets.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

const app = pathToFileURL(process.argv[2] || 'dist/Lukis.html').href;
const themes = ['volt', 'sorbet', 'ember', 'lukis', 'classic', 'clay', 'midnight', 'lagoon', 'plum',
  'terminal', 'broadsheet', 'billboard', 'arcade'];
// Full themes: the interface face, whether body text uses it, and the large corner radius.
const faces = {
  terminal: ['Lukis Mono', true, '0px'],
  broadsheet: ['Lukis Serif', false, '3px'],
  billboard: ['Lukis Condensed', false, '0px'],
  arcade: ['LukisHello', false, '18px'],
};
const errors = [];
const current = (p) => p.locator('html').getAttribute('data-theme');
const choice = (id) => '#themeChoices input[value="' + id + '"]';
async function snapshot(p) {
  return p.evaluate(async () => {
    const frame = exportFrame(design());
    const digest = async (bytes) =>
      Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)));
    return {
      project: await digest(enc.encode(serializeProject())),
      history: await digest(enc.encode(JSON.stringify([undo, redo]))),
      svg: await digest(await encodeFrame(frame, 'svg')),
      png: await digest(await encodeFrame(frame, 'png')),
    };
  });
}
async function shot(p, name) {
  await p.mouse.move(0, 0);
  assert(
    await p.evaluate(() =>
      [document.documentElement, ...document.querySelectorAll('dialog[open]')].every(
        (el) => el.scrollWidth <= el.clientWidth + 1,
      ),
    ),
    name + ' overflows',
  );
  await p.screenshot({ path: 'proof/themes/' + name + '.png', animations: 'disabled' });
}

(async () => {
  fs.mkdirSync('proof/themes', { recursive: true });
  const browser = await chromium.launch();
  async function open(phone = false, blocked = false) {
    const p = await browser.newPage({
      viewport: phone ? { width: 390, height: 844 } : { width: 1440, height: 900 },
      isMobile: phone,
      hasTouch: phone,
      reducedMotion: 'reduce',
    });
    p.setDefaultTimeout(8000);
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('request', (r) => {
      if (/^https?:/.test(r.url())) errors.push(r.url());
    });
    if (blocked)
      await p.addInitScript(() => {
        Object.defineProperty(window, 'localStorage', {
          get() {
            throw new DOMException('Storage blocked', 'SecurityError');
          },
        });
      });
    await p.goto(app);
    await p.waitForSelector('#poster svg');
    await p.evaluate(() => document.fonts.ready);
    assert.equal(await current(p), 'volt');
    return p;
  }
  try {
    const p = await open();
    await shot(p, 'volt-default');
    // Keep an actual edit in history to catch accidental history resets.
    await p.fill('#price', '6.50');
    await p.keyboard.press('Tab');
    assert(await p.isEnabled('#undo'));
    const before = await snapshot(p);
    await p.click('#editorThemes');
    await p.waitForSelector('#themeChoices');
    await shot(p, 'picker');
    assert.equal(await p.locator('#themeChoices input[type=radio]').count(), themes.length);
    assert(await p.isChecked(choice('volt')));
    await p.focus(choice('volt'));
    await p.keyboard.press('ArrowRight');
    assert.equal(await current(p), 'sorbet');
    await p.keyboard.press('Escape');
    assert(await p.isHidden('#modal'));

    await p.keyboard.press('Control+k');
    await p.fill('#findAction', 'dark mode');
    await p.keyboard.press('Enter');
    await p.waitForSelector('#themeChoices');
    const palettes = new Set();
    for (const id of themes) {
      if (!(await p.isVisible('#themeChoices'))) await p.click('#editorThemes');
      await p.locator('#themeChoices label:has(input[value="' + id + '"])').click();
      assert(await p.isChecked(choice(id)));
      assert.equal(await current(p), id);
      // Reduced motion changes the theme at once, without a bloom.
      assert(!(await p.evaluate(() => document.documentElement.hasAttribute('data-bloom'))));
      if (faces[id]) {
        const [family, body, radius] = faces[id];
        const type = await p.evaluate(async (family) => {
          await document.fonts.ready;
          return {
            loaded: [...document.fonts].some((f) => f.family.replace(/"/g, '') === family && f.status === 'loaded'),
            title: getComputedStyle($('dialogTitle')).fontFamily,
            body: getComputedStyle(document.body).fontFamily,
            radius: getComputedStyle(document.documentElement).getPropertyValue('--rr').trim(),
          };
        }, family);
        assert(type.loaded, family + ' did not load for ' + id);
        assert(type.title.replace(/"/g, '').startsWith(family), id + ' title uses ' + type.title);
        assert.equal(type.body.replace(/"/g, '').startsWith(family), body, id + ' body uses ' + type.body);
        assert.equal(type.radius, radius);
      }
      assert.equal(await p.evaluate(() => localStorage.getItem('lukis.theme')), id);
      palettes.add(
        await p.evaluate(() =>
          [document.body, $('desk'), $('export')]
            .map((el) => getComputedStyle(el).backgroundColor)
            .join('/'),
        ),
      );
      const lowContrast = await p.evaluate(() => {
        const style = getComputedStyle(document.body);
        const colour = (k) =>
          style
            .getPropertyValue('--' + k)
            .trim()
            .replace(/^#fff$/, '#ffffff');
        const failures = [];
        for (const fg of ['ink', 'muted', 'action', 'hover', 'good', 'bad', 'warning']) {
          for (const bg of ['paper', 'board', 'cool', 'soft']) {
            if (inspectionRatio(colour(fg), colour(bg)) < 4.5) failures.push([fg, bg]);
          }
        }
        if (colour('themeTop')) {
          for (const [fg, bg] of [
            ['ink', 'themeTop'], ['muted', 'themeTop'], ['brand-loop', 'themeTop'],
            ['action', 'themeTop'], ['good', 'themeTop'], ['bad', 'themeTop'],
            ['muted', 'themeRail'], ['action', 'themeRail'], ['spotInk', 'themeSpot'],
            ['toolIcon', 'dock'], ['activeToolIcon', 'toolbar'],
          ]) {
            if (inspectionRatio(colour(fg), colour(bg)) < 4.5) failures.push([fg, bg]);
          }
        }
        return failures;
      });
      assert.deepEqual(lowContrast, [], 'Low contrast in ' + id);
      await p.click('#themeDone');
      assert(await p.isHidden('#modal'));
      // Wider faces, Terminal's monospace in particular, must not clip labels.
      // Names that truncate by design (text-overflow: ellipsis, such as long
      // template titles) are not clipped labels.
      const clipped = await p.evaluate(() =>
        [...document.querySelectorAll('body *')]
          .filter((el) => el.checkVisibility() && el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1 &&
            getComputedStyle(el).textOverflow !== 'ellipsis' &&
            [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()))
          .map((el) => el.id || el.className || el.tagName),
      );
      assert.deepEqual(clipped, [], id + ' clips interface text');
      if (['classic', 'midnight', 'sorbet', 'ember', 'volt', ...Object.keys(faces)].includes(id)) await shot(p, id);
      assert.deepEqual(await snapshot(p), before, id + ' changed design, history or exports');
    }
    assert.equal(palettes.size, themes.length);
    await p.reload();
    await p.waitForSelector('#poster svg');
    assert.equal(await current(p), 'arcade');
    await p.evaluate(() => localStorage.setItem('lukis.theme', 'unknown'));
    await p.reload();
    await p.waitForSelector('#poster svg');
    assert.equal(await current(p), 'volt');
    await p.close();

    const phone = await open(true);
    await phone.tap('#project');
    await phone.tap('#phStudio');
    await phone.tap('#tool-themes');
    await shot(phone, 'phone-picker');
    await phone.setViewportSize({ width: 320, height: 568 });
    for (const id of ['volt', 'sorbet', 'ember']) {
      await phone.locator('#themeChoices label:has(input[value="' + id + '"])').tap();
      assert.equal(await current(phone), id);
      assert(await phone.locator('#themeChoices label').evaluateAll((labels) =>
        labels.every((el) => el.scrollWidth <= el.clientWidth + 1)
      ), 'Narrow theme label overflow');
    }
    await shot(phone, 'compact-picker');
    await phone.setViewportSize({ width: 390, height: 844 });
    await phone.locator('#themeChoices label:has(input[value="lagoon"])').tap();
    await phone.tap('#themeDone');
    assert.equal(await current(phone), 'lagoon');
    await shot(phone, 'phone-lagoon');
    await phone.close();

    // A laptop screen keeps Done in view without scrolling the dialog.
    const laptop = await open();
    await laptop.setViewportSize({ width: 1280, height: 800 });
    await laptop.click('#editorThemes');
    await laptop.waitForSelector('#themeChoices');
    assert(await laptop.evaluate(() => $('modal').scrollHeight <= $('modal').clientHeight + 1), 'Themes dialog scrolls at 1280x800');
    await shot(laptop, 'laptop-picker');
    await laptop.close();

    // With motion allowed, the new theme blooms out from the chosen miniature
    // and leaves no trace once it finishes.
    const moving = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    moving.on('pageerror', (e) => errors.push(e.message));
    await moving.goto(app);
    await moving.waitForSelector('#poster svg');
    await moving.click('#editorThemes');
    await moving.waitForSelector('#themeChoices');
    await moving.evaluate(() => {
      const start = document.startViewTransition.bind(document);
      document.startViewTransition = (update) => (window.lastBloom = start(update));
    });
    // phone-sheet.js keeps its viewport variables on <html>; the bloom must add nothing.
    const rootStyle = await moving.evaluate(() => document.documentElement.style.cssText);
    await moving.locator('#themeChoices label:has(input[value="arcade"])').click();
    assert(await moving.evaluate(() => document.documentElement.hasAttribute('data-bloom')));
    const bloom = await moving.evaluate(async () => {
      await lastBloom.ready;
      const run = document.documentElement
        .getAnimations({ subtree: true })
        .find((a) => a.effect.pseudoElement === '::view-transition-new(root)');
      run.pause();
      run.currentTime = 240;
      const box = document.querySelector('#themeChoices input[value="arcade"]').closest('label')
        .querySelector('.themePreview').getBoundingClientRect();
      const root = getComputedStyle(document.documentElement);
      return {
        frames: run.effect.getKeyframes().map((k) => k['--bloom']),
        x: parseFloat(root.getPropertyValue('--bloom-x')) - (box.left + box.width / 2),
        y: parseFloat(root.getPropertyValue('--bloom-y')) - (box.top + box.height / 2),
      };
    });
    assert.equal(bloom.frames[0], '0px');
    assert(parseFloat(bloom.frames[1]) > 900, 'Bloom stops short of the corners');
    assert(Math.abs(bloom.x) < 1 && Math.abs(bloom.y) < 1, 'Bloom starts away from the miniature');
    await moving.screenshot({ path: 'proof/themes/bloom.png' });
    await moving.evaluate(() => {
      document.documentElement.getAnimations({ subtree: true }).forEach((a) => a.play());
      return lastBloom.finished;
    });
    assert.equal(await current(moving), 'arcade');
    assert(await moving.evaluate((style) =>
      !document.documentElement.hasAttribute('data-bloom') && document.documentElement.style.cssText === style, rootStyle));
    await moving.close();

    const blocked = await open(false, true);
    await blocked.click('#editorThemes');
    await blocked.locator('label:has(input[value="midnight"])').click();
    await blocked.click('#themeDone');
    assert.equal(await current(blocked), 'midnight');
    assert.deepEqual(errors, []);
    console.log(
      'Thirteen editor themes with full-theme type, the dither bloom, keyboard, touch, storage fallback and identical project/history/SVG/PNG passed.',
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
