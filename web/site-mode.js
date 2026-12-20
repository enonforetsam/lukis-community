const siteFonts = [...document.styleSheets].flatMap(s => [...s.cssRules])
  .filter(rule => rule.type === CSSRule.FONT_FACE_RULE)
  .map(rule => rule.style.src.match(/data:font[^"')]+/)?.[0]).filter(Boolean);
let siteWidth = 390, siteLocale = 'en', siteSelection = 'hero';
const siteText = (en, ms) => siteLocale === 'en' ? en : ms;

function siteUpdate(fn) {
  edit(fn);
  showSite();
}

function editSiteField(element) {
  const initial = element.textContent;
  element.setAttribute('role','textbox');
  element.contentEditable = 'plaintext-only';
  element.focus();
  element.ownerDocument.getSelection().selectAllChildren(element);
  element.onkeydown = e => {
    if (e.key === 'Escape') element.textContent = initial;
    if (['Enter','Escape'].includes(e.key)) {
      e.preventDefault();
      const band = element.closest('main>*');
      const selector = `[data-field="${CSS.escape(element.dataset.field)}"]`;
      // Featured cards and full menu rows share product and price keys.
      siteFocus = [band.id,selector,[...band.querySelectorAll(selector)].indexOf(element)];
      element.blur();
    }
  };
  element.onblur = () => {
    element.onkeydown = element.onblur = null;
    element.setAttribute('role','button');
    element.contentEditable = 'false';
    const value = element.textContent.trim().slice(0,120);
    element.textContent = initial;
    if (!value || value === initial) {
      if (siteFocus) element.focus();
      siteFocus = null;
      return;
    }
    const [type, key] = element.dataset.field.split('.');
    if (type === 'biz') return siteUpdate(() => {
      if (key === 'name' && doc.site.poster?.brand) doc.site.poster.brand = value;
      else changeBusiness(key, value);
    });
    if (type === 'headline') return siteUpdate(() => {
      const hero = siteBands().find(b => b.kind === 'hero');
      hero.headline ??= {};
      hero.headline[siteLocale] = value;
    });
    if (type === 'title' || type === 'copy') return siteUpdate(() => {
      const band = siteBands().find(b => b.kind === siteSelection);
      band[key || 'title'][siteLocale] = value;
      if (type === 'title') (band.editedTitle ??= {})[siteLocale] = true;
    });
    const price = type === 'price';
    if (price && !/^\d{1,6}(\.\d{1,2})?$/.test(value)) {
      siteFocus = null;
      element.focus();
      return toast(siteText('Use a price like 12.90','Gunakan harga seperti 12.90'));
    }
    const rows = doc.products.map(p => p.sku !== key ? p : { ...p,
      [price ? 'price_myr' : 'name_' + siteLocale]: price ? Number(value).toFixed(2) : value });
    try { updateCampaign(rows, 'all'); } catch (e) { error(e); }
    showSite();
  };
}

let siteFocus, siteNoticeTimer;
function resizeSiteFrame() {
  const frame = $('siteFrame');
  if (!frame || document.body.dataset.mode !== 'site') return;
  frame.width = siteWidth;
  frame.style.zoom = Math.min(1,$('siteCanvas').clientWidth / siteWidth);
  const main = frame.contentDocument?.querySelector('main');
  if (main) frame.height = Math.ceil(main.getBoundingClientRect().height);
}

function siteToolbar() {
  const t = siteText;
  const tools = $('siteTools');
  if (!tools.children.length) {
    tools.innerHTML = '<strong></strong>' + doc.site.breakpoints.map(w => `<button data-width="${w}"></button>`).join('') +
      doc.site.locales.map(k => `<button data-locale="${k}">${k.toUpperCase()}</button>`).join('') +
      '<button id="siteExport" class="primary"></button>';
    new ResizeObserver(resizeSiteFrame).observe($('siteCanvas'));
  }
  tools.querySelector('strong').textContent = t('Home · Select text to edit','Utama · Pilih teks untuk disunting');
  tools.querySelectorAll('[data-width]').forEach((b,i) => {
    b.textContent = [t('Phone','Telefon'),'Tablet',t('Desktop','Komputer')][i];
    b.setAttribute('aria-pressed', Number(b.dataset.width) === siteWidth);
  });
  for (const b of tools.querySelectorAll('[data-locale]')) b.setAttribute('aria-pressed',b.dataset.locale === siteLocale);
  $('siteExport').textContent = t('Export','Eksport') + ' ZIP';
  $('export').setAttribute('aria-label',t('Export','Eksport'));
  $('export').lastChild.textContent = t('Export','Eksport');
  $('modes').querySelector('[data-mode=site]').textContent = t('Site','Laman');
  $('modes').querySelector('[data-mode=design]').textContent = t('Design','Reka');
  tools.onclick = e => {
    const { width, locale } = e.target.dataset;
    if (width) {
      siteWidth = Number(width);
      siteToolbar();
      resizeSiteFrame();
    } else if (locale) {
      siteLocale = locale;
      showSite();
    }
  };
}
function showSite() {
  if (document.body.dataset.mode !== 'site') return;
  if (!doc.site) edit(initSite);
  const t = siteText, l = siteLocale;
  const panel = $('sitePanel') || document.body.appendChild(document.createElement('section'));
  panel.id = 'sitePanel';
  if (!panel.children.length) panel.innerHTML = '<div id="siteTools"></div><div id="siteStatus" role="status"></div><div id="siteCanvas"></div><div id="siteActions"></div>';
  panel.lang = siteLocale;
  siteToolbar();
  siteActions();
  $('siteExport').onclick = async e => {
    const button = e.currentTarget;
    button.disabled = true;
    clearTimeout(siteNoticeTimer);
    $('siteStatus').textContent = t('Preparing ZIP…','Menyediakan ZIP…');
    try {
      const files = await siteFiles();
      const issues = await siteCheck(files);
      if (issues.length) throw Error(issues.join(' · '));
      download('Lukis-Site.zip', zip(files), 'application/zip');
      $('siteStatus').textContent = t('Download started','Muat turun bermula');
    } catch (err) { $('siteStatus').textContent = ''; error(err); }
    finally {
      button.disabled = false;
      siteNoticeTimer = setTimeout(() => { $('siteStatus').textContent = ''; },3500);
    }
  };
  const frame = $('siteFrame') || $('siteCanvas').appendChild(document.createElement('iframe'));
  frame.id = 'siteFrame';
  frame.title = t('Home page','Halaman utama');
  frame.width = siteWidth;
  frame.onload = async () => {
    const page = frame.contentDocument;
    await page.fonts.ready;
    if (frame.contentDocument !== page || !page.querySelector('main')) return;
    cafeClock(page);
    resizeSiteFrame();
    page.onclick = e => {
      if (!e.target.closest('summary')) e.preventDefault();
      const band = e.target.closest('main>*');
      if (band && band.id !== 'top') {
        siteSelection = band.id;
        siteActions();
      }
      const field = e.target.closest('[data-field]');
      if (field && !field.isContentEditable) editSiteField(field);
    };
    const fields = {
      name: t('Business name','Nama perniagaan'), phone: t('Phone','Telefon'), email: t('Email','E-mel'),
      whatsapp: 'WhatsApp', address: t('Address','Alamat'), hours: t('Hours','Waktu'),
      price: t('Price','Harga'), product: t('Product','Produk'), title: t('Heading','Tajuk'), copy:t('Text','Teks'), headline:t('Headline','Tajuk utama'),
    };
    for (const a of [...page.links]) a.removeAttribute('href');
    page.querySelectorAll('[data-field]').forEach(el => {
      const [kind,key] = el.dataset.field.split('.');
      el.tabIndex = 0;
      el.setAttribute('role','button');
      el.setAttribute('aria-label',t('Edit ','Sunting ') + fields[kind === 'biz' ? key : kind] + ': ' + el.textContent);
    });
    if (siteFocus) {
      const [id,selector,index] = siteFocus;
      siteFocus = null;
      page.getElementById(id)?.querySelectorAll(selector)[index]?.focus({preventScroll:true});
    }
    page.onkeydown = e => {
      if (!e.target.isContentEditable && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        $(e.shiftKey ? 'redo' : 'undo').click();
      }
      if (['Enter',' '].includes(e.key) && !e.defaultPrevented && !e.target.isContentEditable) {
        e.preventDefault();
        e.target.click();
      }
    };
  };
  try {
    frame.srcdoc = sitePage(l,siteAssets(l),true);
  } catch (e) { error(e); }
}
editorModes.sitePanel = showSite;
