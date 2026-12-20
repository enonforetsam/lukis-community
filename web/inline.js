// Keep the native textarea's input, clipboard, IME and undo behavior. Its visible
// counterpart is the renderer's SVG, including its font fitting and line wraps.
let inlineSession = null;

// Phones and narrow windows edit on the canvas too, with a tool bar above the
// on-screen keyboard instead of keyboard shortcuts.
const touchEdit = () => narrow() || matchMedia('(pointer: coarse)').matches;

function parkInline() {
  const s = inlineSession;
  if (!s || s.parked) return;
  s.parked = true;
  s.range = [s.input.selectionStart, s.input.selectionEnd, s.input.selectionDirection];
  s.editor.style.visibility = 'hidden';
  s.help.hidden = true;
  $('modal').addEventListener('close', () => {
    // Dialog owners may restore their trigger's focus during the same close event.
    setTimeout(() => { if (inlineSession === s) resumeInline(); }, 0);
  }, { once: true, signal: s.events.signal });
}

function resumeInline() {
  const s = inlineSession;
  if (!s?.parked || $('modal').open) return;
  if (s.key !== key() || s.id !== selected) return stopInline(false);
  s.editor.style.visibility = '';
  s.help.hidden = false;
  s.refresh();
  if (inlineSession !== s) return;
  s.input.focus({ preventScroll: true });
  s.input.setSelectionRange(...s.range);
  s.parked = false;
}

function stopInline(commit = true) {
  const s = inlineSession;
  if (!s) return;
  inlineSession = null;
  s.events.abort();
  s.editor.remove();
  s.help.remove();
  s.bar?.remove();
  s.pop?.remove();
  holder.classList.remove('editingText');
  positionActions();
  if (s.key === key() && s.id === selected) {
    const copy = $('copyText');
    const styled = commit && s.edits.length;
    if (commit && copy && s.input.value !== s.original) {
      // The inspector already knows how to propagate products and invalidate approvals.
      copy.value = s.input.value;
      copy.dispatchEvent(new Event('change', { bubbles: true }));
    } else {
      if (copy) copy.value = s.original;
      if (!styled) draw();
    }
    // Font, size, colour and alignment use the same edit as the inspector fields.
    if (styled)
      changeLayer((a) => {
        for (const edit of s.edits) edit(a);
      });
  }
  s.restore?.();
}

// Each outlined row has an origin and font scale. Within it one path per
// non-space character gives the pen positions, including any tracking.
// Convert them to UTF-16 offsets, the same units used by textarea selections.
function inlineRows(group, l, text, prefix) {
  const letters = [...text.matchAll(/\S/gu)];
  const rows = [...group.children].filter((g) => g.localName === 'g');
  if (!rows.length) {
    const h = Math.min(l.h, l.px * 0.85);
    const x = l.align === 'left' ? 0 : l.align === 'right' ? l.w : l.w / 2;
    return [{ top: (l.h - h) / 2, h, points: [{ i: 0, x }] }];
  }
  const scale = rows[0].transform.baseVal.getItem(1).matrix.a;
  const em = scale * (faceUnits[l.font] || 1000);
  const ascent = Math.max(
    em * 0.67,
    ...rows.map((g) => {
      const box = g.getBBox();
      return (box.y + box.height) * scale;
    }),
  );
  const descent = Math.max(em * 0.12, ...rows.map((g) => -g.getBBox().y * scale));
  let next = 0,
    offset = 0;
  return rows.map((row) => {
    const { e: x, f: y } = row.transform.baseVal.getItem(0).matrix;
    const points = [];
    const add = (i, x) => {
      if (i >= prefix) points.push({ i: i - prefix, x });
    };
    let edge = x;
    for (const path of row.querySelectorAll('path')) {
      const char = letters[next++];
      const pen = x + path.transform.baseVal.getItem(0).matrix.e * scale;
      // Normalize whitespace as the renderer does, while keeping every offset
      // in the input reachable using the keyboard.
      const gap = char.index - offset;
      for (let j = 0; j < gap; j++) add(offset + j, edge + ((pen - edge) * j) / gap);
      add(char.index, pen);
      const box = path.getBBox();
      edge = pen + (box.x + box.width) * scale;
      offset = char.index + char[0].length;
    }
    const end = letters[next]?.index ?? text.length;
    const newline = text.indexOf('\n', offset);
    const hardBreak = newline !== -1 && newline < end;
    const stop = hardBreak ? newline : next === letters.length ? end : end - 1;
    for (; offset <= stop; offset++) {
      add(offset, Math.min(l.w, edge));
      edge += em * 0.25;
    }
    if (!points.length) points.push({ i: 0, x: Math.min(l.w, edge) });
    const h = Math.min(l.h, ascent + descent + em * 0.06);
    return { top: clamp(y - ascent - em * 0.03, 0, l.h - h), h, points };
  });
}

