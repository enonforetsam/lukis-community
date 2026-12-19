// Phone tools. On phones (540px and under) the bottom bar becomes the tools for
// whatever is selected: a strip of icon-and-word buttons, the same height as the
// normal bar, that replaces it while a layer is selected. Done is first and
// deselects, which brings the normal bar back. The floating selection bar
// (#onObject) is not shown on phones; desktop and tablets keep it.
//
// Each tool that has choices opens a small sheet directly above the strip (see
// the `above` option in phone-sheet.js), so you can jump from tool to tool
// without closing anything; the open tool's button shows pressed and tapping it
// again closes the sheet. Every change shows on the real design at once:
//   * a tap on a font, swatch, alignment or layer order is one changeLayer step;
//   * a slider previews on every input event with draw() on a copy, and commits
//     one undo step when it is released (the pattern of web/bar-colour.js).
// Tools whose property is not in the layer model are left out (no Border: shapes
// have a fill, but no outline). Lock, Components, Brand kit, Auto layout and All
// settings live in More, which opens the usual layer menu.
//
// showObjectActions (shell.js) calls toolStripSync() after every redraw of the
// selection, so the strip and the open sheet always follow the selection.
Object.assign(icons, {
  typeSize: 'M3 19 8 6l5 13M5 14.5h6M14 19l3.5-8 3.5 8M15.4 16.5h4.2',
  spacing: 'M4 4v16M20 4v16M8 12h8M10 9l-3 3 3 3M14 9l3 3-3 3',
  fade: 'M12 3s6.5 6.6 6.5 11.2A6.5 6.5 0 0 1 5.5 14.2C5.5 9.6 12 3 12 3ZM12 8.5v11',
  swap: 'M4 8h15l-4-4M20 16H5l4 4',
  cutout: 'M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M12 9a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5ZM8 19c0-2.5 1.8-4 4-4s4 1.5 4 4',
});

let toolActive = ''; // id of the tool whose sheet is open
let toolList = []; // the tools for the current selection
let toolSig = '';
let toolCurrent = null; // { id, node, at } of the open sheet
let toolSwitching = false;
let toolFaceCache = null;

const toolEl = (html) => {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
};
const toolAt = () => key() + '/' + [...selection].join(',');
const toolTextKinds = ['text', 'button'];

function toolsFor(l, multi) {
  const sheet = (id, word, ic, build) => ({ id, word, icon: ic, sheet: build });
  const run = (id, word, ic, fn) => ({ id, word, icon: ic, run: fn });
  const done = run('done', 'Done', 'check', () => pick());
  const fade = sheet('fade', 'Fade', 'fade', fadeSheet);
  const order = sheet('layer', 'Layer', 'layers', layerSheet);
  const copy = run('dup', 'Duplicate', 'duplicate', duplicateSelection);
  const del = run('del', 'Delete', 'trash', removeLayer);
  const more = run('more', 'More', 'more', openToolMore);
  if (multi) {
    const group = layerGroupAction();
    return [
      done,
      sheet('align', 'Align', 'middle', alignSheet),
      ...(group
        ? [run('group', group === 'Ungroup' ? 'Ungroup' : 'Group', 'layerFolder', group === 'Ungroup' ? ungroupLayers : groupLayers)]
        : []),
      copy,
      del,
      more,
    ];
  }
  const colour = sheet('colour', 'Colour', 'swatch', colourSheet);
  if (toolTextKinds.includes(l.kind))
    return [
      done,
      run('edit', 'Edit', 'pencil', () => {
        phoneToolsClose();
        beginInline(selected);
      }),
      { ...sheet('font', 'Font', 'text', fontSheet), detent: 0.5 },
      sheet('size', 'Size', 'typeSize', sizeSheet),
      colour,
      sheet('align', 'Align', ['left', 'center', 'right'].includes(l.align) ? l.align : 'center', alignSheet),
      sheet('spacing', 'Spacing', 'spacing', spacingSheet),
      fade,
      order,
      copy,
      del,
      more,
    ];
  if (['rect', 'ellipse'].includes(l.kind)) return [done, colour, fade, order, copy, del, more];
  if (l.kind === 'image')
    return [
      done,
      run('replace', 'Replace', 'upload', () => $('replaceImage').click()),
      run('editimg', 'Edit image', 'crop', () => {
        phoneToolsClose();
        openPhotoTools();
      }),
      run('cutout', 'Cut out', 'cutout', () => {
        phoneToolsClose();
        openPhotoTools(true);
      }),
      fade,
      order,
      copy,
      del,
      more,
    ];
  // Illustrations, icons, vectors and the other art kinds.
  return [
    done,
    run('swap', 'Swap', 'swap', () => {
      phoneToolsClose();
      openSection(layer()?.kind === 'icon' ? 'icons' : 'elements');
    }),
    // A vector has many colours of its own and no single fill.
    ...(l.kind === 'vector' ? [] : [colour]),
    fade,
    order,
    copy,
    del,
    more,
  ];
}

