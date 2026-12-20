// Only the validated parser handles SVG. Raster uploads keep the photo editor's
// normalised PNG copy. Nothing is inserted until the batch is ready to undo.
async function readArtwork(file) {
  if (!file.size) throw Error(uxText('The file is empty.', 'Fail ini kosong.'));
  if (file.type === 'image/svg+xml' || /\.svg$/i.test(file.name)) {
    if (file.size > 2 * 1024 * 1024)
      throw Error(uxText('Simplify this SVG to 2 MB or less.', 'Kecilkan fail SVG ini kepada 2 MB atau kurang.'));
    try {
      return { kind: 'vector', ...parseVector(await file.text()) };
    } catch (e) {
      throw Error(uxText(e.message || 'Could not read this SVG.', 'Fail SVG ini tidak dapat dibaca. Cuba simpan sebagai PNG.'));
    }
  }
  if (file.size > 60 * 1024 * 1024)
    throw Error(uxText('Choose a file up to 60 MB.', 'Pilih fail bersaiz 60 MB atau kurang.'));
  if (
    !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) &&
    (file.type || !/\.(png|jpe?g|webp)$/i.test(file.name))
  )
    throw Error(uxText('Use an SVG, PNG, JPG or WebP file.', 'Gunakan fail SVG, PNG, JPG atau WebP.'));
  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw Error(uxText(
      'The browser could not open this image. Try saving it as a PNG.',
      'Pelayar tidak dapat membuka imej ini. Cuba simpan sebagai PNG.',
    ));
  }
  try {
    const { width, height } = bitmap;
    return {
      kind: 'image',
      width,
      height,
      text: await encodePhoto(bitmap, width, height),
      fill: design().accent,
    };
  } finally {
    bitmap.close();
  }
}

function artworkName(file) {
  const stem = file.name
    .replace(/\.(svg|png|jpe?g|webp)$/i, '')
    .replace(/[\x00-\x1F\x7F\u202A-\u202E\u2066-\u2069]/g, '')
    .trim();
  return Array.from(stem).slice(0, 100).join('') || 'Artwork';
}

function phonePhotoFrame() {
  if (!matchMedia('(max-width: 540px)').matches || standalone()) return;
  const scene = design(), layers = scene.layers;
  if (scene.template || !linkedDesign(scene) || layers.some(l => l.kind === 'image')) return;
  const art = layers.find(l => l.id === 'art' && l.kind === 'art');
  if (!art || art.hidden || !art.opacity || art.rotation) return;
  // Only the untouched illustration marks a reserved slot between the campaign fields.
  const slot = make(row(), lang, size).layers.find(l => l.id === 'art');
  if (slot && ['x', 'y', 'w', 'h'].every(k => Math.abs(slot[k] - art[k]) < 0.01)) return art;
}

function placeArtwork(items, point, replace, frame) {
  // Make square cells as large as the artboard allows. Centre each partial row.
  const count = items.length,
    height = SIZES[size];
  let columns = 1,
    cell = 0;
  for (let n = 1; n <= count; n++) {
    const fit = Math.min(1000 / n, (height - 80) / Math.ceil(count / n));
    if (fit > cell) {
      columns = n;
      cell = fit;
    }
  }
  const rows = Math.ceil(count / columns);
  // Spread empty cells across the bottom rows so a single icon is never
  // stranded when there are enough items to balance the last few rows.
  const short = Math.floor(count / rows),
    fullRows = count % rows;
  const fullCount = fullRows * (short + 1);
  return items.map((item, i) => {
    const { width, height: originalHeight, ...art } = item;
    const maxWidth = frame ? frame.w : replace ? replace.w : count > 1 ? cell * 0.88 : 660;
    const maxHeight = frame ? frame.h : replace ? 4320 : count > 1 ? cell * 0.88 : 750;
    const scale = Math.min(maxWidth / width, maxHeight / originalHeight);
    const w = Math.max(1, width * scale),
      h = Math.max(1, originalHeight * scale);
    const rowLength = i < fullCount ? short + 1 : short;
    const index = i < fullCount ? i : i - fullCount;
    const row = (i < fullCount ? 0 : fullRows) + Math.floor(index / rowLength);
    const box = replace || frame;
    const xy = box
      ? { x: box.x + (box.w - w) / 2, y: box.y + (box.h - h) / 2 }
      : count === 1
        ? dropLocation(w, h, point)
        : {
            x: (1080 - rowLength * cell - w) / 2 + ((index % rowLength) + 0.5) * cell,
            y: (height - rows * cell - h) / 2 + (row + 0.5) * cell,
          };
    return {
      ...art,
      ...xy,
      w,
      h,
      id: replace?.id || uid(),
      ...(replace?.layerGroup ? { layerGroup: { ...replace.layerGroup } } : {}),
      align: 'center',
      font: 'poster',
      px: 102,
      hidden: replace?.hidden || false,
      opacity: replace?.opacity ?? 100,
      rotation: replace?.rotation || 0,
    };
  });
}

