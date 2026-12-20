function siteMenuRows(locale, field, images) {
  const { groups, picks } = cafeMenu();
  const { descriptions, ranking } = menuSettings();
  const badge = ranking === 'best' ? (locale === 'ms' ? 'Terlaris' : 'Best seller') : (locale === 'ms' ? 'Pilihan utama' : 'Featured');
  const name = p => field('product.'+p.sku,p['name_'+locale]);
  const price = p => `<b>RM ${field('price.'+p.sku,p.price_myr)}</b>`;
  const item = p => {
    const pick = picks.indexOf(p), detail = descriptions[p.sku][locale];
    const thumb = pick < 0 ? '' : `<img class="thumb" aria-hidden="true" width="36" height="36" alt="${esc(p['name_'+locale])}"${images ? ` src="${images[pick]}"` : ''}>`;
    const tag = pick < 0 ? '' : `<small class="seller">${badge}</small>`;
    return `<div class="item">${thumb}<strong>${name(p)}${detail ? `<small class="detail">${esc(detail)}</small>` : ''}</strong><div>${price(p)}${tag}</div></div>`;
  };
  return { groups, picks, badge, name, price, item };
}

const siteField = editing => (key, value) => `<span${editing ? ` data-field="${esc(key)}"` : ''}${key.startsWith('product.') && value.length > 48 ? ' class="long"' : ''}>${esc(value ?? '')}</span>`;
const siteStyle = `__SITE_STYLE__`;

