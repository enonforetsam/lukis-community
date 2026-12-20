// Run after python3 build.py. Exercise the real SVG and pointer paths.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { resolve } = require('node:path');
const { pathToFileURL } = require('node:url');

(async () => {
  const browser = await chromium.launch();
  try {
    const p = await browser.newPage({
      viewport: { width: 1440, height: 954 },
      reducedMotion: 'reduce',
    });
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    p.setDefaultTimeout(8000);
    await p.goto(pathToFileURL(resolve(process.argv[2] || 'dist/Lukis.html')).href);
    await p.waitForSelector('#poster svg');

    // Preview the live layer without touching history or the canvas.
    await p.evaluate(() => pick('title'));
    const state = () => p.evaluate(() => [layer(), undo.length, $('poster').innerHTML]);
    const original = await state();
    const preview = () =>
      p.evaluate(
        () =>
          document.querySelector('.facePreview').shadowRoot.querySelector('[data-layer="title"]')
            .innerHTML,
      );
    await p.click('#browseFonts');
    const initial = await preview();
    await p.hover('[data-face="serif"]');
    assert.notEqual(await preview(), initial);
    assert.deepEqual(await state(), original);
    await p.keyboard.press('Escape');
    assert.deepEqual(await state(), original);
    await p.evaluate(() => fontDialog());
    await p.click('[data-face="rounded"]');
    await p.keyboard.press('ArrowDown');
    assert.equal(await p.getAttribute('[data-face="serif"]', 'aria-checked'), 'true');
    await p.focus('#faceWeight');
    await p.keyboard.press('Home');
    await p.keyboard.press('ArrowRight');
    await p.fill('#faceTracking', '-0.7');
    await p.fill('#faceLeading', '9');
    assert(await p.isDisabled('#faceApply'));
    await p.fill('#faceLeading', '1.16');
    await p.fill('#faceSize', '190');
    const expected = await preview();
    await p.click('#faceApply');
    const [changed, steps] = await state();
    assert.equal(steps, original[1] + 1);
    assert.equal(changed.font, 'serif');
    assert.equal(changed.weight, 401);
    assert.equal(changed.tracking, -0.7);
    assert.equal(changed.leading, 1.16);
    assert.equal(changed.px, 190);
    assert.equal(await p.locator('#poster [data-layer="title"]').innerHTML(), expected);
    await p.click('#undo');
    assert.deepEqual(await state(), original);
    // The added faces preview and apply like the original five.
    const added = ['geometric', 'rounded', 'fatface', 'inscription', 'slab', 'caps', 'retro',
      'comic', 'tech', 'neon', 'script', 'brush', 'calligraphy'];
    assert.deepEqual(
      await p.evaluate(() => typefaces.map(([id]) => id).filter((id) =>
        !['sans', 'serif', 'poster', 'condensed', 'mono'].includes(id))),
      added,
    );
    const outlines = new Set([original[2]]);
    for (const face of added) {
      await p.evaluate(() => fontDialog());
      await p.click(`[data-face="${face}"]`);
      const shown = await preview();
      await p.click('#faceApply');
      const [applied, count, poster] = await state();
      assert.equal(applied.font, face);
      assert.equal(count, original[1] + 1);
      assert.equal(await p.locator('#poster [data-layer="title"]').innerHTML(), shown);
      outlines.add(poster);
      await p.click('#undo');
      assert.deepEqual(await state(), original);
    }
    assert.equal(outlines.size, added.length + 1);

    // Eighteen faces scroll inside the dialog. A wheel scroll previews the
    // face that moves under a still pointer, and leaving restores the choice.
    await p.evaluate(() => fontDialog());
    const list = p.locator('.faceOptions');
    assert(await list.evaluate((el) => el.scrollHeight > el.clientHeight + 100));
    assert(await p.evaluate(() => $('modal').scrollHeight <= $('modal').clientHeight + 1));
    const checked = await p.locator('.faceOptions [aria-checked=true]').boundingBox();
    const box = await list.boundingBox();
    assert(checked.y >= box.y && checked.y + checked.height <= box.y + box.height + 1);
    await list.evaluate((el) => (el.scrollTop = 0));
    await p.hover('[data-face="geometric"]');
    assert.equal(await p.textContent('#faceNote'), 'Outfit · Preview');
    const outfit = await preview();
    await p.mouse.wheel(0, 360);
    await p.waitForFunction(() => !/^Outfit/.test($('faceNote').textContent));
    const under = await p.evaluate(() => {
      const list = document.querySelector('.faceOptions').getBoundingClientRect();
      const rows = [...document.querySelectorAll('.faceOptions [data-face]')];
      return rows.map((b) => [b.dataset.face, b.getBoundingClientRect()])
        .filter(([, r]) => r.top >= list.top && r.bottom <= list.bottom)
        .map(([face]) => face);
    });
    const name = (await p.textContent('#faceNote')).replace(' · Preview', '');
    const shownFace = await p.evaluate((n) => typefaces.find(([, label]) => label === n)[0], name);
    assert(under.includes(shownFace), shownFace + ' should be in view');
    assert.notEqual(await preview(), outfit);
    await p.mouse.move(5, 5);
    assert.doesNotMatch(await p.textContent('#faceNote'), /Preview/);
    await p.keyboard.press('Escape');
    assert.deepEqual(await state(), original);

    await p.setViewportSize({ width: 390, height: 844 });
    await p.evaluate(() => {
      pick('cta');
      fontDialog();
    });
    assert(await p.evaluate(() => $('modal').scrollWidth <= $('modal').clientWidth));
    await p.click('[data-face="condensed"]');
    await p.click('#faceCancel');
    assert.equal(await p.evaluate(() => undo.length), original[1]);
    await p.setViewportSize({ width: 1440, height: 954 });

    const target = (id) => p.locator('#hit .target[data-id="' + id + '"]');
    const selection = () => p.evaluate(() => [...selection].sort());
    const point = async (id) => {
      const b = await target(id).boundingBox();
      return [b.x + b.width / 2, b.y + b.height / 2];
    };
    const z = await p.evaluate(() => {
      const rect = (id, x, y) => ({ ...shape('rect', '', '#097866', x, y, 110, 110), id });
      changeScene().layers = [rect('a', 120, 260), rect('b', 540, 260), rect('drag', 820, 260)];
      cam.snap = true;
      pick();
      centerBoard();
      return cam.z;
    });
    const move = async (id, dx, dy) => {
      const [x, y] = await point(id);
      await p.mouse.move(x, y);
      await p.mouse.down();
      await p.mouse.move(x + dx * z, y + dy * z, { steps: 4 });
    };
    const labels = () => p.locator('#guides .equalGap span').allTextContents();
    await move('drag', -486, 0);
    assert.deepEqual(await labels(), ['100 px', '100 px']);
    await p.mouse.up();
    assert.equal(await p.evaluate(() => layer().x), 330);
    assert.equal(await p.locator('#guides > *').count(), 0);
    await p.click('#undo');
    // Free movement is the default. Alt-drag copies only after opting in.
    await p.keyboard.down('Alt');
    await move('drag', -486, 0);
    await p.mouse.up();
    await p.keyboard.up('Alt');
    assert.equal(await p.evaluate(() => design().layers.length), 3);
    assert.notEqual(await p.evaluate(() => layer().x), 330);
    await p.click('#undo');
    await p.evaluate(() => manageGuides());
    assert.equal(await p.isChecked('#altDuplicate'), false);
    await p.check('#altDuplicate');
    await p.click('#close');
    await p.keyboard.down('Alt');
    await move('drag', -486, 0);
    assert.equal(await p.locator('#guides > *').count(), 0);
    await p.mouse.up();
    await p.keyboard.up('Alt');
    assert.notEqual(await p.evaluate(() => layer().x), 330);
    assert.equal(await p.evaluate(() => design().layers.length), 4);
    await p.click('#undo');
    assert.equal(await p.evaluate(() => design().layers.length), 3);
    await p.evaluate(() => {
      const scene = changeScene();
      for (const [i, l] of scene.layers.entries())
        Object.assign(l, { x: 100, y: [170, 380, 830][i] });
      pick();
    });
    await move('drag', 0, -236);
    assert.deepEqual(await labels(), ['100 px', '100 px']);
    await p.mouse.up();
    assert.equal(await p.evaluate(() => layer().y), 590);
    await p.evaluate(() => {
      const ls = changeScene().layers;
      ls.forEach((l) => Object.assign(l, { x: 360, y: 360 }));
      ls[0].rotation = 45;
      ls.push({ ...ls[1], id: 'locked', locked: true }, { ...ls[1], id: 'hidden', hidden: true });
      pick();
    });
    const click = await point('drag');
    await p.keyboard.down('Control');
    for (const id of ['b', 'a', 'drag']) {
      await p.mouse.click(...click);
      assert.deepEqual(await selection(), [id]);
    }
    await p.keyboard.up('Control');
    await p.evaluate(() => {
      const ls = changeScene().layers;
      ls.splice(2);
      ls.forEach((l, i) =>
        Object.assign(l, {
          x: 110 + 210 * i,
          rotation: 0,
          component: { id: 'sample', group: 'sample', part: l.id, name: 'Example' },
        }),
      );
      pick();
    });
    await target('a').click();
    assert.deepEqual(await selection(), ['a', 'b']);
    await target('b').dblclick();
    assert.deepEqual(await selection(), ['b']);
    await p.keyboard.press('Shift+a');
    assert.match(await p.textContent('#dialogTitle'), /Auto Layout/i);
    await p.keyboard.press('Escape');
    await p.keyboard.press('Control+Alt+k');
    assert.match(await p.textContent('#dialogTitle'), /Component/i);
    await p.keyboard.press('Escape');
    await p.keyboard.press('Control+k');
    assert.match(await p.textContent('#dialogTitle'), /Quick actions/i);
    assert.deepEqual(errors, []);
    console.log(
      'Type previews and undo, spacing guides, Alt bypass, depth cycling, group selection and shortcuts passed.',
    );
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
