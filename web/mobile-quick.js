// Phone shortcuts: the save chip and a Quick edit sheet. Quick edit mounts the
// same campaign fields as the Design panel and calls the same handlers
// (wireCampaignFields), so one edit still updates every version.
let quickOpen = false,
  quickReturn = null,
  quickTimer,
  quickFrame,
  quickObserver;
const quickIds = { prodName: 'qName', price: 'qPrice', cta: 'qCta' };
const phoneWord = (en, ms) => uiLanguage === 'ms' ? ms : en;
const phoneRecents = [];

function phoneTools(l) {
  $('phonePagesOpen').querySelector('span').textContent = phoneWord('Pages','Halaman');
  const ink = $('phoneInk'), bg = $('phoneBg');
  $('onObject').ariaLabel = phoneWord('Selection actions', 'Tindakan pilihan');
  for (const [id, en, ms] of [['openLeft','Assets','Aset'], ['text','Text','Teks'],
    ['mobileShape','Shapes','Bentuk'],
    ['photo','Upload','Muat naik'], ['quickEdit','Edit','Sunting'], ['openRight','Design','Reka']]) {
    const label = $(id).querySelector('span'), word = phoneWord(en, ms);
    if (label.textContent !== word) label.textContent = word;
  }
  ink.hidden = !l || selection.size !== 1 || !kitAccepts(l, 'colour');
  for (const [button, value, label] of [
    [ink, l?.fill, phoneWord('Colour','Warna')],
    [bg, design().bg, phoneWord('Paper','Latar')],
  ]) {
    button.querySelector('span').textContent = label;
    button.ariaLabel = (button === bg ? phoneWord('Background', 'Latar belakang') : label) + ' ' + (value || '');
    button.style.setProperty('--paint', value);
    button.onclick = () => phoneColours(button === bg);
  }
}

