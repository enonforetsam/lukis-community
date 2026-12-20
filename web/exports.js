// Plan a batch before allocating image buffers. Use the same names for preview
// and download, even when two original files differed only by case or extension.
const outputTypes = {
  png: ['PNG', 'image/png'],
  svg: ['SVG', 'image/svg+xml'],
  jpg: ['JPG', 'image/jpeg'],
  webp: ['WebP', 'image/webp'],
  pdf: ['PDF', 'application/pdf'],
  json: ['JSON', 'application/json'],
};
icons.share ??= 'M12 15V3m-5 5 5-5 5 5M5 12v8h14v-8';
// Safari only opens the share sheet inside a fresh tap, and rendering is async.
// So phones render first, then offer a Share button the user taps.
function canShareFiles(files) {
  try {
    return (
      typeof navigator.share === 'function' &&
      navigator.canShare?.({
        files: files || [new File([new Uint8Array(1)], 'Lukis.png', { type: 'image/png' })],
      }) === true
    );
  } catch {
    return false;
  }
}
function outputStem(input) {
  const clean = String(input)
    .normalize('NFC')
    .replace(/[\x00-\x1f\x7f-\x9f/\\:*?"<>|\u202a-\u202e\u2066-\u2069]/g, '-')
    .replace(/\s+/g, ' ')
    .replace(/^[.\s-]+|[.\s]+$/g, '');
  // At most 180 UTF-8 bytes, leaving room for suffixes on common filesystems.
  const stem =
    Array.from(clean)
      .slice(0, 100)
      .join('')
      .replace(/[\s.]+$/g, '') || 'Design';
  let head = stem;
  while (enc.encode(head).length > 180) head = Array.from(head).slice(0, -1).join('');
  return /^(con|aux|prn|nul|com\d|lpt\d)(\.|$)/i.test(head) ? '_' + head : head;
}
function exportNames(items, pattern) {
  const used = new Set(),
    next = new Map();
  const custom = pattern.trim().replace(/\.(png|svg|jpg|jpeg|webp|pdf|json|zip)$/i, '');
  return items.map(({ b, layer }, index) => {
    const name = layer ? label(layer) : b.p.independent ? b.p.name_en : b.id;
    const values = {
      name,
      n: String(index + 1).padStart(2, '0'),
      lang: b.lang,
      size: b.size,
      sku: b.p.sku,
    };
    const base = outputStem(
      custom ? custom.replace(/\{(name|n|lang|size|sku)\}/g, (_, k) => values[k]) : name,
    );
    const id = base.toLowerCase();
    let stem = base,
      n = next.get(id) || 2;
    while (used.has(stem.toLowerCase())) stem = base + '-' + n++;
    next.set(id, n);
    used.add(stem.toLowerCase());
    return stem;
  });
}
function exportChoices() {
  const current = board();
  const visible = design()
    .layers.filter((l) => !l.hidden)
    .map((layer) => ({ b: current, layer }));
  const picked = visible.filter(({ layer }) => selection.has(layer.id));
  const campaign = doc.products.flatMap((p) =>
    langs.flatMap((l) => Object.keys(SIZES).map((z) => ({ b: boardMap.get(key(p, l, z)) }))),
  );
  const changes = new Set(doc.csvChanges || []);
  const extra = (doc.boards || []).map((p) => ({ b: boardMap.get(key(p, p.lang, p.size)) }));
  // Copies may retain metadata, but only the original SKU belongs to the set.
  const membership = (p) => {
    const c = p.carousel;
    return p.independent && c && typeof c.id === 'string' && c.id &&
      c.sku === p.sku && Number.isInteger(c.slide) && c.slide >= 0 ? c : null;
  };
  const set = membership(current.p);
  const carousel = set ? extra.filter(({ b }) => membership(b.p)?.id === set.id)
    .sort((a, b) => a.b.p.carousel.slide - b.b.p.carousel.slide) : [];
  const choices = {
    one: ['Current design', [{ b: current }]],
    layers: ['Selected layers', picked],
    carousel: [uiLanguage === 'ms' ? 'Set slaid ini' : 'Current carousel', carousel],
    visible: ['All visible layers', visible],
    six: ['This product', standalone() ? [] : campaign.filter(({ b }) => b.p.sku === sku)],
    boards: ['Extra artboards', extra],
    all: ['All products', campaign],
    changes: ['Last import', campaign.filter(({ b }) => changes.has(b.id))],
  };
  return Object.fromEntries(Object.entries(choices).filter(([, [, list]]) => list.length));
}
function exportInspected(ids) {
  const boards = [...new Set(ids)].filter((id) => boardMap.has(id) && doc.approved[id]);
  if (!boards.length) return error('Approve at least one design first.');
  exportMenu('inspected', boards);
}
let exportRunning = false;
function exportMenu(requested, ids) {
  if (exportRunning) {
    toast('An export is already in progress.');
    return false;
  }
  const choices = exportChoices();
  if (requested === 'inspected')
    choices.inspected = ['Approved selection', ids.map((id) => ({ b: boardMap.get(id) }))];
  const initial =
    requested === 'inspected'
      ? 'inspected'
      : choices.layers && (requested === 'layers' || choices.layers[1].length > 1)
        ? 'layers'
        : 'one';
  const scopes = Object.entries(choices).map(([id, [text, list]]) => {
    text = interfaceLabel(text);
    if (list[0].layer) return [id, text + ' (' + list.length + ')'];
    if (id === 'carousel') return [id, text + ' · ' + list.length +
      (uiLanguage === 'ms' ? ' slaid' : list.length === 1 ? ' slide' : ' slides')];
    return [
      id,
      text + (id === 'one' ? '' : ' · ' + list.length + (uiLanguage === 'ms' ? ' reka bentuk' : list.length === 1 ? ' design' : ' designs')),
    ];
  });
  const phone = matchMedia('(max-width: 600px)').matches;
  const exportWord = phoneWord;
  const exported = n => exportWord(n === 1 ? 'File exported' : n + ' files exported', n + ' fail dieksport');
  const formatChoice = (id, text = outputTypes[id][0]) =>
    `<label><input type="checkbox" name="format" value="${id}" id="out-${id}"${id === (requested === 'pdf' ? 'pdf' : 'png') ? ' checked' : ''}><span>${text}</span></label>`;
  const formats = phone
    ? formatChoice('png', phoneWord('For social (PNG)', 'Media sosial (PNG)')) +
      formatChoice('pdf', phoneWord('For print (PDF)', 'Untuk cetakan (PDF)')) +
      phoneMotionButton('exportMotion') +
      '<details id="moreFormats"><summary>' + phoneWord('More formats', 'Format lain') +
      '<span id="extraTypes"></span></summary><div>' +
      ['webp', 'svg', 'jpg', 'json'].map((id) => formatChoice(id)).join('') +
      '</div></details>'
    : Object.keys(outputTypes).map((id) => formatChoice(id)).join('');
  const scales = [1, 2, 4]
    .map(
      (n) =>
        '<label><input type="radio" name="density" value="' +
        n +
        '"' +
        (n === 1 ? ' checked' : '') +
        '><span>' +
        n +
        '×</span></label>',
    )
    .join('');
  const sharing = narrow() && canShareFiles();
  dialog(
    'Export files',
    '<form id="exportForm">' +
      (phone ? '<div id="exportFields"><fieldset id="exportOptions">' : '<fieldset id="exportFields">') +
      opts('scope', 'Export from', scopes, initial) +
      '<fieldset class="ex-options" id="outTypes"><legend>' +
      (phone ? phoneWord('File types', 'Jenis fail') : 'File types') + '</legend>' +
      formats +
      '</fieldset>' +
      '<button type="button" class="border" id="pdfOnly">' + uxText('PDF only', 'PDF sahaja') + '</button>' +
      '<div class="ex-settings">' +
      '<fieldset class="ex-options" id="outSize"><legend>Resolution</legend>' +
      scales +
      '</fieldset>' +
      '<label id="outAlpha"><input type="checkbox" id="transparent"><span id="alphaText">Transparent background</span></label>' +
      '</div>' +
      '<div id="outNotes" class="ex-hint"></div>' +
      '<div class="ex-name"><label for="outName">File name</label>' +
      '<input type="text" id="outName" maxlength="100" autocomplete="off" spellcheck="false" aria-describedby="outPattern">' +
      '<div id="outPattern" class="ex-hint">Use {name} for the original name or {n} for a number.</div></div>' +
      advancedExportFields() +
      '<button type="button" id="exportCheck" hidden></button>' +
      (phone ? '</fieldset></div>' : '</fieldset>') +
      '<div class="ex-receipt"><div id="outPreview" aria-hidden="true"></div>' +
      '<div class="ex-totals" role="status"><strong id="outCount"></strong><small id="outExample"></small></div>' +
      '</div>' +
      '<div id="outError" class="alert" role="alert" hidden></div>' +
      '<div id="outProgress" hidden><progress id="progress" aria-label="Files prepared"></progress>' +
      '<span id="outStatus" hidden></span>' +
      '<button type="button" id="outBackground" class="border">Keep editing</button>' +
      '<button type="button" id="outCancel" class="border">Cancel</button></div>' +
      '<button type="submit" id="go" class="primary"></button>' +
      (sharing
        ? '<button type="submit" id="goDownload" class="border" hidden></button>' +
          '<p id="shareNote" class="ex-hint ex-share" role="status"></p>'
        : '') +
      '</form>',
  );
  if ($('exportMotion')) $('exportMotion').onclick = phoneMotion;
  const form = $('exportForm'),
    fields = $('exportOptions') || $('exportFields'),
    submit = $('go'),
    scope = $('scope'),
    transparent = $('transparent'),
    filename = $('outName'),
    warning = $('outError'),
    progress = $('progress'),
    counter = $('outCount'),
    example = $('outExample');
  if (phone) {
    // Chromium drops touch scrolls starting in gaps of a scrollable fieldset.
    const scroller = $('exportFields');
    const showContinuation = () => scroller.classList.toggle('more-below',
      scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop > 1);
    scroller.addEventListener('scroll', showContinuation, { passive: true });
    const sizes = new ResizeObserver(showContinuation);
    sizes.observe(scroller);
    sizes.observe(fields);
    $('modal').addEventListener('close', () => sizes.disconnect(), { once: true });
  }
  let previousScope, lastPreview;
  const items = () => choices[scope.value][1];
  const types = () =>
    [...form.querySelectorAll('[name="format"]:checked')].map((input) => input.value);
  const scale = () => Number(form.elements.density.value);
  const hasAlpha = () => !transparent.disabled && transparent.checked;
  function inform(message) {
    warning.textContent = message;
    warning.hidden = !message;
  }
  function preview(list, alpha) {
    const hasClearPixels = alpha && types().some((t) => ['png', 'webp', 'svg'].includes(t));
    const cacheKey = scope.value + '/' + alpha + '/' + hasClearPixels;
    if (lastPreview === cacheKey) return;
    lastPreview = cacheKey;
    const tray = $('outPreview');
    tray.replaceChildren();
    tray.classList.toggle('alpha', hasClearPixels);
    const frames = list.slice(0, 3);
    for (const { b, layer } of frames) {
      const img = new Image();
      img.alt = '';
      tray.append(img);
      requestAnimationFrame(() => {
        if (!img.isConnected || !$('modal').open) return;
        try {
          const frame = exportFrame(design(b.p, b.lang, b.size), layer, alpha, true);
          img.src = thumbSvg(frame.svg);
        } catch {
          // Even a page with overflowing text can be saved as editable JSON.
          img.src = mini(b);
        }
      });
    }
  }
  function update() {
    const list = items(),
      first = list[0],
      pick = !!first.layer;
    const formats = types(),
      count = list.length * formats.length;
    if (phone) {
      // Presets can select formats while the disclosure is closed.
      const extra = formats.filter((id) => id !== 'png' && id !== 'pdf');
      $('extraTypes').textContent = extra.length ? ' · ' + extra.map((id) => outputTypes[id][0]).join(', ') : '';
    }
    if (previousScope !== scope.value) {
      transparent.checked = pick;
      previousScope = scope.value;
    }
    const sized = formats.some((t) => ['png', 'jpg', 'webp', 'pdf'].includes(t));
    const alpha = formats.some((t) => ['png', 'webp', 'svg'].includes(t));
    $('outSize').disabled = !sized;
    transparent.disabled = !(alpha || sized);
    $('alphaText').textContent = !alpha && sized ? 'White background' : 'Transparent background';
    $('outAlpha').classList.toggle('inactive', transparent.disabled);
    const notes = [];
    if (pick && design().dither) notes.push('Export the full design to include Dither.');
    if (formats.includes('pdf')) notes.push('PDF saves one flattened page per file.');
    if (alpha && (formats.includes('jpg') || formats.includes('pdf')) && hasAlpha())
      notes.push('JPG and PDF use white behind transparent areas.');
    if (formats.includes('svg') && !sized)
      notes.push('SVG scales to any size. Photos stay raster images.');
    if (formats.includes('json'))
      notes.push('Editable JSON keeps the original page settings and photo data.');
    $('outNotes').textContent = notes.join(' ');
    filename.placeholder = pick
      ? 'Layer name'
      : first.b.p.independent
        ? 'Artboard name'
        : 'Product code, language and size';
    preview(list, hasAlpha());
    exportOptions.refresh(list, formats);
    let dimensions = '';
    if (list.length === 1 && sized) {
      const [w, h] = socialSizes[first.b.size] || [1080, first.b.h];
      const box = pick ? bounds(first.layer) : { w, h };
      dimensions =
        ' · ' + Math.ceil(box.w - 1e-8) * scale() + ' × ' + Math.ceil(box.h - 1e-8) * scale() + ' px';
    }
    counter.textContent = count
      ? count + (count === 1 ? exportWord(' file',' fail') : exportWord(' files in one ZIP',' fail dalam satu ZIP')) + dimensions
      : 'Choose at least one file type';
    const firstName = exportNames([first], filename.value)[0];
    example.textContent = count
      ? firstName + '.' + formats[0] + (count > 1 ? '  + ' + (count - 1) + exportWord(' more', ' lagi') : '')
      : '';
    example.title = example.textContent;
    submit.disabled = !count;
    const action = exportWord('Download', 'Muat turun');
    const downloadText =
      icon('download') +
      action + (count > 1 ? ' ZIP' : count ? ' ' + outputTypes[formats[0]][0] : '');
    if (sharing) {
      // Changing any option makes the prepared files stale.
      prepared = null;
      paintShare(count, downloadText);
    } else submit.innerHTML = downloadText;
    inform('');
  }
  let prepared = null,
    sharePending = false;
  function paintShare(count, downloadText) {
    const download = $('goDownload'),
      note = $('shareNote');
    download.hidden = !count;
    download.disabled = !count;
    download.innerHTML = downloadText ?? download.innerHTML;
    submit.disabled = !count || sharePending;
    if (prepared) {
      const photos = prepared.parts.every(([name]) => /\.(png|jpe?g)$/i.test(name));
      const n = prepared.parts.length;
      submit.innerHTML = icon('share') + phoneWord('Share', 'Kongsi');
      note.textContent = phoneWord(
        `${n} ${n === 1 ? 'file is' : 'files are'} ready. Tap Share to save to ${photos ? 'Photos or Files' : 'Files'}, or send to an app.`,
        `${n} fail sudah siap. Ketik Kongsi untuk menyimpan dalam ${photos ? 'Foto atau Fail' : 'Fail'}, atau menghantar ke aplikasi lain.`,
      );
    } else {
      submit.innerHTML = icon('share') + phoneWord('Prepare files', 'Sediakan fail');
      note.textContent = count
        ? phoneWord(
            'Prepare the files, then tap Share to save them or send them to an app.',
            'Sediakan fail, kemudian ketik Kongsi untuk menyimpan atau menghantar ke aplikasi lain.',
          )
        : '';
    }
  }
  const shareType = (name) => outputTypes[name.split('.').pop()]?.[1] || 'application/octet-stream';
  const stemFor = (pattern, total, formats) => {
    const suffix = formats.length === 1 ? formats[0] : 'files';
    return (
      (pattern.trim()
        ? outputStem(
            pattern
              .trim()
              .replace(/\.(png|svg|jpg|jpeg|webp|pdf|json|zip)$/i, '')
              .replace(/\{(name|n|lang|size|sku)\}/g, '')
              .replace(/[-_. /\\]+$/, '') || 'Lukis',
          )
        : 'Lukis') +
      '-' +
      total +
      '-' +
      suffix +
      '.zip'
    );
  };
  // Parts are [name, bytes] pairs. One part downloads as itself, several as a ZIP.
  function saveParts(parts, zipName) {
    if (parts.length === 1) download(parts[0][0], parts[0][1], shareType(parts[0][0]));
    else download(zipName, zip(parts), 'application/zip');
  }
  // Must run straight from the tap handler, before any await.
  function shareNow() {
    const current = prepared;
    const fallback = (message) => {
      toast(message);
      saveParts(current.parts, current.zipName);
      closeDialog();
    };
    if (sharePending) return;
    const files = current.parts.map(([n, b]) => new File([b], n, { type: shareType(n) }));
    if (!canShareFiles(files)) return fallback(exportWord('This phone cannot share these files. Downloading instead.', 'Telefon ini tidak dapat berkongsi fail ini. Fail sedang dimuat turun.'));
    let attempt;
    try {
      attempt = navigator.share({ files });
    } catch (err) {
      return err?.name === 'AbortError' ? undefined : fallback(exportWord('Could not open Share. Downloading instead.', 'Tidak dapat membuka menu Kongsi. Fail sedang dimuat turun.'));
    }
    sharePending = true;
    paintShare($('goDownload').hidden ? 0 : 1);
    Promise.resolve(attempt).then(
      () => {
        sharePending = false;
        toast(exportWord('Shared', 'Dikongsi'));
        closeDialog();
      },
      (err) => {
        sharePending = false;
        if (!form.isConnected) return;
        paintShare(1);
        if (err?.name === 'AbortError') return; // The person closed the share sheet.
        fallback(exportWord('Could not open Share. Downloading instead.', 'Tidak dapat membuka menu Kongsi. Fail sedang dimuat turun.'));
      },
    );
  }
  const exportOptions = wireExportExtras(form, choices, update);
  fields.oninput = update;
  $('pdfOnly').onclick = () => {
    for (const option of form.querySelectorAll('[name="format"]')) option.checked = option.value === 'pdf';
    update();
  };
  // Some embedded WebViews fire change without input for select controls.
  scope.onchange = update;
  form.onsubmit = async (event) => {
    event.preventDefault();
    if (exportRunning || fields.disabled || !types().length) return;
    const downloadOnly = event.submitter?.id === 'goDownload';
    if (sharing && prepared) {
      if (!downloadOnly) return shareNow();
      saveParts(prepared.parts, prepared.zipName);
      closeDialog();
      toast(exported(prepared.parts.length));
      return;
    }
    const list = items(),
      formats = types(),
      pattern = filename.value,
      names = exportNames(list, pattern),
      total = formats.length * list.length;
    const plan = {
      items: list.map(({ b, layer }, i) => ({
        name: names[i], product: b.p, lang: b.lang, size: b.size,
        businessName: doc.business?.name && doc.products.includes(b.p) ? doc.business.name : '',
        scene: doc.scenes[b.id], layer,
      })),
      formats,
      density: scale(),
      alpha: hasAlpha(),
      editableImage: $('withRecovery').checked,
      parts: sharing,
    };
    let ready = null;
    const controller = new AbortController(),
      modal = $('modal'),
      bar = $('outProgress'),
      status = $('outStatus'),
      minimize = $('outBackground'),
      cancel = $('outCancel');
    let background = false;
    const open = () => form.isConnected && modal.open;
    const checkDialog = () => {
      if (!background && !open()) controller.abort();
    };
    modal.addEventListener('close', checkDialog);
    cancel.onclick = () => controller.abort();
    minimize.hidden = total === 1;
    minimize.onclick = () => {
      background = true;
      minimize.hidden = true;
      status.hidden = false;
      document.body.append(bar);
      closeDialog();
      form.remove();
    };
    exportRunning = true;
    fields.disabled = true;
    submit.disabled = true;
    submit.setAttribute('aria-busy', 'true');
    progress.max = total;
    progress.value = 0;
    bar.hidden = false;
    status.textContent = 'Exporting 0 / ' + total;
    busyText(submit, 'Preparing ' + total + (total === 1 ? ' file' : ' files'));
    cancel.focus({ preventScroll: true });
    inform('');
    submit.scrollIntoView({ block: 'nearest' });
    function report(count) {
      checkDialog();
      progress.value = count;
      status.textContent = 'Exporting ' + count + ' / ' + total;
      if (!background) busyText(submit, 'Preparing ' + count + ' of ' + total);
    }
    try {
      const output = await prepareExport(plan, report, controller.signal);
      if (controller.signal.aborted || (!background && !open())) return;
      if (sharing) {
        const zipName = stemFor(pattern, total, formats);
        if (!downloadOnly && !background && canShareFiles(output.map(([n, b]) => new File([b], n, { type: shareType(n) })))) {
          // Wait for a fresh tap on Share. The files stay in memory until options change.
          ready = { parts: output, zipName };
          toast(exportWord('Ready to share', 'Sedia untuk dikongsi'));
          return;
        }
        saveParts(output, zipName);
        if (!downloadOnly && !background) toast(exportWord('This phone cannot share these files. Downloaded instead.', 'Telefon ini tidak dapat berkongsi fail ini. Fail telah dimuat turun.'));
        else toast(exported(total));
        if (!background) closeDialog();
        return;
      }
      if (total === 1)
        download(names[0] + '.' + formats[0], output, outputTypes[formats[0]][1]);
      else {
        const suffix = formats.length === 1 ? formats[0] : 'files';
        const stem = pattern.trim()
          ? outputStem(
              pattern
                .trim()
                .replace(/\.(png|svg|jpg|jpeg|webp|pdf|json|zip)$/i, '')
                .replace(/\{(name|n|lang|size|sku)\}/g, '')
                .replace(/[-_. /\\]+$/, '') || 'Lukis',
            )
          : 'Lukis';
        download(stem + '-' + total + '-' + suffix + '.zip', output, 'application/zip');
      }
      if (!background) closeDialog();
      toast(exported(total));
    } catch (err) {
      if (background) toast(err.message);
      else if (open()) inform(err.message);
    } finally {
      exportRunning = false;
      modal.removeEventListener('close', checkDialog);
      const cancelled = controller.signal.aborted;
      if (background) {
        bar.remove();
        if (cancelled) toast('Export cancelled. No files downloaded.');
      } else if (open()) {
        fields.disabled = false;
        bar.hidden = true;
        submit.removeAttribute('aria-busy');
        const message = warning.textContent;
        update();
        if (ready) {
          prepared = ready;
          paintShare(1);
        }
        inform(cancelled ? 'Export cancelled. No files downloaded.' : message);
        submit.focus();
        // A half-height phone sheet can leave the note below the fold: show
        // Share, Download and the note together.
        if (ready) $('shareNote').scrollIntoView({ block: 'nearest' });
      }
    }
  };
  update();
  scope.focus({ preventScroll: true });
  return true;
}
