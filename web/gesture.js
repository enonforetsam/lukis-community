// Selection geometry uses the axis-aligned bounds of rotated layers.
function bounds(a) {
  const rad = ((a.rotation || 0) * Math.PI) / 180,
    c = Math.abs(Math.cos(rad)),
    s = Math.abs(Math.sin(rad));
  const w = a.w * c + a.h * s,
    h = a.w * s + a.h * c;
  return { x: a.x + (a.w - w) / 2, y: a.y + (a.h - h) / 2, w, h };
}
function positions(a, axis) {
  const r = bounds(a),
    p = r[axis],
    u = axis === 'x' ? r.w : r.h;
  return [p, p + u / 2, p + u];
}
function span(list, axis) {
  const values = list.flatMap((x) => positions(x, axis));
  const min = Math.min(...values),
    max = Math.max(...values);
  return [min, (min + max) / 2, max];
}
function alignSelection(code) {
  const axis = code < 3 ? 'x' : 'y',
    i = code % 3;
  changeLayer((a, s) => {
    const ls = s.layers.filter((l) => selection.has(l.id));
    const fixed = alignmentKey(ls);
    const anchor = fixed ? positions(fixed, axis)[i] :
      ls.length === 1 ? ((axis === 'x' ? 1080 : SIZES[size]) * i) / 2 : span(ls, axis)[i];
    ls.forEach((l) => (l[axis] += anchor - positions(l, axis)[i]));
  });
}
function distribute(axis, spacing) {
  changeLayer((_, s) => {
    const ls = s.layers
      .filter((l) => selection.has(l.id))
      .sort((a, b) => positions(a, axis)[0] - positions(b, axis)[0]);
    if (ls.length < (spacing === undefined ? 3 : 2)) return;
    const limits = span(ls, axis),
      length = (l) => bounds(l)[axis === 'x' ? 'w' : 'h'];
    const gap = spacing ?? (limits[2] - limits[0] - ls.reduce((n, l) => n + length(l), 0)) / (ls.length - 1);
    const fixed = alignmentKey(ls);
    let x = limits[0];
    if (fixed) x = positions(fixed, axis)[0] - ls.slice(0, ls.indexOf(fixed)).reduce((n,l) => n + length(l) + gap, 0);
    ls.forEach((l) => {
      l[axis] += x - positions(l, axis)[0];
      x += length(l) + gap;
    });
  });
}
function guides(rects, references, noSnap, resize) {
  const box = $('guides');
  box.replaceChildren();
  const shift = { x: 0, y: 0 };
  if (!cam.snap || noSnap) return shift;
  const plans = {};
  const tolerance = Math.min(6 / cam.z, 40);
  const [x, , right] = span(rects, 'x'),
    [y, , bottom] = span(rects, 'y');
  const moving = { x, y, w: right - x, h: bottom - y };
  for (const axis of ['x', 'y']) {
    const max = axis === 'x' ? 1080 : SIZES[size];
    const points = positions(moving, axis);
    const { points: refs, objects } = references[axis];
    const match = nearestSnap(
      resize ? [points[resize.includes(axis === 'x' ? 'w' : 'n') ? 0 : 2]] : points,
      refs, tolerance,
    );
    const nearest = match ? Math.abs(match.delta) : tolerance;
    let target = match?.target ?? null;
    if (match) shift[axis] = match.delta;
    if (!resize) {
      const plan = gapPlan(moving, objects, axis, tolerance);
      plans[axis] = plan;
      // Keep exact alignment with the artboard or a saved guide on ties.
      if (plan.match && Math.abs(plan.match.delta) < nearest) {
        shift[axis] = plan.match.delta;
        target = null;
      }
    }
    if (target !== null) {
      const line = document.createElement('div');
      line.className = 'guide ' + axis;
      line.style[axis === 'x' ? 'left' : 'top'] = (target / max) * 100 + '%';
      box.append(line);
    }
  }
  for (const axis in plans) showDistances(axis, plans[axis], shift);
  return shift;
}
function clearLines() {
  $('guides').replaceChildren();
}
function cleanSelection() {
  if (!selected || !layer() || layer().locked) {
    selection.clear();
    selected = '';
  } else if (!selection.has(selected)) selection = new Set([selected]);
  else
    for (const id of selection)
      if (!design().layers.some((a) => a.id === id && !a.locked)) selection.delete(id);
  // Layers, a locked layer in view and whole boards are separate selections.
  if (selection.size || !lockedLayer()) peekId = '';
  if (selection.size) boardPick.clear();
  for (const id of boardPick) if (!boardMap.has(id)) boardPick.delete(id);
}
function position(b, l) {
  Object.assign(b.style, {
    left: l.x / 10.8 + '%',
    top: (100 * l.y) / SIZES[size] + '%',
    width: l.w / 10.8 + '%',
    height: (100 * l.h) / SIZES[size] + '%',
    transform: 'rotate(' + (l.rotation || 0) + 'deg)',
  });
}
// Drag, inline editing and history can mutate the live SVG between draws.
// Check undelivered records too, for changes made in the current task.
let paintedSvg;
const posterChanges = new MutationObserver(() => { paintedSvg = undefined; });
// Only reuse the tree when the complete Rust output differs in one outer
// transform. Equal suffixes also prove that filters and overflow are unchanged.
function patchSingleTransform(poster, before, after) {
  if (!before || after.length > 1024 * 1024) return false;
  const groups = /<g data-layer="([\w-]+)" transform="([^"]+)"/g;
  let offset = 0;
  for (const match of after.matchAll(groups)) {
    const end = match.index + match[0].length;
    if (before.slice(offset, end) === after.slice(offset, end)) {
      offset = end;
      continue;
    }
    const start = end - match[2].length - 1;
    if (before.slice(offset, start) !== after.slice(offset, start) ||
        before.slice(before.indexOf('"', start)) !== after.slice(end - 1)) return false;
    const group = poster.querySelector('g[data-layer="' + CSS.escape(match[1]) + '"]');
    if (!group) return false;
    group.setAttribute('transform', match[2]);
    return true;
  }
  return false;
}
function draw(scene = design(), svg = render(scene)) {
  const poster = $('poster');
  if (posterChanges.takeRecords().length) paintedSvg = undefined;
  if (paintedSvg !== svg) {
    posterChanges.disconnect();
    if (svg.length > 1024 * 1024) poster.innerHTML = svg;
    else if (!patchSingleTransform(poster, paintedSvg, svg)) {
      // Incremental edits may already equal the complete Rust render. Validate
      // the live tree before replacing it; previews and external edits can differ.
      const next = document.createElement('template');
      next.innerHTML = svg;
      if (poster.childNodes.length !== next.content.childNodes.length ||
          ![...poster.childNodes].every((node, i) => node.isEqualNode(next.content.childNodes[i])))
        poster.replaceChildren(next.content);
    }
    paintedSvg = svg.length <= 1024 * 1024 ? svg : undefined;
    if (paintedSvg) posterChanges.observe(poster, { subtree:true, childList:true, attributes:true, characterData:true });
  }
  taste.schedule();
  const warning = $('warning');
  if (warning) warning.hidden = !svg.includes('data-overflow="true"');
}
let hitState;
function targetHandles(b, single) {
  b.innerHTML = single
    ? ['se', 'sw', 'ne', 'nw'].map(d =>
      '<span class="corner ' + d + (d === 'se' ? ' handle' : '') + '" data-corner="' + d + '"></span>',
    ).join('') + '<span class="turn" title="Rotate">' + icon('rot') + '</span>'
    : '';
}
function hitDescriptor(scene = design()) {
  // peekId: the locked layer in view draws its own target with an Unlock badge.
  return JSON.stringify([key(), size, doc.guides?.[key()], peekId, scene.layers.map(l =>
    [l.id, l.hidden, l.locked, l.kind, l.x, l.y, l.w, l.h, l.rotation, label(l)],
  )]);
}
function hitNodesMatch(area) {
  const nodes = [...area.children].filter(b => !b.classList.contains('ly-outline'));
  return nodes.length === hitState.nodes.length && nodes.every((b, i) => b === hitState.nodes[i]);
}
function canRetainHitGeometry(before) {
  // A drag has already moved the target, but its saved descriptor still names
  // the pre-commit scene. Never bless unrelated stale hit targets as current.
  return !hitDrag && hitState?.doc === doc && hitState.descriptor === hitDescriptor(before) &&
    hitState.single === selected && hitState.selection.size === 1 && hitState.selection.has(selected) &&
    hitNodesMatch($('hit'));
}
function hit(retain = false) {
  cleanSelection();
  const fixed = alignmentKey(design().layers);
  const area = $('hit'), descriptor = hitDescriptor();
  area.classList.remove('tracing');
  area.querySelectorAll('.ly-outline').forEach(el => el.remove());
  const single = selection.size === 1 ? selected : '';
  if (retain && !hitDrag && hitState?.doc === doc && hitState.descriptor === descriptor &&
      hitNodesMatch(area)) {
    for (const id of new Set([...hitState.selection, ...selection])) {
      const b = hitState.targets.get(id);
      if (b) {
        b.classList.toggle('selected', selection.has(id));
        b.classList.toggle('alignmentKey', fixed?.id === id);
      }
    }
    if (single !== hitState.single) {
      const old = hitState.targets.get(hitState.single), next = hitState.targets.get(single);
      if (old) targetHandles(old, false);
      if (next) targetHandles(next, true);
    }
    hitState.selection = new Set(selection);
    hitState.single = single;
    blankPage();
    showObjectActions();
    markBoards();
    return;
  }
  area.replaceChildren();
  const targets = new Map();
  const lines = doc.guides?.[key()];
  for (const axis of ['x', 'y'])
    for (const value of lines?.[axis] || []) {
      const line = document.createElement('div');
      line.className = 'guide saved ' + axis;
      line.style[axis === 'x' ? 'left' : 'top'] =
        (100 * value) / (axis === 'x' ? 1080 : SIZES[size]) + '%';
      $('hit').append(line);
    }
  // Below every editable target, so a lock never blocks a layer on top.
  $('hit').append(...lockTargets());
  for (const l of design().layers) {
    if (l.hidden || l.locked) continue;
    const b = document.createElement('button');
    b.className = 'target' + (selection.has(l.id) ? ' selected' : '');
    b.setAttribute('aria-label', 'Edit ' + label(l));
    b.dataset.id = l.id;
    if (fixed?.id === l.id) b.classList.add('alignmentKey');
    if (l.kind === 'ellipse') b.classList.add('ellipse-target');
    if (l.id === single) targetHandles(b, true);
    position(b, l);
    b.onpointerdown = (e) => {
      // Edits clone every layer even when the target's geometry is retained.
      const current = design().layers.find(a => a.id === b.dataset.id);
      if (current && !current.hidden && !current.locked) drag(e, b, current);
    };
    b.onclick = (e) => {
      // A rebuilt touch target can receive a zero-detail click after a long press.
      if (!e.detail && !e.pointerType && !canvasMenu?.hold) pick(l.id, true);
    };
    $('hit').append(b);
    targets.set(l.id, b);
  }
  hitState = { doc, descriptor, targets, nodes: [...area.children], selection: new Set(selection), single };
  blankPage();
  showObjectActions();
  markBoards();
}
function pick(id = '', reveal = false, add = false) {
  if (id && design().layers.find((l) => l.id === id)?.locked) return;
  clearPage();
  if (!add) {
    selection.clear();
    boardPick.clear();
    peekId = '';
  }
  if (id) {
    if (add && selection.has(id)) selection.delete(id);
    else selection.add(id);
  }
  selected = selection.has(id) ? id : [...selection].pop() || '';
  tab = 'design';
  // hit() positions the rebuilt toolbar against the new selection below.
  panel(false);
  draw();
  hit(true);
  if (reveal) {
    side('right');
    const el = $('copyText');
    if (el) {
      el.focus();
      el.select();
    }
  }
}
function cancelDrag(redraw = true) {
  cancelHold();
  endMeasure();
  if (pull?.object) {
    const object = pull.object;
    pull = null;
    object.finish(false);
  }
  if (!hitDrag) return;
  const el = hitDrag;
  cancelAnimationFrame(el.resizeFrame);
  el.onpointermove = null;
  el.onpointerup = null;
  el.onpointercancel = null;
  hitDrag = null;
  clearLines();
  if (redraw) draw();
  hit();
}
let lastHit = 0,
  lastId = '';
