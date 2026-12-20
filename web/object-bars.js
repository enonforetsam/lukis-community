// Canva-style tools at the start of the floating bar for illustrations, icons,
// shapes and photos: swap, colours and transparency right on the canvas.
// Colours open the one colour picker; the rest open a small popover. Each
// popover visit is one undo step. "Properties" becomes a pencil for all
// settings. Phones keep their own bar.
Object.assign(icons, {
  swap: 'M4 8h13l-3.5-3.5M20 16H7l3.5 3.5',
  opacity: 'M12 3.5s-6 6.6-6 10.5a6 6 0 0 0 12 0c0-3.9-6-10.5-6-10.5ZM12 3.5V20',
  cutout:
    'M6 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm0 12a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM8.2 7.8 20 19M8.2 16.2 20 5',
});
const ART_KINDS = [
  ['cup', 'Hot coffee'],
  ['cold', 'Iced drink'],
  ['fruit', 'Fruit drink'],
  ['bake', 'Toast'],
  ['cake', 'Cake'],
  ['cookie', 'Cookie'],
  ['pie', 'Pastry pie'],
  ['pastry', 'Croissant'],
  ['bao', 'Bao mascot'],
  ['kopi', 'Kopi mascot'],
  ['toast', 'Toast mascot'],
  ['breakfast', 'Kopi and kaya toast'],
  ['carton', 'Takeaway box'],
].map(([id, name]) => ({ kind: 'art', id, name }));
const ICON_STYLES = [
  ['regular', 'Line', 'Garis'],
  ['fill', 'Fill', 'Isi'],
  ['duotone', 'Duotone', 'Dwiton'],
];

// Phones show these tools in the bottom bar (phone-bars.js) and open the
// popover as a sheet from the bottom.
const phoneBar = () => matchMedia('(max-width: 540px)').matches;
const kindPop = Object.assign(document.createElement('div'), { id: 'kindPop', popover: 'auto' });
kindPop.setAttribute('role', 'dialog');
document.body.append(kindPop);
let kindVisit = null;
kindPop.addEventListener('toggle', (e) => {
  if (e.newState !== 'closed') return;
  $('holder').style.removeProperty('--paint-rise');
  if (!kindVisit) return;
  // A preview left on screen is replaced by the saved design.
  if (kindVisit.shown !== design() && kindVisit.page === key()) draw();
  kindVisit = null;
});

// Pressing the open popover's own button closes it rather than reopening it.
let kindSkip = '';
document.addEventListener(
  'pointerdown',
  (e) => {
    const b = e.target instanceof Element && e.target.closest('#onObject button');
    kindSkip = b && kindPop.matches(':popover-open') && b.id === kindPop.dataset.for ? b.id : '';
  },
  true,
);
function closeKindPop() {
  if (kindPop.matches(':popover-open')) kindPop.hidePopover();
}

const showKindBase = showObjectActions;
showObjectActions = function () {
  showKindBase();
  const bar = $('onObject'),
    l = layer();
  bar.classList.remove('kindBar', 'tight');
  if (bar.hidden || !l || pageIsSelected() || selection.size !== 1 || phoneBar()) return;
  const tools = kindTools(l);
  if (!tools) return;
  const group = `<span class="kindTools" role="group" aria-label="${barWord('Quick edits', 'Suntingan pantas')}">${tools}</span><i class="line"></i>`;
  const edit = $('objEdit');
  if (l.kind === 'image') edit.insertAdjacentHTML('afterend', '<i class="line"></i>' + group);
  else {
    bar.insertAdjacentHTML('afterbegin', group);
    edit.innerHTML = icon('pencil');
    edit.ariaLabel = edit.title = barWord('All settings', 'Semua tetapan');
    edit.classList.add('kindEdit');
  }
  bar.classList.add('kindBar');
  wireKindTools(l);
  positionActions();
  // On a narrow canvas drop what More already offers rather than scroll the bar.
  if (bar.scrollWidth > bar.clientWidth + 1) {
    bar.classList.add('tight');
    positionActions();
  }
};

