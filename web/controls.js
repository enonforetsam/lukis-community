// The same operations power a single selected layer and multi-selection.
function numeric(id, label, v, step = 1) {
  return field(id, label, v, 'number').replace(
    'type="number"',
    'type="number" step="' + step + '"',
  );
}
function toolButton(id, ic, title, pressed = false) {
  return (
    '<button id="' +
    id +
    '" type="button" aria-label="' +
    title +
    '" title="' +
    title +
    '" class="' +
    (pressed ? 'active' : '') +
    '">' +
    icon(ic) +
    '</button>'
  );
}
let copiedStyle;
const typeProperties = ['font', 'weight', 'px', 'italic', 'underline', 'tracking', 'leading', 'align'];
const hasPaint = l => !['image', 'vector', 'motif'].includes(l.kind);
function copyStyle() {
  const source = layer();
  if (!source || selection.size !== 1) {
    return toast(copiedStyle
      ? uxText('Select one layer to copy its style. Paste style still uses the previous style.',
          'Pilih satu lapisan untuk menyalin gayanya. Tampal gaya masih menggunakan gaya sebelumnya.')
      : uxText('Select one layer first.', 'Pilih satu lapisan dahulu.'));
  }
  copiedStyle = { opacity: source.opacity ?? 100 };
  if (hasPaint(source)) copiedStyle.fill = source.fill;
  if (['text', 'button'].includes(source.kind))
    for (const k of typeProperties) copiedStyle[k] = source[k];
  toast(uxText('Style copied', 'Gaya disalin'));
}
function pasteStyle() {
  if (!copiedStyle) return toast(uxText('Copy a style first.', 'Salin gaya dahulu.'));
  if (!selection.size) return toast(uxText('Select a layer first.', 'Pilih lapisan dahulu.'));
  const changes = new Map();
  for (const l of design().layers) {
    if (!selection.has(l.id) || l.locked) continue;
    const patch = {};
    for (const [k, value] of Object.entries(copiedStyle)) {
      if (k === 'fill' && !hasPaint(l)) continue;
      if (typeProperties.includes(k) && !['text', 'button'].includes(l.kind)) continue;
      if ((k === 'opacity' ? l.opacity ?? 100 : l[k]) !== value) patch[k] = value;
    }
    if (Object.keys(patch).length) changes.set(l.id, patch);
  }
  if (!changes.size) return toast(uxText('No style changes', 'Tiada perubahan gaya'));
  changeLayer((_, scene) => {
    for (const l of scene.layers) if (changes.has(l.id)) Object.assign(l, changes.get(l.id));
  });
}

