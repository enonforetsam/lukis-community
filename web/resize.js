// Tools are available from the same menus on the canvas, desktop and mobile.
function designActions() {
  return [
    [
      'brandOnce',
      brandWords('Brand', 'Jenama'),
      'brandKit',
      brandWords('Review colours, fonts and logo by role.', 'Semak warna, fon dan logo mengikut peranan.'),
      () => brandKit.show(),
      'brand role paper ink accent logo jenama',
    ],
    [
      'resize',
      'Smart resize',
      'resizePage',
      'Adapt a design to square, portrait or story.',
      () => resizeDialog(),
      'resize artboard change format copy',
    ],
    [
      'brand',
      'Brand Kit',
      'brandKit',
      'Manage colours, type styles, variables and logos.',
      () => brandKitDialog(),
      'brand kit swatch color font',
    ],
    [
      'components',
      'Components',
      'component',
      'Create a component or insert a linked copy.',
      () => componentsDialog(),
      'instance reusable group',
      /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘ ⌥ K' : 'Ctrl Alt K',
    ],
    [
      'layout',
      'Auto Layout',
      'autoLayout',
      'Arrange layers in a row or column.',
      () => autoLayoutDialog(),
      'autolayout spacing gap padding stack align',
      'Shift A',
    ],
  ];
}
function contextCommands() {
  const single = selection.size === 1 && layer();
  return [
    ...(single && ['text', 'button'].includes(single.kind)
      ? [
          [
            'Preview fonts',
            'text',
            () => fontDialog(),
            'typography typeface tracking leading weight',
          ],
          ['Edit text', 'pencil', editCurrent, 'inline type', 'Enter'],
        ]
      : []),
    ['Text variables', 'link', () => brandKitDialog('text'), 'brand variable bind copy'],
  ];
}
function contextTools(l, multi) {
  const type = !multi && ['text', 'button'].includes(l.kind);
  return (
    (type ? toolButton('objFont', 'text', 'Preview fonts') : '') +
    (multi || (l.flow && !type)
      ? toolButton('objLayout', 'autoLayout', 'Auto Layout (Shift A)')
      : '') +
    toolButton('objComponent', 'component', 'Components') +
    (!multi ? toolButton('objKit', 'brandKit', 'Brand Kit') : '')
  );
}
function wireContextTools() {
  $('objEdit').ariaLabel = $('objEdit').textContent.trim();
  if ($('objFont')) act('objFont', () => fontDialog());
  if ($('objLayout')) act('objLayout', () => autoLayoutDialog());
  if ($('objKit')) act('objKit', () => brandKitDialog());
  act('objComponent', () => componentsDialog());
}

// Keep a template's format-specific geometry wherever the original frame is
// untouched. A user's custom content, colours, photos and stacking order win.
function resizeReferences(scene, target) {
  const template = findTemplate(scene.template);
  if (template?.platform || (!template && scene.template)) return;
  const reference = (z) => {
    const base = make(row(), scene.lang, z);
    const s = template ? template.build(base) : base;
    return new Map(s.layers.map((a) => [a.id, a]));
  };
  const originalSize = scene.size,
    old = reference(originalSize),
    next = reference(target);
  let portrait;
  function matches(layer, frame, yScale = 1) {
    return frame && frame.kind === layer.kind &&
      ['x', 'y', 'w', 'h', 'rotation'].every((key) => {
        const factor = key === 'y' || key === 'h' ? yScale : 1;
        return Math.abs((frame[key] || 0) * factor - (layer[key] || 0)) <= 0.001;
      });
  }
  return (l) => {
    const id = l.id.replace(/^fixed-(title|price|cta)$/, '$1');
    const a = old.get(id),
      b = next.get(id);
    if (!a || !b || a.kind !== l.kind || b.kind !== l.kind || l.layerGroup || l.flow || l.component) return;
    if (!matches(l, a)) {
      // Older saved templates stretched portrait frames vertically. Recognise
      // those exact frames on Adapt only, leaving hand-positioned layers alone.
      if (!template || originalSize === 'portrait') return;
      portrait ??= reference('portrait');
      if (!matches(l, portrait.get(id), SIZES[originalSize] / SIZES.portrait)) return;
    }
    return { x: b.x, y: b.y, w: b.w, h: b.h, scale: l.px && a.px ? b.px / a.px : 1 };
  };
}

