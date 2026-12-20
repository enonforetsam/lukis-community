function cafeClock(page, now = new Date()) {
  const status = page.getElementById('openState');
  if (!status) return;
  const local = new Date(now.getTime() + 8 * 3600000);
  const time = local.toISOString().slice(11,16);
  const match = status.previousElementSibling.textContent.match(/^(\d\d:\d\d)\s*[-–]\s*(\d\d:\d\d)$/);
  if (!match) return;
  const wraps = match[2] < match[1];
  const day = (local.getUTCDay()+7-(wraps && time < match[2] ? 1 : 0))%7;
  const open = (day !== 0 || status.dataset.days !== 'Mo-Sa') &&
    (wraps ? time >= match[1] || time < match[2] : time >= match[1] && time < match[2]);
  const ms = page.documentElement.lang === 'ms';
  const monday = status.dataset.days === 'Mo-Sa' && (local.getUTCDay() === 0 || (local.getUTCDay() === 6 && time >= match[1]));
  const next = monday ? (ms ? 'Isnin ' : 'Mon ') : '';
  status.textContent = open ? (ms ? 'Buka sekarang' : 'Open now') :
    (ms ? 'Tutup sekarang · buka ' : 'Closed now · opens ') + next + match[1];
}

function siteLive() {
  let timer;
  function tick() {
    clearTimeout(timer);
    if (document.hidden) return;
    cafeClock(document);
    timer = setTimeout(tick,60000-Date.now()%60000);
  }
  document.addEventListener('visibilitychange',tick);
  tick();
  const sections = [...document.querySelectorAll('.category')];
  const chips = [...document.querySelectorAll('.chips a')];
  let previous = -1, frame = 0, clearance = 64;
  function reveal(chip) {
    if (!chip) return;
    const nav = chip.parentElement;
    const bounds = nav.getBoundingClientRect(), link = chip.getBoundingClientRect();
    // Keep the page's vertical position while revealing a horizontally clipped link.
    const left = Math.min(0,link.left-bounds.left) || Math.max(0,link.right-bounds.right);
    if (left) nav.scrollBy({left,behavior:'instant'});
  }
  chips.forEach(chip => chip.addEventListener('focus',() => reveal(chip)));
  function current() {
    frame = 0;
    const active = Math.max(0,sections.findLastIndex(s => s.getBoundingClientRect().top <= clearance + 36));
    if (active === previous) return;
    chips[previous]?.removeAttribute('aria-current');
    chips[active]?.setAttribute('aria-current','location');
    previous = active;
    if (!chips.some(chip => chip.matches(':focus-visible'))) reveal(chips[active]);
  }
  window.addEventListener('scroll',() => { frame ||= requestAnimationFrame(current); },{passive:true});
  const phone = window.matchMedia('(max-width:767px)');
  const ms = document.documentElement.lang === 'ms';
  for (const section of sections) {
    const items = [...section.querySelectorAll('.item')];
    if (items.length <= 5) continue;
    const extra = items.slice(5);
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'menuMore';
    button.setAttribute('aria-controls',extra.map((item,i) => item.id = section.id+'-extra-'+i).join(' '));
    let expanded = false;
    function render() {
      for (const item of extra) item.classList.toggle('folded',phone.matches && !expanded);
      if (!phone.matches) {
        if (document.activeElement === button) {
          const heading = section.querySelector('h3');
          heading.tabIndex = -1;
          heading.focus();
        }
        return button.remove();
      }
      button.setAttribute('aria-expanded',String(expanded));
      button.textContent = expanded ? (ms ? 'Lihat kurang' : 'Show less') :
        (ms ? 'Lihat semua ' : 'See all ') + items.length;
      button.setAttribute('aria-label',button.textContent+' · '+section.querySelector('h3').textContent);
      if (!button.parentNode) section.insertBefore(button,extra[0]);
    }
    button.addEventListener('click',() => {
      expanded = !expanded;
      render();
      current();
    });
    phone.addEventListener('change',render);
    render();
  }
  phone.addEventListener('change',current);
  if (chips.length && window.ResizeObserver) {
    const nav = chips[0].parentElement;
    new ResizeObserver(() => {
      clearance = Math.max(64,nav.offsetHeight);
      document.documentElement.style.setProperty('--chip-clearance',clearance+'px');
      current();
    }).observe(nav);
  }
  window.addEventListener('resize',() => {
    current();
    reveal(chips.find(chip => chip.matches(':focus-visible')) || chips[previous]);
  });
  current();
}