function phoneColours(background) {
  const scene = design(), page = key(), id = background ? '' : selected;
  const current = kitRead(background ? scene : layer(), 'colour');
  const same = [scene, ...scene.layers].filter(target =>
    kitAccepts(target, 'colour') && kitRead(target, 'colour') === current);
  const matches = same.filter(target => !target.locked);
  const locked = same.length - matches.length;
  const kit = (doc.brandKit || []).filter(item => item.kind === 'colour');
  const sheet = document.createElement('dialog');
  sheet.id = 'phonePaint';
  sheet.setAttribute('aria-labelledby', 'phonePaintTitle');
  const rowOf = (key, label, values) => !values.length ? '' :
    `<section data-row="${key}"><h3>${label}</h3><div class="phoneSwatches">${paintChoices(values, current)}</div></section>`;
  sheet.innerHTML = `<div class="dialogHead"><h2 id="phonePaintTitle">${background ? phoneWord('Background','Latar belakang') : phoneWord('Colour','Warna')}</h2>
    ${toolButton('phonePaintClose','close',phoneWord('Close','Tutup'))}</div>
    ${matches.length > 1 ? `<label class="phoneAll"><input type="checkbox">${phoneWord('Change everywhere','Tukar semua')} · ${matches.length} ${phoneWord('on this design','pada reka bentuk ini')}</label>` : ''}
    ${locked ? `<small>${locked} ${phoneWord('locked, unchanged','dikunci, tidak berubah')}</small>` : ''}
    ${rowOf('board', phoneWord('On this design','Pada reka bentuk ini'), pagePaints())}
    ${rowOf('kit', phoneWord('Brand Kit','Kit jenama'), kit.map(item => item.value))}
    ${rowOf('palette', phoneWord('Palette','Palet'), [...palette, '#ffffff', '#10372e', '#000000'])}
    ${rowOf('recent', phoneWord('Recent','Terkini'), phoneRecents)}
    <button type="button" class="phoneCustom" aria-haspopup="dialog" style="--paint:${current}">${phoneWord('Custom colour','Warna pilihan')}</button>`;
  document.body.append(sheet);
  sheet.onclose = () => {
    sheet.remove();
    holder.style.removeProperty('--paint-rise');
  };
  const brand = new Map();
  sheet.querySelectorAll('[data-row=kit] button').forEach((b,i) => {
    b.ariaLabel = kit[i].name;
    brand.set(b, kit[i]);
  });
  const text = scene.layers.filter(l => l.kind === 'text' && !l.hidden);
  if (background || layer().kind === 'text') {
    const risk = value => background ? text.some(l => inspectionRatio(l.fill, value, l.opacity) < 3)
      : inspectionRatio(value, scene.bg) < 3;
    for (const row of sheet.querySelectorAll('.phoneSwatches')) {
      for (const b of [...row.children]) {
        if (!risk(b.value)) continue;
        b.classList.add('lowContrast');
        b.setAttribute('aria-describedby', 'paintContrastNote');
        row.append(b);
      }
    }
    if (sheet.querySelector('.lowContrast')) {
      sheet.querySelector('.phoneCustom').insertAdjacentHTML('beforebegin',
        `<small id="paintContrastNote" class="contrastNote">${phoneWord('Dimmed colours may make text hard to read.', 'Warna yang dimalapkan mungkin menyukarkan bacaan.')}</small>`);
    }
  }
  $('phonePaintClose').onclick = () => sheet.close();
  function targets() {
    return sheet.querySelector('.phoneAll input')?.checked ? matches : [background ? scene : layer()];
  }
  function apply(value, item) {
    sheet.close();
    if (page !== key() || (!background && id !== selected)) return;
    const ids = new Set(targets().map(target => target.id || ''));
    changeLayer((_, s) => {
      for (const target of [s, ...s.layers]) {
        if (!ids.has(target.id || '')) continue;
        if (item && !kitInstance(target)) kitApply(target, item);
        else target[target === s ? 'bg' : 'fill'] = value;
      }
    });
    const recent = phoneRecents.indexOf(value);
    if (recent >= 0) phoneRecents.splice(recent, 1);
    phoneRecents.unshift(value);
    if (phoneRecents.length > 8) phoneRecents.pop();
  }
  sheet.onclick = e => {
    const b = e.target.closest('.phoneSwatches button');
    if (b) apply(b.value, brand.get(b));
    else if (e.target === sheet && e.clientY < sheet.getBoundingClientRect().top) sheet.close();
  };
  sheet.querySelector('.phoneCustom').onclick = () => {
    const trigger = $(background ? 'phoneBg' : 'phoneInk');
    trigger.value = current.toLowerCase();
    sheet.close();
    const ids = new Set(targets().map(target => target.id || ''));
    let previous = scene;
    pickColour(trigger, value => apply(value), ids.size, value => {
      if (page !== key() || (!background && id !== selected)) return;
      const next = value === current.toLowerCase() ? scene : { ...scene,
        bg: ids.has('') ? value : scene.bg,
        layers: scene.layers.map(l => ids.has(l.id) ? { ...l, fill: value } : l) };
      // Plain paper is the renderer’s first rect. Effects can wrap it in other groups.
      const paper = $('poster').querySelector('svg > rect:first-child');
      if (ids.has('') && (scene.dither || !paper)) draw(next);
      else {
        if (ids.has('')) paper.setAttribute('fill', next.bg);
        if (!ids.has('') || ids.size > 1)
          updatePoster(next, patchRender({ ...previous, bg: next.bg }, next));
      }
      previous = next;
    });
  };
  sheet.showModal();
  if (!background) {
    const target = $('hit').querySelector('.target.selected');
    if (!target) return;
    const rect = target.getBoundingClientRect(), top = view.getBoundingClientRect().top + 12;
    const room = sheet.getBoundingClientRect().top - top - 12;
    // Shift the live preview only. Undo, zoom, and the saved camera stay untouched.
    const dy = Math.min(0, top + room - rect.bottom);
    holder.style.setProperty('--paint-rise', Math.max(dy, top - rect.top) + 'px');
  }
}

function paintChoices(values, current) {
  return values.map(hex =>
    `<button type="button" value="${hex}" style="--paint:${hex}" aria-label="${hex}" aria-pressed="${hex.toLowerCase() === current.toLowerCase()}"></button>`
  ).join('');
}

