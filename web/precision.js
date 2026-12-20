// A gap only makes sense inside one row or column. Project the rotated bounds
// onto the drag axis and retain the overlap on the other axis for the ruler.
function gapAxis(box, axis) {
  const horizontal = axis === 'x';
  const start = horizontal ? box.x : box.y,
    near = horizontal ? box.y : box.x;
  return {
    start,
    end: start + (horizontal ? box.w : box.h),
    near,
    far: near + (horizontal ? box.h : box.w),
  };
}

// Precompute fixed geometry once per drag. The pointer loop only projects
// the moving selection and scans the two arrays for each axis.
function guideReferences(rest) {
  const fixed = rest.map(bounds),
    references = {};
  for (const axis of ['x', 'y']) {
    const max = axis === 'x' ? 1080 : SIZES[size];
    const objects = fixed.map((box) => gapAxis(box, axis));
    const points = [0, max / 2, max];
    for (const { start, end } of objects) points.push(start, (start + end) / 2, end);
    points.push(...(doc.guides?.[key()]?.[axis] || []));
    references[axis] = { objects, points };
  }
  return references;
}

function gapPlan(moving, objects, axis, tolerance) {
  const item = gapAxis(moving, axis);
  function neighbor(from, side) {
    let closest = null,
      distance = Infinity;
    for (const b of objects) {
      if (Math.min(b.far, item.far, from.far) <= Math.max(b.near, item.near, from.near)) continue;
      const d = side < 0 ? from.start - b.end : b.start - from.end;
      if (d >= 0 && d < distance) {
        distance = d;
        closest = b;
      }
    }
    return closest;
  }
  const left = neighbor(item, -1),
    right = neighbor(item, 1);
  let match = null;
  // Insert between two objects, or continue a rhythm beyond either end.
  function consider(a, b, c, delta) {
    if (
      Math.abs(delta) >= tolerance ||
      (left && item.start + delta < left.end) ||
      (right && item.end + delta > right.start)
    )
      return;
    const near = Math.max(a.near, b.near, c.near),
      far = Math.min(a.far, b.far, c.far);
    if (far <= near) return;
    match = { a, b, c, delta };
    tolerance = Math.abs(delta);
  }
  if (left && right)
    consider(left, item, right, (right.start - item.end - (item.start - left.end)) / 2);
  if (left) {
    const first = neighbor(left, -1);
    if (first) consider(first, left, item, left.start - first.end - (item.start - left.end));
  }
  if (right) {
    const last = neighbor(right, 1);
    if (last) consider(item, right, last, right.start - item.end - (last.start - right.end));
  }
  return { item, left, right, match };
}

function distanceMark(axis, start, gap, cross, equal = false) {
  const x = axis === 'x', el = document.createElement('div');
  el.className = 'gapMeasure ' + (x ? 'across' : 'down') + (equal ? ' equalGap' : '');
  el.style.left = (x ? start : cross) / 10.8 + '%';
  el.style.top = ((x ? cross : start) * 100) / SIZES[size] + '%';
  el.style[x ? 'width' : 'height'] = (gap * 100) / (x ? 1080 : SIZES[size]) + '%';
  const value = document.createElement('span');
  value.textContent = Math.round(gap * 10) / 10 + ' px';
  el.append(value);
  $('guides').append(el);
  return el;
}

function showDistances(axis, plan, shift) {
  const { item, left, right, match } = plan;
  const other = axis === 'x' ? 'y' : 'x';
  item.start += shift[axis];
  item.end += shift[axis];
  item.near += shift[other];
  item.far += shift[other];
  const desktop = desktopTools.matches;
  let first;
  function mark(a, b, cross, equal) {
    const gap = b.start - a.end;
    if (gap <= 0 || (!equal && (gap * cam.z < 9 || (!desktop && gap * cam.z > 128)))) return;
    const el = distanceMark(axis, a.end, gap, cross, equal);
    if (!desktop) return;
    // Reserve label space without a synchronous layout read on each pointer move.
    const mid = a.end + gap / 2;
    if (first && (mid - first.mid) * cam.z < (axis === 'x' ? 76 : 20)) {
      const flip = axis === 'x' ? cross < first.cross : cross > first.cross;
      (flip ? first.el : el).classList.add('oppositeGap');
    }
    first = { mid, cross, el };
  }
  if (match && Math.abs(match.delta - shift[axis]) < 0.001) {
    const { a, b, c } = match;
    const near = Math.max(a.near, b.near, c.near),
      far = Math.min(a.far, b.far, c.far);
    if (far <= near) return;
    mark(a, b, (near + far) / 2, true);
    mark(b, c, (near + far) / 2, true);
  } else {
    const before = left && (!right || item.start - left.end < right.start - item.end);
    if (left && (desktop || before)) adjacent(left, item);
    if (right && (desktop || !before)) adjacent(item, right);
  }
  function adjacent(a, b) {
    const near = Math.max(a.near, b.near), far = Math.min(a.far, b.far);
    if (far > near) mark(a, b, (near + far) / 2, false);
  }
}

