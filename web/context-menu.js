// One themed menu for layer and canvas actions. Right-click, Ctrl + click on
// a Mac, Shift + F10, the ContextMenu key, a touch long-press and the floating
// toolbar's More button all open it. Every item keeps a visible route too: the
// toolbar, the inspector, Layers, Quick actions or a keyboard shortcut.
Object.assign(icons, {
  toFront: 'M5 3h14M12 21V8m-5 5 5-5 5 5',
  toBack: 'M5 21h14M12 3v13m-5-5 5 5 5-5',
  cut: 'M9 6a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm0 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM8.3 8.2 20 18M8.3 15.8 20 6',
  paste: 'M9 3h6v4H9ZM9 5H6a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1h-3',
  duplicate: 'M8 8h13v13H8ZM3 16V3h13m-1.5 8.5v6m-3-3h6',
  unlock: 'M5 10h14v11H5ZM8 10V7a4 4 0 0 1 7.7-1.5M12 14v3',
  more: 'M6.5 12a1 1 0 1 1-2 0 1 1 0 0 1 2 0Zm6.5 0a1 1 0 1 1-2 0 1 1 0 0 1 2 0Zm6.5 0a1 1 0 1 1-2 0 1 1 0 0 1 2 0Z',
});
const macKeys = /Mac|iPhone|iPad/.test(navigator.platform);
let canvasMenu = null,
  holdTimer = 0;

// On a Mac, Ctrl + click is a secondary click. Leave it to the menu instead of
// starting a drag, a marquee or a cycle through the layers underneath.
function contextClick(e) {
  return (
    e.button === 2 ||
    (macKeys && e.ctrlKey && !e.metaKey && e.button === 0 && e.pointerType !== 'touch')
  );
}

// Shown beside items and in aria-keyshortcuts. Matches the Mac menu-bar order.
function menuKeys(keys) {
  if (!keys) return ['', ''];
  const parts = keys.split(' ');
  const mac = { Mod: '⌘', Shift: '⇧', Alt: '⌥', Delete: '⌫', Enter: '↩' };
  const pc = { Mod: 'Ctrl', Delete: 'Del' };
  const aria = { Mod: macKeys ? 'Meta' : 'Control' };
  // Mac menus read ⌥⇧⌘. Windows and Linux read Ctrl+Alt+Shift.
  const order = macKeys ? ['Alt', 'Shift', 'Mod'] : ['Mod', 'Alt', 'Shift'];
  const sorted = [...parts].sort(
    (a, b) => (order.indexOf(a) + 1 || 9) - (order.indexOf(b) + 1 || 9),
  );
  return [
    macKeys ? sorted.map((k) => mac[k] || k).join('') : sorted.map((k) => pc[k] || k).join('+'),
    sorted.map((k) => aria[k] || k).join('+'),
  ];
}

function menuLayerName(l) {
  const name = String(label(l) || cap(l.kind)).replace(/\s+/g, ' ').trim();
  return name.length > 60 ? name.slice(0, 59) + '…' : name;
}
function menuLayerIcon(l) {
  return (
    {
      text: 'text',
      button: 'text',
      ellipse: 'ellipse',
      art: 'photo',
      image: 'photo',
      vector: 'shapes',
      motif: 'star',
      icon: 'shapes',
      checks: 'library',
    }[l.kind] || 'rect'
  );
}
function designPoint(x, y) {
  const r = holder.getBoundingClientRect();
  return { x: ((x - r.left) * 1080) / r.width, y: ((y - r.top) * SIZES[size]) / r.height };
}
// Visible layers under a screen point, front to back, in each layer's own
// rotated frame. Locked layers are included so they can be unlocked here.
function layersAt(x, y) {
  const p = designPoint(x, y);
  return hitStack(design().layers, p.x, p.y, true);
}