function quickPaint() {
  const box = $('qPaint');
  if (!box) return;
  const title = design().layers.find(l => l.id === 'title');
  box.hidden = !title || title.locked || title.hidden;
  if (box.hidden) return;
  const bg = design().bg;
  const colours = [...new Set([title.fill.toLowerCase(), ...pagePaints(), '#ffffff', '#10372e', '#000000', '#ac233b'])]
    .filter(hex => hex === title.fill.toLowerCase() || inspectionRatio(hex, bg) >= 3)
    .sort((a,b) => Number(inspectionRatio(a,bg) < 3) - Number(inspectionRatio(b,bg) < 3));
  const choices = colours.slice(0, 4);
  if (!choices.includes(title.fill.toLowerCase())) choices[3] = title.fill.toLowerCase();
  box.innerHTML = `<small>${phoneWord('Headline colour · this design','Warna tajuk · reka bentuk ini')}</small>` +
    `<div class="phoneSwatches">${paintChoices(choices, title.fill)}<button id="qMore" type="button" aria-haspopup="dialog">+ ${phoneWord('More','Lagi')}</button></div>`;
  box.onclick = e => {
    if (e.target.closest('#qMore')) {
      closeQuickEdit(false);
      if ($('modal').open) return;
      $('quickSheet').hidden = $('quickShade').hidden = true;
      pick('title');
      phoneColours(false);
      return;
    }
    const value = e.target.closest('button')?.value;
    if (!value) return;
    commitQuickFocus();
    if ($('modal').open) return;
    changeLayer((_, s) => s.layers.find(l => l.id === 'title').fill = value);
    quickPaint();
    box.querySelector('[aria-pressed=true]')?.focus({preventScroll:true});
  };
}

function quickParts() {
  let shade = $('quickShade'),
    sheet = $('quickSheet');
  if (sheet) return { shade, sheet };
  document.body.insertAdjacentHTML(
    'beforeend',
    '<div id="quickShade" hidden></div>' +
      '<section id="quickSheet" role="dialog" aria-modal="true" aria-labelledby="quickTitle" hidden></section>',
  );
  shade = $('quickShade');
  sheet = $('quickSheet');
  shade.onclick = () => closeQuickEdit();
  sheet.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      closeQuickEdit();
    } else if (e.key === 'Tab') {
      const items = [...sheet.querySelectorAll('button, input')].filter((x) => !x.disabled);
      if (!items.length) return;
      const first = items[0],
        last = items[items.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === sheet.querySelector('#quickTitle'))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  });
  sheet.addEventListener('focusin', quickViewport);
  return { shade, sheet };
}

function phoneMotionButton(id) {
  if (typeof window.vid?.makeReel !== 'function' || !narrow()) return '';
  return `<button type="button" class="border phoneMotion" id="${id}">${phoneWord('Make it move','Jadikan video')}</button>`;
}
async function phoneMotion() {
  if (quickOpen) {
    closeQuickEdit(false);
    if ($('modal').open) return;
    $('quickShade').hidden = $('quickSheet').hidden = true;
  } else closeDialog();
  try {
    await window.vid.makeReel(key(), {});
  } catch (e) {
    if (e.name !== 'AbortError') error(phoneWord('Could not start the video.', 'Video tidak dapat dimulakan.'));
  }
}
function quickLabels() {
  if ($('qMotion')) $('qMotion').textContent = phoneWord('Make it move','Jadikan video');
  $('quickTitle').textContent = phoneWord('Quick edit', 'Sunting pantas');
  $('quickDone').textContent = phoneWord('Done', 'Selesai');
  if (!$('qName')) return;
  for (const [id, en, ms] of [['qName','Product name · 3 sizes','Nama produk · 3 saiz'],
    ['qPrice','Price (RM) · 6 versions','Harga (RM) · 6 versi'], ['qCta','Button text · 3 sizes','Teks butang · 3 saiz']])
    $(id).parentElement.firstChild.nodeValue = phoneWord(en, ms);
  $('quickSheet').querySelector('.sub').textContent = phoneWord(
    'Price updates all 6 versions. Text updates the 3 sizes in this language.',
    'Harga berubah untuk semua 6 versi. Teks berubah untuk ketiga-tiga saiz dalam bahasa ini.');
}

