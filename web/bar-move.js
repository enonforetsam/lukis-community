// The floating bar can be dragged out of the way by its handle. It then stays
// in that spot for every selection, also after a reload, until you
// double-click the handle or drop the bar back by the selection. Arrow keys
// move it from the keyboard; Home puts it back. Phones keep their own bar.
icons.grip = 'M9 6h.01M9 12h.01M9 18h.01M15 6h.01M15 12h.01M15 18h.01';
const BAR_SPOT = 'lukis.barSpot';
let barSpot = (() => {
  try {
    const s = JSON.parse(localStorage.getItem(BAR_SPOT));
    return s && Number.isFinite(s.fx) && Number.isFinite(s.fy) ? s : null;
  } catch {
    return null;
  }
})();
let barDrag = null;
const wideBar = () => !matchMedia('(max-width: 540px)').matches;

const showGripBase = showObjectActions;
showObjectActions = function () {
  showGripBase();
  const bar = $('onObject');
  if (!bar.firstChild || !wideBar() || $('barGrip')) return;
  bar.insertAdjacentHTML(
    'afterbegin',
    `<button id="barGrip" type="button" class="barGrip" aria-label="${barWord('Move toolbar', 'Alih bar alat')}" ` +
      `aria-keyshortcuts="ArrowLeft ArrowRight ArrowUp ArrowDown Home" ` +
      `title="${barWord('Drag to move. Double-click to put it back.', 'Seret untuk alih. Klik dua kali untuk kembalikan.')}">${icon('grip')}</button>`,
  );
  bar.classList.toggle('placed', !!barSpot);
  wireGrip($('barGrip'));
  positionActions();
  if (bar.classList.contains('kindBar') && bar.scrollWidth > bar.clientWidth + 1) {
    bar.classList.add('tight');
    positionActions();
  }
};

const placeBarBase = positionActions;
positionActions = function () {
  placeBarBase();
  const bar = $('onObject');
  if (bar.hidden || !bar.firstChild || !wideBar()) return;
  if (barDrag) putBar(barDrag.x, barDrag.y);
  else if (barSpot) {
    const r = view.getBoundingClientRect();
    putBar(6 + barSpot.fx * (r.width - bar.offsetWidth - 12), 6 + barSpot.fy * (r.height - bar.offsetHeight - 12));
  } else return;
  turnHandle();
};

// Keep the bar inside the canvas. Returns where it went.
function putBar(x, y) {
  const bar = $('onObject'),
    r = view.getBoundingClientRect();
  x = clamp(x, 6, Math.max(6, r.width - bar.offsetWidth - 6));
  y = clamp(y, 6, Math.max(6, r.height - bar.offsetHeight - 6));
  bar.style.left = x + 'px';
  bar.style.top = y + 'px';
  return { x, y };
}
// The rotate handle sits below the selection unless the bar is right there.
function turnHandle() {
  if (pageIsSelected()) return;
  const b = $('onObject').getBoundingClientRect(),
    nodes = Array.from(view.querySelectorAll('.target.selected'), (el) => el.getBoundingClientRect());
  if (!nodes.length) return;
  const left = Math.min(...nodes.map((n) => n.left)),
    right = Math.max(...nodes.map((n) => n.right)),
    bottom = Math.max(...nodes.map((n) => n.bottom));
  $('hit').classList.toggle('turnAbove', b.top >= bottom - 1 && b.top < bottom + 72 && b.left < right && b.right > left);
}
// Where the bar would go on its own, in canvas coordinates.
function barHome() {
  const keep = barSpot,
    drag = barDrag;
  barSpot = barDrag = null;
  placeBarBase();
  const bar = $('onObject'),
    home = { x: parseFloat(bar.style.left), y: parseFloat(bar.style.top) };
  barSpot = keep;
  barDrag = drag;
  return home;
}
function pinBar(x, y) {
  const bar = $('onObject'),
    r = view.getBoundingClientRect();
  barSpot = {
    fx: clamp((x - 6) / Math.max(1, r.width - bar.offsetWidth - 12), 0, 1),
    fy: clamp((y - 6) / Math.max(1, r.height - bar.offsetHeight - 12), 0, 1),
  };
  try {
    localStorage.setItem(BAR_SPOT, JSON.stringify(barSpot));
  } catch {}
  bar.classList.add('placed');
  positionActions();
}
function unpinBar() {
  barSpot = null;
  try {
    localStorage.removeItem(BAR_SPOT);
  } catch {}
  $('onObject').classList.remove('placed');
  positionActions();
}

function wireGrip(grip) {
  grip.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    if (typeof closeKindPop === 'function') closeKindPop();
    const bar = $('onObject'),
      r = view.getBoundingClientRect(),
      b = bar.getBoundingClientRect();
    barDrag = { id: e.pointerId, sx: e.clientX, sy: e.clientY, dx: e.clientX - b.left, dy: e.clientY - b.top, x: b.left - r.left, y: b.top - r.top, moved: false };
    const move = (m) => {
      if (!barDrag || m.pointerId !== barDrag.id) return;
      if (!barDrag.moved && Math.hypot(m.clientX - barDrag.sx, m.clientY - barDrag.sy) < 4) return;
      if (!barDrag.moved) bar.classList.add('moving');
      barDrag.moved = true;
      const v = view.getBoundingClientRect();
      ({ x: barDrag.x, y: barDrag.y } = putBar(m.clientX - v.left - barDrag.dx, m.clientY - v.top - barDrag.dy));
      turnHandle();
    };
    const end = (u) => {
      if (!barDrag || u.pointerId !== barDrag.id) return;
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', end);
      removeEventListener('pointercancel', end);
      const d = barDrag;
      barDrag = null;
      bar.classList.remove('moving');
      if (!d.moved) return positionActions();
      // Dropped back by the selection: follow it again.
      const home = barHome();
      if (Math.hypot(d.x - home.x, d.y - home.y) < 32) unpinBar();
      else pinBar(d.x, d.y);
    };
    addEventListener('pointermove', move);
    addEventListener('pointerup', end);
    addEventListener('pointercancel', end);
  });
  grip.addEventListener('dblclick', unpinBar);
  grip.addEventListener('keydown', (e) => {
    if (e.key === 'Home') {
      e.preventDefault();
      return unpinBar();
    }
    const step = e.shiftKey ? 40 : 10,
      [dx, dy] = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key] || [];
    if (dx === undefined) return;
    e.preventDefault();
    e.stopPropagation();
    const bar = $('onObject');
    const at = putBar(parseFloat(bar.style.left) + dx, parseFloat(bar.style.top) + dy);
    pinBar(at.x, at.y);
  });
}