// Paint order, front to back. Moving one step passes a neighbouring folder as
// a single unit. A partial selection inside one folder moves within it.
// Layers and the canvas share this so both surfaces agree.
function restack(ids, parentOf, moving, move, inside = null) {
  const within =
    inside &&
    moving.size < inside.length &&
    inside.filter((id) => moving.has(id)).length === moving.size;
  const before = within ? [...inside] : [...ids];
  let order;
  if (move === 'up' || move === 'down') {
    if (move === 'down') before.reverse();
    const units = [];
    for (const id of before) {
      const prev = units.at(-1)?.[0];
      if (
        !within &&
        parentOf.get(id) &&
        parentOf.get(id) === parentOf.get(prev) &&
        moving.has(id) === moving.has(prev)
      )
        units.at(-1).push(id);
      else units.push([id]);
    }
    for (let i = 1; i < units.length; i++) {
      if (moving.has(units[i][0]) && !moving.has(units[i - 1][0]))
        [units[i - 1], units[i]] = [units[i], units[i - 1]];
    }
    order = move === 'down' ? units.flat().reverse() : units.flat();
  } else {
    order = before.filter((k) => !moving.has(k));
    const index = before.slice(0, move).filter((k) => !moving.has(k)).length;
    order.splice(index, 0, ...before.filter((k) => moving.has(k)));
  }
  if (within) {
    const children = new Set(before);
    let i = 0;
    const sorted = order;
    order = ids.map((id) => (children.has(id) ? sorted[i++] : id));
  }
  return order;
}
// Returns the new front-to-back order, or null when the selection is already there.
function arrangePlan(move) {
  const stack = [...design().layers].reverse();
  const ids = stack.map((l) => l.id);
  const moving = new Set(stack.filter((l) => selection.has(l.id) && !l.locked).map((l) => l.id));
  if (!moving.size) return null;
  const parentOf = new Map(stack.map((l) => [l.id, l.layerGroup?.id]));
  const shared = new Set([...moving].map((id) => parentOf.get(id)));
  const folder = shared.size === 1 ? [...shared][0] : undefined;
  const inside = folder
    ? stack.filter((l) => l.layerGroup?.id === folder).map((l) => l.id)
    : null;
  const target = move === 'front' ? 0 : move === 'back' ? ids.length : move;
  const order = restack(ids, parentOf, moving, target, inside);
  return order.some((k, i) => k !== ids[i]) ? order : null;
}
function arrangeSelection(move) {
  const order = arrangePlan(move);
  if (!order) {
    if (selection.size)
      toast(['up', 'front'].includes(move) ? 'Already at the front.' : 'Already at the back.');
    return;
  }
  changeLayer((_, scene) => {
    const byId = new Map(scene.layers.map((a) => [a.id, a]));
    scene.layers = [...order].reverse().map((k) => byId.get(k));
  });
  // Restacking can be invisible when nothing overlaps. Confirm it.
  toast(
    { front: 'Brought to front', up: 'Brought forward', down: 'Sent backward', back: 'Sent to back' }[
      move
    ],
  );
}
const arrangeMoves = [
  ['front', 'Bring to front', 'toFront', 'Alt Mod ]'],
  ['up', 'Bring forward', 'up', 'Mod ]'],
  ['down', 'Send backward', 'layerDown', 'Mod ['],
  ['back', 'Send to back', 'toBack', 'Alt Mod ['],
];
function arrangeCommands() {
  if (!selection.size) return [];
  return arrangeMoves.map(([move, title, glyph, keys]) => [
    title,
    glyph,
    () => arrangeSelection(move),
    'arrange order stack z-index layer depth behind above',
    menuKeys(keys)[0],
  ]);
}

function selectAllLayers() {
  selection = new Set(
    design()
      .layers.filter((l) => !l.hidden && !l.locked)
      .map((l) => l.id),
  );
  selected = [...selection].pop() || '';
  tab = 'design';
  panel();
  hit();
}
function cutLayers() {
  const count = selection.size;
  if (!count) return;
  copyLayers();
  removeLayer();
  toast(count === 1 ? 'Cut 1 layer' : 'Cut ' + count + ' layers');
}
// Centre the clipboard on a design point and keep the copies selected.
function pasteAt(point) {
  if (!clip.length) return;
  const boxes = clip.map(bounds);
  const left = Math.min(...boxes.map((b) => b.x)),
    top = Math.min(...boxes.map((b) => b.y)),
    right = Math.max(...boxes.map((b) => b.x + b.w)),
    bottom = Math.max(...boxes.map((b) => b.y + b.h));
  const dx = Math.round(point.x - (left + right) / 2),
    dy = Math.round(point.y - (top + bottom) / 2);
  changeLayer((_, s) => {
    selection.clear();
    for (const l of clip) {
      selected = uid();
      selection.add(selected);
      s.layers.push({ ...structuredClone(l), id: selected, x: l.x + dx, y: l.y + dy });
    }
    tab = 'design';
  });
}
function unlockLayer(id) {
  const l = design().layers.find((a) => a.id === id);
  if (!l) return;
  // As in Layers: unlocking keeps approval and clears a folder-level lock mark.
  changeLayer(
    (_, s) => {
      const target = s.layers.find((a) => a.id === id);
      if (!target) return;
      target.locked = false;
      if (target.layerGroup) delete target.layerGroup.locked;
    },
    'all',
    false,
  );
  pick(id);
  toast('Unlocked ' + menuLayerName(l));
}
// Match a left click: an unselected layer selects with its folder or component.
// A layer that is already part of the selection keeps the whole selection.
function selectForMenu(id) {
  const l = design().layers.find((a) => a.id === id);
  if (!l || l.locked) return false;
  if (!selection.has(id)) selection = new Set(componentPeers(design(), l));
  selected = id;
  tab = 'design';
  panel();
  hit();
  return true;
}
function showInLayers() {
  if (main.classList.contains('focusOnly')) toggleFocus();
  tab = 'layers';
  panel();
  side('right');
  $('layerStack')?.querySelector('.ly-selected')?.scrollIntoView({ block: 'nearest' });
}

