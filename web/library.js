const templateCategoriesMs = { All: 'Semua', Food: 'Makanan', Events: 'Acara', Brand: 'Jenama', Social: 'Sosial', Shop: 'Kedai', Services: 'Servis', Notices: 'Notis' };
function templateCategory(category, language) {
  if (language === 'ms') return templateCategoriesMs[category] || category;
  return category === 'TikTok Cover' ? 'TikTok cover' : category;
}
Object.assign(templateCategoriesMs, {
  'WhatsApp catalogue': 'Katalog WhatsApp', 'Instagram carousel': 'Slaid Instagram',
  'WhatsApp Status': 'Status WhatsApp', 'TikTok Cover': 'Muka depan TikTok',
  'Instagram Story': 'Cerita Instagram',
});
const templateSearchTerms = (t) => [t.name, t.nameMs, t.ms, t.category, t.preferredSize,
  templateCategory(t.category, 'en'), templateCategory(t.category, 'ms'),
  t.category === 'Services' ? 'Perkhidmatan' : ''].join(' ');
const rail = [
  ['templates', 'Templates', 'library'],
  ['elements', 'Elements', 'shapes'],
  ['icons', 'Icons', 'star'],
  ['photos', 'Photos', 'photo'],
  ['type', 'Text', 'text'],
  ['products', 'Products', 'box'],
  ['pages', 'Pages', 'pages'],
];
let section = 'templates',
  filterBy = 'All',
  styleName = 'regular',
  q = '';
// Grouped as sans, serif, display, script and mono. Keep in step with
// TYPEFACES in src/outline.rs, which holds the outlines.
const typefaces = [
  ['sans', 'DM Sans'],
  ['geometric', 'Outfit'],
  ['rounded', 'Fredoka'],
  ['serif', 'Playfair Display'],
  ['fatface', 'Abril Fatface'],
  ['inscription', 'Cinzel'],
  ['slab', 'Alfa Slab One'],
  ['poster', 'Lilita One'],
  ['condensed', 'Anton'],
  ['caps', 'Bebas Neue'],
  ['retro', 'Righteous'],
  ['comic', 'Bangers'],
  ['tech', 'Orbitron'],
  ['neon', 'Monoton'],
  ['script', 'Pacifico'],
  ['brush', 'Kaushan Script'],
  ['calligraphy', 'Great Vibes'],
  ['mono', 'JetBrains Mono'],
];
// Variable weight axes as [lowest, highest, automatic].
const faceAxes = {
  sans: [100, 1000, 850],
  geometric: [100, 900, 700],
  rounded: [300, 700, 600],
  serif: [400, 900, 650],
  inscription: [400, 900, 700],
  tech: [400, 900, 800],
  mono: [100, 800, 500],
};
// Single-weight display faces. Bold uses a measured synthetic stroke.
const fixedFaces = typefaces.map(([id]) => id).filter((id) => !faceAxes[id]);
// Outline units per em, for faces not drawn on a 1000-unit grid.
const faceUnits = { condensed: 2048, retro: 2048, neon: 2048 };
const tint = (bg) => {
  const rgb = bg.match(/[a-f0-9]{2}/gi).map((a) => parseInt(a, 16));
  return rgb[0] * 0.3 + rgb[1] * 0.59 + rgb[2] * 0.11 > 145 ? '#231F29' : '#FFFFFF';
};
function appRail() {
  $('rail').innerHTML =
    rail
      .map(
        ([id, name, ic]) =>
          '<button id="rail-' +
          id +
          '" title="' +
          name +
          '" aria-label="' +
          name +
          '">' +
          icon(ic) +
          '<span>' +
          name +
          '</span></button>',
      )
      .join('') +
    '<button id="launchStudio" aria-haspopup="dialog" title="AI Studio">' +
    icon('studioSpark') + '<span>AI Studio</span></button>' +
    '<div class="spacer"></div>' +
    '<button id="editorThemes" aria-label="Editor themes" aria-haspopup="dialog" title="Editor themes">' +
    icon('swatch') + '<span>Themes</span></button>' +
    button('legal', 'Credits', 'info', '') +
    button('help', 'Help', 'help', '');
  rail.forEach(([id]) => act('rail-' + id, () => {
    // Reopening the same section keeps its scroll, filters and rendered thumbnails.
    if (id === section && main.classList.contains('foldLeft')) setFold('foldLeft', false);
    else showLibrary(id);
  }));
  act('launchStudio', () => studioDialog());
  act('editorThemes', showEditorThemes);
  act('legal', credits);
  act('help', help);
  for (const id of ['legal', 'help']) {
    $(id).ariaLabel = $(id).title = id === 'legal' ? 'Asset credits' : 'Keyboard shortcuts';
  }
  showLibrary('templates', true);
}
// Use the same artwork in the filters as in the grid.
function libraryGlyph(name, style = 'regular') {
  return '<svg aria-hidden="true" viewBox="0 0 256 256">' + SYMBOLS[name + '-' + style] + '</svg>';
}