// One undo step: copies of every selected layer, offset a little, now selected.
function duplicateSelection() {
  if (!selection.size) return;
  changeLayer((_, s) => {
    const source = s.layers.filter((l) => selection.has(l.id));
    selection.clear();
    for (const l of source) {
      const id = uid();
      selection.add(id);
      selected = id;
      s.layers.push({
        ...structuredClone(l),
        id,
        x: l.x + 20,
        y: l.layerGroup ? l.y + 20 : clamp(l.y + 20, 0, SIZES[size] - 24),
      });
    }
    tab = 'design';
  });
}
function openToolMore() {
  const b = document.querySelector('#toolStrip [data-tool="more"]');
  if (!b) return;
  if (canvasMenu?.opener === b) return closeCanvasMenu(true);
  phoneToolsClose();
  openObjectMenu({ rect: b.getBoundingClientRect() }, 'touch', b);
}

// ---- the strip -----------------------------------------------------------
function stripFades() {
  const strip = $('toolStrip'),
    row = strip?.querySelector('.stripRow');
  if (!row) return;
  strip.classList.toggle('fadeRight', row.scrollLeft + row.clientWidth < row.scrollWidth - 2);
  strip.classList.toggle('fadeLeft', row.scrollLeft > 2);
}
function renderStrip() {
  const strip = $('toolStrip'),
    row = strip.querySelector('.stripRow');
  const left = row.scrollLeft;
  row.innerHTML = toolList
    .map(
      (t) =>
        '<button type="button" data-tool="' + t.id + '"' +
        (t.id === 'done' ? ' class="stripDone"' : '') +
        (t.sheet ? ' aria-haspopup="dialog" aria-pressed="false"' : '') +
        ' aria-label="' + esc(t.word) + '">' + icon(t.icon) + '<span>' + esc(t.word) + '</span></button>',
    )
    .join('');
  row.scrollLeft = left;
  markTools();
  stripFades();
}
function markTools() {
  for (const b of document.querySelectorAll('#toolStrip [data-tool]')) {
    if (!b.hasAttribute('aria-pressed')) continue;
    const on = b.dataset.tool === toolActive;
    b.setAttribute('aria-pressed', String(on));
    b.classList.toggle('active', on);
  }
}
function toolStripSync() {
  const strip = $('toolStrip');
  if (!strip) return;
  const l = selected && layer();
  if (!phone() || !l || l.hidden || l.locked || tab === 'layers') {
    if (!strip.hidden) strip.hidden = true;
    main.classList.remove('stripOn');
    toolList = [];
    toolSig = '';
    phoneToolsClose();
    return;
  }
  toolList = toolsFor(l, selection.size > 1);
  const sig = toolList.map((t) => t.id + t.icon + t.word).join();
  if (sig !== toolSig || strip.hidden) {
    toolSig = sig;
    renderStrip();
  }
  const wasHidden = strip.hidden;
  strip.hidden = false;
  main.classList.add('stripOn');
  if (wasHidden) stripFades();
  if (!toolActive) return;
  if (!toolList.some((t) => t.id === toolActive)) return phoneToolsClose();
  // Another layer is selected: the same tool now edits that one.
  if (toolCurrent?.at !== toolAt()) return openTool(toolActive);
  toolCurrent.node.sync?.();
}
function phoneToolsClose() {
  if (toolActive && phoneSheet.current().startsWith('tool-')) phoneSheet.close('api');
  else if (toolActive) {
    toolActive = '';
    toolCurrent = null;
    markTools();
  }
}
function openTool(id) {
  const t = toolList.find((x) => x.id === id);
  if (!t?.sheet) return;
  const node = t.sheet();
  node.classList.add('toolSheet');
  toolSwitching = true;
  const box = phoneSheet.open({
    id: 'tool-' + id,
    title: t.word,
    node,
    detent: t.detent || 0.3,
    above: $('toolStrip'),
    onClose: () => {
      if (toolSwitching || toolActive !== id) return;
      toolActive = '';
      toolCurrent = null;
      markTools();
    },
  });
  toolSwitching = false;
  if (!box) return;
  toolActive = id;
  toolCurrent = { id, node, at: toolAt() };
  markTools();
  node.sync?.();
}
function setupPhoneTools() {
  const strip = $('toolStrip');
  strip.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-tool]');
    const t = b && toolList.find((x) => x.id === b.dataset.tool);
    if (!t) return;
    if (!t.sheet) return t.run();
    if (toolActive === t.id) phoneSheet.close('api');
    else openTool(t.id);
  });
  strip.querySelector('.stripRow').addEventListener('scroll', stripFades, { passive: true });
  addEventListener('resize', stripFades);
  matchMedia('(max-width: 540px)').addEventListener('change', () => toolStripSync());
  // Swiping the sheet away, Back and Escape all end here too.
}

