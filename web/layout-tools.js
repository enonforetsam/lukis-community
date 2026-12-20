let fixedLayer;
function alignmentKey(layers) {
  if (!desktopTools.matches || fixedLayer?.page !== key() || fixedLayer.selection !== selection ||
      fixedLayer.ids.length !== selection.size || fixedLayer.ids.some((id) => !selection.has(id))) {
    fixedLayer = null;
    return;
  }
  return layers.find((l) => l.id === fixedLayer.id);
}

function toggleAlignmentKey(id) {
  fixedLayer = fixedLayer?.id === id ? null : { id, page: key(), selection, ids: [...selection] };
  panel();
  hit();
}

function tidyGrid() {
  changeLayer((_, scene) => {
    const layers = scene.layers.filter((l) => selection.has(l.id));
    const boxes = layers.map(bounds);
    const fixed = alignmentKey(layers);
    const cells = call({op: 'grid', rects: boxes.map(({x,y,w,h}) => [x,y,w,h]),
      key: fixed ? layers.indexOf(fixed) : null});
    layers.forEach((l,i) => {
      if (l === fixed) return;
      l.x += cells[i][0] - boxes[i].x;
      l.y += cells[i][1] - boxes[i].y;
    });
  });
}

function layoutTools(layers) {
  const fixed = alignmentKey(layers);
  const tr = (en, ms) => uiLanguage === 'ms' ? ms : en;
  const box = $('panel').querySelector('.alignment');
  box.querySelector('h3').insertAdjacentHTML('afterend', opts('keyLayer', tr('Key layer', 'Lapisan rujukan'),
    [['', tr('None', 'Tiada')], ...layers.map((l,i) => [l.id, `${i+1}. ${l.label || label(l)}`])], fixed?.id || ''));
  on('keyLayer', (id) => {
    toggleAlignmentKey(id || fixed?.id);
    $('keyLayer').focus();
  });
  if (!fixed) box.insertAdjacentHTML('beforeend', '<p class="sub">' +
    tr('Click a selected layer again to keep it in place.', 'Klik semula lapisan yang dipilih untuk mengekalkan kedudukannya.') + '</p>');
  if (layers.length >= 3) {
    box.insertAdjacentHTML('beforeend', button('tidyGrid', tr('Tidy into grid', 'Susun dalam grid'), 'grid'));
    act('tidyGrid', tidyGrid);
  }
  const grid = document.createElement('div');
  grid.className = 'grid';
  box.append(grid);
  for (const axis of ['x','y']) {
    const sorted = [...layers].sort((a,b) => bounds(a)[axis] - bounds(b)[axis]);
    const gaps = sorted.slice(1).map((l,i) => Math.round((positions(l,axis)[0] - positions(sorted[i],axis)[2])*10)/10);
    const same = gaps.every((n) => n === gaps[0]);
    const id = 'gap-' + axis;
    grid.insertAdjacentHTML('beforeend', numeric(id, tr('Gap ', 'Jarak ') + axis.toUpperCase() + ' (px)', same ? gaps[0] : '', 1));
    const input = $(id);
    if (!same) {
      input.placeholder = tr('Mixed', 'Berbeza');
      input.setAttribute('aria-description', input.placeholder);
    }
    const commit = inspectorNumber(input, (value) => distribute(axis, value));
    const handle = input.parentElement;
    handle.classList.add('gapHandle');
    const caption = document.createElement('span');
    caption.append(handle.firstChild);
    caption.title = tr('Drag left or right to change the gap', 'Seret ke kiri atau kanan untuk mengubah jarak');
    caption.insertAdjacentHTML('beforeend', '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16"><path d="M5 4 1 8l4 4M1 8h14m-4-4 4 4-4 4" stroke="currentColor" stroke-width="1.5" fill="none"/></svg>');
    handle.prepend(caption);
    handle.onpointerdown = (e) => {
      if (e.target === input || e.button !== 0 || !e.isPrimary) return;
      e.preventDefault();
      handle.setPointerCapture(e.pointerId);
      const original = input.value;
      const initial = same ? gaps[0] : Math.max(0, Math.round(gaps.reduce((a,b) => a+b,0)/gaps.length));
      const drag = new AbortController();
      const finish = (save) => {
        drag.abort();
        if (handle.hasPointerCapture(e.pointerId)) handle.releasePointerCapture(e.pointerId);
        if (!save) input.value = original;
        else if (input.value !== original) commit(document.activeElement);
      };
      window.addEventListener('keydown', (ev) => {
        if (ev.key !== 'Escape') return;
        ev.preventDefault();
        ev.stopPropagation();
        finish(false);
      }, { capture: true, signal: drag.signal });
      window.addEventListener('blur', () => finish(false), { signal: drag.signal });
      handle.addEventListener('pointermove', (ev) => {
        if (ev.pointerId !== e.pointerId) return;
        const delta = Math.round((ev.clientX - e.clientX) / cam.z);
        input.value = delta === 0 ? original : initial + delta;
      }, { signal: drag.signal });
      for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) {
        handle.addEventListener(event, (ev) => {
          if (ev.pointerId === e.pointerId) finish(event === 'pointerup');
        }, { signal: drag.signal });
      }
    };
  }
}