function iconFilters(options) {
  const styles = ['regular', 'fill', 'duotone'];
  options.innerHTML =
    '<div class="seg lang" id="iconstyles" role="group" aria-label="Icon style">' +
    styles
      .map((s) =>
        button('i-' + s, libraryGlyph('star', s) + (s === 'regular' ? 'Line' : cap(s)), '', ''),
      )
      .join('') +
    '</div>';
  function syncStyle() {
    for (const s of styles) {
      const b = $('i-' + s);
      b.classList.toggle('active', styleName === s);
      b.setAttribute('aria-pressed', String(styleName === s));
    }
  }
  syncStyle();
  for (const s of styles)
    act('i-' + s, () => {
      if (styleName === s) return;
      styleName = s;
      syncStyle();
      tiles();
    });

  iconCategoryFilter(options);
}

function iconCategoryFilter(options) {
  const categories = ['All', ...new Set(Object.values(ICON_NAMES))];
  options.insertAdjacentHTML('beforeend', `
    <div class="categoryField">
      <div class="row">
        <label for="iconfilter">Category</label>
        <span id="iconCount" role="status"></span>
      </div>
      <select id="iconfilter" role="combobox" aria-expanded="false">
        ${categories.map(k => '<option value="' + esc(k) + '">' +
          (k === 'All' ? 'All categories' : esc(k)) + '</option>').join('')}
      </select>
      <span class="choicePreview" id="iconCategoryValue" aria-hidden="true"></span>
    </div>`);
  const select = $('iconfilter');
  function mark() {
    if (HTMLElement.prototype.showPopover)
      $('iconCategoryValue').innerHTML = optionPreview(select, select.selectedOptions[0]);
  }
  mark();
  on('iconfilter', (value) => {
    filterBy = value;
    mark();
    tiles();
  });
}


function templateFilters(options) {
  options.innerHTML =
    '<div class="templateFilter">' + icon('options') +
    '<select id="cats"></select>' +
    '<button id="clearCategory" class="border" hidden>' + icon('close') + '</button></div>';
  const select = $('cats');
  const platforms = document.createElement('optgroup');
  const seen = new Set(['All']);
  select.add(new Option('', 'All'));
  // Keep the same category keys for both languages, including platform formats.
  for (const { category, platform } of TEMPLATES) {
    if (seen.has(category)) continue;
    seen.add(category);
    (platform ? platforms : select).append(new Option('', category));
  }
  if (platforms.childElementCount) select.append(platforms);
  labelTemplateFilters(select);
  function apply(category) {
    select.value = filterBy = category;
    $('clearCategory').hidden = category === 'All';
    tiles();
  }
  on('cats', apply);
  act('clearCategory', () => {
    apply('All');
    select.focus({ preventScroll: true });
  });
}

function labelTemplateFilters(select) {
  if (select.lang === uiLanguage) return;
  select.lang = uiLanguage;
  select.setAttribute('aria-label', uxText('Template categories', 'Kategori templat'));
  const platforms = select.querySelector('optgroup');
  if (platforms) platforms.label = uxText('Platforms', 'Platform');
  for (const option of select.options) {
    option.textContent = option.value === 'All'
      ? uxText('All categories', 'Semua kategori')
      : templateCategory(option.value, uiLanguage);
  }
  const clear = $('clearCategory');
  clear.title = uxText('Clear category', 'Kosongkan kategori');
  clear.setAttribute('aria-label', clear.title);
}