function beginInline(id, clickAt) {
  if (inlineSession?.id === id) return;
  stopInline();
  let scene = design();
  let l = scene.layers.find((a) => a.id === id);
  if (!l || l.hidden || l.locked || !['text', 'button'].includes(l.kind)) return;
  const touch = touchEdit();
  // Close any sheet first, so the page and the keyboard have the screen.
  phoneToolsClose();
  if (touch && (main.classList.contains('left') || main.classList.contains('right'))) side();
  if (cam.z < 0.14) centerBoard();
  const saved = touch ? { x: cam.x, y: cam.y, z: cam.z, auto: cam.auto, id: cam.id } : null;
  pick(id);
  let copy = $('copyText');
  if (!copy) return;
  const linked =
    ['title', 'cta', 'price'].includes(id) || (id === 'restaurant-name' && !!row().restaurantKit);
  const prefix = id === 'price' ? 'RM ' : '';
  const editor = document.createElement('div');
  editor.id = 'inlineEditor';
  if (touch) editor.classList.add('touchEdit');
  position(editor, l);
  editor.innerHTML =
    '<textarea id="inlineText" spellcheck="false" wrap="off"></textarea>' +
    '<div id="inlineSelection" aria-hidden="true"></div><div id="inlineHelp" role="status"></div>';
  holder.classList.add('editingText');
  holder.append(editor);
  const input = $('inlineText'),
    highlight = $('inlineSelection'),
    help = $('inlineHelp');
  positionActions();
  // Keep the shortcut hint horizontal even on rotated text.
  const rect = bounds(l);
  holder.append(help);
  help.style.left = (l.x + l.w / 2) / 10.8 + '%';
  const bottom = ((rect.y + rect.h) / SIZES[size]) * 100;
  if (bottom < 94) help.style.top = 'calc(' + bottom + '% + 8px)';
  else help.style.bottom = 'calc(' + (100 - (rect.y / SIZES[size]) * 100) + '% + 8px)';
  input.maxLength = copy.maxLength;
  input.value = copy.value;
  input.setAttribute('aria-label', id === 'price' ? 'Price in RM' : 'Edit text on canvas');
  input.setAttribute('aria-describedby', help.id);
  input.enterKeyHint = linked ? 'done' : 'enter';
  if (prefix) input.inputMode = 'decimal';
  const keyLabel = linked ? 'Enter' : /Mac/.test(navigator.platform) ? '⌘ Enter' : 'Ctrl Enter';
  const hint = touch ? '' : keyLabel + ' to finish  ·  Esc to cancel';
  const events = new AbortController();
  const options = { signal: events.signal };
  // Style changes made from the tool bar are previewed here and applied on
  // commit, so cancelling leaves the layer as it was.
  const edits = [];
  let bar, pop, popKind, afterFocus, cur = l;
  const session = inlineSession = { id, key: key(), editor, input, help, original: copy.value, events, edits };
  let group = $('poster').querySelector('[data-layer="' + CSS.escape(id) + '"]');
  let rows = [],
    dragFrom,
    lastSelection;
  const nearest = (items, distance) => items.reduce((a, b) => (distance(a) <= distance(b) ? a : b));
  const at = (i) => nearest(rows, (r) => Math.max(0, r.points[0].i - i, i - r.points.at(-1).i));
  const point = (row, i) => nearest(row.points, (p) => Math.abs(p.i - i));
  const focus = () =>
    input.selectionDirection === 'backward' ? input.selectionStart : input.selectionEnd;
  const anchor = () =>
    input.selectionDirection === 'backward' ? input.selectionEnd : input.selectionStart;
  function showSelection() {
    const start = input.selectionStart,
      end = input.selectionEnd;
    const selectionKey = start + '/' + end + '/' + input.selectionDirection;
    if (selectionKey === lastSelection) return;
    lastSelection = selectionKey;
    highlight.replaceChildren();
    if (!rows.length) return;
    function mark(row, x, w, kind) {
      const el = document.createElement('i');
      el.className = kind;
      Object.assign(el.style, {
        left: (x / l.w) * 100 + '%',
        top: (row.top / l.h) * 100 + '%',
        width: (w / l.w) * 100 + '%',
        height: (row.h / l.h) * 100 + '%',
      });
      highlight.append(el);
    }
    if (start !== end) {
      for (const row of rows) {
        if (row.points[0].i > end || row.points.at(-1).i < start) continue;
        const x = point(row, start).x;
        mark(row, x, Math.max(0, point(row, end).x - x), 'textRange');
      }
    }
    const row = at(focus());
    mark(row, point(row, focus()).x, 0, 'textCaret');
  }
  function preview() {
    lastSelection = null;
    if (linked && /[\n\t]/.test(input.value)) {
      const cursor = input.selectionStart;
      input.value = input.value.replace(/[\n\t]/g, ' ');
      input.setSelectionRange(cursor, cursor);
    }
    copy.value = input.value;
    const text = prefix + input.value;
    let note = hint;
    try {
      // Render just this layer. Large photos on other layers stay in place.
      const tmp = document.createElement('template');
      cur = { ...l };
      for (const edit of edits) edit(cur);
      tmp.innerHTML = render({ ...scene, layers: [{ ...cur, text }] });
      const updated = tmp.content.querySelector('[data-layer]');
      group.replaceWith(updated);
      group = updated;
      editor.classList.remove('nativeDraft');
      rows = inlineRows(group, cur, text, prefix.length);
      if (tmp.content.querySelector('svg').dataset.overflow === 'true' && text.trim()) {
        note = touch ? phoneWord('Text may not fit', 'Teks mungkin tidak muat') : 'Text may not fit' + (hint ? '  ·  ' + hint : '');
      }
    } catch (e) {
      // Let the user see and correct unsupported glyphs, including IME drafts.
      rows = [];
      group.style.visibility = 'hidden';
      editor.classList.add('nativeDraft');
      note = e.message;
    }
    if (help.textContent !== note) help.textContent = note;
    showSelection();
  }
  session.refresh = () => {
    scene = design();
    l = scene.layers.find((a) => a.id === id);
    copy = $('copyText');
    group = $('poster').querySelector('[data-layer="' + CSS.escape(id) + '"]');
    if (!l || !copy || !group) return stopInline(false);
    position(editor, l);
    preview();
  };
  function select(a, b) {
    input.setSelectionRange(Math.min(a, b), Math.max(a, b), b < a ? 'backward' : 'forward');
    showSelection();
  }
  function pointer(e) {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(group.getScreenCTM().inverse());
    const row = nearest(rows, (r) => Math.abs(r.top + r.h / 2 - p.y));
    return nearest(row.points, (q) => Math.abs(q.x - p.x)).i;
  }
  let lastTap, clicks;
  function selectWord(i) {
    const word = [...input.value.matchAll(/\S+/gu)].find(
      (w) => w.index <= i && w.index + w[0].length >= i,
    );
    if (word) select(word.index, word.index + word[0].length);
  }
  input.onpointerdown = (e) => {
    if (!rows.length || e.button !== 0) return;
    e.preventDefault();
    if (document.activeElement !== input) input.focus({ preventScroll: true });
    const i = pointer(e);
    if (e.pointerType === 'touch') {
      // A second quick tap in the same place picks the word, as on a phone.
      const again =
        lastTap &&
        e.timeStamp - lastTap.t < 380 &&
        Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 28;
      lastTap = again ? null : { t: e.timeStamp, x: e.clientX, y: e.clientY };
      if (again) {
        dragFrom = undefined;
        return selectWord(i);
      }
    } else {
      const again =
        clicks &&
        e.timeStamp - clicks.t < 420 &&
        Math.hypot(e.clientX - clicks.x, e.clientY - clicks.y) < 6;
      clicks = { t: e.timeStamp, x: e.clientX, y: e.clientY, n: again ? clicks.n + 1 : 1 };
      if (clicks.n > 1 && !e.shiftKey) {
        dragFrom = undefined;
        return clicks.n === 2 ? selectWord(i) : select(0, input.value.length);
      }
    }
    dragFrom = e.shiftKey ? anchor() : i;
    input.setPointerCapture(e.pointerId);
    select(dragFrom, i);
  };
  input.onpointermove = (e) => {
    if (rows.length && input.hasPointerCapture(e.pointerId)) select(dragFrom, pointer(e));
  };
  input.ondblclick = (e) => {
    if (rows.length) selectWord(pointer(e));
  };
  input.onkeydown = (e) => {
    if (e.isComposing || e.keyCode === 229) return;
    // On touch the text tools bar takes Tab (see its keydown handler below).
    if (e.key === 'Tab' && !e.shiftKey && !session.bar) {
      e.preventDefault();
      parkInline();
      $('studioTools').focus({ preventScroll: true });
    } else if (e.key === 'Escape' || (e.key === 'Enter' && (linked || e.ctrlKey || e.metaKey))) {
      e.preventDefault();
      e.stopPropagation();
      stopInline(e.key !== 'Escape');
    } else if (
      rows.length &&
      !e.altKey &&
      !e.metaKey &&
      !e.ctrlKey &&
      ['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)
    ) {
      e.preventDefault();
      const row = at(focus());
      const other = rows[rows.indexOf(row) + (e.key === 'ArrowUp' ? -1 : 1)];
      const x = point(row, focus()).x;
      const i =
        e.key === 'Home'
          ? row.points[0].i
          : e.key === 'End'
            ? row.points.at(-1).i
            : other
              ? nearest(other.points, (p) => Math.abs(p.x - x)).i
              : e.key === 'ArrowUp'
                ? 0
                : input.value.length;
      select(e.shiftKey ? anchor() : i, i);
    }
  };
  input.oninput = preview;
  input.onkeyup = showSelection;
  const inTools = (node) => bar?.contains(node) || pop?.contains(node);
  const leave = (e) => {
    if (e.relatedTarget === input || inTools(e.relatedTarget)) return;
    if (e.relatedTarget === $('studioTools')) parkInline();
    else if (!session.parked) stopInline();
  };
  input.onblur = leave;
  document.addEventListener('focusin', (e) => {
    if (!session.parked || e.target === input || e.target === $('studioTools')) return;
    if ($('modal').contains(e.target) && ($('studioList') || $('brandOnce'))) return;
    stopInline();
  }, options);
  $('studioTools').addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !session.parked || $('modal').open) return;
    e.preventDefault();
    e.stopPropagation();
    resumeInline();
  }, options);
  input.addEventListener('selectionchange', showSelection, options);
  document.addEventListener('selectionchange', showSelection, options);
  // Canvas gestures prevent native blur. Commit before they switch selection.
  document.addEventListener(
    'pointerdown',
    (e) => {
      if (inTools(e.target)) return;
      if (editor.contains(e.target)) {
        if (session.parked) resumeInline();
        return;
      }
      if (e.target.closest('#studioTools')) return parkInline();
      if (session.parked && $('modal').contains(e.target) && ($('studioList') || $('brandOnce'))) return;
      const target = e.target.closest('#hit .target');
      stopInline();
      if ($('modal').open) {
        e.stopPropagation();
        e.preventDefault();
      } else if (target && !target.isConnected) {
        // Committing repaints the hit targets. Route the gesture to its replacement.
        e.stopPropagation();
        const next = [...$('hit').querySelectorAll('.target')].find(
          (b) => b.dataset.id === target.dataset.id,
        );
        if (next)
          drag(
            e,
            next,
            design().layers.find((a) => a.id === next.dataset.id),
          );
      }
    },
    { ...options, capture: true },
  );
  if (touch) {
    input.oncontextmenu = (e) => e.preventDefault();
    const tool = (id, ic, word, label) =>
      '<button type="button" id="' + id + '" aria-label="' + label + '">' + icon(ic) +
      '<span>' + word + '</span></button>';
    bar = document.createElement('div');
    bar.id = 'inlineBar';
    bar.setAttribute('role', 'toolbar');
    bar.setAttribute('aria-label', phoneWord('Text tools', 'Alat teks'));
    bar.innerHTML =
      '<div class="inlineTools">' +
      tool('inlineFont', 'text', phoneWord('Font','Fon'), phoneWord('Choose a font','Pilih fon')) +
      tool('inlineSmaller', 'minus', phoneWord('Smaller','Kecil'), phoneWord('Make text smaller','Kecilkan teks')) +
      tool('inlineBigger', 'plus', phoneWord('Bigger','Besar'), phoneWord('Make text bigger','Besarkan teks')) +
      tool('inlineColour', 'swatch', phoneWord('Colour','Warna'), phoneWord('Change colour','Tukar warna')) +
      tool('inlineAlign', 'left', phoneWord('Align','Jajar'), phoneWord('Change alignment','Tukar penjajaran')) +
      '</div><button type="button" id="inlineDone" class="primary">' + phoneWord('Done','Siap') + '</button>';
    pop = document.createElement('div');
    pop.id = 'inlinePop';
    pop.hidden = true;
    pop.setAttribute('role', 'radiogroup');
    help.classList.add('touchEdit');
    help.style.bottom = 'auto';
    document.body.append(help, bar, pop);
    inlineSession.bar = bar;
    inlineSession.pop = pop;
    const refocus = () => input.focus({ preventScroll: true });
    const buttons = [...bar.querySelectorAll('button')];
    const currentTool = () => bar.querySelector('[tabindex="0"]');
    const checked = () => pop.querySelector('[tabindex="0"]');
    function rove(button) {
      for (const b of buttons) b.tabIndex = b === button ? 0 : -1;
    }
    rove(buttons[0]);
    // The toolbar lives outside the canvas, after unrelated page controls.
    input.addEventListener('keydown', (e) => {
      if (e.key !== 'Tab' || e.shiftKey || e.isComposing) return;
      e.preventDefault();
      e.stopPropagation();
      currentTool().focus();
    });
    for (const el of [bar, pop]) {
      el.addEventListener('focusout', leave);
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        if (document.activeElement !== input) refocus();
      });
      el.addEventListener('mousedown', (e) => e.preventDefault());
      el.onkeydown = (e) => {
        e.stopPropagation();
        const radio = el === pop;
        const items = radio ? [...pop.children] : buttons;
        const index = items.indexOf(e.target);
        const step = { ArrowLeft: -1, ArrowRight: 1, ...(radio && { ArrowUp: -1, ArrowDown: 1 }) }[e.key];
        if (step || e.key === 'Home' || e.key === 'End') {
          e.preventDefault();
          const next = e.key === 'Home' ? items[0] : e.key === 'End' ? items.at(-1) :
            items[(index + step + items.length) % items.length];
          if (radio) next.click();
          else {
            if (popKind) toggle(popKind);
            rove(next);
          }
          next.focus();
        } else if (e.key === 'Escape') {
          e.preventDefault();
          if (popKind) {
            currentTool().focus();
            toggle(popKind);
          } else stopInline(false);
        } else if (e.key === 'Tab' && e.shiftKey && !radio) {
          e.preventDefault();
          refocus();
        }
      };
    }
    // Pan the page, and zoom out if needed, so the text stays above the keyboard
    // and the tools. Never zoom in, and never move text that is already in view.
    function keepVisible(toolsTop, vr) {
      const b = board();
      // An open phone sheet moves the camera itself (phone-sheet.js).
      if (!b || phoneSheet.isOpen()) return;
      const vv = window.visualViewport,
        H = view.clientHeight,
        W = view.clientWidth;
      const top = vv?.offsetTop ?? 0;
      const freeTop = Math.max(8, top - vr.top + 8),
        freeBottom = toolsTop - 8 - vr.top;
      if (freeBottom <= freeTop) return;
      const r = bounds(cur);
      const need = Math.min((freeBottom - freeTop) / (r.h * 1.2), (W - 24) / Math.max(1, r.w));
      const z = Math.min(saved.z, need);
      const cx = b.x + r.x + r.w / 2,
        cy = b.y + r.y + r.h / 2;
      const y0 = (cy - cam.y) * z + H / 2 - (r.h * z) / 2;
      const x0 = (cx - cam.x) * z + W / 2 - (r.w * z) / 2;
      let moved = z !== cam.z;
      if (moved || y0 < freeTop || y0 + r.h * z > freeBottom) {
        cam.y = cy - ((freeTop + freeBottom) / 2 - H / 2) / z;
        moved = true;
      }
      if (x0 < 8 || x0 + r.w * z > W - 8) {
        cam.x = cx;
        moved = true;
      }
      if (!moved) return;
      cam.auto = false;
      cam.z = z;
      camera();
    }
    const heights = new Map();
    function layout() {
      const barHeight = heights.get(bar);
      if (!barHeight) return;
      const vv = window.visualViewport;
      const w = vv?.width ?? innerWidth,
        h = vv?.height ?? innerHeight,
        x = vv?.offsetLeft ?? 0,
        y = vv?.offsetTop ?? 0;
      const vr = view.getBoundingClientRect();
      const visible = y + h - Math.max(y, vr.top);
      const warning = heights.get(help) ? heights.get(help) + 6 : 0;
      const barTop = y + h - barHeight;
      const toolsTop = barTop - (pop.hidden ? 0 : (heights.get(pop) || 0) + 6) - warning;
      keepVisible(toolsTop, vr);
      // With the keyboard up, the home-indicator gap is behind it.
      bar.classList.toggle('keyboard', innerHeight - h > 120);
      bar.style.left = x + 'px';
      bar.style.width = w + 'px';
      bar.style.top = barTop + 'px';
      help.style.left = x + w / 2 + 'px';
      help.style.maxWidth = w - 16 + 'px';
      if (!pop.hidden) {
        // Leave room for the selected line above even a tall list and keyboard.
        const room = Math.min(h * 0.4, visible - barHeight - warning - 92);
        // A row needs 48px plus the ring and border on both sides. Two rows share an 8px gap.
        const single = room < 114;
        const changed = single !== pop.classList.contains('singleRow');
        pop.classList.toggle('singleRow', single);
        pop.style.maxHeight = Math.max(58, room) + 'px';
        pop.style.left = x + 8 + 'px';
        pop.style.width = w - 16 + 'px';
        pop.style.top = toolsTop + warning + 'px';
        if (changed) revealChoice();
      }
      help.style.top = toolsTop + 'px';
    }
    let frame = 0;
    const later = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(layout);
    };
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) heights.set(entry.target, entry.borderBoxSize[0].blockSize);
      later();
    });
    for (const el of [bar, pop, help]) observer.observe(el, { box: 'border-box' });
    input.addEventListener('input', later, options);
    window.visualViewport?.addEventListener('resize', later, options);
    window.visualViewport?.addEventListener('scroll', later, options);
    window.addEventListener('orientationchange', later, options);
    events.signal.addEventListener('abort', () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    });
    function sync() {
      const align = $('inlineAlign');
      align.innerHTML = icon(cur.align || 'center') + '<span>' + phoneWord('Align','Jajar') + '</span>';
      for (const [id, name] of [['inlineFont', 'font'], ['inlineColour', 'colour']]) {
        $(id).setAttribute('aria-expanded', String(popKind === name && !pop.hidden));
        $(id).classList.toggle('active', popKind === name && !pop.hidden);
      }
      if (pop.hidden) return;
      const font = popKind === 'font';
      for (const b of pop.children) {
        const active = font ? b.dataset.face === cur.font : b.dataset.paint === cur.fill?.toUpperCase();
        b.setAttribute('aria-checked', String(active));
        b.tabIndex = active ? 0 : -1;
        if (font && active && !b.querySelector('svg')) b.insertAdjacentHTML('beforeend', icon('check'));
        if (font && !active) b.querySelector('svg')?.remove();
      }
      if (!checked()) pop.firstElementChild.tabIndex = 0;
    }
    // Keep the focused radio and the swatch order stable while previewing edits.
    function populate() {
      const colour = phoneWord('Colour', 'Warna');
      pop.setAttribute('aria-label', popKind === 'font' ? phoneWord('Font', 'Fon') : colour);
      if (popKind === 'font')
        pop.innerHTML = typefaces
          .map(([face, name]) =>
            '<button type="button" role="radio" data-face="' + face + '">' + esc(name) + '</button>')
          .join('');
      else {
        const paints = [...new Set(['#231F29', '#FFFFFF', cur.fill, ...pagePaints()].map((c) => c.toUpperCase()))].slice(0, 12);
        pop.innerHTML = paints
          .map((c) =>
            '<button type="button" class="swatch" role="radio" aria-label="' + colour + ' ' + c + '" data-paint="' + c +
            '" style="--paint:' + c + '"></button>')
          .join('');
      }
    }
    function revealChoice() {
      checked()?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
    function restyle(edit) {
      edits.push(edit);
      preview();
      sync();
      layout();
      revealChoice();
    }
    function toggle(kind) {
      popKind = popKind === kind && !pop.hidden ? '' : kind;
      pop.hidden = !popKind;
      if (popKind) {
        rove($(kind === 'font' ? 'inlineFont' : 'inlineColour'));
        populate();
      }
      sync();
      layout();
      if (popKind) {
        // Measure once at the final width, before moving focus into the list.
        heights.set(pop, pop.offsetHeight);
        layout();
        revealChoice();
      }
      if (popKind && bar.contains(document.activeElement)) checked().focus();
    }
    act('inlineFont', () => toggle('font'));
    act('inlineColour', () => toggle('colour'));
    // Size in the inspector is a maximum, and text also shrinks to fit its box.
    // Step it until the text visibly changes, so a tap always does something.
    function resize(factor) {
      const was = rows[0]?.h;
      let px = cur.px,
        kept = false;
      for (let i = 0; i < 30 && !kept; i++) {
        px = clamp(Math.round(px * factor), 12, 1600);
        const size = px;
        edits.push((a) => (a.px = size));
        preview();
        const now = rows[0]?.h;
        kept = !was || !now || (factor < 1 ? now < was * 0.97 : now > was * 1.03);
        if (!kept) edits.pop();
        if (px === 12 || px === 1600) break;
      }
      preview();
      if (!kept && factor > 1)
        help.textContent = phoneWord('Enlarge the box for bigger text.', 'Besarkan kotak untuk teks lebih besar.');
      heights.set(help, help.offsetHeight);
      sync();
      layout();
    }
    act('inlineSmaller', () => resize(0.9));
    act('inlineBigger', () => resize(1.1));
    act('inlineAlign', () => {
      const next = { left: 'center', center: 'right', right: 'left' }[cur.align || 'center'];
      restyle((a) => (a.align = next));
    });
    act('inlineDone', () => stopInline());
    pop.onclick = (e) => {
      const b = e.target.closest('button');
      if (b?.dataset.face) restyle((a) => setTypeface(a, b.dataset.face));
      else if (b?.dataset.paint) restyle((a) => (a.fill = b.dataset.paint));
    };
    // The editor leaves the camera where the keyboard needs it, then puts it back.
    const page = key();
    inlineSession.restore = () => {
      if (key() === page && cam.id === saved.id) {
        Object.assign(cam, saved);
        camera();
      }
    };
    afterFocus = () => {
      sync();
      heights.set(bar, bar.offsetHeight);
      layout();
    };
    sync();
    // On iOS the keyboard opens only when focus happens inside the tap that
    // began editing. If the tap was a pointer event, the matching touch end or
    // click is another chance. Nothing here waits.
    const rescue = () => {
      if (inlineSession?.input === input && !inTools(document.activeElement) && document.activeElement !== input) refocus();
    };
    document.addEventListener('touchend', rescue, { ...options, capture: true, once: true });
    document.addEventListener('click', rescue, { ...options, capture: true, once: true });
  }
  preview();
  input.focus({ preventScroll: true });
  if (clickAt && rows.length) {
    const i = pointer(clickAt);
    clicks = { t: performance.now(), x: clickAt.clientX, y: clickAt.clientY, n: clickAt.word ? 2 : 1 };
    if (clickAt.word) selectWord(i);
    else select(i, i);
  } else select(0, input.value.length);
  // Layout happens after focus, so the keyboard request is not delayed.
  afterFocus?.();
}
