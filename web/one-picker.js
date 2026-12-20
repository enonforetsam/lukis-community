// One colour picker on wide screens. The colour field, hex code and eyedropper
// sit above the swatches, every pick applies at once, and "Change all" is
// offered after a pick instead of as a mode chosen before it. All picks made
// while the picker is open are one undo step. Phones keep the swatch sheet.
const phoneSwatchSheet = phoneColours;
phoneColours = function (background) {
  if (matchMedia('(max-width: 540px)').matches) return phoneSwatchSheet(background);
  return onePicker(background);
};

// prop is the colour being edited: bg or accent on the page, fill or stroke on
// the selected layer. Only bg and fill take brand links and offer Change all.
function onePicker(background, prop = background ? 'bg' : 'fill', title) {
  $('phonePaint')?.close();
  const plain = prop === 'bg' || prop === 'fill';
  const scene = design(),
    snap = copyScene(scene),
    page = key(),
    id = background ? '' : selected,
    self = background ? scene : layer();
  const original = (plain ? kitRead(self, 'colour') : self[prop] || '').toLowerCase();
  const same = !plain ? [] : [scene, ...scene.layers].filter(
    (t) => kitAccepts(t, 'colour') && kitRead(t, 'colour').toLowerCase() === original,
  );
  const matches = same.filter((t) => !t.locked),
    locked = same.length - matches.length;
  const others = new Set(matches.map((t) => t.id || '').filter((k) => k !== id));
  const kit = (doc.brandKit || []).filter((item) => item.kind === 'colour');
  const text = scene.layers.filter((l) => l.kind === 'text' && !l.hidden);
  const photo = backgroundPhoto(scene);

  // Each colour is offered once: brand colours keep their own row so a pick
  // still links to the kit, and later rows skip what an earlier row shows.
  const seen = new Set();
  const fresh = (values) =>
    values.map((v) => v.toLowerCase()).filter((v) => !seen.has(v) && seen.add(v));
  const kitValues = fresh(kit.map((item) => item.value));
  const rows = [
    ['board', barWord('In this design', 'Dalam reka bentuk ini'), fresh(pagePaints())],
    ['kit', barWord('Brand Kit', 'Kit jenama'), kitValues],
    ['palette', barWord('Palette', 'Palet'), fresh([...palette, '#ffffff', '#10372e', '#000000'])],
    ['recent', barWord('Recent', 'Terkini'), fresh(phoneRecents)],
  ];
  title ||= background ? barWord('Background colour', 'Warna latar') : barWord('Text colour', 'Warna teks');

  const sheet = document.createElement('dialog');
  sheet.id = 'phonePaint';
  sheet.className = 'onePick';
  sheet.dataset.background = prop === 'bg';
  sheet.setAttribute('aria-labelledby', 'phonePaintTitle');
  sheet.innerHTML =
    `<div class="dialogHead"><h2 id="phonePaintTitle">${title}</h2>${toolButton('phonePaintClose', 'close', barWord('Close', 'Tutup'))}</div>` +
    `<div id="onePad" role="slider" tabindex="0" autofocus aria-valuemin="0" aria-valuemax="100" ` +
    `aria-label="${barWord('Saturation and brightness', 'Ketepuan dan kecerahan')}" ` +
    `aria-description="${barWord('Left and right adjust saturation. Up and down adjust brightness.', 'Kiri dan kanan mengubah ketepuan. Atas dan bawah mengubah kecerahan.')}"><span></span></div>` +
    `<input id="oneHue" type="range" min="0" max="360" step="1" aria-label="${barWord('Hue', 'Rona')}">` +
    `<div class="oneValues">` +
    (window.EyeDropper ? toolButton('oneSample', 'pipette', barWord('Pick a colour from the screen', 'Pilih warna pada skrin')) : '') +
    `<input id="oneHex" type="text" autocomplete="off" spellcheck="false" autocapitalize="characters" aria-label="${barWord('Colour code', 'Kod warna')}" aria-describedby="oneError">` +
    `<i class="oneChip" aria-hidden="true"></i></div>` +
    `<p id="oneError" role="alert" hidden></p>` +
    `<p class="oneRead" aria-live="polite"></p>` +
    (prop === 'stroke' ? `<button type="button" id="oneNone" class="border">${barWord('No border', 'Tiada garis')}</button>` : '') +
    rows
      .filter(([, , values]) => values.length)
      .map(([row, label, values]) =>
        `<section data-row="${row}"><h3>${label}</h3><div class="phoneSwatches">${paintChoices(values, original)}</div></section>`)
      .join('') +
    `<p class="oneLegend" hidden>${barWord('Hard to read on this background', 'Sukar dibaca pada latar ini')}</p>` +
    `<div class="oneAll" hidden><span></span><button type="button" class="border"></button></div>`;
  document.body.append(sheet);

  const pad = sheet.querySelector('#onePad'),
    hue = sheet.querySelector('#oneHue'),
    code = sheet.querySelector('#oneHex'),
    note = sheet.querySelector('#oneError'),
    read = sheet.querySelector('.oneRead'),
    allBar = sheet.querySelector('.oneAll'),
    swatches = [...sheet.querySelectorAll('.phoneSwatches button')];
  const brand = new Map();
  sheet.querySelectorAll('[data-row=kit] button').forEach((b, i) => {
    const item = kit.find((k) => k.value.toLowerCase() === kitValues[i]);
    b.ariaLabel = b.title = item.name;
    brand.set(b, item);
  });

  // Warn on the swatches themselves instead of dimming them.
  const textRatio = (value) =>
    background
      ? Math.min(...text.map((l) => inspectionRatio(l.fill, value, l.opacity)))
      : inspectionRatio(value, scene.bg, self.opacity);
  const checks = plain && (background ? text.length > 0 : self.kind === 'text');
  for (const b of swatches) {
    if (!checks || textRatio(b.value) >= 3) continue;
    b.classList.add('lowContrast');
    b.title = (b.title || b.value.toUpperCase()) + ' · ' + barWord('hard to read here', 'sukar dibaca di sini');
    b.ariaLabel += ', ' + barWord('hard to read here', 'sukar dibaca di sini');
  }
  sheet.querySelector('.oneLegend').hidden = !sheet.querySelector('.lowContrast');

  let value = original,
    hsv = paintHSV(original || layer()?.fill || '#271913', 0),
    all = false,
    first,
    shown = design(),
    frame = 0;
  const targets = () => new Set([id, ...(all ? others : [])]);
  const live = () => sheet.open && page === key() && (background || id === selected);

  // One undo step for the whole visit: later steps fold into the first.
  function record(fn) {
    if (!live()) return sheet.close();
    const mark = undo.at(-1);
    changeLayer(fn);
    if (undo.at(-1) !== mark) {
      if (first && undo.at(-2) === first) undo.pop();
      else first = undo.at(-1);
    }
    shown = design();
  }
  function commit(item) {
    cancelAnimationFrame(frame);
    const ids = targets();
    record((_, s) => {
      for (const t of [s, ...s.layers]) {
        if (!ids.has(t.id || '')) continue;
        const paint = plain ? (t === s ? 'bg' : 'fill') : prop;
        if (item && plain && !kitInstance(t)) kitApply(t, item);
        else if (value) t[paint] = value;
        else delete t[paint];
      }
    });
    status();
  }
  // Show a colour on the poster while dragging, without an edit.
  function preview() {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      if (!live()) return;
      const base = design(),
        ids = targets();
      const layerPaint = plain ? 'fill' : prop;
      const next = {
        ...base,
        layers: base.layers.map((l) => (ids.has(l.id) ? { ...l, [layerPaint]: value || undefined } : l)),
      };
      if (ids.has('')) next[plain ? 'bg' : prop] = value;
      const paper = $('poster').querySelector('svg > rect:first-child');
      if (prop === 'accent') updatePoster(next, patchRender(shown, next));
      else if (ids.has('') && (base.dither || !paper)) draw(next);
      else {
        if (ids.has('')) paper.setAttribute('fill', next.bg);
        if (!ids.has('') || ids.size > 1) updatePoster(next, patchRender({ ...shown, bg: next.bg }, next));
      }
      shown = next;
    });
  }
  function status() {
    const changed = value !== original;
    if (!changed) all = false;
    allBar.hidden = !changed || !others.size;
    const count = others.size;
    allBar.querySelector('span').textContent = all
      ? barWord(`Changed in ${count + 1} places`, `Ditukar di ${count + 1} tempat`)
      : barWord(`The old colour is in ${count} other ${count === 1 ? 'place' : 'places'}`,
          `Warna lama ada di ${count} tempat lain`) +
        (locked ? barWord(` · ${locked} locked`, ` · ${locked} dikunci`) : '');
    allBar.querySelector('button').textContent = all ? barWord('Undo', 'Buat asal') : barWord('Change all', 'Tukar semua');
  }
  function sync(source) {
    value = hsvPaint(hsv);
    if (source !== code) code.value = value.toUpperCase();
    code.removeAttribute('aria-invalid');
    note.hidden = true;
    if (source !== hue) hue.value = Math.round(hsv.h);
    sheet.style.setProperty('--chosen', value);
    sheet.style.setProperty('--hue', `hsl(${hsv.h} 100% 50%)`);
    pad.firstElementChild.style.left = hsv.s * 100 + '%';
    pad.firstElementChild.style.top = (1 - hsv.v) * 100 + '%';
    const sat = Math.round(hsv.s * 100),
      bright = Math.round(hsv.v * 100);
    pad.setAttribute('aria-valuenow', sat);
    pad.setAttribute('aria-valuetext', barWord(`${sat}% saturation, ${bright}% brightness`, `Ketepuan ${sat}%, kecerahan ${bright}%`));
    for (const b of swatches) b.setAttribute('aria-pressed', b.value.toLowerCase() === value);
    if (prop === 'accent') {
      read.hidden = false;
      read.textContent = barWord('Shared by everything that uses the accent in this design.', 'Dikongsi oleh semua yang menggunakan warna aksen dalam reka bentuk ini.');
    } else if (!checks || photo) read.hidden = true;
    else {
      const r = textRatio(value);
      read.hidden = false;
      read.textContent =
        (background ? barWord('Weakest text contrast ', 'Kontras teks terendah ') : barWord('Contrast ', 'Kontras ')) +
        r.toFixed(1) + ' : 1 · ' +
        (r >= 4.5 ? barWord('easy to read', 'mudah dibaca') : r >= 3 ? barWord('large text only', 'teks besar sahaja') : barWord('hard to read', 'sukar dibaca'));
      read.classList.toggle('weak', r < 3);
    }
  }
  function choose(hex, source) {
    hsv = paintHSV(hex, hsv.h);
    sync(source);
  }

  sheet.addEventListener('click', (e) => {
    const b = e.target.closest('.phoneSwatches button');
    if (!b) return;
    choose(b.value.toLowerCase());
    commit(brand.get(b));
  });
  allBar.querySelector('button').onclick = () => {
    all = !all;
    if (all) return commit();
    // Put the other places back exactly as they were when the picker opened.
    record((_, s) => {
      for (const t of [s, ...s.layers]) {
        const k = t.id || '';
        if (!others.has(k)) continue;
        const old = k ? snap.layers.find((l) => l.id === k) : snap;
        if (!old) continue;
        const [paint, link] = t === s ? ['bg', 'brandBackground'] : ['fill', 'brandLinks'];
        t[paint] = old[paint];
        if (old[link]) t[link] = structuredClone(old[link]);
        else delete t[link];
      }
    });
    status();
  };

  let dragging;
  pad.onpointerdown = (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    pad.setPointerCapture((dragging = e.pointerId));
    move(e);
  };
  pad.onpointermove = (e) => {
    if (e.pointerId === dragging) move(e);
  };
  pad.onpointerup = pad.onpointercancel = (e) => {
    if (e.pointerId !== dragging) return;
    dragging = undefined;
    commit();
  };
  function move(e) {
    const r = pad.getBoundingClientRect();
    hsv.s = clamp((e.clientX - r.left) / r.width, 0, 1);
    hsv.v = 1 - clamp((e.clientY - r.top) / r.height, 0, 1);
    sync();
    preview();
  }
  const arrows = { ArrowLeft: ['s', -1], ArrowRight: ['s', 1], ArrowUp: ['v', 1], ArrowDown: ['v', -1] };
  pad.onkeydown = (e) => {
    const step = arrows[e.key];
    if (!step) return;
    e.preventDefault();
    hsv[step[0]] = clamp(hsv[step[0]] + step[1] * (e.shiftKey ? 0.1 : 0.01), 0, 1);
    sync();
    preview();
  };
  pad.onkeyup = (e) => {
    if (arrows[e.key]) commit();
  };
  hue.oninput = () => {
    hsv.h = Number(hue.value);
    sync(hue);
    preview();
  };
  hue.onchange = () => commit();
  code.onfocus = () => code.select();
  code.oninput = () => {
    const hex = parsePaint(code.value);
    if (!hex) return;
    choose(hex, code);
    preview();
  };
  code.onchange = () => {
    const hex = parsePaint(code.value);
    if (!hex) {
      code.setAttribute('aria-invalid', 'true');
      note.textContent = barWord('Use a colour code like #FA0 or #FFAA00.', 'Gunakan kod warna seperti #FA0 atau #FFAA00.');
      note.hidden = false;
      return;
    }
    choose(hex);
    commit();
  };
  code.onkeydown = (e) => {
    if (e.key === 'Enter' && !e.isComposing) {
      e.preventDefault();
      code.onchange();
    }
  };
  function showNone() {
    code.value = '';
    code.placeholder = barWord('No border', 'Tiada garis');
    sheet.style.setProperty('--chosen', 'transparent');
    for (const b of swatches) b.setAttribute('aria-pressed', 'false');
  }
  const none = sheet.querySelector('#oneNone');
  if (none)
    none.onclick = () => {
      value = '';
      commit();
      showNone();
    };
  const sample = sheet.querySelector('#oneSample');
  if (sample)
    sample.onclick = async () => {
      try {
        const result = await new EyeDropper().open();
        if (!sheet.open) return;
        const hex = parsePaint(result.sRGBHex);
        if (hex) {
          choose(hex);
          commit();
        }
      } catch {}
    };

  // Typing a code must not reach the editor's shortcuts.
  sheet.onkeydown = (e) => e.stopPropagation();
  $('phonePaintClose').onclick = () => sheet.close();
  sheet.addEventListener('click', (e) => {
    if (e.target !== sheet) return;
    const box = sheet.getBoundingClientRect();
    if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom) sheet.close();
  });
  sheet.onclose = () => {
    cancelAnimationFrame(frame);
    // A preview left on screen is replaced by the saved design.
    if (shown !== design() && page === key()) draw();
    if (value && value !== original) {
      const at = phoneRecents.indexOf(value);
      if (at >= 0) phoneRecents.splice(at, 1);
      phoneRecents.unshift(value);
      if (phoneRecents.length > 8) phoneRecents.pop();
    }
    sheet.remove();
  };
  sync();
  if (!original) {
    value = '';
    showNone();
  }
  status();
  sheet.showModal();
}