function selectSameActions(keyboard = false) {
  const tr = (en, ms) => uiLanguage === 'ms' ? ms : en;
  if (!desktopTools.matches || !selected || !selection.has(selected)) return [];
  const source = layer();
  if (!source || source.hidden || source.locked) return [];
  const fields = [
    [tr('Fill', 'Isian'), tr('Select same fill', 'Pilih isian yang sama'),
      (l) => !['image', 'vector'].includes(l.kind) && l.fill?.toLowerCase()],
    [tr('Font', 'Fon'), tr('Select same font', 'Pilih fon yang sama'),
      (l) => ['text', 'button'].includes(l.kind) && l.font],
    [tr('Stroke', 'Garis luar'), tr('Select same stroke', 'Pilih garis luar yang sama'),
      (l) => ['rect', 'button', 'ellipse'].includes(l.kind) && l.stroke?.toLowerCase()],
    [tr('Type', 'Jenis'), tr('Select same type', 'Pilih jenis yang sama'), (l) => l.kind],
  ];
  const available = design().layers.filter((l) => !l.hidden && !l.locked);
  return fields.filter(([, , value]) => value(source)).map(([label, title, value]) => {
    const target = value(source);
    const ids = available.filter((l) => value(l) === target).map((l) => l.id);
    const count = ' · ' + ids.length;
    function run() {
      const focus = keyboard || document.activeElement?.closest('#hit .target');
      selection = new Set(ids);
      selected = source.id;
      tab = 'design';
      panel();
      hit();
      if (focus) $('hit').querySelector('[data-id="' + CSS.escape(source.id) + '"]')?.focus({preventScroll:true});
      toast(selection.size + tr(' selected', ' dipilih'));
    }
    return { label: label + count, title: title + count, icon: 'layerSelect', disabled: ids.length < 2, run };
  });
}

