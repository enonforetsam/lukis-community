// Phone sheets. On phones (width 540px or less) every surface that used to cover
// the design is a bottom sheet that takes at most half of the visible screen:
// the Library and Design panels, every dialog (Fonts, Brand Kit, Export, the
// Project menu, Search...), the colour picker, the long-press and More menus,
// and the sheets the next stage opens for the per-layer tools.
//
// One component does the shared work: the grab handle, swipe down to close,
// Escape and Back, a 44px close button, focus that stays inside, the 50% cap
// (CSS var --sheet-max, from visualViewport), and the camera. There is no scrim.
// Whenever a sheet opens, changes height or closes, the camera pans (and zooms
// out only if it must) so the selected layers, or the whole artboard when
// nothing is selected, sit in the free area between the top bar and the
// sheet, 12px from each edge. It never zooms in. When the last sheet closes
// the earlier camera returns, unless the user moved it meanwhile.
//
// API (all safe to call on any width; on wider screens open() returns false):
//   phoneSheet.open({ id, title, body, node, onClose, detent, above })
//       Opens the shared sheet. `body` is an HTML string and `node` an element
//       (use one of them). `id` names the sheet: opening the same id again
//       refreshes it, another id replaces it. `onClose(reason)` runs once when
//       it closes: 'close' (button, Escape, Back, swipe, tap on the canvas),
//       'replaced' or 'api'. `detent` (0.2 to 0.5) opens it smaller than the
//       cap; dragging the handle up or tapping it opens it fully.
//       `above` (an element, for example the selection tools strip) lifts the
//       sheet so its bottom edge sits just over that element; the 50% cap then
//       counts the element too, so strip plus sheet stay within half the screen.
//       Opening another id while a sheet is open swaps its content in place:
//       nothing closes, the camera stays and the old onClose gets 'replaced'.
//       Returns the sheet's body element.
//   phoneSheet.close(reason)   Closes the shared sheet.
//   phoneSheet.isOpen(id?)     Is any sheet open (or the shared sheet with this id)?
//   phoneSheet.current()       The id of the shared sheet, or ''.
//   phoneSheet.body()          The body element of the shared sheet, or null.
//   phoneSheet.adopt(el, { close, kind, title })
//       Turns an element that already exists (a panel, a dialog, a menu) into a
//       sheet: adds the handle, drag to close and focus handling. `close` must
//       hide it. The element must be fixed to the bottom by the CSS.
//   phoneSheet.release(el)     Stops treating the element as a sheet.
//   phoneSheet.refit()         Re-fit the camera, for example after the content
//                              changed the sheet's height.
//   phoneSheet.fitNow()        Fit the artboard in the free area right now.
//   phoneSheet.freeArea()      { top, bottom } of the free area, in viewport pixels
//                              (the real top of the highest sheet, lifted or not).
// Dialogs need no call: showModal() is a plain non-modal show() on phones, so
// the design above stays tappable, and the dialog is adopted automatically.
function phone() {
  return matchMedia('(max-width: 540px)').matches;
}
const phoneSheet = (() => {
  const root = document.documentElement;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const surfaces = new Map(); // element -> { el, close, kind, opener, id }
  const MARGIN = 12;
  let own = null, ownState = null, saved = null, applied = null, tweenFrame = 0, watchFrame = 0;
  let lastSig = '', unwinding = 0, refitTimer = 0, canvasDown = null, lastTap = null;

  const vv = () => window.visualViewport;
  const viewH = () => vv()?.height ?? innerHeight;
  const bottomGap = () => Math.max(0, innerHeight - ((vv()?.offsetTop ?? 0) + viewH()));
  function metrics() {
    root.style.setProperty('--sheet-max', Math.floor(viewH() * 0.5) + 'px');
    root.style.setProperty('--sheet-bottom', Math.round(bottomGap()) + 'px');
    root.style.setProperty('--vv-height', Math.round(viewH()) + 'px');
    relift();
    keyboardShrink();
    if (surfaces.size) schedule();
  }
  const keyboardUp = () => innerHeight - viewH() > 120;

  // A sheet with a search field shrinks to the field plus one result while the
  // on-screen keyboard is up, so the design keeps as much room as possible.
  function keyboardShrink() {
    for (const { el } of surfaces.values()) {
      const field = document.activeElement;
      if (keyboardUp() && field instanceof HTMLInputElement && el.contains(field) &&
          /^(search|text)$/.test(field.type) && !el.classList.contains('dragging')) {
        const rel = field.getBoundingClientRect().bottom - el.getBoundingClientRect().top;
        el.style.setProperty('--sheet-cap', Math.max(120, Math.min(viewH() * 0.5, rel + 64 + 12)) + 'px');
      } else el.style.removeProperty('--sheet-cap');
    }
  }

  // ---- camera ------------------------------------------------------------
  // A lifted sheet floats over another element, so its top is measured on the
  // screen. The others sit on the bottom edge, and their slide-in animation must
  // not count, so they use their height.
  const sheetTop = () => {
    const bottom = (vv()?.offsetTop ?? 0) + viewH() - bottomGap();
    let top = bottom;
    for (const { el } of surfaces.values())
      top = Math.min(top, el.classList.contains('lifted') && !el.hidden
        ? el.getBoundingClientRect().top : bottom - el.offsetHeight);
    const bar = document.getElementById('inlineBar');
    if (bar && bar.offsetHeight) top = Math.min(top, bar.getBoundingClientRect().top);
    return top;
  };
  function freeArea() {
    const vr = view.getBoundingClientRect();
    const top = Math.max(vr.top, vv()?.offsetTop ?? 0);
    return { top: top + MARGIN, bottom: sheetTop() - MARGIN, left: vr.left + MARGIN, right: vr.right - MARGIN };
  }
  function target() {
    const b = board();
    if (!b) return null;
    const s = design();
    const layers = s.layers.filter((l) => selection.has(l.id) && !l.hidden);
    if (!layers.length) return { x: 0, y: 0, w: 1080, h: b.h, b };
    let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
    for (const l of layers) {
      const r = bounds(l);
      x1 = Math.min(x1, r.x); y1 = Math.min(y1, r.y);
      x2 = Math.max(x2, r.x + r.w); y2 = Math.max(y2, r.y + r.h);
    }
    return { x: x1, y: y1, w: x2 - x1, h: y2 - y1, b };
  }
  // Where the camera must be so the target sits in the free area. Pan first,
  // zoom out only if it does not fit, never zoom in.
  function plan() {
    const t = target();
    if (!t) return null;
    const vr = view.getBoundingClientRect(), a = freeArea();
    const fx0 = a.left - vr.left, fx1 = a.right - vr.left, fy0 = a.top - vr.top, fy1 = a.bottom - vr.top;
    if (fy1 - fy0 < 40) return null;
    const W = view.clientWidth, H = view.clientHeight;
    const need = Math.min((fx1 - fx0) / Math.max(1, t.w), (fy1 - fy0) / Math.max(1, t.h));
    const z = Math.max(0.01, Math.min(cam.z, need));
    const cx = t.b.x + t.x + t.w / 2, cy = t.b.y + t.y + t.h / 2;
    let x = cam.x, y = cam.y;
    const sx0 = (t.b.x + t.x - cam.x) * z + W / 2, sy0 = (t.b.y + t.y - cam.y) * z + H / 2;
    if (z < cam.z - 1e-6) {
      x = cx - ((fx0 + fx1) / 2 - W / 2) / z;
      y = cy - ((fy0 + fy1) / 2 - H / 2) / z;
    } else {
      let dx = 0, dy = 0;
      if (sx0 < fx0) dx = fx0 - sx0; else if (sx0 + t.w * z > fx1) dx = fx1 - (sx0 + t.w * z);
      if (sy0 < fy0) dy = fy0 - sy0; else if (sy0 + t.h * z > fy1) dy = fy1 - (sy0 + t.h * z);
      x -= dx / z;
      y -= dy / z;
    }
    return { x, y, z, id: t.b.id };
  }
  const near = (a, b) => a && b && Math.abs(a.x - b.x) < 0.75 / Math.max(cam.z, 0.01) &&
    Math.abs(a.y - b.y) < 0.75 / Math.max(cam.z, 0.01) && Math.abs(a.z - b.z) < 0.002;
  function glide(to, done) {
    cancelAnimationFrame(tweenFrame);
    const from = { x: cam.x, y: cam.y, z: cam.z };
    const finish = () => {
      cam.x = to.x; cam.y = to.y; cam.z = to.z;
      tweenFrame = 0;
      camera();
      done?.();
    };
    if (reduced.matches || (near(from, to))) return finish();
    const t0 = performance.now(), ms = 230;
    const step = (now) => {
      const p = Math.min(1, (now - t0) / ms), e = 1 - Math.pow(1 - p, 3);
      cam.x = from.x + (to.x - from.x) * e;
      cam.y = from.y + (to.y - from.y) * e;
      // Zoom on a log scale so it feels even.
      cam.z = from.z * Math.pow(to.z / from.z, e);
      if (p < 1) { camera(); tweenFrame = requestAnimationFrame(step); } else finish();
    };
    tweenFrame = requestAnimationFrame(step);
  }
  function refit() {
    clearTimeout(refitTimer);
    refitTimer = 0;
    if (!surfaces.size || !phone()) return;
    // A finger still down on the canvas (a long press that opened a menu) must
    // not have the page slide from under it: wait for the release.
    if (canvasDown) return schedule(120);
    const to = plan();
    if (!to) return;
    cam.auto = false;
    cam.id = to.id;
    applied = to;
    glide(to);
  }
  function schedule(ms = 60) {
    clearTimeout(refitTimer);
    refitTimer = setTimeout(refit, ms);
  }
  function fitNow() {
    const b = board();
    if (!b) return;
    if (!surfaces.size) return centerBoard();
    const a = freeArea(), vr = view.getBoundingClientRect();
    const W = view.clientWidth, H = view.clientHeight;
    const fx0 = a.left - vr.left, fx1 = a.right - vr.left, fy0 = a.top - vr.top, fy1 = a.bottom - vr.top;
    const z = Math.max(0.01, Math.min((fx1 - fx0) / 1080, (fy1 - fy0) / b.h));
    cam.auto = false;
    cam.id = b.id;
    applied = {
      z,
      x: b.x + 540 - ((fx0 + fx1) / 2 - W / 2) / z,
      y: b.y + b.h / 2 - ((fy0 + fy1) / 2 - H / 2) / z,
      id: b.id,
    };
    glide(applied);
  }
  function restoreCamera() {
    clearTimeout(refitTimer);
    const was = saved, now = applied;
    saved = applied = null;
    if (!was) return;
    const board = boardMap.get(cam.id);
    const untouched = now && near({ x: cam.x, y: cam.y, z: cam.z }, now) && !cam.auto;
    if (!untouched && !tweenFrame) return;
    if (cam.id !== was.id || !board) { cam.auto = true; return centerBoard(); }
    glide(was, () => { cam.auto = was.auto; });
  }
  // Watch for things that change what must stay in view while a sheet is open.
  function signature() {
    if (!surfaces.size || !phone()) return '';
    const l = target();
    const dragging = canvasDown ? 'd' : '';
    return [key(), [...selection].join(','), l ? [l.x, l.y, l.w, l.h].map(Math.round).join(',') : '',
      [...surfaces.values()].map((s) => s.el.offsetHeight + '@' + s.el.style.getPropertyValue('--sheet-lift')).join(','),
      cam.auto ? 'auto' : '', dragging].join('|');
  }
  function watch() {
    watchFrame = 0;
    // Menus are removed from the page without a reliable event.
    for (const { el, kind } of [...surfaces.values()])
      if (kind === 'menu' && (!el.isConnected || !el.matches(':popover-open'))) release(el);
    if (!surfaces.size) return;
    const sig = signature();
    if (sig !== lastSig) {
      const was = lastSig;
      lastSig = sig;
      // A drag on the canvas moves layers on purpose: wait for the release.
      if (!canvasDown && was) schedule(cam.auto ? 0 : 110);
    }
    watchFrame = requestAnimationFrame(watch);
  }

  // ---- history (Back) ----------------------------------------------------
  // One history entry stands for "a sheet is open". Back closes the top sheet.
  const marked = () => !!history.state?.lukisSheet;
  function pushBack() {
    if (marked()) return;
    try { history.pushState({ lukisSheet: 1 }, ''); } catch {}
  }
  function unwind() {
    setTimeout(() => {
      if (surfaces.size || !marked()) return;
      unwinding++;
      try { history.back(); } catch { unwinding--; }
    }, 0);
  }
  addEventListener('popstate', () => {
    if (unwinding) { unwinding--; return; }
    if (!surfaces.size) return;
    topSurface()?.close('back');
    setTimeout(() => surfaces.size && pushBack(), 60);
  });

  // ---- surfaces ----------------------------------------------------------
  const topSurface = () => [...surfaces.values()].at(-1);
  const focusables = (el) => [...el.querySelectorAll(
    'button,[href],input,select,textarea,[tabindex]:not([tabindex="-1"])')]
    .filter((n) => !n.disabled && !n.hidden && n.offsetParent !== null && getComputedStyle(n).visibility !== 'hidden');

  function grip(el) {
    if (el.querySelector(':scope > .sheetGrip')) return;
    const g = document.createElement('div');
    g.className = 'sheetGrip';
    g.setAttribute('aria-hidden', 'true');
    g.innerHTML = '<i></i>';
    el.prepend(g);
  }
  const dragZone = '.sheetGrip,.sheetBar,.dialogHead,.pickHead,.sideHead,#right>.tabs,#rail';
  function wireDrag(s) {
    const { el } = s;
    let d = null;
    el.addEventListener('pointerdown', (e) => {
      if (e.button || !e.isPrimary) return;
      const zone = e.target.closest?.(dragZone);
      if (!zone || !el.contains(zone)) return;
      if (e.target.closest('input,textarea,select,a,[contenteditable]') ) return;
      // Buttons in a header still tap; only the empty parts and the handle drag.
      if (e.target.closest('button') && !e.target.closest('.sheetGrip')) { d = { y: e.clientY, btn: true, drag: false, t: e.timeStamp, pts: [[e.timeStamp, e.clientY]] }; return; }
      d = { y: e.clientY, drag: true, t: e.timeStamp, pts: [[e.timeStamp, e.clientY]] };
      el.setPointerCapture?.(e.pointerId);
      el.classList.add('dragging');
    });
    el.addEventListener('pointermove', (e) => {
      if (!d) return;
      const dy = e.clientY - d.y;
      d.pts.push([e.timeStamp, e.clientY]);
      if (d.pts.length > 6) d.pts.shift();
      if (d.btn) {
        if (Math.abs(dy) < 8) return;
        d.btn = false; d.drag = true;
        el.setPointerCapture?.(e.pointerId);
        el.classList.add('dragging');
      }
      if (!d.drag) return;
      el.style.transform = 'translateY(' + Math.max(-30, dy) + 'px)';
    });
    const end = (e) => {
      if (!d) return;
      const was = d;
      d = null;
      if (!was.drag) return;
      el.classList.remove('dragging');
      el.releasePointerCapture?.(e.pointerId);
      const dy = e.clientY - was.y, p0 = was.pts[0], p1 = was.pts.at(-1);
      const v = p1[0] > p0[0] ? (p1[1] - p0[1]) / (p1[0] - p0[0]) : 0;
      const tall = el.offsetHeight;
      if (e.type !== 'pointercancel' && (dy > Math.min(110, tall * 0.28) || (v > 0.55 && dy > 12))) {
        el.style.transition = 'transform 160ms ease-in';
        el.style.transform = 'translateY(' + (tall + 40) + 'px)';
        const done = () => { el.style.transition = el.style.transform = ''; s.close('swipe'); };
        reduced.matches ? done() : setTimeout(done, 150);
      } else {
        el.style.transition = 'transform 180ms ease-out';
        el.style.transform = '';
        setTimeout(() => (el.style.transition = ''), 200);
        if (Math.abs(dy) < 6 && e.target.closest?.('.sheetGrip')) el.dispatchEvent(new CustomEvent('sheetgrip'));
      }
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    // A tap that began on a header button must not turn into a drag-close later.
    el.addEventListener('click', (e) => {
      if (e.target.closest('.sheetGrip')) el.dispatchEvent(new CustomEvent('sheetgrip'));
    });
  }

  function adopt(el, { close, kind = 'sheet', title = '' } = {}) {
    if (!el || !phone()) return false;
    if (surfaces.has(el)) { surfaces.get(el).close = close || surfaces.get(el).close; schedule(0); return true; }
    const first = !surfaces.size;
    if (first) {
      const b = board();
      saved = b ? { x: cam.x, y: cam.y, z: cam.z, auto: cam.auto, id: cam.id } : null;
      applied = null;
      lastSig = '';
    }
    el.classList.add('phoneSheet');
    if (kind !== 'menu') grip(el);
    if (kind === 'menu' && title && !el.querySelector(':scope > .sheetBar')) {
      const bar = document.createElement('div');
      bar.className = 'sheetBar';
      bar.setAttribute('role', 'presentation');
      bar.innerHTML = '<h2></h2><button type="button" class="sheetClose" aria-label="Close" tabindex="-1"></button>';
      bar.querySelector('h2').textContent = title;
      bar.querySelector('button').innerHTML = icon('close');
      bar.querySelector('button').onclick = () => s.close('close');
      el.prepend(bar);
      grip(el);
    }
    const s = {
      el, kind,
      opener: document.activeElement instanceof HTMLElement ? document.activeElement : null,
      close: (reason = 'close') => {
        if (kind === 'dialog' && !el.open) return release(el);
        if (kind === 'dialog') {
          const cancel = new Event('cancel', { cancelable: true });
          el.dispatchEvent(cancel);
          if (cancel.defaultPrevented) return;
        }
        (close || (() => {}))(reason);
      },
    };
    surfaces.set(el, s);
    wireDrag(s);
    if (kind === 'dialog')
      el.addEventListener('keydown', (e) => {
        // One Escape closes one sheet: stop it here so a panel underneath
        // (the Library, say) does not close as well.
        if (e.key === 'Escape' && !e.defaultPrevented && topSurface() === s) { e.preventDefault(); e.stopPropagation(); s.close('escape'); }
      });
    root.classList.add('sheetOn');
    metrics();
    pushBack();
    if (first) watch();
    schedule(30);
    return true;
  }
  function release(el) {
    const s = surfaces.get(el);
    if (!s) return;
    surfaces.delete(el);
    el.classList.remove('dragging');
    el.style.removeProperty('--sheet-cap');
    el.style.transform = el.style.transition = '';
    if (!surfaces.size) {
      root.classList.remove('sheetOn');
      cancelAnimationFrame(watchFrame);
      watchFrame = 0;
      restoreCamera();
      unwind();
    } else schedule(30);
    // Give focus back to what opened the sheet, if it is still there.
    const o = s.opener;
    if (o?.isConnected && (document.activeElement === document.body || el.contains(document.activeElement) || !document.activeElement))
      o.focus?.({ preventScroll: true });
  }

  // Escape closes the top sheet (the menus handle their own keys). Tab stays inside.
  // Dialogs keep the native rule: Escape cancels unless the dialog handled it.
  const editable = (n) => n instanceof Element && n.closest('input,textarea,select,[contenteditable]:not([contenteditable="false"])');
  addEventListener('keydown', (e) => {
    const s = topSurface();
    if (!s || !phone() || s.kind === 'menu') return;
    if (e.key === 'Escape') {
      if (s.kind === 'dialog' ? s.el.contains(e.target) : editable(e.target)) return;
      e.preventDefault();
      e.stopPropagation();
      s.close('escape');
    } else if (e.key === 'Tab') {
      const list = focusables(s.el);
      if (!list.length) return;
      const i = list.indexOf(document.activeElement);
      if (!s.el.contains(document.activeElement)) { e.preventDefault(); list[e.shiftKey ? list.length - 1 : 0].focus(); }
      else if (e.shiftKey && i <= 0) { e.preventDefault(); list.at(-1).focus(); }
      else if (!e.shiftKey && i === list.length - 1) { e.preventDefault(); list[0].focus(); }
    }
  }, true);
  addEventListener('focusin', () => keyboardShrink());
  addEventListener('focusout', () => setTimeout(keyboardShrink, 0));

  // ---- the canvas stays live: tap empty canvas closes, double tap fits ----
  document.addEventListener('pointerdown', (e) => {
    if (!phone() || !e.isPrimary || !e.target.closest?.('#viewport')) return;
    canvasDown = { x: e.clientX, y: e.clientY, t: e.timeStamp, moved: false, empty: !e.target.closest('#hit .target') };
    cancelAnimationFrame(tweenFrame);
    if (tweenFrame) { tweenFrame = 0; if (surfaces.size) applied = null; }
  }, true);
  document.addEventListener('pointermove', (e) => {
    if (canvasDown && Math.hypot(e.clientX - canvasDown.x, e.clientY - canvasDown.y) > 10) canvasDown.moved = true;
  }, true);
  document.addEventListener('pointerup', (e) => {
    const down = canvasDown;
    canvasDown = null;
    if (!down || !phone() || down.moved || e.timeStamp - down.t > 450) return;
    const x = e.clientX, y = e.clientY;
    // Let the editor's own handlers run first, then look at what is selected.
    setTimeout(() => {
      if (!down.empty && selected) { lastTap = null; return; }
      if (selected) return;
      const again = lastTap && performance.now() - lastTap.t < 360 && Math.hypot(x - lastTap.x, y - lastTap.y) < 32;
      lastTap = again ? null : { t: performance.now(), x, y };
      const top = topSurface();
      if (top && top.kind !== 'menu' && !again) top.close('canvas');
      if (again) { surfaces.size ? fitNow() : centerBoard(); }
    }, 30);
  }, true);
  document.addEventListener('pointercancel', () => (canvasDown = null), true);
  // A wheel or pinch by the user is theirs: forget the animation.
  view.addEventListener('wheel', () => { cancelAnimationFrame(tweenFrame); tweenFrame = 0; applied = surfaces.size ? null : applied; }, { passive: true });

  // ---- native dialogs are sheets on phones -------------------------------
  const nativeShowModal = HTMLDialogElement.prototype.showModal;
  HTMLDialogElement.prototype.showModal = function () {
    // A full-screen editor (the Vid editor) opts out with data-full-screen.
    if (!phone() || this.open || this.hasAttribute('data-full-screen')) return nativeShowModal.call(this);
    // show() moves focus into the dialog, so note the opener first: closing
    // gives focus back to it, as a modal dialog does.
    const opener = document.activeElement;
    this.classList.add('phoneSheet');
    this.show();
    const el = this;
    const onClose = () => { if (!el.open) release(el); };
    this.addEventListener('close', onClose, { once: true });
    adopt(el, { kind: 'dialog', close: () => el.close() });
    const s = surfaces.get(el);
    if (s && opener instanceof HTMLElement && !el.contains(opener)) s.opener = opener;
  };

  // ---- the shared sheet --------------------------------------------------
  function ensureOwn() {
    if (own) return own;
    own = document.createElement('section');
    own.id = 'phoneSheet';
    own.className = 'phoneSheet';
    own.hidden = true;
    own.setAttribute('role', 'dialog');
    own.setAttribute('aria-modal', 'false');
    own.setAttribute('aria-labelledby', 'phoneSheetTitle');
    own.tabIndex = -1;
    own.innerHTML = '<div class="sheetBar"><h2 id="phoneSheetTitle"></h2>' +
      '<button type="button" class="sheetClose" aria-label="Close"></button></div>' +
      '<div class="sheetBody"></div>';
    own.querySelector('.sheetClose').innerHTML = icon('close');
    own.querySelector('.sheetClose').onclick = () => close('close');
    own.addEventListener('sheetgrip', () => {
      if (ownState?.detent) own.classList.toggle('detented');
      schedule(0);
    });
    document.body.append(own);
    return own;
  }
  // Distance from the bottom of the screen to the top of the element a sheet
  // sits on, plus a small gap. 0 when there is nothing to sit on.
  const LIFT_GAP = 6;
  function liftOf(above) {
    if (!above || above.hidden || !above.isConnected) return 0;
    const r = above.getBoundingClientRect();
    if (!r.height || !r.width) return 0;
    return Math.max(0, Math.round(innerHeight - r.top - bottomGap() + LIFT_GAP));
  }
  function relift() {
    if (!own || !ownState) return;
    const lift = liftOf(ownState.above);
    own.classList.toggle('lifted', lift > 0);
    if (lift) own.style.setProperty('--sheet-lift', lift + 'px');
    else own.style.removeProperty('--sheet-lift');
  }
  function open({ id = 'sheet', title = '', body = '', node = null, onClose = null, detent = 0, above = null } = {}) {
    if (!phone()) return false;
    const el = ensureOwn();
    // Another id swaps the content in place: no close, no camera bounce.
    if (ownState && ownState.id !== id) {
      const old = ownState;
      ownState = null;
      old.onClose?.('replaced');
    }
    const live = surfaces.has(el);
    ownState = { id, onClose, detent, above };
    el.querySelector('#phoneSheetTitle').textContent = title;
    const box = el.querySelector('.sheetBody');
    if (node) box.replaceChildren(node); else box.innerHTML = body;
    el.style.setProperty('--sheet-detent', detent ? Math.round(viewH() * Math.min(0.5, Math.max(0.2, detent))) + 'px' : '');
    el.classList.toggle('detented', !!detent);
    el.hidden = false;
    relift();
    if (!live) {
      adopt(el, { kind: 'own', close: (reason) => close(reason) });
      el.focus({ preventScroll: true });
    } else schedule(0);
    return box;
  }
  function finishOwn(reason) {
    const st = ownState;
    ownState = null;
    own.hidden = true;
    own.classList.remove('lifted');
    own.style.removeProperty('--sheet-lift');
    release(own);
    st?.onClose?.(reason);
  }
  function close(reason = 'api') {
    if (ownState) finishOwn(reason);
  }
  const isOpen = (id) => (id ? !!ownState && ownState.id === id : surfaces.size > 0);
  const current = () => ownState?.id || '';

  // ---- panels and menus --------------------------------------------------
  function panels(which) {
    for (const [name, el] of [['left', $('left')], ['right', $('right')]]) {
      if (which === name && phone()) {
        if (!surfaces.has(el)) {
          adopt(el, { kind: 'panel', close: () => side() });
          if (name === 'left' && !$('rail').querySelector('.sheetClose')) {
            const x = document.createElement('button');
            x.type = 'button';
            x.className = 'sheetClose';
            x.setAttribute('aria-label', 'Close');
            x.innerHTML = icon('close');
            x.onclick = () => side();
            $('rail').append(x);
          }
          el.focus({ preventScroll: true });
        }
      } else release(el);
    }
  }
  // Menus are top-layer popovers; they report themselves when they open.
  document.addEventListener('toggle', (e) => {
    const el = e.target;
    if (!(el instanceof HTMLElement) || !el.classList.contains('ctxMenu') || !el.classList.contains('sheet')) return;
    if (e.newState === 'open') adopt(el, { kind: 'menu', title: el.getAttribute('aria-label') || '', close: () => closeCanvasMenu(true) });
    else release(el);
  }, true);

  // ---- phone / tablet switch --------------------------------------------
  matchMedia('(max-width: 540px)').addEventListener('change', () => {
    if (!phone()) for (const s of [...surfaces.values()]) if (s.kind !== 'dialog') release(s.el);
    metrics();
  });
  vv()?.addEventListener('resize', metrics);
  vv()?.addEventListener('scroll', metrics);
  addEventListener('resize', metrics);
  metrics();

  // Leave the camera where it is when the sheets close (for example, after Fit all).
  const forgetCamera = () => { saved = applied = null; };

  return { forgetCamera, open, close, isOpen, current, body: () => own?.querySelector('.sheetBody') || null, adopt, release, refit, fitNow, freeArea, panels, isPhone: phone };
})();

// ---- Size and zoom, and the Project menu rows that replace the top rows -----
function phoneViewSheet() {
  const formats = [...document.querySelectorAll('#formats button[data-format]')];
  const sizes = { square: '1080 x 1080', portrait: '1080 x 1350', story: '1080 x 1920' };
  const node = document.createElement('div');
  node.className = 'viewSheet';
  node.innerHTML =
    (formats.length
      ? '<h3>Size</h3><div class="seg" role="group" aria-label="Size">' +
        formats.map((b) => '<button type="button" data-size="' + b.dataset.format + '" aria-pressed="' +
          b.classList.contains('active') + '">' + icon(b.dataset.format) + '<span>' + esc(cap(b.dataset.format)) +
          '</span><small>' + (sizes[b.dataset.format] || '') + '</small></button>').join('') + '</div>'
      : '') +
    '<h3>Zoom</h3><div class="row zoomRow"><button type="button" data-zoom="less" aria-label="Zoom out">' +
    icon('minus') + '</button><button type="button" data-zoom="fit" id="zoomValue">' + esc($('fit').textContent) +
    '</button><button type="button" data-zoom="more" aria-label="Zoom in">' + icon('plus') + '</button></div>' +
    '<div class="row"><button type="button" data-zoom="fit">' + icon('frame') + '<span>Fit</span></button>' +
    '<button type="button" data-zoom="all">' + icon('grid') + '<span>Fit all</span></button>' +
    '<button type="button" data-zoom="new">' + icon('plus') + '<span>New design</span></button></div>' +
    // Snap left the bottom bar on phones (mobile-quick.css); it lives here.
    '<div class="row"><button type="button" data-zoom="snap" id="viewSnap" aria-pressed="' + !!cam.snap + '">' +
    icon('magnet') + '<span>' + phoneWord('Snapping', 'Lekap') + '</span></button></div>';
  node.onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.size) {
      document.querySelector('#formats button[data-format="' + b.dataset.size + '"]')?.click();
      for (const x of node.querySelectorAll('[data-size]')) x.setAttribute('aria-pressed', String(x === b));
    } else if (b.dataset.zoom === 'less') $('less').click();
    else if (b.dataset.zoom === 'more') $('more').click();
    else if (b.dataset.zoom === 'fit') phoneSheet.fitNow();
    else if (b.dataset.zoom === 'all') {
      phoneSheet.forgetCamera();
      phoneSheet.close();
      $('overview').click();
    } else if (b.dataset.zoom === 'snap') {
      $('snap').click();
      b.setAttribute('aria-pressed', String(!!cam.snap));
    } else if (b.dataset.zoom === 'new') {
      phoneSheet.close();
      newBoardDialog();
    }
    const z = node.querySelector('#zoomValue');
    if (z) setTimeout(() => (z.textContent = $('fit').textContent), 280);
  };
  phoneSheet.open({ id: 'view', title: 'Size and zoom', node });
}
function phoneProjectRows() {
  return phone()
    ? '<div class="projectRows">' +
        button('phView', phoneWord('Size and zoom', 'Saiz dan zum'), 'frame') +
        button('phSearch', phoneWord('Search', 'Cari'), 'search') +
        button('phPages', phoneWord('Pages', 'Halaman'), 'grid') +
        '<i class="projectSep" aria-hidden="true"></i>' +
        button('phNew', phoneWord('New design', 'Reka bentuk baharu'), 'plus') +
        // The poster caption with Make site is hidden on phones.
        (document.body.dataset.mode !== 'site' && $('makeSite')
          ? button('phSite', phoneWord('Website from this poster', 'Laman web daripada poster ini'), 'pages')
          : '') +
        '<i class="projectSep" aria-hidden="true"></i>' +
        button('phStudio', phoneWord('Studio tools', 'Alat studio'), 'toolbox') +
        button('phConnect', phoneWord('Connect AI', 'Sambung AI'), 'link') +
        '</div>'
    : '';
}
// On a phone the Project sheet is one short list: the everyday rows, Site and
// Vid beside the other ways to make something, the project name with Rename
// beside it, and the file and history actions folded under one last row.
function phoneProjectTidy() {
  const body = $('dialogBody'),
    rows = body.querySelector('.projectRows');
  if (!rows || body.querySelector('.projectMore')) return;
  const studio = $('phStudio');
  for (const id of ['projectMode', 'projectVid']) if ($(id)) rows.insertBefore($(id), studio.previousElementSibling);
  const name = $('name')?.closest('label');
  if (name && $('rename')) {
    const line = document.createElement('div');
    line.className = 'projectName';
    name.before(line);
    line.append(name, $('rename'));
  }
  // An unreadable draft stays in sight; everything else is a click away.
  const fold = [...body.children].filter((el) => el.tagName === 'BUTTON' && el.id !== 'rescueFile');
  if (!fold.length) return;
  const more = document.createElement('details');
  more.className = 'projectMore';
  more.innerHTML = '<summary>' + icon('more') + '<span>' + phoneWord('More project options', 'Lagi pilihan projek') + '</span></summary>';
  more.append(...fold);
  body.append(more);
}
function phoneProjectWire() {
  if (!$('phView')) return;
  phoneProjectTidy();
  const go = (fn) => () => { closeDialog(); setTimeout(fn, 0); };
  act('phView', go(phoneViewSheet));
  act('phSearch', go(() => $('commands').click()));
  act('phPages', go(() => openPhonePages()));
  if ($('phSite')) act('phSite', go(() => $('makeSite').click()));
  act('phNew', go(() => newBoardDialog()));
  act('phStudio', go(() => $('studioTools').click()));
  act('phConnect', go(() => $('connectAI').click()));
}