function kindDot(id, label, value) {
  const paint = value ? barText(value) : '';
  return (
    `<button id="${id}" type="button" class="kindDot${paint ? '' : ' none'}" aria-haspopup="dialog" ` +
    `title="${label}" aria-label="${label} ${paint || barWord('none', 'tiada')}" style="--paint:${paint || 'transparent'}"><i></i></button>`
  );
}
function kindTools(l) {
  const swap = `<button id="kindSwap" type="button" class="kindSwap" aria-haspopup="dialog" title="${barWord('Swap', 'Tukar')}">${icon('swap')}<span>${barWord('Swap', 'Tukar')}</span>${icon('down')}</button>`;
  const fade = toolButton('kindOpacity', 'opacity', barWord('Transparency', 'Ketelusan'));
  const replace = toolButton('kindReplace', 'upload', barWord('Replace', 'Ganti'));
  switch (l.kind) {
    case 'art':
      return swap + kindDot('kindInk', barWord('Line colour', 'Warna garis'), l.fill) +
        kindDot('kindAccent', barWord('Accent colour', 'Warna aksen'), design().accent) + fade;
    case 'icon':
      return swap + kindDot('kindInk', barWord('Colour', 'Warna'), l.fill) + fade;
    case 'rect':
    case 'ellipse':
      return kindDot('kindInk', barWord('Fill colour', 'Warna isi'), l.fill) +
        kindDot('kindStroke', barWord('Border colour', 'Warna garis luar'), l.stroke) + fade;
    case 'checks':
      return kindDot('kindInk', barWord('Colour', 'Warna'), l.fill) + fade;
    case 'image':
      return toolButton('kindCutout', 'cutout', l.adjustments?.cutout ? barWord('Edit cutout', 'Sunting potongan') : barWord('Remove background', 'Buang latar')) +
        replace + fade;
    case 'vector':
      return replace + fade;
  }
  return '';
}
function wireKindTools(l) {
  const paint = (id, background, prop, label) => {
    if (!$(id)) return;
    act(id, () => {
      closeKindPop();
      onePicker(background, prop, label);
      anchorPaint($(id));
    });
  };
  paint('kindInk', false, 'fill', $('kindInk')?.title);
  paint('kindAccent', true, 'accent', barWord('Accent colour', 'Warna aksen'));
  paint('kindStroke', false, 'stroke', barWord('Border colour', 'Warna garis luar'));
  if ($('kindSwap')) act('kindSwap', () => (l.kind === 'art' ? artSwap() : iconSwap()));
  if ($('kindOpacity')) act('kindOpacity', fadePop);
  if ($('kindReplace')) act('kindReplace', () => $('replaceImage').click());
  if ($('kindCutout')) act('kindCutout', () => openPhotoTools(true));
}

// Open the popover under its button, or over it when there is no room below.
function openKindPop(trigger, html, label) {
  const again = kindSkip === trigger.id || (kindPop.matches(':popover-open') && kindPop.dataset.for === trigger.id);
  kindSkip = '';
  closeKindPop();
  if (again) return false;
  kindPop.onclick = null;
  kindPop.innerHTML = html;
  kindPop.insertAdjacentHTML('afterbegin', `<button type="button" class="kindClose" aria-label="${barWord('Close', 'Tutup')}">${icon('close')}</button>`);
  kindPop.querySelector('.kindClose').onclick = closeKindPop;
  kindPop.ariaLabel = label;
  kindPop.dataset.for = trigger.id;
  kindPop.showPopover();
  kindVisit = { id: selected, page: key(), first: null, shown: design() };
  placeKindPop(trigger);
  return true;
}
function placeKindPop(trigger) {
  kindPop.style.maxHeight = '';
  if (phoneBar()) return riseAboveSheet();
  const r = trigger.getBoundingClientRect(),
    box = kindPop.getBoundingClientRect();
  const below = innerHeight - r.bottom - 16,
    above = r.top - 16;
  // Never cover the bar: take the side that fits, else the roomier one and scroll.
  const under = box.height <= below || (box.height > above && below >= above);
  kindPop.style.maxHeight = Math.min(box.height, under ? below : above) + 'px';
  kindPop.style.left = clamp(r.left, 8, innerWidth - box.width - 8) + 'px';
  kindPop.style.top = (under ? r.bottom + 8 : r.top - 8 - Math.min(box.height, above)) + 'px';
}
// A sheet from the bottom: lift the selection into the space above it.
// Only the preview moves; the camera and saved view stay put.
function riseAboveSheet() {
  kindPop.style.left = kindPop.style.top = '';
  const target = $('hit').querySelector('.target.selected');
  if (!target) return;
  const rect = target.getBoundingClientRect(),
    top = view.getBoundingClientRect().top + 12,
    room = kindPop.getBoundingClientRect().top - top - 12;
  const dy = Math.min(0, top + room - rect.bottom);
  $('holder').style.setProperty('--paint-rise', Math.max(dy, top - rect.top) + 'px');
}
// One undo step per visit: later edits fold into the first.
function kindRecord(fn) {
  const visit = kindVisit;
  if (!visit || visit.page !== key() || visit.id !== selected) return closeKindPop();
  const mark = undo.at(-1);
  changeLayer(fn);
  if (undo.at(-1) !== mark) {
    if (visit.first && undo.at(-2) === visit.first) undo.pop();
    else visit.first = undo.at(-1);
  }
  visit.shown = design();
}
function kindMark(attr, value) {
  for (const b of kindPop.querySelectorAll(`[${attr}]`)) b.setAttribute('aria-pressed', b.getAttribute(attr) === value);
}

