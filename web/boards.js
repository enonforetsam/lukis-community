// Artboards are objects too, as in Figma. Click a board's title, an empty part
// of the page or a board in the overview to select it. Shift-click adds or
// removes boards, and Shift-drag on the desk draws a box around them. Delete,
// Duplicate, moving and the background colour then act on every selected
// board, each as one undo step.
//
// Campaign boards are generated six to a product (two languages, three sizes),
// so deleting one deletes its product row after a confirmation.
let boardPick = new Set();

function boardIds() {
  return [...boardPick].filter((id) => boardMap.has(id));
}
function boardName(b) {
  return b.p.independent ? b.p.name_en : b.p['name_' + b.lang] || b.p.sku;
}

// Outline the selected boards: the live page and the snapshot tiles.
function markBoards(ids = new Set(boardIds())) {
  holder.classList.toggle('picked', ids.has(key()));
  for (const [id, el] of nearby) el.classList.toggle('picked', ids.has(id));
  $('boardtitle')?.setAttribute('aria-pressed', String(ids.has(key())));
}

function selectBoards(ids, toggle = false) {
  const next = new Set(toggle ? boardIds() : []);
  for (const id of ids) {
    if (!boardMap.has(id)) continue;
    if (toggle && next.has(id)) next.delete(id);
    else next.add(id);
  }
  selection.clear();
  selected = '';
  peekId = '';
  // A page background (select-bars.js) and whole boards are separate selections.
  clearPage();
  boardPick = next;
  tab = 'design';
  closeCanvasMenu();
  panel();
  hit();
  markBoards();
}
// One board becomes the live page as well. Shift keeps the current one.
let lastBoardTap = { id: '', t: 0 };
function selectBoard(id, shift = false, focus = false) {
  if (shift) return selectBoards([id], true);
  // In the overview a second click on the same board opens it, like a
  // double-click in Figma. The first click turns the tile into the live
  // board and pointer capture retargets the second, so dblclick never fires.
  const now = performance.now(),
    twice = cam.z < 0.14 && lastBoardTap.id === id && now - lastBoardTap.t < 500;
  lastBoardTap = twice ? { id: '', t: 0 } : { id, t: now };
  if (id !== key()) go(id, focus);
  selectBoards([id]);
  if (twice) centerBoard();
}
function clearBoards() {
  if (!boardPick.size) return;
  boardPick.clear();
  markBoards();
}

// Drag one board, or every selected board when the dragged one is selected.
function boardMover(id) {
  const ids = boardPick.has(id) && boardPick.size > 1 ? boardIds() : [id];
  const items = ids
    .map((i) => boardMap.get(i))
    .filter(Boolean)
    .map((b) => ({ b, x: b.x, y: b.y }));
  return {
    move(dx, dy) {
      cam.auto = false;
      for (const it of items) {
        it.b.x = Math.round(it.x + dx);
        it.b.y = Math.round(it.y + dy);
      }
      camera();
    },
    commit() {
      if (items.every((it) => it.b.x === it.x && it.b.y === it.y)) return false;
      edit(() => {
        for (const it of items) (doc.layout ??= {})[it.b.id] = { x: it.b.x, y: it.b.y };
      });
      return true;
    },
    cancel() {
      for (const it of items) Object.assign(it.b, { x: it.x, y: it.y });
      camera();
    },
  };
}

// Snapshot tiles: a click selects, a drag moves, a double-click zooms in.
// Touch keeps the original tap-to-open, and the keyboard opens with Enter.
function tilePress(e, id) {
  if (contextClick(e) || e.button !== 0 || cam.space || cam.mode === 'pan') return;
  if (e.pointerType === 'touch') return;
  e.preventDefault();
  const el = e.currentTarget,
    start = { x: e.clientX, y: e.clientY };
  el.setPointerCapture(e.pointerId);
  let mover = null;
  const done = () => {
    el.onpointermove = el.onpointerup = el.onpointercancel = el.onlostpointercapture = null;
    endMeasure();
  };
  el.onpointermove = (m) => {
    const dx = (m.clientX - start.x) / cam.z,
      dy = (m.clientY - start.y) / cam.z;
    if (!mover) {
      if (Math.hypot(m.clientX - start.x, m.clientY - start.y) < 5) return;
      mover = boardMover(id);
    }
    mover.move(dx, dy);
    measureAt(m, 'X ' + Math.round(boardMap.get(id)?.x ?? 0) + '   Y ' + Math.round(boardMap.get(id)?.y ?? 0));
  };
  el.onpointerup = (u) => {
    done();
    // As in Figma, the board you dragged ends up selected.
    if (mover) mover.commit();
    if (!mover || !boardPick.has(id)) selectBoard(id, !mover && u.shiftKey, false);
  };
  el.onpointercancel = el.onlostpointercapture = () => {
    done();
    mover?.cancel();
  };
}