function resizedScene(scene, target, method) {
  if (!Object.hasOwn(SIZES, target)) throw Error('Choose a valid format.');
  const s = copyScene(scene);
  if (s.size === target) return s;
  const groups = new Map();
  const items = s.layers.map(({ x, y, w, h, kind, rotation, flow, component, layerGroup }) => {
    const id = layerGroup?.id || component?.group || flow?.id;
    if (id && !groups.has(id)) groups.set(id, groups.size + 1);
    return { x, y, w, h, kind, rotation, cluster: groups.get(id) || 0 };
  });
  const plan = call({ op: 'resize', from: s.size, to: target, method, items });
  const reference = method === 'adapt' && resizeReferences(s, target);
  s.size = target;
  s.layers.forEach((l, i) => {
    const { x, y, w, h, scale } = (reference && reference(l)) || plan[i];
    Object.assign(l, { x, y, w, h });
    if (l.px && !l.brandLinks?.type) l.px = clamp(l.px * scale, 1, 1600);
    if (l.flow)
      for (const k of ['gap', 'pad']) l.flow[k] = clamp(Math.round(l.flow[k] * scale), 0, 2000);
  });
  reflowScene(s);
  return s;
}

function resizeDialog() {
  const source = copyScene(design()),
    current = key(),
    name = row()['name_' + source.lang];
  const ms = source.lang === 'ms';
  const text = (en, malay) => ms ? malay : en;
  const sizeName = z => ms ? ({ square: 'Petak', portrait: 'Potret', story: 'Cerita',
    product: 'Produk', cover: 'Muka depan', event: 'Acara', post: 'Siaran',
    banner: 'Sepanduk', header: 'Pengepala' }[z] || cap(z)) : cap(z);
  const title = text('Smart resize', 'Ubah saiz pintar');
  const showError = e => {
    dialog(text('Check your changes', 'Semak perubahan anda'),
      '<p id="resizeError" class="danger">' + esc(e.message || e) + '</p>' +
      button('okay', text('Go back', 'Kembali'), '', 'border'), source.lang);
    $('okay').onclick = closeDialog;
    $('okay').setAttribute('aria-describedby', 'resizeError');
    $('okay').focus();
  };
  const targets = Object.keys(SIZES).filter((z) => z !== source.size);
  const selectedSizes = new Set([targets[0]]);
  const social = targets.length === 3;
  const formatName = social ? sizeName : z => uxText(cap(z), {square:'Segi empat sama', portrait:'Potret', story:'Cerita'}[z] || cap(z));
  const linked = source.brandBackground || source.layers.some((l) => l.brandLinks);
  const note = source.layers.some((l) => l.component)
    ? text('Copies detach components and CSV fields.', 'Salinan tidak lagi dipautkan kepada komponen dan medan CSV.') +
      (linked ? text(' Brand links stay.', ' Pautan jenama dikekalkan.') : '')
    : linked
      ? text('Copies keep brand links. The original stays as it is.', 'Salinan mengekalkan pautan jenama. Reka bentuk asal tidak berubah.')
      : text('Create editable copies and keep the original.', 'Cipta salinan yang boleh disunting tanpa mengubah reka bentuk asal.');
  let method = 'adapt';
  const copies = new Map(),
    urls = new Set();
  const release = () => {
    for (const url of urls) URL.revokeObjectURL(url);
    urls.clear();
  };
  const cards = targets
    .map(
      (z) => `
    <button class="resizeCard" id="resize-${z}" aria-pressed="false" type="button">
      <span class="resizeStage"><img alt="" id="resizeArt-${z}"></span>
      <span class="resizeMeta"><span><b>${formatName(z)}</b><small>1080 × ${SIZES[z]} px</small></span>
        <i>${icon('check')}</i></span>
    </button>`,
    )
    .join('');
  dialog(
    title,
    `
    <section id="resizeStudio" lang="${ms ? 'ms' : 'en'}">
      <div id="resizeContent">
      <div class="resizeSource">${icon(source.size)}<b class="ellipsis">${esc(name)}</b>
        <span>${formatName(source.size)} · ${(socialSizes[source.size] || [1080, SIZES[source.size]]).join(' × ')}</span></div>
      <div id="resizeGrid" role="group" aria-label="${text('Formats to create', 'Format untuk dicipta')}">${cards}</div>
      <div class="resizeHow">
        <div class="seg" role="group" aria-label="${text('Layout method', 'Kaedah susun atur')}">
          <button type="button" id="adaptResize">${icon('resizePage')} ${text('Adapt', 'Sesuaikan')}</button>
          <button type="button" id="fitResize">${icon('fit')} ${text('Fit', 'Muatkan')}</button>
        </div>
        <p id="resizeHelp"></p>
      </div>
      <p id="resizeWarning" role="alert" class="danger" hidden></p>
      <p id="resizeStatus" role="status"></p>
      </div>
      <div class="resizeBottom">
        ${button('resizeCreate', text('Create copy', 'Cipta salinan'), 'plus', 'primary')}
      </div>
    </section>`,
    source.lang,
  );
  $('modal').addEventListener('close', release, { once: true });
  const revealFormat = target => {
    const card = target?.closest('.resizeCard');
    if (card && getComputedStyle($('resizeContent')).overflowY === 'auto')
      card.querySelector('.resizeMeta').scrollIntoView({ block: 'nearest' });
  };
  $('resizeGrid').addEventListener('focusin', event => revealFormat(event.target));
  revealFormat(document.activeElement);
  function update() {
    const count = selectedSizes.size,
      create = $('resizeCreate');
    for (const z of targets) {
      $('resize-' + z).setAttribute('aria-pressed', String(selectedSizes.has(z)));
    }
    create.disabled = !count || [...selectedSizes].some(z => !copies.has(z));
    const copyLabel = ms
      ? (count > 1 ? `Cipta ${count} salinan` : 'Cipta salinan')
      : count > 2 ? `Create ${count} copies` : count === 2 ? 'Create both copies' : 'Create copy';
    const compact = social || !count || matchMedia('(max-width: 980px)').matches;
    create.innerHTML = icon('plus') + (compact ? copyLabel :
      uxText('Create ', 'Cipta ') + targets.filter(z => selectedSizes.has(z)).map(formatName).join(' + '));
    const scope = uxText(count === 1 ? '1 copy' : count + ' copies', count + ' salinan');
    $('resizeStatus').textContent = count ? (social ? note : scope + ' · ' + note) : text('Select a format to continue.', 'Pilih format untuk meneruskan.');
    const warnings = [...selectedSizes].filter((z) => copies.get(z)?.overflow);
    $('resizeWarning').hidden = !warnings.length;
    $('resizeWarning').textContent = warnings.length
      ? text('Check text fit in ' + warnings.join(' and ') + '. Try the other layout method.',
        'Semak sama ada teks muat dalam ' + warnings.map(sizeName).join(' dan ') + '. Cuba kaedah susun atur yang lain.')
      : '';
  }
  function preview(next) {
    release();
    copies.clear();
    update();
    method = next;
    for (const mode of ['adapt', 'fit']) {
      const b = $(mode + 'Resize');
      b.classList.toggle('active', mode === method);
      b.setAttribute('aria-pressed', String(mode === method));
    }
    $('resizeHelp').textContent =
      method === 'adapt'
        ? text('Adjust spacing and type to use the new format.', 'Laraskan jarak dan teks mengikut format baharu.')
        : text('Centre the whole design and keep its proportions.', 'Letakkan seluruh reka bentuk di tengah tanpa mengubah nisbahnya.');
    try {
      for (const z of targets) {
        const scene = resizedScene(source, z, method);
        const svg = render(scene);
        const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
        urls.add(url);
        $('resizeArt-' + z).src = url;
        copies.set(z, { scene, overflow: svg.includes('data-overflow="true"') });
      }
      update();
    } catch (e) {
      release();
      showError(ms ? Error('Pratonton tidak dapat disediakan. Buka Ubah saiz pintar semula untuk mencuba lagi.') : e);
    }
  }
  for (const z of targets)
    act('resize-' + z, () => {
      if (selectedSizes.has(z)) selectedSizes.delete(z);
      else selectedSizes.add(z);
      update();
    });
  for (const mode of ['adapt', 'fit']) act(mode + 'Resize', () => preview(mode));
  act('resizeCreate', () => {
    if (!selectedSizes.size) return;
    try {
      if (current !== key() || !sameValues(design(), source))
        throw Error(text('The design changed. Open Smart resize again to refresh the previews.',
          'Reka bentuk telah berubah. Buka Ubah saiz pintar semula untuk mengemas kini pratonton.'));
      const pieces = targets
        .filter((z) => selectedSizes.has(z))
        .map((z) => {
          const title = [...name].slice(0, 54).join('') + ' · ' + sizeName(z);
          return independentCopy(copies.get(z).scene, title);
        });
      closeDialog();
      insertBoardSet(pieces);
      if (row() === pieces[0].product)
        toast(ms
          ? `${pieces.length} salinan yang boleh disunting telah dicipta`
          : pieces.length === 1 ? 'Created an editable copy' : `Created ${pieces.length} editable copies`);
    } catch (e) {
      showError(e);
    }
  });
  preview('adapt');
  $('resize-' + targets[0])?.focus({ preventScroll: true });
}