function selectArtwork(items) {
  selection = new Set(items.map((a) => a.id));
  selected = items.at(-1).id;
  tab = 'design';
}

function artworkReport(added, issues, replace) {
  const full = !replace && design().layers.length >= 100;
  const total = added + issues.length;
  const title = added
    ? uxText(`Added ${added} of ${total} files`, `${added} daripada ${total} fail ditambah`)
    : uxText('Could not add artwork', 'Karya tidak dapat ditambah');
  dialog(
    title,
    '<div id="importFailures" role="alert"><p>' +
      uxText(`Skipped ${issues.length} ${issues.length === 1 ? 'file' : 'files'}`, `${issues.length} fail dilangkau`) +
      '</p><ul>' +
      issues
        .slice(0, 100)
        .map(([name, message]) => '<li><b>' + esc(name) + '</b><p>' + esc(message) + '</p></li>')
        .join('') +
      '</ul>' +
      (issues.length > 100 ? '<p>' + uxText('Showing the first 100 skipped files.', 'Hanya 100 fail pertama yang dilangkau ditunjukkan.') + '</p>' : '') +
      '<p>' + (full ? uxText('Remove a layer or create another artboard.', 'Buang satu lapisan atau cipta papan seni lain.')
        : uxText('PNG, JPG, WebP: 60 MB max · SVG: 2 MB max', 'PNG, JPG, WebP: Maksimum 60 MB · SVG: Maksimum 2 MB')) + '</p></div>' +
      button('okay', added ? uxText('Continue editing', 'Teruskan suntingan') : uxText('Go back', 'Kembali'), '', full ? 'primary' : 'border') +
      (full ? '' : button('retryImage', uxText('Choose another image', 'Pilih imej lain'), 'upload', 'primary')),
  );
  act('okay', closeDialog);
  if (full) return $('okay').focus();
  act('retryImage', () => {
    closeDialog();
    $(replace ? 'replaceImage' : 'image').click();
  });
  $('retryImage').focus();
}

let importingArtwork = false;
async function importArtwork(files, point, replace, fromChooser = false) {
  if (!files.length || importingArtwork || $('modal').open) return;
  const target = key(),
    project = doc,
    items = [],
    issues = [];
  const slots = replace ? 1 : 100 - design().layers.length;
  if (slots < 1)
    return error(uxText(
      'This design already has 100 layers. Remove a layer or create a new artboard.',
      'Reka bentuk ini sudah mencapai 100 lapisan. Buang satu lapisan atau cipta papan seni baharu.',
    ));
  importingArtwork = true;
  const upload = $('photo');
  upload.setAttribute('aria-busy', 'true');
  upload.disabled = true;
  // A quick upload never flashes a modal. Longer operations can be cancelled.
  let progress;
  const showProgress = setTimeout(() => {
    if ($('modal').open) return;
    dialog(
      'Preparing artwork',
      '<p role="status" id="artworkStatus"></p><progress aria-label="Files processed" id="artworkProgress"></progress>' +
        button('cancelUpload', 'Cancel'),
    );
    progress = $('artworkProgress');
    progress.max = files.length;
    progress.value = items.length + issues.length;
    busyText(
      $('artworkStatus'),
      'Preparing ' + files.length + (files.length === 1 ? ' file' : ' files'),
    );
    act('cancelUpload', closeDialog);
  }, 220);
  const current = () => (progress ? progress.isConnected && $('modal').open : !$('modal').open);
  try {
    let bytes = enc.encode(JSON.stringify(doc)).length;
    if (replace) bytes -= enc.encode(JSON.stringify(replace)).length;
    for (const file of files) {
      if (!current()) return;
      if (items.length >= slots) {
        issues.push([file.name, uxText('This design reached 100 layers.', 'Reka bentuk ini sudah mencapai 100 lapisan.')]);
        continue;
      }
      try {
        const artwork = await readArtwork(file);
        if (![artwork.width, artwork.height].every((n) => Number.isFinite(n) && n > 0))
          throw Error(uxText('The artwork needs a positive width and height.', 'Lebar dan tinggi karya mesti melebihi sifar.'));
        const item = { ...artwork, label: artworkName(file) };
        const amount = enc.encode(JSON.stringify(item)).length + 320;
        if (bytes + amount > 60 * 1024 * 1024 - 512)
          throw Error(uxText(
            'This would exceed the 60 MB project limit. Use a smaller file.',
            'Saiz projek akan melebihi had 60 MB. Gunakan fail yang lebih kecil.',
          ));
        items.push(item);
        bytes += amount;
      } catch (e) {
        issues.push([file.name, e.message || uxText('Could not read the artwork.', 'Karya tidak dapat dibaca.')]);
      }
      if (progress && current()) {
        progress.value = items.length + issues.length;
        busyText($('artworkStatus'), progress.value + ' of ' + files.length + ' files processed');
      }
      if ((items.length + issues.length) % 5 === 0) await new Promise((r) => setTimeout(r, 0));
    }
    if (!current()) return;
    if (progress) closeDialog();
    if (project !== doc || target !== key() || (replace && replace !== layer()))
      throw Error(uxText('The active artwork changed. Choose your files again.', 'Karya aktif telah berubah. Pilih fail sekali lagi.'));
    if (items.length) {
      const frame = fromChooser && files.length === 1 && items[0].kind === 'image'
        ? phonePhotoFrame() : undefined;
      const added = placeArtwork(items, point, replace, frame);
      tool('select');
      changeLayer((a, scene) => {
        if (replace) scene.layers.splice(scene.layers.indexOf(a), 1, ...added);
        else scene.layers.push(...added);
        selectArtwork(added);
      });
      if ($('modal').open) return; // The editor rolled back and is showing an error.
      side();
      if (!issues.length && !$('status').classList.contains('unsaved'))
        toast(
          replace
            ? uxText('Artwork replaced', 'Karya diganti')
            : added.length === 1
              ? uxText('Artwork added', 'Karya ditambah')
              : uxText(`${added.length} layers added and selected`, `${added.length} lapisan ditambah dan dipilih`),
        );
    }
    if (issues.length) artworkReport(items.length, issues, replace);
  } catch (e) {
    error(e);
  } finally {
    clearTimeout(showProgress);
    importingArtwork = false;
    upload.removeAttribute('aria-busy');
    upload.disabled = false;
  }
}

