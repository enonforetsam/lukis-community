'use strict';
const { chromium } = require('playwright');
const { strict: assert } = require('node:assert');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const fs = require('node:fs');
const out = 'proof/subject-directions';

(async () => {
  const browser = await chromium.launch();
  try {
    fs.mkdirSync(out, { recursive: true });
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('request', (r) => {
      if (/^https?:/.test(r.url())) errors.push(r.url());
    });
    await page.goto(pathToFileURL(path.resolve(process.env.LUKIS_HTML || 'dist/Lukis.html')).href);
    await page.waitForSelector('#poster svg');
    const before = await page.evaluate(() => serializeProject());
    const fixtures = [
      ['My City Sim', 'City block', 'Skyline', 'Transit map'],
      ['Arcade game launch', 'Controller', 'Arcade stick', 'Pixel heart'],
      ['Website launch', 'Browser window', 'World wide web', 'Source code'],
      ['App release', 'Mobile screen', 'App tile', 'Tap gesture'],
      ['Nusa', 'Rosette', 'Repeat print', 'Orbit'],
    ];
    for (const [title, ...labels] of fixtures) {
      for (const size of ['square', 'portrait', 'story']) {
        const results = await page.evaluate(
          async ({ title, size }) => {
            const brief =
              size === 'portrait'
                ? { title }
                : {
                    title,
                    eyebrow: 'KUALA LUMPUR',
                    subtitle: 'Edisi percubaan',
                    price: 'RM 6.90',
                    cta: 'Cuba sekarang',
                  };
            const source = make(row(), 'ms', size);
            const items = await studioDirections(brief, source);
            const result = [];
            for (const { scene } of items) {
              const art = scene.layers.find((l) => l.kind === 'vector');
              const fields = scene.layers
                .filter((l) => ['text', 'button'].includes(l.kind))
                .map((l) => l.text);
              const { issues } = await studioProof(scene);
              result.push({
                label: art?.label,
                split: art && vectorPartCount(art),
                correct: sameValues(fields.sort(), Object.values(brief).sort()),
                photo: scene.layers.some((l) => l.kind === 'image'),
                safe:
                  size !== 'story' ||
                  scene.layers
                    .filter((l) => ['text', 'button'].includes(l.kind))
                    .map(bounds)
                    .every((b) => b.y >= 240 && b.y + b.h <= 1600),
                inside: scene.layers
                  .map(bounds)
                  .every(
                    (b) =>
                      b.x >= 0 &&
                      b.y >= 0 &&
                      b.x + b.w <= 1080.01 &&
                      b.y + b.h <= SIZES[size] + 0.01,
                  ),
                issues,
                svg: render(scene),
              });
            }
            return result;
          },
          { title, size },
        );
        const stem = out + '/' + title.split(' ')[0] + '-' + size;
        const preview = await browser.newPage({
          viewport: {
            width: 830,
            height: Math.ceil({ square: 1080, portrait: 1350, story: 1920 }[size] / 4),
          },
        });
        await preview.setContent(
          '<style>* {margin:0} body {display:flex; gap:10px; background:#999} svg{width:270px;height:auto}</style>' +
            results.map((r) => r.svg).join(''),
        );

        await preview.locator('body').screenshot({ path: stem + '.png' });
        await preview.close();
        assert.deepEqual(
          results.map((r) => r.label),
          labels,
        );
        for (const { label, split, correct, photo, safe, inside, issues } of results) {
          assert.ok(
            split > 1 && split <= 100 && correct && !photo && safe && inside,
            JSON.stringify({ label, split, correct, photo, inside }),
          );
          assert.deepEqual(issues, [], stem + ' ' + label + ' ' + JSON.stringify(issues));
        }
      }
    }
    const topics = await page.evaluate(async () => {
      const cases = [
        ['game', 'Build your own city with friends', 'City block'],
        ['game', 'Math puzzles', 'Controller'],
        ['app', 'Messaging and group chat', 'Mobile screen'],
        ['website', 'Launch an online shop', 'Browser window'],
        ['event', 'Book a seat', 'ticket-fill'],
        ['product', 'New collection launch', 'package-fill'],
        ['food', 'New menu', 'bowl-food-fill'],
        ['food', 'A coffee shop in Kota Kinabalu', 'cup'],
        ['', 'Laman web untuk peniaga', 'Browser window'],
        ['', 'Aplikasi berjalan kaki', 'Mobile screen'],
      ];
      for (const [kind, context, expected] of cases) {
        const [{ scene }] = await studioDirections({ title: 'Sinar', kind, context }, design());
        if (JSON.stringify(scene).includes(context)) throw Error('Unexpected context on board');
        if (!scene.layers.some((l) => l.label === expected || l.text === expected))
          throw Error('Wrong artwork for ' + context);
      }
      const show = async (context, kind = 'app') => {
        const [{ scene }] = await studioDirections({ title: 'Sinar', kind, context }, design());
        return scene.layers.find((l) => l.kind === 'vector').text;
      };
      const examples = [
        'Transit map',
        'Chat app',
        'Search',
        'Online shop',
        'Music',
        'Appointments',
      ];
      for (const kind of ['app', 'website']) {
        const art = await Promise.all(examples.map((context) => show(context, kind)));
        if (new Set(art).size !== examples.length) throw Error('Ignored product task');
      }
      return true;
    });
    assert.ok(topics);
    for (const invalid of [
      { kind: 'unknown' },
      { context: 'x'.repeat(361) },
      { context: 'two\nlines' },
    ])
      await assert.rejects(
        page.evaluate((b) => studioDirections({ title: 'Sinar', ...b }, design()), invalid),
      );
    const check = await page.evaluate(async () => {
      async function get(brief) {
        return (await studioDirections(brief, design())).map((i) => i.scene.layers);
      }
      const [city] = await get({ title: 'mycitysim.app' });
      const [ms] = await get({ title: 'Bina Bandar' });
      const [coffee] = await get({ title: 'Kopi Pagi' });
      const [icon] = await get({ title: 'Game', asset_id: 'icon:leaf' });
      const [, photo] = await get({ title: 'My City Sim', asset_id: 'photo:vase' });
      return [
        city.some((l) => l.label === 'City block'),
        ms.some((l) => l.label === 'City block'),
        coffee.some((l) => l.kind === 'art' && l.text === 'cup'),
        icon.some((l) => l.text === 'leaf-fill'),
        photo.some((l) => l.photoId === 'vase'),
      ];
    });
    assert.deepEqual(check, [true, true, true, true, true]);
    assert.equal(await page.evaluate(() => serializeProject()), before);
    assert.deepEqual(errors, []);
    console.log(
      'Passed 45 subject compositions, bilingual cues, asset choices and offline isolation.',
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
