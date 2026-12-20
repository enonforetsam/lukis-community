function editCafeMenu(openSheet,update) {
  const t = siteText, draft = menuSettings(), {categories,assignments} = draft;
  openSheet(t('Edit menu','Sunting menu'), `<form id="menuForm"><div id="menuScroll">
    <strong>${t('Categories','Kategori')} · EN / MS</strong><div id="menuNames"></div>
    <strong>${t('Featured items','Pilihan utama')}</strong><div id="menuPicks"></div>
    <label for="menuRanking">${t('Badge for all selected items','Label untuk semua item dipilih')}</label>
    <select id="menuRanking"><option value="featured">${t('Featured','Pilihan utama')}</option><option value="best">${t('Best seller','Terlaris')}</option></select>
    <strong>${t('Categories and descriptions','Kategori dan penerangan')} · ${siteLocale.toUpperCase()}</strong><div id="menuItems"></div>
    </div><button class="primary" id="menuApply">${t('Apply','Gunakan')}</button></form>`, '#bandClose');
  const products = doc.products;
  const productName = p => esc(p['name_'+siteLocale]);
  const pick = (sku,i) => `<select aria-label="${t('Featured item','Pilihan utama')} ${i+1}">
    <option value="">${t('None','Tiada')}</option>${products.map((p,j) =>
      `<option value="${j}" ${p.sku === sku ? 'selected' : ''}>${productName(p)}</option>`).join('')}</select>`;
  $('menuPicks').innerHTML = [0,1,2].map(i => pick(draft.picks[i],i)).join('');
  $('menuRanking').value = draft.ranking;
  $('menuPicks').onchange = () => { $('menuRanking').value = 'featured'; };
  const options = sku => categories.map(({id,names},i) =>
    `<option value="${i}" ${assignments[sku] === id ? 'selected' : ''}>${esc(t(...names))}</option>`).join('');
  const locale = siteLocale, description = t('Description (optional)','Penerangan (pilihan)');
  $('menuItems').innerHTML = products.map(p => `<div>
    <label>${productName(p)}<select></select></label>
    <input lang="${locale}" placeholder="${description}" aria-label="${description}: ${productName(p)}"
      value="${esc(draft.descriptions[p.sku][locale])}"></div>`).join('');
  const selects = products.map(({sku},i) => {
    const row = $('menuItems').children[i], select = row.querySelector('select');
    select.onchange = () => { assignments[sku] = categories[select.value].id; };
    row.querySelector('input').oninput = e => { draft.descriptions[sku][locale] = e.target.value.trim(); };
    return select;
  });
  function refreshOptions() {
    selects.forEach((select,i) => { select.innerHTML = options(products[i].sku); });
  }
  function names() {
    $('menuNames').innerHTML = categories.map((c,i) => `<div>${c.names.map((name,j) =>
      `<input required pattern=".*\\S.*" maxlength="24" aria-label="${t('Category','Kategori')} ${i+1} ${j?'MS':'EN'}" lang="${j?'ms':'en'}" value="${esc(name)}">`).join('')}
      ${[-1,1].map(step => `<button type="button" data-step="${step}" aria-label="${step<0?t('Move up','Alih ke atas'):t('Move down','Alih ke bawah')} ${i+1}" ${categories[i+step]?'':'disabled'}>${icon(step<0?'up':'down')}</button>`).join('')}</div>`).join('');
    refreshOptions();
  }
  names();
  $('menuNames').oninput = e => {
    const i = [...$('menuNames').querySelectorAll('input')].indexOf(e.target);
    categories[Math.floor(i/2)].names[i%2] = e.target.value.trim();
  };
  $('menuNames').onchange = refreshOptions;
  $('menuNames').onclick = e => {
    const b = e.target.closest('[data-step]');
    if (!b) return;
    const i = [...$('menuNames').children].indexOf(b.parentElement), j = i + Number(b.dataset.step);
    [categories[i],categories[j]] = [categories[j],categories[i]];
    names();
    const row = $('menuNames').children[j];
    (row.querySelector(`[data-step="${b.dataset.step}"]:enabled`) || row.querySelector('button:enabled')).focus();
  };
  $('menuForm').onsubmit = e => {
    e.preventDefault();
    draft.picks = [...new Set([...$('menuPicks').querySelectorAll('select')].filter(s => s.value !== '').map(s => products[s.value].sku))];
    draft.ranking = $('menuRanking').value;
    update(() => { doc.site.menu = draft; },'siteMenu');
  };
}