// Shift-drag on the desk: select every board the box touches, in world units.
function startBoardMarquee(e) {
  e.preventDefault();
  e.stopPropagation();
  const box = document.createElement('div'),
    vp = view.getBoundingClientRect();
  const world = (x, y) => ({
    x: cam.x + (x - vp.left - vp.width / 2) / cam.z,
    y: cam.y + (y - vp.top - vp.height / 2) / cam.z,
  });
  const base = new Set(boardIds()),
    events = new AbortController(),
    opts = { signal: events.signal };
  let active = false,
    current = base;
  box.id = 'marquee';
  view.setPointerCapture(e.pointerId);
  function move(ev) {
    if (ev.pointerId !== e.pointerId) return;
    if (!active && Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) < 4) return;
    if (!active) {
      view.append(box);
      active = true;
      $('onObject').hidden = true;
    }
    const x = Math.min(e.clientX, ev.clientX),
      y = Math.min(e.clientY, ev.clientY),
      w = Math.abs(ev.clientX - e.clientX),
      h = Math.abs(ev.clientY - e.clientY);
    Object.assign(box.style, { left: x - vp.left + 'px', top: y - vp.top + 'px', width: w + 'px', height: h + 'px' });
    const a = world(x, y),
      b = world(x + w, y + h);
    current = new Set(base);
    for (const t of boardMap.values())
      if (t.x <= b.x && t.x + 1080 >= a.x && t.y <= b.y && t.y + t.h >= a.y) current.add(t.id);
    markBoards(current);
    measureAt(ev, current.size === 1 ? '1 artboard' : current.size + ' artboards');
  }
  function finish(commit) {
    events.abort();
    box.remove();
    endMeasure();
    if (view.hasPointerCapture(e.pointerId)) view.releasePointerCapture(e.pointerId);
    if (commit && active && current.size) {
      const ids = [...current];
      if (ids.length === 1 && ids[0] !== key()) go(ids[0], false);
      selectBoards(ids);
    } else markBoards();
  }
  view.addEventListener('pointermove', move, opts);
  view.addEventListener('pointerup', (ev) => ev.pointerId === e.pointerId && finish(true), opts);
  view.addEventListener('lostpointercapture', () => finish(false), opts);
  window.addEventListener('blur', () => finish(false), opts);
  window.addEventListener(
    'keydown',
    (ev) => {
      if (ev.key === 'Escape') {
        ev.stopPropagation();
        finish(false);
      }
    },
    { signal: events.signal, capture: true },
  );
}

// Find a free spot beside a board, to the right first, then to the left.
function freeBoardSpot(from, h, taken) {
  const clear = (x, y) =>
    !taken.some((b) => x < b.x + 1160 && x + 1160 > b.x && y < b.y + b.h + 80 && y + h + 80 > b.y);
  for (let step = 1; step < 1000; step++)
    for (const x of [from.x + 1350 * step, from.x - 1350 * step]) if (clear(x, from.y)) return { x, y: from.y };
  return { x: from.x, y: from.y + from.h + 200 };
}