// ---- sheet pieces --------------------------------------------------------
// Draw a copy of the scene with one change, without touching history.
function toolPreview(set) {
  const scene = copyScene(design());
  const a = scene.layers.find((x) => x.id === selected);
  if (!a) return;
  set(a);
  draw(scene);
}
// A slider row. `input` previews, `change` (the release) commits one step.
function toolSlider({ id, label, min, max, step, fmt, set }) {
  const row = toolEl(
    '<div class="tsRow"><label for="ts-' + id + '">' + label + '</label>' +
      '<input id="ts-' + id + '" type="range" min="' + min + '" max="' + max + '" step="' + step + '">' +
      '<output for="ts-' + id + '"></output></div>',
  );
  const input = row.querySelector('input'),
    out = row.querySelector('output');
  let down = false;
  const show = (v) => (out.textContent = fmt(v));
  input.addEventListener('pointerdown', () => (down = true));
  for (const ev of ['pointerup', 'pointercancel', 'blur']) input.addEventListener(ev, () => (down = false));
  input.addEventListener('input', () => {
    down = true;
    const v = +input.value;
    show(v);
    toolPreview((a) => set(a, v));
  });
  input.addEventListener('change', () => {
    down = false;
    const v = +input.value;
    changeLayer((a) => set(a, v));
  });
  row.set = (v, lo = min, hi = max) => {
    if (down) return;
    input.min = Math.min(lo, v);
    input.max = Math.max(hi, v);
    input.value = v;
    show(v);
  };
  return row;
}

function fadeSheet() {
  const row = toolSlider({
    id: 'fade', label: 'Fade', min: 0, max: 100, step: 1, fmt: (v) => Math.round(v) + '%',
    set: (a, v) => (a.opacity = clamp(v, 0, 100)),
  });
  row.sync = () => row.set(Math.round(layer()?.opacity ?? 100));
  const node = toolEl('<div class="tsBox"></div>');
  node.append(row);
  node.sync = row.sync;
  return node;
}
function sizeSheet() {
  const row = toolSlider({
    id: 'size', label: 'Size', min: 12, max: 400, step: 1, fmt: (v) => Math.round(v),
    set: (a, v) => (a.px = clamp(v, 12, 1600)),
  });
  const node = toolEl('<div class="tsBox"></div>');
  node.append(row);
  node.sync = () => {
    const px = Math.round(layer()?.px ?? 100);
    row.set(px, 12, clamp(Math.ceil((px * 2) / 10) * 10, 200, 1600));
  };
  return node;
}
function spacingSheet() {
  const tracking = toolSlider({
    id: 'tracking', label: 'Letters', min: -20, max: 100, step: 0.5, fmt: (v) => (+v).toFixed(1).replace(/\.0$/, ''),
    set: (a, v) => (a.tracking = clamp(v, -200, 500)),
  });
  const leading = toolSlider({
    id: 'leading', label: 'Lines', min: 0.6, max: 3, step: 0.05, fmt: (v) => (+v).toFixed(2),
    set: (a, v) => (a.leading = clamp(v, 0.4, 5)),
  });
  const auto = toolEl('<button type="button" class="tsAuto" aria-label="Automatic line height">Auto</button>');
  leading.append(auto);
  auto.onclick = () => changeLayer((a) => (a.leading = 0));
  const node = toolEl('<div class="tsBox"></div>');
  node.append(tracking, leading);
  node.sync = () => {
    const l = layer();
    if (!l) return;
    tracking.set(l.tracking || 0, -20, 100);
    leading.set(l.leading || 1.1, 0.6, 3);
    if (!l.leading) leading.querySelector('output').textContent = 'Auto';
    auto.setAttribute('aria-pressed', String(!l.leading));
  };
  return node;
}

