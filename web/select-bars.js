// Canva-style selection bars.
// Clicking the empty page selects its background: the board gets an outline
// and the action bar offers its colour and a background photo. A selected text
// layer shows its font, size, colour and style on the bar itself, so common
// changes need no side panel. pageSelected names the page whose background is
// selected; any layer selection or page change clears it.
let pageSelected = '';
const pagePhotoFile = Object.assign(document.createElement('input'), {
  type: 'file',
  accept: 'image/*',
  id: 'pagePhotoFile',
  hidden: true,
});
document.body.append(pagePhotoFile);
const barWord = (en, ms) => (uiLanguage === 'ms' ? ms : en);
const barText = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

function selectPage() {
  pick();
  if (cam.z < 0.14 || cam.space || cam.mode !== 'select' || $('inlineText')) return;
  pageSelected = key();
  holder.classList.add('pageSelected');
  showObjectActions();
}
function clearPage() {
  if (!pageSelected && !holder.classList.contains('pageSelected')) return;
  pageSelected = '';
  holder.classList.remove('pageSelected');
}
function pageIsSelected() {
  if (pageSelected && pageSelected === key() && !selection.size && !$('inlineText')) return true;
  clearPage();
  return false;
}
// A background photo is a locked image at the back that covers the page.
function backgroundPhoto(scene = design()) {
  const H = SIZES[scene.size || size],
    l = scene.layers[0];
  return l && l.kind === 'image' && l.locked && !l.hidden &&
    l.x <= 1 && l.y <= 1 && l.x + l.w >= 1079 && l.y + l.h >= H - 1 ? l : null;
}
function showPageActions(bar) {
  const scene = design(),
    photo = backgroundPhoto(scene);
  bar.className = 'pageBar';
  bar.setAttribute('aria-label', barWord('Background actions', 'Tindakan latar'));
  bar.innerHTML =
    `<span class="pageTag">${barWord('Background', 'Latar')}</span>` +
    `<button id="pageColour" type="button" class="pageSwatch" aria-haspopup="dialog" ` +
    `aria-label="${barWord('Background colour', 'Warna latar')} ${barText(scene.bg)}" title="${barWord('Background colour', 'Warna latar')}" ` +
    `style="--paint:${barText(scene.bg)}"><i></i><span class="objWord">${barWord('Colour', 'Warna')}</span></button>` +
    toolButton('pagePhoto', 'photo', photo ? barWord('Replace background photo', 'Ganti foto latar') : barWord('Add a background photo', 'Tambah foto latar')) +
    (photo ? toolButton('pagePhotoOff', 'trash', barWord('Remove background photo', 'Buang foto latar')) : '') +
    '<i class="line"></i>' +
    toolButton('pageDone', 'close', barWord('Done', 'Siap'));
  const words = { pagePhoto: photo ? barWord('Replace', 'Ganti') : barWord('Photo', 'Foto'), pagePhotoOff: barWord('Remove', 'Buang'), pageDone: barWord('Done', 'Siap') };
  for (const [id, word] of Object.entries(words)) {
    const b = $(id);
    if (b) b.insertAdjacentHTML('beforeend', `<span class="objWord">${word}</span>`);
  }
  act('pageColour', () => {
    phoneColours(true);
    anchorPaint($('pageColour'));
  });
  act('pagePhoto', () => pagePhotoFile.click());
  if (photo) act('pagePhotoOff', () => {
    changeLayer((_, s) => {
      s.layers = s.layers.filter((l) => l.id !== photo.id);
    });
    selectPage();
  });
  act('pageDone', () => pick());
  positionPageBar();
  // Phones show these in the tools strip instead (phone-tools.js).
  toolStripSync();
}
// Above the board's title row, centred, and kept inside the view.
function positionPageBar() {
  const bar = $('onObject');
  if (!bar.firstChild || cam.mode !== 'select' || cam.space || cam.z < 0.14 || $('inlineText')) {
    bar.hidden = true;
    return;
  }
  const r = view.getBoundingClientRect(),
    b = holder.getBoundingClientRect();
  if (b.right < r.left || b.left > r.right || b.bottom < r.top || b.top > r.bottom) {
    bar.hidden = true;
    return;
  }
  bar.hidden = false;
  if (matchMedia('(max-width: 540px)').matches) return;
  const toolbar = $('canvasBar');
  const firstRow = toolbar.offsetTop < r.height / 2 ? toolbar.offsetTop + toolbar.offsetHeight + 8 : 12;
  const width = bar.offsetWidth,
    height = bar.offsetHeight;
  const centre = (b.left + b.right) / 2 - r.left;
  let x = clamp(centre - width / 2, 6, r.width - width - 6);
  let y = b.top - r.top - height - 44;
  // No room above the title row: use the free gap in the top tool row, like
  // Canva's context bar, so the board title stays readable.
  if (y < firstRow) {
    const spot = toolRowSpot(centre, width, height);
    if (spot) ({ x, y } = spot);
    else y = firstRow;
  }
  bar.style.left = x + 'px';
  bar.style.top = y + 'px';
}
// The free gap in the canvas's top tool row nearest `centre` (view
// coordinates) that fits a bar of this size, or null when there is none.
function toolRowSpot(centre, width, height) {
  const toolbar = $('canvasBar'),
    r = view.getBoundingClientRect(),
    row = toolbar.getBoundingClientRect();
  if (!row.height || toolbar.offsetTop >= r.height / 2) return null;
  let from = 6,
    to = r.width - 6;
  for (const c of toolbar.children) {
    const box = c.getBoundingClientRect();
    if (!box.width) continue;
    const left = box.left - r.left,
      right = box.right - r.left;
    if (right <= centre) from = Math.max(from, right + 8);
    else if (left >= centre) to = Math.min(to, left - 8);
    else (from = right + 8), (to = r.width - 6);
  }
  if (to - from < width) return null;
  return { x: clamp(centre - width / 2, from, to - width), y: row.top - r.top + (row.height - height) / 2 };
}
pagePhotoFile.onchange = async () => {
  const files = [...pagePhotoFile.files].slice(0, 1);
  pagePhotoFile.value = '';
  if (!files.length) return;
  const page = key(),
    before = new Set(design().layers.map((l) => l.id)),
    old = backgroundPhoto();
  const last = undo.at(-1);
  await importArtwork(files, undefined, undefined, true);
  const added = key() === page && design().layers.find((l) => !before.has(l.id) && l.kind === 'image');
  if (!added) return;
  const imported = undo.at(-1) !== last ? undo.at(-1) : null;
  changeLayer((_, s) => {
    const H = SIZES[s.size || size],
      i = s.layers.findIndex((l) => l.id === added.id);
    if (i < 0) return;
    const [p] = s.layers.splice(i, 1);
    const k = Math.max(1080 / p.w, H / p.h);
    Object.assign(p, { w: p.w * k, h: p.h * k, rotation: 0, locked: true });
    p.x = (1080 - p.w) / 2;
    p.y = (H - p.h) / 2;
    if (old) s.layers = s.layers.filter((l) => l.id !== old.id);
    s.layers.unshift(p);
    selection.clear();
    selected = '';
  });
  // One undo takes the photo away: drop the in-between step that only added it
  // where it landed, before it was fitted to the page.
  if (imported && undo.at(-2) === imported) undo.pop();
  selectPage();
};