function objectMenuItems(at, keyboard = false) {
  const s = design();
  const picked = s.layers.filter((l) => selection.has(l.id));
  const one = picked.length === 1 && picked[0];
  const type = one && ['text', 'button'].includes(one.kind);
  const under = at ? layersAt(at.x, at.y) : [];
  const choices = under.filter((l) => !l.locked);
  const locked = under.filter((l) => l.locked).slice(0, 2);
  const grouping = layerGroupAction();
  const same = selectSameActions(keyboard);
  const align = [
    ['Left', 'leftedge', 0],
    ['Centre', 'middle', 1],
    ['Right', 'rightedge', 2],
    '-',
    ['Top', 'topedge', 3],
    ['Middle', 'centerline', 4],
    ['Bottom', 'botedge', 5],
  ].map((a) =>
    a === '-' ? a : { label: a[0], icon: a[1], run: () => alignSelection(a[2]) },
  );
  if (picked.length > 2)
    align.push(
      '-',
      { label: 'Distribute horizontally', icon: 'middle', run: () => distribute('x') },
      { label: 'Distribute vertically', icon: 'centerline', run: () => distribute('y') },
    );
  return [
    one
      ? {
          label: one.kind === 'image' ? 'Edit image' : type ? 'Edit text' : 'Properties',
          icon: one.kind === 'image' ? 'crop' : 'pencil',
          keys: type ? 'Enter' : '',
          run: editCurrent,
        }
      : {
          label: 'Properties',
          hint: picked.length + ' layers',
          icon: 'options',
          run: () => {
            if (main.classList.contains('focusOnly')) toggleFocus();
            tab = 'design';
            side('right');
            panel();
          },
        },
    '-',
    ...(matchMedia('(max-width: 540px)').matches ? [
      { label: phoneWord('Design','Reka'), icon: 'options', run: () => $('openRight').click() },
      { label: phoneWord('Assets','Aset'), icon: 'library', run: () => $('openLeft').click() },
      { label: phoneWord('Deselect','Nyahpilih'), icon: 'close', run: () => pick() },
      '-',
    ] : []),
    { label: 'Cut', icon: 'cut', keys: 'Mod X', run: cutLayers },
    { label: 'Copy', icon: 'copy', keys: 'Mod C', run: copyLayers },
    { label: 'Paste', icon: 'paste', keys: 'Mod V', run: pasteLayers, disabled: !clip.length },
    {
      label: 'Duplicate',
      icon: 'duplicate',
      keys: 'Mod D',
      run: () => {
        copyLayers();
        pasteLayers();
      },
    },
    '-',
    ...arrangeMoves.map(([move, title, glyph, keys]) => ({
      label: title,
      icon: glyph,
      keys,
      run: () => arrangeSelection(move),
      disabled: !arrangePlan(move),
    })),
    '-',
    ...(choices.length > 1
      ? [
          {
            label: 'Select layer',
            icon: 'layerSelect',
            submenu: choices.map((l) => ({
              label: menuLayerName(l),
              icon: menuLayerIcon(l),
              checked: selection.size === 1 && selection.has(l.id),
              radio: true,
              run: () => pick(l.id),
            })),
          },
        ]
      : []),
    ...(same.length ? [{ label: uiLanguage === 'ms' ? 'Pilih yang sama' : 'Select same', icon: 'layerSelect',
      submenu: same, disabled: same.every(item => item.disabled) }] : []),
    { label: one ? 'Align to page' : 'Align', icon: 'middle', submenu: align },
    ...(grouping
      ? [
          {
            label: grouping,
            icon: 'layerFolder',
            keys: grouping === 'Ungroup' ? 'Shift Mod G' : 'Mod G',
            run: grouping === 'Ungroup' ? ungroupLayers : groupLayers,
          },
        ]
      : []),
    { label: 'Show in Layers', icon: 'layers', run: showInLayers },
    { label: 'Export selection…', icon: 'download', run: () => exportMenu('layers') },
    // The phone selection bar keeps five actions, so these live here.
    ...(matchMedia('(max-width: 540px)').matches
      ? [
          { label: 'Components', icon: 'component', run: () => componentsDialog() },
          ...(one ? [{ label: 'Brand kit', icon: 'brandKit', run: () => brandKitDialog() }] : []),
          ...(!one || (one.flow && !type)
            ? [{ label: 'Auto layout', icon: 'autoLayout', run: () => autoLayoutDialog() }]
            : []),
          // The full inspector; the strip's tools cover the common settings.
          ...(one && (type || one.kind === 'image')
            ? [{
                label: 'All settings',
                icon: 'options',
                run: () => {
                  if (main.classList.contains('focusOnly')) toggleFocus();
                  tab = 'design';
                  side('right');
                  panel();
                },
              }]
            : []),
        ]
      : []),
    '-',
    {
      label: 'Hide',
      icon: 'layerHidden',
      run: () => {
        toggleSelectedHidden();
        toast('Hidden. Show it again from Layers.');
      },
    },
    { label: 'Lock', icon: 'lock', run: lockCurrent },
    ...locked.map((l) => ({
      label: 'Unlock ' + menuLayerName(l),
      icon: 'unlock',
      run: () => unlockLayer(l.id),
    })),
    { label: 'Delete', icon: 'trash', keys: 'Delete', danger: true, run: removeLayer },
  ];
}
function pageMenuItems(at) {
  const point = designPoint(at.x, at.y);
  const free = design().layers.some((l) => !l.hidden && !l.locked);
  const locked = layersAt(at.x, at.y)
    .filter((l) => l.locked)
    .slice(0, 3);
  return [
    { label: 'Paste here', icon: 'paste', keys: 'Mod V', run: () => pasteAt(point), disabled: !clip.length },
    { label: 'Select all', icon: 'layerSelect', keys: 'Mod A', run: selectAllLayers, disabled: !free },
    '-',
    { label: 'Add text here', icon: 'text', keys: 'T', run: () => insert('text', '', 1, 'poster', '', point) },
    { label: 'Add rectangle here', icon: 'rect', keys: 'R', run: () => insert('rect', '', 1, 'poster', '', point) },
    { label: 'Add ellipse here', icon: 'ellipse', keys: 'O', run: () => insert('ellipse', '', 1, 'poster', '', point) },
    ...(locked.length ? ['-'] : []),
    ...locked.map((l) => ({
      label: 'Unlock ' + menuLayerName(l),
      icon: 'unlock',
      run: () => unlockLayer(l.id),
    })),
    '-',
    { label: 'Artboard', icon: 'frame', submenu: boardMenuItems([key()]) },
    '-',
    ...viewMenuItems(),
  ];
}
function viewMenuItems() {
  return [
    { label: 'Fit current design', icon: 'fit', keys: '0', run: centerBoard },
    { label: 'Show all designs', icon: 'grid', keys: 'Shift 1', run: overview },
    '-',
    { label: 'Snapping', icon: 'magnet', keys: 'S', checked: cam.snap, run: () => $('snap').click() },
    {
      label: 'Grid dots',
      icon: 'frame',
      checked: !view.classList.contains('plain'),
      run: () => view.classList.toggle('plain'),
    },
  ];
}
function deskMenuItems() {
  return [
    ...viewMenuItems(),
    '-',
    { label: 'New design…', icon: 'plus', run: () => newBoardDialog() },
  ];
}