function duplicateBoards(ids = boardIds()) {
  const sources = ids.map((id) => boardMap.get(id)).filter(Boolean);
  if (!sources.length) return;
  if ((doc.boards?.length || 0) + sources.length > 1000)
    return error('This project has room for ' + (1000 - (doc.boards?.length || 0)) + ' more artboards.');
  const made = [];
  try {
    const taken = [...boardMap.values()];
    for (const b of sources) {
      const scene = structuredClone(design(b.p, b.lang, b.size));
      const name = [...(boardName(b) + ' copy')].slice(0, 70).join('');
      const copy = independentCopy(scene, name, b.p);
      const spot = freeBoardSpot(b, b.h, taken);
      taken.push({ x: spot.x, y: spot.y, h: b.h });
      made.push({ ...copy, spot });
    }
  } catch (err) {
    return error(err);
  }
  const ids2 = made.map(({ product: p }) => key(p, p.lang, p.size));
  edit(() => {
    for (const { product, scene, spot } of made) {
      const id = key(product, product.lang, product.size);
      (doc.boards ??= []).push(product);
      doc.scenes[id] = scene;
      (doc.layout ??= {})[id] = spot;
    }
    const first = made[0].product;
    sku = first.sku;
    lang = first.lang;
    size = first.size;
    selected = '';
    selection.clear();
    tab = 'design';
    // One copy comes into view. Several keep the camera where it is.
    if (made.length === 1) cam.auto = true;
    else {
      cam.auto = false;
      cam.id = key();
    }
  });
  if (!ids2.every((id) => boardMap.has(id))) return;
  selectBoards(ids2);
  toast(made.length === 1 ? 'Duplicated artboard' : 'Duplicated ' + made.length + ' artboards');
}

// Ask first when a campaign product (six designs) is part of the deletion.
// cancel runs instead of a plain close when the confirmation is dismissed.
function deleteBoards(ids = boardIds(), { cancel } = {}) {
  const list = ids.map((id) => boardMap.get(id)).filter(Boolean);
  if (!list.length) return;
  const loose = list.filter((b) => b.p.independent);
  const products = [
    ...new Map(list.filter((b) => !b.p.independent).map((b) => [b.p.sku, b.p])).values(),
  ];
  if (products.length && products.length >= doc.products.length)
    return toast('A project keeps at least one campaign product. Add another product first.');
  if (!products.length) return dropBoards(loose, []);
  const one = products.length === 1,
    name = one ? products[0]['name_' + lang] || products[0].sku : '';
  dialog(
    one ? 'Delete ' + name + '?' : 'Delete ' + products.length + ' products?',
    '<p>' +
      (one
        ? esc(name) + ' is a campaign product. Its 6 designs'
        : 'These campaign products and their ' + products.length * 6 + ' designs') +
      ' (English and Bahasa Melayu, in square, portrait and story) come from one product row, so they are deleted together' +
      (loose.length
        ? ', with ' + loose.length + (loose.length === 1 ? ' artboard' : ' artboards')
        : '') +
      '. Undo brings them back.</p>' +
      button(
        'confirmDrop',
        one ? 'Delete product and its 6 designs' : 'Delete ' + products.length + ' products',
        'trash',
        'danger border',
      ) +
      button('cancelDrop', 'Cancel'),
  );
  act('confirmDrop', () => {
    closeDialog();
    dropBoards(loose, products);
  });
  act('cancelDrop', cancel || closeDialog);
}
function dropBoards(loose, products) {
  const skus = new Set(products.map((p) => p.sku)),
    own = new Set(loose.map((b) => b.p.sku)),
    gone = new Set(loose.map((b) => b.id));
  for (const p of products) for (const l of langs) for (const z of Object.keys(SIZES)) gone.add(key(p, l, z));
  const from = board();
  if (![...boardMap.keys()].some((id) => !gone.has(id)))
    return toast('Keep at least one design in the project.');
  const spot = { x: from.x + 540, y: from.y + from.h / 2 };
  const distance = (b) => (b.x + 540 - spot.x) ** 2 + (b.y + b.h / 2 - spot.y) ** 2;
  edit(() => {
    doc.products = doc.products.filter((p) => !skus.has(p.sku));
    if (doc.boards) doc.boards = doc.boards.filter((p) => !own.has(p.sku));
    for (const map of [doc.scenes, doc.approved, doc.layout, doc.guides, doc.masterLinks])
      if (map) for (const id of gone) delete map[id];
    if (doc.clientForms) for (const s of skus) delete doc.clientForms[s];
    if (doc.csvChanges) doc.csvChanges = doc.csvChanges.filter((id) => !gone.has(id));
    // A website made from a deleted poster goes back to the campaign layout.
    if (doc.site?.poster && gone.has(doc.site.poster.id)) delete doc.site.poster;
    // Campaign boards are laid out in product order, so a deleted product
    // closes its gap. Choose the next live page from the new layout.
    indexBoards();
    const next = boardMap.get(from.id) ||
      [...boardMap.values()].reduce((a, b) => (distance(b) < distance(a) ? b : a));
    sku = next.p.sku;
    lang = next.lang;
    size = next.size;
    selected = '';
    selection.clear();
    boardPick.clear();
    peekId = '';
    tab = 'design';
    // Zoomed in, bring the next page into view. In the overview, keep the
    // camera still, as Figma does.
    if (cam.z >= 0.14) cam.auto = true;
    else {
      cam.auto = false;
      cam.id = next.id;
    }
  });
  if ([...gone].some((id) => boardMap.has(id))) return;
  toast(
    (gone.size === 1 ? 'Deleted 1 design' : 'Deleted ' + gone.size + ' designs') + ' · Undo to restore',
  );
}

