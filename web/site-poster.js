// Independent copies can carry the original product's fields even after every
// layer has been replaced. Only the visible lettering belongs on their site.
function sitePosterRoles(scene) {
  const copy = scene.layers.filter(l => {
    if (l.hidden || l.opacity === 0 || !['text','button'].includes(l.kind) || !l.text.trim()) return false;
    const b = bounds(l);
    return b.x < (scene.width || 1080) && b.y < (scene.height || SIZES[scene.size]) && b.x+b.w > 0 && b.y+b.h > 0;
  });
  const read = (...keys) => keys.map(k => copy.find(l => l.role === k) ||
    copy.find(l => l.id === k || l.id === 'fixed-'+k)).find(Boolean);
  const brand = read('brand','restaurant-name','business','logo');
  const subtitle = read('subtitle','tagline','origin','eyebrow','category');
  const price = read('price') || copy.find(l => /^RM\s*\d/i.test(l.text.trim()));
  const cta = read('cta','action') || copy.find(l => l.kind === 'button' && l.id !== 'ribbon');
  const title = read('title','headline','heading') || copy.filter(l => l.kind === 'text' &&
    ![brand,subtitle,price,cta].includes(l)).sort((a,b) => b.px-a.px)[0] || brand;
  const clean = l => l?.text.replace(/\s+/g,' ').trim() || '';
  const fonts = l => typefaces.some(([id]) => id === l?.font) ? l.font : null;
  const ink = [title?.fill,brand?.fill,subtitle?.fill,scene.accent,'#221532','#ffffff','#000000']
    .find(c => /^#[\da-f]{6}$/i.test(c) && inspectionRatio(c,scene.bg) >= 4.5);
  return {
    title: clean(title), subtitle: clean(subtitle), brand: clean(brand), cta: clean(cta), price: clean(price),
    fonts: { heading: fonts(title) || 'poster', body: fonts(subtitle) || fonts(brand) || fonts(cta) || 'sans' },
    palette: { bg: scene.bg, accent: scene.accent, ink },
    facts: sitePosterFacts(copy.map(clean), clean(read('address')), clean(read('hours'))),
  };
}

function sitePosterFacts(lines, address, hours) {
  const facts = {};
  if (address) facts.address = address;
  const times = hours.match(/(\d{1,2})(?::(\d\d))?\s*(am|pm)?\s*[-–—]\s*(\d{1,2})(?::(\d\d))?\s*(am|pm)?/i);
  if (times) {
    const clock = (h,m = '00',period) => {
      if (+m > 59 || +h > (period ? 12 : 23) || (period && !+h)) return '';
      const hour = period ? +h % 12 + (/pm/i.test(period) ? 12 : 0) : +h;
      return String(hour).padStart(2,'0') + ':' + m;
    };
    const start = clock(...times.slice(1,4)), end = clock(...times.slice(4));
    if (start && end) facts.hours = start+'–'+end;
    if (/mon\s*[-–]\s*sat|isnin\s*[-–]\s*sabtu/i.test(hours)) facts.days = 'Mo-Sa';
    if (/every day|daily|setiap hari/i.test(hours)) facts.days = 'Mo-Su';
  }
  for (const line of lines) {
    const email = line.match(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/i)?.[0];
    if (email) facts.email ??= email;
    const web = line.replace(email || '', '').match(/\b(?:https?:\/\/)?(?:[\w-]+\.)+[a-z]{2,}(?:\/[^\s]*)?/i)?.[0];
    if (web && !/^(?:https?:\/\/)?wa\.me\//i.test(web)) facts.website ??= /^https?:/i.test(web) ? web : 'https://'+web;
    const number = line.match(/(?:\+?60|\b0)(?:[ ()-]*\d){8,10}\b/)?.[0];
    if (number) facts[/whatsapp|wa\.me|\bwa\b/i.test(line) ? 'whatsapp' : 'phone'] ??= number;
  }
  return facts;
}

function sitePoster(locale) {
  const source = doc.site.poster;
  if (!source) return null;
  const product = doc.products.find(p => p.sku === source.sku);
  const scene = product ? design(product,locale,source.size) : doc.scenes[source.id];
  if (!scene) throw Error('Poster not found / Poster tidak dijumpai');
  return { scene, ...sitePosterRoles(scene) };
}

function siteHeroProduct(locale) {
  const hero = siteBands().find(b => b.kind === 'hero');
  const source = doc.site.poster;
  if (!source?.independent) {
    // Keep the live product object: campaign updates replace rows, including K17.
    return doc.products.find(p => p.sku === (source?.sku || hero?.sku)) || doc.products[0];
  }
  const poster = sitePoster(locale);
  const name = poster.title || (locale === 'ms' ? 'Pilihan kami' : 'Our special');
  const price = poster.price.match(/^(?:RM\s*)?(\d+(?:\.\d{1,2})?)$/i)?.[1] || '';
  return { sku: source.sku, independent: true, name_en: name, name_ms: name,
    cta_en: poster.cta || 'Contact us', cta_ms: poster.cta || 'Hubungi kami', price_myr: price ? Number(price).toFixed(2) : '' };
}

// Fit the rendered board as a unit, including masks, crops and rotated layers.
function sitePosterArt(locale, width) {
  const { scene } = sitePoster(locale);
  if (!doc.site.poster.independent && scene.layers.some(a => a.kind === 'art' && a.id === 'art'))
    return siteArt(siteHeroProduct(locale),locale,width,scene);
  const height = [464,384,496][doc.site.breakpoints.indexOf(width)];
  const phone = width === 390, w = phone ? width : width * .53, h = phone ? 210 : height - 22;
  const svg = render(scene).replace(/ width="\d+" height="\d+" viewBox=/,
    ` x="${width-w}" width="${w}" height="${h}" viewBox=`);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="100%" height="100%" fill="${scene.bg}"/>${svg}</svg>`;
}

function siteFromPoster() {
  const product = row(), id = key(), original = doc.site;
  edit(() => {
    const hadBusiness = !!doc.business;
    const poster = sitePosterRoles(design());
    initSite();
    const independent = !!product.independent;
    doc.site.poster = { id, sku, size, independent };
    if (!hadBusiness || independent) Object.assign(doc.business,poster.facts);
    if (independent && poster.facts.phone && !poster.facts.whatsapp) doc.business.whatsapp = poster.facts.phone;
    // doc.business.name also generates lettering on untouched campaign pages.
    // Keep a different poster's masthead local rather than rebranding them.
    if (poster.brand && poster.brand.toUpperCase() !== doc.business.name.toUpperCase())
      doc.site.poster.brand = poster.brand;
    const bands = siteBands();
    let hero = bands.find(b => b.kind === 'hero');
    if (!hero) bands.unshift(hero = newBand('hero'));
    if (independent) doc.site.pages.home = bands.filter(b => b.kind !== 'menu');
    delete hero.headline;
    hero.variant = 'split';
    hero.sku = sku;
    for (const l of langs) {
      const mapped = l === lang || independent ? poster : sitePoster(l);
      const name = mapped.title || (independent ? doc.business.name : product['name_'+l]);
      if (!hero.editedTitle?.[l]) hero.title[l] = mapped.subtitle || siteKinds.hero[l === 'en' ? 0 : 1];
      hero.alt[l] = ('Poster: ' + name).slice(0,160);
    }
  });
  // edit() restores a parsed snapshot on failure. Never let showSite then
  // create a second history entry for a default site.
  if (doc.site?.poster?.id !== id || (original && original !== doc.site)) return;
  siteSelection = 'hero';
  siteLocale = lang;
  $('modes').querySelector('[data-mode="site"]').click();
}
