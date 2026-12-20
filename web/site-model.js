const siteKinds = {
  hero: ['House special', 'Pilihan kami'],
  menu: ['The menu', 'Menu kami'],
  hours: ['Come by', 'Singgah sini'],
  contact: ['Say hello', 'Hubungi kami'],
  footer: ['Made in Kuala Lumpur', 'Dibuat di Kuala Lumpur'],
  gallery: ['On the wall','Galeri kami'],
  testimonials: ['From our guests','Kata pelanggan'],
  promo: ['Fresh from the oven','Baru dibakar'],
  faq: ['Good to know','Soalan lazim'],
  location: ['Find us','Cari kami'],
};

const siteVariants = {
  hero: [['split','Split','Dua ruang'],['stack','Stacked','Bertingkat'],['poster','Full poster','Poster penuh']],
  menu: [['columns','Columns','Lajur'],['list','List','Senarai'],['cards','Cards','Kad']],
  hours: [['side','Side by side','Bersebelahan'],['stack','Stacked','Bertingkat']],
  contact: [['list','List','Senarai'],['map','Map card','Kad peta']],
  footer: [['line','Inline','Sebaris'],['center','Centred','Tengah']],
  gallery: [['row','Row','Baris'],['prints','Prints','Cetakan']],
  testimonials: [['quotes','Quotes','Petikan'],['cards','Cards','Kad']],
  promo: [['strip','Strip','Jalur'],['banner','Banner','Sepanduk']],
  faq: [['list','List','Senarai'],['cards','Cards','Kad']],
  location: [['side','Side by side','Bersebelahan'],['stack','Stacked','Bertingkat']],
};

const siteCopy = {
  faq: {
    question: ['Can I order ahead?', 'Boleh pesan awal?'],
    answer: ['Message us on WhatsApp with your order and pickup time.', 'Hantar pesanan dan waktu pengambilan melalui WhatsApp.'],
    second: ['Where can I collect my order?', 'Di mana saya boleh ambil pesanan?'],
    reply: ['At the café counter during opening hours.', 'Di kaunter kafe semasa waktu operasi.'],
  },
  testimonials: {
    quote: ['“The gula Melaka latte is my Saturday ritual.”','“Setiap Sabtu saya mesti minum latte gula Melaka.”'],
    second: ['“A warm croissant and a seat by the window.”','“Kroisan hangat dan tempat duduk di tepi tingkap.”'],
  },
  promo: { message: ['Ask about today’s pastries.','Tanya tentang pastri hari ini.'] },
};

function newBand(kind) {
  const [en, ms] = siteKinds[kind];
  const band = { kind, variant: siteVariants[kind][0][0], title: { en, ms } };
  for (const [key,[en,ms]] of Object.entries(siteCopy[kind] || {})) band[key] = {en,ms};
  if (kind === 'hero') {
    band.sku = (doc.products.find(p => p.sku === 'K17') || doc.products[0]).sku;
    band.alt = { en: 'Illustration of our house special', ms: 'Ilustrasi pilihan kami' };
  }
  return band;
}

function initSite() {
  doc.business ??= {
    name: 'Kopi Club', days: 'Mo-Su', hours: '08:00–18:00', address: '17 Jalan Tun H. S. Lee, Kuala Lumpur',
    phone: '+60 3 5555 0017', whatsapp: '+60 12 555 0017', email: 'hello@kopiclub.example',
  };
  doc.site ??= {
    locales: ['en', 'ms'], breakpoints: [390, 768, 1280], nav: ['menu', 'hours', 'contact'],
    pages: { home: ['hero','menu','hours','contact','footer'].map(newBand) },
  };
}

function changeBusiness(field, value) {
  const previous = doc.business[field];
  doc.business[field] = value;
  if (field !== 'name') return;
  for (const p of doc.products) for (const l of langs) for (const z of Object.keys(SIZES)) {
    const id = key(p,l,z), scene = doc.scenes[id];
    // Preserve custom lettering and locks, including in approved variants.
    if (scene) {
      const brand = scene.layers.find(a => a.id === 'brand');
      if (!brand || brand.locked || brand.text !== previous.toUpperCase()) continue;
      doc.scenes[id] = copyScene(scene);
      doc.scenes[id].layers.find(a => a.id === 'brand').text = value.toUpperCase();
    }
    delete doc.approved[id];
  }
}

function siteBands() {
  const bands = doc.site.pages.home;
  if (!Array.isArray(bands) || bands.length > 10 || new Set(bands.map(b => b.kind)).size !== bands.length ||
      bands.some(b => !Object.hasOwn(siteKinds, b.kind) || (b.variant && !siteVariants[b.kind].some(v => v[0] === b.variant))) ||
      JSON.stringify(doc.site.breakpoints) !== '[390,768,1280]' ||
      JSON.stringify(doc.site.locales) !== '["en","ms"]') throw Error('Invalid site / Laman tidak sah');
  return bands;
}

function menuSettings() {
  const menu = doc.site?.menu || {};
  const defaults = [
    { id: 'coffee', names: ['Coffee','Kopi'] }, { id: 'tea', names: ['Tea','Teh'] },
    { id: 'cold', names: ['Cold drinks','Minuman sejuk'] }, { id: 'food', names: ['Food','Makanan'] },
  ];
  const categories = [];
  for (const category of Array.isArray(menu.categories) ? menu.categories : []) {
    const id = category?.id;
    if (typeof id !== 'string' || !id.trim() || categories.some(c => c.id === id)) continue;
    const fallback = defaults.find(c => c.id === id)?.names;
    const names = [0,1].map(i => {
      const name = Array.isArray(category.names) && category.names[i];
      return typeof name === 'string' ? name.trim() : '';
    });
    categories.push({ id, names: names.map((name,i) => name || fallback?.[i] || names[1-i] || id) });
  }
  if (!categories.length) categories.push(...defaults);
  const ids = new Set(categories.map(c => c.id));
  const assignments = Object.fromEntries(doc.products.map(({ sku }) => {
    const saved = menu.assignments?.[sku];
    if (ids.has(saved)) return [sku, saved];
    const n = Number(sku.slice(1));
    const id = n >= 21 ? 'food' : [7,8,9,16,19].includes(n) ? 'tea' : [12,14,15,18,20].includes(n) ? 'cold' : 'coffee';
    return [sku, ids.has(id) ? id : categories[0].id];
  }));
  const featured = Array.isArray(menu.picks) ? menu.picks : ['K17','K14','K21'];
  const picks = [...new Set(featured)].filter(sku => typeof sku === 'string' && Object.hasOwn(assignments, sku)).slice(0,3);
  const descriptions = Object.fromEntries(doc.products.map(({sku}) => [sku,
    Object.fromEntries(['en','ms'].map(locale => {
      const value = menu.descriptions?.[sku]?.[locale];
      return [locale, typeof value === 'string' ? value.replace(/[\r\n]+/g,' ').trim() : ''];
    }))
  ]));
  return { categories, assignments, picks, descriptions, ranking:menu.ranking === 'best' ? 'best' : 'featured' };
}

function cafeMenu() {
  const { categories, assignments, picks: featured } = menuSettings();
  const groups = categories.map(({ id, names }) => ({ names, items: doc.products.filter(p => assignments[p.sku] === id) }));
  const picks = featured.map(sku => doc.products.find(p => p.sku === sku));
  return { groups: groups.filter(g => g.items.length), picks };
}
