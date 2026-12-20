// Run "node tests/templates.cjs" after python3 build.py. Node 18+, no npm packages.
'use strict';
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file));
const sha = (data) => createHash('sha256').update(data).digest('hex');
const library = read('web/templates.js').toString('utf8');
const templates = vm.runInNewContext(library + '\nTEMPLATES', {}, { filename: 'web/templates.js' });
const input = read('fixtures/products.csv').toString('utf8');
const binary = read('target/wasm32-unknown-unknown/release/lukis.wasm');
const wasm = new WebAssembly.Instance(new WebAssembly.Module(binary)).exports;
const sizes = { square: 1080, portrait: 1350, story: 1920 };
const languages = ['en', 'ms'];

// Use the same CSV, scene builder and SVG renderer as the offline editor.
function request(body) {
  const bytes = Buffer.from(JSON.stringify(body));
  const ptr = wasm.allocate(bytes.length);
  new Uint8Array(wasm.memory.buffer, ptr, bytes.length).set(bytes);
  const at = wasm.request();
  const response = JSON.parse(Buffer.from(wasm.memory.buffer, at, wasm.output_len()).toString());
  if ('Err' in response) throw Error(response.Err);
  return response.Ok;
}

function check(template, product, lang, size) {
  const base = request({ op: 'make', product, lang, size });
  const scene = template.build(base);
  const visible = Array.from(scene.layers).filter((layer) => !layer.hidden);
  if (template.nameMs) {
    const roles = new Set(['paper', 'ink', 'accent', 'spot']);
    assert(roles.has(scene.stockRole));
    assert(visible.every((l) => roles.has(l.paletteRole)));
    assert.equal(visible.length, scene.layers.length, 'Standalone artwork must not depend on hidden layers');
    assert(visible.every((l) => ['text', 'rect', 'ellipse'].includes(l.kind) && !l.locked),
      'Standalone artwork must remain editable text and unlocked primitives');
    const portrait = template.build({ ...base, size: 'portrait' });
    assert.equal(scene.bg, portrait.bg);
    const identity = ({ id, kind, text, rotation, align }) => [id, kind, text, rotation, align];
    assert.deepEqual(visible.map(identity), Array.from(portrait.layers, identity));
    if (size === 'square') assert(visible.some((l, i) => l.x !== portrait.layers[i].x || l.w !== portrait.layers[i].w));
    for (const l of visible.filter((l) => l.kind === 'text')) {
      assert(l.text.trim() && !l.text.includes('|'), l.text);
      assert(l.x >= 24 && l.x + l.w <= 1056, l.text);
      assert(l.y >= (size === 'story' ? 250 : 24), l.text);
      assert(l.y + l.h <= sizes[size] - (size === 'story' ? 320 : 24), l.text);
      assert(l.px >= 28, l.text);
    }
  }
  const byId = new Map(visible.map((layer) => [layer.id, layer]));
  assert.equal(byId.size, visible.length, 'Duplicate layer IDs');
  assert(
    visible.some((layer) => layer.kind === 'text' && layer.text.trim()),
    'Missing editable type',
  );

  const fields = {
    title: product['name_' + lang],
    price: 'RM ' + product.price_myr,
    cta: product['cta_' + lang],
  };
  for (const [id, value] of Object.entries(fields)) {
    if (template.linked) assert.equal(byId.get(id)?.text, value, 'Broken CSV binding for ' + id);
    else assert(!byId.has(id), 'Unexpected CSV binding for ' + id);
  }

  const svg = request({ op: 'render', scene });
  assert(svg.startsWith('<svg ') && svg.endsWith('</svg>'), 'Incomplete SVG');
  const start = svg.indexOf('>') + 1;
  const attributes = Object.fromEntries(
    Array.from(svg.slice(0, start).matchAll(/ ([\w:-]+)="([^"]*)"/g), (match) => [match[1], match[2]]),
  );
  const expected = {
    width: 1080,
    height: sizes[size],
    viewBox: '0 0 1080 ' + sizes[size],
    'data-size': size,
    'data-lang': lang,
    'data-sku': product.sku,
    'data-price': product.price_myr,
    'data-name': fields.title,
    'data-cta': fields.cta,
    'data-overflow': false,
  };
  for (const [key, value] of Object.entries(expected)) {
    const escaped = String(value)
      .replaceAll('&', '&amp;')
      .replaceAll('"', '&quot;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;');
    assert.equal(attributes[key], escaped, key);
  }
  const body = svg.slice(start);
  assert.match(body, /<path\b/, 'Missing outlined lettering');
  assert.deepEqual(
    Array.from(body.matchAll(/ data-layer="([^"]+)"/g), (m) => m[1]),
    [...byId.keys()],
    'Wrong visible layers or stacking order',
  );
  return sha(body); // Ignore metadata when comparing actual drawings.
}

const products = request({ op: 'csv', input });
assert.equal(products.length, 30);
assert.equal(new Set(products.map((p) => p.sku)).size, 30);
assert.equal(templates.length, 60);
assert.equal(templates.filter((t) => t.nameMs).length, 48);
assert.equal(new Set(templates.map((t) => t.id)).size, templates.length);
assert.equal(templates.filter((t) => t.linked === true).length, 3);
assert.equal(templates.filter((t) => t.linked === false).length, 57);
const independentProduct = { ...products[0], name_en: 'Independent art must not use this campaign heading',
  name_ms: 'Teks kempen ini tidak patut menggantikan teks templat', price_myr: '9999.99',
  cta_en: 'Campaign action only', cta_ms: 'Tindakan kempen sahaja' };

const report = {
  result: 'passed',
  csv_sha256: sha(input),
  templates_sha256: sha(library),
  wasm_sha256: sha(binary),
  languages,
  sizes,
  linked: 0,
  standalone: 0,
  templates: {},
  independentComparisons: 0,
};
for (const template of templates) {
  const hashes = [];
  const rows = template.linked ? products : products.slice(0, 1);
  for (const product of rows)
    for (const lang of languages)
      for (const size of Object.keys(sizes)) {
        const key = [template.id, product.sku, lang, size].join('/');
        try {
          hashes.push(check(template, product, lang, size));
        } catch (err) {
          throw Error('Failed template render ' + key, { cause: err });
        }
      }
  const drawings = new Set(hashes).size;
  if (template.nameMs) {
    let variant = 0;
    for (const lang of languages)
      for (const size of Object.keys(sizes)) {
        assert.equal(check(template, independentProduct, lang, size), hashes[variant++],
          template.id + '/' + lang + '/' + size + ' must ignore campaign copy');
        report.independentComparisons++;
      }
  }
  assert.equal(drawings, template.linked ? 180 : template.nameMs ? 6 : 3, template.id + ' distinct SVG bodies');
  report[template.linked ? 'linked' : 'standalone'] += hashes.length;
  report.templates[template.id] = { renders: hashes.length, drawings, sha256: sha(hashes.join('\n')) };
}
assert.equal(report.linked, 540);
assert.equal(report.standalone, 342);
assert.equal(report.independentComparisons, 288);
report.renders = report.linked + report.standalone;
const proof = path.join(root, 'proof');
fs.mkdirSync(proof, { recursive: true });
fs.writeFileSync(path.join(proof, 'templates.json'), JSON.stringify(report, null, 2) + '\n');
console.log(report.renders, 'template renders and', report.independentComparisons,
  'campaign-copy independence comparisons passed. See proof/templates.json.');