// Place the picker where it fits whole, without covering the selected text:
// under or over its button, then under or over the selection (covering the
// bar), then beside the selection. Only if nothing fits does it scroll.
const anchorSheet = anchorPaint;
anchorPaint = function (trigger) {
  const sheet = $('phonePaint');
  if (!sheet?.classList.contains('onePick') || !trigger) return anchorSheet(trigger);
  sheet.classList.add('anchored');
  const w = Math.min(300, innerWidth - 16);
  Object.assign(sheet.style, { width: w + 'px', maxHeight: 'none', left: '0px', top: '0px', bottom: 'auto' });
  const h = sheet.getBoundingClientRect().height,
    r = trigger.getBoundingClientRect();
  // The background shows across the whole poster, so keep clear of all of it.
  const sel = (sheet.dataset.background === 'true' ? $('poster') : $('hit').querySelector('.target.selected'))?.getBoundingClientRect();
  const x = clamp(r.left + r.width / 2 - w / 2, 8, innerWidth - w - 8),
    y = clamp(r.top, 8, innerHeight - h - 8);
  const spots = [[x, r.bottom + 8], [x, r.top - 8 - h]];
  if (sel) spots.push([x, sel.bottom + 8], [x, sel.top - 8 - h], [sel.right + 12, y], [sel.left - 12 - w, y]);
  const fits = ([left, top]) => left >= 8 && top >= 8 && left + w <= innerWidth - 8 && top + h <= innerHeight - 8;
  const clear = ([left, top]) =>
    !sel || left >= sel.right || left + w <= sel.left || top >= sel.bottom || top + h <= sel.top;
  let spot = spots.find((s) => fits(s) && clear(s)) || spots.find(fits),
    room = h;
  if (!spot) {
    const below = innerHeight - r.bottom - 16,
      above = r.top - 16;
    spot = below >= above ? [x, r.bottom + 8] : [x, 8];
    room = Math.max(below, above);
  }
  sheet.style.left = spot[0] + 'px';
  sheet.style.top = spot[1] + 'px';
  sheet.style.maxHeight = room + 'px';
};
