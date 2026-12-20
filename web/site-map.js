async function siteMapSource(file) {
  const t = siteText;
  if (!file.size || file.size > 10000000 || !['image/png','image/jpeg','image/webp'].includes(file.type))
    throw new Error(t('Choose a PNG, JPEG or WebP up to 10 MB.', 'Pilih PNG, JPEG atau WebP sehingga 10 MB.'));
  const bitmap = await createImageBitmap(file);
  try {
    const { width, height } = bitmap;
    if (width * height > 40000000)
      throw new Error(t('Choose an image up to 40 megapixels.', 'Pilih imej sehingga 40 megapiksel.'));
    const scale = Math.min(1, 1200 / Math.max(width, height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const src = canvas.toDataURL('image/webp', 0.9);
    if (!src.startsWith('data:image/webp;base64,'))
      throw new Error(t('Use a browser that can save WebP images.', 'Gunakan pelayar yang boleh menyimpan imej WebP.'));
    return src;
  } finally {
    bitmap.close();
  }
}

function editSiteMap() {
  const sheet = $('bandSheet'), t = siteText, current = doc.site.mapImage;
  const trigger = document.activeElement.id;
  let src = current?.src || '';
  sheet.innerHTML = `<div class="bandHeading"><h2 id="bandSheetTitle">${t('Map image','Imej peta')}</h2>
    <button id="bandClose" aria-label="${t('Close','Tutup')}">${icon('close')}</button></div>
    <form id="siteMapForm">
      <small id="siteMapScope">${t('All visit sections share this map in both languages.', 'Semua bahagian lawatan berkongsi peta ini dalam kedua-dua bahasa.')}</small>
      <img id="siteMapPreview" hidden alt="">
      <label>${current ? t('Replace map','Ganti peta') : t('Upload your map','Muat naik peta anda')}
        <input autofocus id="siteMapFile" type="file" accept="image/png,image/jpeg,image/webp" aria-describedby="siteMapScope siteMapHint"></label>
      <small id="siteMapHint">PNG, JPEG, WebP · 10 MB · 40 MP</small>
      <div id="siteMapStatus" role="status"></div>
      <label>${t('Alt text in English','Teks alternatif dalam bahasa Inggeris')}
        <textarea required lang="en" id="siteMapEn" rows="2" maxlength="160"></textarea></label>
      <label>${t('Alt text in Malay','Teks alternatif dalam bahasa Melayu')}
        <textarea required lang="ms" id="siteMapMs" rows="2" maxlength="160"></textarea></label>
      <footer><button type="button" id="siteMapRemove" aria-describedby="siteMapScope" ${current ? '' : 'hidden'}>${t('Remove everywhere','Buang di semua tempat')}</button>
        <button type="submit" class="primary" id="siteMapApply" disabled>${t('Apply','Gunakan')}</button></footer>
    </form>`;
  const form = $('siteMapForm'), file = $('siteMapFile'), preview = $('siteMapPreview');
  const en = $('siteMapEn'), ms = $('siteMapMs'), apply = $('siteMapApply'), status = $('siteMapStatus');
  en.value = current?.en || '';
  ms.value = current?.ms || '';
  function showPreview() {
    apply.disabled = !src;
    preview.hidden = !src;
    if (src) preview.src = src;
    else preview.removeAttribute('src');
  }
  showPreview();
  file.onchange = async () => {
    const selected = file.files[0];
    if (!selected) return;
    file.disabled = true;
    apply.disabled = true;
    status.textContent = t('Preparing map…','Menyediakan peta…');
    try {
      src = await siteMapSource(selected);
      status.textContent = t('Map ready. Check both descriptions.', 'Peta siap. Semak kedua-dua penerangan.');
    } catch (err) {
      file.value = '';
      status.textContent = err.constructor === Error ? err.message :
        t('Cannot read this map. Choose another image.', 'Peta ini tidak dapat dibaca. Pilih imej lain.');
    } finally {
      file.disabled = false;
      showPreview();
    }
  };
  function save(value) {
    sheet.close();
    siteUpdate(() => {
      if (value) doc.site.mapImage = value;
      else delete doc.site.mapImage;
    });
    $(trigger)?.focus();
  }
  $('siteMapRemove').onclick = () => save(null);
  form.onsubmit = e => {
    e.preventDefault();
    if (!src) return;
    for (const field of [en, ms]) {
      if (!field.value.trim()) {
        status.textContent = t('Describe the map in both languages.', 'Terangkan peta dalam kedua-dua bahasa.');
        return field.focus();
      }
    }
    if (current?.src === src && current.en === en.value.trim() && current.ms === ms.value.trim()) return sheet.close();
    save({ src, en: en.value.trim(), ms: ms.value.trim() });
  };
  sheet.showModal();
}