// Text styling on the bar. Font opens the font browser; size scales the box
// with the type, like dragging a corner, so a step always shows.
function textBarTools(bar, l, multi) {
  const text = !multi && ['text', 'button'].includes(l.kind);
  bar.classList.toggle('textBar', text);
  if (!text) return;
  const face = (typefaces.find(([id]) => id === l.font) || [, l.font || 'Font'])[1];
  const axis = fontAxis(l.font),
    weight = l.weight || axis?.[2] || 400;
  const flag = (id, label, pressed, glyph) =>
    `<button id="${id}" type="button" class="fmtFlag" aria-pressed="${pressed}" aria-label="${label}" title="${label}">${glyph}</button>`;
  const align = l.align || 'center';
  $('objEdit').insertAdjacentHTML(
    'afterend',
    `<span class="textFormat" role="group" aria-label="${barWord('Text style', 'Gaya teks')}">` +
      `<button id="fmtFont" type="button" class="fmtFont" aria-haspopup="dialog" title="${barWord('Font', 'Fon')}" aria-label="${barWord('Font', 'Fon')}: ${barText(face)}"><span>${barText(face)}</span>${icon('down')}</button>` +
      `<span class="fmtSize" role="group" aria-label="${barWord('Font size', 'Saiz fon')}">` +
      toolButton('fmtSmaller', 'minus', barWord('Smaller text', 'Teks lebih kecil')) +
      `<input id="fmtPx" type="number" inputmode="numeric" min="12" max="1600" step="1" value="${Math.round(l.px)}" aria-label="${barWord('Font size', 'Saiz fon')}">` +
      toolButton('fmtBigger', 'plus', barWord('Bigger text', 'Teks lebih besar')) +
      `</span>` +
      `<button id="fmtColour" type="button" class="fmtColour" aria-haspopup="dialog" title="${barWord('Text colour', 'Warna teks')}" aria-label="${barWord('Text colour', 'Warna teks')} ${barText(l.fill)}" style="--paint:${barText(l.fill)}"><b>A</b><i></i></button>` +
      flag('fmtBold', barWord('Bold', 'Tebal'), weight >= 600, '<b>B</b>') +
      flag('fmtItalic', barWord('Italic', 'Condong'), !!l.italic, '<i>I</i>') +
      flag('fmtUnderline', barWord('Underline', 'Garis bawah'), !!l.underline, '<u>U</u>') +
      toolButton('fmtAlign', align, barWord('Align', 'Jajar') + ': ' + barWord(align, { left: 'kiri', center: 'tengah', right: 'kanan' }[align])) +
      `</span><i class="line fmtLine"></i>`,
  );
  $('objEdit').title = barWord('Edit text (Enter or double-click)', 'Sunting teks (Enter atau dwiklik)');
  act('fmtFont', () => fontDialog());
  act('fmtSmaller', () => scaleText(0.9));
  act('fmtBigger', () => scaleText(1.1));
  const px = $('fmtPx');
  px.onchange = () => {
    const v = Math.round(+px.value);
    if (Number.isFinite(v) && v > 0) scaleText(0, clamp(v, 12, 1600));
    else px.value = Math.round(layer()?.px || 0);
  };
  px.onkeydown = (e) => {
    if (e.key === 'Escape') {
      px.value = Math.round(layer()?.px || 0);
      px.blur();
    }
  };
  act('fmtColour', () => {
    phoneColours(false);
    anchorPaint($('fmtColour'));
  });
  act('fmtBold', () =>
    changeLayer((a) => {
      const ax = fontAxis(a.font),
        w = a.weight || ax?.[2] || 400;
      a.weight = w >= 600 ? (ax ? Math.max(ax[0], 400) : 400) : ax ? Math.min(ax[1], 700) : 700;
    }),
  );
  act('fmtItalic', () => changeLayer((a) => (a.italic = !a.italic)));
  act('fmtUnderline', () => changeLayer((a) => (a.underline = !a.underline)));
  act('fmtAlign', () =>
    changeLayer((a) => (a.align = { left: 'center', center: 'right', right: 'left' }[a.align || 'center'])),
  );
}
function scaleText(factor, exact) {
  changeLayer((a) => {
    if (!a?.px) return;
    const px = exact || clamp(Math.round(a.px * factor), 12, 1600);
    const k = px / a.px;
    if (!Number.isFinite(k) || k === 1) return;
    const w = a.w * k;
    const anchor = a.align === 'left' ? a.x : a.align === 'right' ? a.x + a.w : a.x + a.w / 2;
    a.x = a.align === 'left' ? anchor : a.align === 'right' ? anchor - w : anchor - w / 2;
    a.w = w;
    a.h *= k;
    a.px = px;
  }, 'geometry');
}

