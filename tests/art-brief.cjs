// Offline end-to-end. Use only fixture assets and a synthetic page. No network.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const output = 'proof/art-brief';
const url = pathToFileURL(path.resolve(process.env.LUKIS_HTML || 'dist/Lukis.html')).href;
fs.mkdirSync(output, { recursive: true });

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  try {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 950 },
      reducedMotion: 'reduce',
    });
    page.setDefaultTimeout(12000);
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('request', (r) => {
      if (/^https?:/i.test(r.url())) errors.push(r.url());
    });
    await page.addInitScript(() =>
      Object.defineProperty(navigator, 'clipboard', {
        value: {
          writeText: async (value) => {
            window.testPrompt = value;
          },
        },
      }),
    );
    await page.goto(url);
    await page.waitForSelector('#poster svg');
    const first = await page.evaluate(() => serializeProject());
    const flags = await page.evaluate(async () => {
      const s = make(row(), 'en', 'story');
      const note = { ...shape('text', 'Weekend', '#000000', 72, 90, 936, 84), px: 22 };
      const short = {
        ...shape('text', 'SALE', '#000000', 72, 420, 90, 80),
        role: 'title',
        px: 240,
      };
      return (await studioProof({ ...s, bg: '#FFFFFF', layers: [note, short] })).issues.map(
        (x) => x.code,
      );
    });
    assert.deepEqual(flags.sort(), ['safe', 'small', 'small']);
    await page.click('#launchStudio');
    await page.waitForSelector('#galleryGrid');
    const field = (key) => page.locator('#galleryBrief [name="' + key + '"]');
    await field('cta').fill('Play here');
    await field('kind').selectOption('game');
    assert.equal(await field('title').inputValue(), '');
    assert.equal(await field('price').inputValue(), '');
    assert.equal(await field('cta').inputValue(), 'Play here');
    await field('title').fill('Private title');
    await field('context').fill('Build a city in Malaysia.\nA SECRET NOTE.');
    assert(await page.isVisible('#gallerySite'));
    for (const bad of [
      'javascript:alert(1)',
      'http://host.tld',
      'https://user:pw@host.tld',
      'https://site.tld/?token=SECRET',
      'https://localhost:8080',
      'https://127.1/',
    ]) {
      await page.fill('#gallerySite', bad);
      await page.click('#copyResearch');
      assert.match(await page.innerText('#researchStatus'), /public HTTPS/);
      assert.equal(await page.evaluate(() => window.testPrompt), undefined);
    }
    await page.fill('#gallerySite', 'mycitysim.app');
    await page.click('#copyResearch');
    const prompt = await page.evaluate(() => window.testPrompt);
    assert.match(prompt, /https:\/\/mycitysim\.app\//);
    assert.match(prompt, /public game/);
    assert.match(prompt, /visual browser/);
    assert.match(prompt, /screenshot of the rendered app/);
    assert.match(prompt, /title menu.*does not prove gameplay/);
    assert.match(prompt, /approved logo file unchanged/);
    assert.doesNotMatch(prompt, /SECRET|Private title|Play here|Kopi Pagi|RM 6.90/);
    await page.evaluate(() => {
      navigator.clipboard.writeText = () => Promise.reject();
    });
    await page.click('#copyResearch');
    assert.equal(await page.inputValue('#researchText'), prompt);
    await page.fill('#gallerySite', 'mycitysim.app');
    assert(await page.isHidden('#researchText'));
    await field('title').fill('MYCitySim');
    await field('subtitle').fill('Dari kampung ke metropolis.');
    await field('cta').fill('mycitysim.app');
    await page.check('#notesOnly');
    await page.click('#galleryGenerate');
    await page.waitForSelector('#galleryApply:enabled');
    await page.locator('#modal').screenshot({ path: output + '/review.png' });
    await page.click('#galleryApply');
    assert.deepEqual(
      await page.evaluate(() => {
        validate(doc);
        const added = design();
        return [
          added.layers.find((l) => l.kind === 'vector')?.label,
          added.layers
            .filter((l) => ['text', 'button'].includes(l.kind))
            .map((l) => l.text)
            .sort(),
          /SECRET|Private title/.test(serializeProject()),
        ];
      }),
      ['City block', ['Dari kampung ke metropolis.', 'MYCitySim', 'mycitysim.app'].sort(), false],
    );
    await page.click('#undo');
    assert.equal(await page.evaluate(() => serializeProject()), first);

    await page.evaluate(async () => {
      addBoard('blank', 'Example', 'portrait');
      ensureCatalogue();
      await insertAsset(collectionState.byId.get('decor-landscapes-lavender-city'));
    });
    await page.click('#designFromArt');
    assert.equal(await field('asset_id').inputValue(), 'page');
    assert.equal(await field('title').inputValue(), '');
    assert(await page.isDisabled('#galleryApply'));
    await field('title').fill('MY CITY SIM');
    await page.click('#galleryGenerate');
    await page.waitForSelector('#galleryApply:enabled');
    await page.click('#galleryDiscard');
    const original = await page.evaluate(() => {
      const s = design();
      const art = s.layers.find((l) => l.kind === 'vector');
      const title = (text, i) => ({
        ...shape('text', text, '#843710', 72, 50 + i * 126, 508, 117),
        px: 145,
        font: 'serif',
      });
      changeLayer((_, scene) => {
        scene.layers.push(
          ...['MY', 'CITY', 'SIM'].map(title),
          { ...title('EXCLUDED', 3), opacity: 0 },
          { ...shape('text', 'EXCLUDED', '#000000', 0, 0, 960, 640), hidden: true, px: 380 },
        );
      });
      return [serializeProject(), art.text];
    });
    await page.click('#designFromArt');
    await page.waitForSelector('#galleryGrid');
    assert.equal(await field('title').inputValue(), 'MY CITY SIM');
    assert.equal(await page.evaluate(() => serializeProject()), original[0]);
    await page.click('#gallerySelectAll');
    await page.click('#galleryApply');
    const copies = await page.evaluate((text) => {
      validate(doc);
      return doc.boards.slice(-3).map((p) => {
        const s = doc.scenes[key(p, p.lang, p.size)];
        return [
          s.layers.filter((l) => l.kind === 'vector' && l.text === text).length,
          s.layers.filter((l) => l.kind === 'text').map((l) => l.text),
          s.bg,
          inspectScene(s).length,
        ];
      });
    }, original[1]);
    assert.equal(copies.length, 3);
    assert.equal(copies[0][2], '#6B93C3');
    for (const [n, copy, , issues] of copies)
      assert.deepEqual([n, copy, issues], [1, ['MY CITY SIM'], 0]);
    await page.click('#undo');
    assert.equal(await page.evaluate(() => serializeProject()), original[0]);

    // New artwork picked inside the brief is staged until Apply.
    await page.click('#launchStudio');
    await page.waitForSelector('#galleryGrid');
    await page.setInputFiles('#studioFile', {
      name: 'private-name.svg',
      mimeType: 'image/svg+xml',
      buffer: Buffer.from(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300"><rect width="400" height="300" fill="#143834"/><circle cx="200" cy="180" r="80" fill="#FFED75"/></svg>',
      ),
    });
    await page.waitForFunction(() => $('galleryBrief').elements.asset_id.value === 'upload');
    assert(await page.isDisabled('#galleryApply'));
    await page.click('#galleryGenerate');
    await page.waitForSelector('#galleryApply:enabled');
    assert.equal(await page.evaluate(() => serializeProject()), original[0]);
    await page.click('#galleryApply');
    assert(
      await page.evaluate(
        () => !serializeProject().includes('private-name') && design().bg === '#143834',
      ),
    );
    await page.click('#undo');
    assert.equal(await page.evaluate(() => serializeProject()), original[0]);

    // Regenerate every aspect ratio with images and vector artwork. Clipped or
    // unsafe metadata such as unedited photos must not accompany the copies.
    const count = await page.evaluate(async () => {
      let count = 0;
      const upload = await studioAssetLayer('photo:latte');
      const brief = {
        title: 'Hari Terbuka',
        eyebrow: 'KUALA LUMPUR',
        subtitle: 'Jom berkumpul',
        cta: 'Daftar sekarang',
        price: 'RM 9.90',
      };
      for (const layer of [upload, design().layers.find((l) => l.kind === 'vector')]) {
        const l = {
          ...layer,
          label: 'PRIVATE',
          original: 'PRIVATE',
          role: 'PRIVATE',
          locked: true,
        };
        for (const size of Object.keys(SIZES)) {
          const s = { ...design(), size, layers: [l] };
          const info = await studioArtwork(s, l);
          for (const d of await studioDirections(brief, s, [], info)) {
            const picture = d.scene.layers.find((t) => t.kind === l.kind);
            const fields = d.scene.layers.filter((t) => t.kind === 'text').map((t) => t.text);
            if (
              !picture ||
              picture.text !== l.text ||
              JSON.stringify(d).includes('PRIVATE') ||
              !sameValues(fields.sort(), Object.values(brief).sort()) ||
              d.scene.layers
                .map(bounds)
                .some(
                  (b) =>
                    b.x < -0.01 ||
                    b.y < -0.01 ||
                    b.x + b.w > 1080.01 ||
                    b.y + b.h > SIZES[size] + 0.01,
                ) ||
              overflow(d.scene)
            )
              throw Error('Broken artwork layout: ' + size + ' ' + d.name);
            count++;
          }
        }
      }
      return count;
    });
    assert.equal(count, 18);
    // A chosen logo remains independent of the photo, and a matching
    // plate can fill the page without suppressing copy or cropping the mark.
    const logoProof = await page.evaluate(async () => {
      const image = (w, h, colour) => {
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = colour;
        ctx.fillRect(0, 0, w, h);
        return canvas.toDataURL();
      };
      const mark = image(80, 120, '#FF7733');
      const logo = {
        kind: 'logo', name: 'Wordmark', id: 'umark',
        value: { kind: 'image', text: mark, fill: '#000000', width: 80, height: 120 },
      };
      const brief = { title: 'City', subtitle: 'Make it yours', cta: 'Build a city' };
      const out = [];
      for (const size of ['portrait', 'square', 'story']) {
        const h = SIZES[size];
        const text = image(108, h / 10, '#F6F6F6');
        const art = { kind: 'image', fill: '#FFFFFF', text, aspect: 1080 / h,
          quiet: 0, palettes: Array(3).fill(['#FFF7ED', '#231A00', '#EF7733']) };
        for (const price of ['', 'RM 12.00']) {
          const input = { ...brief, price };
          const items = await studioDirections(input, make(row(), 'en', size), [], art);
          studioWordmarks(items, logo, art, input);
          const cover = items[0].scene.layers[0];
          if (!price && (cover.w !== 1080 || cover.h !== h || cover.text !== text))
            throw Error('The artwork did not fill its frame.');
          for (const { scene } of items) {
            const title = scene.layers.filter((l) => l.role === 'title');
            if (title.length !== 1 || title[0].text !== mark ||
                Math.abs(title[0].w / title[0].h - 2 / 3) > 1e-6 ||
                !scene.layers.some((l) => l.text === text) ||
                (price && !scene.layers.some((l) => l.text === price)) || overflow(scene))
              throw Error('Artwork, wordmark or offer changed.');
            out.push(scene.size);
          }
        }
      }
      return out.length;
    });
    assert.equal(logoProof, 18);
    await page.click('#launchStudio');
    await page.waitForSelector('#galleryGrid');
    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: 780 });
      await page.click('#galleryEditBrief');
      await field('kind').selectOption(width === 390 ? 'app' : 'website');
      assert(await page.isVisible('#gallerySite'));
      assert(
        await page.evaluate(() =>
          ['galleryBrief', 'studioGallery', 'modal'].every(
            (id) => $(id).scrollWidth <= $(id).clientWidth + 1,
          ),
        ),
      );
      await page.locator('#galleryBrief').screenshot({ path: output + '/form-' + width + '.png' });
      await page.click('#galleryGenerate');
      await page.waitForSelector('#galleryGrid:visible');
    }
    assert.deepEqual(errors, []);
    console.log(
      'Offline brief, website prompt, privacy, stacked title, 18 artwork and 18 logo layouts, undo and mobile passed.',
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