function showLibrary(id, initial = false) {
  setFold('foldLeft', false);
  $('tiles')?.io?.disconnect();
  collectionState.observer?.disconnect();
  Object.assign(collectionState, { page: 'Browse', style: 'All', pack: null, similar: null, detail: false });
  section = id;
  filterBy = 'All';
  q = '';
  for (const [k] of rail) {
    // aria-current names the open panel where its heading is hidden (phone sheets).
    $('rail-' + k).classList.toggle('active', id === k);
    if (id === k) $('rail-' + k).setAttribute('aria-current', 'true');
    else $('rail-' + k).removeAttribute('aria-current');
  }
  $('productPanel').hidden = id !== 'products';
  $('catalog').hidden = id === 'products';
  if (id === 'products') {
    productList();
    return;
  }
  const templateMalay = id === 'templates' && uiLanguage === 'ms';
  const title = templateMalay ? 'Templat' : rail.find((item) => item[0] === id)[1];
  const searchLabel = templateMalay ? 'Cari templat' : 'Search ' + id;
  $('catalog').innerHTML =
    '<div class="sideHead"><h2>' +
    title +
    '</h2>' + (id === 'templates' ? '<span id="templateCount" role="status" aria-atomic="true"></span>' : '') +
    '<button id="closeLib" title="Collapse library" aria-label="Collapse library">' +
    icon('sidebar') +
    '</button></div>' +
    (['templates', 'elements', 'icons', 'photos', 'pages'].includes(id)
      ? '<div class="search">' +
        icon('search') +
        '<input id="query" type="search" placeholder="' +
        searchLabel +
        '" aria-label="' +
        searchLabel +
        '"></div>'
      : '') +
    '<div id="options"></div><div id="tiles"></div>';
  act('closeLib', foldLibrary);
  let indexing = id === 'elements' && !collectionState.sets;
  if (id === 'templates') {
    $('catalog').querySelector('h2').lang = uiLanguage;
    $('query').lang = uiLanguage;
  }
  if ($('query'))
    $('query').oninput = (e) => {
      q = e.target.value.toLowerCase().trim();
      if (indexing) return;
      if (section !== 'templates') return tiles();
      cancelAnimationFrame(templateQueryFrame);
      templateQueryFrame = requestAnimationFrame(tiles);
    };
  const options = $('options');
  if (indexing) {
    // A first visit indexes all bundled sets. Show the search field first.
    const initialize = () => {
      if (!options.isConnected) return;
      elementOptions(options);
      indexing = false;
      tiles();
    };
    requestAnimationFrame(() => requestAnimationFrame(initialize));
    return;
  }
  if (id === 'elements') elementOptions(options);
  if (id === 'icons') iconFilters(options);
  if (id === 'templates') templateFilters(options);
  if (id === 'photos') {
    options.innerHTML =
      button('upload', 'Upload images', 'upload', 'border full') +
      '<p class="sub uploadHint">Select or drop multiple SVG, PNG, JPG or WebP files.</p>';
    act('upload', () => $('image').click());
  }
  if (id === 'pages') {
    options.innerHTML = button('createPage', 'Add artboard', 'plus', 'border full');
    act('createPage', () => newBoardDialog());
  }
  if (initial && deferPhoneTemplates()) return;
  tiles();
}
function deferPhoneTemplates() {
  const phone = matchMedia('(max-width: 540px)');
  if (!phone.matches || main.classList.contains('left')) return false;
  // side('left') reopens the current section without calling showLibrary.
  const list = $('tiles');
  // A repaint can invalidate the thumbnail revision before Assets opens.
  // Keep this list deferred and render the latest language and product on reveal.
  list.dataset.deferred = 'true';
  const observer = new MutationObserver(reveal);
  function reveal() {
    if (list.isConnected && phone.matches && !main.classList.contains('left')) return;
    observer.disconnect();
    phone.removeEventListener('change', reveal);
    delete list.dataset.deferred;
    if (list.isConnected && section === 'templates' && !list.childElementCount) tiles();
  }
  observer.observe(main, { attributes: true, attributeFilter: ['class'] });
  phone.addEventListener('change', reveal);
  return true;
}
const thumbSvg = (svg) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
let templateObserver, templateQueryFrame;
const templatePreviews = new Map();
const templatePreviewLimit = 2 * 1024 * 1024;
let templatePreviewGeneration = '', templatePreviewBytes = 0;
let thumbnailRevision = '';
const currentThumbnailRevision = () => JSON.stringify([doc.products[0], lang, 'portrait']);
function templatePreview(t, ref, cacheable) {
  if (templatePreviews.has(t)) return templatePreviews.get(t);
  const url = thumbSvg(render(t.build(structuredClone(ref))));
  // Count UTF-16 storage conservatively, including the full invalidation key.
  const bytes = url.length * 2;
  if (cacheable && bytes + templatePreviewGeneration.length * 2 <= templatePreviewLimit) {
    while (templatePreviews.size &&
      (templatePreviewBytes + bytes > templatePreviewLimit || templatePreviews.size >= TEMPLATES.length)) {
      const oldest = templatePreviews.keys().next().value;
      templatePreviewBytes -= templatePreviews.get(oldest).length * 2;
      templatePreviews.delete(oldest);
    }
    templatePreviews.set(t, url);
    templatePreviewBytes += bytes;
  }
  return url;
}
function tiles() {
  cancelAnimationFrame(templateQueryFrame);
  templateObserver?.disconnect();
  const list = $('tiles');
  if (!list || list.dataset.deferred) return;
  list.replaceChildren();
  list.className = section;
  list.scrollTop = 0;
  const match = (text, tag) =>
    text.toLowerCase().includes(q) && (filterBy === 'All' || filterBy === tag);
  function card(title, markup, fn, cls = '') {
    const b = document.createElement('button');
    b.className = cls;
    b.title = title;
    b.setAttribute('aria-label', title);
    b.innerHTML = markup;
    b.onclick = () => fn();
    if (['symbol', 'photoCard', 'face', 'element', 'element drawing'].includes(cls)) {
      b.draggable = true;
      b.ondragstart = (e) => {
        draggedAsset = fn;
        e.dataTransfer.effectAllowed = 'copy';
        e.dataTransfer.setData('text/plain', title);
        holder.classList.add('dropping');
      };
      b.ondragend = finishDrop;
    }
    for (const img of b.querySelectorAll('img')) img.draggable = false;
    list.append(b);
    return b;
  }
  function sub(t) {
    const h = document.createElement('h3');
    h.textContent = t;
    list.append(h);
  }
  if (section === 'templates') {
    list.lang = uiLanguage;
    labelTemplateFilters($('cats'));
    const heading = $('catalog').querySelector('h2');
    heading.textContent = uiLanguage === 'ms' ? 'Templat' : 'Templates';
    heading.lang = uiLanguage;
    const search = $('query');
    search.lang = uiLanguage;
    search.placeholder = uiLanguage === 'ms' ? 'Cari templat' : 'Search templates';
    search.setAttribute('aria-label', search.placeholder);
    const ref = make(doc.products[0], lang, 'portrait');
    thumbnailRevision = currentThumbnailRevision();
    const generation = JSON.stringify(ref);
    if (generation !== templatePreviewGeneration) {
      templatePreviews.clear();
      templatePreviewGeneration = generation.length * 2 <= templatePreviewLimit ? generation : '';
      templatePreviewBytes = templatePreviewGeneration.length * 2;
    }
    templateObserver = new IntersectionObserver((entries, observer) => {
      for (const { target, isIntersecting } of entries) {
        if (!isIntersecting || !target.isConnected) continue;
        observer.unobserve(target);
        const t = findTemplate(target.dataset.template);
        target.firstChild.src = templatePreview(t, ref, generation === templatePreviewGeneration);
      }
    }, { root: list, rootMargin: '200px 0px' });
    for (const t of TEMPLATES) {
      if (!match(templateSearchTerms(t), t.category)) continue;
      const label = uiLanguage === 'ms' ? t.nameMs || t.ms || t.name : t.name;
      const b = card(
        label,
        '<img alt="" width="' + (t.width || 1080) + '" height="' + (t.height || 1350) + '" decoding="async"><span class="ellipsis">' + esc(label) + '</span>',
        () => applyTemplate(t),
        'template',
      );
      b.dataset.template = t.id;
      b.classList.toggle('wideTemplate', t.width > t.height);
      b.lang = uiLanguage === 'ms' && (t.nameMs || t.ms) ? 'ms' : 'en';
      templateObserver.observe(b);
    }
    const count = $('templateCount');
    const total = list.children.length;
    const message = uiLanguage === 'ms' ? total + ' templat' : total + (total === 1 ? ' template' : ' templates');
    count.lang = uiLanguage;
    if (count.textContent !== message) count.textContent = message;
  } else if (section === 'icons') {
    for (const [k, tag] of Object.entries(ICON_NAMES)) {
      if (!match(k + ' ' + k.replaceAll('-', ' ') + ' ' + tag, tag)) continue;
      const id = k + '-' + styleName;
      card(
        cap(k.replaceAll('-', ' ')),
        libraryGlyph(k, styleName),
        (point) => {
          element('icon', id, point);
          rememberAsset('recent', recentAssets, 'core-' + k);
        },
        'symbol',
      ).dataset.symbol = id;
    }
  } else if (section === 'elements') {
    elementTiles(list, card);
  } else if (section === 'type') {
    sub('Text styles');
    for (const [k, name] of typefaces) {
      const b = card(
        name,
        '<img alt=""><span>' + name + '</span>',
        (point) => {
          insert('text', '', 1, k, '', point);
          side();
        },
        'face',
      );
      const s = make(doc.products[0], 'en', 'square');
      s.bg = '#F6F6F8';
      s.layers = [{ ...shape('text', 'Aa', '#211F27', 60, 60, 960, 960), font: k, px: 740 }];
      b.firstChild.src = thumbSvg(render(s));
    }
  } else if (section === 'photos') {
    for (const photo of PHOTOS) {
      if (!match(photo.name + ' ' + photo.tags + ' ' + photo.author)) continue;
      const b = card(
        photo.name + ' · ' + photo.author,
        '<img alt="" decoding="async" width="224" height="224"><span class="ellipsis">' +
          esc(photo.name) + '</span>',
        async (point) => {
          if (await placePhoto(photo, point)) rememberAsset('recent', recentAssets, 'photo-' + photo.id);
        },
        'photoCard',
      );
      b.firstChild.dataset.preview = photo.id;
      b.dataset.photo = photo.id;
      b.onpointerenter = b.onfocus = () => warmPhoto(b, photo);
      b.onpointerleave = b.onblur = () => {
        if (candidate === b && list.childElementCount !== 1 && !b.matches(':hover, :focus')) candidate = null;
      };
    }
    if (q && list.childElementCount === 1)
      warmPhoto(list.firstElementChild, PHOTOS.find(p => p.id === list.firstElementChild.dataset.photo));
  } else if (section === 'pages') {
    const arr = [...boardMap.values()].sort(
      (a, b) => Number(!!b.p.independent) - Number(!!a.p.independent),
    );
    for (const b of arr) {
      if (!match(boardTitle(b) + ' ' + b.size)) continue;
      const node = card(
        boardTitle(b),
        '<em></em><span class="ellipsis">' +
          esc(boardTitle(b)) +
          '<small>' +
          interfaceLabel(cap(b.size)) +
          '</small></span>',
        () => go(b.id),
        'pageItem' + (b.id === key() ? ' active' : ''),
      );
      const thumb = document.createElement('img');
      thumb.alt = '';
      thumb.dataset.key = b.id;
      node.firstChild.append(thumb);
      node.firstChild.style.background = doc.scenes[b.id]?.bg || make(b.p, b.lang, b.size).bg;
    }
  }
  list.io?.disconnect();
  if (section === 'pages' || section === 'photos') {
    list.io = new IntersectionObserver(
      (entries) => {
        for (const e of entries)
          if (e.isIntersecting && e.target.isConnected) {
            const { preview, key } = e.target.dataset;
            if (preview) e.target.src = PHOTOS.find((p) => p.id === preview).preview;
            else if (boardMap.has(key)) e.target.src = mini(boardMap.get(key));
            list.io.unobserve(e.target);
          }
      },
      { root: list, rootMargin: '140px' },
    );
    list.querySelectorAll('img').forEach((el) => list.io.observe(el));
  }
  if (section === 'icons' && $('iconCount')) {
    const count = list.childElementCount;
    $('iconCount').textContent = count + (count === 1 ? ' icon' : ' icons');
  }
  if (!list.children.length) {
    const ms = section === 'templates' && uiLanguage === 'ms';
    list.innerHTML =
      '<div class="noResults"><h3>' + (ms ? 'Tiada hasil' : 'No results') + '</h3><p>' +
      (ms ? 'Cuba nama atau kategori lain.' : 'Try a different name or category.') +
      '</p><button id="clearFilters" class="border">' + (ms ? 'Kosongkan penapis' : 'Clear filters') + '</button></div>';
    if (section === 'templates') {
      $('clearFilters').className = 'primary';
      list.firstElementChild.lang = uiLanguage;
    }
    act('clearFilters', () => {
      const templates = section === 'templates';
      showLibrary(section);
      if (templates) $('query').focus();
    });
  }
  markTemplate();
}
function shape(kind, text, fill, x, y, w, h) {
  return {
    id: uid(),
    kind,
    text,
    fill,
    x,
    y,
    w,
    h,
    px: 90,
    font: 'sans',
    align: 'center',
    hidden: false,
  };
}
function element(kind, text, point) {
  const s = design(),
    col = kind === 'art' ? '#271913' : tint(s.bg),
    w = kind === 'art' ? 720 : kind === 'icon' ? 280 : 360,
    h = kind === 'art' ? 504 : w;
  const pos = dropLocation(w, h, point);
  const l = shape(kind, text, col, pos.x, pos.y, w, h);
  tool('select');
  changeLayer((_, s) => {
    selected = l.id;
    tab = 'design';
    s.layers.push(l);
  });
  side();
}
function applyTemplate(t) {
  if (t.platform) return socialPreview(t);
  dialog(
    t.name,
    '<div class="templatePreview"><img alt="Template preview"></div><p>' +
      (t.linked
        ? 'Product names, prices and calls to action stay linked on campaign pages.'
        : 'Every element is editable. This template uses its own text.') +
      '</p>' +
      button('newFromTemplate', 'Add as new artboard', 'plus', 'primary') +
      button('useTemplate', 'Replace current layout', 'library'),
  );
  const empty = !design().layers.length;
  const previews = new Map();
  function fitTemplate() {
    const current = nextSize === size && nextLang === lang;
    for (const z of Object.keys(SIZES)) {
      const control = $('try-' + z);
      if (t.nameMs && control.lang !== uiLanguage) {
        control.lang = uiLanguage;
        const names = { square: 'Petak', portrait: 'Potret', story: 'Cerita' };
        control.lastChild.textContent = uiLanguage === 'ms' ? names[z] : cap(z);
      }
      control.setAttribute('aria-pressed', String(z === nextSize));
      control.classList.toggle('active', z === nextSize);
    }
    const variant = nextLang + '-' + nextSize;
    if (!previews.has(variant)) previews.set(variant, thumbSvg(render(t.build(make(row(), nextLang, nextSize)))));
    if (img.getAttribute('src') !== previews.get(variant)) {
      img.src = previews.get(variant);
      img.parentElement.scrollTop = 0;
    }
    if (t.nameMs) {
      const ms = uiLanguage === 'ms';
      choices.lang = uiLanguage;
      choices.setAttribute('aria-label', ms ? 'Format templat' : 'Template format');
      const languages = $('try-en').parentElement;
      languages.lang = uiLanguage;
      languages.setAttribute('aria-label', ms ? 'Bahasa templat' : 'Template language');
      $('dialogTitle').textContent = ms ? t.nameMs : t.name;
      $('dialogTitle').lang = uiLanguage;
      $('close').lang = uiLanguage;
      $('close').setAttribute('aria-label', ms ? 'Tutup' : 'Close');
      img.lang = nextLang;
      img.alt = $('dialogTitle').textContent;
      img.parentElement.lang = uiLanguage;
      img.parentElement.setAttribute('aria-label', ms ? 'Pratonton templat' : 'Template preview');
      const note = $('dialogBody').querySelector('p');
      note.lang = uiLanguage;
      note.textContent = ms ? 'Anda boleh sunting semua elemen. Teks contoh tidak dipautkan kepada kempen anda.'
        : 'You can edit everything. Sample text isn’t linked to your campaign.';
      $('newFromTemplate').innerHTML = icon('plus') + (ms ? 'Tambah papan seni baharu' : 'Add as new artboard');
      $('useTemplate').innerHTML = icon('library') + (ms ? 'Ganti susun atur semasa' : 'Replace current layout');
      for (const id of ['newFromTemplate', 'useTemplate']) $(id).lang = uiLanguage;
      for (const l of ['en', 'ms']) {
        const b = $('try-' + l);
        b.classList.toggle('active', l === nextLang);
        b.setAttribute('aria-pressed', String(l === nextLang));
      }
    }
    $('useTemplate').hidden = !current;
    if (empty) {
      $('useTemplate').innerHTML = icon('check') + (t.nameMs && uiLanguage === 'ms' ? 'Guna pada halaman ini' : 'Use on this page');
      $('useTemplate').className = 'primary';
      $('newFromTemplate').className = current ? 'border' : 'primary';
      $('newFromTemplate').before($('useTemplate'));
    }
  }
  const img = $('dialogBody').querySelector('img');
  let nextSize = t.preferredSize || (Object.hasOwn(socialSizes, size) ? 'square' : size), nextLang = lang;
  const choices = document.createElement('div');
  choices.className = 'templateSizes seg lang';
  choices.setAttribute('role', 'group');
  choices.setAttribute('aria-label', 'Template format');
  choices.innerHTML = Object.keys(SIZES)
    .map((z) => button('try-' + z, cap(z), z, z === nextSize ? 'active' : ''))
    .join('');
  if (t.nameMs) img.parentElement.before(choices);
  else img.parentElement.after(choices);
  if (t.nameMs) {
    img.parentElement.tabIndex = 0;
    img.parentElement.setAttribute('role', 'region');
    img.after($('dialogBody').querySelector('p'));
    const languages = document.createElement('div');
    languages.className = choices.className;
    languages.setAttribute('role', 'group');
    languages.innerHTML = button('try-en', 'English', '') + button('try-ms', 'Bahasa Melayu', '');
    choices.after(languages);
    const choiceScroll = document.createElement('div');
    choiceScroll.className = 'templateChoicesScroll';
    choices.before(choiceScroll);
    choiceScroll.append(choices, languages);
    $('try-en').lang = 'en';
    $('try-ms').lang = 'ms';
    for (const l of ['en', 'ms']) act('try-' + l, () => {
      nextLang = l;
      fitTemplate();
    });
  }
  fitTemplate();
  if (t.nameMs) $('try-' + nextSize).focus({ preventScroll: true });
  for (const z of Object.keys(SIZES))
    act('try-' + z, () => {
      nextSize = z;
      fitTemplate();
    });
  act('newFromTemplate', () => {
    closeDialog();
    addBoard(t.id, nextLang === 'ms' && t.nameMs ? t.nameMs : t.name, nextSize, nextLang);
  });
  act('useTemplate', () => {
    closeDialog();
    const next = t.build(make(row()));
    next.template = t.id;
    if (standalone())
      for (const a of next.layers) if (['title', 'price', 'cta'].includes(a.id)) a.id = 'fixed-' + a.id;
    edit(() => {
      selected = '';
      selection.clear();
      tab = 'design';
      doc.scenes[key()] = next;
      delete doc.approved[key()];
    });
    side();
    centerBoard();
    const ms = t.nameMs && uiLanguage === 'ms';
    toast(ms ? 'Susun atur digunakan · Buat asal untuk kembali' : 'Layout applied · Undo to revert');
    $('toast').lang = ms ? 'ms' : 'en';
  });
}
// Keep only the last candidate. Canvas PNG encoding can run while the user
// considers the result, without tying up the main thread on every keystroke.
let preparedPhoto, workingPhoto, candidate, warmTimer;
function warmPhoto(tile, item) {
  if (candidate === tile) return;
  clearTimeout(warmTimer);
  candidate = tile;
  warmTimer = setTimeout(async () => {
    if (preparedPhoto) await preparedPhoto.ready.catch(() => {});
    if (candidate === tile && tile.isConnected) preparePhoto(item, tile).catch(() => {
      if (candidate === tile) candidate = null;
    });
  }, 110);
}
function preparePhoto(item, tile = null) {
  if (!tile) {
    clearTimeout(warmTimer);
    candidate = null;
  }
  if (preparedPhoto?.item === item) {
    if (!tile) preparedPhoto.explicit = true;
    return preparedPhoto.ready;
  }
  const entry = { item, explicit: !tile };
  const ready = (async () => {
    const img = new Image();
    entry.img = img;
    img.src = item.src;
    await img.decode();
    if (!entry.explicit && (candidate !== tile || !tile.isConnected)) {
      if (preparedPhoto === entry) preparedPhoto = null;
      return;
    }
    const width = img.naturalWidth, height = img.naturalHeight;
    const url = await encodePhoto(img, width, height);
    return { url, width, height, img };
  })();
  entry.ready = ready;
  preparedPhoto = entry;
  ready.catch(() => { if (preparedPhoto?.ready === ready) preparedPhoto = null; });
  return ready;
}
function canvasPNG(canvas, limit = Infinity) {
  return new Promise((resolve, reject) => canvas.toBlob(blob => {
    if (!blob) return reject(Error(uxText('Try a smaller image.', 'Cuba imej lebih kecil.')));
    if (22 + 4 * Math.ceil(blob.size / 3) >= limit) return resolve(null);
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  }, 'image/png'));
}
async function encodePhoto(image, width, height) {
  const canvas = document.createElement('canvas');
  let previous = 0;
  for (let limit = 1500; limit >= 600; limit -= 180) {
    const scale = Math.min(1, limit / Math.max(width, height));
    if (previous === scale) continue;
    previous = scale;
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
    const url = await canvasPNG(canvas, 3950000);
    if (url) return url;
  }
  throw Error(uxText('Try a smaller PNG or JPEG.', 'Cuba PNG atau JPEG lebih kecil.'));
}
const photoQueues = new WeakMap();
async function placePhoto(item, point) {
  const target = key(), project = doc;
  const current = () => key() === target && project === doc;
  // Start decoding immediately, but commit to this board in click order, not codec completion order.
  const queues = photoQueues.get(project) || new Map();
  photoQueues.set(project, queues);
  const previous = queues.get(target);
  let release;
  const slot = new Promise(resolve => { release = resolve; });
  queues.set(target, slot);
  let preview, detach;
  try {
    const ready = preparePhoto(item);
    const image = preparedPhoto?.img;
    // Show only decoded catalogue pixels while the portable PNG is encoded.
    // A board redraw replaces the poster contents, never persisting the draft.
    if (image && preparedPhoto.item === item) {
      const show = () => {
        if (!current() || !image.naturalWidth) return;
        const aspect = image.naturalWidth / image.naturalHeight;
        const h = Math.min(750, 660 / aspect), w = h * aspect;
        preview = image.cloneNode();
        preview.className = 'pendingPhoto';
        preview.alt = uxText('Adding photo…', 'Menambah foto…');
        preview.style.cssText = 'position:absolute;pointer-events:none';
        position(preview, { ...dropLocation(w, h, point), w, h });
        $('poster').append(preview);
      };
      if (image.complete) show();
      else {
        image.addEventListener('load', show, { once: true });
        detach = () => image.removeEventListener('load', show);
      }
    }
    const [, photo] = await Promise.all([previous, ready]);
    if (!current()) return;
    workingPhoto = photo;
    const before = design().layers.length;
    insert('image', photo.url, photo.width / photo.height, null, item.id, point);
    side();
    return design().layers.length > before && layer()?.photoId === item.id;
  } catch (e) {
    if (!current() || $('modal').open) return;
    dialog(uxText('Could not add photo', 'Foto tidak dapat ditambah'),
      '<p>' + esc(item.name) + '</p><p class="danger">' + esc(e.message || e) + '</p>' +
      button('okay', uxText('Go back', 'Kembali'), '', 'border') +
      button('retryPhoto', uxText('Try again', 'Cuba lagi'), 'reset', 'primary'));
    act('okay', closeDialog);
    act('retryPhoto', async () => {
      closeDialog();
      if (current() && await placePhoto(item, point)) rememberAsset('recent', recentAssets, 'photo-' + item.id);
    });
    $('retryPhoto').focus();
  } finally {
    detach?.();
    preview?.remove();
    // A failed decode may settle before its predecessor. Later placements must still wait.
    if (previous) await previous;
    if (queues.get(target) === slot) queues.delete(target);
    release();
  }
}
function flatten(image, w, h) {
  const c = document.createElement('canvas');
  for (let limit = 1500; limit >= 600; limit -= 180) {
    const scale = Math.min(1, limit / Math.max(w, h));
    c.width = Math.max(1, Math.round(w * scale));
    c.height = Math.max(1, Math.round(h * scale));
    c.getContext('2d').drawImage(image, 0, 0, c.width, c.height);
    const data = c.toDataURL('image/png');
    if (data.length < 3950000 && data.startsWith('data:image/png;base64,')) return data;
  }
  throw Error('Could not prepare this image. Try a smaller PNG or JPEG.');
}
function photoCredit(p) {
  return (
    '<div class="credit"><strong>' +
    esc(p.name) +
    '</strong><p>' +
    esc(p.author) +
    ' · ' +
    esc(p.license) +
    '</p><a href="' +
    esc(p.source) +
    '" target="_blank" rel="noopener noreferrer">Source</a> &nbsp; <a href="' +
    esc(p.licenseUrl) +
    '" target="_blank" rel="noopener noreferrer">Licence</a></div>'
  );
}
function credits() {
  dialog(
    'Credits & licences',
    '<p>Lukis Studio 0.4 · AGPL-3.0-only. The source archive includes build instructions and licence texts.</p><p>Tabler icons by Paweł Kuna, Fluent Emoji by Microsoft and icons from <a href="https://github.com/phosphor-icons/core" target="_blank" rel="noopener noreferrer">Phosphor</a> use the MIT licence. Pack details list individual credits. The typefaces use the SIL Open Font License.</p>' +
      '<details><summary>Read licence texts</summary><pre>' +
      esc(NOTICES) +
      '</pre></details><h3>Photographs</h3><p>Optimised copies. Retain any required credits when distributing your work.</p>' +
      PHOTOS.map(photoCredit).join(''),
  );
}
function studioPanel() {
  const p = row(),
    s = design();
  const wordmark =
    p.restaurantKit && s.layers.find((l) => l.id === 'restaurant-name' && l.kind === 'text');
  $('panel').innerHTML =
    (wordmark
      ? '<section class="group">' +
        field('kitName', RestaurantKit.nameLabel(s.template), wordmark.text) +
        '<p class="sub linkedHint">' +
        icon('link') +
        'Updates the name across this set.</p></section>'
      : '') +
    artboardOptions(s, p) +
    '<section class="group"><h3>Artboard</h3>' +
    field('pageRename', 'Name', p.name_en) +
    button('pageDup', 'Duplicate artboard', 'copy') +
    button('zoomFocus', 'Fit on screen', 'fit') +
    button('dropBoard', 'Delete artboard', 'trash', 'danger border') +
    '</section>';
  wireBoard(s);
  if (wordmark) {
    $('kitName').maxLength = 20;
    on('kitName', renameRestaurant);
  }
  on('pageRename', (v) =>
    edit(() => {
      if (v.trim()) {
        p.name_en = p.name_ms = v.trim().slice(0, 70);
        make(p);
      }
    }),
  );
  act('zoomFocus', centerBoard);
  act('pageDup', () => addBoard('copy', p.name_en + ' copy', size));
  act('dropBoard', dropBoard);
}