function renderQuickEdit() {
  const { sheet } = quickParts();
  const p = row();
  const editable = !standalone() && linkedDesign();
  sheet.innerHTML =
    '<div class="qHead"><div><h2 id="quickTitle" tabindex="-1">Quick edit</h2><small>' +
    esc(p.sku || '') +
    '</small></div><button type="button" id="quickDone" class="primary">Done</button></div>' +
    (editable
      ? '<span class="artLanguage">Artwork language</span><div class="seg lang" role="group" aria-label="Artwork language">' +
        langs
          .map(
            (k) =>
              '<button type="button" data-lang="' +
              k +
              '" aria-pressed="' +
              (lang === k) +
              '" class="' +
              (lang === k ? 'active' : '') +
              '">' +
              (k === 'en' ? 'English' : 'Bahasa Melayu') +
              '</button>',
          )
          .join('') +
        '</div>' +
        '<div class="qFields">' +
        '<label class="qName">Product name<input id="qName" type="text" autocomplete="off" autocapitalize="words" enterkeyhint="next" value="' +
        esc(p['name_' + lang]) +
        '"></label>' +
        '<label>Price (RM)<input id="qPrice" type="text" inputmode="decimal" autocomplete="off" enterkeyhint="next" value="' +
        esc(p.price_myr) +
        '"></label>' +
        '<label>Button text<input id="qCta" type="text" autocomplete="off" enterkeyhint="done" value="' +
        esc(p['cta_' + lang]) +
        '"></label></div>' +
        '<div id="qPaint"></div><p class="sub">Price updates all 6 versions. Text updates the 3 sizes in this language.</p>'
      : '<p class="sub">This design has its own text. Close this sheet and tap the text on the canvas to edit it.</p>');
  sheet.querySelector('.sub').insertAdjacentHTML('beforebegin', phoneMotionButton('qMotion'));
  if ($('qMotion')) $('qMotion').onclick = phoneMotion;
  quickLabels();
  $('quickDone').onclick = () => closeQuickEdit();
  sheet.querySelectorAll('[data-lang]').forEach((b) => {
    b.onclick = () => {
      if (lang === b.dataset.lang) return;
      commitQuickFocus();
      lang = b.dataset.lang;
      paint();
      syncQuickEdit();
      quickPaint();
    };
  });
  if (!editable) return;
  quickPaint();
  wireCampaignFields(quickIds);
  // Enter moves to the next field, then dismisses the keyboard.
  const order = ['qName', 'qPrice', 'qCta'];
  order.forEach((id, i) => {
    $(id).onfocus = e => e.target.select();
    $(id).onkeydown = (e) => {
      if (e.key !== 'Enter' || e.isComposing) return;
      e.preventDefault();
      $(id).blur();
      if (order[i + 1]) $(order[i + 1]).focus();
    };
  });
}

// Taps on a button do not blur a focused input on iOS, so commit explicitly.
function commitQuickFocus() {
  const el = document.activeElement;
  if (el && $('quickSheet')?.contains(el) && el.matches('input')) el.blur();
}

function syncQuickEdit() {
  if (!quickOpen) return;
  const sheet = $('quickSheet'),
    p = row();
  const set = (id, v) => {
    const el = $(id);
    if (el && document.activeElement !== el && el.value !== v) el.value = v;
  };
  set('qName', p['name_' + lang]);
  set('qPrice', p.price_myr);
  set('qCta', p['cta_' + lang]);
  quickLabels();
  quickViewport();
  sheet.querySelectorAll('[data-lang]').forEach((b) => {
    const on = b.dataset.lang === lang;
    b.classList.toggle('active', on);
    b.setAttribute('aria-pressed', on);
  });
}