function sitePage(locale, assets, editing = false) {
  const business = { ...doc.business, name:doc.site.poster?.brand || doc.business.name }, bands = siteBands();
  const ms = locale === 'ms', other = ms ? 'en' : 'ms';
  const t = (en, bm) => ms ? bm : en;
  const field = siteField(editing);
  const fact = key => field('biz.' + key, business[key]);
  const phone = `<a href="tel:${esc(business.phone.replace(/[^+0-9]/g,''))}">${fact('phone')}</a>`;
  const links = [
    ['tel:' + business.phone.replace(/[^+0-9]/g,''), t('Call','Telefon'), fact('phone')],
    ['https://wa.me/' + business.whatsapp.replace(/\D/g,''), 'WhatsApp', fact('whatsapp')],
    ['mailto:' + business.email, t('Email','E-mel'), fact('email')],
    ['https://maps.google.com/?q=' + encodeURIComponent(business.address), t('Directions','Tunjuk arah'), `<span>${t('Open map','Buka peta')}</span>`],
  ];
  const nav = doc.site.nav.map(kind => bands.find(b => b.kind === kind)).filter(Boolean)
    .map(b => `<a href="#${b.kind}">${esc(b.title[locale])}</a>`).join('');
  const head = `<header id="top"><div><h1>${fact('name')}</h1><nav aria-label="${t('Sections','Bahagian')}">${nav}</nav>
    <a class="locale" lang="${other}" href="${ms ? '../' : 'ms/'}index.html">${t('Bahasa Melayu','English')}</a></div></header>`;
  const content = bands.map(b => {
    const kind = b.kind, title = field('title', b.title[locale]);
    const variant = b.variant || siteVariants[kind][0][0];
    const start = `<section id="${kind}" class="${variant}">`;
    const copy = key => field('copy.'+key,b[key][locale]);
    const map = `<img class="map${assets.mapAlt == null ? '' : ' supplied'}" width="600" height="300" src="${assets.map}" alt="${esc(assets.mapAlt ?? t('Illustrative map, use Directions for the route','Peta ilustrasi, gunakan Tunjuk arah untuk laluan'))}">`;
    const heading = `<h2>${title}${variant === 'map' ? map : ''}</h2>`;
    const section = items => `${start}${heading}<div class="grid">${items.join('')}</div></section>`;
    switch (kind) {
      case 'hero': {
        const { product } = siteSource(locale);
        if (variant === 'poster') return `${start}<div><img width="1080" height="1080" src="${assets.poster}" alt="${esc(b.alt[locale])}"></div></section>`;
        const images = assets.hero;
        const art = variant === 'stack' ? `<img width="320" height="224" src="${assets.stack}" alt="${esc(b.alt[locale])}">` : `<picture>
          <source media="(min-width:1280px)" srcset="${images[2]}"><source media="(min-width:768px)" srcset="${images[1]}">
          <img alt="${esc(b.alt[locale])}" width="390" height="464" src="${images[0]}"></picture>`;
        return `${start}<div>${art}
          <article><small>${title}</small><h2>${field(product.independent ? 'headline' : 'product.'+product.sku, b.headline?.[locale] || product['name_'+locale])}</h2>
          <a class="order" href="${links[1][0]}">${esc(product['cta_'+locale])}${product.price_myr ? ' · RM '+esc(product.price_myr) : ''} ↗</a></article></div></section>`;
      }
      case 'menu': {
        const { groups, picks, badge, name, price, item } = siteMenuRows(locale,field,assets.picks);
        const cards = picks.map((p,i) => `<div class="pick" style="background:${make(p,locale,'square').bg}">
          <img width="320" height="224" alt="${esc(p['name_'+locale])}" src="${assets.picks[i]}">
          <div><small>${badge}</small><strong>${name(p)}</strong>${price(p)}</div></div>`);
        const chips = `<nav class="chips" aria-label="${t('Categories','Kategori')}">${groups.map((g,i) => `<a href="#cat${i}">${esc(t(...g.names))}</a>`).join('')}</nav>`;
        const lists = groups.map((g,i) => `<section class="category" id="cat${i}"><h3>${esc(t(...g.names))}</h3>${g.items.map(item).join('')}</section>`);
        const split = Math.ceil(lists.length / 2);
        const columns = variant === 'list' ? lists.join('') : [lists.slice(0,split), lists.slice(split)]
          .filter(column => column.length).map(column => `<div class="menu-stack">${column.join('')}</div>`).join('');
        return `${start}${heading}${cards.length ? `<div class="picks">${cards.join('')}</div>` : ''}${lists.length ? `${chips}<div class="grid">${columns}</div>` : ''}</section>`;
      }
      case 'hours': return section([`<div><small>${business.days === 'Mo-Sa' ? t('Mon–Sat','Isnin–Sabtu') : t('Every day','Setiap hari')}</small>${fact('hours')}
        <span id="openState" data-days="${esc(business.days)}"></span></div>`,
        `<address><small>${t('Our address','Alamat kami')}</small>${fact('address').replace('Kuala Lumpur','Kuala&nbsp;Lumpur')}<a href="${esc(links[3][0])}">${links[3][1]} ↗</a></address>`]);
      case 'contact': return section(links.map(([href,label,value]) =>
        `<a href="${esc(href)}"><strong>${label}</strong>${value}<i aria-hidden="true">↗</i></a>`));
      case 'gallery': return section(assets.gallery.map(({src,name}) => `<img width="1080" height="1080" src="${src}" alt="${esc(name)}">`));
      case 'testimonials': return section(['quote','second'].map(k => `<blockquote>${copy(k)}<small>${t('Example review','Contoh ulasan')}</small></blockquote>`));
      case 'promo': return `${start}<div>${heading}<strong>${copy('message')}</strong></div></section>`;
      case 'faq': return section([['question','answer'],['second','reply']].map(([q,a]) =>
        `<details><summary>${copy(q)}</summary><p>${copy(a)}</p></details>`));
      case 'location': return section([map,`<address>${fact('address')}<a href="${esc(links[3][0])}">${links[3][1]} ↗</a></address>`]);
      case 'footer': return `<footer id="footer" class="${variant}"><div><strong>${title}</strong>${phone}<a href="#top">${t('Top','Atas')} ↑</a></div></footer>`;
    }
  }).join('');
  const layouts = doc.site.breakpoints.map(width => siteLayout(width,locale));
  const css = layouts.map(({css},i) => i ? `@media(min-width:${doc.site.breakpoints[i]}px){${css}}` : css).join('');
  const { bg, ink, accent } = assets.identity;
  const style = `@font-face{font-family:DM;src:url('${assets.dm}');font-weight:100 1000}
    @font-face{font-family:Lilita;src:url('${assets.lilita}')} :root{--brand:${bg};--on-brand:${ink};--accent:${accent}}${siteStyle}${css}`;
  const action = business.whatsapp.replace(/\D/g,'') ? [links[1][0],t('Order on WhatsApp','Pesan melalui WhatsApp')] : [links[0][0],links[0][1]];
  const bar = editing ? '' : `<div class="dock"><a href="${action[0]}">${action[1]} ↗</a></div>`;
  return `<!doctype html><html lang="${locale}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
    <title>${esc(business.name)} · ${t('Café','Kafe')}</title><style>${style}</style><body><main>${head}${content}</main>${bar}</body></html>`;
}
