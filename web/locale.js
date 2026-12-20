// Interface locale belongs to this browser. "lang" belongs to the selected
// artboard. Changing one must never edit the other or start an autosave.
const interfacePreference = 'lukis.uiLanguage';
let uiLanguage = (() => {
  const linked = location.protocol === 'file:' && new URLSearchParams(location.search).get('uiLanguage');
  try {
    if (linked === 'en' || linked === 'ms') {
      localStorage.setItem(interfacePreference, linked);
      const clean = new URL(location.href);
      clean.searchParams.delete('uiLanguage');
      try { history.replaceState(history.state, '', clean); } catch {}
    }
    else if (localStorage.getItem(interfacePreference) === 'ms') return 'ms';
  } catch {} // Private browsing and blocked file storage still allow in-session changes.
  return linked === 'ms' ? 'ms' : 'en';
})();
document.documentElement.lang = uiLanguage;

function interfaceLabel(text) {
  if (uiLanguage !== 'ms' || !text) return text;
  const word = text.trim();
  const mapped = Object.hasOwn(interfaceWords, word) ? interfaceWords[word] : '';
  if (mapped) return text.replace(word, () => mapped);
  // Variable quantities and shortcut hints aren't separate catalogue entries.
  return text.replace(/^(\d+ \/ \d+) approved$/, '$1 diluluskan')
    .replace(/^([\d,]+) icons?$/, '$1 ikon')
    .replace(/^([\d,]+) templates?$/, '$1 templat')
    .replace(/^See all ([\d,]+)$/, 'Lihat semua $1')
    .replace(/^Show more · ([\d,]+) left$/, 'Lagi · baki $1')
    .replace(/^(\d+) selected$/, '$1 dipilih')
    .replace(/^(\d+) layers?$/, '$1 lapisan')
    .replace(/^(\d+) of (\d+) approved in this group$/, '$1 daripada $2 diluluskan dalam kumpulan ini')
    .replace(/^(Portrait|Story|Square) · (\d+) layers?$/, (_, size, count) =>
      interfaceLabel(size) + ' · ' + count + ' lapisan')
    .replace(/^(1080 × \d+ px · \d+) visible layers$/, '$1 lapisan kelihatan')
    .replace(/^Details for (.+)$/, 'Butiran $1')
    .replace(/^(.+?) (\([^()]+\))$/, (all, label, keys) =>
      Object.hasOwn(interfaceWords, label) ? interfaceWords[label] + ' ' + keys : all);
}

