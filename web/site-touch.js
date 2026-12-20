function siteActions() {
  const root = $('siteActions'), bands = siteBands(), t = siteText;
  if (!bands.some(b => b.kind === siteSelection)) siteSelection = bands[0]?.kind;
  const index = bands.findIndex(b => b.kind === siteSelection), band = bands[index];
  const label = kind => t(...siteKinds[kind]);
  const missing = Object.keys(siteKinds).filter(kind => !bands.some(b => b.kind === kind));
  const variants = siteVariants[siteSelection] || [];
  const active = variants.find(v => v[0] === band?.variant) || variants[0];
  const position = i => `${i + 1} / ${bands.length}`;
  const order = t('Page sections', 'Bahagian halaman');
  const layout = t('Layout', 'Susun atur');
  const arrow = (id, name, disabled) => `<button id="${id}" aria-label="${name}" title="${name}" ${disabled ? 'disabled' : ''}>${icon('up')}</button>`;
  const days = () => doc.business.days === 'Mo-Sa' ? t('Mon–Sat', 'Isnin–Sabtu') : t('Every day', 'Setiap hari');
  root.lang = uiLanguage;
  root.setAttribute('role', 'group');
  root.setAttribute('aria-label', order);
  root.innerHTML = (band ? `<div class="bandBar">
      <button id="bandOrder" aria-haspopup="dialog" title="${order}">${icon('list')}<span>${label(band.kind)}</span><small>${position(index)}</small></button>
      ${arrow('bandUp', t('Move up', 'Alih ke atas'), !index)}
      ${arrow('bandDown', t('Move down', 'Alih ke bawah'), index === bands.length - 1)}
      <button id="bandDelete" aria-label="${t('Delete', 'Padam')}" title="${t('Delete', 'Padam')}">${icon('trash')}</button>
    </div><div class="bandFields">
      ${active ? `<button id="bandVariant" aria-haspopup="dialog"><span><small>${layout}</small>${t(active[1], active[2])}</span>${icon('down')}</button>` : ''}
      ${band.kind === 'hero' ? `<label><span>${t('Alt text', 'Teks alternatif')}</span><textarea rows="2" enterkeyhint="done" id="siteAlt" maxlength="160">${esc(band.alt[siteLocale])}</textarea></label>` : ''}
      ${band.kind === 'menu' ? `<button id="siteMenu" aria-haspopup="dialog">${t('Edit menu','Sunting menu')}${icon('list')}</button>` : ''}
      ${band.kind === 'location' || band.kind === 'contact' && band.variant === 'map' ? `<button id="siteMap" aria-haspopup="dialog">${t('Edit map','Sunting peta')}</button>` : ''}
      ${band.kind === 'hours' ? `<button id="siteDays"><span><small>${t('Open on', 'Hari operasi')}</small>${days()}</span>${icon('reset')}</button>` : ''}
    </div>` : '') + (missing.length ? `<button id="bandAdd" aria-haspopup="dialog">${icon('plus')}${t('Add section','Tambah bahagian')}</button>` : '') +
    '<dialog id="bandSheet" aria-labelledby="bandSheetTitle"></dialog>';

  const sheet = $('bandSheet');
  function update(fn, focus) {
    if (sheet.open) sheet.close();
    siteUpdate(fn);
    const target = $(focus);
    (target && !target.disabled ? target : $('bandOrder') || $('bandAdd'))?.focus();
  }
  function move(from, to) {
    if (from === to || to < 0 || to >= bands.length) return;
    update(() => {
      const [item] = bands.splice(from, 1);
      bands.splice(to, 0, item);
      siteSelection = item.kind;
    }, to < from ? 'bandUp' : 'bandDown');
  }
  function openSheet(title, content, initial) {
    sheet.innerHTML = `<div class="bandHeading"><h2 id="bandSheetTitle">${title}</h2>
      <button id="bandClose" aria-label="${t('Close', 'Tutup')}">${icon('close')}</button></div>${content}`;
    sheet.querySelector(initial).autofocus = true;
    sheet.showModal();
  }
  sheet.onkeydown = e => e.stopPropagation();
  root.onclick = e => {
    if (e.target === sheet) {
      const r = sheet.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) sheet.close();
      return;
    }
    const button = e.target.closest('button');
    if (!button || button.disabled) return;
    const { id, dataset } = button;
    if (id === 'bandClose') return sheet.close();
    if (id === 'siteMenu') return editCafeMenu(openSheet,update);
    if (id === 'siteMap') return editSiteMap();
    if (id === 'bandAdd') return openSheet(t('Add section','Tambah bahagian'),
      missing.map(k => `<button data-add="${k}">${icon('plus')}${label(k)}</button>`).join(''), '[data-add]');
    if (dataset.add) return update(() => {
      siteSelection = dataset.add;
      bands.push(newBand(siteSelection));
    }, 'bandOrder');
    if (id === 'bandUp') return move(index, index - 1);
    if (id === 'bandDown') return move(index, index + 1);
    if (id === 'bandDelete') return update(() => {
      bands.splice(index, 1);
      siteSelection = (bands[index] || bands.at(-1))?.kind;
    }, 'bandOrder');
    if (id === 'siteDays') return update(() => {
      changeBusiness('days', doc.business.days === 'Mo-Sa' ? 'Mo-Su' : 'Mo-Sa');
    }, 'siteDays');
    if (id === 'bandVariant') {
      openSheet(`${label(band.kind)} · ${layout}`, variants.map(([key, en, ms]) =>
        `<button data-variant="${esc(key)}" aria-current="${key === active[0]}">${t(en, ms)}${key === active[0] ? icon('check') : ''}</button>`
      ).join(''), '[aria-current=true]');
    } else if (dataset.variant) {
      if (dataset.variant === active[0]) return sheet.close();
      update(() => { band.variant = dataset.variant; }, 'bandVariant');
    } else if (id === 'bandOrder') {
      openSheet(order, `<p>${t('Drag a handle, or select a section and use Move up or Move down.', 'Seret pemegang atau pilih bahagian dan gunakan Alih ke atas atau Alih ke bawah.')}</p>
        <div id="bandList">${bands.map(({kind}, i) => `<div class="bandRow">
          <button data-band="${kind}" aria-current="${index === i}"><small>${i + 1}</small>${label(kind)}${i === index ? icon('check') : ''}</button>
          ${bands.length > 1 ? '<span class="bandGrip" aria-hidden="true"></span>' : ''}</div>`).join('')}</div>`, '[aria-current=true]');
      siteBandDrag($('bandList'), move);
    } else if (dataset.band) {
      sheet.close();
      siteSelection = dataset.band;
      siteActions();
      $('bandOrder').focus();
      $('siteFrame').contentDocument.getElementById(siteSelection)?.scrollIntoView({block: 'start'});
    }
  };
  const alt = $('siteAlt');
  if (alt) {
    alt.onkeydown = e => {
      if (e.isComposing || !['Escape', 'Enter'].includes(e.key)) return;
      e.preventDefault();
      if (e.key === 'Escape') alt.value = band.alt[siteLocale];
      e.stopPropagation();
      alt.blur();
      $('bandOrder').focus();
    };
    // Rebuilding the inspector during blur would swallow the next click.
    alt.onchange = () => {
      const locale = siteLocale;
      if (alt.value === band.alt[locale]) return;
      edit(() => { band.alt[locale] = alt.value; });
      const image = $('siteFrame').contentDocument.querySelector('#hero img');
      if (image) image.alt = band.alt[locale];
    };
  }
}

