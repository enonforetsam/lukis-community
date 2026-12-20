// Camera units are design pixels. Only the active scene is live SVG. The other
// visible boards are virtualized snapshots rendered by the same Rust renderer.
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const standalone = () => !!row()?.independent;
const cam = { x: 540, y: 675, z: 0.45, id: '', mode: 'select', space: false, snap: true, auto: true };
const pasteboard = new Map(),
  nearby = new Map();
let boardMap = new Map(),
  selection = new Set(),
  clip = [],
  pull = null,
  hitDrag = null,
  cameraFrame = 0,
  cameraQueue = [],
  cluster = null;
const view = $('viewport'),
  holder = $('holder');
const boardTitle = (b) =>
  b.p.independent
    ? b.p.name_en
    : b.p.sku + '  ·  ' + b.p['name_' + b.lang] + '  /  ' + b.lang.toUpperCase();
const board = () => boardMap.get(key());
function indexBoards() {
  const list = new Map();
  function add(p, l, z, x, y) {
    const id = key(p, l, z),
      pos = doc.layout?.[id];
    list.set(id, { p, lang: l, size: z, id, x: pos?.x ?? x, y: pos?.y ?? y, h: SIZES[z] });
  }
  doc.products.forEach((p, i) =>
    langs.forEach((l, j) =>
      ['portrait', 'square', 'story'].forEach((z, k) =>
        add(p, l, z, ((i % 3) * 6 + j * 3 + k) * 1690, Math.floor(i / 3) * 2360),
      ),
    ),
  );
  (doc.boards || []).forEach((p, i) => add(p, p.lang, p.size, -1690 * (i + 1), 0));
  boardMap = list;
}
function centerBoard() {
  const b = board();
  if (!b) return;
  cam.x = b.x + 540;
  cam.y = b.y + b.h / 2;
  cam.id = b.id;
  cam.auto = true;
  if (phone()) {
    // Slim chrome: the artboard gets all the room between the top bar and the
    // tools, with only a few pixels of margin.
    const tools = document.querySelector('.tools'),
      H = view.clientHeight,
      above = 8,
      below = Math.max(64, H - tools.offsetTop + 8);
    cam.z = Math.max(0.01, Math.min((view.clientWidth - 12) / 1080, (H - above - below) / b.h));
    cam.y -= (above - below) / 2 / cam.z;
    camera();
    return;
  }
  // Reserve the actual touch controls, including the home indicator inset.
  // Leave width-limited pages centred unless the caption needs more room.
  const bar = $('canvasBar'),
    height = view.clientHeight,
    topBar = bar.offsetTop < height / 2,
    captionHeight = parseFloat(getComputedStyle($('caption')).height),
    above = topBar ? bar.offsetTop + bar.offsetHeight + captionHeight + 8 : 64,
    below = Math.max(90, height - document.querySelector('.tools').offsetTop + 12);
  cam.z = Math.max(
    0.01,
    Math.min((view.clientWidth - (narrow() ? 38 : 96)) / 1080, (height - above - below) / b.h),
  );
  const spare = (height - cam.z * b.h) / 2;
  cam.y += (topBar ? Math.min(0, spare - above) : 13) / cam.z;
  camera();
}
function fit() {
  indexBoards();
  fitIndexedBoards();
}
function fitIndexedBoards() {
  if (cam.auto || cam.id !== key()) centerBoard();
  else camera();
}
function overview() {
  frameBoards([...boardMap.values()]);
}
function frameBoards(a) {
  const x1 = Math.min(...a.map((b) => b.x)),
    x2 = Math.max(...a.map((b) => b.x + 1080)),
    y1 = Math.min(...a.map((b) => b.y)),
    y2 = Math.max(...a.map((b) => b.y + b.h));
  cam.auto = false;
  cam.x = (x2 + x1) / 2;
  cam.y = (y2 + y1) / 2;
  cam.z = Math.max(
    0.0001,
    Math.min(
      (view.clientWidth - (phone() ? 24 : 48)) / (x2 - x1),
      (view.clientHeight - (phone() ? 150 : 166)) / (y2 - y1),
    ),
  );
  cam.y += (narrow() ? 0 : 22) / cam.z;
  camera();
}
// Keep pointer coordinates exact while coalescing high-frequency wheel and
// pinch input to one visual update per display frame.
let viewFrame = 0;
function scheduleView() {
  if (!viewFrame) viewFrame = requestAnimationFrame(() => {
    viewFrame = 0;
    camera();
  });
}
function zoomAt(mult, x = view.clientWidth / 2, y = view.clientHeight / 2, defer = false) {
  const old = cam.z;
  cam.auto = false;
  cam.z = clamp(old * mult, 0.0001, 5);
  cam.x += (x - view.clientWidth / 2) * (1 / old - 1 / cam.z);
  cam.y += (y - view.clientHeight / 2) * (1 / old - 1 / cam.z);
  if (defer) scheduleView();
  else camera();
}
function place(el, b, viewportW, viewportH) {
  const x = (b.x - cam.x) * cam.z + viewportW / 2,
    y = (b.y - cam.y) * cam.z + viewportH / 2;
  el.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0)';
  el.style.width = cam.z * 1080 + 'px';
  el.style.height = cam.z * b.h + 'px';
  return [x, y];
}
function mini(b) {
  const src = doc.scenes[b.id] || b.p;
  const cache = pasteboard.get(b.id);
  if (cache && cache.src === src) return cache.url;
  const svg = render(design(b.p, b.lang, b.size));
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  if (cache) URL.revokeObjectURL(cache.url);
  if (pasteboard.size > 260) {
    const [id, old] = pasteboard.entries().next().value;
    URL.revokeObjectURL(old.url);
    pasteboard.delete(id);
  }
  pasteboard.set(b.id, { src, url });
  return url;
}
// The sidebar can be rebuilt in the same edit. Resolve its current nodes
// and board records on the next frame, leaving unseen previews lazy.
const dirtyPages = new Set();
let pagePreviewFrame = 0;
function refreshPagePreviews() {
  pagePreviewFrame = 0;
  if (section === 'pages') {
    for (const img of document.querySelectorAll('#tiles .pageItem img[data-key]')) {
      const id = img.dataset.key;
      if (!dirtyPages.has(id)) continue;
      const tile = boardMap.get(id);
      const card = img.closest('.pageItem');
      if (!tile) {
        card.remove();
        continue;
      }
      const name = boardTitle(tile);
      if (name !== card.title) {
        card.title = name;
        card.setAttribute('aria-label', name);
        card.querySelector('span').firstChild.data = name;
      }
      img.parentNode.style.background = doc.scenes[id]?.bg || make(tile.p, tile.lang, tile.size).bg;
      if (img.hasAttribute('src')) img.src = mini(tile);
    }
  }
  dirtyPages.clear();
}
// Call before the next index/paint pass. Preserve unrelated loaded images
// and button identities. Dropping stale nodes also invalidates queued loads.
function invalidateBoards(ids) {
  taste.invalidate();
  for (const id of typeof ids === 'string' ? [ids] : ids) {
    if (section === 'pages') dirtyPages.add(id);
    const item = pasteboard.get(id);
    if (item) {
      URL.revokeObjectURL(item.url);
      pasteboard.delete(id);
    }
    nearby.get(id)?.remove();
    nearby.delete(id);
  }
  if (dirtyPages.size && !pagePreviewFrame)
    pagePreviewFrame = requestAnimationFrame(refreshPagePreviews);
}
function invalidate() {
  taste.invalidate();
  thumbCache.clear();
  cancelAnimationFrame(pagePreviewFrame);
  pagePreviewFrame = 0;
  dirtyPages.clear();
  cancelAnimationFrame(cameraFrame);
  cameraFrame = 0;
  cameraQueue = [];
  cluster = null;
  const sheet = $('neighbors');
  sheet.style.transform = sheet.style.transformOrigin = sheet.style.willChange = '';
  for (const item of pasteboard.values()) URL.revokeObjectURL(item.url);
  pasteboard.clear();
  for (const node of nearby.values()) node.remove();
  nearby.clear();
}
// Reuse the scheduled frame during continuous pan/zoom. A fresh camera
// pass supplies the latest visible queue without starving thumbnail work.
function loadNearby() {
  cameraFrame = 0;
  const until = performance.now() + 4;
  for (let count = 0; count < 6 && cameraQueue.length; count++) {
    const { tile, image } = cameraQueue.pop();
    if (image.isConnected) image.src = mini(tile);
    if (performance.now() >= until) break;
  }
  if (cameraQueue.length) cameraFrame = requestAnimationFrame(loadNearby);
}
function camera() {
  if (viewFrame) {
    cancelAnimationFrame(viewFrame);
    viewFrame = 0;
  }
  const b = board();
  if (!b) return;
  // Collect dimensions first. Reading layout after each thumbnail write
  // can force a synchronous layout per visible artboard.
  const viewportW = view.clientWidth,
    viewportH = view.clientHeight;
  place(holder, b, viewportW, viewportH);
  keepInView();
  const step = Math.pow(2, Math.round(Math.log2(18 / cam.z))) * cam.z;
  view.style.backgroundSize = step + 'px ' + step + 'px';
  view.style.backgroundPosition =
    ((viewportW / 2 - cam.x * cam.z) % step) +
    'px ' +
    ((viewportH / 2 - cam.y * cam.z) % step) +
    'px';
  const percent = (cam.z < 0.1 ? (cam.z * 100).toFixed(1) : Math.round(cam.z * 100)) + '%';
  if ($('fit').firstChild?.nodeType === Node.TEXT_NODE) $('fit').firstChild.data = percent;
  else $('fit').textContent = percent;
  $('fit').setAttribute('aria-label', 'Fit active artboard · ' + $('fit').textContent);
  view.classList.toggle('far', cam.z < 0.14);
  const name = boardTitle(b);
  const cap = $('caption');
  if (cap.dataset.key !== name) {
    cap.dataset.key = name;
    cap.innerHTML =
      '<button id="boardtitle" title="Click to select this artboard. Drag to move it.">' +
      icon('frame') +
      '<span class="ellipsis">' +
      esc(name) +
      '</span></button><button id="makeSite"></button><button id="addPage" title="Add artboard" aria-label="Add artboard">' +
      icon('plus') +
      '</button>';
    $('boardtitle').onpointerdown = moveBoard;
    act('makeSite', () => {
      editorModes.loadSite();
      siteFromPoster();
    });
    act('addPage', () => newBoardDialog());
  }
  const makeSite = $('makeSite');
  makeSite.title = uiLanguage === 'ms' ? 'Bina laman web daripada poster ini' : 'Make a website from this poster';
  makeSite.setAttribute('aria-label',makeSite.title);
  makeSite.textContent = uiLanguage === 'ms' ? 'Bina laman' : 'Make site';
  cap.hidden = cam.z < 0.14;
  positionActions();
  // At overview scale, keep artboard images stationary within a single moving layer.
  // Refresh the reference scale after a substantial zoom to keep previews sharp.
  const sheet = $('neighbors');
  if (cam.z < 0.14) {
    if (!cluster || cam.z / cluster.z > 1.5 || cam.z / cluster.z < 0.66)
      cluster = { x: cam.x, y: cam.y, z: cam.z };
    const tx = viewportW / 2 + (cluster.x - cam.x) * cam.z;
    const ty = viewportH / 2 + (cluster.y - cam.y) * cam.z;
    sheet.style.transformOrigin = '0 0';
    sheet.style.willChange = 'transform';
    sheet.style.transform = `translate3d(${tx}px,${ty}px,0) scale(${cam.z / cluster.z})`;
  } else if (cluster) {
    cluster = null;
    sheet.style.transform = sheet.style.transformOrigin = sheet.style.willChange = '';
  }
  const visible = new Set(),
    queue = [];
  for (const tile of boardMap.values()) {
    if (tile.id === b.id) continue;
    const x = (tile.x - cam.x) * cam.z + viewportW / 2,
      y = (tile.y - cam.y) * cam.z + viewportH / 2;
    if (x + 1080 * cam.z < 0 || x > viewportW || y + tile.h * cam.z < 0 || y > viewportH)
      continue;
    visible.add(tile.id);
    let el = nearby.get(tile.id);
    if (!el) {
      el = document.createElement('button');
      el.type = 'button';
      el.className = 'nearby';
      el.dataset.scene = tile.id;
      el.setAttribute('aria-label', boardTitle(tile) + ' ' + tile.size);
      el.title = boardTitle(tile) + ' · ' + tile.size;
      el.innerHTML = '<span class="ellipsis">' + esc(boardTitle(tile)) + '</span><img alt="">';
      // A mouse click selects the board and a drag moves it (see boards.js).
      // Touch taps and the keyboard open it, as before.
      el.onpointerdown = (ev) => tilePress(ev, tile.id);
      el.onclick = (ev) => {
        if (cam.space || cam.mode === 'pan') return;
        if (ev.detail && ev.pointerType !== 'touch' && matchMedia('(pointer: fine)').matches) return;
        go(tile.id, true);
      };
      el.style.backgroundColor = doc.scenes[tile.id]?.bg || '#ffffff';
      sheet.append(el);
      nearby.set(tile.id, el);
    }
    if (cluster) {
      if (el.anchor !== cluster || el.tx !== tile.x || el.ty !== tile.y || el.th !== tile.h) {
        el.anchor = cluster;
        el.tx = tile.x;
        el.ty = tile.y;
        el.th = tile.h;
        el.style.transform = 'none';
        el.style.left = (tile.x - cluster.x) * cluster.z + 'px';
        el.style.top = (tile.y - cluster.y) * cluster.z + 'px';
        el.style.width = 1080 * cluster.z + 'px';
        el.style.height = tile.h * cluster.z + 'px';
      }
    } else {
      if (el.anchor) {
        el.anchor = null;
        el.style.left = el.style.top = '';
      }
      place(el, tile, viewportW, viewportH);
    }
    if (!el.lastChild.hasAttribute('src') && cam.z >= 0.004) {
      const dx = tile.x + 540 - cam.x, dy = tile.y + tile.h / 2 - cam.y;
      queue.push({ tile, image: el.lastChild, distance: dx * dx + dy * dy });
    }
  }
  for (const [id, node] of nearby) {
    if (!visible.has(id)) {
      node.remove();
      nearby.delete(id);
    }
  }
  if (guestFrames.size) syncGuestFrames(viewportW, viewportH);
  markBoards();
  cameraQueue = queue.sort((a, b) => b.distance - a.distance);
  if (!cameraFrame && queue.length) cameraFrame = requestAnimationFrame(loadNearby);
}
function go(id, focus = true) {
  const b = boardMap.get(id);
  if (!b) return;
  sku = b.p.sku;
  lang = b.lang;
  size = b.size;
  selected = '';
  selection.clear();
  boardPick.clear();
  peekId = '';
  tab = 'design';
  side();
  tool('select');
  if (focus) cam.auto = true;
  else cam.id = id;
  paint();
}
$('phonePagesOpen').onclick = () => openPhonePages();
// options.select reopens the sheet choosing pages, with these pages ticked.
function openPhonePages(options = {}) {
  const word = phoneWord, count = doc.boards?.length || 0;
  // Choosing pages to delete: a tap ticks a page. A campaign page ticks its
  // whole product, the 6 designs that are deleted together.
  let picking = Array.isArray(options.select) ? new Set(options.select.filter((id) => boardMap.has(id))) : null;
  const formats = {
    portrait: word('Portrait', 'Potret'), square: word('Square', 'Segi empat sama'), story: word('Story', 'Cerita'),
    product: word('Product', 'Produk'), cover: word('Cover', 'Muka depan'), event: word('Event', 'Acara'),
    post: word('Post', 'Siaran'), banner: word('Banner', 'Sepanduk'), header: word('Header', 'Pengepala'),
  };
  side();
  dialog(word('Pages', 'Halaman') + ' · ' + boardMap.size,
    `<div id="phonePages">
      <div id="phonePageStrip" aria-describedby="phonePageHint"></div>
      <div id="phonePageHint" role="status">${count > 1 ? `<div id="phonePageMove">
        <span>${word('Hold and drag to reorder.', 'Tekan lama dan seret untuk menyusun.')}</span>
        <span>${word('Use Alt + ← → to reorder.', 'Guna Alt + ← → untuk menyusun.')}</span>
      </div>` : ''}${boardMap.size > count ? word('Campaign order is fixed.', 'Susunan kempen tetap.') : ''}</div>
      <div id="phonePagePickHint" role="status" hidden></div>
      <div class="phonePageActions" id="phonePageTools">${button('phonePageAdd', word('Add page', 'Tambah halaman'), 'plus', 'primary')}
      ${button('phonePageCopy', word('Duplicate', 'Gandakan'), 'copy')}
      ${button('phonePageSelect', word('Select', 'Pilih'), 'layerSelect')}</div>
      <div class="phonePageActions" id="phonePagePick" hidden>${button('phonePageDrop', '<span></span>', 'trash', 'danger border')}
      ${button('phonePagePickDone', word('Cancel', 'Batal'), 'close')}</div>
    </div>`);
  const strip = $('phonePageStrip'), modal = $('modal');
  const moveHint = $('phonePageMove'), instructions = moveHint?.innerHTML;
  strip.addEventListener('focusin', e => {
    if (e.target.matches('[aria-keyshortcuts]:focus-visible') && moveHint.querySelector('bdi')) {
      moveHint.innerHTML = instructions;
    }
  });
  const observer = new IntersectionObserver(entries => {
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting || !target.isConnected || !modal.open) continue;
      const b = boardMap.get(target.dataset.key);
      if (b) target.src = mini(b);
      observer.unobserve(target);
    }
  }, { root: strip, rootMargin: '0px 100px' });
  function populate(focusId) {
    observer.disconnect();
    const pages = [...boardMap.values()].sort((a, b) => Number(!!b.p.independent) - Number(!!a.p.independent));
    strip.innerHTML = pages.map((b, i) =>
      `<button type="button" class="phonePage" data-key="${esc(b.id)}" data-index="${i}"
        ${b.id === key() ? 'aria-current="page"' : ''}
        ${picking ? `aria-pressed="${picking.has(b.id)}"` : ''}
        ${!picking && i < count && count > 1 ? 'aria-keyshortcuts="Alt+ArrowLeft Alt+ArrowRight"' : ''}>
        <img alt="" draggable="false" data-key="${esc(b.id)}">
        <span class="ellipsis">${esc(boardTitle(b))}</span><small>${i + 1} · ${esc(Object.hasOwn(formats, b.size) ? formats[b.size] : b.size || word('Custom', 'Tersuai'))}</small>
      </button>`).join('');
    const active = strip.children[pages.findIndex(b => b.id === focusId)] || strip.firstElementChild;
    active.focus({ preventScroll: true });
    active.scrollIntoView({ inline: 'center', block: 'nearest' });
    strip.querySelectorAll('img').forEach(img => observer.observe(img));
    pickState();
  }
  // The hint and the bottom row follow the mode: reorder and add, or delete.
  function pickState() {
    $('phonePages').classList.toggle('picking', !!picking);
    $('phonePageTools').hidden = $('phonePageHint').hidden = !!picking;
    $('phonePagePick').hidden = $('phonePagePickHint').hidden = !picking;
    if (!picking) return;
    const n = picking.size, drop = $('phonePageDrop');
    $('phonePagePickHint').textContent = n
      ? word(n === 1 ? '1 page selected.' : n + ' pages selected.', n + ' halaman dipilih.')
      : word('Tap pages to select them.', 'Ketik halaman untuk memilihnya.');
    drop.disabled = !n;
    drop.querySelector('span').textContent = n
      ? word(n === 1 ? 'Delete 1 page' : 'Delete ' + n + ' pages', 'Padam ' + n + ' halaman')
      : word('Delete', 'Padam');
  }
  function tick(card) {
    const id = card.dataset.key, set = campaignSet(id), on = !picking.has(id);
    for (const page of set) {
      if (on) picking.add(page);
      else picking.delete(page);
    }
    for (const page of strip.children)
      if (set.includes(page.dataset.key)) page.setAttribute('aria-pressed', String(on));
    pickState();
  }
  function choosePages(ids) {
    picking = ids ? new Set(ids) : null;
    populate(document.activeElement?.closest?.('.phonePage')?.dataset.key || key());
  }
  function move(from, to) {
    if (from === to || from >= count || to < 0 || to >= count) return;
    const id = strip.children[from].dataset.key;
    edit(() => {
      doc.boards.splice(to, 0, doc.boards.splice(from, 1)[0]);
    });
    if (!strip.isConnected) return;
    populate(id);
    const title = boardTitle(boardMap.get(id));
    moveHint.innerHTML = `<bdi class="ellipsis">${esc(title)}</bdi> ${word('moved to position', 'dialih ke kedudukan')} ${to + 1}.`;
  }
  let drag, held = false;
  function reset() {
    if (!drag) return;
    clearTimeout(drag.timer);
    cancelAnimationFrame(drag.frame);
    drag.card.classList.remove('held');
    strip.children[drag.to].classList.remove('drop');
    drag = null;
  }
  function track() {
    if (!drag.moved) return;
    const rect = strip.getBoundingClientRect();
    const { x, card, from } = drag;
    const edge = x < rect.left + 28 ? -1 : x > rect.right - 28 ? 1 : 0;
    if (edge && (edge < 0 || drag.to < count - 1)) strip.scrollLeft += edge * 6;
    const step = strip.children[1].offsetLeft - strip.children[0].offsetLeft;
    strip.children[drag.to].classList.remove('drop');
    drag.to = clamp(from + Math.round((x - card.getBoundingClientRect().left - card.offsetWidth / 2) / step), 0, count - 1);
    strip.children[drag.to].classList.add('drop');
    drag.frame = requestAnimationFrame(track);
  }
  strip.onpointerdown = e => {
    if (!e.isPrimary) return;
    reset();
    held = false;
    const card = e.target.closest('.phonePage');
    if (!card || e.button !== 0 || count < 2 || picking) return;
    const from = Number(card.dataset.index);
    if (from >= count) return;
    card.setPointerCapture(e.pointerId);
    drag = { card, from, to: from, x: e.clientX, y: e.clientY, pointer: e.pointerId };
    drag.timer = setTimeout(() => {
      held = true;
      card.classList.add('held');
    }, 500);
  };
  // Preserve native momentum scrolling until a stationary press claims the gesture.
  strip.addEventListener('touchmove', e => {
    if (held && drag && e.cancelable) e.preventDefault();
  }, { passive: false });
  strip.oncontextmenu = e => e.preventDefault();
  strip.onpointermove = e => {
    if (e.pointerId !== drag?.pointer) return;
    if (held) {
      if (!drag.moved && Math.abs(e.clientX - drag.x) <= 8) return;
      drag.x = e.clientX;
      if (!drag.moved) {
        drag.moved = true;
        drag.frame = requestAnimationFrame(track);
      }
    } else if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 8) {
      held = true;
      reset();
    }
  };
  strip.onpointercancel = strip.onlostpointercapture = e => {
    if (e.pointerId === drag?.pointer) reset();
  };
  strip.onpointerup = e => {
    if (e.pointerId !== drag?.pointer) return;
    if (held) {
      cancelAnimationFrame(drag.frame);
      drag.x = e.clientX;
      track();
    }
    const { from, to } = drag;
    reset();
    if (held) move(from, to);
  };
  strip.onclick = e => {
    const card = e.target.closest('.phonePage');
    if (!card || (held && e.detail)) return;
    if (picking) return tick(card);
    closeDialog();
    go(card.dataset.key);
  };
  strip.onkeydown = e => {
    if (e.ctrlKey || e.metaKey || e.shiftKey) return;
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    reset();
    const from = Number(e.target.dataset.index), to = from + (e.key === 'ArrowLeft' ? -1 : 1);
    if (e.altKey && !picking) move(from, to);
    else strip.children[to]?.focus();
  };
  window.addEventListener('blur', reset);
  modal.addEventListener('close', () => {
    window.removeEventListener('blur', reset);
    reset();
    observer.disconnect();
  }, { once: true });
  act('phonePageAdd', () => {
    closeDialog();
    newBoardDialog();
  });
  act('phonePageSelect', () => choosePages([]));
  act('phonePagePickDone', () => choosePages(null));
  act('phonePageDrop', () => {
    const ids = [...picking];
    if (!ids.length) return;
    closeDialog();
    // Free pages go at once, with Undo. Campaign pages ask first; Cancel
    // comes back here with the same pages ticked.
    deleteBoards(ids, { cancel: () => openPhonePages({ select: ids }) });
  });
  act('phonePageCopy', () => {
    closeDialog();
    const title = boardTitle(board()).replace(/^(?:Copy (?:\d+ )?of |Salinan (?:\d+ · )?)+/, '');
    const names = new Set((doc.boards || []).map(p => p.name_en));
    let name, n = 1;
    do {
      const prefix = n === 1 ? word('Copy of ', 'Salinan ') : word(`Copy ${n} of `, `Salinan ${n} · `);
      name = (prefix + title).slice(0, 70).replace(/[\uD800-\uDBFF]$/, '').trimEnd();
      n++;
    } while (names.has(name));
    addBoard('copy', name, size);
  });
  populate(picking?.size ? [...picking][0] : key());
}
// Drag the title to move the board (and any other selected boards). A click
// without a drag selects the whole board.
function moveBoard(e) {
  if (contextClick(e) || e.button !== 0 || cam.space || cam.mode === 'pan') return;
  const id = key(),
    mover = boardMover(id),
    t = e.currentTarget;
  t.setPointerCapture(e.pointerId);
  e.preventDefault();
  let moved = false;
  t.onpointermove = (m) => {
    if (!moved && Math.hypot(m.clientX - e.clientX, m.clientY - e.clientY) < 3) return;
    moved = true;
    mover.move((m.clientX - e.clientX) / cam.z, (m.clientY - e.clientY) / cam.z);
  };
  t.onpointerup = (u) => {
    t.onpointermove = t.onpointerup = t.onpointercancel = null;
    if (!moved || !mover.commit()) selectBoard(id, u.shiftKey);
  };
  t.onpointercancel = () => {
    t.onpointermove = t.onpointerup = t.onpointercancel = null;
    mover.cancel();
  };
}
function newBoardDialog(tpl) {
  const title = tpl?.name || 'Untitled ' + ((doc.boards?.length || 0) + 1);
  dialog(
    'New design',
    field('boardName', 'Artboard name', title) +
      opts(
        'boardSize',
        'Format',
        Object.entries(SIZES).map(([z, h]) => [z, cap(z) + ' · 1080 × ' + h]),
        size,
      ) +
      opts(
        'boardContent',
        'Start with',
        [['blank', 'Blank'], ['copy', 'Copy current layout'], ...TEMPLATES.filter(t => !t.platform).map((t) => [t.id, uiLanguage === 'ms' ? t.nameMs || t.ms || t.name : t.name])],
        tpl?.id || 'blank',
      ) +
      button('createBoard', 'Add artboard', 'plus', 'primary') +
      (narrow() ? button('bulkNewDesign', uiLanguage === 'ms' ? 'Tampal jadual harga' : 'Paste price table', 'upload', 'border') : ''),
  );
  decorateNewBoard();
  if (narrow()) act('bulkNewDesign', openBulkCreate);
  act('createBoard', () => {
    const z = $('boardSize').value,
      n = $('boardName').value.trim().slice(0, 70) || title,
      id = $('boardContent').value;
    closeDialog();
    addBoard(id, n, z);
  });
}
// Reserve a clear strip of canvas for the set. One edit keeps undo and redo atomic.
function insertBoardSet(pieces) {
  if ((doc.boards?.length || 0) + pieces.length > 1000)
    return error('This project needs room for ' + pieces.length + ' more artboards. The limit is 1,000.');
  const stride = 1350;
  const strip = stride * (pieces.length + 1);
  let start = -strip;
  for (const { x } of [...boardMap.values()].sort((a, b) => b.x - a.x)) {
    if (x + 2 * stride <= start) break;
    if (x < start + strip) start = Math.floor(x) - strip;
  }
  const ids = pieces.map(({ product: p }) => key(p, p.lang, p.size));
  edit(() => {
    pieces.forEach(({ product, scene }, i) => {
      (doc.boards ??= []).push(product);
      doc.scenes[ids[i]] = scene;
      (doc.layout ??= {})[ids[i]] = { x: start + i * stride, y: 0 };
    });
    const menu = pieces[0].product;
    sku = menu.sku;
    size = menu.size;
    lang = menu.lang;
    selected = '';
    selection.clear();
    tab = 'design';
    cam.auto = true;
  });
  if (key() !== ids[0]) return;
  side();
  frameBoards(ids.map((id) => boardMap.get(id)));
}
function addRestaurantKit(pieces) {
  insertBoardSet(pieces);
}

