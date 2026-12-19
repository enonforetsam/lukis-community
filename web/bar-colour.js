// Colour on the floating selection bar: a chip button and a popover of swatches
// for one selected text, button or shape layer. Picking commits at once through
// changeLayer, so each pick is one undo step. Custom opens the full picker.
let barColour = null; // { at: key + layer id, open, paints } for the open popover
let barColourPop = null;
function barColourLayer(l, multi) {
  return !multi && l && !['image', 'vector'].includes(l.kind);
}
function barColourPaints(fill) {
  return [...new Set([fill, '#231F29', '#FFFFFF', ...pagePaints()].map((c) => c.toUpperCase()))].slice(0, 12);
}
function barColourPopup() {
  if (barColourPop) return barColourPop;
  const pop = (barColourPop = document.createElement('div'));
  pop.id = 'objColourPop';
  pop.hidden = true;
  pop.setAttribute('role', 'group');
  pop.setAttribute('aria-label', 'Colour');
  document.body.append(pop);
  pop.addEventListener('click', (e) => {
    const swatch = e.target.closest('[data-paint]');
    if (swatch) {
      const paint = swatch.dataset.paint;
      changeLayer((a) => (a.fill = paint));
    } else if (e.target.closest('#objColourCustom')) pickColour($('objColourCustom'));
  });
  // The full picker previews live with input events and commits with change.
  pop.addEventListener('input', (e) => {
    if (e.target.id !== 'objColourCustom') return;
    const scene = structuredClone(design());
    const l = scene.layers.find((a) => a.id === selected);
    if (!l) return;
    l.fill = e.target.value;
    draw(scene);
    $('objColour')?.style.setProperty('--paint', e.target.value);
  });
  pop.addEventListener('change', (e) => {
    if (e.target.id !== 'objColourCustom') return;
    const paint = e.target.value.toUpperCase();
    if (barColour && !barColour.paints.includes(paint))
      barColour.paints = [paint, ...barColour.paints].slice(0, 12);
    changeLayer((a) => (a.fill = paint));
  });
  document.addEventListener(
    'pointerdown',
    (e) => {
      if (barColour?.open && !e.target.closest('#objColourPop, #objColour, #colourPicker')) closeBarColour();
    },
    true,
  );
  document.addEventListener(
    'keydown',
    (e) => {
      if (e.key !== 'Escape' || !barColour?.open || $('colourPicker').open) return;
      e.preventDefault();
      e.stopPropagation();
      closeBarColour(pop.contains(document.activeElement));
    },
    true,
  );
  window.addEventListener('resize', placeBarColour);
  window.visualViewport?.addEventListener('resize', placeBarColour);
  return pop;
}
function closeBarColour(refocus = false) {
  if (!barColour) return;
  barColour = null;
  if (barColourPop) barColourPop.hidden = true;
  const b = $('objColour');
  if (b) {
    b.setAttribute('aria-expanded', 'false');
    b.classList.remove('active');
    if (refocus) b.focus({ preventScroll: true });
  }
}
function toggleBarColour() {
  if (barColour?.open) return closeBarColour();
  const l = layer();
  if (!l) return;
  barColour = { at: key() + '/' + l.id, open: true, paints: barColourPaints(l.fill) };
  renderBarColour(l);
  placeBarColour();
}
function renderBarColour(l) {
  const pop = barColourPopup();
  const refocus = pop.contains(document.activeElement);
  const current = String(l.fill).toUpperCase();
  const b = $('objColour');
  b.setAttribute('aria-expanded', 'true');
  b.classList.add('active');
  pop.innerHTML =
    barColour.paints
      .map(
        (c) =>
          '<button type="button" class="swatch" role="radio" aria-checked="' + (c === current) +
          '" aria-label="Colour ' + c + '" data-paint="' + c + '" style="--paint:' + c + '"></button>',
      )
      .join('') +
    '<button type="button" id="objColourCustom" class="customPaint" aria-label="Custom colour" aria-haspopup="dialog" aria-controls="colourPicker" value="' +
    (parsePaint(l.fill) || '#000000') + '">' + icon('plus') + '<span>Custom</span></button>' +
    '<label for="objColourCustom" class="srOnly">Colour</label>';
  if (refocus) (pop.querySelector('[aria-checked=true]') || $('objColourCustom')).focus({ preventScroll: true });
}
// Called by showObjectActions after it rebuilds the bar.
function barColourTool(bar, l, multi) {
  if (!barColourLayer(l, multi)) return closeBarColour();
  const anchor = $('objFont') || $('objEdit');
  anchor.insertAdjacentHTML(
    'afterend',
    '<button id="objColour" type="button" aria-label="Colour" title="Change colour" aria-haspopup="true" aria-expanded="false" style="--paint:' +
      (parsePaint(l.fill) || '#000000') + '"><span class="objChip" aria-hidden="true"></span></button>',
  );
  act('objColour', toggleBarColour);
  if (barColour?.open && barColour.at === key() + '/' + l.id) renderBarColour(l);
  else closeBarColour();
}
// Anchor to the bar: above it when there is room, otherwise below, and always on screen.
function placeBarColour() {
  const pop = barColourPop,
    bar = $('onObject'),
    btn = $('objColour');
  if (!pop) return;
  if (!barColour?.open || bar.hidden || !btn?.offsetWidth) {
    pop.hidden = true;
    return;
  }
  pop.hidden = false;
  pop.style.maxHeight = '';
  const vv = window.visualViewport,
    W = vv?.width ?? innerWidth,
    H = vv?.height ?? innerHeight,
    X = vv?.offsetLeft ?? 0,
    Y = vv?.offsetTop ?? 0,
    gap = 8;
  const r = bar.getBoundingClientRect(),
    c = btn.getBoundingClientRect();
  const w = pop.offsetWidth;
  let h = pop.offsetHeight;
  const above = r.top - Y - 2 * gap,
    below = Y + H - r.bottom - 2 * gap;
  const up = h <= above || (h > below && above >= below);
  const room = Math.max(60, up ? above : below);
  if (h > room) {
    pop.style.maxHeight = room + 'px';
    h = room;
  }
  pop.style.left = clamp(c.left + c.width / 2 - w / 2, X + gap, X + W - w - gap) + 'px';
  pop.style.top = (up ? r.top - gap - h : r.bottom + gap) + 'px';
}