const desktopTools = matchMedia('(min-width: 900px)');
desktopTools.addEventListener('change', () => {
  if (tab === 'design' && selection.size) panel();
});
(() => {
  let pointer, target, frame, focus;
  function clear() {
    cancelAnimationFrame(frame);
    frame = 0;
    focus?.removeAttribute('aria-description');
    focus = null;
    if (target) $('guides').querySelectorAll('.hoverMeasure').forEach((el) => el.remove());
    target = null;
  }
  function measure(node) {
    if ((!pointer && !node) || !desktopTools.matches || !selection.size || hitDrag || pull || cam.space ||
        cam.mode === 'pan' || $('modal').open) return clear();
    const other = node ? design().layers.find((l) => l.id === node.dataset.id && !selection.has(l.id))
      : layersAt(pointer.clientX, pointer.clientY).find((l) => !selection.has(l.id));
    if (other && other.id === target && focus === node && $('guides').querySelector('.hoverMeasure')) return;
    clear();
    if (!other) return;
    const layers = design().layers.filter((l) => selection.has(l.id) && !l.hidden);
    if (!layers.length) return;
    target = other.id;
    focus = node;
    const distances = [];
    const outline = document.createElement('div');
    outline.className = 'hoverMeasure measureTarget';
    position(outline, other);
    $('guides').append(outline);
    const [x, , right] = span(layers, 'x'), [y, , bottom] = span(layers, 'y');
    for (const axis of ['x', 'y']) {
      const a = gapAxis({ x, y, w: right - x, h: bottom - y }, axis);
      const b = gapAxis(bounds(other), axis);
      const near = Math.max(a.near, b.near), far = Math.min(a.far, b.far);
      const cross = near <= far ? (near + far) / 2 : axis === 'x' ? clamp(b.near, a.near, a.far) : clamp(a.near, b.near, b.far);
      const line = (p, q) => {
        if (Math.abs(p - q) < 0.05) return;
        const mark = distanceMark(axis, Math.min(p, q), Math.abs(p - q), cross);
        mark.classList.add('hoverMeasure');
        distances.push((axis === 'x' ? (uiLanguage === 'ms' ? 'Mendatar' : 'Horizontal') :
          (uiLanguage === 'ms' ? 'Menegak' : 'Vertical')) + ': ' + mark.textContent);
      };
      if (a.end <= b.start) line(a.end, b.start);
      else if (b.end <= a.start) line(b.end, a.start);
      else if (near < far) {
        line(a.start, b.start);
        line(a.end, b.end);
      }
    }
    const description = distances.join(', ') || (uiLanguage === 'ms' ? 'Tiada jarak' : 'No gap');
    node?.setAttribute('aria-description', description);
    outline.setAttribute('role', 'status');
    outline.setAttribute('aria-label', label(other) + '. ' + description);
  }
  holder.addEventListener('pointermove', (e) => {
    pointer = e.buttons || e.pointerType === 'touch' ? null : e;
    if (!e.altKey || !pointer) return clear();
    if (!frame) frame = requestAnimationFrame(() => {
      frame = 0;
      measure();
    });
  });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Alt' && !e.repeat) measure(e.target.closest('#hit .target'));
    else if (!e.repeat) clear();
  });
  window.addEventListener('keyup', (e) => { if (!e.altKey) clear(); });
  function reset() {
    pointer = null;
    clear();
  }
  holder.addEventListener('pointerleave', reset);
  holder.addEventListener('focusout', reset);
  for (const event of ['pointerdown', 'pointercancel', 'blur', 'resize', 'wheel'])
    window.addEventListener(event, reset, true);
})();

// Selected handles sit above the art. Traverse the real scene order, rotating
// the pointer into each layer's local space instead of relying on DOM z-index.
function selectBehind(event) {
  const rect = holder.getBoundingClientRect();
  const x = ((event.clientX - rect.left) * 1080) / rect.width;
  const y = ((event.clientY - rect.top) * SIZES[size]) / rect.height;
  const stack = hitStack(design().layers, x, y);
  if (!stack.length) return;
  const current = Math.max(
    0,
    stack.findIndex((l) => l.id === selected),
  );
  pick(stack[(current + 1) % stack.length].id);
}