function closeCanvasMenu(restore = false) {
  const state = canvasMenu;
  if (!state) return;
  canvasMenu = null;
  clearTimeout(state.timer);
  state.events.abort();
  for (const m of [state.sub?.el, state.root.el]) {
    if (!m) continue;
    if (m.matches(':popover-open')) m.hidePopover();
    m.remove();
  }
  state.opener?.setAttribute('aria-expanded', 'false');
  if (restore && state.focus?.isConnected && state.focus !== document.body)
    state.focus.focus({ preventScroll: true });
}

// items: '-' separators or { label, icon, keys, hint, run, disabled, danger,
// checked, radio, submenu }. at: { x, y } for a pointer, or { rect } to anchor
// below an element. by: 'mouse', 'press' (mouse button still down), 'touch'
// or 'keyboard'.
function openCanvasMenu(items, at, { by = 'mouse', label = 'Actions', opener = null, hold = false } = {}) {
  const focus = document.activeElement;
  closeCanvasMenu();
  hideViews();
  const state = {
    events: new AbortController(),
    focus,
    opener,
    by,
    openedAt: performance.now(),
    timer: 0,
    sub: null,
  };
  const listen = (target, type, fn, capture = false) =>
    target.addEventListener(type, fn, { signal: state.events.signal, capture });
  // A long-press menu on a phone is a bottom sheet, where thumbs reach and
  // nothing can run off the edge of a 360px screen. The More button keeps its
  // menu beside it.
  const sheet = matchMedia('(max-width: 540px)').matches;

  function build(list, name) {
    const el = document.createElement('div');
    el.className =
      'ctxMenu' +
      (by === 'keyboard' ? ' keyboard' : by === 'touch' ? ' touch' : '') +
      (sheet ? ' sheet phoneSheet' : '');
    el.setAttribute('role', 'menu');
    el.setAttribute('aria-label', name);
    el.tabIndex = -1;
    el.popover = 'manual';
    const entries = [];
    list.forEach((item, i) => {
      if (item === '-') {
        // Collapse leading, trailing and repeated separators.
        if (!entries.length || list[i + 1] === '-' || i === list.length - 1) return;
        const line = document.createElement('div');
        line.setAttribute('role', 'separator');
        el.append(line);
        return;
      }
      const b = document.createElement('button');
      b.type = 'button';
      b.tabIndex = -1;
      b.setAttribute(
        'role',
        item.checked === undefined ? 'menuitem' : item.radio ? 'menuitemradio' : 'menuitemcheckbox',
      );
      if (item.checked !== undefined) b.setAttribute('aria-checked', String(!!item.checked));
      if (item.disabled) b.setAttribute('aria-disabled', 'true');
      if (item.danger) b.classList.add('danger');
      const [shown, aria] = menuKeys(item.keys);
      if (aria) b.setAttribute('aria-keyshortcuts', aria);
      if (item.submenu) {
        b.setAttribute('aria-haspopup', 'menu');
        b.setAttribute('aria-expanded', 'false');
      }
      b.innerHTML =
        (item.icon ? icon(item.icon) : '<span class="icon"></span>') +
        '<span class="ctxLabel">' +
        esc(item.label) +
        (item.hint ? ' <span class="ctxHint">' + esc(item.hint) + '</span>' : '') +
        '</span>' +
        (item.submenu
          ? icon('next')
          : item.checked !== undefined
            ? icon('check')
            : shown
              ? '<span class="ctxKey" aria-hidden="true">' + esc(shown) + '</span>'
              : '');
      el.append(b);
      entries.push({ el: b, item });
    });
    const trailing = el.lastElementChild;
    if (trailing?.getAttribute('role') === 'separator') trailing.remove();
    document.body.append(el);
    return { el, entries };
  }
  const root = build(items, label);
  state.root = root;
  canvasMenu = state;

  const enabled = (menu) => menu.entries.filter((e) => !e.item.disabled);
  function place(el, at) {
    const vv = window.visualViewport;
    const vx = vv?.offsetLeft || 0,
      vy = vv?.offsetTop || 0,
      vw = vv?.width || innerWidth,
      vh = vv?.height || innerHeight;
    if (sheet) {
      // The CSS puts it at the bottom, at most half the screen; phone-sheet.js
      // adds the handle and title and keeps the design in view above it.
      el.showPopover();
      return;
    }
    el.style.maxHeight = vh - 16 + 'px';
    el.showPopover();
    const w = el.offsetWidth;
    let h = el.offsetHeight;
    // Below the band if it fits, then above. When neither side fits, use the
    // roomier one and scroll rather than cover the anchor or the finger.
    function band(top, bottom) {
      const above = top - vy - 8,
        below = vy + vh - 8 - bottom;
      if (h <= below) return bottom;
      if (h <= above) return top - h;
      const room = Math.max(above, below);
      if (room < Math.min(h, 220)) return null;
      el.style.maxHeight = room + 'px';
      h = room;
      return below >= above ? bottom : top - room;
    }
    let x, y;
    if (at.rect) {
      // Right-aligned to the anchor, as the toolbar ends with More.
      x = at.rect.right - w;
      y = band(at.rect.top - 6, at.rect.bottom + 6) ?? vy + 8;
    } else if (at.item) {
      // A submenu sits beside its item and flips to the other side if needed.
      x = at.item.right - 2;
      if (x + w > vx + vw - 8) x = at.item.left - w + 2;
      y = at.item.top - 4;
    } else if (by === 'touch') {
      x = at.x - w / 2;
      y = band(at.y - 28, at.y + 28);
      if (y === null) {
        x = at.x + 28 + w <= vx + vw - 8 ? at.x + 28 : at.x - 28 - w;
        y = at.y - h / 2;
      }
    } else {
      // Open just beside the pointer so a quick release lands on nothing.
      x = at.x + 2;
      y = at.y + 2;
      if (x + w > vx + vw - 8) x = at.x - w - 2;
      if (y + h > vy + vh - 8) y = at.y - h - 2;
    }
    el.style.left = clamp(x, vx + 8, vx + vw - w - 8) + 'px';
    el.style.top = clamp(y, vy + 8, Math.max(vy + 8, vy + vh - h - 8)) + 'px';
  }
  place(root.el, at);
  opener?.setAttribute('aria-expanded', 'true');
  root.el.focus({ preventScroll: true });
  if (by === 'keyboard') enabled(root)[0]?.el.focus({ preventScroll: true });

  function closeSub(focusParent = false) {
    const sub = state.sub;
    if (!sub) return;
    state.sub = null;
    sub.parent.el.setAttribute('aria-expanded', 'false');
    if (sub.el.matches(':popover-open')) sub.el.hidePopover();
    sub.el.remove();
    if (focusParent) sub.parent.el.focus({ preventScroll: true });
  }
  function openSub(entry, focusFirst = false) {
    clearTimeout(state.timer);
    if (state.sub?.parent === entry) {
      if (focusFirst) enabled(state.sub)[0]?.el.focus({ preventScroll: true });
      return;
    }
    closeSub();
    // A sheet has no beside, so a submenu replaces it and offers a way back.
    const sub = build(
      sheet
        ? [{ label: entry.item.label, icon: 'prev', back: true }, '-', ...entry.item.submenu]
        : entry.item.submenu,
      entry.item.label,
    );
    sub.parent = entry;
    state.sub = sub;
    entry.el.setAttribute('aria-expanded', 'true');
    place(sub.el, { item: entry.el.getBoundingClientRect() });
    wire(sub);
    if (focusFirst) enabled(sub)[0]?.el.focus({ preventScroll: true });
    else sub.el.focus({ preventScroll: true });
  }
  function choose(entry) {
    if (entry.item.disabled) return;
    if (entry.item.back) return closeSub(true);
    if (entry.item.submenu) return openSub(entry, true);
    closeCanvasMenu(true);
    entry.item.run();
  }
  function menuOf(node) {
    return node.closest('.ctxMenu') === state.sub?.el ? state.sub : root;
  }
  function move(menu, from, step) {
    const list = enabled(menu);
    if (!list.length) return;
    const i = list.findIndex((e) => e.el === from);
    const next = i < 0 ? (step > 0 ? 0 : list.length - 1) : (i + step + list.length) % list.length;
    list[next].el.focus({ preventScroll: true });
  }
  let typed = '',
    typedAt = 0;
  function wire(menu) {
    menu.el.addEventListener('keydown', (e) => {
      e.stopPropagation();
      menu.el.classList.add('keyboard');
      const entry = menu.entries.find((x) => x.el === document.activeElement);
      const key = e.key;
      if (key === 'ArrowDown' || key === 'ArrowUp') move(menu, document.activeElement, key === 'ArrowDown' ? 1 : -1);
      else if (key === 'Home' || key === 'End') {
        const list = enabled(menu);
        list[key === 'Home' ? 0 : list.length - 1]?.el.focus({ preventScroll: true });
      } else if (key === 'Enter' || key === ' ') {
        if (entry) choose(entry);
      } else if (key === 'ArrowRight') {
        if (entry?.item.submenu && !entry.item.disabled) openSub(entry, true);
      } else if (key === 'ArrowLeft') {
        if (menu !== root) closeSub(true);
      } else if (key === 'Escape') {
        if (menu !== root) closeSub(true);
        else closeCanvasMenu(true);
      } else if (key === 'Tab') closeCanvasMenu(true);
      else if (e.metaKey || e.ctrlKey) {
        // Leave browser and editor shortcuts alone after dismissing.
        closeCanvasMenu(true);
        return;
      } else if (key.length === 1 && /\S/.test(key) && !e.altKey) {
        // Typeahead: repeated letters cycle through matching items.
        const now = performance.now();
        typed = now - typedAt > 700 ? key.toLowerCase() : typed + key.toLowerCase();
        typedAt = now;
        // Repeating one letter cycles through its items. Longer words refine.
        const cycle = [...typed].every((c) => c === typed[0]);
        const query = cycle ? typed[0] : typed;
        const list = enabled(menu);
        const at = list.findIndex((x) => x.el === document.activeElement);
        const from = at + (cycle ? 1 : 0);
        const ordered = [...list.slice(Math.max(0, from)), ...list.slice(0, Math.max(0, from))];
        ordered.find((x) => x.item.label.toLowerCase().startsWith(query))?.el.focus({ preventScroll: true });
      } else return;
      e.preventDefault();
    });
    menu.el.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') return;
      menu.el.classList.remove('keyboard');
      const entry = menu.entries.find((x) => x.el === e.target.closest('[role^="menuitem"]'));
      if (!entry) return;
      if (document.activeElement !== entry.el) {
        if (entry.item.disabled) menu.el.focus({ preventScroll: true });
        else entry.el.focus({ preventScroll: true });
      }
      if (menu !== root) {
        clearTimeout(state.timer);
        return;
      }
      // Hover intent: open after a short pause, and give the pointer time to
      // cross a sibling on its way into an open submenu.
      clearTimeout(state.timer);
      if (entry.item.submenu && !entry.item.disabled)
        state.timer = setTimeout(() => openSub(entry), 120);
      else if (state.sub) state.timer = setTimeout(() => closeSub(), 260);
    });
    menu.el.addEventListener('click', (e) => {
      const entry = menu.entries.find((x) => x.el === e.target.closest('[role^="menuitem"]'));
      if (!entry) return;
      // A long-press menu opens under a lifting finger. Ignore that lift.
      // Wait for the finger that opened it to lift, however long it is held.
      if (state.hold && (!state.lift || performance.now() - state.lift < 150)) return;
      choose(entry);
    });
    menu.el.addEventListener('pointerup', (e) => {
      // Native Mac and Linux menus open on press. Releasing over an item
      // after a short drag chooses it, as in a menu bar.
      if (state.by !== 'press' || performance.now() - state.openedAt < 180) return;
      const entry = menu.entries.find((x) => x.el === e.target.closest('[role^="menuitem"]'));
      if (entry && !entry.item.submenu) choose(entry);
    });
    menu.el.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  wire(root);
  if (hold) listen(document, 'pointerup', () => (state.lift ||= performance.now()), true);

  if (hold) {
    // A rebuilt target can receive a synthetic click even without a touchend.
    const suppressLift = (e) => {
      if (!e.detail && !e.target.closest('#hit')) return;
      e.stopImmediatePropagation();
      if (e.cancelable) e.preventDefault();
    };
    document.addEventListener('click', suppressLift, {
      capture: true, passive: false, once: true, signal: state.events.signal,
    });
    const clearLift = () => document.removeEventListener('click', suppressLift, true);
    listen(document, 'touchcancel', clearLift, true);
    listen(document, 'pointerdown', clearLift, true);
  }

  const inside = (node) => node instanceof Node && node.closest?.('.ctxMenu');
  listen(document, 'pointerdown', (e) => {
    if (inside(e.target) || (opener && opener.contains(e.target))) return;
    closeCanvasMenu();
    // The press that dismisses a menu does not also select, drag or pan.
    // A secondary press still opens a new menu where it lands.
    if (e.target instanceof Element && e.target.closest('#viewport') && !contextClick(e)) {
      e.preventDefault();
      e.stopPropagation();
    }
  }, true);
  listen(document, 'focusin', (e) => {
    if (inside(e.target) || (opener && opener.contains(e.target))) return;
    if (canvasMenu === state) closeCanvasMenu();
  });
  listen(window, 'blur', () => closeCanvasMenu());
  listen(window, 'resize', () => closeCanvasMenu());
  listen(window, 'wheel', (e) => {
    if (!inside(e.target)) closeCanvasMenu();
  }, true);
  return state;
}