function typeUI(l) {
  const axis = fontAxis(l.font);
  const weights = axis
    ? Array.from({ length: (axis[1] - axis[0]) / 100 + 1 }, (_, i) => axis[0] + i * 100)
    : [400, 700];
  if (l.weight && !weights.includes(l.weight)) weights.push(l.weight);
  const choices = [
    ['0', 'Auto'],
    ...weights.map((w) => [
      String(w),
      {
        400: 'Regular',
        500: 'Medium',
        600: 'Semibold',
        700: 'Bold',
        800: 'Extra bold',
        900: 'Black',
      }[w] || String(w),
    ]),
  ];
  return (
    '<div class="fontChoice">' +
    opts('font', 'Typeface', typefaces, l.font) +
    '<button id="browseFonts" type="button" aria-label="Preview fonts" title="Preview fonts" class="border">Aa</button></div>' +
    '<div class="grid">' +
    opts('weight', 'Weight', choices, String(l.weight || 0)) +
    numeric('px', 'Max size (px)', Math.round(l.px)) +
    '</div>' +
    '<div class="seg letters">' +
    '<button id="italic" aria-label="Italic" aria-pressed="' +
    !!l.italic +
    '" title="Italic" class="' +
    (l.italic ? 'active' : '') +
    '"><em>I</em></button>' +
    '<button id="underline" aria-label="Underline" aria-pressed="' +
    !!l.underline +
    '" title="Underline" class="' +
    (l.underline ? 'active' : '') +
    '"><u>U</u></button><i class="line"></i>' +
    ['left', 'center', 'right']
      .map((k) => toolButton('text-' + k, k, 'Align ' + k, l.align === k))
      .join('') +
    '</div>' +
    '<div class="grid">' +
    numeric('tracking', 'Tracking (px)', l.tracking || 0, 0.5) +
    numeric('leading', 'Line height', l.leading || '', 0.05).replace(
      'type="number"',
      'type="number" placeholder="Auto"',
    ) +
    '</div>'
  );
}
function wireType(l) {
  on('font', (v) => changeLayer((a) => setTypeface(a, v)));
  act('browseFonts', fontDialog);
  on('weight', (v) => changeLayer((a) => (a.weight = Number(v))));
  for (const [k, lo, hi] of [
    ['px', 12, 1600],
    ['tracking', -200, 500],
    ['leading', 0.4, 5],
  ])
    on(k, (v) =>
      changeLayer((a) => (a[k] = k === 'leading' && !Number(v) ? 0 : clamp(+v, lo, hi))),
    );
  for (const k of ['italic', 'underline']) act(k, () => changeLayer((a) => (a[k] = !a[k])));
  for (const k of ['left', 'center', 'right'])
    act('text-' + k, () => changeLayer((a) => (a.align = k)));
}
function alignUI() {
  return (
    '<div class="alignment"><h3>' +
    (selection.size > 1 ? 'Align selection' : 'Align to artboard') +
    '</h3><div class="seg">' +
    ['leftedge', 'middle', 'rightedge', 'topedge', 'centerline', 'botedge']
      .map((k, i) =>
        toolButton(
          'align' + i,
          k,
          [
            'Align left',
            'Centre horizontally',
            'Align right',
            'Align top',
            'Centre vertically',
            'Align bottom',
          ][i],
        ),
      )
      .join('') +
    '</div></div>'
  );
}
function wireAlign() {
  for (let i = 0; i < 6; i++) act('align' + i, () => alignSelection(i));
}
function extraUI(l) {
  let out = '';
  if (l.kind === 'icon')
    out += opts(
      'iconstyle',
      'Icon style',
      [
        ['regular', 'Line'],
        ['fill', 'Fill'],
        ['duotone', 'Duotone'],
      ],
      l.text.split('-').pop(),
    );
  if (['image', 'vector'].includes(l.kind) && !l.hidden && l.opacity !== 0)
    out += button('designFromArt', 'Make a poster', 'studioSpark', 'border');
  if (l.kind === 'vector') out += vectorPanel(l);
  if (l.kind === 'image') {
    out +=
      button('editPhoto', 'Edit image', 'crop', 'primary') +
      button('cutPhoto', l.adjustments?.cutout ? 'Edit cutout' : 'Remove background', 'photo') +
      '<div class="grid">' +
      button('changePhoto', 'Replace', 'upload') +
      button('coverPage', 'Cover page', 'fit') +
      '</div>';
    const p = PHOTOS.find((p) => p.id === l.photoId);
    if (p) out += photoCredit(p);
  }
  if (['image', 'vector'].includes(l.kind))
    out += button('exportArtwork', 'Export layer', 'download');
  return (
    out +
    '<div class="grid">' +
    numeric('rotation', 'Rotation (°)', l.rotation || 0) +
    numeric('opacity', 'Opacity (%)', l.opacity ?? 100) +
    '</div>' +
    alignUI()
  );
}
function wireExtra(l) {
  wireAlign();
  if (desktopTools.matches) sharedProperties([l]);
  on('rotation', (v) => changeLayer((a) => (a.rotation = +v % 360)));
  on('opacity', (v) => changeLayer((a) => (a.opacity = clamp(+v, 0, 100))));
  if (l.kind === 'icon')
    on('iconstyle', (v) =>
      changeLayer((a) => (a.text = a.text.slice(0, a.text.lastIndexOf('-') + 1) + v)),
    );
  if (['image', 'vector'].includes(l.kind)) {
    if ($('designFromArt')) act('designFromArt', () => studioDialog());
    act('changePhoto', () => $('replaceImage').click());
    if (l.hidden) $('exportArtwork').hidden = true;
    else act('exportArtwork', () => exportMenu('layers'));
  }
  if (l.kind === 'vector') wireVector(l);
  if (l.kind === 'image') {
    act('editPhoto', () => openPhotoTools());
    act('cutPhoto', () => openPhotoTools(true));
    act('coverPage', () =>
      changeLayer((a, s) => {
        const scale = Math.max(1080 / a.w, SIZES[size] / a.h);
        a.w *= scale;
        a.h *= scale;
        a.cover = true;
        a.x = (1080 - a.w) / 2;
        a.y = (SIZES[size] - a.h) / 2;
        a.rotation = 0;
        s.layers.splice(s.layers.indexOf(a), 1);
        s.layers.unshift(a);
      }),
    );
  }
}
fileRead('replaceImage', (file) => importArtwork([file], undefined, layer()));
function multiPanel() {
  const layers = design().layers;
  const picked = layers.filter((l) => selection.has(l.id));
  const desktop = desktopTools.matches;
  const grouping = layerGroupAction(layers);
  const count = layers.filter((a) => selection.has(a.id) && !a.hidden).length;
  $('panel').innerHTML =
    '<div class="group"><div class="row"><h3>' +
    selection.size +
    ' layers</h3>' +
    button('done', 'Done', '', '') +
    '</div>' +
    (grouping ? button('groupLayers', grouping, 'layerFolder') : '') +
    (count
      ? button(
          'exportArtwork',
          count === 1 ? 'Export layer' : 'Export layers',
          'download',
          'primary',
        )
      : '') +
    (count < selection.size ? '<p class="sub">Hidden layers are excluded from export.</p>' : '') +
    (desktop ? '' : numeric('multiOpacity', uxText('Opacity (%)', 'Kelegapan (%)'), '')) +
    alignUI() +
    (selection.size >= 3
      ? button('evenX', 'Space horizontally', 'middle') +
        button('evenY', 'Space vertically', 'centerline')
      : '') +
    button('duplicate', 'Duplicate', 'copy') +
    button('delete', 'Delete selection', 'trash', 'border danger') +
    '<p class="sub">Shift-click objects to add or remove them. Drag any selected object to move them together.</p></div>';
  wireAlign();
  if (desktop) {
    sharedProperties(picked);
    layoutTools(picked);
  } else {
    wireMultiOpacity($('multiOpacity'), picked.filter((l) => !l.locked));
  }
  act('done', () => pick());
  if (grouping) act('groupLayers', grouping === 'Ungroup' ? ungroupLayers : groupLayers);
  if (count) act('exportArtwork', () => exportMenu('layers'));
  act('duplicate', () => {
    copyLayers();
    pasteLayers();
  });
  act('delete', removeLayer);
  if (selection.size >= 3) {
    act('evenX', () => distribute('x'));
    act('evenY', () => distribute('y'));
  }
}