function artSwap() {
  const current = layer().text;
  if (!openKindPop(
    $('kindSwap'),
    `<h3>${barWord('Swap illustration', 'Tukar ilustrasi')}</h3><div class="kindGrid art">` +
      ART_KINDS.map((item) =>
        `<button type="button" data-art="${item.id}" aria-pressed="${item.id === current}"><img alt="" src="${elementPreview(item)}"><span>${item.name}</span></button>`).join('') +
      `</div><p class="kindNote">${barWord('Keeps its size, place and colours.', 'Saiz, kedudukan dan warna kekal.')}</p>`,
    barWord('Swap illustration', 'Tukar ilustrasi'),
  )) return;
  kindPop.onclick = (e) => {
    const b = e.target.closest('[data-art]');
    if (!b) return;
    kindRecord((a) => (a.text = b.dataset.art));
    kindMark('data-art', b.dataset.art);
  };
}

function iconSwap() {
  const [name, style] = (() => {
    const at = layer().text.lastIndexOf('-');
    return [layer().text.slice(0, at), layer().text.slice(at + 1)];
  })();
  let current = name,
    look = style;
  if (!openKindPop(
    $('kindSwap'),
    `<h3>${barWord('Swap icon', 'Tukar ikon')}</h3>` +
      `<input id="kindIconFind" type="search" autocomplete="off" placeholder="${barWord('Search icons', 'Cari ikon')}" aria-label="${barWord('Search icons', 'Cari ikon')}">` +
      `<div class="kindStyles" role="group" aria-label="${barWord('Icon style', 'Gaya ikon')}">` +
      ICON_STYLES.map(([key, en, ms]) => `<button type="button" data-look="${key}" aria-pressed="${key === look}">${barWord(en, ms)}</button>`).join('') +
      `</div><div class="kindGrid icons"></div><p class="kindNote" hidden>${barWord('No icons match.', 'Tiada ikon sepadan.')}</p>`,
    barWord('Swap icon', 'Tukar ikon'),
  )) return;
  const grid = kindPop.querySelector('.kindGrid'),
    find = kindPop.querySelector('#kindIconFind');
  function fill() {
    const words = find.value.trim().toLowerCase();
    const names = Object.entries(ICON_NAMES)
      .filter(([n, group]) => !words || n.replaceAll('-', ' ').includes(words) || group.toLowerCase().includes(words))
      .map(([n]) => n)
      .filter((n) => SYMBOLS[n + '-' + look]);
    grid.innerHTML = names
      .map((n) =>
        `<button type="button" data-icon-name="${n}" title="${n.replaceAll('-', ' ')}" aria-label="${n.replaceAll('-', ' ')}" aria-pressed="${n === current}">` +
        `<svg viewBox="0 0 256 256" fill="currentColor" aria-hidden="true">${SYMBOLS[n + '-' + look]}</svg></button>`)
      .join('');
    kindPop.querySelector('.kindNote').hidden = names.length > 0;
  }
  fill();
  placeKindPop($('kindSwap'));
  find.oninput = fill;
  kindPop.onclick = (e) => {
    const pickName = e.target.closest('[data-icon-name]'),
      pickLook = e.target.closest('[data-look]');
    if (pickName) current = pickName.dataset.iconName;
    else if (pickLook) look = pickLook.dataset.look;
    else return;
    kindRecord((a) => (a.text = current + '-' + look));
    kindMark('data-look', look);
    if (pickLook) fill();
    else kindMark('data-icon-name', current);
  };
  if (!phoneBar()) find.focus();
}

function fadePop() {
  const start = Math.round(layer().opacity ?? 100);
  if (!openKindPop(
    $('kindOpacity'),
    `<h3>${barWord('Transparency', 'Ketelusan')}</h3><div class="kindFade">` +
      `<input id="kindFadeRange" type="range" min="0" max="100" step="1" value="${start}" aria-label="${barWord('Opacity', 'Kelegapan')}">` +
      `<input id="kindFadeValue" type="number" min="0" max="100" step="1" value="${start}" aria-label="${barWord('Opacity (%)', 'Kelegapan (%)')}"><span>%</span></div>`,
    barWord('Transparency', 'Ketelusan'),
  )) return;
  const range = kindPop.querySelector('#kindFadeRange'),
    number = kindPop.querySelector('#kindFadeValue');
  let frame = 0;
  const read = (field) => clamp(Math.round(+field.value || 0), 0, 100);
  // Drag shows the change on the poster; letting go makes the edit.
  range.oninput = () => {
    const v = read(range);
    number.value = v;
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      const visit = kindVisit;
      if (!visit || visit.id !== selected) return;
      const base = design();
      const next = { ...base, layers: base.layers.map((a) => (a.id === visit.id ? { ...a, opacity: v } : a)) };
      updatePoster(next, patchRender(visit.shown, next));
      visit.shown = next;
    });
  };
  const commit = (field) => {
    cancelAnimationFrame(frame);
    const v = read(field);
    range.value = number.value = v;
    kindRecord((a) => (a.opacity = v));
  };
  range.onchange = () => commit(range);
  number.onchange = () => commit(number);
  number.onkeydown = (e) => {
    if (e.key === 'Enter') commit(number);
  };
  range.focus();
}