// Fill: one background colour for every selected board.
function paintBoards(colour, ids = boardIds()) {
  const value = parsePaint(colour);
  if (!value) return toast('Enter a 3 or 6 digit hex colour.');
  edit(() => {
    for (const id of ids) {
      const b = boardMap.get(id);
      if (!b) continue;
      const scene = (doc.scenes[id] ??= make(b.p, b.lang, b.size));
      if (scene.bg.toUpperCase() === value.toUpperCase()) continue;
      scene.bg = value;
      delete doc.approved[id];
    }
  });
}
function renameBoardDialog(id = key()) {
  const b = boardMap.get(id);
  if (!b?.p.independent) return;
  dialog('Rename artboard', field('boardRename', 'Name', b.p.name_en) + button('saveRename', 'Rename', 'pencil', 'primary'));
  $('boardRename').maxLength = 70;
  $('boardRename').focus();
  $('boardRename').select();
  const commit = () => {
    const v = $('boardRename').value.trim().slice(0, 70);
    closeDialog();
    if (!v || v === b.p.name_en) return;
    edit(() => {
      const p = doc.boards.find((x) => x.sku === b.p.sku);
      p.name_en = p.name_ms = v;
      make(p, p.lang, p.size);
    });
  };
  $('boardRename').onkeydown = (e) => {
    if (e.key === 'Enter') commit();
  };
  act('saveRename', commit);
}
function campaignSet(id = key()) {
  const b = boardMap.get(id);
  if (!b || b.p.independent) return [id];
  return langs.flatMap((l) => Object.keys(SIZES).map((z) => key(b.p, l, z)));
}

// Several boards: background, duplicate and delete. One board keeps its own
// page panel, with an Artboard section added by artboardActions().
function boardsPanel() {
  const ids = boardIds(),
    scenes = ids.map((id) => {
      const b = boardMap.get(id);
      return design(b.p, b.lang, b.size);
    });
  const colours = new Set(scenes.map((s) => s.bg.toUpperCase())),
    shared = colours.size === 1 ? [...colours][0] : '';
  const independent = ids.every((id) => boardMap.get(id).p.independent);
  $('panel').innerHTML =
    '<section class="group boardsHead"><div class="row"><h3>' +
    icon('frame') +
    ids.length +
    ' artboards</h3>' +
    button('clearBoards', 'Clear', 'close', 'quiet') +
    '</div><p class="sub">Shift-click a board, or Shift-drag on the desk, to add or remove boards.</p></section>' +
    '<section class="group pageColour"><div class="row"><h3>Background</h3><span class="sub">' +
    (shared ? 'All ' + ids.length : 'Mixed') +
    '</span></div>' +
    '<div class="grid">' +
    color('boardsBg', 'Fill', shared || scenes[0].bg) +
    '</div><div class="swatches">' +
    palette
      .map(
        (c, i) =>
          '<button class="swatch ' +
          (shared === c ? 'active' : '') +
          '" style="--paint:' +
          c +
          '" aria-label="Background ' +
          ['yellow', 'pink', 'mint', 'peach', 'lavender', 'sky'][i] +
          ' for all selected"></button>',
      )
      .join('') +
    '</div></section>' +
    '<section class="group boardActions"><h3>Artboards</h3><div class="grid">' +
    button('boardsFit', 'Fit on screen', 'fit') +
    button('boardsDup', 'Duplicate', 'copy') +
    '</div>' +
    button(
      'boardsDrop',
      independent ? 'Delete ' + ids.length + ' artboards' : 'Delete…',
      'trash',
      'danger border',
    ) +
    '</section>';
  $('boardsBg').dataset.boards = 'true';
  if (!shared) $('boardsBgHex').value = '';
  if (!shared) $('boardsBgHex').placeholder = 'Mixed';
  on('boardsBg', (v) => paintBoards(v, ids));
  document
    .querySelectorAll('#panel .swatch')
    .forEach((b, i) => (b.onclick = () => paintBoards(palette[i], ids)));
  act('clearBoards', () => pick());
  act('boardsFit', () => frameBoards(ids.map((id) => boardMap.get(id))));
  act('boardsDup', () => duplicateBoards(ids));
  act('boardsDrop', () => deleteBoards(ids));
}
// Appended to the single-board panel for campaign boards. Artboards already
// carry these in studioPanel().
function artboardActions() {
  const b = board();
  return (
    '<section class="group boardActions"><div class="row"><h3>Artboard</h3><span class="sub">' +
    esc(b.p.sku) +
    ' · ' +
    b.lang.toUpperCase() +
    ' · ' +
    interfaceLabel(cap(b.size)) +
    '</span></div><div class="grid">' +
    button('boardDup', 'Duplicate', 'copy') +
    button('boardSet', 'Select all 6', 'grid') +
    '</div>' +
    button('boardDrop', 'Delete product…', 'trash', 'danger border') +
    '</section>'
  );
}
function wireArtboardActions() {
  act('boardDup', () => duplicateBoards([key()]));
  act('boardSet', () => selectBoards(campaignSet()));
  act('boardDrop', () => deleteBoards([key()]));
}

