const bulkDrafts = new WeakMap(), bulkPlans = new WeakMap();
let bulkUI = null;
const bulkFields = ['sku', 'name_en', 'name_ms', 'price_myr', 'cta_en', 'cta_ms'];
const bulkWords = {
  title: ['Update prices', 'Kemas kini harga'],
  paste: ['Paste price list', 'Tampal senarai harga'],
  intro: ['Paste a price list or spreadsheet cells, or choose a CSV file. Check the names, prices and both languages before applying. Nothing changes until you confirm.', 'Tampal senarai harga atau sel hamparan, atau pilih fail CSV. Semak nama, harga dan kedua-dua bahasa sebelum menggunakan perubahan. Tiada perubahan dibuat sehingga anda mengesahkannya.'],
  plainConfirmTitle: ['Check guessed items', 'Semak cadangan padanan produk'],
  plainConfirm: ['Confirm items', 'Sahkan item'],
  plainHelp: ['We read the last price on each line and suggested matching products. Check every choice. This does not change your project.', 'Kami membaca harga terakhir pada setiap baris dan mencadangkan produk sepadan. Semak setiap pilihan. Ini tidak mengubah projek anda.'],
  plainNew: ['New product', 'Produk baharu'],
  plainSuggestion: ['Similar names, choose only if this is the same product:', 'Nama serupa, pilih hanya jika ini produk yang sama:'],
  plainNewHelp: ['For a new product, enter its code, names and button text in both languages next.', 'Untuk produk baharu, masukkan kod, nama dan teks butangnya dalam kedua-dua bahasa seterusnya.'],
  plainChoose: ['Matching product', 'Produk sepadan'],
  plainMissing: ['No matching product found. Choose an existing product, or enter a new code, names and button text in both languages next.', 'Tiada produk sepadan ditemui. Pilih produk sedia ada, atau masukkan kod, nama dan teks butang baharu dalam kedua-dua bahasa seterusnya.'],
  file: ['Choose CSV', 'Pilih CSV'],
  fileHelp: ['UTF-8 CSV or pasted tab-separated cells · up to 1,000 rows / 4 MiB. In Sheets, use File → Download → CSV. In Excel, use Save As → CSV UTF-8. XLSX is not supported. Files stay on this device.', 'CSV UTF-8 atau sel dipisahkan tab · sehingga 1,000 baris / 4 MiB. Dalam Sheets, pilih Fail → Muat turun → CSV. Dalam Excel, pilih Simpan sebagai → CSV UTF-8. XLSX tidak disokong. Fail kekal pada peranti ini.'],
  example: ['Try a price update', 'Cuba kemas kini harga'],
  map: ['Match columns', 'Padankan lajur'],
  columnsMatched: ['Columns matched · Change', 'Lajur dipadankan · Ubah'],
  previewLanguage: ['Preview language', 'Bahasa pratonton'],
  languageHelp: ['Changes labels. Both artwork languages stay visible.', 'Menukar label. Kedua-dua bahasa reka bentuk kekal kelihatan.'],
  review: ['Review changes', 'Semak perubahan'],
  apply: ['Apply once', 'Gunakan sekali'],
  back: ['Back', 'Kembali'],
  cancel: ['Cancel', 'Batal'],
  done: ['Done', 'Selesai'],
  sku: ['Product code', 'Kod produk'],
  name_en: ['Name · English', 'Nama · Inggeris'],
  name_ms: ['Name · Bahasa Melayu', 'Nama · Bahasa Melayu'],
  price_myr: ['Price (RM)', 'Harga (RM)'],
  cta_en: ['Button text · English', 'Teks butang · Inggeris'],
  cta_ms: ['Button text · Bahasa Melayu', 'Teks butang · Bahasa Melayu'],
  inherit: ['Keep current', 'Kekalkan'],
  mapHelp: ['Codes match existing products, even with different letter case. Unmapped fields keep existing values. New products need names and button text in both languages. Blank mapped cells must be fixed.', 'Kod memadankan produk sedia ada, tanpa mengira huruf besar atau kecil. Medan tidak dipadankan mengekalkan nilai sedia ada. Produk baharu memerlukan nama dan teks butang dalam dua bahasa. Sel kosong yang dipadankan mesti dibaiki.'],
  rm: ['Accept RM before prices', 'Terima RM sebelum harga'],
  comma: ['Use comma as decimal separator', 'Gunakan koma sebagai pemisah perpuluhan'],
  ready: ['ready', 'sedia'],
  fixes: ['need fixes', 'perlu dibaiki'],
  rows: ['Source rows', 'Baris sumber'],
  row: ['Row', 'Baris'],
  line: ['line', 'baris fail'],
  preview: ['Up to 3 products · two languages', 'Sehingga 3 produk · dua bahasa'],
  previewHelp: ['These previews use your actual layouts. All affected sizes are checked before Apply.', 'Pratonton ini menggunakan susun atur sebenar anda. Semua saiz terjejas diperiksa sebelum memilih Gunakan sekali.'],
  nextIssue: ['Next issue', 'Isu seterusnya'],
  fitRows: ['Visible rows checked in all six designs. Review checks the remaining rows.', 'Baris yang kelihatan diperiksa dalam keenam-enam reka bentuk. Semakan memeriksa baris selebihnya.'],
  fitRepair: ['Shorten this text or return to the design to enlarge its frame. No smaller type has been applied.', 'Pendekkan teks ini atau kembali ke reka bentuk untuk membesarkan bingkainya. Saiz teks tidak dikecilkan.'],
  glyphRepair: ['Change the unsupported character or choose a font that can show it, then review again.', 'Tukar aksara yang tidak disokong atau pilih fon yang boleh memaparkannya, kemudian semak semula.'],
  fitFrame: ['Open the marked design and check its product name, price and button text. Nothing has changed yet.', 'Buka reka bentuk yang ditandakan dan semak nama produk, harga serta teks butangnya. Tiada perubahan dibuat lagi.'],
  previous: ['Previous rows', 'Baris sebelumnya'],
  next: ['Next rows', 'Baris seterusnya'],
  source: ['Edit source', 'Sunting sumber'],
  preserved: ['Products missing from this table stay in your project. No products will be removed.', 'Produk yang tiada dalam jadual ini kekal dalam projek anda. Tiada produk akan dibuang.'],
  generation: ['Each new product gets six linked designs: English and Bahasa Melayu, in Square, Portrait and Story. Existing positions and styles stay yours.', 'Setiap produk baharu mendapat enam reka bentuk terpaut: Inggeris dan Bahasa Melayu, dalam Petak, Potret dan Cerita. Kedudukan dan gaya sedia ada dikekalkan.'],
  unsupported: ['Detected but not imported: old price, photo or category. This workflow updates the six product fields only. No photos are fetched and no previous prices are invented.', 'Dikesan tetapi tidak diimport: harga lama, foto atau kategori. Aliran ini mengemas kini enam medan produk sahaja. Tiada foto diambil dan tiada harga lama direka.'],
  ignored: ['Unmapped source columns are not imported.', 'Lajur sumber tidak dipadankan tidak diimport.'],
  changed: ['Changed', 'Berubah'],
  added: ['New products', 'Produk baharu'],
  unchanged: ['Unchanged', 'Tidak berubah'],
  removed: ['Removed', 'Dibuang'],
  checking: ['Checking every affected design…', 'Memeriksa setiap reka bentuk terjejas…'],
  designs: ['designs', 'reka bentuk'],
  design: ['design', 'reka bentuk'],
  approvals: ['previously checked designs need another look', 'reka bentuk yang disemak sebelum ini perlu disemak semula'],
  undo: ['One Undo restores all these changes and any approval marks.', 'Satu Buat asal memulihkan semua perubahan ini serta tanda kelulusan.'],
  fit: ['Text must fit the design: shorten it or make its box bigger.', 'Teks mesti muat dalam reka bentuk: pendekkan teks atau besarkan kotaknya.'],
  checked: ['All affected designs checked', 'Semua reka bentuk terjejas diperiksa'],
  blocked: ['Fix the flagged rows or designs before applying.', 'Baiki baris atau reka bentuk ditandakan sebelum menggunakan perubahan.'],
  stale: ['The project changed. Review this table again before applying.', 'Projek telah berubah. Semak jadual ini semula sebelum menggunakan perubahan.'],
  failed: ['Could not finish. Check the table and try again; your project is unchanged.', 'Tidak dapat diselesaikan. Semak jadual dan cuba lagi; projek anda tidak berubah.'],
  applied: ['Prices and designs updated', 'Harga dan reka bentuk dikemas kini'],
  savePending: ['Saving this update on this device…', 'Menyimpan kemas kini ini pada peranti ini…'],
  saveReady: ['Saved on this device', 'Disimpan pada peranti ini'],
  saveFailed: ['This update is not saved on this device. Save a project file now to keep your editable work.', 'Kemas kini ini belum disimpan pada peranti ini. Simpan fail projek sekarang untuk mengekalkan kerja yang boleh disunting.'],
  saveProject: ['Save project file', 'Simpan fail projek'],
  noChange: ['Everything already matches. Nothing changed.', 'Semuanya sudah sepadan. Tiada perubahan.'],
  handoff: ['Export for WhatsApp', 'Eksport untuk WhatsApp'],
  handoffHelp: ['Every image gets a matching caption. Saving files does not post them. To send an image, choose Share one image, then choose an app.', 'Setiap imej mendapat kapsyen sepadan. Menyimpan fail tidak menyiarkannya. Untuk menghantar imej, pilih Kongsi satu imej, kemudian pilih aplikasi.'],
  locale: ['Language for files', 'Bahasa fail'],
  both: ['Both languages', 'Kedua-dua bahasa'],
  square: ['Square', 'Petak'],
  portrait: ['Portrait', 'Potret'],
  story: ['Story', 'Cerita'],
  prepare: ['Prepare pack', 'Sediakan pek'],
  split: ['Split large packs into parts up to 32 MiB', 'Bahagikan pek besar kepada bahagian sehingga 32 MiB'],
  stop: ['Stop preparing', 'Hentikan penyediaan'],
  stopped: ['Preparation stopped. Completed parts remain available; unfinished output was discarded.', 'Penyediaan dihentikan. Bahagian siap masih tersedia; output belum siap dibuang.'],
  partImages: ['Images in this part', 'Imej dalam bahagian ini'],
  partsReady: ['Completed parts', 'Bahagian siap'],
  partialPack: ['Only completed parts are available. The whole batch is not ready.', 'Hanya bahagian siap tersedia. Seluruh kelompok belum sedia.'],
  allParts: ['All selected images are ready across these parts.', 'Semua imej yang dipilih telah siap dalam bahagian-bahagian ini.'],
  part: ['Part', 'Bahagian'],
  zip: ['Download ZIP', 'Muat turun ZIP'],
  image: ['Save image', 'Simpan imej'],
  share: ['Share one image', 'Kongsi satu imej'],
  caption: ['Copy caption', 'Salin kapsyen'],
  captionFile: ['Save caption', 'Simpan kapsyen'],
  selection: ['Image to share', 'Imej untuk dikongsi'],
  packLimit: ['Up to 32 MiB per ZIP. Turn on splitting to prepare more images. Each completed part includes its own file list and details. Menus and extra price/photo fields are not supported here yet.', 'Sehingga 32 MiB setiap ZIP. Aktifkan pembahagian untuk menyediakan lebih banyak imej. Setiap bahagian yang siap menyertakan senarai dan butiran failnya sendiri. Menu dan medan harga/foto tambahan belum disokong di sini.'],
  fileError: ['Choose a UTF-8 CSV file up to 4 MiB. Save the spreadsheet as CSV, not XLSX.', 'Pilih fail CSV UTF-8 sehingga 4 MiB. Simpan hamparan sebagai CSV, bukan XLSX.'],
  selectProducts: ['Products in this table', 'Produk dalam jadual ini'],
  validOnly: ['Skip invalid rows', 'Langkau baris tidak sah'],
  excluded: ['Rows skipped', 'Baris dilangkau'],
  skippedRow: ['This row will be skipped. Its existing product stays unchanged.', 'Baris ini akan dilangkau. Produk sedia ada kekal tanpa perubahan.'],
  excludeHelp: ['Only rows with missing or invalid product details will be skipped. Their existing products stay unchanged. Problems in the remaining designs still need fixing.', 'Hanya baris dengan butiran produk yang tidak lengkap atau tidak sah akan dilangkau. Produk sedia ada bagi baris tersebut kekal tanpa perubahan. Masalah pada reka bentuk selebihnya masih perlu dibaiki.'],
  excludeReview: ['These rows will not be applied. No existing products will be removed.', 'Baris ini tidak akan digunakan. Tiada produk sedia ada akan dibuang.'],
};
function bulkText(key, language = bulkUI?.language || uiLanguage) {
  return bulkWords[key]?.[language === 'ms' ? 1 : 0] || key;
}
function bulkFailure(key, detail = '') {
  return Object.assign(Error(bulkText(key, 'en') + (detail ? ' ' + detail : '')),
    { en: bulkText(key, 'en'), ms: bulkText(key, 'ms') });
}
function bulkInspect(input, map, options = {}) {
  const request = { op: 'bulk', v: 1, action: 'inspect', input,
    ...(map === undefined ? {} : { map }),
    base: doc.products, boardIds: (doc.boards || []).map((p) => p.sku),
    allowRm: !!options.allowRm, decimalComma: !!options.decimalComma, validOnly: !!options.validOnly };
  const result = call(request);
  result.warnings = result.headers.filter((header) => /old.?price|previous|harga.?lama|photo|foto|image|gambar|category|kategori/i.test(header))
    .map((header) => ({ code: 'unsupported_column', header, en: bulkText('unsupported', 'en'), ms: bulkText('unsupported', 'ms') }));
  bulkDrafts.set(result, { request: { ...request, base: request.base.map((product) => ({ ...product })),
    ...(request.map ? { map: { ...request.map } } : {}) }, source: JSON.stringify(doc), report: JSON.stringify(result) });
  return result;
}
function bulkProjection(product, locale, format, previous) {
  const base = make(product, locale, format), id = key(product, locale, format);
  const existing = doc.scenes[id];
  if (!existing || !previous) return base;
  const next = copyScene(existing);
  for (const layer of next.layers) {
    const replacement = base.layers.find((a) => a.id === layer.id);
    if (['title', 'price', 'cta'].includes(layer.id) && replacement) layer.text = replacement.text;
  }
  Object.assign(next, { name: base.name, price: base.price, cta: base.cta });
  return next;
}
function bulkSceneIssues(scene, product, previous, checkedFit) {
  const id = key(product, scene.lang, scene.size);
  const checked = checkedFit || call({ op: 'bulk', v: 1, action: 'fit', scene, product,
    ...(previous ? { previous } : {}), ...(doc.scenes[id] ? { originalScene: doc.scenes[id] } : {}) });
  const issues = checked.issues.map((issue) => ({ ...issue, boardId: id, layerId: issue.layer }));
  if (!issues.length) {
    try { bulkPackPreflight({ b: { id, p: product, lang: scene.lang, size: scene.size }, scene }, { svg: render(scene) }, checked); }
    catch (err) { issues.push({ boardId: id, layerId: err.layerId, code: err.code || 'fit', repair: err.en || err.message, repair_ms: err.ms || bulkText('blocked', 'ms') }); }
  }
  return issues;
}
async function bulkReview(draft, options = {}) {
  const state = bulkDrafts.get(draft);
  if (!state || state.report !== JSON.stringify(draft) || state.source !== JSON.stringify(doc)) throw bulkFailure('stale');
  const result = call(state.request);
  if (result.digest !== draft.digest) throw bulkFailure('stale');
  const excludedIssues = state.request.validOnly ? [...result.issues] : [];
  const plan = { ...result, excludedIssues, blockingIssues: state.request.validOnly ? [] : [...result.issues], warnings: draft.warnings.map(warning => ({ ...warning })), issues: [...result.issues], affected: [...result.affected], approvedKeysToClear: result.affected.filter((id) => !!doc.approved[id]) };
  let completed = 0, sliceStarted = performance.now();
  const affected = new Set(result.affected);
  let batch = [];
  const flush = async () => {
    if (!batch.length) return;
    if (options.signal?.aborted) throw bulkFailure('stale');
    const checks = call({ op: 'bulk', v: 1, action: 'preflightbatch', items: batch });
    for (const [index, item] of batch.entries()) {
      const issues = bulkSceneIssues(item.scene, item.product, item.previous, checks.results[index]);
      plan.issues.push(...issues); plan.blockingIssues.push(...issues);
      options.onProgress?.(++completed, result.affected.length);
      if (performance.now() - sliceStarted >= 12) {
        await new Promise((resolve) => setTimeout(resolve, 0));
        if (options.signal?.aborted || state.source !== JSON.stringify(doc)) throw bulkFailure('stale');
        sliceStarted = performance.now();
      }
    }
    batch = [];
  };
  for (const change of result.changes) {
    if (change.kind === 'unchanged') continue;
    for (const locale of langs) for (const format of Object.keys(SIZES)) {
      const id = key(change.after, locale, format);
      if (!affected.has(id)) continue;
      if (options.signal?.aborted) throw bulkFailure('stale');
      const scene = bulkProjection(change.after, locale, format, change.before);
      batch.push({ scene, product: change.after, ...(change.before ? { previous: change.before } : {}),
        ...(doc.scenes[id] ? { originalScene: doc.scenes[id] } : {}) });
      if (batch.length === 12) await flush();
    }
  }
  await flush();
  if (options.signal?.aborted || state.source !== JSON.stringify(doc) || state.report !== JSON.stringify(draft)) throw bulkFailure('stale');
  plan.canApply = result.canApply && !plan.blockingIssues.length;
  bulkPlans.set(plan, { source: state.source, digest: JSON.stringify(plan) });
  return plan;
}
function bulkApply(plan) {
  const state = bulkPlans.get(plan);
  if (!state || state.digest !== JSON.stringify(plan) || state.source !== JSON.stringify(doc)) throw bulkFailure('stale');
  if (!plan.canApply) throw bulkFailure('blocked');
  if (!plan.affected.length) return { affected: [], products: plan.products };
  const previousUndo = undo.at(-1);
  edit(() => {
    if (state.source !== JSON.stringify(doc)) throw bulkFailure('stale');
    replaceProductCatalogue(plan.products);
  });
  if (undo.at(-1) === previousUndo || JSON.stringify(doc.products) !== JSON.stringify(plan.products)) throw bulkFailure('failed');
  bulkPlans.delete(plan);
  return { affected: [...doc.csvChanges], products: doc.products };
}
function bulkButton(id, key, primary = false) {
  return '<button type="button" id="' + id + '" class="' + (primary ? 'primary' : 'border') + '">' + esc(bulkText(key)) + '</button>';
}
function bulkStatus(message, bad = false) {
  const el = $('bulkStatus');
  if (!el) return;
  el.textContent = message;
  el.classList.toggle('danger', bad);
  el.setAttribute('role', bad ? 'alert' : 'status');
  if (message && bulkUI?.applied) el.scrollIntoView({ block: 'nearest' });
}
function bulkShowError(err) {
  bulkStatus(bulkUI?.language === 'ms' ? err.ms || bulkText('failed') : err.en || err.message, true);
}
function bulkOwns(current, owner) {
  return bulkUI === current && $('modal').open && current.owner === owner && owner?.isConnected;
}
function bulkShell(step, contents, actions) {
  bulkUI.saveObserver?.disconnect();
  bulkUI.controller?.abort();
  bulkUI.fileSequence = (bulkUI.fileSequence || 0) + 1;
  bulkUI.packSequence = (bulkUI.packSequence || 0) + 1;
  dialog(bulkText('title'), '<div class="bulkTop"><ol class="bulkSteps" aria-label="' + esc(bulkText('title')) + '">' +
    ['paste', 'map', 'review'].map((k, i) => '<li' + (step === i ? ' aria-current="step"' : '') + '><span>' + (i + 1) + '</span>' + esc(bulkText(k)) + '</li>').join('') +
    '</ol><div class="bulkLanguageGroup"><span id="bulkLanguageLabel">' + esc(bulkText('previewLanguage')) + '</span><div role="group" aria-labelledby="bulkLanguageLabel">' + ['en', 'ms'].map(language => '<button type="button" class="border" data-bulk-language="' + language + '"' + (language !== bulkUI.language ? ' id="bulkLanguage"' : '') + ' aria-label="' + (language === 'en' ? 'English' : 'Bahasa Melayu') + '" aria-pressed="' + (language === bulkUI.language) + '">' + language.toUpperCase() + '</button>').join('') + '</div></div></div>' +
    '<p id="bulkLanguageHelp" class="bulkLanguageHelp sub">' + esc(bulkText('languageHelp')) + '</p>' + contents + '<div id="bulkStatus" role="status" aria-live="polite"></div><div class="bulkFooter">' + actions + '</div>', bulkUI.language, bulkUI);
  $('modal').classList.add('bulkDialog');
  document.querySelector('.bulkLanguageGroup [role="group"]').setAttribute('aria-describedby', 'bulkLanguageHelp');
  bulkUI.owner = $('modal').querySelector('.bulkTop');
  $('modal').scrollTop = 0;
  $('dialogTitle').tabIndex = -1;
  $('dialogTitle').focus({ preventScroll: true });
  $('close').ariaLabel = bulkText('cancel');
  $('modal').onkeydown = (event) => {
    if (event.key !== 'Tab') return;
    const controls = [...$('modal').querySelectorAll('button, input, select, textarea, summary, [tabindex="0"]')]
      .filter((el) => !el.disabled && el.tabIndex >= 0 && el.getClientRects().length);
    const first = controls[0], last = controls.at(-1);
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
  };
  document.querySelectorAll('[data-bulk-language]').forEach(button => button.onclick = () => {
    const language = button.dataset.bulkLanguage;
    if (language === bulkUI.language) return;
    bulkUI.language = language;
    if (step === 0 && bulkUI.plain) bulkPlainConfirm();
    else if (step === 0) { bulkUI.input = $('bulkInput').value; bulkIntake(); }
    else if (step === 1) bulkMapping();
    else if (bulkUI.applied) bulkHandoff();
    else bulkScope();
    document.querySelector('[data-bulk-language="' + language + '"]')?.focus({ preventScroll: true });
  });
}
function openBulkCreate() {
  bulkRelease();
  const opener = document.activeElement;
  side();
  bulkUI = { language: uiLanguage, input: '', map: undefined, options: { allowRm: true }, page: 0, size: 'square', opener };
  bulkIntake();
}
function bulkIntake() {
  bulkShell(0, '<p class="bulkLead">' + esc(bulkText('intro')) + '</p><label class="bulkPasteLabel" for="bulkInput">' + esc(bulkText('paste')) +
    '</label><textarea id="bulkInput" spellcheck="false" placeholder="Kod&#9;Harga&#10;K17&#9;10.90">' + esc(bulkUI.input) + '</textarea>' +
    '<div class="bulkSourceActions">' + bulkButton('bulkChooseFile', 'file') + bulkButton('bulkExample', 'example') +
    '<input id="bulkFile" type="file" accept=".csv,text/csv,text/tab-separated-values" hidden></div><p class="sub">' + esc(bulkText('fileHelp')) + '</p>',
    bulkButton('bulkCancel', 'cancel') + bulkButton('bulkReview', 'map', true));
  act('bulkCancel', closeDialog);
  act('bulkChooseFile', () => $('bulkFile').click());
  $('bulkInput').oninput = () => { bulkUI.fileSequence++; };
  act('bulkExample', () => { bulkUI.fileSequence++; $('bulkInput').value = 'sku\tprice_myr\n' + (doc.products.find((p) => p.sku === 'K17') || doc.products[0]).sku + '\t10.90'; $('bulkInput').focus(); });
  act('bulkReview', () => {
    try {
      const source = $('bulkInput').value;
      if (source === bulkUI.plainSource && bulkUI.plainMappingInput) {
        if (bulkUI.plainBase !== JSON.stringify(doc)) throw bulkFailure('stale');
        bulkUI.input = bulkUI.plainMappingInput; bulkRefresh(); bulkMapping(); return;
      }
      bulkUI.input = source; bulkUI.map = undefined; bulkUI.page = 0; bulkUI.plainHints = null; bulkUI.plainLines = null; bulkUI.plainMappingInput = null;
      const sourceKind = call({ op: 'bulk', v: 1, action: 'detect', input: bulkUI.input }).kind;
      if (sourceKind === 'plain') {
        bulkUI.plainSource = bulkUI.input;
        bulkUI.plain = call({ op: 'bulk', v: 1, action: 'plain', input: bulkUI.input, base: doc.products });
        bulkUI.plainReport = JSON.stringify(bulkUI.plain);
        bulkUI.plainBase = JSON.stringify(doc);
        bulkUI.plainChoices = bulkUI.plain.rows.map(row => row.matchedSku || '');
        bulkUI.plainPage = 0;
        bulkPlainConfirm();
      } else { bulkRefresh(); bulkMapping(); }
    }
    catch (err) { bulkShowError(err); }
  });
  $('bulkFile').onchange = async (event) => {
    const file = event.target.files[0], current = bulkUI, owner = current.owner;
    const sequence = ++current.fileSequence;
    event.target.value = '';
    if (!file) return;
    try {
      if (file.size > 4 * 1024 * 1024 || !/\.csv$/i.test(file.name)) throw bulkFailure('fileError');
      let input;
      try { input = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer()); }
      catch { throw bulkFailure('fileError'); }
      if (!bulkOwns(current, owner) || current.fileSequence !== sequence) return;
      bulkUI.input = input; bulkUI.map = undefined; bulkUI.page = 0; bulkUI.plainHints = null; bulkUI.plainLines = null; bulkUI.plainMappingInput = null; bulkRefresh(); bulkMapping();
    } catch (err) { if (bulkOwns(current, owner) && current.fileSequence === sequence) bulkShowError(err); }
  };
}
function bulkPlainConfirm() {
  const current = bulkUI, result = current.plain;
  const start = (current.plainPage || 0) * 20;
  const cards = result.rows.slice(start, start + 20).map((row, offset) => {
    const index = start + offset;
    const suggestions = !row.matchedSku && row.candidates.length ? '<p class="bulkNotice">' + esc(bulkText('plainSuggestion')) + '<br>' + row.candidates.map(candidate => esc(candidate.sku + ' · ' + candidate['name_' + current.language])).join('<br>') + '</p>' : '';
    return '<article class="bulkRow"><strong>' + esc(bulkText('line')) + ' ' + row.line + ' · ' + esc(row.raw) + '</strong><p class="bulkPriceDiff">' + (row.price ? 'RM ' + esc(row.price) : esc(bulkText('fixes'))) + '</p>' + suggestions + '<label>' + esc(bulkText('plainChoose')) + '<select data-bulk-plain="' + index + '"><option value="">' + esc(bulkText('plainNew')) + '</option>' + doc.products.map(product => '<option value="' + esc(product.sku) + '"' + (current.plainChoices[index] === product.sku ? ' selected' : '') + '>' + esc(product.sku + ' · ' + product['name_' + current.language]) + '</option>').join('') + '</select></label>' + (!row.matchedSku ? '<p class="sub">' + esc(bulkText(row.candidates.length ? 'plainNewHelp' : 'plainMissing')) + '</p>' : '') + row.issues.filter(issue => !['suggestion', 'unmatched', 'ambiguous'].includes(issue.code)).map(issue => '<p class="danger">' + esc(current.language === 'ms' ? issue.repair_ms : issue.repair) + '</p>').join('') + '</article>';
  }).join('');
  bulkShell(0, '<h3>' + esc(bulkText('plainConfirmTitle')) + '</h3><p>' + esc(bulkText('plainHelp')) + '</p><div class="bulkPlainRows">' + cards + '</div>' + (result.rows.length > 20 ? '<div class="bulkPager">' + bulkButton('bulkPlainPrev', 'previous') + '<span>' + (start + 1) + '–' + Math.min(start + 20, result.rows.length) + ' / ' + result.rows.length + '</span>' + bulkButton('bulkPlainNext', 'next') + '</div>' : ''), bulkButton('bulkBack', 'source') + bulkButton('bulkConfirmPlain', 'plainConfirm', true));
  if ($('bulkPlainPrev')) {
    $('bulkPlainPrev').disabled = start === 0; $('bulkPlainNext').disabled = start + 20 >= result.rows.length;
    act('bulkPlainPrev', () => { current.plainPage--; bulkPlainConfirm(); });
    act('bulkPlainNext', () => { current.plainPage++; bulkPlainConfirm(); });
  }
  document.querySelectorAll('[data-bulk-plain]').forEach(select => select.onchange = () => { current.plainChoices[+select.dataset.bulkPlain] = select.value; });
  act('bulkBack', () => { current.input = current.plainSource; current.plain = null; bulkIntake(); });
  act('bulkConfirmPlain', () => {
    try {
      if (current.plainBase !== JSON.stringify(doc) || current.plainReport !== JSON.stringify(result)) throw bulkFailure('stale');
      const rows = result.rows.map((row, index) => {
        const product = doc.products.find(product => product.sku === current.plainChoices[index]);
        return product ? bulkFields.map(field => field === 'price_myr' ? row.price || '' : product[field]) : ['', '', '', row.price || '', '', ''];
      });
      const quote = value => '"' + value.replace(/"/g, '""') + '"';
      current.input = [bulkFields, ...rows].map(row => row.map(quote).join('\t')).join('\n');
      current.plainHints = result.rows.map(row => row.name);
      current.plainLines = result.rows.map(row => row.line);
      current.plainMappingInput = current.input;
      current.options.decimalComma = false;
      current.plain = null; current.map = undefined; current.page = 0;
      bulkRefresh(); bulkMapping();
    } catch (err) { bulkShowError(err); }
  });
}
function bulkRefresh(keepConsent = false) {
  if (!keepConsent) bulkUI.options.validOnly = false;
  bulkUI.controller?.abort();
  if (bulkUI.draft) bulkDrafts.delete(bulkUI.draft);
  if (bulkUI.plan) bulkPlans.delete(bulkUI.plan);
  bulkUI.plan = null;
  bulkUI.fitIssues = new Map();
  bulkUI.refreshError = null;
  try {
    bulkUI.draft = bulkInspect(bulkUI.input, bulkUI.map, bulkUI.options);
    bulkUI.map = { ...bulkUI.draft.map };
  } catch (err) {
    bulkUI.refreshError = err;
    if ($('bulkContinue')) $('bulkContinue').disabled = true;
    throw err;
  }
}
function bulkMapping() {
  if (bulkUI.refreshError) return bulkShowError(bulkUI.refreshError);
  if (bulkDrafts.get(bulkUI.draft)?.source !== JSON.stringify(doc)) {
    bulkUI.refreshError = bulkFailure('stale');
    if ($('bulkContinue')) $('bulkContinue').disabled = true;
    return bulkShowError(bulkUI.refreshError);
  }
  const draft = bulkUI.draft, mapped = new Set(Object.values(draft.map).filter((v) => v !== null));
  const warning = draft.warnings.length ? bulkText('unsupported') : mapped.size < draft.headers.length ? bulkText('ignored') : '';
  const unmatched = warning || draft.issues.some(issue => issue.code === 'missing') || draft.map.sku === null;
  bulkShell(1, '<div class="bulkColumns"><section class="bulkSourcePanel"><details id="bulkColumnDetails"' + (unmatched || bulkUI.columnsOpen ? ' open' : '') + '><summary>' + esc(bulkText(unmatched ? 'map' : 'columnsMatched')) + '</summary><p class="sub">' + esc(bulkText('mapHelp')) +
    '</p><div class="bulkMap">' + bulkFields.map((field) => '<label>' + esc(bulkText(field)) + '<select id="bulkMap-' + field + '" data-bulk-map="' + field + '"><option value="">' + esc(bulkText('inherit')) + '</option>' +
      draft.headers.map((header, i) => '<option value="' + i + '"' + (draft.map[field] === i ? ' selected' : '') + '>' + (i + 1) + ' · ' + esc(header) + '</option>').join('') + '</select></label>').join('') +
    '</div></details><div class="bulkOptions"><label><input id="bulkRm" type="checkbox"' + (bulkUI.options.allowRm ? ' checked' : '') + '>' + esc(bulkText('rm')) + '</label><label><input id="bulkComma" type="checkbox"' + (bulkUI.options.decimalComma ? ' checked' : '') + '>' + esc(bulkText('comma')) + '</label></div>' +
    (warning ? '<p class="bulkNotice">' + esc(warning) + '</p>' : '') + '<div id="bulkExclusionOption"></div><div class="bulkRowHead"><h3>' + esc(bulkText('rows')) + '</h3>' + bulkButton('bulkNextIssue', 'nextIssue') + '</div><p class="sub">' + esc(bulkText('fitRows')) + '</p><div id="bulkRows"></div>' +
    '<div class="bulkPager">' + bulkButton('bulkPrevRows', 'previous') + '<span id="bulkRowRange"></span>' + bulkButton('bulkNextRows', 'next') + '</div></section>' +
    '<section class="bulkPreviewPanel"><div id="bulkMappingChanges"></div><h3>' + esc(bulkText('preview')) + '</h3><p class="sub">' + esc(bulkText('previewHelp')) + '</p><div class="bulkPreviewFormats">' +
    Object.keys(SIZES).map((s) => '<button type="button" data-bulk-format="' + s + '" aria-pressed="' + (bulkUI.size === s) + '">' + esc(bulkText(s)) + '</button>').join('') + '</div><div id="bulkPreviews"></div></section></div>',
    bulkButton('bulkBack', 'source') + '<strong class="bulkReady">' + draft.summary.ready + ' ' + esc(bulkText('ready')) + ' · ' + draft.summary.invalid + ' ' + esc(bulkText('fixes')) + '</strong>' + bulkButton('bulkContinue', 'review', true));
  act('bulkBack', () => {
    if (bulkUI.plainLines) { bulkUI.plainMappingInput = bulkUI.input; bulkUI.input = bulkUI.plainSource; }
    bulkIntake();
  });
  $('bulkColumnDetails').ontoggle = () => { bulkUI.columnsOpen = $('bulkColumnDetails').open; };
  $('bulkContinue').disabled = !draft.canApply;
  for (const field of bulkFields) $('bulkMap-' + field).onchange = (event) => {
    bulkUI.map[field] = event.target.value === '' ? null : +event.target.value;
    try { bulkRefresh(); bulkMapping(); $('bulkMap-' + field).focus(); } catch (err) { $('bulkContinue').disabled = true; bulkShowError(err); }
  };
  for (const [id, option] of [['bulkRm', 'allowRm'], ['bulkComma', 'decimalComma']]) $(id).onchange = (event) => {
    bulkUI.options[option] = event.target.checked;
    try { bulkRefresh(); bulkMapping(); $(id).focus(); } catch (err) { bulkShowError(err); }
  };
  act('bulkPrevRows', () => { bulkUI.page--; bulkRows(); });
  act('bulkNextRows', () => { bulkUI.page++; bulkRows(); });
  act('bulkNextIssue', () => {
    const rows = bulkUI.draft.rows.filter((r) => bulkRowIssues(r).length);
    const next = rows.find((r) => r.record > (bulkUI.issueRecord || 0)) || rows[0];
    if (!next) return;
    bulkUI.issueRecord = next.record; bulkUI.page = Math.floor((next.record - 1) / 10); bulkRows();
    const card = $('bulkRow-' + next.record);
    const field = card?.querySelector('[aria-invalid="true"]') || card?.querySelector('input');
    field?.focus({ preventScroll: true });
    field?.scrollIntoView({ block: 'center' });
  });
  document.querySelectorAll('[data-bulk-format]').forEach((button) => button.onclick = () => {
    const format = button.dataset.bulkFormat; bulkUI.size = format; bulkMapping();
    document.querySelector('[data-bulk-format="' + format + '"]')?.focus({ preventScroll: true });
  });
  act('bulkContinue', bulkStartReview);
  bulkRows(); bulkPreviews();
}
function bulkRowIssues(row) {
  return [...row.issues, ...(bulkUI.fitIssues?.get(row.record) || [])];
}
function bulkSourceLine(row) {
  return bulkUI.plainLines?.[row.record - 1] || row.line;
}
function bulkCheckRows(rows) {
  bulkUI.fitIssues ??= new Map();
  for (const row of rows) {
    if (!row.product || bulkUI.fitIssues.has(row.record)) continue;
    const previous = doc.products.find((p) => p.sku === row.product.sku), issues = [];
    for (const locale of langs) for (const format of Object.keys(SIZES)) {
      const scene = bulkProjection(row.product, locale, format, previous), id = key(row.product, locale, format);
      try {
        const result = call({ op: 'bulk', v: 1, action: 'fit', scene, product: row.product,
          ...(previous ? { previous } : {}), ...(doc.scenes[id] ? { originalScene: doc.scenes[id] } : {}) });
        for (const issue of result.issues) {
          const field = issue.layer === 'title' ? 'name_' + locale : issue.layer === 'cta' ? 'cta_' + locale : issue.layer === 'price' ? 'price_myr' : null;
          const same = issues.find((item) => item.field === field && item.code === issue.code);
          if (same) same.boards.push(id);
          else issues.push({ ...issue, field, record: row.record, line: row.line, boards: [id],
            repair: issue.code === 'unsupported_glyph' ? bulkText('glyphRepair', 'en') : issue.code === 'text_fit' ? bulkText('fitRepair', 'en') : issue.repair,
            repair_ms: issue.code === 'unsupported_glyph' ? bulkText('glyphRepair', 'ms') : issue.code === 'text_fit' ? bulkText('fitRepair', 'ms') : issue.repair_ms });
        }
      } catch (err) {
        issues.push({ field: null, code: 'fit', record: row.record, line: row.line, boards: [id],
          repair: bulkText('fitFrame', 'en'), repair_ms: bulkText('fitFrame', 'ms') });
      }
    }
    bulkUI.fitIssues.set(row.record, issues);
  }
}
function bulkRows() {
  if (bulkDrafts.get(bulkUI.draft)?.source !== JSON.stringify(doc)) {
    $('bulkContinue').disabled = true; return bulkShowError(bulkFailure('stale'));
  }
  const draft = bulkUI.draft, start = bulkUI.page * 10;
  $('bulkMappingChanges').innerHTML = '<p><strong>' + draft.summary.changed + ' ' + esc(bulkText('changed')) + ' · ' + draft.summary.added + ' ' + esc(bulkText('added')) + '</strong></p>' + draft.changes.filter(change => change.before && change.before.price_myr !== change.after.price_myr).slice(0, 3).map(change => '<p class="bulkPriceDiff">' + esc(change.sku) + ' · RM ' + esc(change.before.price_myr) + ' → <strong>RM ' + esc(change.after.price_myr) + '</strong></p>').join('');
  $('bulkExclusionOption').innerHTML = draft.summary.invalid ? '<label class="bulkExclusionChoice"><input id="bulkValidOnly" type="checkbox"' + (bulkUI.options.validOnly ? ' checked' : '') + '>' + esc(bulkText('validOnly')) + '</label><p class="sub">' + esc(bulkText('excludeHelp')) + '</p>' : '';
  if ($('bulkValidOnly')) $('bulkValidOnly').onchange = (event) => {
    bulkUI.options.validOnly = event.target.checked;
    try { bulkRefresh(true); bulkMapping(); $('bulkValidOnly')?.focus(); } catch (err) { bulkShowError(err); }
  };
  bulkCheckRows(draft.rows.slice(start, start + 10));
  $('bulkRows').innerHTML = draft.rows.slice(start, start + 10).map((row) => {
    const issues = bulkRowIssues(row);
    const before = doc.products.find((p) => p.sku.toLowerCase() === row.sku.toLowerCase());
    return '<article class="bulkRow' + (issues.length ? ' bulkInvalid' : '') + '" id="bulkRow-' + row.record + '"><div class="bulkRowTitle"><b>' + esc(row.sku || bulkText('row') + ' ' + row.record) + '</b><span>' + esc(bulkText('row')) + ' ' + row.record + ' · ' + esc(bulkText('line')) + ' ' + bulkSourceLine(row) + '</span></div>' + (bulkUI.plainHints?.[row.record - 1] ? '<p>' + esc(bulkUI.plainHints[row.record - 1]) + '</p>' : '') +
      (before && row.product && before.price_myr !== row.product.price_myr ? '<p class="bulkPriceDiff">RM ' + esc(before.price_myr) + ' → <strong>RM ' + esc(row.product.price_myr) + '</strong></p>' : '') +
      '<div class="bulkCells">' + bulkFields.filter((field) => draft.map[field] !== null).map((field) => {
        const col = draft.map[field], text = row.cells[col] || '', invalid = issues.some((issue) => issue.field === field);
        const descriptions = issues.map((issue, index) => issue.field === field ? 'bulkIssue-' + row.record + '-' + index : '').filter(Boolean).join(' ');
        const attributes = ' data-bulk-row="' + row.record + '" data-bulk-col="' + col + '" aria-invalid="' + invalid + '"' + (descriptions ? ' aria-describedby="' + descriptions + '"' : '');
        const multiline = !['sku', 'price_myr'].includes(field) && text.length > (matchMedia('(max-width: 600px)').matches ? 18 : 36);
        return '<label' + (multiline ? ' class="bulkWideCell"' : '') + '>' + esc(bulkText(field)) + (multiline ? '<textarea rows="3"' + attributes + '>' + esc(text) + '</textarea>' : '<input' + attributes + ' value="' + esc(text) + '">') + '</label>';
      }).join('') + '</div>' +
      issues.map((issue, index) => '<p class="danger bulkRowIssue" id="bulkIssue-' + row.record + '-' + index + '">' + (issue.field ? '<strong>' + esc(bulkText(issue.field)) + '</strong> · ' : '') + esc((bulkUI.language === 'ms' ? issue.repair_ms : issue.repair)) + (issue.boards ? '<small>' + esc(issue.boards.join(', ')) + '</small>' : '') + '</p>').join('') + '</article>';
  }).join('');
  $('bulkRowRange').textContent = (start + 1) + '–' + Math.min(start + 10, draft.rows.length) + ' / ' + draft.rows.length;
  $('bulkPrevRows').disabled = start === 0; $('bulkNextRows').disabled = start + 10 >= draft.rows.length;
  $('bulkNextIssue').disabled = !draft.rows.some((row) => bulkRowIssues(row).length);
  const invalid = draft.rows.filter((row) => bulkRowIssues(row).length).length;
  const excluded = draft.summary.excluded;
  document.querySelector('.bulkReady').textContent = (draft.rows.length - invalid) + ' ' + bulkText('ready') + ' · ' + (invalid - excluded) + ' ' + bulkText('fixes') + (excluded ? ' · ' + excluded + ' ' + bulkText('excluded') : '');
  $('bulkContinue').disabled = !draft.canApply || [...bulkUI.fitIssues.values()].some((issues) => issues.length);
  document.querySelectorAll('.bulkCells textarea').forEach((input) => {
    const resize = () => { input.style.height = 'auto'; input.style.height = Math.min(240, Math.max(88, input.scrollHeight + 2)) + 'px'; };
    resize(); input.oninput = resize;
  });
  document.querySelectorAll('[data-bulk-row]').forEach((input) => {
    input.onkeydown = (event) => {
      if (event.key !== 'Enter' || event.isComposing) return;
      event.preventDefault();
      input.dispatchEvent(new Event('change'));
    };
    input.onchange = () => {
    const current = bulkUI, owner = current.owner;
    const records = current.draft.rows.map((r) => [...r.cells]);
    records[+input.dataset.bulkRow - 1][+input.dataset.bulkCol] = input.value;
    const delimiter = draft.delimiter === 'tsv' ? '\t' : ',';
    const quote = (s) => '"' + s.replace(/"/g, '""') + '"';
    bulkUI.input = [draft.headers, ...records].map((r) => r.map(quote).join(delimiter)).join('\n');
    try {
      bulkRefresh();
      // Let blur finish its native Tab or pointer navigation before replacing row controls.
      setTimeout(() => {
        if (!bulkOwns(current, owner) || current.refreshError) return;
        const focused = document.activeElement;
        const selector = focused?.dataset.bulkRow ? '[data-bulk-row="' + focused.dataset.bulkRow + '"][data-bulk-col="' + focused.dataset.bulkCol + '"]' : null;
        bulkRows(); bulkPreviews(); bulkStatus('');
        if (selector) {
          document.querySelector(selector)?.focus({ preventScroll: true });
          document.querySelector(selector)?.scrollIntoView({ block: 'nearest' });
        }
      }, 0);
    } catch (err) { bulkShowError(err); }
    };
  });
}
function bulkPreviews() {
  const preview = $('bulkPreviews');
  preview.innerHTML = bulkUI.draft.rows.slice(0, 3).map((row) => {
    if (!row.product) return '<p class="bulkNotice">' + esc(bulkText('row')) + ' ' + row.record + ' · ' + esc(bulkText(bulkUI.options.validOnly ? 'skippedRow' : 'blocked')) + '</p>';
    const previous = doc.products.find((p) => p.sku === row.product.sku);
    return '<div class="bulkPreviewPair">' + langs.map((locale) => {
      try { const scene = bulkProjection(row.product, locale, bulkUI.size, previous);
        const blocked = bulkRowIssues(row).some((issue) => issue.boards?.includes(key(row.product, locale, bulkUI.size)));
        const layers = [...new Set(bulkRowIssues(row).filter(issue => ['text_fit', 'unsupported_glyph'].includes(issue.code) && issue.boards?.includes(key(row.product, locale, bulkUI.size))).map(issue => issue.layer).filter(Boolean))];
        const svg = layers.length ? call({ op: 'bulk', v: 1, action: 'preview', scene, product: row.product, layers }).svg : render(scene);
        return '<figure' + (blocked ? ' class="bulkPreviewInvalid"' : '') + '><div>' + svg + '</div><figcaption>' + esc(row.product.sku) + ' · ' + (locale === 'ms' ? 'Bahasa Melayu' : 'English') + (blocked ? '<strong>' + esc(bulkText('fixes')) + '</strong>' : '') + '</figcaption></figure>';
      } catch { return '<p class="bulkNotice">' + esc(row.product.sku) + ' · ' + esc(bulkText('blocked')) + '</p>'; }
    }).join('') + '</div>';
  }).join('');
}
async function bulkStartReview() {
  const current = bulkUI, owner = current.owner;
  if (current.refreshError) return bulkShowError(current.refreshError);
  current.controller?.abort();
  const controller = current.controller = new AbortController();
  $('bulkContinue').disabled = true;
  bulkStatus(bulkText('checking'));
  try {
    const plan = await bulkReview(current.draft, { signal: controller.signal, onProgress: (done, total) => {
      if (bulkOwns(current, owner) && !controller.signal.aborted) bulkStatus(bulkText('checking') + ' ' + done + ' / ' + total);
    } });
    if (!bulkOwns(current, owner) || controller.signal.aborted) return;
    current.plan = plan; bulkScope();
  } catch (err) { if (bulkOwns(current, owner) && !controller.signal.aborted) { bulkShowError(err); if ($('bulkContinue')) $('bulkContinue').disabled = false; } }
}
function bulkScope() {
  const plan = bulkUI.plan;
  bulkShell(2, '<div class="bulkScopeCounts">' + [[plan.summary.changed, 'changed'], [plan.summary.added, 'added'], [plan.summary.unchanged, 'unchanged'], [0, 'removed']].map(([n, label]) => '<div><strong>' + n + '</strong><span>' + esc(bulkText(label)) + '</span></div>').join('') + '</div>' +
    '<div class="bulkChangeList">' + plan.changes.map((change) => '<article><b>' + esc(change.sku) + '</b><span>' + esc(bulkText(change.kind)) + '</span><p><strong>' + esc(change.after['name_' + bulkUI.language]) + '</strong><br>' +
      (change.before && change.before.price_myr !== change.after.price_myr ? 'RM ' + esc(change.before.price_myr) + ' → <strong>RM ' + esc(change.after.price_myr) + '</strong> · ' : '') +
      change.fields.map((field) => esc(bulkText(field))).join(', ') + '</p><small>' + change.affected.length + ' ' + esc(bulkText('designs')) + '</small></article>').join('') + '</div>' +
    (plan.summary.excluded ? '<section id="bulkExclusions" class="bulkNotice"><h3 class="bulkExcludedCount">' + plan.summary.excluded + ' · ' + esc(bulkText('excluded')) + '</h3><p>' + esc(bulkText('excludeReview')) + '</p><div class="bulkIssueList">' + plan.rows.filter(row => !row.product).map(row => '<article><strong>' + esc(row.sku || bulkText('row')) + ' · ' + esc(bulkText('row')) + ' ' + row.record + ' · ' + esc(bulkText('line')) + ' ' + bulkSourceLine(row) + '</strong>' + row.issues.map(issue => '<p>' + esc(bulkUI.language === 'ms' ? issue.repair_ms : issue.repair) + '</p>').join('') + '</article>').join('') + '</div></section>' : '') +
    '<p class="bulkNotice">' + esc(bulkText('preserved')) + '</p><p>' + esc(bulkText('generation')) + '</p>' +
    '<p class="bulkImpact"><strong>' + plan.affected.length + ' ' + esc(bulkText('designs')) + '</strong>' + (plan.approvedKeysToClear.length ? ' · ' + plan.approvedKeysToClear.length + ' ' + esc(bulkText('approvals')) : '') + '</p><p class="sub">' + esc(bulkText('undo')) + '</p>' +
    (plan.blockingIssues.length ? '<div class="bulkIssueList">' + plan.blockingIssues.map((issue) => '<p class="danger"><b>' + esc(issue.boardId || bulkText('row') + ' ' + issue.record) + '</b> · ' + esc(bulkUI.language === 'ms' ? issue.repair_ms : issue.repair) + '</p>').join('') + '</div>' : '<p class="bulkPassed">' + esc(bulkText('checked')) + '</p>') +
    '<p class="sub">' + esc(bulkText('fit')) + '</p>',
    bulkButton('bulkBack', 'back') + bulkButton('bulkApply', 'apply', true));
  act('bulkBack', bulkMapping); $('bulkApply').disabled = !plan.canApply;
  act('bulkApply', () => {
    try { const applied = bulkApply(plan); bulkUI.applied = applied; bulkUI.exportLanguage = bulkUI.language; bulkUI.exportSizes = new Set(['square']); bulkUI.selectedSkus = new Set(plan.changes.map((c) => c.sku)); bulkHandoff(); }
    catch (err) { bulkShowError(err); }
  });
}
function bulkHandoff() {
  const current = bulkUI;
  bulkShell(2, '<h3 class="bulkApplied">' + esc(bulkText(current.applied.affected.length ? 'applied' : 'noChange')) + '</h3><p>' + esc(bulkText('undo')) + '</p><div id="bulkSaveState" role="status" aria-live="polite"></div><h3>' + esc(bulkText('handoff')) + '</h3><p>' + esc(bulkText('handoffHelp')) + '</p>' +
    '<div class="bulkExportChoices"><label>' + esc(bulkText('locale')) + '<select id="bulkExportLanguage"><option value="en">English</option><option value="ms">Bahasa Melayu</option><option value="both">' + esc(bulkText('both')) + '</option></select></label><div class="bulkOptions">' +
    Object.keys(SIZES).map((format) => '<label><input type="checkbox" data-bulk-size="' + format + '"' + (current.exportSizes.has(format) ? ' checked' : '') + '>' + esc(bulkText(format)) + '</label>').join('') + '</div></div>' +
    '<details class="bulkProductChoices"><summary>' + esc(bulkText('selectProducts')) + '</summary><div>' + current.plan.changes.map((change) => '<label><input type="checkbox" data-bulk-sku="' + esc(change.sku) + '"' + (current.selectedSkus.has(change.sku) ? ' checked' : '') + '>' + esc(change.sku + ' · ' + change.after['name_' + current.language]) + '</label>').join('') + '</div></details>' +
    '<div class="bulkOptions"><label><input id="bulkSplit" type="checkbox"' + (current.split ? ' checked' : '') + '>' + esc(bulkText('split')) + '</label></div>' +
    '<p id="bulkAdvisory" class="sub" role="status" hidden></p><p class="sub">' + esc(bulkText('packLimit')) + '</p><div id="bulkParts" aria-live="polite"></div><div id="bulkPackResult"></div>', bulkButton('bulkDone', 'done') + '<button type="button" id="bulkStop" class="border" hidden>' + esc(bulkText('stop')) + '</button>' + bulkButton('bulkPrepare', 'prepare', true));
  if (typeof taste !== 'undefined' && typeof taste.quickCheck === 'function') {
    const owner = current.owner, source = JSON.stringify(doc);
    Promise.resolve().then(() => taste.quickCheck([...current.applied.affected], current.language)).then(result => {
      if (!bulkOwns(current, owner) || source !== JSON.stringify(doc) || typeof result?.label !== 'string') return;
      const advisory = $('bulkAdvisory');
      advisory.textContent = result.label; advisory.hidden = !result.label;
    }).catch(() => {});
  }
  $('bulkExportLanguage').value = current.exportLanguage;
  let lastSaveKey;
  const saveState = () => {
    if (!bulkOwns(current, current.owner) || !$('bulkSaveState')) return;
    const failed = $('status').classList.contains('unsaved');
    // The status publishes success before flushAutosave clears its in-flight job.
    const pending = $('status').textContent === 'Saving…';
    const key = failed ? 'saveFailed' : pending ? 'savePending' : 'saveReady';
    if (key === lastSaveKey) return;
    lastSaveKey = key;
    document.querySelector('.bulkApplied').classList.toggle('bulkPassed', !failed && !pending);
    $('bulkPrepare').classList.toggle('primary', !failed);
    $('bulkPrepare').classList.toggle('border', failed);
    $('bulkSaveState').className = failed ? 'bulkNotice danger' : 'sub';
    $('bulkSaveState').innerHTML = '<p>' + esc(bulkText(key)) + '</p>' + (failed ? bulkButton('bulkSaveProject', 'saveProject', true) : '');
    if (failed) act('bulkSaveProject', () => download(outputStem(doc.name) + '.lukis', serializeProject(), 'application/json'));
  };
  current.saveObserver = new MutationObserver(saveState);
  current.saveObserver.observe($('status'), { attributes: true, childList: true, subtree: true });
  saveState();
  const reset = () => { bulkPackCancel(); current.packSequence++; current.pack = null; current.parts = []; current.partsComplete = false; $('bulkParts').replaceChildren(); $('bulkPackResult').replaceChildren(); $('bulkStop').hidden = true; $('bulkPrepare').disabled = !current.selectedSkus.size || !current.exportSizes.size; bulkStatus(''); };
  $('bulkSplit').onchange = (event) => { current.split = event.target.checked; reset(); };
  $('bulkExportLanguage').onchange = (event) => { current.exportLanguage = event.target.value; reset(); };
  document.querySelectorAll('[data-bulk-size]').forEach((input) => input.onchange = () => { current.exportSizes[input.checked ? 'add' : 'delete'](input.dataset.bulkSize); reset(); });
  document.querySelectorAll('[data-bulk-sku]').forEach((input) => input.onchange = () => { current.selectedSkus[input.checked ? 'add' : 'delete'](input.dataset.bulkSku); reset(); });
  act('bulkDone', closeDialog);
  act('bulkStop', () => { current.stopRequested = true; bulkPackCancel(); $('bulkStop').disabled = true; });
  act('bulkPrepare', async () => {
    const button = $('bulkPrepare'), owner = current.owner, sequence = ++current.packSequence;
    button.disabled = true;
    current.parts = []; current.partsComplete = false;
    current.stopRequested = false; current.partFailure = null;
    $('bulkParts').replaceChildren(); $('bulkPackResult').replaceChildren();
    $('bulkStop').hidden = false; $('bulkStop').disabled = false;
    try {
      const boardIds = current.plan.products.filter((p) => current.selectedSkus.has(p.sku)).flatMap((p) => (current.exportLanguage === 'both' ? langs : [current.exportLanguage]).flatMap((locale) => [...current.exportSizes].map((format) => key(p, locale, format))));
      const options = { boardIds, onProgress: ({ completed, total }) => {
        if (bulkOwns(current, owner) && current.packSequence === sequence) bulkStatus(bulkText('prepare') + ' · ' + completed + ' / ' + total);
      } };
      let pack;
      if (current.split) {
        const parts = await bulkPackPrepareParts(options, (part) => {
          if (!bulkOwns(current, owner) || current.packSequence !== sequence) return;
          current.parts.push(part); bulkPartsList();
        });
        if (!bulkOwns(current, owner) || current.packSequence !== sequence) return;
        current.parts = [...parts]; current.partsComplete = true; bulkPartsList(); pack = parts[0];
      } else pack = await bulkPackPrepare(options);
      if (!bulkOwns(current, owner) || current.packSequence !== sequence) return;
      current.pack = pack; bulkPackResult();
    } catch (err) {
      if (bulkOwns(current, owner) && current.packSequence === sequence) {
        current.partFailure = current.stopRequested ? { en: bulkText('stopped', 'en'), ms: bulkText('stopped', 'ms') } : err;
        if (err.completedParts?.length) {
          current.parts = [...err.completedParts]; current.partsComplete = false; bulkPartsList();
          current.pack = current.parts.at(-1); bulkPackResult();
        }
        bulkShowError(current.partFailure);
      }
    }
    finally { if (button.isConnected && current.packSequence === sequence) { button.disabled = false; $('bulkStop').hidden = true; } }
  });
}
function bulkPartsList() {
  const current = bulkUI;
  $('bulkParts').innerHTML = '<h3>' + esc(bulkText('partsReady')) + ' · ' + current.parts.length + '</h3><p>' + esc(bulkText(current.partsComplete ? 'allParts' : 'partialPack')) + '</p><div class="bulkPartButtons">' + current.parts.map((part, index) => '<button type="button" class="border" data-bulk-part="' + index + '">' + esc(bulkText('zip')) + ' · ' + esc(bulkText('part')) + ' ' + part.partNumber + ' · ' + (part.bytes / 1024 / 1024).toFixed(1) + ' MiB</button>').join('') + '</div>';
  document.querySelectorAll('[data-bulk-part]').forEach((button) => button.onclick = () => {
    try { const status = bulkPackDownload(current.parts[+button.dataset.bulkPart]); bulkStatus(status[current.language]); }
    catch (err) { bulkShowError(err); }
  });
  if (current.partFailure) {
    const reason = document.createElement('p'); reason.className = 'bulkNotice danger';
    reason.textContent = current.partFailure[current.language] || current.partFailure.message;
    $('bulkParts').append(reason);
  }
}
function bulkPackResult() {
  const current = bulkUI, owner = current.owner, pack = current.pack;
  $('bulkPackResult').innerHTML = '<p class="bulkPassed">' + pack.count + ' ' + esc(bulkText(pack.count === 1 ? 'design' : 'designs')) + ' · ' + (pack.bytes / 1024 / 1024).toFixed(1) + ' MiB</p><label>' + esc(bulkText('selection')) + '<select id="bulkShareIndex">' + pack.manifest.entries.map((entry, index) => '<option value="' + index + '">' + esc(entry.sku + ' · ' + entry.locale + ' · ' + (entry.format || entry.size)) + '</option>').join('') + '</select></label><div class="bulkPackActions">' + bulkButton('bulkZip', 'zip', true) + bulkButton('bulkImage', 'image') + bulkButton('bulkShare', 'share') + bulkButton('bulkCaption', 'caption') + bulkButton('bulkCaptionFile', 'captionFile') + '</div>';
  const run = (fn) => {
    const active = () => bulkOwns(current, owner) && current.pack === pack;
    try {
      Promise.resolve(fn(+$('bulkShareIndex').value)).then((status) => {
        if (active()) bulkStatus(status?.[current.language] || '');
      }).catch((err) => { if (active()) bulkShowError(err); });
    } catch (err) { if (active()) bulkShowError(err); }
  };
  act('bulkZip', () => run(() => bulkPackDownload(pack)));
  act('bulkImage', () => run((index) => bulkPackDownload(pack, { kind: 'image', index })));
  act('bulkShare', () => run((index) => bulkPackShare(pack, index)));
  act('bulkCaption', () => run((index) => bulkPackCopyCaption(pack, index)));
  act('bulkCaptionFile', () => run((index) => bulkPackDownload(pack, { kind: 'caption', index })));
  $('bulkPrepare').className = 'border';
  if (current.parts?.length) {
    const label = document.createElement('label');
    label.textContent = bulkText('partImages');
    const select = document.createElement('select'); select.id = 'bulkActivePart';
    current.parts.forEach((part, index) => {
      const option = document.createElement('option'); option.value = index;
      option.textContent = bulkText('part') + ' ' + part.partNumber + ' · ' + part.count + ' ' + bulkText(part.count === 1 ? 'design' : 'designs');
      option.selected = part === pack; select.append(option);
    });
    select.onchange = () => { current.pack = current.parts[+select.value]; bulkPackResult(); $('bulkActivePart').focus(); };
    label.append(select); $('bulkPackResult').prepend(label);
    $('bulkZip').textContent = bulkText('zip') + ' · ' + bulkText('part') + ' ' + pack.partNumber;
  }
  if (pack.warnings.length) {
    const warnings = document.createElement('p');
    warnings.id = 'bulkPackWarnings'; warnings.className = 'bulkNotice';
    warnings.textContent = pack.warnings.map((warning) => warning[current.language]).filter(Boolean).join(' ');
    $('bulkPackResult').prepend(warnings);
  }
  bulkStatus('');
  $('bulkZip').focus({ preventScroll: true });
  $('bulkPackResult').scrollIntoView({ block: 'center' });
}
function bulkRelease() {
  bulkUI?.controller?.abort(); bulkPackCancel();
  bulkUI?.saveObserver?.disconnect();
  $('modal').classList.remove('bulkDialog');
  $('close').ariaLabel = 'Close';
  bulkUI = null;
}
$('modal').addEventListener('dialogreplace', (event) => {
  if (bulkUI && event.detail !== bulkUI) bulkRelease();
});
$('modal').addEventListener('close', () => {
  if ($('modal').open || !$('modal').classList.contains('bulkDialog')) return;
  if (bulkUI?.applied) { side(); $('undo').focus({ preventScroll: true }); }
  else if (bulkUI?.opener?.closest('#left')) side('left');
  else if (bulkUI?.opener?.closest('#right')) side('right');
  if (!bulkUI?.applied) bulkUI?.opener?.focus({ preventScroll: true });
  bulkRelease();
  $('dialogBody').replaceChildren();
  $('modal').onkeydown = null;
});
