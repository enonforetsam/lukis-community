// Locked layers stay findable. They can't be dragged, resized or edited, and
// they never join an edit selection, but a click on one (on the canvas or in
// Layers) outlines it with a lock badge and a one-click Unlock. Unlocked
// layers sit above them in the hit stack, so a lock never blocks what is on top.
let peekId = '';

function lockedLayer(id = peekId) {
  const l = id && design().layers.find((a) => a.id === id);
  return l && l.locked && !l.hidden ? l : null;
}
function lockTargets() {
  const out = [],
    // A background photo covers the page, and the page bar already edits it
    // (select-bars.js). It answers clicks only from Layers, never on the page.
    photo = backgroundPhoto();
  for (const l of design().layers) {
    if (l.hidden || !l.locked || (l === photo && l.id !== peekId)) continue;
    const el = document.createElement('div');
    el.className = 'lockTarget' + (l.id === peekId ? ' peek' : '') + (l === photo ? ' backdrop' : '');
    el.dataset.lock = l.id;
    el.title = 'Locked · ' + label(l);
    if (l.kind === 'ellipse') el.classList.add('ellipse-target');
    position(el, l);
    if (l.id === peekId) {
      el.innerHTML =
        '<button type="button" class="unlockBadge" title="Unlock ' +
        esc(label(l)) +
        ' (' +
        menuKeys('Shift Mod L')[0] +
        ')">' +
        icon('lock') +
        '<span>Unlock</span></button>';
      el.firstChild.onclick = () => unlockLayer(l.id);
    }
    out.push(el);
  }
  return out;
}
function peekLocked(id) {
  if (!lockedLayer(id)) return;
  selection.clear();
  selected = '';
  boardPick.clear();
  peekId = id;
  closeCanvasMenu();
  if (tab === 'layers') {
    for (const row of document.querySelectorAll('#layerStack .ly-row'))
      row.classList.toggle('ly-peek', row.dataset.layer === id);
    for (const row of document.querySelectorAll('#layerStack .ly-selected')) row.classList.remove('ly-selected');
  } else panel();
  hit();
  markBoards();
}
function lockedPanel(l) {
  $('panel').innerHTML =
    '<section class="group lockedNote"><div class="row"><h3>' +
    icon('lock') +
    '<span class="ellipsis">' +
    esc(label(l)) +
    '</span></h3><span class="sub">Locked</span></div>' +
    '<p class="sub">A locked layer stays where it is. It can\'t be moved, resized or edited until you unlock it.</p>' +
    button('lockedUnlock', 'Unlock layer', 'unlock', 'primary') +
    '<div class="grid">' +
    button('lockedHide', 'Hide', 'layerHidden') +
    button('lockedLayers', 'Show in Layers', 'layers') +
    '</div></section>';
  act('lockedUnlock', () => unlockLayer(l.id));
  act('lockedHide', () => {
    const id = l.id;
    peekId = '';
    changeLayer((_, s) => {
      const t = s.layers.find((a) => a.id === id);
      if (t) t.hidden = true;
    }, 'all', true);
    toast('Hidden. Show it again from Layers.');
  });
  act('lockedLayers', () => {
    tab = 'layers';
    panel();
    side('right');
    $('layerStack')?.querySelector('.ly-peek')?.scrollIntoView({ block: 'nearest' });
  });
}
// Shift + Mod + L, as in Figma: lock the selection, or unlock the one in view.
function toggleLockShortcut() {
  if (peekId && lockedLayer()) return unlockLayer(peekId);
  if (selection.size) lockCurrent();
}
