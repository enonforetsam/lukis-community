function siteContrast(node) {
  const css = el => el.ownerDocument.defaultView.getComputedStyle(el);
  const lum = color => color.match(/\d+/g).slice(0,3).reduce((sum,n,i) => {
    const c = n / 255;
    return sum + [.2126,.7152,.0722][i] * (c <= .04045 ? c/12.92 : ((c+.055)/1.055)**2.4);
  }, .05);
  const fg = lum(css(node).color);
  while (node.parentElement && css(node).backgroundColor === 'rgba(0, 0, 0, 0)') node = node.parentElement;
  const bg = lum(css(node).backgroundColor);
  return Math.max(fg/bg,bg/fg);
}

function siteAudit(page) {
  const issues = [], t = siteText;
  const all = selector => [...page.querySelectorAll(selector)];
  if (!page.documentElement.lang || all('h1').length !== 1 || !page.querySelector('main'))
    issues.push(t('Check page language and heading','Semak bahasa dan tajuk halaman'));
  if (all('img').some(img => !img.alt.trim())) issues.push(t('Add image alt text','Tambah teks alternatif imej'));
  if (all('a[href^="#"]').some(a => !page.getElementById(a.getAttribute('href').slice(1))))
    issues.push(t('Broken page link','Pautan halaman rosak'));
  const targets = all('a,summary').filter(a => a.getClientRects().length);
  if (targets.some(a => a.offsetWidth < 44 || a.offsetHeight < 44))
    issues.push(t('Link smaller than 44 px','Pautan lebih kecil daripada 44 px'));
  const text = all('body *').filter(el => el.getClientRects().length && [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()));
  const contrast = Math.min(...text.map(siteContrast));
  if (contrast < 4.5) issues.push(t('Increase contrast','Tingkatkan kontras'));
  return { issues, contrast, targets: targets.length, images: all('img').length };
}

function siteResources(path, source, entries, issues) {
  const t = siteText, base = new URL(path,'https://archive.invalid/');
  const broken = t('Broken page link','Pautan halaman rosak');
  function check(value, expected) {
    const ref = value?.trim() || '';
    if (!expected && /^(?:data:|#)/i.test(ref)) return;
    if (/^(?:[a-z][\w+.-]*:|[/\\]{2})/i.test(ref)) {
      issues.add(t('This page loads files from another site.','Halaman ini memuatkan fail dari laman lain.'));
      return;
    }
    let target;
    try {
      const url = new URL(ref,base);
      if (ref && url.origin === base.origin) target = decodeURIComponent(url.pathname.slice(1));
    } catch { /* A malformed path has no archive entry. */ }
    if (expected && (target !== expected || !entries.has(target))) issues.add(path+': '+broken);
    else if (!entries.has(target)) issues.add(path+': '+t('File not found','Fail tidak ditemui')+' – '+ref);
  }
  function css(text) {
    const clean = text.replace(/\/\*[\s\S]*?\*\//g,'');
    for (const match of clean.matchAll(/(?:url\s*\(\s*|@import\s*(?=["']))(?:"([^"]*)"|'([^']*)'|([^)]*))/gi))
      check(match[1] ?? match[2] ?? match[3]);
  }
  if (/\.css$/i.test(path)) return css(source);
  // Template content stays inert even for images and stylesheet imports.
  const template = document.createElement('template');
  template.innerHTML = source;
  const all = selector => template.content.querySelectorAll(selector);
  if ([...all('h1,h2,h3,summary,.item strong')].some(el => !el.textContent.trim()))
    issues.add(path+': '+t('Missing translation','Terjemahan tiada'));
  for (const attr of ['src','poster','imagesrcset','srcset']) {
    for (const el of all(`[${attr}]`)) {
      const value = el.getAttribute(attr);
      if (!attr.endsWith('srcset')) check(value);
      else {
        // A data URL's first comma belongs to the URL, not the candidate list.
        for (const item of value.matchAll(/(?:^|,)\s*(data:[^,\s]*,[^,\s]*|[^,\s]+)[^,]*/gi)) check(item[1]);
      }
    }
  }
  for (const el of all('style')) css(el.textContent);
  for (const el of all('[style]')) css(el.getAttribute('style'));
  for (const el of all('link[href]:not([hreflang])')) check(el.getAttribute('href'));
  for (const el of all('meta[property="og:image"]')) check(el.getAttribute('content'));
  for (const el of all('a[href]:not(.locale):not([hreflang])')) {
    const href = el.getAttribute('href').trim();
    if (!/^(?:#|[a-z][\w+.-]*:|\/\/)/i.test(href)) check(href);
  }
  for (const el of all('a.locale, a[hreflang], link[hreflang]')) {
    const lang = el.getAttribute('hreflang') || el.lang;
    if (!doc.site.locales.includes(lang)) issues.add(path+': '+broken);
    else check(el.getAttribute('href'),lang === 'en' ? 'index.html' : 'ms/index.html');
  }
}

async function siteCheck(files) {
  const issues = new Set(), t = siteText;
  const entries = new Map(files);
  if (entries.size !== files.length) issues.add(t('Two files share the same location and name.','Dua fail di lokasi yang sama mempunyai nama yang sama.'));
  if (files.reduce((sum,[,data]) => sum + data.length,0) > 3000000)
    issues.add(t('Page too large','Halaman terlalu besar'));
  const invalid = new Set();
  for (const [path,bytes] of entries) {
    if (!/\.(?:html|css)$/i.test(path)) continue;
    const found = new Set();
    siteResources(path,dec.decode(bytes),entries,found);
    if (found.size) invalid.add(path);
    for (const issue of found) issues.add(issue);
  }
  const frame = document.createElement('iframe');
  frame.setAttribute('sandbox','allow-same-origin');
  frame.style.cssText = 'position:fixed;left:-3000px;top:0;visibility:hidden;border:none';
  document.body.append(frame);
  try {
    for (const locale of doc.site.locales) {
      const name = locale === 'en' ? 'index.html' : 'ms/index.html';
      const bytes = entries.get(name);
      if (!bytes || siteBands().some(b => !b.title[locale]?.trim()) || doc.products.some(p => !p['name_'+locale]?.trim())) {
        issues.add(locale+': '+t('Missing translation','Terjemahan tiada'));
        continue;
      }
      if (bytes.length > 150000)
        issues.add(t('Page too large','Halaman terlalu besar'));
      if (invalid.has(name)) continue;
      const html = dec.decode(bytes);
      // Use embedded fonts and omit fetchable markup: the ZIP does not exist on disk yet.
      const preview = html.replace(/<script defer [^>]*><\/script>|<meta http-equiv=[^>]*>|<link [^>]*>|<source [^>]*>| src="[^"]*"/g,'')
        .replace(/url\('\s*(?:\.\.\/)?(\w+)\.ttf'\)/g,(_,face) => `url('${siteFace(siteFaces.indexOf(face))}')`);
      const policy = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; font-src data:; base-uri 'none'">`;
      await new Promise(resolve => { frame.onload = resolve; frame.srcdoc = preview.replace(/<html\b[^>]*>/i,'$&'+policy); });
      await frame.contentDocument.fonts.ready;
      for (const width of doc.site.breakpoints) {
        frame.width = width;
        const { issues: found } = siteAudit(frame.contentDocument);
        for (const issue of found) issues.add(`${locale} ${width}: ${issue}`);
      }
    }
  } finally { frame.remove(); }
  return [...issues];
}