function boardMenuItems(ids) {
  // null, not false: false?.p would read a property of undefined.
  const one = ids.length === 1 ? boardMap.get(ids[0]) : null;
  const loose = ids.every((id) => boardMap.get(id)?.p.independent);
  return [
    ...(one?.p.independent
      ? [{ label: 'Rename…', icon: 'pencil', run: () => renameBoardDialog(one.id) }]
      : []),
    { label: 'Duplicate', icon: 'duplicate', keys: 'Mod D', run: () => duplicateBoards(ids) },
    ...(one && !one.p.independent
      ? [{ label: 'Select all 6 versions', icon: 'grid', run: () => selectBoards(campaignSet(one.id)) }]
      : []),
    { label: 'Select all artboards', icon: 'layerSelect', keys: 'Mod A', run: () => selectBoards([...boardMap.keys()]) },
    '-',
    {
      label: one ? 'Zoom to artboard' : 'Zoom to selection',
      icon: 'fit',
      run: () => (one ? (go(one.id, true), selectBoards([one.id])) : frameBoards(ids.map((id) => boardMap.get(id)))),
    },
    '-',
    {
      label: loose
        ? ids.length === 1
          ? 'Delete artboard'
          : 'Delete ' + ids.length + ' artboards'
        : 'Delete product…',
      icon: 'trash',
      keys: 'Delete',
      danger: true,
      run: () => deleteBoards(ids),
    },
  ];
}
function centreOfBoards() {
  const r = holder.getBoundingClientRect(),
    v = view.getBoundingClientRect();
  return {
    x: clamp(r.left + r.width / 2, v.left + 8, v.right - 8),
    y: clamp(r.top + Math.min(40, r.height / 2), v.top + 8, v.bottom - 8),
  };
}
function openBoardMenu(id, at, by = 'mouse') {
  if (!boardPick.has(id)) selectBoard(id);
  const ids = boardIds();
  openCanvasMenu(boardMenuItems(ids), at, {
    by,
    label: ids.length > 1 ? ids.length + ' artboards' : boardName(boardMap.get(ids[0])),
  });
}

// Keyboard: only while boards, not layers, are selected.
function boardShortcut(e, k, mod) {
  if (!boardPick.size || selection.size || !boardIds().length) return;
  if (!mod && !e.altKey && ['delete', 'backspace'].includes(k)) return () => deleteBoards();
  if (k === 'contextmenu' || (e.shiftKey && !mod && k === 'f10'))
    return () => openBoardMenu(boardIds().includes(key()) ? key() : boardIds()[0], centreOfBoards(), 'keyboard');
  if (mod && !e.shiftKey && k === 'd') return () => duplicateBoards();
  if (mod && !e.shiftKey && k === 'a') return () => selectBoards([...boardMap.keys()]);
  if (!mod && k === 'enter' && boardIds().length === 1 && e.target === document.body)
    return () => {
      go(boardIds()[0], true);
      selectBoards([key()]);
    };
}
