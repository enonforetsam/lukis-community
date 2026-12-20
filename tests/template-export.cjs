// Run from the repo root with Playwright and Chromium after building dist/Lukis.html.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const app = pathToFileURL(path.resolve(__dirname, '../dist/Lukis.html')).href;
const errors = [];
const cases = [
  { id: 'sofa-refresh', language: 'en', format: 'square' },
  { id: 'jiran-next-slot', language: 'ms', format: 'story', reload: true },
  { id: 'kedai-daun-menu', language: 'en', format: 'portrait' },
  { id: 'deepavali-glow', language: 'ms', format: 'square' },
];

function withoutPreviewSku(svg) {
  const end = svg.indexOf('>');
  const header = svg.slice(0, end);
  assert.match(header, / data-sku="[^"]+"/);
  // Add creates an independent artboard SKU; every other SVG byte must survive.
  return header.replace(/ data-sku="[^"]+"/, '') + svg.slice(end);
}

async function snapshot(page) {
  return page.evaluate(() => ({
    document: JSON.stringify(doc),
    key: key(),
    svg: render(design()),
    roles: {
      stock: design().stockRole,
      layers: design().layers.map(({ id, paletteRole, fill }) => ({ id, paletteRole, fill })),
    },
  }));
}

async function check(browser, test) {
  const label = `${test.id}/${test.language}/${test.format}`;
  console.log('START ' + label);
  const page = await browser.newPage({
    viewport: { width: 1440, height: 954 },
    acceptDownloads: true,
    reducedMotion: 'reduce',
    offline: true,
  });
  page.setDefaultTimeout(15000);
  page.on('pageerror', (error) => errors.push(`${label}: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`${label}: ${message.text().slice(0, 300)}`);
  });
  page.on('request', (request) => {
    if (/^https?:/.test(request.url())) errors.push(`${label}: ${request.url()}`);
  });
  try {
    await page.goto(app);
    await page.waitForSelector('#poster svg');
    await page.click('#rail-templates');
    const name = await page.evaluate((id) => findTemplate(id).name, test.id);
    await page.fill('#query', name);
    await page.click(`[data-template="${test.id}"]`);
    await page.click('#try-' + test.language);
    await page.click('#try-' + test.format);
    assert.equal(await page.getAttribute('#try-' + test.language, 'aria-pressed'), 'true');
    assert.equal(await page.getAttribute('#try-' + test.format, 'aria-pressed'), 'true');
    const preview = await page.locator('.templatePreview img').evaluate(async (img) => {
      await img.decode();
      return decodeURIComponent(img.src.slice(img.src.indexOf(',') + 1));
    });
    const roles = await page.evaluate(({ id, language, format }) => {
      const scene = findTemplate(id).build(make(row(), language, format));
      return {
        stock: scene.stockRole,
        layers: scene.layers.map(({ id, paletteRole, fill }) => ({ id, paletteRole, fill })),
      };
    }, test);
    const validRoles = new Set(['paper', 'ink', 'accent', 'spot']);
    assert(validRoles.has(roles.stock), label + ': missing stock role');
    assert(roles.layers.length && roles.layers.every((layer) => validRoles.has(layer.paletteRole)),
      label + ': missing layer roles');
    const before = await snapshot(page);
    await page.click('#newFromTemplate');
    await page.waitForSelector('#modal', { state: 'hidden' });
    assert.deepEqual(await page.evaluate(() => [standalone(), design().template, lang, size]),
      [true, test.id, test.language, test.format], label + ': inserted variant');
    const inserted = await snapshot(page);
    assert(withoutPreviewSku(inserted.svg) === withoutPreviewSku(preview),
      label + ': preview and inserted SVG differ beyond the independent SKU');
    assert.deepEqual(inserted.roles, roles, label + ': insertion changed palette roles');
    assert(await page.evaluate(() => {
      const expected = document.createElement('div');
      expected.innerHTML = render(design());
      return $('poster').querySelector('svg').innerHTML === expected.firstChild.innerHTML;
    }), label + ': canvas differs from the inserted renderer output');

    await page.click('#undo');
    assert.deepEqual(await snapshot(page), before, label + ': Undo Add did not restore the original');
    await page.click('#redo');
    assert.deepEqual(await snapshot(page), inserted, label + ': Redo changed the artboard or roles');

    await page.click('#export');
    assert.equal(await page.inputValue('#scope'), 'one');
    await page.uncheck('#out-png');
    await page.check('#out-svg');
    const [file] = await Promise.all([page.waitForEvent('download'), page.click('#go')]);
    try {
      assert.equal(path.extname(file.suggestedFilename()), '.svg');
      assert.equal(await file.failure(), null);
      const stream = await file.createReadStream();
      assert(stream, label + ': SVG download has no stream');
      const chunks = [];
      for await (const chunk of stream) chunks.push(chunk);
      const actual = Buffer.concat(chunks);
      assert(actual.equals(Buffer.from(inserted.svg)), label + ': exported SVG bytes differ from insertion');
      assert(withoutPreviewSku(actual.toString('utf8')) === withoutPreviewSku(preview),
        label + ': exported artwork differs from preview');
    } finally {
      await file.delete();
    }
    await page.waitForSelector('#modal', { state: 'hidden' });

    if (test.reload) {
      await page.evaluate(async () => { await save(); await flushAutosave(); });
      await page.waitForFunction(() => !draftPending && !draftWriting);
      await page.reload();
      await page.waitForSelector('#poster svg');
      const restored = await snapshot(page);
      assert.equal(restored.key, inserted.key, label + ': reload changed active artboard');
      assert(restored.svg === inserted.svg, label + ': reload changed SVG bytes');
      assert.deepEqual(restored.roles, roles, label + ': reload changed palette roles or fills');
    }
    console.log('PASS ' + label);
  } finally {
    await page.close();
  }
}

(async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    for (const test of cases) await check(browser, test);
    assert.deepEqual(errors, [], 'Browser errors or unexpected network requests');
    console.log('4 offline template preview/insertion/SVG export cases passed; Undo/Redo and reload roles passed.');
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