function objectPinch(first, start) {
  lastId = '';
  const original = layer(), id = selected, page = key();
  const button = $('hit').querySelector('.target.selected');
  const group = $('poster').querySelector('g[data-layer="' + CSS.escape(id) + '"]');
  const base = group?.getAttribute('transform');
  const desk = $('desk').getBoundingClientRect(), paper = holder.getBoundingClientRect();
  const z = cam.z, x = first.x, y = first.y;
  const ax = (x - paper.left) / z, ay = (y - paper.top) / z;
  const dx = original.x + original.w / 2 - ax, dy = original.y + original.h / 2 - ay;
  const angle = original.rotation || 0;
  let changes;
  view.classList.add('moving');
  $('onObject').hidden = true;
  return {
    move(now) {
      const scale = clamp(now.d / start.d, 8 / Math.min(original.w, original.h),
        4320 / Math.max(original.w, original.h));
      const degrees = angle + (now.angle - start.angle) * 180 / Math.PI;
      const stop = Math.round(degrees / 15) * 15;
      const snap = cam.snap && Math.abs(stop - degrees) <= 3;
      const rotation = (snap ? stop : Math.round(degrees)) % 360;
      const rad = (rotation - angle) * Math.PI / 180;
      const c = Math.cos(rad) * scale, s = Math.sin(rad) * scale;
      const w = original.w * scale, h = original.h * scale;
      // Keep the same point under the first finger even when the angle snaps.
      const cx = ax + (first.x - x) / z + c * dx - s * dy;
      const cy = ay + (first.y - y) / z + s * dx + c * dy;
      changes = { w, h, rotation, x: clamp(cx - w / 2, 8 - w, 1072),
        y: clamp(cy - h / 2, 8 - h, SIZES[size] - 8) };
      if (original.px && !original.brandLinks?.type) changes.px = clamp(original.px * scale, 1, 1600);
      position(button, changes);
      // Preview on the existing SVG; only reflow text and render paths on release.
      if (group) group.setAttribute('transform',
        `translate(${changes.x + w / 2} ${changes.y + h / 2}) rotate(${rotation - angle}) scale(${scale}) ` +
        `translate(${-original.x - original.w / 2} ${-original.y - original.h / 2}) ${base || ''}`);
      measureAt({ clientX: now.x, clientY: now.y - 74 },
        `${Math.round(scale * 100)}% · ${rotation}°`, desk);
      $('measure').classList.toggle('snapTick', snap);
    },
    finish(commit) {
      endMeasure();
      if (group) {
        if (base === null) group.removeAttribute('transform');
        else group.setAttribute('transform', base);
      }
      if (commit && changes && key() === page && selected === id && button.isConnected)
        changeLayer((l) => {
          Object.assign(l, changes);
          delete l.cover;
        });
      else hit();
    },
  };
}
// Only the immediately resulting scene and selection inherit the drag offset.
let duplicateStep;
const copyMessage = (en, ms) => uiLanguage === 'ms' ? ms : en;
function copiesFit(scene, count) {
  const limit = wasm.layer_limit();
  if (scene.layers.length + count <= limit) return true;
  toast(copyMessage(
    `Limit: ${limit} layers. Remove layers before adding copies.`,
    `Had: ${limit} lapisan. Buang lapisan sebelum menambah salinan.`,
  ));
  return false;
}
function duplicateItems(items, dx, dy) {
  const copies = copyScene({ layers: items }).layers;
  for (const a of copies) {
    a.id = uid();
    a.x += dx;
    a.y += dy;
    delete a.cover;
  }
  return copies;
}
function commitCopies(copies, dx, dy) {
  changeLayer((_, scene) => {
    scene.layers.push(...copies);
    selection = new Set(copies.map((a) => a.id));
    selected = copies.at(-1).id;
    tab = 'design';
  });
  duplicateStep = { page: key(), selection, ids: copies.map((a) => a.id), dx, dy, step: undo.at(-1) };
}
function duplicateSelection() {
  if (!selection.size || hitDrag) return;
  if (!desktopTools.matches) {
    copyLayers();
    pasteLayers();
    return;
  }
  const scene = design();
  const items = scene.layers.filter((a) => selection.has(a.id) && !a.locked);
  if (!items.length || !copiesFit(scene, items.length)) return;
  const last = duplicateStep;
  const repeat = last?.page === key() && last.selection === selection && last.step === undo.at(-1) &&
    items.length === last.ids.length && items.every((a, i) => a.id === last.ids[i]);
  const { dx, dy } = repeat ? last : { dx: 20, dy: 20 };
  commitCopies(duplicateItems(items, dx, dy), dx, dy);
}
function drag(e, b, orig) {
  if (contextClick(e) || e.button !== 0 || cam.mode === 'pan' || cam.space) return;
  e.preventDefault();
  if ((e.metaKey || e.ctrlKey) && !e.target.closest('.turn,.corner')) {
    lastId = '';
    selectBehind(e);
    return;
  }
  if (e.shiftKey && !e.target.closest('.turn,.corner')) {
    lastId = '';
    if (orig.layerGroup) {
      const ids = folderPeers(design(), orig);
      const remove = ids.every((id) => selection.has(id));
      for (const id of ids) {
        if (remove) selection.delete(id);
        else selection.add(id);
      }
      selected = remove ? [...selection].pop() || '' : orig.id;
      tab = 'design';
      panel();
      hit();
    } else pick(orig.id, false, true);
    return;
  }
  const resize = e.target.closest('.corner'),
    turn = e.target.closest('.turn'),
    r = 1 / cam.z;
  const s = copyScene(design()),
    l = s.layers.find((x) => x.id === orig.id);
  const peers = componentPeers(s, l);
  // A click or tap on text that was already the only selection starts typing,
  // with the caret where it landed, as in Canva.
  const reselect = selection.size === 1 && selection.has(l.id);
  const drill = peers.length > 1 && !(selection.size === 1 && selection.has(l.id));
  const setKey = desktopTools.matches && selection.size > 1 && selection.has(l.id) && !drill;
  if (!selection.has(l.id)) selection = new Set(peers);
  selected = l.id;
  tab = 'design';
  const deskRect = $('desk').getBoundingClientRect(),
    rect = b.getBoundingClientRect(),
    cx = rect.x + rect.width / 2,
    cy = rect.y + rect.height / 2;
  const initial = Math.atan2(e.clientY - cy, e.clientX - cx);
  // Alt pressed after pointerdown still temporarily suspends snapping on a normal move.
  const duplicate = altDuplicate && e.altKey && e.pointerType !== 'touch' && !resize && !turn;
  const originals = s.layers.filter((a) => selection.has(a.id)),
    rest = s.layers.filter((a) => (duplicate || !selection.has(a.id)) && !a.hidden);
  const start = originals.map((a) => ({ ...a })),
    buttons = originals.map((a) => document.querySelector('#hit [data-id="' + CSS.escape(a.id) + '"]'));
  let items = originals;
  // Rust puts translation first on each visible layer group. Keep the remaining
  // transforms and contents intact while dragging, then render on commit/cancel.
  const groupMotion = !resize && !turn && items.length > 1 && (duplicate || items.some((a) => a.layerGroup));
  const limits = groupMotion && {
    left: Math.min(0, Math.max(...start.map((a) => 8 - a.w - a.x))),
    right: Math.max(0, Math.min(...start.map((a) => 1072 - a.x))),
    top: Math.min(0, Math.max(...start.map((a) => 8 - a.h - a.y))),
    bottom: Math.max(0, Math.min(...start.map((a) => SIZES[size] - 8 - a.y))),
  };
  let preview = (resize || turn) && $('poster').querySelector('g[data-layer="' + CSS.escape(l.id) + '"]');
  // Only text fitting can change the board-wide overflow flag during resize.
  const textResize = resize && ['text', 'button'].includes(l.kind);
  const tmp = resize && document.createElement('template');
  // A fitting board implies every other label fits. Only an already overflowing
  // page needs a separate check; call() keys that result by serialized content.
  const otherOverflow = textResize && preview?.ownerSVGElement.dataset.overflow === 'true' &&
    render({ ...s, dither: undefined, layers: rest.filter(a =>
      a.kind === 'text' || a.kind === 'button') }).includes('data-overflow="true"');
  function flushResize() {
    cancelAnimationFrame(b.resizeFrame);
    b.resizeFrame = 0;
    if (hitDrag !== b || !preview.isConnected) return;
    tmp.innerHTML = render({ ...s, dither: undefined, layers: [l] });
    const next = tmp.content.querySelector('g[data-layer]');
    if (textResize) {
      const overflow = otherOverflow || tmp.content.firstElementChild.dataset.overflow === 'true';
      preview.ownerSVGElement.dataset.overflow = String(overflow);
      if ($('warning')) $('warning').hidden = !overflow;
    }
    preview.replaceWith(next);
    preview = next;
  }
  const getTranslations = () =>
    resize || turn
      ? []
      : items.map((a) => {
          const group = $('poster').querySelector('svg g[data-layer="' + CSS.escape(a.id) + '"]');
          const list = group?.transform?.baseVal;
          const transform = list?.numberOfItems && list.getItem(0);
          return transform?.type === SVGTransform.SVG_TRANSFORM_TRANSLATE
            ? { group, transform }
            : null;
        });
  let translations,
    moved = false,
    references;
  b.setPointerCapture(e.pointerId);
  hitDrag = b;
  // A still touch opens the layer menu, as a secondary click does.
  if (e.pointerType === 'touch' && !resize && !turn)
    holdForMenu(() => {
      if (hitDrag !== b || moved) return;
      b.onpointermove = b.onpointerup = b.onpointercancel = null;
      if (b.hasPointerCapture(e.pointerId)) b.releasePointerCapture(e.pointerId);
      hitDrag = null;
      lastId = '';
      clearLines();
      endMeasure();
      tab = 'design';
      panel();
      hit();
      openObjectMenu({ x: e.clientX, y: e.clientY }, 'touch');
    });
  const abortCopy = () => {
    lastId = '';
    if (b.hasPointerCapture(e.pointerId)) b.releasePointerCapture(e.pointerId);
    cancelDrag(moved);
    panel();
  };
  const drawDragPreview = () => {
    try {
      draw(s);
      return true;
    } catch (error) {
      if (!duplicate) throw error;
      abortCopy();
      toast(copyMessage('Could not preview copies. Try duplicating fewer layers.',
        'Pratonton salinan gagal. Cuba gandakan lebih sedikit lapisan.'));
      return false;
    }
  };
  b.onpointermove = (ev) => {
    const dx = Math.round((ev.clientX - e.clientX) * r),
      dy = Math.round((ev.clientY - e.clientY) * r);
    if (!moved && Math.hypot(dx, dy) < (ev.pointerType === 'touch' ? 8 : 3) * r) return;
    if (!moved && duplicate) {
      if (!copiesFit(s, originals.length)) return abortCopy();
      items = duplicateItems(originals, 0, 0);
      s.layers.push(...items);
      if (!drawDragPreview()) return;
    }
    translations ??= getTranslations();
    moved = true;
    cancelHold();
    if (!turn && !references) references = guideReferences(rest);
    view.classList.add('moving');
    $('onObject').hidden = true;
    if (turn) {
      const degrees =
        (orig.rotation || 0) +
        ((Math.atan2(ev.clientY - cy, ev.clientX - cx) - initial) * 180) / Math.PI;
      l.rotation = ev.shiftKey ? Math.round(degrees / 15) * 15 : Math.round(degrees);
    } else if (resize) {
      resizeCorner(l, orig, resize.dataset.corner, dx, dy, ev, references);
    } else {
      items.forEach((a, i) => {
        a.x = start[i].x + dx;
        a.y = start[i].y + dy;
      });
      const d = guides(items, references, ev.altKey, false);
      // A group must stop at the page edge together, even when one of its
      // members starts partly off the page.
      if (limits) {
        const moveX = clamp(dx + d.x, limits.left, limits.right);
        const moveY = clamp(dy + d.y, limits.top, limits.bottom);
        items.forEach((a, i) => {
          a.x = start[i].x + moveX;
          a.y = start[i].y + moveY;
        });
      } else {
        items.forEach((a) => {
          a.x = clamp(a.x + d.x, -a.w + 8, 1072);
          a.y = clamp(a.y + d.y, -a.h + 8, SIZES[size] - 8);
        });
      }
    }
    items.forEach((a, i) => {
      delete a.cover;
      if (buttons[i]) position(buttons[i], a);
    });
    const active = duplicate ? items[originals.indexOf(l)] : l;
    measureAt(
      ev,
      turn
        ? Math.round(l.rotation) + '°'
        : resize
          ? Math.round(l.w) + ' × ' + Math.round(l.h)
          : 'X ' + Math.round(active.x) + '   Y ' + Math.round(active.y),
      deskRect,
    );
    if (ev.pointerType === 'touch')
      $('measure').classList.toggle('snapTick', !!$('guides').querySelector('.guide,.equalGap'));
    if (translations.length && translations.every((t) => t?.group.isConnected)) {
      // SVGTransform.setTranslate can bypass attribute mutation observers.
      paintedSvg = undefined;
      translations.forEach(({ transform }, i) => transform.setTranslate(items[i].x, items[i].y));
    } else if (preview?.isConnected) {
      if (turn) {
        const rotate = l.rotation ? ` rotate(${l.rotation} ${l.w / 2} ${l.h / 2})` : '';
        preview.setAttribute('transform', `translate(${l.x} ${l.y})` + rotate);
      } else if (!b.resizeFrame) b.resizeFrame = requestAnimationFrame(flushResize);
    } else {
      if (!drawDragPreview()) return;
      if (duplicate) translations = getTranslations();
    }
  };
  b.onpointerup = () => {
    cancelHold();
    if (b.resizeFrame) flushResize();
    hitDrag = null;
    b.onpointermove = null;
    b.onpointerup = null;
    b.onpointercancel = null;
    if (b.hasPointerCapture(e.pointerId)) b.releasePointerCapture(e.pointerId);
    clearLines();
    endMeasure();
    const dbl = !turn && !resize && !moved && lastId === l.id && performance.now() - lastHit < 420;
    lastId = moved || dbl ? '' : l.id;
    lastHit = performance.now();
    if (moved && duplicate)
      commitCopies(items, items[0].x - start[0].x, items[0].y - start[0].y);
    else if (moved)
      changeLayer(
        (_, scene) => {
          scene.layers = s.layers;
        },
        !resize && !turn ? 'move' : 'geometry',
      );
    else if (setKey && !dbl) toggleAlignmentKey(l.id);
    else if (drill && !dbl) {
      selection = new Set(peers);
      panel();
      hit();
    } else if (drill) pick(l.id);
    else if (dbl && l.kind === 'image') openPhotoTools();
    else if ((dbl || (reselect && !turn && !resize)) && ['text', 'button'].includes(l.kind))
      beginInline(l.id, e.pointerType !== 'touch' ? { clientX: e.clientX, clientY: e.clientY, word: dbl } : undefined);
    else pick(l.id, dbl);
  };
  b.onpointercancel = cancelDrag;
}
function saveGuide(axis) {
  const max = axis === 'x' ? 1080 : SIZES[size],
    value = Number($('guideValue').value);
  if (doc.guides?.[key()]?.[axis]?.length >= 1000) return toast('Clear guides before adding more.');
  if (!Number.isFinite(value) || value < 0 || value > max)
    return toast('Enter a value between 0 and ' + max + ' px.');
  edit(() => {
    const lines = ((doc.guides ??= {})[key()] ??= { x: [], y: [] });
    if (!lines[axis].includes(value)) lines[axis].push(value);
  });
}
let altDuplicate = false;
try { altDuplicate = localStorage.getItem('lukis-alt-duplicate') === '1'; } catch {}
function manageGuides() {
  const lines = doc.guides?.[key()] || { x: [], y: [] };
  dialog(
    'Alignment guides',
    '<p>' + uxText('Drag near guides or objects to snap. Matching gaps show paired distances. Guides never export.',
      'Seret dekat garis panduan atau objek untuk melekap. Jarak yang sama ditunjukkan berpasangan. Garis panduan tidak dieksport.') + '</p>' +
      '<p>' + uxText('Start dragging, then hold Alt to move freely. Ctrl/⌘ + D duplicates the selection.',
        'Mula menyeret, kemudian tahan Alt untuk bergerak bebas. Ctrl/⌘ + D menggandakan pilihan.') + '</p>' +
      '<label class="st-check" style="min-height:44px"><input type="checkbox" id="altDuplicate"' +
      (altDuplicate ? ' checked' : '') + '>' + uxText('Duplicate when I start dragging with Alt', 'Gandakan apabila saya mula menyeret dengan Alt') + '</label>' +
      opts(
        'guideAxis',
        'Direction',
        [
          ['x', 'Vertical'],
          ['y', 'Horizontal'],
        ],
        'x',
      ) +
      field('guideValue', 'Position in pixels', 540, 'number') +
      button('putGuide', 'Add guide', 'plus', 'primary') +
      button('wipeGuides', 'Clear guides (' + (lines.x.length + lines.y.length) + ')', 'trash'),
  );
  $('altDuplicate').onchange = e => {
    altDuplicate = e.target.checked;
    try { localStorage.setItem('lukis-alt-duplicate', altDuplicate ? '1' : '0'); } catch {}
  };
  act('putGuide', () => {
    saveGuide($('guideAxis').value);
    closeDialog();
  });
  act('wipeGuides', () => {
    edit(() => {
      if (doc.guides) delete doc.guides[key()];
    });
    closeDialog();
  });
}
const clipboardSessions = new WeakMap();
function copyLayers() {
  clip = structuredClone(design().layers.filter((l) => selection.has(l.id)));
  clipboardSessions.set(clip, projectSession());
  if (clip.length) toast(clip.length + ' copied');
}
function pasteLayers() {
  if (!clip.length || !copiesFit(design(), clip.length)) return;
  const provenance = { sameProject: clipboardSessions.get(clip) === projectSession() };
  changeLayer((_, s) => {
    selection.clear();
    for (const l of clip) {
      selected = uid();
      selection.add(selected);
      s.layers.push(brandKit.pasted(l, {
        ...structuredClone(l),
        id: selected,
        x: l.x + 20,
        y: l.layerGroup ? l.y + 20 : clamp(l.y + 20, 0, SIZES[size] - 24),
      }, provenance));
    }
    tab = 'design';
  });
}
function toggleSelectedHidden() {
  changeLayer((a, s) => {
    const hide = !a.hidden;
    s.layers.filter((l) => selection.has(l.id)).forEach((l) => (l.hidden = hide));
  });
}
function shortcuts(e) {
  if ($('modal').open) return;
  if (document.body.dataset.mode === 'site' &&
      !((e.ctrlKey || e.metaKey) && ['s','z','y'].includes(e.key.toLowerCase()))) return;
  if (e.target.matches('input,textarea,select,[role=combobox]')) {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      e.target.blur();
      if (!$('modal').open) $('save').click();
    }
    return;
  }
  const k = e.key.toLowerCase(),
    mod = e.metaKey || e.ctrlKey;
  let action;
  // On macOS Option + K can produce a dead key instead of the letter K.
  // Use the physical bracket keys when Option changes the character on a Mac.
  const bracket =
    k === ']' ? 1 : k === '[' ? -1 : e.code === 'BracketRight' ? 1 : e.code === 'BracketLeft' ? -1 : 0;
  // Whole artboards, while they and no layers are selected (boards.js).
  const boards = boardShortcut(e, k, mod);
  // Option changes the character on Mac. Never fall through to layer paste.
  if (mod && e.altKey && (e.code === 'KeyC' || k === 'c')) action = copyStyle;
  else if (mod && e.altKey && (e.code === 'KeyV' || k === 'v')) action = pasteStyle;
  else if (boards) action = boards;
  else if (mod && e.shiftKey && !e.altKey && (e.code === 'KeyL' || k === 'l')) action = toggleLockShortcut;
  else if (mod && e.altKey && (e.code === 'KeyK' || k === 'k')) action = componentsDialog;
  else if (k === 'contextmenu' || (e.shiftKey && !mod && k === 'f10')) action = openSelectionMenu;
  else if (mod && bracket) {
    if (selection.size)
      action = () =>
        arrangeSelection(e.altKey ? (bracket > 0 ? 'front' : 'back') : bracket > 0 ? 'up' : 'down');
  } else if (mod) {
    action = {
      k: commandMenu,
      g: e.shiftKey ? ungroupLayers : groupLayers,
      z: () => historyStep(...(e.shiftKey ? [redo, undo] : [undo, redo])),
      y: () => historyStep(redo, undo),
      s: () => $('save').click(),
      c: copyLayers,
      x: cutLayers,
      v: pasteLayers,
      d: duplicateSelection,
      a: selectAllLayers,
    }[k];
  } else if (e.code === 'Space' && !e.target.matches('button:focus-visible')) {
    cam.space = true;
    tool(cam.mode);
    e.preventDefault();
    return;
  } else if (e.shiftKey && e.code === 'Digit1') action = overview;
  else if (e.shiftKey && k === 'a') action = autoLayoutDialog;
  else if (e.shiftKey && k === 'f') action = toggleFocus;
  else if (k === 'enter' && selected && selection.size === 1 && e.target === document.body)
    action = editCurrent;
  else if (k === 'escape')
    action = () => {
      if (hitDrag) {
        cancelDrag();
        return;
      }
      if (!$('viewMenu').hidden) {
        hideViews(true);
        return;
      }
      if (main.classList.contains('focusOnly')) {
        toggleFocus();
        return;
      }
      side();
      cancelDrag();
      pick();
      tool('select');
    };
  else if (selected && ['delete', 'backspace'].includes(k)) action = removeLayer;
  else if (selected && k.startsWith('arrow')) {
    const delta = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[
      k
    ];
    action = () =>
      changeLayer(
        (_, s) =>
          s.layers
            .filter((l) => selection.has(l.id))
            .forEach((a) => {
              a.x += delta[0] * (e.shiftKey ? 10 : 1);
              a.y += delta[1] * (e.shiftKey ? 10 : 1);
            }),
        'move',
      );
  } else
    action = {
      0: centerBoard,
      '+': () => zoomAt(1.25),
      '=': () => zoomAt(1.25),
      '-': () => zoomAt(0.8),
      h: () => tool('pan'),
      s: () => $('snap').click(),
      v: () => $('select').click(),
      r: () => insert('rect'),
      o: () => insert('ellipse'),
      t: () => insert('text'),
      '?': help,
      p: () => previewDesign(),
      '/': commandMenu,
    }[k];
  if (action) {
    e.preventDefault();
    action();
  }
}
function help() {
  const tr = (en, ms) => uiLanguage === 'ms' ? ms : en;
  const mod = macKeys ? '⌘' : 'Ctrl', alt = macKeys ? '⌥' : 'Alt';
  const click = tr('click', 'klik');
  const groups = [
    [tr('Select', 'Pilih'), [
      ['Shift + ' + click, 'Select multiple objects', 'Pilih beberapa objek'],
      [mod + ' + ' + click, 'Cycle overlapping layers', 'Pilih lapisan bertindih satu demi satu'],
      [tr('Double-click a group', 'Klik dua kali pada kumpulan'), 'Select one layer', 'Pilih satu lapisan'],
      [tr('Drag', 'Seret'), 'Select from empty page space', 'Pilih dari ruang kosong halaman'],
      [tr('Click title', 'Klik tajuk'), 'Select a whole page', 'Pilih seluruh halaman'],
      ['Shift + ' + tr('drag', 'seret'), 'Select pages from outside them', 'Pilih halaman dari luar halaman'],
      ['Delete', 'Delete selected pages', 'Padam halaman yang dipilih'],
    ]],
    [tr('Edit', 'Sunting'), [
      [mod + ' + X / C / V', 'Cut / copy / paste', 'Potong / salin / tampal'],
      [tr('Double-click', 'Klik dua kali'), 'Edit text', 'Sunting teks'],
      [alt + ' + ' + tr('drag', 'seret'), ...(altDuplicate
        ? ['Drag a copy', 'Seret salinan']
        : ['Move freely', 'Gerakkan secara bebas'])],
      ...(desktopTools.matches ? [
        [mod + ' + D', 'Duplicate at the same offset', 'Gandakan dengan jarak dan arah yang sama'],
        [alt, 'Measure gaps. Press after starting a drag to move freely.', 'Ukur jarak. Tekan selepas mula menyeret untuk bergerak bebas.'],
        [click, 'Click a selected layer again to keep it in place', 'Klik semula lapisan yang dipilih supaya tidak bergerak'],
      ] : [
        [mod + ' + D', 'Duplicate selection', 'Gandakan pilihan'],
        [alt, 'Suspend snapping', 'Hentikan lekapan sementara'],
      ]),
      [tr('Right-click', 'Klik kanan') + (macKeys ? ' / Control + ' + click : '') + ' / Shift + F10', 'Layer actions', 'Tindakan lapisan'],
      ['Shift + ' + tr('rotate', 'putar'), 'Rotate in 15° steps', 'Putar dalam langkah 15°'],
      [mod + ' + Shift + L', 'Lock or unlock. Click a locked layer to find it.', 'Kunci atau buka kunci. Klik lapisan berkunci untuk mencarinya.'],
    ]],
    [tr('Arrange', 'Susun'), [
      ['← ↑ → ↓', 'Move 1 px, or 10 px with Shift', 'Gerakkan 1 px atau 10 px dengan Shift'],
      [mod + ' + ] / [', 'Bring forward / send backward', 'Bawa ke hadapan / hantar ke belakang'],
      [mod + ' + ' + alt + ' + ] / [', 'Bring to front / send to back', 'Bawa ke paling depan / hantar ke paling belakang'],
      [mod + ' + G', 'Group layers', 'Kumpulkan lapisan'],
      [mod + ' + Shift + G', 'Ungroup', 'Leraikan kumpulan'],
      ['Shift + A', 'Auto Layout', 'Susun atur automatik'],
    ]],
    [tr('View', 'Paparan'), [
      ['Shift + F', 'Toggle panels', 'Tunjukkan atau sembunyikan panel'],
      ['P', 'Preview', 'Pratonton'],
      ['H / V', 'Pan / select', 'Gerakkan paparan / pilih'],
      ['0 / Shift + 1', 'Fit active page / fit all', 'Muatkan halaman aktif / semua halaman'],
      [tr('Drag', 'Seret'), 'Pan outside a page', 'Gerakkan paparan di luar halaman'],
      [tr('Drag title', 'Seret tajuk'), 'Move a page', 'Pindahkan halaman'],
      [tr('Double-click', 'Klik dua kali'), 'Open a page in the overview', 'Buka halaman dalam paparan semua'],
    ]],
    [tr('Tools', 'Alat'), [
      [mod + ' + K', 'Quick actions', 'Tindakan pantas'],
      ['S', 'Toggle snapping', 'Hidupkan atau matikan lekapan'],
      [mod + ' + ' + alt + ' + K', 'Components', 'Komponen'],
      ['T, R, O', 'Text, rectangle, ellipse', 'Teks, segi empat tepat, elips'],
    ]],
  ];
  const filter = tr('Filter shortcuts', 'Tapis pintasan');
  const render = ([title, rows]) => '<section><h3>' + title + '</h3>' + rows.map(([keys, en, ms]) => {
    const caps = keys.split(/( \+ | \/ |, | (?=[↑→↓]))/).map((key, i) =>
      i % 2 ? key : '<kbd>' + key + '</kbd>',
    ).join('');
    return '<div class="shortcutRow"><span>' + tr(en, ms) + '</span><span>' + caps + '</span></div>';
  }).join('') + '</section>';
  dialog(
    tr('Canvas shortcuts', 'Pintasan kanvas'),
    '<input id="shortcutFilter" type="search" aria-label="' + filter + '" placeholder="' + filter + '">' +
    '<div id="shortcutGroups"><div>' + groups.slice(0, 2).map(render).join('') + '</div><div>' +
    groups.slice(2).map(render).join('') + '</div></div><div id="shortcutEmpty" class="srOnly" role="status"></div>',
  );
  const input = $('shortcutFilter');
  const normalize = (key) => key.toLowerCase().trim().replace(/\s*\+\s*/g, '+')
    .replace(/\b(cmd|command)\b/g, '⌘').replace(/\b(option|opt)\b/g, '⌥').replace(/\bcontrol\b/g, 'ctrl');
  const combination = (key) => key.split('+').sort().join('+');
  const index = [...$('shortcutGroups').querySelectorAll('.shortcutRow')].map(row => {
    const value = normalize(row.closest('section').firstChild.textContent + ' ' + row.textContent);
    // A compact label like Ctrl + X / C / V shares its modifiers across alternatives.
    const keys = normalize(row.lastChild.textContent).split(' / ');
    const prefix = keys[0].slice(0, keys[0].lastIndexOf('+') + 1);
    return { row, value, chords: keys.map(key => combination(key.includes('+') ? key : prefix + key)) };
  });
  input.oninput = () => {
    const query = normalize(input.value);
    const words = query.split(/[\s+]+/).filter(Boolean);
    const chord = query.includes('+') && !query.endsWith('+') ? combination(query) : '';
    let count = 0;
    for (const { row, value, chords } of index) {
      row.hidden = chord ? !chords.includes(chord) : !words.every(word => value.includes(word));
      if (!row.hidden) count++;
    }
    const list = $('shortcutGroups');
    for (const section of list.querySelectorAll('section')) {
      section.hidden = !section.querySelector('.shortcutRow:not([hidden])');
    }
    for (const column of list.children) column.hidden = !column.querySelector('section:not([hidden])');
    list.hidden = !count;
    const status = $('shortcutEmpty');
    status.classList.toggle('srOnly', !!count);
    status.textContent = count ? tr(count === 1 ? '1 shortcut' : `${count} shortcuts`, `${count} pintasan`)
      : tr('No matching shortcuts', 'Tiada pintasan yang sepadan');
  };
  if (desktopTools.matches) input.focus();
}