function independentCopy(scene, name, base = row()) {
  const product = {
    ...base,
    sku: 'L' + uid(),
    name_en: name,
    name_ms: name,
    independent: true,
    lang: scene.lang,
    size: scene.size,
  };
  delete product.restaurantKit;
  make(product, product.lang, product.size);
  scene.sku = product.sku;
  separateComponents(scene);
  // Freeze the current campaign values. The copy has its own editable layers.
  const ids = new Set(scene.layers.map((a) => a.id));
  for (const a of scene.layers) {
    if (!['price', 'cta', 'title'].includes(a.id)) continue;
    const fixed = 'fixed-' + a.id;
    a.id = ids.has(fixed) ? uid() : fixed;
  }
  return { product, scene };
}

function addBoard(content, name, z, language = lang) {
  if (doc.boards?.length >= 1000)
    return error('This project has reached its limit of 1,000 extra artboards.');
  const current = board(),
    ref = make(row(), language, z);
  let p, s;
  try {
    const art =
      content === 'copy'
        ? resizedScene(design(), z, 'adapt')
        : content === 'blank'
          ? { ...ref, bg: '#FFFFFF', layers: [] }
          : findTemplate(content).build(ref);
    if (content !== 'copy') art.template = content;
    ({ product: p, scene: s } = independentCopy(art, name));
  } catch (err) {
    return error(err);
  }
  let x = current.x + 1350,
    y = current.y;
  const blocked = () =>
    [...boardMap.values()].some(
      (b) => x < b.x + 1160 && x + 1160 > b.x && y < b.y + b.h + 80 && y + SIZES[z] + 80 > b.y,
    );
  if (blocked()) {
    x = current.x - 1350;
    while (blocked()) x -= 1350;
  }
  edit(() => {
    (doc.boards ??= []).push(p);
    sku = p.sku;
    lang = p.lang;
    size = z;
    selected = '';
    selection.clear();
    tab = 'design';
    cam.auto = true;
    doc.scenes[key()] = s;
    (doc.layout ??= {})[key()] = { x, y };
  });
  side();
}
// The active artboard's Delete button. Campaign boards go through deleteBoards.
function dropBoard() {
  if (!standalone()) return;
  dropBoards([board()], []);
}
function tool(mode) {
  cam.mode = mode;
  view.classList.toggle('panning', mode === 'pan' || cam.space);
  for (const k of ['select', 'pan']) {
    $(k).classList.toggle('active', k === mode);
    $(k).setAttribute('aria-pressed', String(k === mode));
  }
  positionActions();
}
function snapping() {
  $('snap').classList.toggle('active', cam.snap);
  $('snap').setAttribute('aria-pressed', String(cam.snap));
}
const contacts = new Map();
function initCamera() {
  holder.ondblclick = () => {
    if (cam.z < 0.14) centerBoard();
  };
  act('overview', overview);
  act('pan', () => tool('pan'));
  act('snap', () => {
    cam.snap = !cam.snap;
    snapping();
  });
  snapping();
  act('more', () => zoomAt(1.25));
  act('less', () => zoomAt(0.8));
  act('fit', centerBoard);
  view.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const r = view.getBoundingClientRect();
      if (e.ctrlKey || e.metaKey || (!e.shiftKey && !e.deltaX && Math.abs(e.deltaY) >= 50)) {
        zoomAt(
          Math.exp(-clamp(e.deltaY, -180, 180) * (e.ctrlKey ? 0.008 : 0.0025)),
          e.clientX - r.left,
          e.clientY - r.top,
          true,
        );
      } else {
        cam.auto = false;
        cam.x += (e.shiftKey ? e.deltaY : e.deltaX) / cam.z;
        cam.y += (e.shiftKey ? 0 : e.deltaY) / cam.z;
        scheduleView();
      }
    },
    { passive: false },
  );
  const pinch = () => {
    const [a, b] = [...contacts.values()];
    return {
      x: (a.x + b.x) / 2, y: (a.y + b.y) / 2,
      d: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
      angle: Math.atan2(b.y - a.y, b.x - a.x),
    };
  };
  view.addEventListener(
    'pointerdown',
    (e) => {
      if (viewFrame) camera();
      if (e.target.closest('textarea,input,[contenteditable]')) return;
      // Secondary presses belong to the context menu.
      if (contextClick(e)) return;
      const grab = cam.space || cam.mode === 'pan' || e.button === 1;
      if (e.pointerType === 'touch') {
        // Record eligibility before drag() can select a previously unselected layer.
        contacts.set(e.pointerId, {
          x: e.clientX, y: e.clientY,
          target: !grab && selection.size === 1 && e.target.closest('#hit .target.selected'),
        });
      }
      if (contacts.size >= 2) {
        e.stopPropagation();
        if (contacts.size > 2) return;
        const first = contacts.values().next().value;
        const transform = first.target && first.target === hitDrag && !grab;
        cancelDrag();
        pull = { pinch: pinch() };
        if (transform) pull.object = objectPinch(first, pull.pinch);
        for (const k of contacts.keys()) view.setPointerCapture(k);
        return;
      }
      if (!grab && e.target.closest('button')) return;
      // Empty page and locked layers behave alike: a drag selects or pans, and
      // a click selects the page background or shows the locked layer.
      const lock = e.target.closest('.lockTarget'),
        page = e.target.id === 'hit' || !!lock;
      if (!grab && e.button === 0 && e.target === view && e.shiftKey && e.pointerType !== 'touch') {
        startBoardMarquee(e);
        return;
      }
      if (!grab && e.button === 0 && e.pointerType === 'mouse' && cam.z >= 0.14 && page) {
        startMarquee(e, lock?.dataset.lock);
        return;
      }
      if (!grab && e.target === view) pick();
      else if (!grab && page && !e.shiftKey) pick();
      if (grab || e.target === view || page) {
        e.preventDefault();
        e.stopPropagation();
        view.setPointerCapture(e.pointerId);
        // A press that never moves is a tap. In the overview it selects the
        // live board (touch opens it, like the other boards). Zoomed in it
        // shows the locked layer under it, or selects the page background.
        const tap =
          grab || !page || e.button !== 0
            ? null
            : cam.z < 0.14
              ? e.pointerType === 'touch'
                ? () => centerBoard()
                : (shift) => selectBoard(key(), shift)
              : lock
                ? () => peekLocked(lock.dataset.lock)
                : () => selectPage();
        pull = { id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, tap, shift: e.shiftKey };
        view.classList.add('grabbing');
      }
    },
    true,
  );
  view.addEventListener(
    'pointermove',
    (e) => {
      const contact = contacts.get(e.pointerId);
      if (contact) Object.assign(contact, { x: e.clientX, y: e.clientY });
      if (!pull) return;
      if (pull.pinch && contacts.size >= 2) {
        if (!contact) return;
        if (pull.object) return pull.object.move(pinch());
        const old = pull.pinch,
          n = pinch(),
          r = view.getBoundingClientRect();
        cam.x -= (n.x - old.x) / cam.z;
        cam.y -= (n.y - old.y) / cam.z;
        zoomAt(n.d / old.d, n.x - r.left, n.y - r.top, true);
        pull.pinch = n;
      } else if (pull.id === e.pointerId) {
        cam.auto = false;
        cam.x -= (e.clientX - pull.x) / cam.z;
        cam.y -= (e.clientY - pull.y) / cam.z;
        pull.x = e.clientX;
        pull.y = e.clientY;
        camera();
      }
    },
    true,
  );
  function end(e) {
    if (pull?.pinch && !contacts.has(e.pointerId)) return;
    const extra = contacts.size > 2 && ![...contacts.keys()].slice(0, 2).includes(e.pointerId);
    contacts.delete(e.pointerId);
    if (extra) return;
    if (pull?.pinch || pull?.id === e.pointerId) {
      const { object, tap, shift, sx, sy } = pull;
      const tapped = !pull.pinch && tap && e.type === 'pointerup' &&
        Math.hypot(e.clientX - sx, e.clientY - sy) < 8;
      pull = null;
      view.classList.remove('grabbing');
      if (tapped && !object) return tap(shift);
      object?.finish(e.type === 'pointerup');
      // The action bar has no measurable dimensions while grabbing.
      positionActions();
    }
  }
  window.addEventListener('pointerup', end, true);
  window.addEventListener('pointercancel', end, true);
  window.addEventListener('keyup', (e) => {
    if (e.code === 'Space') {
      cam.space = false;
      tool(cam.mode);
    }
  });
  window.addEventListener('blur', () => {
    cam.space = false;
    tool(cam.mode);
    contacts.clear();
    cancelDrag();
    pull = null;
  });
}