function openObjectMenu(at, by, opener = null) {
  const count = selection.size;
  return openCanvasMenu(objectMenuItems(at.rect ? selectionCentre() : at, by === 'keyboard'), at, {
    by,
    opener,
    hold: by === 'touch' && !at.rect,
    label: count > 1 ? count + ' layers' : layer() ? menuLayerName(layer()) : 'Layer actions',
  });
}
function selectionCentre() {
  const nodes = [...$('hit').querySelectorAll('.target.selected')].map((n) => n.getBoundingClientRect());
  const primary = $('hit').querySelector('.target.selected[data-id="' + CSS.escape(selected) + '"]');
  const r = primary?.getBoundingClientRect() || nodes[0];
  return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null;
}
// Keyboard route: the More button when the toolbar shows, otherwise the selection.
function openSelectionMenu() {
  const focused = document.activeElement?.closest?.('#hit .target');
  if (focused) selectForMenu(focused.dataset.id);
  const more = $('objMore');
  if (selection.size && more && more.offsetWidth && !$('onObject').hidden) {
    openObjectMenu({ rect: more.getBoundingClientRect() }, 'keyboard', more);
    return;
  }
  if (selection.size) {
    const c = selectionCentre();
    if (c) return openObjectMenu(c, 'keyboard');
  }
  const r = holder.getBoundingClientRect();
  const v = view.getBoundingClientRect();
  const at = {
    x: clamp(r.left + r.width / 2, v.left + 8, v.right - 8),
    y: clamp(r.top + r.height / 2, v.top + 8, v.bottom - 8),
  };
  openCanvasMenu(pageMenuItems(at), at, { by: 'keyboard', label: 'Canvas' });
}
function toggleMoreMenu(e) {
  const more = $('objMore');
  if (canvasMenu?.opener === more) return closeCanvasMenu(true);
  // Enter and Space click with detail 0. Show key hints only where keys exist.
  const by = ['touch', 'pen'].includes(e?.pointerType)
    ? 'touch'
    : e?.detail === 0 || more.matches(':focus-visible')
      ? 'keyboard'
      : 'mouse';
  openObjectMenu({ rect: more.getBoundingClientRect() }, by, more);
}