// Project pointer displacement onto the object's local axes and hold the opposite corner fixed.
function resizeCorner(l, orig, corner, dx, dy, ev, references) {
  const theta = ((orig.rotation || 0) * Math.PI) / 180,
    cos = Math.cos(theta),
    sin = Math.sin(theta);
  const sx = corner.endsWith('e') ? 1 : -1,
    sy = corner.startsWith('s') ? 1 : -1;
  const lock = ev.shiftKey || ['image', 'icon', 'art', 'vector'].includes(l.kind);
  let dw = sx * (dx * cos + dy * sin),
    dh = sy * (dy * cos - dx * sin);
  if (lock) {
    const k = clamp(
      (dw * orig.w + dh * orig.h) / (orig.w ** 2 + orig.h ** 2) + 1,
      8 / Math.min(orig.w, orig.h),
      4320 / Math.max(orig.w, orig.h),
    );
    dw = orig.w * (k - 1);
    dh = orig.h * (k - 1);
  }
  const place = () => {
    l.w = clamp(orig.w + dw, 8, 4320);
    l.h = clamp(orig.h + dh, 8, 4320);
    const ax = (l.w - orig.w) / 2,
      ay = (l.h - orig.h) / 2;
    l.x = orig.x - ax + cos * sx * ax - sin * sy * ay;
    l.y = orig.y - ay + cos * sy * ay + sin * sx * ax;
  };
  place();
  const d = guides([l], references, ev.altKey || !!theta, corner);
  if (lock) {
    if (d.x) {
      dw += d.x * sx;
      dh = (dw * orig.h) / orig.w;
    } else if (d.y) {
      dh += d.y * sy;
      dw = (dh * orig.w) / orig.h;
    }
  } else {
    dw += d.x * sx;
    dh += d.y * sy;
  }
  place();
}
function measureAt(e, value, r = $('desk').getBoundingClientRect()) {
  const m = $('measure');
  m.hidden = false;
  if (m.firstChild) m.firstChild.data = value;
  else m.textContent = value;
  // A percentage translation uses the label's own width. Let CSS keep it
  // on the desk without forcing synchronous layout on every pointer move.
  const x = e.clientX - r.left + 15,
    y = clamp(e.clientY - r.top + 18, 4, r.height - 40);
  m.style.transform = `translate(clamp(4px, ${x}px, ${r.width - 6}px - 100%), ${y}px)`;
}
function endMeasure() {
  $('measure').hidden = true;
  $('measure').classList.remove('snapTick');
  view.classList.remove('moving');
}