function fontAxis(font) {
  return Object.hasOwn(faceAxes, font) ? faceAxes[font] : null;
}
function setTypeface(layer, font) {
  const axis = fontAxis(font);
  layer.font = font;
  if (!axis) layer.weight = layer.weight >= 600 ? 700 : 400;
  else if (layer.weight) layer.weight = clamp(layer.weight, axis[0], axis[1]);
}

// The preview is a private copy of the active SVG. Only the chosen layer is
// rendered on each input. The rest of the board, including photos, stays put.
function fontDialog() {
  const original = layer(),
    page = key(),
    scene = design();
  if (
    selection.size !== 1 ||
    !original ||
    original.locked ||
    original.hidden ||
    !['text', 'button'].includes(original.kind)
  )
    return toast('Select one visible text layer first.');
  const style = {
    font: original.font,
    weight: original.weight || 0,
    px: original.px,
    tracking: original.tracking || 0,
    leading: original.leading || 0,
  };
  const choices = typefaces
    .map(
      ([id, name]) =>
        '<button type="button" data-face="' +
        id +
        '" role="radio" aria-label="' +
        name +
        '"><span>' +
        name +
        '</span><span class="sampleFace" aria-hidden="true"></span>' +
        icon('check') +
        '</button>',
    )
    .join('');
  dialog(
    'Preview fonts',
    '<div id="fontStudio"><div class="facePreview" aria-hidden="true"></div>' +
      '<div class="faceOptions" role="radiogroup" aria-label="Typeface">' +
      choices +
      '</div>' +
      '<div class="faceControls"><div class="faceAxis"></div>' +
      '<div class="faceDetails">' +
      numeric('faceSize', 'Max size (px)', style.px, 1) +
      numeric('faceTracking', 'Tracking (px)', style.tracking, 0.1) +
      numeric('faceLeading', 'Line height', style.leading || '', 0.01).replace(
        'type="number"',
        'type="number" placeholder="Auto"',
      ) +
      '</div></div>' +
      '<div class="faceFooter"><p id="faceNote" role="status"></p>' +
      button('faceCancel', 'Cancel') +
      button('faceApply', 'Apply type', 'check', 'primary') +
      '</div></div>',
  );
  const box = $('fontStudio'),
    faces = [...box.querySelectorAll('[data-face]')];
  const stage = box.querySelector('.facePreview').attachShadow({ mode: 'open' });
  const svg = $('poster').firstElementChild.cloneNode(true);
  svg.style.cssText = 'width:100%;height:100%;display:block';
  stage.append(svg);
  let group = svg.querySelector('[data-layer="' + CSS.escape(original.id) + '"]');
  const temp = document.createElement('template');
  function renderDraft(l) {
    temp.innerHTML = render({ ...scene, dither: undefined, layers: [l] });
    return temp.content.querySelector('[data-layer]');
  }
  const sample = [...original.text.trim().replace(/\s+/g, ' ')].slice(0, 12).join('') || 'Aa';
  for (const button of faces) {
    const slot = button.querySelector('.sampleFace');
    try {
      const example = {
        ...original,
        kind: 'text',
        x: 0,
        y: 0,
        w: 1080,
        h: 280,
        rotation: 0,
        opacity: 100,
        text: sample,
        px: 155,
        align: 'left',
        leading: 0,
        tracking: 0,
      };
      setTypeface(example, button.dataset.face);
      const row = renderDraft(example);
      row.removeAttribute('data-layer');
      for (const el of [row, ...row.querySelectorAll('[fill]')])
        el.setAttribute('fill', 'currentColor');
      for (const el of row.querySelectorAll('[stroke]')) el.setAttribute('stroke', 'currentColor');
      slot.innerHTML = '<svg viewBox="0 0 1080 280" preserveAspectRatio="xMinYMid meet"></svg>';
      slot.firstChild.append(row);
    } catch {
      slot.textContent = 'Unavailable';
    }
  }
  const fields = [
    ['faceSize', 'px', 12, 1600, 'Size'],
    ['faceTracking', 'tracking', -200, 500, 'Tracking'],
    ['faceLeading', 'leading', 0.4, 5, 'Line height'],
  ];
  for (const [id, , min, max] of fields) {
    const input = $(id);
    input.min = min;
    input.max = max;
    input.oninput = () => preview();
  }
  function preview(font = style.font) {
    const draft = { ...style };
    if (font !== draft.font) setTypeface(draft, font);
    const note = $('faceNote'),
      apply = $('faceApply');
    apply.disabled = true;
    try {
      for (const [id, prop, min, max, label] of fields) {
        const input = $(id);
        if (prop === 'leading' && !input.value && !input.validity.badInput) draft[prop] = 0;
        else {
          const value = input.valueAsNumber;
          if (!Number.isFinite(value) || value < min || value > max)
            throw Error(label + ' must be ' + min + ' to ' + max + '.');
          draft[prop] = value;
        }
      }
      const next = renderDraft({ ...original, ...draft });
      group.replaceWith(next);
      group = next;
      note.className = '';
      note.textContent =
        temp.content.firstElementChild.dataset.overflow === 'true'
          ? 'Check the text fit and page edges.'
          : typefaces.find(([id]) => id === font)[1] + (font === style.font ? '' : ' · Preview');
      apply.disabled = false;
      return draft;
    } catch (err) {
      note.className = 'danger';
      note.textContent = err.message;
    }
  }
  function showWeights() {
    const holder = box.querySelector('.faceAxis'),
      axis = fontAxis(style.font);
    if (!axis) {
      holder.innerHTML = opts(
        'faceWeight',
        'Weight',
        [
          ['400', 'Regular'],
          ['700', 'Bold'],
        ],
        style.weight > 600 ? '700' : '400',
      );
      on('faceWeight', (v) => {
        style.weight = Number(v);
        preview();
      });
      return;
    }
    const [min, max, base] = axis;
    holder.innerHTML =
      '<label for="faceWeight">Weight</label>' +
      '<input id="faceWeight" type="range" step="1" min="' +
      min +
      '" max="' +
      max +
      '" value="' +
      (style.weight || base) +
      '"><output for="faceWeight" id="faceValue"></output>' +
      '<button id="faceAuto" type="button" aria-label="Use automatic font weight">Auto</button>';
    function update() {
      $('faceWeight').value = style.weight || base;
      $('faceValue').textContent = $('faceWeight').value;
      $('faceAuto').setAttribute('aria-pressed', String(!style.weight));
    }
    update();
    $('faceWeight').oninput = (e) => {
      style.weight = Number(e.target.value);
      update();
      preview();
    };
    act('faceAuto', () => {
      style.weight = 0;
      update();
      preview();
    });
  }
  function choose(button) {
    for (const item of faces) {
      item.setAttribute('aria-checked', String(item === button));
      item.tabIndex = item === button ? 0 : -1;
    }
    if (button.dataset.face !== style.font) setTypeface(style, button.dataset.face);
    showWeights();
    preview();
  }
  const list = box.querySelector('.faceOptions');
  let pointer = null,
    hovered = null;
  function hover(button) {
    if (button === hovered) return;
    hovered = button;
    preview(button ? button.dataset.face : style.font);
  }
  faces.forEach((button, i) => {
    button.onpointermove = (e) => {
      if (e.pointerType !== 'mouse') return;
      pointer = [e.clientX, e.clientY];
      hover(button);
    };
    button.onclick = () => choose(button);
    button.onkeydown = (e) => {
      const direction = { ArrowDown: 1, ArrowUp: -1, ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (!direction) return;
      e.preventDefault();
      pointer = hovered = null;
      const next = faces[(i + direction + faces.length) % faces.length];
      choose(next);
      next.focus();
    };
  });
  // The list scrolls. A wheel scroll moves faces under a still pointer, so
  // preview the one that arrives there.
  list.onscroll = () => {
    if (!pointer) return;
    const button = document.elementFromPoint(...pointer)?.closest('[data-face]');
    if (button && list.contains(button)) hover(button);
  };
  list.onpointerleave = () => {
    pointer = null;
    hover(null);
  };
  act('faceCancel', closeDialog);
  act('faceApply', () => {
    const draft = preview();
    if (!draft) return;
    closeDialog();
    if (key() !== page || selected !== original.id || !sameValues(original, layer()))
      return toast('The selection changed. Preview the text again.');
    if (Object.keys(draft).some((k) => draft[k] !== (original[k] ?? 0)))
      changeLayer((a) => Object.assign(a, draft));
  });
  const current = faces.find((button) => button.dataset.face === style.font);
  choose(current);
  current.focus({ preventScroll: true });
  // Centre the current face in the list without scrolling the dialog itself.
  const offset = current.getBoundingClientRect().top - list.getBoundingClientRect().top;
  list.scrollTop += offset - (list.clientHeight - current.offsetHeight) / 2;
}