const interfaceLocale = (() => {
  const flags = {"en":"<svg viewBox=\"0 0 60 40\" aria-hidden=\"true\"><path fill=\"#012169\" d=\"M0 0h60v40H0z\"/><path stroke=\"white\" stroke-width=\"8\" d=\"M0 0l60 40M0 40L60 0\"/><path stroke=\"#c8102e\" stroke-width=\"3\" d=\"M-2 1l30 20m4-2 30 20M2 41l30-20m-4-2L58-1\"/><path stroke=\"white\" stroke-width=\"13\" d=\"M30 0v40M0 20h60\"/><path stroke=\"#c8102e\" stroke-width=\"8\" d=\"M30 0v40M0 20h60\"/></svg>","ms":"<svg viewBox=\"0 0 42 28\" aria-hidden=\"true\"><path fill=\"#fff\" d=\"M0 0h42v28H0z\"/><path stroke=\"#dc1427\" stroke-width=\"2\" d=\"M0 1h42M0 5h42M0 9h42M0 13h42M0 17h42M0 21h42M0 25h42\"/><path fill=\"#011e66\" d=\"M0 0h22v16H0z\"/><path fill=\"#ffcf00\" d=\"M11.5 2.2a6.25 6.25 0 1 0 0 11.6 5.6 5.6 0 1 1 0-11.6M14.4 3.0 14.8 6.1 16.6 3.5 15.6 6.4 18.3 4.9 16.2 7.1 19.3 6.9 16.4 8.0 19.3 9.1 16.2 8.9 18.3 11.1 15.6 9.6 16.6 12.5 14.8 9.9 14.4 13.0 14.0 9.9 12.2 12.5 13.2 9.6 10.5 11.1 12.6 8.9 9.5 9.1 12.4 8.0 9.5 6.9 12.6 7.1 10.5 4.9 13.2 6.4 12.2 3.5 14.0 6.1Z\"/></svg>"};
  const trigger = document.getElementById('uiLanguage');
  const menu = document.getElementById('uiLanguageMenu');
  const options = [...menu.querySelectorAll('[data-ui-language]')];
  const attributes = ['aria-label', 'placeholder', 'title'];
  // Some older panels still construct controls as HTML. Localize exact UI
  // phrases only, never input values, artwork, product lists or editable names.
  // Keep the original on the node so two English labels may share a translation.
  const original = new WeakMap();
  const skip = [
    'script','style','svg','canvas','iframe','pre','code','kbd','textarea','[contenteditable]',
    '[translate=no]','#uiLanguage','#uiLanguageMenu','#projectName','#boardtitle','#products',
    '#poster','#hit','#neighbors','#inlineText','#guides','#measure','#tasteOverlay',
    '.ly-name','#layerPanel h3','.pageItem','.template','.assetCell .element','.fontSample',
    '#font','#copyText','#campaignToggle small','#quickTitle + small','.brandCompare',
    '#siteCanvas','.guestNote','.guestCursor','.agentFrame','#chatPrompt','#guestCheck','.dirMsg',
    '.taste li','#palettePreview','#templateCount','#choices [data-template]',
    '#try-en','#try-ms','#campaignBody [data-lang]','#quickSheet [data-lang]',
    '#bulkLanguageLabel ~ [role=group]','option:not([value])',
  ].join(',');
  function label(node, key) {
    const value = key ? node.getAttribute(key) : node.data;
    if (!value) return;
    const entries = original.get(node);
    const entry = entries?.[key];
    if (entry?.shown === value && uiLanguage === 'ms') return;
    const source = entry?.shown === value ? entry.source : value;
    const shown = interfaceLabel(source);
    if (value === shown) return;
    if (uiLanguage === 'ms') {
      const saved = entries || {};
      saved[key] = {source, shown};
      if (!entries) original.set(node, saved);
    } else if (entries) delete entries[key];
    if (key) node.setAttribute(key, shown);
    else node.data = shown;
  }
  function visit(root) {
    const el = root.nodeType === Node.TEXT_NODE ? root.parentElement : root;
    if (!el?.isConnected || !el.closest || el.closest(skip)) return;
    function walk(node) {
      if (node.nodeType === Node.TEXT_NODE) {
        if (node.length < 1800 && node.data.trim()) label(node, '');
        return;
      }
      if (node.nodeType !== Node.ELEMENT_NODE || node.matches(skip)) return;
      for (const key of attributes) if (node.hasAttribute(key)) label(node, key);
      for (let child = node.firstChild; child; child = child.nextSibling) walk(child);
    }
    walk(root);
  }
  const observer = new MutationObserver(changes => {
    for (const change of changes) {
      if (change.type === 'childList') {
        for (const node of change.addedNodes) visit(node);
      } else if (change.type === 'characterData') visit(change.target);
      else if (change.target.isConnected && !change.target.closest(skip))
        label(change.target, change.attributeName);
    }
  });
  function refresh(restore = false) {
    const ms = uiLanguage === 'ms';
    document.documentElement.lang = uiLanguage;
    const title = ms ? 'Bahasa antara muka' : 'Interface language';
    trigger.querySelector('.uiFlag').innerHTML = flags[uiLanguage];
    trigger.querySelector('b').textContent = ms ? 'BM' : 'EN';
    trigger.title = ms ? 'Tukar bahasa antara muka' : 'Change interface language';
    trigger.setAttribute('aria-label', title + (ms ? ' · Bahasa Melayu' : ' · English'));
    menu.querySelector('strong').textContent = title;
    menu.setAttribute('aria-label', title);
    for (const option of options) {
      const id = option.dataset.uiLanguage;
      option.querySelector('.uiFlag').innerHTML = flags[id];
      option.setAttribute('aria-checked', String(id === uiLanguage));
    }
    if (ms || restore) visit(document.body);
    if (ms) observer.observe(document.body, {
      subtree:true, childList:true, characterData:true, attributes:true, attributeFilter:attributes,
    });
  }
  function choose(next) {
    if (next !== 'en' && next !== 'ms') return;
    try { localStorage.setItem(interfacePreference, next); } catch {}
    if (next === uiLanguage) return;
    observer.disconnect();
    uiLanguage = next;
    // Refresh only interface controls. Don't touch the canvas, camera, project,
    // undo stack, campaign locale, template search, or pending document writes.
    if (doc && wasm) {
      const scroll = $('panel').scrollTop;
      panel();
      $('panel').scrollTop = scroll;
      if (section === 'pages' || (section === 'templates' && $('cats'))) {
        const list = $('tiles'), top = list.scrollTop;
        tiles();
        list.scrollTop = top;
      }
      showObjectActions();
      if (quickOpen) { quickLabels(); quickPaint(); }
      if ($('makeSite')) {
        $('makeSite').textContent = uxText('Make site', 'Bina laman');
        $('makeSite').title = uxText('Make a website from this poster', 'Bina laman web daripada poster ini');
        $('makeSite').setAttribute('aria-label', $('makeSite').title);
      }
      if (document.body.dataset.mode === 'site' && $('siteTools')) {
        $('sitePanel').lang = uiLanguage;
        siteToolbar();
        siteActions();
      }
    }
    refresh(true);
  }
  function close(refocus = false) {
    menu.hidden = true;
    trigger.setAttribute('aria-expanded','false');
    if (refocus) trigger.focus({preventScroll:true});
  }
  function open() {
    menu.hidden = false;
    trigger.setAttribute('aria-expanded', 'true');
    const box = trigger.getBoundingClientRect();
    menu.style.left = Math.max(8, Math.min(box.left, innerWidth - menu.offsetWidth - 8)) + 'px';
    menu.style.top = box.bottom + 5 + 'px';
    options.find(b => b.dataset.uiLanguage === uiLanguage).focus({preventScroll:true});
  }
  function start() {
    refresh();
    trigger.onclick = () => menu.hidden ? open() : close(true);
    for (const option of options) option.onclick = () => {
      close(true);
      choose(option.dataset.uiLanguage);
    };
    const outside = e => {
      if (!menu.hidden && !menu.contains(e.target) && !trigger.contains(e.target)) close();
    };
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('focusin', outside);
    window.addEventListener('resize', () => { if (!menu.hidden) close(true); });
    window.addEventListener('keydown', e => {
      if (menu.hidden) {
        if (e.target !== trigger || !['ArrowDown','ArrowUp'].includes(e.key)) return;
        e.preventDefault(); e.stopImmediatePropagation(); open(); return;
      }
      e.stopImmediatePropagation();
      if (e.key === 'Tab') { close(true); return; }
      if (e.key === 'Escape') { e.preventDefault(); close(true); return; }
      if (['Home','End','ArrowDown','ArrowUp'].includes(e.key)) {
        e.preventDefault();
        const active = options.indexOf(document.activeElement);
        options[e.key === 'Home' ? 0 : e.key === 'End' ? 1 : 1 - Math.max(active, 0)].focus();
      }
    }, true);
  }
  return {start, choose};
})();
