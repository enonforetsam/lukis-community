const siteFaces = ['DMSans','LilitaOne','Anton','PlayfairDisplay','JetBrainsMono'];
function siteFace(i) {
  if (i < 2) return siteFonts[i];
  if (!siteFonts[i]) {
    const view = new Uint8Array(wasm.memory.buffer, wasm.site_font(i-1,0), wasm.site_font(i-1,1));
    let data = '';
    for (let n=0; n<view.length; n+=16384) data += String.fromCharCode(...view.subarray(n,n+16384));
    siteFonts[i] = 'data:font/ttf;base64,' + btoa(data);
  }
  return siteFonts[i];
}

function siteSource(locale) {
  const product = siteHeroProduct(locale);
  return { product, board:sitePoster(locale)?.scene || design(product,locale,'square') };
}

function siteIdentity(board) {
  const byId = id => board.layers.find(l => l.id === id && !l.hidden);
  const font = (layer, fallback) => ({ sans:0, poster:1, condensed:2, serif:3, mono:4 })[layer?.font] ?? fallback;
  const title = byId('title') || board.layers.filter(l => l.kind === 'text' && !l.hidden).sort((a,b) => b.px-a.px)[0];
  const bg = board.bg;
  const ink = [title?.fill,'#221532','#fff8e5','#ffffff','#000000'].find(c => /^#[a-f0-9]{6}$/i.test(c) && inspectionRatio(c,bg) >= 4.5);
  return { bg, ink, accent:board.accent, heading:font(title,1), body:font(byId('brand'),0) };
}

const siteImageCache = new Map();
function siteAssets(locale, add) {
  const bands = siteBands(), has = kind => bands.find(b => b.kind === kind);
  const {product,board} = siteSource(locale), identity = siteIdentity(board);
  const prefix = add && locale === 'ms' ? '../' : '';
  const image = (name,source,draw) => {
    const path = `${name}-${locale}.svg`;
    if (add) { add(path,draw()); return prefix+path; }
    const cached = siteImageCache.get(path);
    if (cached?.source === source) return cached.src;
    const src = 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(draw())));
    siteImageCache.set(path,{source,src});
    return src;
  };
  const font = i => add ? prefix+siteFaces[i]+'.ttf' : siteFace(i);
  const assets = { identity, dm:font(identity.body), lilita:font(identity.heading), hero:[], picks:[], gallery:[] };
  const hero = has('hero');
  if (hero) {
    if (hero.variant === 'poster') assets.poster = image('full',board,() => render(board));
    else if (hero.variant === 'stack') assets.stack = image('stack',board,() => doc.site.poster ? render(board) : pickArt(product,locale));
    else assets.hero = doc.site.breakpoints.map(w => image(`hero-${w}`,doc.site.poster ? board : doc.scenes[key(product,locale,'square')] || product,
      () => doc.site.poster ? sitePosterArt(locale,w) : siteArt(product,locale,w)));
  }
  if (has('menu')) assets.picks = cafeMenu().picks.map((item,i) => image(`pick-${i}`,item,() => pickArt(item,locale)));
  if (has('gallery')) assets.gallery = doc.products.slice(0,3).map((p,i) => ({ name:p['name_'+locale],
    src:image(`print-${i}`,doc.scenes[key(p,locale,'square')] || p,() => render(design(p,locale,'square'))) }));
  if (has('location') || has('contact')?.variant === 'map') {
    const custom = doc.site.mapImage;
    if (custom && /^data:image\/webp;base64,UklGR[A-Za-z0-9+/]+=*$/.test(custom.src)) {
      assets.map = add ? prefix+'map.webp' : custom.src;
      assets.mapAlt = custom[locale] || '';
      if (add && locale === 'en') add('map.webp',Uint8Array.from(atob(custom.src.split(',')[1]), c => c.charCodeAt(0)));
    } else assets.map = image('map',identity.bg,() => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 300" width="600" height="300">
      <rect width="600" height="300" fill="#ebdfbf"/><path fill="none" stroke="#88bccb" stroke-width="33" d="M70 -10Q250 90 154 180T90 330"/>
      <g stroke="#fff8e5" stroke-width="17"><path d="M0 170L600 60M0 282L600 172M222 0L280 300M368 0L428 300M510 0L570 300M0 30L165 120"/></g>
      <path d="M300 212Q227 131 246 91a59 59 0 0 1 108 0Q373 131 300 212" fill="#221532"/><circle cx="300" cy="119" r="30" fill="${identity.bg}"/></svg>`);
  }
  return assets;
}