const toolWeightNames = {
  100: 'Thin', 200: 'Extra light', 300: 'Light', 400: 'Regular', 500: 'Medium', 600: 'Semibold',
  700: 'Bold', 800: 'Extra bold', 900: 'Black', 1000: 'Ultra',
};
function toolWeights(l) {
  const normal = ['poster', 'condensed'].includes(l.font);
  const weights = normal
    ? [400, 700]
    : l.font === 'serif'
      ? [400, 500, 600, 700, 800, 900]
      : Array.from({ length: l.font === 'mono' ? 8 : 10 }, (_, i) => (i + 1) * 100);
  if (l.weight && !weights.includes(l.weight)) weights.push(l.weight);
  return [[0, 'Auto'], ...weights.map((w) => [w, toolWeightNames[w] || String(w)])];
}
// Each typeface name drawn in its own face, with the renderer that draws the design.
function toolFace(face, name) {
  toolFaceCache ??= new Map();
  if (toolFaceCache.has(face)) return toolFaceCache.get(face);
  let html = '<span>' + esc(name) + '</span>';
  try {
    const example = {
      ...layer(), kind: 'text', x: 0, y: 0, w: 1080, h: 280, rotation: 0, opacity: 100, text: name,
      px: 155, align: 'left', leading: 0, tracking: 0, italic: false, underline: false, hidden: false, fill: '#000000',
    };
    delete example.layerGroup;
    delete example.component;
    delete example.flow;
    setTypeface(example, face);
    const temp = document.createElement('template');
    temp.innerHTML = render({ ...design(), dither: undefined, layers: [example] });
    const row = temp.content.querySelector('[data-layer]');
    row.removeAttribute('data-layer');
    for (const el of [row, ...row.querySelectorAll('[fill]')]) el.setAttribute('fill', 'currentColor');
    for (const el of row.querySelectorAll('[stroke]')) el.setAttribute('stroke', 'currentColor');
    html = '<svg viewBox="0 0 1080 280" preserveAspectRatio="xMinYMid meet" aria-hidden="true">' + row.outerHTML + '</svg>';
  } catch {}
  toolFaceCache.set(face, html);
  return html;
}
function fontSheet() {
  const node = toolEl(
    '<div class="tsFont"><div class="tsChips" role="radiogroup" aria-label="Weight"></div>' +
      '<div class="tsFaces" role="radiogroup" aria-label="Typeface"></div></div>',
  );
  const chips = node.querySelector('.tsChips'),
    faces = node.querySelector('.tsFaces');
  let chipsFor = '';
  faces.innerHTML = typefaces
    .map(
      ([id, name]) =>
        '<button type="button" role="radio" aria-checked="false" aria-label="' + esc(name) + '" data-face="' + id + '">' +
        '<span class="tsSample">' + toolFace(id, name) + '</span>' + icon('check') + '</button>',
    )
    .join('');
  node.addEventListener('click', (e) => {
    const f = e.target.closest('[data-face]'),
      w = e.target.closest('[data-weight]');
    if (f) changeLayer((a) => setTypeface(a, f.dataset.face));
    else if (w) changeLayer((a) => (a.weight = Number(w.dataset.weight)));
  });
  node.sync = () => {
    const l = layer();
    if (!l) return;
    const list = toolWeights(l);
    const sig = l.font + list.map((x) => x[0]).join();
    if (sig !== chipsFor) {
      chipsFor = sig;
      chips.innerHTML = list
        .map(([w, name]) => '<button type="button" role="radio" aria-checked="false" data-weight="' + w + '">' + name + '</button>')
        .join('');
    }
    for (const b of chips.children) b.setAttribute('aria-checked', String(+b.dataset.weight === (l.weight || 0)));
    for (const b of faces.children) b.setAttribute('aria-checked', String(b.dataset.face === l.font));
    chips.querySelector('[aria-checked=true]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  };
  return node;
}

function colourSheet() {
  const node = toolEl('<div class="tsSwatches" role="radiogroup" aria-label="Colour"></div>');
  let paints = barColourPaints(layer().fill);
  let built = '';
  const custom = () => node.querySelector('#toolColourCustom');
  node.addEventListener('click', (e) => {
    const sw = e.target.closest('[data-paint]');
    if (sw) changeLayer((a) => (a.fill = sw.dataset.paint));
    else if (e.target.closest('#toolColourCustom')) pickColour(custom());
  });
  // The full picker previews live with input events and commits with change.
  node.addEventListener('input', (e) => {
    if (e.target.id !== 'toolColourCustom') return;
    toolPreview((a) => (a.fill = e.target.value));
  });
  node.addEventListener('change', (e) => {
    if (e.target.id !== 'toolColourCustom') return;
    const paint = e.target.value.toUpperCase();
    if (!paints.includes(paint)) paints = [paint, ...paints].slice(0, 12);
    changeLayer((a) => (a.fill = paint));
  });
  node.sync = () => {
    const l = layer();
    if (!l) return;
    const now = String(l.fill).toUpperCase();
    const hex = parsePaint(l.fill) || '#000000';
    if (parsePaint(l.fill) && !paints.includes(now)) paints = [now, ...paints].slice(0, 12);
    const sig = paints.join();
    if (sig !== built) {
      built = sig;
      node.innerHTML =
        '<button type="button" id="toolColourCustom" class="tsCustom" aria-label="Custom colour" aria-haspopup="dialog" aria-controls="colourPicker" value="' +
        hex + '">' + icon('plus') + '<span>Custom</span></button>' +
        '<label for="toolColourCustom" class="srOnly">Colour</label>' +
        paints
          .map((c) => '<button type="button" class="tsSwatch" role="radio" aria-checked="false" aria-label="Colour ' + c + '" data-paint="' + c + '" style="--paint:' + c + '"></button>')
          .join('');
    }
    if (custom()) custom().value = hex;
    for (const b of node.querySelectorAll('[data-paint]')) b.setAttribute('aria-checked', String(b.dataset.paint === now));
  };
  return node;
}

function alignSheet() {
  const multi = selection.size > 1;
  const items = multi
    ? [
        ['Left', 'leftedge'], ['Centre', 'middle'], ['Right', 'rightedge'],
        ['Top', 'topedge'], ['Middle', 'centerline'], ['Bottom', 'botedge'],
      ]
    : [['Left', 'left'], ['Centre', 'center'], ['Right', 'right']];
  const node = toolEl(
    '<div class="tsSeg" role="' + (multi ? 'group' : 'radiogroup') + '" aria-label="Align">' +
      items
        .map(([word, ic], i) =>
          '<button type="button" ' + (multi ? '' : 'role="radio" aria-checked="false" ') +
          'data-i="' + i + '" aria-label="Align ' + word.toLowerCase() + '">' + icon(ic) + '<span>' + word + '</span></button>')
        .join('') +
      '</div>',
  );
  node.addEventListener('click', (e) => {
    const b = e.target.closest('[data-i]');
    if (!b) return;
    const i = +b.dataset.i;
    if (multi) alignSelection(i);
    else changeLayer((a) => (a.align = ['left', 'center', 'right'][i]));
  });
  node.sync = () => {
    if (multi) return;
    const align = layer()?.align || 'center';
    for (const b of node.querySelectorAll('[data-i]'))
      b.setAttribute('aria-checked', String(['left', 'center', 'right'][+b.dataset.i] === align));
  };
  return node;
}

function layerSheet() {
  const moves = [
    ['front', 'To front', 'toFront'],
    ['up', 'Forward', 'up'],
    ['down', 'Backward', 'layerDown'],
    ['back', 'To back', 'toBack'],
  ];
  const node = toolEl(
    '<div class="tsSeg" role="group" aria-label="Layer order">' +
      moves
        .map(([m, word, ic]) => '<button type="button" data-move="' + m + '" aria-label="' + word + '">' + icon(ic) + '<span>' + word + '</span></button>')
        .join('') +
      '</div>',
  );
  node.addEventListener('click', (e) => {
    const b = e.target.closest('[data-move]');
    if (b && !b.disabled) arrangeSelection(b.dataset.move);
  });
  node.sync = () => {
    for (const b of node.querySelectorAll('[data-move]')) b.disabled = !arrangePlan(b.dataset.move);
  };
  return node;
}

setupPhoneTools();