function siteBandDrag(list, move) {
  const rows = [...list.children];
  list.onpointerdown = e => {
    if (!e.isPrimary || e.button !== 0 || !e.target.matches('.bandGrip') || list.hasPointerCapture(e.pointerId)) return;
    e.preventDefault();
    const row = e.target.parentElement, from = rows.indexOf(row), id = e.pointerId;
    const sheet = list.closest('dialog'), start = e.clientY + sheet.scrollTop;
    const step = rows[1].offsetTop - rows[0].offsetTop;
    let to = from, frame = 0, delta = 0;
    list.setPointerCapture(id);
    row.classList.add('lifting');
    const position = () => Math.max(0, Math.min(rows.length - 1, from + Math.round(delta / step)));
    function drawDrag() {
      frame = 0;
      row.style.transform = `translateY(${delta}px)`;
      if (position() === to) return;
      to = position();
      rows.forEach((item, i) => {
        if (i === from) return;
        const shift = i > from && i <= to ? -step : i < from && i >= to ? step : 0;
        item.style.transform = `translateY(${shift}px)`;
      });
    }
    list.onpointermove = event => {
      if (event.pointerId !== id) return;
      delta = event.clientY + sheet.scrollTop - start;
      frame ||= requestAnimationFrame(drawDrag);
    };
    list.onpointerup = list.onpointercancel = list.onlostpointercapture = event => {
      if (event.pointerId !== id) return;
      list.onpointermove = list.onpointerup = list.onpointercancel = list.onlostpointercapture = null;
      row.classList.remove('lifting');
      rows.forEach(item => item.style.removeProperty('transform'));
      cancelAnimationFrame(frame);
      if (event.type === 'pointerup' && sheet.open) {
        delta = event.clientY + sheet.scrollTop - start;
        if (list.hasPointerCapture(id)) list.releasePointerCapture(id);
        const destination = position();
        requestAnimationFrame(() => { if (sheet.open) move(from,destination); });
      }
    };
  };
}
