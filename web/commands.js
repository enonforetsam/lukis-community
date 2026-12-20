function uxText(en, ms) {
  return uiLanguage === 'ms' ? ms : en;
}

// One offline search for operations, assets and every artboard in this file.
function commandMenu(projectOnly = false) {
  projectOnly = projectOnly === true;
  dialog(
    projectOnly ? uxText('Find in project', 'Cari dalam projek') : 'Quick actions',
    '<div class="search">' +
      icon('search') +
      '<input id="findAction" role="searchbox" aria-controls="choices" autocomplete="off" placeholder="Search tools, assets or designs" aria-label="Search tools, assets or designs"></div><div id="choices" role="group" aria-label="Matching actions"></div><p class="keyHint"><kbd>↑</kbd> <kbd>↓</kbd> Navigate <kbd>Enter</kbd> Choose <kbd>Esc</kbd> Close</p>',
  );
  const query = $('findAction'),
    list = $('choices');
  const pageText = new Map();
  if (projectOnly) {
    list.setAttribute('aria-label', uxText('Matching designs', 'Reka bentuk sepadan'));
    $('dialogBody').querySelector('.keyHint').innerHTML = uxText('<kbd>↑</kbd> <kbd>↓</kbd> Navigate <kbd>Enter</kbd> Choose <kbd>Esc</kbd> Close', '<kbd>↑</kbd> <kbd>↓</kbd> Navigasi <kbd>Enter</kbd> Pilih <kbd>Esc</kbd> Tutup');
    // The modal freezes edits. Index only stored scenes, not generated campaign artwork.
    for (const b of boardMap.values()) {
      const scene = doc.scenes[b.id];
      pageText.set(b.id, scene ? scene.layers.flatMap(l => [l.name, l.kind === 'text' || l.kind === 'button' ? l.text : '']).join(' ')
        : [b.p.price_myr, b.p['cta_' + b.lang]].join(' '));
    }
    query.placeholder = uxText('Search designs and text', 'Cari reka bentuk dan teks');
    query.setAttribute('aria-label', query.placeholder);
  }
  function commandRow([id, title, glyph, description, action, terms, shortcut]) {
    return [title, glyph, action, description + ' ' + (id === 'themes' ? 'appearance color mode dark light orange pink neon font typeface type full ' + editorThemeNames.join(' ') : terms || ''), shortcut];
  }
  const grouping = layerGroupAction();
  const ops = [
    ...(grouping ? [[['Group', 'Ungroup'].includes(grouping) ? grouping + ' layers' : grouping,
      'layerFolder', grouping === 'Ungroup' ? ungroupLayers : groupLayers,
      'folder layers', grouping === 'Ungroup' ? 'Ctrl Shift G' : 'Ctrl G']] : []),
    ...(undo.length ? [['Undo', 'undo', () => $('undo').click(), 'back', 'Ctrl Z']] : []),
    ...(redo.length ? [['Redo', 'redo', () => $('redo').click(), 'forward', 'Ctrl Shift Z']] : []),
    ['Art Director', 'studioSpark', () => directorOpen(), 'plan nodes assistant claude campaign chat'],
    ['Connect AI', 'link', () => connectAI(), 'claude codex mcp assistant pair disconnect'],
    ['New design', 'plus', () => newBoardDialog(), 'blank create artboard reka bentuk baharu'],
    ['Add text', 'text', () => insert('text'), 'type heading label tambah teks', 'T'],
    [uxText('Find in project', 'Cari dalam projek'), 'search', () => commandMenu(true), 'find in project cari dalam projek'],
    ...contextCommands(),
    [uxText('Copy style', 'Salin gaya'), 'copy', copyStyle, 'copy style properties salin gaya', 'Ctrl Alt C'],
    [uxText('Paste style', 'Tampal gaya'), 'copy', pasteStyle, 'paste style properties tampal gaya', 'Ctrl Alt V'],
    ...arrangeCommands(),
    ...designActions().map(commandRow),
    ['Upload images and SVGs', 'upload', () => $('image').click(), 'photo import png jpg webp vector bulk muat naik'],
    [uxText('Print · PDF', 'Cetak · PDF'), 'download', () => exportMenu('pdf'), 'print cetak pdf'],
    [uxText('Background colour', 'Warna latar'), 'paletteKit', () => {
      if (main.classList.contains('focusOnly')) toggleFocus();
      go(key(), false);
      side('right');
      pickColour($('bg'));
    }, 'background colour color warna latar belakang'],
    ['Dither', 'dither', showDither, 'dithering pixel print texture artboard mono duotone effect'],
    ['Artwork palettes', 'paletteKit', showArtworkPalettes, 'theme colour color scheme recolour design'],
    ['Preview design', 'play', () => previewDesign(), 'present pratonton', 'P'],
    ...(!standalone()
      ? [
          [
            'Compare 6 versions',
            'grid',
            () => previewDesign(true),
            'review check languages sizes campaign',
          ],
        ]
      : []),
    ['Fit current design', 'fit', centerBoard, 'zoom page', '0'],
    ['Show all designs', 'grid', overview, 'zoom overview', 'Shift 1'],
    ['Alignment guides', 'guides', manageGuides, 'snap lines'],
    ['Open project', 'open', () => $('open').click(), 'lukis file json buka projek'],
    ['Review changes', 'pages', () => $('reviewFile').click(), 'agent mcp incoming compare lukis file'],
    ['Import CSV', 'box', () => $('csv').click(), 'campaign products'],
    ['Export', 'download', exportMenu, 'download muat turun eksport png svg zip json jpg webp pdf layers transparent'],
    ['Save project', 'save', () => $('save').click(), 'file download muat turun simpan projek'],
    [
      'Layers',
      'layers',
      () => {
        if (main.classList.contains('focusOnly')) toggleFocus();
        $('showLayers').click();
      },
      'lock reorder hide lapisan',
    ],
    ...selectSameActions().map(({ title, icon, run, disabled }) => [title, icon, run, 'match similar sepadan', '', disabled]),
    ...studioActions(false).map(commandRow),
    ['Keyboard shortcuts', 'help', help, 'help', '?'],
    ...rail.map(([id, title, ic]) => [title, ic, () => openSection(id), 'library browse']),
    ...(!narrow() ? [['Toggle panels', 'expand', toggleFocus, 'focus mode', 'Shift F']] : []),
    ...(selected && selection.size === 1
      ? [
          ['Edit ' + label(layer()), 'pencil', editCurrent, 'crop edit'],
          ...(layer()?.kind === 'image' ? [['Remove background', 'crop', () => openPhotoTools(true), 'select subject cutout erase mask transparent']] : []),
          [
            'Duplicate layer',
            'copy',
            () => {
              copyLayers();
              pasteLayers();
            },
            'copy',
          ],
          ['Lock layer', 'lock', lockCurrent, 'protect'],
          ['Centre horizontally', 'middle', () => alignSelection(1), 'center align'],
          ['Centre vertically', 'centerline', () => alignSelection(4), 'center align'],
        ]
      : []),
  ];
  let cursor = 0;
  const mark = () => {
    Array.from(list.children).forEach((b, i) => {
      b.classList.toggle('cursor', i === cursor);
      b.setAttribute('aria-current', String(i === cursor));
      b.tabIndex = i === cursor ? 0 : -1;
    });
    const b = list.children[cursor];
    if (b) {
      b.scrollIntoView({ block: 'nearest' });
      query.setAttribute('aria-activedescendant', b.id);
    }
  };
  function populate() {
    query.removeAttribute('aria-activedescendant');
    const words = searchText(query.value).trim().split(/\s+/);
    const match = (s) => {
      const text = searchText(s);
      return words.every((w) => text.includes(w));
    };
    const rows = [];
    function collect(name, desc, markup, fn, terms = '', matched = false, disabled = false) {
      if (rows.length >= 44 || (!matched && !match(name + ' ' + interfaceLabel(name) + ' ' + terms))) return;
      const b = document.createElement('button');
      b.id = 'result' + rows.length;
      b.disabled = disabled;
      b.innerHTML =
        '<i>' +
        markup +
        '</i><span class="ellipsis">' +
        esc(name) +
        '</span><small>' +
        esc(desc) +
        '</small>';
      b.onclick = () => {
        closeDialog();
        fn();
      };
      b.onpointermove = () => {
        if (b.disabled) return;
        const i = rows.indexOf(b);
        if (cursor !== i) {
          cursor = i;
          mark();
        }
      };
      rows.push(b);
      return b;
    }
    // Prefer exact tool names over descriptions. Preserve the original order for ties.
    const rank = ([name]) => name.toLowerCase() === words.join(' ') ? 0 : match(name) ? 1 : 2;
    const ordered = words[0] ? ops.slice().sort((a,b) => rank(a) - rank(b)) : ops;
    if (!projectOnly) for (const [name, ic, fn, terms, key, disabled] of ordered)
      collect(name, key || 'Action', icon(ic), fn, terms, false, disabled);
    if (words[0] && !projectOnly) {
      for (const t of TEMPLATES) {
        const name = uiLanguage === 'ms' ? t.nameMs || t.ms || t.name : t.name;
        const b = collect(name, uiLanguage === 'ms' ? 'Templat' : 'Template', icon('library'),
          () => applyTemplate(t), 'template templat ' + templateSearchTerms(t));
        if (b) {
          b.lang = uiLanguage;
          b.dataset.template = t.id;
          b.querySelector('span').lang = uiLanguage === 'ms' && (t.nameMs || t.ms) ? 'ms' : 'en';
          b.querySelector('small').lang = uiLanguage;
        }
      }
      for (const [k, name] of typefaces) {
        const apply = selection.size === 1 && ['text', 'button'].includes(layer()?.kind);
        collect(name, apply ? 'Apply font' : 'Font', icon('text'), () => {
          if (apply) changeLayer((l) => setTypeface(l, k));
          else insert('text', '', 1, k);
        }, 'font type');
      }
      ensureCatalogue();
      const noun = /^(?:icon|ikon)\s+|\s+(?:icon|ikon)$/i;
      const icons = noun.test(query.value.trim());
      const pool = icons ? collectionState.all.filter(a => a.category === 'Icons') : collectionState.all;
      const subject = query.value.trim().replace(noun, '');
      const term = icons && /^kongsi$/i.test(subject) ? 'share' : subject;
      for (const item of assetSearch(term, pool, 16)) {
        const row = collect(item.name, item.photo ? 'Photo' : item.category === 'Icons' ? 'Icon' : 'Element',
          '<img class="elementPreview" alt="">', () => insertAsset(item), '', true);
        if (!row) break;
        loadAssetImage(row.querySelector('img'), item);
      }
    }
    if (projectOnly || words[0]) {
      for (const b of boardMap.values()) {
        if (rows.length >= 44) break;
        collect(
          boardTitle(b) + ' · ' + cap(b.size),
          uxText('Page', 'Halaman'),
          icon(b.size),
          () => go(b.id),
          b.id + ' ' + (b.lang === 'ms' ? 'Malay Bahasa Melayu' : 'English') +
            (pageText.get(b.id) || ''),
        );
      }
    }
    list.replaceChildren(...rows);
    cursor = rows.findIndex((b) => !b.disabled);
    if (!rows.length) {
      const p = document.createElement('p');
      p.setAttribute('role', 'status');
      p.textContent = projectOnly ? uxText('No matching designs.', 'Tiada reka bentuk sepadan.') : 'No matches. Try “text”, “guide” or a product code.';
      list.append(p);
      return;
    }
    list.scrollTop = 0;
    mark();
  }
  query.oninput = populate;
  query.onkeydown = (e) => {
    const enabled = Array.from(list.children, (b, i) => i).filter(i => list.children[i].matches('button:enabled'));
    const n = enabled.length;
    if (!n) return;
    if (e.key === 'Enter') {
      e.preventDefault();
      list.children[cursor]?.click();
    }
    if ((e.key === 'Home' || e.key === 'End') && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      cursor = enabled[e.key === 'Home' ? 0 : n - 1];
      mark();
    }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      cursor = enabled[(enabled.indexOf(cursor) + n + (e.key === 'ArrowDown' ? 1 : -1)) % n];
      mark();
    }
  };
  populate();
  query.focus();
}
function previewDesign(compare = false) {
  const pages = standalone()
    ? doc.boards.map((p) => boardMap.get(key(p, p.lang, p.size)))
    : langs.flatMap((l) => Object.keys(SIZES).map((z) => boardMap.get(key(row(), l, z))));
  let current = pages.findIndex((b) => b.id === key());
  dialog('Preview', '<div id="reviewStage"></div><div class="reviewControls"></div>');
  const controls = $('dialogBody').querySelector('.reviewControls'),
    stage = $('reviewStage');
  function paintPreview() {
    const focus = pages[current],
      group = compare ? pages : [focus];
    $('dialogTitle').textContent = compare
      ? 'Compare versions · ' + row().sku
      : 'Preview · ' + boardTitle(focus);
    stage.classList.toggle('compare', compare);
    stage.replaceChildren();
    for (const b of group) {
      const button = document.createElement('button');
      button.className = 'reviewCard' + (compare && b.id === key() ? ' active' : '');
      const problem = overflow(design(b.p, b.lang, b.size));
      const title =
        cap(b.size) + (b.p.independent ? '' : ' · ' + (b.lang === 'ms' ? 'Bahasa Melayu' : 'English'));
      button.title = 'Edit ' + title;
      button.innerHTML =
        '<img alt=""><span>' +
        esc(title) +
        (problem ? ' <strong class="danger">Check fit</strong>' : doc.approved[b.id] ? ' ✓' : '') +
        '</span>';
      button.firstChild.src = mini(b);
      button.onclick = () => {
        closeDialog();
        go(b.id);
      };
      stage.append(button);
    }
    controls.innerHTML =
      (standalone()
        ? ''
        : button(
            'compareToggle',
            compare ? 'Single preview' : 'Compare 6',
            compare ? 'portrait' : 'grid',
            'border',
          )) +
      (compare
        ? '<small>Choose a design to edit it.</small>'
        : '<div class="reviewNav">' +
          toolButton('previousPreview', 'prev', 'Previous design') +
          '<span>' +
          (current + 1) +
          ' / ' +
          pages.length +
          '</span>' +
          toolButton('nextPreview', 'next', 'Next design') +
          '</div>') +
      button('editPreview', compare ? 'Back to canvas' : 'Edit design', 'pencil', 'primary');
    if (!standalone())
      act('compareToggle', () => {
        compare = !compare;
        paintPreview();
        $('compareToggle').focus();
      });
    if (!compare) {
      for (const [id, d] of [
        ['previousPreview', -1],
        ['nextPreview', 1],
      ]) {
        $(id).disabled = pages.length < 2;
        act(id, () => {
          current = (current + d + pages.length) % pages.length;
          paintPreview();
          $(id).focus();
        });
      }
    }
    act('editPreview', () => {
      closeDialog();
      if (!compare) go(focus.id);
    });
  }
  $('modal').onkeydown = (e) => {
    if (!compare && ['ArrowRight', 'ArrowLeft'].includes(e.key)) {
      e.preventDefault();
      $(e.key === 'ArrowRight' ? 'nextPreview' : 'previousPreview').click();
    }
  };
  paintPreview();
}