// On wide screens the colour sheet opens as a popover under its button.
function anchorPaint(trigger) {
  const sheet = $('phonePaint');
  if (!sheet || !trigger || matchMedia('(max-width: 540px)').matches) return;
  sheet.classList.add('anchored');
  const r = trigger.getBoundingClientRect(),
    w = Math.min(340, innerWidth - 16);
  const left = clamp(r.left + r.width / 2 - w / 2, 8, innerWidth - w - 8);
  const below = innerHeight - r.bottom - 16,
    above = r.top - 16;
  sheet.style.left = left + 'px';
  sheet.style.width = w + 'px';
  if (below >= 300 || below >= above) {
    sheet.style.top = r.bottom + 8 + 'px';
    sheet.style.maxHeight = Math.min(below, 560) + 'px';
  } else {
    const h = Math.min(above, 560);
    sheet.style.maxHeight = h + 'px';
    sheet.style.top = 'auto';
    sheet.style.bottom = innerHeight - r.top + 8 + 'px';
  }
  sheet.addEventListener('click', (e) => {
    if (e.target !== sheet) return;
    const box = sheet.getBoundingClientRect();
    if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom) sheet.close();
  });
}
document.addEventListener(
  'keydown',
  (e) => {
    if (e.key !== 'Escape' || !pageSelected || $('modal').open || document.querySelector('dialog[open]')) return;
    if (e.target.matches('input,textarea,select,[contenteditable]')) return;
    e.stopPropagation();
    pick();
  },
  true,
);