// Desktop marquee. Keep pan on the pasteboard, with Space, or on touch. A
// click without a drag selects the page background, or shows the locked layer
// under it.
function startMarquee(e, lockId = '') {
  e.preventDefault();
  e.stopPropagation();
  const box = document.createElement('div'),
    vp = view.getBoundingClientRect();
  const targets = [...$('hit').querySelectorAll('.target')].map((el) => ({
    el,
    r: el.getBoundingClientRect(),
  }));
  const folders = componentGroups(design().layers, 'layerGroup');
  const peers = new Map();
  for (const group of folders.values()) {
    const ids = group.filter(l => !l.locked).map(l => l.id);
    for (const id of ids) peers.set(id, ids);
  }
  const set = new Set(e.shiftKey ? selection : []),
    events = new AbortController(),
    opts = { signal: events.signal };
  let active = false,
    current = set;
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
      y = Math.min(e.clientY, ev.clientY);
    const w = Math.abs(ev.clientX - e.clientX),
      h = Math.abs(ev.clientY - e.clientY);
    Object.assign(box.style, {
      left: x - vp.left + 'px',
      top: y - vp.top + 'px',
      width: w + 'px',
      height: h + 'px',
    });
    current = new Set(set);
    for (const { el, r } of targets) {
      const id = el.dataset.id;
      if (r.right >= x && r.left <= x + w && r.top <= y + h && r.bottom >= y)
        for (const peer of peers.get(id) || [id]) current.add(peer);
    }
    for (const { el } of targets) {
      el.classList.toggle('selected', current.has(el.dataset.id));
    }
    measureAt(ev, current.size + ' selected');
  }
  function finish(commit) {
    events.abort();
    box.remove();
    endMeasure();
    if (view.hasPointerCapture(e.pointerId)) view.releasePointerCapture(e.pointerId);
    // A click without a drag: the locked layer under it, or the page
    // background (select-bars.js). Shift-click adds or removes the board.
    if (commit && !active && lockId && !e.shiftKey) return peekLocked(lockId);
    if (commit && !active && !e.shiftKey && e.target.id === 'hit') {
      hit();
      return selectPage();
    }
    if (commit && !active && e.shiftKey && !selection.size) return selectBoard(key(), true);
    if (commit) {
      selection = current;
      selected = [...current].pop() || '';
      boardPick.clear();
      peekId = '';
      tab = 'design';
      panel();
    }
    hit();
  }
  view.addEventListener('pointermove', move, opts);
  view.addEventListener(
    'pointerup',
    (ev) => {
      if (ev.pointerId === e.pointerId) finish(true);
    },
    opts,
  );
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