function wireMultiOpacity(input, editable) {
  const opacity = new Set(editable.map(l => l.opacity ?? 100));
  input.defaultValue = opacity.size === 1 ? [...opacity][0] : '';
  input.min = 0;
  input.max = 100;
  input.disabled = !editable.length;
  if (opacity.size > 1) input.placeholder = uxText('Mixed', 'Berbeza');
  on(input.id, value => {
    if (!value) {
      input.value = input.defaultValue;
      return;
    }
    const next = clamp(Number(value), 0, 100);
    input.value = next;
    if (editable.every(l => (l.opacity ?? 100) === next)) return;
    changeLayer((_, scene) => {
      for (const l of scene.layers)
        if (selection.has(l.id) && !l.locked && (l.opacity ?? 100) !== next) l.opacity = next;
    });
  });
}

function sharedProperties(layers) {
  const multi = layers.length > 1;
  const tr = (en, ms) => uiLanguage === 'ms' ? ms : en;
  const mixed = tr('Mixed', 'Berbeza');
  const text = (l) => ['text', 'button'].includes(l.kind);
  const fields = [
    ['fill', tr('Fill', 'Isian'), (l) => !['image', 'vector'].includes(l.kind)],
    ['font', tr('Font', 'Fon'), text],
    ['px', tr('Size (px)', 'Saiz (px)'), text, 12, 1600],
    ['opacity', tr('Opacity (%)', 'Kelegapan (%)'), () => true, 0, 100],
    ['radius', tr('Radius (px)', 'Jejari (px)'), (l) => ['rect', 'button'].includes(l.kind), 0, 4096],
    ['stroke', tr('Stroke', 'Garis luar'), (l) => ['rect', 'button', 'ellipse'].includes(l.kind)],
  ];
  const grid = document.createElement('div');
  grid.className = 'grid sharedProperties';
  for (const [prop, title, accepts, min, max] of fields) {
    if (!multi && !['radius', 'stroke'].includes(prop)) continue;
    const targets = layers.filter((l) => !l.locked && accepts(l));
    if (!targets.length && prop !== 'opacity') continue;
    const paint = prop === 'fill' || prop === 'stroke';
    const values = new Set(targets.map((l) => paint ? parsePaint(l[prop] || '') || '' : l[prop] ?? (prop === 'opacity' ? 100 :
      prop === 'radius' ? (l.kind === 'button' ? l.h / 2 : 0) : '')));
    const value = values.size === 1 ? [...values][0] : '';
    const id = 'shared-' + prop;
    const name = title + (targets.length < layers.length ? ' · ' + targets.length : '');
    const chipId = id + 'Chip';
    grid.insertAdjacentHTML('beforeend', paint ? color(chipId, name, value) : prop === 'font'
      ? opts(id, name, [...(values.size > 1 ? [['', mixed]] : []), ...typefaces], value)
      : field(id, name, value === '' ? '' : Number(value.toFixed(2)), 'number'));
    const input = grid.querySelector('#' + (paint ? chipId + 'Hex' : id));
    input.id = id;
    input.disabled = !targets.length;
    if (values.size > 1) input.setAttribute('aria-description', mixed);
    if (paint) {
      const chip = grid.querySelector('#' + chipId);
      const none = 'linear-gradient(135deg, white 45%, #d23712 45% 55%, white 55%)';
      const [a, b] = values;
      const swatch = values.size > 1
        ? `linear-gradient(135deg, ${a || 'transparent'} 50%, ${b || 'transparent'} 50%), ${none}`
        : value || none;
      chip.value = value;
      chip.dataset.seed = a || b || '#000000';
      let previous;
      chip.style.setProperty('--paint', swatch);
      chip.setAttribute('aria-description', values.size > 1 ? mixed : value || tr('None', 'Tiada'));
      chip.oninput = () => {
        const restore = chip.value === value;
        input.value = (restore ? value : chip.value).toUpperCase();
        chip.style.setProperty('--paint', restore ? swatch : chip.value);
        const base = design();
        const scene = restore ? base : { ...base, layers: base.layers.map((l) =>
          selection.has(l.id) && !l.locked && accepts(l) ? { ...l, [prop]: chip.value } : l) };
        updatePoster(scene, patchRender(previous || base, scene));
        previous = restore ? null : scene;
      };
      chip.onchange = () => {
        previous = null;
        input.value = chip.value;
        input.onchange();
      };
      input.placeholder = values.size > 1 ? mixed : tr('None', 'Tiada');
      input.pattern = '#[0-9a-fA-F]{6}';
      input.title = tr('Colour code, e.g. #1532DB', 'Kod warna, contohnya #1532DB');
      input.required = prop === 'fill';
    } else if (prop !== 'font') {
      Object.assign(input, { min, max, step: 'any', placeholder: values.size > 1 ? mixed : '', required: true });
    }
    const apply = (next) => {
      if (prop === 'opacity' && targets.every((l) => (l.opacity ?? 100) === next)) return;
      changeLayer((_, scene) => {
        for (const l of scene.layers) {
          if (!selection.has(l.id) || l.locked || !accepts(l)) continue;
          if (prop === 'font') setTypeface(l, next);
          else if (prop === 'stroke' && !next) delete l.stroke;
          else if (prop !== 'opacity' || (l.opacity ?? 100) !== next) l[prop] = next;
        }
      });
    };
    if (min !== undefined) inspectorNumber(input, apply);
    else input.onchange = () => {
      if (!input.reportValidity() || (prop === 'font' && !input.value)) return;
      const focused = document.activeElement === input;
      apply(input.value);
      if (focused) $(id)?.focus({ preventScroll: true });
    };
  }
  if (grid.children.length) $('panel').querySelector('.alignment').before(grid);
}
