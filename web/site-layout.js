// Retain only the current measurement per locale and breakpoint, never prior drafts.
const siteMeasurements = new Map();
document.fonts.addEventListener('loadingdone', () => siteMeasurements.clear());
function siteMeasure(slot, inputs, measure) {
  const key = JSON.stringify(inputs);
  const last = siteMeasurements.get(slot);
  if (last?.key === key) return last.value;
  const value = measure();
  siteMeasurements.set(slot,{key,value});
  return value;
}

function menuRowHeights(width, locale, variant, spec) {
  const { groups, item } = siteMenuRows(locale,siteField(false));
  const inner = width - 2*spec.padding;
  const column = variant === 'list' ? Math.min(720,inner) : (inner - (spec.columns-1)*spec.gap)/spec.columns;
  const rows = groups.map(g => g.items.map(item).join('')).join('');
  const body = siteIdentity(siteSource(locale).board).body;
  return siteMeasure(`menu:${width}:${locale}`, [column,variant,spec.row,rows,body,document.fonts.status],
    () => measureMenuRows(width,locale,variant,column,spec.row,rows,body));
}

const siteMenuFaces = new Set();
function measureMenuRows(width, locale, variant, column, row, rows, body) {
  const family = body ? `SiteMenu${body}` : 'DM';
  if (body && !siteMenuFaces.has(body)) {
    document.fonts.add(new FontFace(family,siteFontData(body),{weight:'100 1000'}));
    siteMenuFaces.add(body);
  }
  // Shadow DOM isolates editor styles, but media queries still see the editor viewport.
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;inset:0 auto auto 0;visibility:hidden;contain:strict';
  const root = host.attachShadow({mode:'closed'});
  root.innerHTML = `<style>${siteStyle} .item{font-size:${width >= 1280 ? 18 : 17}px} .item small{font-family:inherit}</style>
    <div id="menu" class="${esc(variant || '')}" lang="${locale === 'ms' ? 'ms' : 'en'}"
      style="width:${column}px;--row:${row}px;overflow-wrap:anywhere;font:500 17px/1.2 ${family},sans-serif;text-rendering:geometricPrecision">
      ${rows}</div>`;
  document.body.append(host);
  try {
    return Array.from(root.querySelectorAll('.item'), el => el.offsetHeight);
  } finally { host.remove(); }
}

const siteFontBytes = new Map();
function siteFontData(index) {
  if (!siteFontBytes.has(index)) siteFontBytes.set(index, Uint8Array.from(atob(siteFace(index).split(',')[1]), c => c.charCodeAt(0)));
  return siteFontBytes.get(index);
}
function stackedHeroHeight(width, locale, band, minimum) {
  const { product, board } = siteSource(locale);
  const identity = siteIdentity(board);
  const headline = band.headline?.[locale] || product['name_'+locale];
  const inputs = [minimum,identity.body,identity.heading,band.title[locale],headline,product.independent,product['cta_'+locale],product.price_myr];
  return siteMeasure(`hero:${width}:${locale}`, inputs,
    () => measureStack(width,locale,band,minimum,identity,product,headline));
}

function measureStack(width, locale, band, minimum, identity, product, headline) {
  const field = siteField(false);
  // A separate viewport resolves both the shared media queries and vw type sizes.
  const frame = document.createElement('iframe');
  frame.style.cssText = `position:fixed;left:0;top:0;visibility:hidden;border:0;width:${width}px;height:1px`;
  document.body.append(frame);
  try {
    const page = frame.contentDocument;
    page.open();
    page.write('<!doctype html><html><head></head><body></body></html>');
    page.close();
    page.documentElement.lang = locale;
    // Binary sources make the bundled fonts available during synchronous layout.
    for (const [family, index, weight] of [['DM',identity.body,'100 1000'],['Lilita',identity.heading,'400']]) {
      page.fonts.add(new frame.contentWindow.FontFace(family, siteFontData(index), { weight }));
    }
    page.head.innerHTML = `<style>${siteStyle} html{overflow:hidden}</style>`;
    page.body.innerHTML = `<main><section id="hero" class="stack" style="--head:${minimum}px"><div>
      <img width="320" height="224" alt="">
      <article><small>${field('title',band.title[locale])}</small><h2>${field(product.independent ? 'headline' : 'product.'+product.sku,headline)}</h2>
      <a class="order">${esc(product['cta_'+locale])}${product.price_myr ? ' · RM '+esc(product.price_myr) : ''} ↗</a></article>
      </div></section></main>`;
    return page.querySelector('#hero').offsetHeight;
  } finally { frame.remove(); }
}