function quickViewport() {
  if (!quickOpen) return;
  const sheet = $('quickSheet'), v = window.visualViewport;
  const height = v?.height ?? innerHeight, top = v?.offsetTop ?? 0;
  const keyboard = Math.max(0, innerHeight - height - top);
  const rect = view.getBoundingClientRect();
  const start = Math.max(top, rect.top), room = innerHeight - keyboard - start;
  sheet.style.setProperty('--kb', keyboard + 'px');
  sheet.style.setProperty('--vvh', height + 'px');
  sheet.classList.toggle('compact', height <= 460);
  // With the keyboard up, keep Done and one labelled row visible as focus moves.
  const minSheet = height <= 460 && $('qName') ? 176 : 280;
  const limit = room >= minSheet + 112 ? Math.max(minSheet, room - 180) : height;
  sheet.style.setProperty('--quick-limit', limit + 'px');
  // offsetHeight excludes the slide-in transform.
  const available = room - sheet.offsetHeight - 24;
  const left = Math.max(rect.left, v?.offsetLeft ?? 0);
  const right = Math.min(rect.right, (v?.offsetLeft ?? 0) + (v?.width ?? innerWidth));
  const ratio = 1080 / SIZES[size];
  const width = Math.min(right - left - 24, available * ratio);
  const preview = available >= 88 && width > 0;
  view.classList.toggle('quickPreview', preview);
  if (preview) {
    holder.style.setProperty('--quick-width', width + 'px');
    holder.style.setProperty('--quick-height', width / ratio + 'px');
    holder.style.setProperty('--quick-x', (left + right) / 2 - rect.left + 'px');
    holder.style.setProperty('--quick-y', start - rect.top + 12 + available / 2 + 'px');
  }
  const field = document.activeElement;
  if (sheet.contains(field) && field.matches('input,button') && field.id !== 'quickDone') {
    const bounds = (field.closest('label') || field).getBoundingClientRect();
    const above = sheet.querySelector('.qHead').getBoundingClientRect().bottom + 4;
    const below = sheet.getBoundingClientRect().bottom - 4;
    if (bounds.bottom > below) sheet.scrollTop += bounds.bottom - below;
    else if (bounds.top < above) sheet.scrollTop += bounds.top - above;
  }
}

function openQuickEdit() {
  if (quickOpen) return;
  side();
  quickOpen = true;
  quickReturn = document.activeElement;
  renderQuickEdit();
  const { shade, sheet } = quickParts();
  clearTimeout(quickTimer);
  shade.hidden = sheet.hidden = false;
  sheet.scrollTop = 0;
  quickViewport();
  quickObserver = new ResizeObserver(quickViewport);
  quickObserver.observe(sheet);
  quickObserver.observe(view);
  window.addEventListener('resize', quickViewport);
  window.visualViewport?.addEventListener('resize', quickViewport);
  window.visualViewport?.addEventListener('scroll', quickViewport);
  quickFrame = requestAnimationFrame(() => {
    shade.classList.add('on');
    sheet.classList.add('on');
  });
  $('quickTitle').focus({ preventScroll: true });
  $('quickEdit').setAttribute('aria-expanded', 'true');
}

function closeQuickEdit(restore = true) {
  if (!quickOpen) return;
  commitQuickFocus();
  quickOpen = false;
  const { shade, sheet } = quickParts();
  cancelAnimationFrame(quickFrame);
  quickObserver.disconnect();
  quickObserver = null;
  window.removeEventListener('resize', quickViewport);
  view.classList.remove('quickPreview');
  for (const prop of ['width', 'height', 'x', 'y']) holder.style.removeProperty('--quick-' + prop);
  window.visualViewport?.removeEventListener('resize', quickViewport);
  window.visualViewport?.removeEventListener('scroll', quickViewport);
  shade.classList.remove('on');
  sheet.classList.remove('on');
  $('quickEdit').setAttribute('aria-expanded', 'false');
  quickTimer = setTimeout(() => {
    if (!quickOpen) shade.hidden = sheet.hidden = true;
  }, 240);
  if (restore) (quickReturn?.isConnected ? quickReturn : $('quickEdit')).focus?.({ preventScroll: true });
  quickReturn = null;
}

// Save chip: a tap explains the state, or saves a project file when autosave failed.
{
  const status = $('status');
  const saveFile = () => $('save').click();
  status.addEventListener('click', (e) => {
    if (e.target.closest('.statusSave')) saveFile();
    else if (status.dataset.state === 'saved' && status.title) toast(status.title);
  });
  status.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.closest('.statusSave')) {
      e.preventDefault();
      saveFile();
    }
  });
  $('quickEdit').onclick = () => (quickOpen ? closeQuickEdit() : openQuickEdit());
  matchMedia('(max-width:980px)').addEventListener('change', (e) => {
    if (!e.matches) closeQuickEdit(false);
  });
}