function siteMetadata(locale, prefix) {
  const b = { ...doc.business, name:doc.site.poster?.brand || doc.business.name };
  const schema = {
    '@context': 'https://schema.org', '@type': 'Restaurant', name: b.name,
    telephone: b.phone, address: b.address, email: b.email, openingHours: b.days + ' ' + b.hours.replace('–','-'),
  };
  if (siteBands().some(b => b.kind === 'menu')) {
    const { descriptions } = menuSettings();
    schema.hasMenu = {
      '@type': 'Menu', inLanguage: locale,
      hasMenuSection: cafeMenu().groups.map(group => ({
        '@type': 'MenuSection', name: group.names[locale === 'ms' ? 1 : 0],
        hasMenuItem: group.items.map(p => ({
          '@type': 'MenuItem', name: p['name_'+locale], description: descriptions[p.sku][locale] || undefined,
          offers: { '@type': 'Offer', price: p.price_myr, priceCurrency: 'MYR' },
        })),
      })),
    };
  }
  return `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; font-src 'self' file:; img-src 'self' file:; script-src 'self' file:; style-src 'unsafe-inline'; base-uri 'none'">
    <script defer src="${prefix}hours.js"></script>
    <meta name="description" content="${esc(b.name+' · '+b.address+' · '+b.hours)}">
    <meta property="og:title" content="${esc(b.name)}"><meta property="og:image" content="${prefix}poster-${locale}.png">
    <link rel="icon" href="${prefix}cup.png">
    <link rel="alternate" hreflang="en" href="${prefix}index.html"><link rel="alternate" hreflang="ms" href="${prefix}ms/index.html">
    <script type="application/ld+json">${JSON.stringify(schema).replaceAll('<','\\u003c')}</script>`;
}

async function sitePng(svg, side) {
  const image = new Image();
  image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = side;
  const ctx = canvas.getContext('2d');
  const scale = side / Math.max(image.naturalWidth,image.naturalHeight);
  const w = image.naturalWidth*scale, h = image.naturalHeight*scale;
  ctx.fillStyle = '#fff8e5';
  ctx.fillRect(0,0,side,side);
  ctx.drawImage(image,(side-w)/2,(side-h)/2,w,h);
  const blob = await new Promise(resolve => canvas.toBlob(resolve));
  return new Uint8Array(await blob.arrayBuffer());
}

async function siteFiles() {
  const files = [], images = [];
  const add = (path, value) => files.push([path, typeof value === 'string' ? enc.encode(value) : value]);
  const licenses = __SITE_LICENSES__;
  add('hours.js', `${cafeClock.toString()}\n(${siteLive.toString()})();`);
  const used = new Set();
  for (const locale of doc.site.locales) {
    const ms = locale === 'ms', prefix = ms ? '../' : '';
    const assets = siteAssets(locale,add);
    for (const i of [assets.identity.body,assets.identity.heading]) if (!used.has(i)) {
      const face = siteFaces[i];
      add(face+'.ttf', Uint8Array.from(atob(siteFace(i).split(',')[1]), c => c.charCodeAt(0)));
      add(face+'-OFL.txt', licenses[face]);
      used.add(i);
    }
    const {product,board:poster} = siteSource(locale);
    if (!ms) {
      const art = poster.layers.find(l => l.kind === 'art');
      images.push(['cup.png',render(art ? {...poster,width:1080,height:1080,size:'custom',layers:[{...art,x:0,y:162,w:1080,h:756}]} : poster),64]);
    }
    images.push([`poster-${locale}.png`,render(poster),1080]);
    const html = sitePage(locale, assets).replace('<title>', () => siteMetadata(locale,prefix)+'<title>');
    add((ms ? 'ms/' : '')+'index.html',html);
  }
  for (const [path, svg, side] of images) add(path, await sitePng(svg,side));
  return files;
}