// Keep even unusually large palettes navigable without creating thousands of
// input controls. One colour edit replaces matching fills and strokes together.
let vectorPage = { id: '', first: 0 };
function vectorPanel(l) {
  const colors = vectorColors(l),
    count = vectorPartCount(l);
  if (l.id !== vectorPage.id || vectorPage.first >= colors.length) vectorPage = { id: l.id, first: 0 };
  const first = vectorPage.first;
  const capacity = 101 - design().layers.length;
  const blocked = count > capacity;
  return (
    '<div class="row"><h3>SVG colours</h3><span class="sub">' +
    count +
    (count === 1 ? ' part' : ' parts') +
    '</span></div>' +
    '<div id="vectorSwatches">' +
    colors
      .slice(first, first + 12)
      .map((hex, i) => color('vectorColor' + i, 'SVG colour ' + (first + i + 1), hex))
      .join('') +
    '</div>' +
    (colors.length > 12
      ? '<div class="row vectorPager">' +
        toolButton('prevColors', 'leftedge', 'Previous colours') +
        '<span class="sub">' +
        (first + 1) +
        '–' +
        Math.min(first + 12, colors.length) +
        ' of ' +
        colors.length +
        '</span>' +
        toolButton('nextColors', 'rightedge', 'Next colours') +
        '</div>'
      : '') +
    '<div class="grid">' +
    button('ungroupVector', 'Ungroup', 'layers') +
    button('changePhoto', 'Replace', 'upload') +
    '</div>' +
    (count > 100
      ? '<p class="sub">Simplify the SVG to 100 parts or fewer to ungroup it.</p>'
      : blocked
        ? '<p class="sub">Only ' +
          capacity +
          ' of ' +
          count +
          ' parts fit here. Move the SVG to a new artboard to ungroup it.</p>'
        : count === 1
          ? '<p class="sub">This SVG is already a single part.</p>'
          : '')
  );
}
function wireVector(l) {
  const colors = vectorColors(l),
    first = vectorPage.first;
  colors.slice(first, first + 12).forEach((hex, i) => {
    const id = 'vectorColor' + i;
    $(id).dataset.vectorColor = hex;
    on(id, (value) => changeLayer((a) => recolorVector(a, hex, value)));
  });
  if ($('prevColors')) {
    $('prevColors').disabled = first === 0;
    $('nextColors').disabled = first + 12 >= colors.length;
    for (const [id, delta] of [
      ['prevColors', -12],
      ['nextColors', 12],
    ])
      act(id, () => {
        vectorPage.first += delta;
        panel();
        $('vectorColor0')?.focus();
      });
  }
  const count = vectorPartCount(l);
  $('ungroupVector').disabled = count <= 1 || count + design().layers.length > 101;
  act('ungroupVector', () => {
    changeLayer((a, scene) => {
      const parts = splitVector(a);
      if (parts.length < 2) throw Error('This SVG is already a single part.');
      scene.layers.splice(scene.layers.indexOf(a), 1, ...parts);
      selectArtwork(parts);
    });
  });
}