// Touch has no secondary click and iOS Safari never fires contextmenu, so a
// still press opens the menu. Any movement or a second finger cancels it.
function holdForMenu(open) {
  cancelHold();
  holdTimer = setTimeout(() => {
    holdTimer = 0;
    open();
  }, 520);
}
function cancelHold() {
  clearTimeout(holdTimer);
  holdTimer = 0;
}

function setupCanvasMenu() {
  let touchedAt = -Infinity;
  view.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch') touchedAt = performance.now();
  }, true);
  document.addEventListener(
    'contextmenu',
    (e) => {
      const t = e.target instanceof Element ? e.target : document.body;
      if (t.closest('input,textarea,select,[contenteditable]:not([contenteditable="false"])')) return;
      if (t.closest('.ctxMenu')) return e.preventDefault();
      // A keyboard or long-press opening can be followed by the native event.
      if (canvasMenu && performance.now() - canvasMenu.openedAt < 800) return e.preventDefault();
      if ($('modal').open) return;
      const keyboard = !e.clientX && !e.clientY;
      if (!t.closest('#viewport')) {
        if (keyboard && t === document.body && selection.size) {
          e.preventDefault();
          openSelectionMenu();
        }
        return;
      }
      if (t.closest('#caption') && !t.closest('#boardtitle')) return;
      e.preventDefault();
      // Long-presses are handled by holdForMenu on objects. Keep the native
      // touch menu off the canvas without opening a second one.
      if (performance.now() - touchedAt < 1500) return;
      if (keyboard) return boardIds().length && !selection.size ? openBoardMenu(boardIds()[0], centreOfBoards(), 'keyboard') : openSelectionMenu();
      cancelDrag();
      const at = { x: e.clientX, y: e.clientY };
      const by = e.buttons & 2 ? 'press' : 'mouse';
      // Whole boards: a title, a snapshot tile, or the live page in the overview.
      const tile = t.closest('#neighbors .nearby');
      const r = holder.getBoundingClientRect();
      const inside = at.x >= r.left && at.x <= r.right && at.y >= r.top && at.y <= r.bottom;
      if (tile) return openBoardMenu(tile.dataset.scene, at, by);
      if (t.closest('#boardtitle') || (inside && cam.z < 0.14)) return openBoardMenu(key(), at, by);
      const target = t.closest('#hit .target');
      if (target && selectForMenu(target.dataset.id)) return openObjectMenu(at, by);
      const onPage = cam.z >= 0.14 && inside;
      if (onPage) {
        // Within the selection's frame, keep it. Elsewhere on the page, clear it.
        if (!selection.size || !layersAt(at.x, at.y).some((l) => selection.has(l.id))) pick();
        else return openObjectMenu(at, by);
        // A locked layer shows where it is, and the menu offers Unlock.
        const lock = t.closest('#hit .lockTarget');
        if (lock) peekLocked(lock.dataset.lock);
        return openCanvasMenu(pageMenuItems(at), at, { by, label: 'Canvas' });
      }
      openCanvasMenu(deskMenuItems(), at, { by, label: 'Canvas' });
    },
    true,
  );
}
