const bulkPackRecords = new WeakMap();
const bulkPackEvents = new EventTarget();
let bulkPackGeneration = 0;
let bulkPackEncoderSlot = null;
const bulkPackLimit = 32 * 1024 * 1024;

function bulkPackFault(code, en, ms, details = {}) {
  return Object.assign(Error(en), { code, en, ms, ...details });
}
function bulkPackStatus(status, en, ms) {
  return { status, en, ms };
}
function bulkPackUnexpected(err) {
  if (err?.en && err?.ms)
    return typeof err.code === 'string' && err.code ? err : bulkPackFault('unexpected', err.en, err.ms);
  return bulkPackFault('unexpected',
    'Could not prepare or save these files. Try fewer products. Save a project file before closing or reopening the project.',
    'Fail ini tidak dapat disediakan atau disimpan. Cuba pilih lebih sedikit produk. Simpan fail projek sebelum menutup atau membuka semula projek.');
}
function bulkPackGuard(action) {
  try {
    const result = action();
    return result instanceof Promise ? result.catch((err) => { throw bulkPackUnexpected(err); }) : result;
  } catch (err) {
    throw bulkPackUnexpected(err);
  }
}
function bulkPackPrepare(options) {
  if (options?.split === true) return bulkPackPrepareParts(options);
  return bulkPackGuard(() => bulkPackPrepareRun(options));
}
function bulkPackPrepareParts(options = {}, onPart) {
  const parts = [];
  return bulkPackGuard(async () => {
    try {
      await bulkPackPrepareRun({ ...options, split: true }, { parts, onPart: onPart ?? options.onPart });
      return Object.freeze(parts.slice());
    } catch (err) {
      const fault = bulkPackUnexpected(err);
      fault.completedParts = Object.freeze(parts.slice());
      if (fault.code === 'cancelled' && parts.length) {
        fault.en = 'Preparation cancelled. ' + parts.length + ' completed parts remain available. The full batch is not ready.';
        fault.ms = 'Penyediaan dibatalkan. ' + parts.length + ' bahagian siap masih tersedia. Seluruh kelompok belum sedia.';
        fault.message = fault.en;
      }
      throw fault;
    }
  });
}
function bulkPackDownload(pack, options) {
  return bulkPackGuard(() => bulkPackDownloadRun(pack, options));
}
function bulkPackCopyCaption(pack, index) {
  return bulkPackGuard(() => bulkPackCopyCaptionRun(pack, index));
}
function bulkPackShare(pack, index) {
  return bulkPackGuard(() => bulkPackShareRun(pack, index));
}
function bulkPackWaiting(task, report, record) {
  return new Promise((resolve, reject) => {
    let timer, finish;
    const signal = record.signal;
    const check = () => {
      try { bulkPackCheck(record); } catch (err) { finish?.(err); }
    };
    finish = (err, value) => {
      if (!finish) return;
      finish = null;
      clearInterval(timer);
      bulkPackEvents.removeEventListener('change', check);
      signal?.removeEventListener('abort', check);
      record = null;
      report = null;
      if (err) reject(err);
      else resolve(value);
    };
    // External work may finish after cancellation; consume both outcomes without retaining the job.
    Promise.resolve(task).then((value) => finish?.(null, value), (err) => finish?.(err));
    bulkPackEvents.addEventListener('change', check);
    signal?.addEventListener('abort', check, { once: true });
    check();
    if (finish && report) timer = setInterval(() => {
      try { report(); } catch (err) { finish?.(err); }
    }, 150);
  });
}
function bulkPackWaitForEncoder(report, record) {
  return new Promise((resolve, reject) => {
    let timer, settled = false;
    const signal = record.signal;
    const finish = (err) => {
      if (settled) return;
      settled = true;
      clearInterval(timer);
      bulkPackEvents.removeEventListener('change', check);
      bulkPackEvents.removeEventListener('encoderfree', check);
      signal?.removeEventListener('abort', check);
      if (err) reject(err); else resolve();
    };
    const check = () => {
      try {
        bulkPackCheck(record);
        if (!bulkPackEncoderSlot) finish();
      } catch (err) { finish(err); }
    };
    // A hung encoder promise must not retain a new reaction for every cancelled retry.
    bulkPackEvents.addEventListener('change', check);
    bulkPackEvents.addEventListener('encoderfree', check);
    signal?.addEventListener('abort', check, { once: true });
    check();
    if (!settled && report) timer = setInterval(() => {
      try { report(); check(); } catch (err) { finish(err); }
    }, 150);
  });
}
async function bulkPackEncode(frame, format, report, record) {
  while (bulkPackEncoderSlot) await bulkPackWaitForEncoder(report, record);
  bulkPackCheck(record);
  const task = Promise.resolve().then(() => {
    bulkPackCheck(record);
    return encodeFrame(frame, format, 1);
  });
  // Cancellation releases the caller, not the bitmap owned by the external encoder.
  const slot = task.then(() => {}, () => {});
  bulkPackEncoderSlot = slot;
  slot.then(() => {
    if (bulkPackEncoderSlot !== slot) return;
    bulkPackEncoderSlot = null;
    bulkPackEvents.dispatchEvent(new Event('encoderfree'));
  });
  return bulkPackWaiting(task, report, record);
}
function bulkPackCancel() {
  bulkPackGeneration++;
  bulkPackEvents.dispatchEvent(new Event('change'));
}
function bulkPackFreeze(value) {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(bulkPackFreeze);
    Object.freeze(value);
  }
  return value;
}
async function bulkPackHash(bytes) {
  if (!globalThis.crypto?.subtle)
    throw bulkPackFault('hash', 'This browser cannot verify files. Try a newer browser.',
      'Pelayar ini tidak dapat mengesahkan fail. Cuba pelayar yang lebih baharu.');
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)),
    (n) => n.toString(16).padStart(2, '0')).join('');
}
function bulkPackCheck(record) {
  if (record.signal?.aborted)
    throw bulkPackFault('cancelled', 'Preparation cancelled. Unfinished files were discarded.',
      'Penyediaan dibatalkan. Fail yang belum siap telah dibuang.');
  if (record.generation !== bulkPackGeneration || JSON.stringify(doc) !== record.source)
    throw bulkPackFault('stale', 'The project or selection changed. Prepare the pack again.',
      'Projek atau pilihan telah berubah. Sediakan pek semula.');
}
function bulkPackRecord(pack, index) {
  const record = bulkPackRecords.get(pack);
  if (!record)
    throw bulkPackFault('pack', 'Prepare the pack first.', 'Sediakan pek dahulu.');
  if (record.completedPart) {
    if (JSON.stringify(doc) !== record.source)
      throw bulkPackFault('stale', 'The project changed. Prepare these images again before sharing.',
        'Projek telah berubah. Sediakan imej ini semula sebelum berkongsi.');
  } else bulkPackCheck(record);
  if (index !== undefined && (!Number.isInteger(index) || !record.items[index]))
    throw bulkPackFault('selection', 'Choose an image in this pack.', 'Pilih imej dalam pek ini.');
  return record;
}
function bulkPackTooLarge() {
  return bulkPackFault('size',
    'These files exceed 32 MiB. Turn on splitting, choose fewer products or choose one language, then prepare again.',
    'Fail ini melebihi 32 MiB. Aktifkan pembahagian, pilih lebih sedikit produk atau pilih satu bahasa, kemudian sediakan semula.');
}
function bulkPackPreflight(item, frame, checkedFit) {
  const { b, scene } = item;
  const expected = { title: b.p['name_' + b.lang], price: 'RM ' + b.p.price_myr,
    cta: b.p['cta_' + b.lang] };
  if (scene.sku !== b.p.sku || scene.lang !== b.lang || scene.size !== b.size ||
      scene.name !== expected.title || scene.price !== b.p.price_myr || scene.cta !== expected.cta)
    throw bulkPackFault('copy', 'The design differs from this product. Review it before exporting.',
      'Reka bentuk berbeza daripada produk ini. Semak sebelum mengeksport.', { boardId: b.id });
  for (const [id, text] of Object.entries(expected)) {
    const matches = scene.layers.filter((layer) => layer.id === id);
    const layer = matches[0];
    if (matches.length !== 1 || !['text', 'button'].includes(layer.kind) || layer.hidden ||
        (layer.opacity ?? 100) <= 0 || layer.text !== text)
      throw bulkPackFault('copy', 'Show the matching product name, price and button text before exporting.',
        'Paparkan nama produk, harga dan teks butang yang sepadan sebelum mengeksport.',
        { boardId: b.id, layerId: id });
  }
  const issues = inspectScene(scene, b.p, frame.svg);
  const issue = issues.find((i) => i.level === 'error' ||
    (['title', 'price', 'cta'].includes(i.layerId) && ['clip', 'covered'].includes(i.code)));
  if (issue)
    throw bulkPackFault('preflight', 'Check this design before exporting: ' + issue.message,
      'Semak reka bentuk ini sebelum mengeksport. Periksa lapisan yang ditandakan.',
      { boardId: b.id, layerId: issue.layerId, issueCode: issue.code });
  const fit = checkedFit || call({ op: 'bulk', v: 1, action: 'fit', scene, product: b.p });
  if (!fit.canApply) {
    const problem = fit.issues[0];
    throw bulkPackFault('preflight', problem.repair, problem.repair_ms,
      { boardId: b.id, layerId: problem.layer, issueCode: problem.code });
  }
}
async function bulkPackPrepareRun(options = {}, multipart = null) {
  bulkPackCancel();
  const generation = bulkPackGeneration;
  const source = JSON.stringify(doc), frozen = JSON.parse(source);
  const dependencySources = {
    modulePayload: wasm64,
    renderer: [make, render, exportFrame, encodeFrame].map(String).join('\n'),
    preflight: String(inspectScene),
  };
  const { signal, onProgress } = options;
  const partLimit = multipart ? options.maxPartBytes ?? bulkPackLimit : bulkPackLimit;
  if (!Number.isInteger(partLimit) || partLimit < 256 * 1024 || partLimit > bulkPackLimit)
    throw bulkPackFault('part-size', 'Choose a part size from 256 KiB to 32 MiB.',
      'Pilih saiz bahagian daripada 256 KiB hingga 32 MiB.');
  if (multipart && multipart.onPart !== undefined && typeof multipart.onPart !== 'function')
    throw bulkPackFault('callback', 'Use a function to receive completed parts.',
      'Gunakan fungsi untuk menerima bahagian yang siap.');
  const format = options.format ?? 'jpg', approvedOnly = options.approvedOnly === true;
  const ids = Array.isArray(options.boardIds) ? [...new Set(options.boardIds)] : [];
  const record = { generation, source, signal, items: [] };
  bulkPackCheck(record);
  if (!ids.length || ids.length > 6000 || !['jpg', 'png'].includes(format))
    throw bulkPackFault('selection', 'Choose product designs and JPG or PNG.',
      'Pilih reka bentuk produk dan JPG atau PNG.');
  const boards = new Map(frozen.products.flatMap((p) => langs.flatMap((lang) =>
    Object.keys(SIZES).map((size) => {
      const id = key(p, lang, size);
      return [id, { id, p, lang, size }];
    }))));
  const compare = (a, b) => {
    for (const field of ['lang', 'sku', 'size', 'id']) {
      const x = field === 'sku' ? a.p.sku : a[field];
      const y = field === 'sku' ? b.p.sku : b[field];
      if (x !== y) return x < y ? -1 : 1;
    }
    return 0;
  };
  const selected = ids.map((id) => {
    const b = boards.get(id);
    if (!b || b.p.independent)
      throw bulkPackFault('board', 'Choose a linked product design, not a separate artboard.',
        'Pilih reka bentuk produk terpaut, bukan papan seni berasingan.', { boardId: id });
    return b;
  }).sort(compare);
  const omissions = [], items = [];
  for (const b of selected) {
    if (approvedOnly && frozen.approved[b.id] !== true) {
      omissions.push({ boardId: b.id, sku: b.p.sku, locale: b.lang, format: b.size, reason: 'unapproved' });
      continue;
    }
    const scene = frozen.scenes[b.id] ?? make(b.p, b.lang, b.size);
    items.push({ b, scene });
  }
  if (!items.length)
    throw bulkPackFault('empty', 'No approved designs remain. Approve a design or include unapproved designs.',
      'Tiada reka bentuk diluluskan. Luluskan reka bentuk atau sertakan reka bentuk belum diluluskan.',
      { omissions });
  const names = exportNames(items, '{sku}-{lang}-{size}');
  bulkPackFreeze(items);
  const report = (phase, completed) => {
    bulkPackCheck(record);
    onProgress?.({ phase, completed, total: items.length });
    bulkPackCheck(record);
  };
  report('checking', 0);
  await new Promise((resolve) => setTimeout(resolve, 0));
  const revision = await bulkPackHash(enc.encode(source));
  const modulePayloadSha256 = await bulkPackHash(enc.encode(dependencySources.modulePayload));
  const dependencies = {
    app: 'Lukis 0.4',
    modulePayload: { sha256: modulePayloadSha256, representation: 'embedded-base64-as-stored' },
    renderer: { modulePayloadSha256,
      javascriptSha256: await bulkPackHash(enc.encode(dependencySources.renderer)) },
    template: { id: 'catalogue-scene-v1', modulePayloadSha256 },
    fonts: { source: 'font-bytes-compiled-into-wasm', modulePayloadSha256 },
    preflightJavascriptSha256: await bulkPackHash(enc.encode(dependencySources.preflight)),
    rasterizer: 'browser SVG decoder and Canvas encoder; implementation not fingerprinted',
  };
  bulkPackCheck(record);
  const manifest = { version: 1, revision, dependencies, order: items.map(({ b }) => b.id),
    approvalModel: 'legacy-boolean-not-bound-to-revision',
    options: { format, width: 1080, transparent: false, approvedOnly,
      encoder: 'browser-canvas', quality: format === 'jpg' ? 0.95 : null },
    entries: [], omissions };
  let files = [];
  const warnings = [];
  if (items.some(({ b }) => frozen.approved[b.id] === true))
    warnings.push({ code: 'legacy-approval',
      en: 'We checked the current text and layout, but cannot confirm that this version was approved. Review these images before sharing.',
      ms: 'Kami telah menyemak teks dan susun atur semasa, tetapi tidak dapat mengesahkan bahawa versi ini telah diluluskan. Semak imej ini sebelum berkongsi.' });
  let archiveBytes = 22, localBytes = 0;
  const zipCost = (name, length) => 76 + 2 * enc.encode(name).length + length;
  function partManifest(entries, final) {
    return { ...manifest, options: { ...manifest.options, split: true, maxPartBytes: partLimit },
      entries, part: { number: multipart.parts.length + 1,
        firstIndex: entries.length ? manifest.order.indexOf(entries[0].boardId) : 0,
        lastIndex: entries.length ? manifest.order.indexOf(entries.at(-1).boardId) : 0,
        plannedCount: items.length, final } };
  }
  const manifestBytes = (value) => enc.encode(JSON.stringify(value, null, 2) + '\n');
  function partSize(entries, payloadCost, final) {
    return payloadCost + zipCost('manifest.json', manifestBytes(partManifest(entries, final)).length);
  }
  async function sealPart(final) {
    if (!manifest.entries.length) return;
    bulkPackCheck(record);
    const sealedManifest = partManifest(manifest.entries.slice(), final);
    const bytes = manifestBytes(sealedManifest);
    if (archiveBytes + zipCost('manifest.json', bytes.length) > partLimit) throw bulkPackTooLarge();
    const archive = zip([...files, ['manifest.json', bytes]]);
    if (archive.size > partLimit) throw bulkPackTooLarge();
    const sealedRecord = { ...record, completedPart: true, archive,
      items: record.items.map((item) => ({ ...item,
        image: archive.slice(item.imageOffset, item.imageOffset + item.imageLength, outputTypes[format][1]) })) };
    const ids = new Set(manifest.entries.map((entry) => entry.boardId));
    const part = bulkPackFreeze({ manifest: sealedManifest, count: manifest.entries.length,
      bytes: archive.size, partNumber: sealedManifest.part.number,
      label: { en: 'Completed part ' + sealedManifest.part.number,
        ms: 'Bahagian siap ' + sealedManifest.part.number },
      warnings: warnings.filter((warning) => !warning.boardId || ids.has(warning.boardId)) });
    bulkPackCheck(record);
    bulkPackRecords.set(part, sealedRecord);
    multipart.parts.push(part);
    files = [];
    manifest.entries = [];
    record.items = [];
    archiveBytes = 22;
    localBytes = 0;
    await bulkPackWaiting(multipart.onPart?.(part), null, record);
    bulkPackCheck(record);
  }
  function append(name, bytes) {
    const nameBytes = enc.encode(name).length;
    archiveBytes += 76 + 2 * nameBytes + bytes.length;
    if (archiveBytes > bulkPackLimit) throw bulkPackTooLarge();
    const dataOffset = localBytes + 30 + nameBytes;
    localBytes = dataOffset + bytes.length;
    files.push([name, bytes]);
    return dataOffset;
  }
  for (const [index, item] of items.entries()) {
    bulkPackCheck(record);
    const { b, scene } = item;
    report('checking', index);
    await new Promise((resolve) => setTimeout(resolve, 0));
    bulkPackCheck(record);
    let frame;
    try {
      frame = exportFrame(scene);
      bulkPackPreflight(item, frame);
    } catch (err) {
      if (err.code) throw err;
      throw bulkPackFault('render', 'Check this design before exporting: ' + err.message,
        'Semak reka bentuk ini sebelum mengeksport. Periksa teks dan imej.', { boardId: b.id });
    }
    const boardDigest = await bulkPackHash(enc.encode(JSON.stringify(scene)));
    const svgSha256 = await bulkPackHash(enc.encode(frame.svg));
    bulkPackCheck(record);
    const caption = b.p['name_' + b.lang] + '\nRM' + b.p.price_myr + '\n' + b.p['cta_' + b.lang];
    const captionBytes = enc.encode(caption);
    let image;
    report('rendering', index);
    await new Promise((resolve) => setTimeout(resolve, 0));
    bulkPackCheck(record);
    try {
      image = await bulkPackEncode(frame, format, () => report('rendering', index), record);
    } catch (err) {
      if (err?.en && err?.ms) {
        if (typeof err.code === 'string' && err.code) throw err;
        throw bulkPackFault('encode', err.en, err.ms, { boardId: b.id });
      }
      throw bulkPackFault('encode', 'Could not prepare this image. Try fewer products. If it still fails, open the marked design and export it separately.',
        'Imej ini tidak dapat disediakan. Cuba pilih lebih sedikit produk. Jika masih gagal, buka reka bentuk yang ditandakan dan eksport secara berasingan.', { boardId: b.id });
    }
    bulkPackCheck(record);
    const filename = b.lang + '/' + names[index] + '.' + format;
    const captionFilename = b.lang + '/' + names[index] + '.txt';
    const sha256 = await bulkPackHash(image), captionSha256 = await bulkPackHash(captionBytes);
    bulkPackCheck(record);
    const entry = { boardId: b.id, sku: b.p.sku, locale: b.lang, format: b.size,
      boardDigest, svgSha256, dimensions: { width: frame.width, height: frame.height },
      filename, sha256, captionFilename, captionSha256, approved: frozen.approved[b.id] === true };
    if (multipart) {
      const payloadCost = zipCost(filename, image.length) + zipCost(captionFilename, captionBytes.length);
      const final = index === items.length - 1;
      if (partSize([...manifest.entries, entry], archiveBytes + payloadCost, final) > partLimit)
        await sealPart(false);
      if (partSize([entry], 22 + payloadCost, final) > partLimit)
        throw bulkPackFault('image-size', 'This image and caption cannot fit in one part. Choose JPG or a larger part size up to 32 MiB.',
          'Imej dan kapsyen ini tidak muat dalam satu bahagian. Pilih JPG atau saiz bahagian lebih besar sehingga 32 MiB.', { boardId: b.id });
    }
    const imageOffset = append(filename, image);
    append(captionFilename, captionBytes);
    manifest.entries.push(entry);
    record.items.push({ filename, captionFilename, caption, imageOffset, imageLength: image.length });
    if (image.length > 1.5 * 1024 * 1024)
      warnings.push({ code: 'image-size', boardId: b.id,
        en: 'This image exceeds the 1.5 MiB target. Check readability on the receiving phone.',
        ms: 'Imej ini melebihi sasaran 1.5 MiB. Semak kebolehbacaan pada telefon penerima.' });
    report('rendering', index + 1);
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  if (multipart) {
    report('packing', items.length);
    await sealPart(true);
    report('ready', items.length);
    return;
  }
  append('manifest.json', enc.encode(JSON.stringify(manifest, null, 2) + '\n'));
  report('packing', items.length);
  await new Promise((resolve) => setTimeout(resolve, 0));
  bulkPackCheck(record);
  record.archive = zip(files);
  if (record.archive.size > bulkPackLimit) throw bulkPackTooLarge();
  // Slice the stored ZIP payload instead of keeping a second copy of every image.
  for (const item of record.items)
    item.image = record.archive.slice(item.imageOffset, item.imageOffset + item.imageLength,
      outputTypes[format][1]);
  report('ready', items.length);
  const pack = bulkPackFreeze({ manifest, count: items.length, bytes: record.archive.size, warnings });
  bulkPackRecords.set(pack, record);
  return pack;
}
function bulkPackDownloadRun(pack, { kind = 'zip', index = 0 } = {}) {
  const record = bulkPackRecord(pack, kind === 'zip' ? undefined : index);
  if (kind === 'zip')
    download('Lukis-products-' + pack.manifest.revision.slice(0, 12) +
      (pack.partNumber ? '-part-' + String(pack.partNumber).padStart(4, '0') : '') + '.zip', record.archive, 'application/zip');
  else if (kind === 'image') {
    const item = record.items[index];
    download(item.filename.split('/').pop(), item.image, item.image.type);
  } else if (kind === 'caption') {
    const item = record.items[index];
    download(item.captionFilename.split('/').pop(), enc.encode(item.caption), 'text/plain;charset=utf-8');
  } else throw bulkPackFault('download', 'Choose ZIP, image or caption.', 'Pilih ZIP, imej atau kapsyen.');
  return bulkPackStatus('downloaded', 'Download requested. Nothing was sent.',
    'Muat turun diminta. Tiada apa-apa dihantar.');
}
async function bulkPackCopyCaptionRun(pack, index = 0) {
  const record = bulkPackRecord(pack, index);
  try {
    if (!navigator.clipboard?.writeText) throw Error('Clipboard unavailable');
    await navigator.clipboard.writeText(record.items[index].caption);
    return bulkPackStatus('copied', 'Caption copied.', 'Kapsyen disalin.');
  } catch {
    return bulkPackStatus('fallback', 'Cannot copy here. Download the caption instead.',
      'Tidak dapat menyalin di sini. Muat turun kapsyen.');
  }
}
async function bulkPackShareRun(pack, index = 0) {
  const record = bulkPackRecord(pack, index), item = record.items[index];
  const fallback = () => bulkPackStatus('fallback',
    'Save the image and copy or download the caption to share them yourself.',
    'Simpan imej dan salin atau muat turun kapsyen untuk dikongsi sendiri.');
  if (!navigator.userActivation?.isActive || !navigator.share || !navigator.canShare ||
      typeof File !== 'function') return fallback();
  const file = new File([item.image], item.filename.split('/').pop(),
    { type: item.image.type, lastModified: 0 });
  try {
    if (!navigator.canShare({ files: [file] })) return fallback();
    // No await before share: capability checks must preserve the fresh click.
    await navigator.share({ files: [file] });
    return bulkPackStatus('shared', 'Sharing finished. Copy the caption separately. We cannot confirm delivery.',
      'Perkongsian selesai. Salin kapsyen secara berasingan. Kami tidak dapat mengesahkan penghantaran.');
  } catch (err) {
    if (err.name === 'AbortError')
      return bulkPackStatus('cancelled', 'Sharing cancelled. The pack is still ready.',
        'Perkongsian dibatalkan. Pek masih sedia.');
    return fallback();
  }
}