function siteLayout(width, locale = siteLocale) {
  const step = doc.site.breakpoints.indexOf(width);
  const bands = [{ kind: 'top', heading: step ? 80 : 96 }, ...siteBands()].map(band => {
    const { kind, heading, variant } = band;
    const spec = { kind, heading, count: 0, gap: 0, columns: 1, padding: 0, row: 0 };
    if (kind === 'hero') spec.heading = variant === 'poster' ? Math.min(width,680)
      : variant === 'stack' ? stackedHeroHeight(width,locale,band,[516,600,684][step]) : [464,384,496][step];
    if (kind === 'footer') spec.heading = 96;
    if (!['top','hero','footer'].includes(kind)) {
      Object.assign(spec, { padding: [24, 40, 64][step], heading: step ? 72 : 56, gap: 16 });
      if (kind === 'menu') {
        const { groups, picks } = cafeMenu();
        Object.assign(spec, { count: groups.length, groups: groups.map(g => g.items.length), picks: picks.length,
          columns: step && groups.length > 1 && variant !== 'list' ? 2 : 1, row: variant === 'cards' ? 84 : 56, gap: [16,24,48][step] });
        spec.row_heights = menuRowHeights(width,locale,variant,spec);
      }
      if (kind === 'hours') Object.assign(spec, { count: 2, columns: step && variant !== 'stack' ? 2 : 1, row: 136, gap: 12 });
      if (kind === 'contact') Object.assign(spec, { count: 4, row: 56, gap: 0, heading: variant === 'map' ? 248 : spec.heading });
      if (kind === 'location') Object.assign(spec, { count:2, columns: step && variant !== 'stack' ? 2 : 1, row:204 });
      if (kind === 'gallery') Object.assign(spec, { count:Math.min(3,doc.products.length), columns:step ? 3 : 1, row:[342,218,370][step] });
      if (kind === 'testimonials') Object.assign(spec, { count:2, columns:step ? 2 : 1, row:156 });
      if (kind === 'faq') Object.assign(spec, { count:2, columns:step && variant === 'cards' ? 2 : 1, row:64 });
      if (kind === 'promo') Object.assign(spec, { heading: variant === 'banner' ? 168 : 112, padding:24 });
    }
    return spec;
  });
  const boxes = call({ op: 'site', input: { width, bands } });
  let cursor = 1;
  const css = bands.map(({ kind, padding, gap, columns, count, groups, picks, row }) => {
    const band = boxes[cursor++], heading = boxes[cursor++];
    const card = picks ? boxes[cursor+1].h : 0;
    if (picks) cursor += picks + 1;
    if (groups?.length && !step) cursor++;
    const stacks = groups && columns === 2 ? Math.min(count,2) : 0;
    if (count) cursor += count + 1 + stacks + (groups?.reduce((n,g) => n+g+1,0) || 0);
    return `#${kind}{min-height:${groups ? 0 : band.h}px;padding:${padding}px;--gap:${gap}px;--columns:${columns};--head:${heading.h}px;--row:${row}px;--card:${card}px;--picks:${step ? picks || 1 : 1}}`;
  }).join('');
  return { boxes, css };
}

function pickArt(p, locale) {
  const poster = make(p,locale,'square');
  const art = poster.layers.find(a => a.id === 'art');
  return render({ ...poster, size:'custom', width:320, height:224,
    layers:[{...art, x:0, y:0, w:320, h:224}] });
}

function siteArt(product, locale, width, poster = design(product, locale, 'square')) {
  const height = [464, 384, 496][doc.site.breakpoints.indexOf(width)];
  const w = width === 390 ? 296 : width * .53;
  const h = w * .7;
  const art = poster.layers.find(l => l.id === 'art' && l.kind === 'art') ||
    make(product, locale, 'square').layers.find(l => l.id === 'art');
  const x = width === 390 ? (width - w) / 2 : width - w;
  const y = width === 390 ? 12 : (height - h) / 2;
  return render({ ...poster, width, height, size: 'custom',
    layers: [{ ...art, x, y, w, h }] });
}
