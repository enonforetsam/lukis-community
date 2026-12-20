// All project paints are opaque sRGB. Keep the unrounded HSV coordinates while
// dragging, so moving through grey or black doesn't lose the chosen hue.
function parsePaint(text) {
  const value = text.trim().replace(/^#/, '').toLowerCase();
  if (/^[a-f\d]{3}$/.test(value)) return '#' + [...value].map((c) => c + c).join('');
  return /^[a-f\d]{6}$/.test(value) ? '#' + value : null;
}

function paintButton(id, value) {
  const hex = parsePaint(value) || '#000000';
  return '<button type="button" class="colourChip" aria-haspopup="dialog" aria-controls="colourPicker" aria-labelledby="' +
    id + 'Label" id="' +
    id + '" value="' + hex + '" style="--paint:' + hex + '"></button>';
}

function paintRGB(hex) {
  return hex.slice(1).match(/../g).map((pair) => parseInt(pair, 16));
}

function paintHex(rgb) {
  return '#' + rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
}

function paintHSV(hex, previousHue) {
  const [r, g, b] = paintRGB(hex);
  const top = Math.max(r, g, b), delta = top - Math.min(r, g, b);
  let h = previousHue;
  if (delta) {
    const sector = top === r ? (g - b) / delta :
      top === g ? (b - r) / delta + 2 : (r - g) / delta + 4;
    h = (sector * 60 + 360) % 360;
  }
  return { h, s: top ? delta / top : 0, v: top / 255 };
}

function hsvPaint({ h, s, v }) {
  const chroma = v * s, base = v - chroma;
  const x = chroma * (1 - Math.abs((h / 60) % 2 - 1));
  const sectors = [[chroma, x, 0], [x, chroma, 0], [0, chroma, x],
    [0, x, chroma], [x, 0, chroma], [chroma, 0, x]];
  return paintHex(sectors[Math.floor(h / 60) % 6].map((c) => (c + base) * 255));
}

function pagePaints() {
  const scene = design();
  const colours = new Set();
  function add(value) {
    const hex = value && parsePaint(value);
    if (hex) colours.add(hex);
  }
  add(scene.bg);
  add(scene.accent);
  // Read visible SVG paints, including colours inside illustrations and gradients.
  for (const el of $('poster').querySelectorAll('[fill],[stroke],[stop-color]')) {
    if (el.closest('defs > g[id^=lkD]')) continue;
    for (const attr of ['fill', 'stroke', 'stop-color']) add(el.getAttribute(attr));
  }
  return [...colours];
}

function pickColour(trigger, commitPaint, count = 1, previewPaint) {
  const card = $('colourPicker'), pad = $('pickPad'), hue = $('pickHue');
  if (card.open) return;
  const original = trigger.value, seed = original || trigger.dataset.seed;
  const pack = !!trigger.closest('#packPaints');
  const code = $('pickHex'), rgb = [$('pickR'), $('pickG'), $('pickB')];
  const apply = $('pickConfirm'), reset = $('pickOriginal'), samples = $('pickSwatches');
  const word = (en, ms, desktop = en) => narrow() ? phoneWord(en, ms) : desktop;
  reset.ariaLabel = word('Restore original colour', 'Pulihkan warna asal');
  $('pickClose').ariaLabel = $('pickClose').title = word('Close without changes', 'Tutup tanpa perubahan', 'Close without applying');
  $('pickSample').ariaLabel = $('pickSample').title = word('Sample a screen colour', 'Pilih warna pada skrin');
  pad.ariaLabel = word('Saturation and brightness', 'Ketepuan dan kecerahan');
  pad.ariaDescription = word('Left and right adjust saturation. Up and down adjust brightness. Hold Shift for larger steps.',
    'Kiri dan kanan mengubah ketepuan. Atas dan bawah mengubah kecerahan. Tahan Shift untuk langkah lebih besar.');
  hue.ariaLabel = word('Hue', 'Rona');
  rgb.forEach((field,i) => field.ariaLabel = word(['Red','Green','Blue'][i], ['Merah','Hijau','Biru'][i]));
  card.querySelector('.pickPalette h3').textContent = word('Page colours', 'Warna halaman');
  $('pickCancel').textContent = word('Cancel', 'Batal');
  apply.lastChild.nodeValue = count > 1 ? word('Apply to ', 'Guna pada ') + count : word('Apply', 'Guna');
  const events = new AbortController();
  let value = seed, hsv = paintHSV(value, 0), frame = 0, dragPointer;

  // Only the fields and temporary render change during a preview. The existing
  // change handler owns the single edit, approval invalidation and undo entry.
  function preview(hex) {
    if (trigger.value === hex) return;
    trigger.value = hex;
    trigger.style.setProperty('--paint', hex);
    if (previewPaint) previewPaint(hex);
    trigger.dispatchEvent(new Event('input', { bubbles: true }));
  }
  function finish(commit = false) {
    if (!card.open) return;
    cancelAnimationFrame(frame);
    if (dragPointer !== undefined && pad.hasPointerCapture(dragPointer))
      pad.releasePointerCapture(dragPointer);
    events.abort();
    trigger.removeAttribute('aria-expanded');
    main.classList.remove('pickingColour', 'pickingSheet');
    card.close();
    if (commit && value !== original) {
      preview(value);
      if (commitPaint) commitPaint(value);
      else trigger.dispatchEvent(new Event('change', { bubbles: true }));
    } else {
      preview(original);
    }
    // The inspector may have been rebuilt by the edit.
    $(trigger.id)?.focus({ preventScroll: true });
  }
  function errorMessage(message) {
    $('pickError').hidden = !message;
    $('pickError').textContent = message;
  }
  function sync(source) {
    value = hsvPaint(hsv);
    const channels = paintRGB(value);
    for (const field of [code, ...rgb]) field.removeAttribute('aria-invalid');
    errorMessage('');
    apply.disabled = false;
    if (source !== code) code.value = value.toUpperCase();
    rgb.forEach((field, i) => {
      if (source !== field) field.value = channels[i];
    });
    hue.value = hsv.h;
    card.style.setProperty('--chosen', value);
    card.style.setProperty('--hue', 'hsl(' + hsv.h + ' 100% 50%)');
    pad.firstElementChild.style.left = hsv.s * 100 + '%';
    pad.firstElementChild.style.top = (1 - hsv.v) * 100 + '%';
    const saturation = Math.round(hsv.s * 100), brightness = Math.round(hsv.v * 100);
    pad.setAttribute('aria-valuenow', saturation);
    pad.setAttribute('aria-valuetext', word(`${saturation}% saturation, ${brightness}% brightness`,
      `Ketepuan ${saturation}%, kecerahan ${brightness}%`));
    for (const b of samples.children) b.setAttribute('aria-pressed', b.value === value);
    cancelAnimationFrame(frame);
    // Opening a mixed or empty swatch must not preview its seed as a choice.
    if (card.open) frame = requestAnimationFrame(() => preview(value));
  }
  function choose(hex, source) {
    hsv = paintHSV(hex, hsv.h);
    sync(source);
  }
  function typed(event) {
    const field = event.target;
    const valid = field === code ? parsePaint(field.value) :
      /^\d{1,3}$/.test(field.value) && Number(field.value) <= 255;
    // A valid entry in either representation replaces the other one.
    if (field === code) {
      paintRGB(value).forEach((n, i) => {
        rgb[i].value = n;
        rgb[i].removeAttribute('aria-invalid');
      });
    } else {
      code.value = value.toUpperCase();
      code.removeAttribute('aria-invalid');
    }
    field.setAttribute('aria-invalid', !valid);
    apply.disabled = !!card.querySelector('[aria-invalid=true]');
    if (apply.disabled) {
      errorMessage(code.getAttribute('aria-invalid') === 'true' ?
        word('Use a colour code like #FA0 or #FFAA00.', 'Gunakan kod warna seperti #FA0 atau #FFAA00.', 'Enter 3 or 6 hex digits.') :
        word('Use whole numbers from 0 to 255.', 'Gunakan nombor bulat dari 0 hingga 255.'));
      return;
    }
    choose(field === code ? valid : paintHex(rgb.map((el) => Number(el.value))), field);
  }
  for (const field of [code, ...rgb]) {
    field.setAttribute('aria-describedby', 'pickError');
    field.onfocus = () => field.select();
    field.oninput = typed;
    // Closing a dialog also blurs its active field. Never queue a new preview
    // from that blur, especially after Escape has restored the original paint.
    field.onblur = () => {
      if (apply.disabled) return;
      field.value = field === code ? value.toUpperCase() : String(Number(field.value));
    };
  }
  hue.oninput = () => {
    hsv.h = Number(hue.value);
    sync();
  };
  function move(e) {
    const rect = pad.getBoundingClientRect();
    hsv.s = clamp((e.clientX - rect.left) / rect.width, 0, 1);
    hsv.v = 1 - clamp((e.clientY - rect.top) / rect.height, 0, 1);
    sync();
  }
  pad.onpointerdown = (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    pad.setPointerCapture(e.pointerId);
    dragPointer = e.pointerId;
    move(e);
  };
  pad.onpointermove = (e) => {
    if (pad.hasPointerCapture(e.pointerId)) move(e);
  };
  pad.onkeydown = (e) => {
    const step = e.shiftKey ? 0.1 : 0.01;
    if (e.key === 'ArrowLeft') hsv.s = Math.max(0, hsv.s - step);
    else if (e.key === 'ArrowRight') hsv.s = Math.min(1, hsv.s + step);
    else if (e.key === 'ArrowUp') hsv.v = Math.min(1, hsv.v + step);
    else if (e.key === 'ArrowDown') hsv.v = Math.max(0, hsv.v - step);
    else return;
    e.preventDefault();
    sync();
  };

  $('pickTitle').textContent = trigger.labels[0]?.textContent || trigger.textContent;
  reset.style.setProperty('--original', seed);
  reset.title = word('Restore ', 'Pulihkan ') + seed.toUpperCase();
  reset.onclick = () => choose(seed);
  $('pickSample').hidden = !window.EyeDropper;
  $('pickSample').onclick = async () => {
    try {
      const result = await new EyeDropper().open({ signal: events.signal });
      if (!events.signal.aborted) choose(result.sRGBHex);
    } catch (e) {
      if (e.name !== 'AbortError') errorMessage('Could not sample a colour. Try again.');
    }
  };
  samples.replaceChildren();
  for (const hex of pagePaints()) {
    const b = document.createElement('button');
    b.title = hex.toUpperCase();
    b.setAttribute('aria-label', word('Use ', 'Gunakan ') + b.title);
    b.value = hex;
    b.style.setProperty('--paint', hex);
    b.onclick = () => choose(hex);
    samples.append(b);
  }
  apply.onclick = () => finish(true);
  $('pickClose').onclick = $('pickCancel').onclick = () => finish();
  card.oncancel = (e) => {
    e.preventDefault();
    finish();
  };
  card.onkeydown = (e) => {
    e.stopPropagation();
    if (e.key === 'Enter' && !e.isComposing && !e.target.closest('button')) {
      e.preventDefault();
      if (!apply.disabled) finish(true);
    }
  };
  card.onclick = (e) => {
    if (e.target !== card) return;
    const r = card.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
      finish();
  };

  function position() {
    // On a phone the sheet component sizes, places and keeps the poster in view.
    if (phone()) return;
    const viewport = window.visualViewport;
    const width = viewport?.width || innerWidth, height = viewport?.height || innerHeight;
    const x = viewport?.offsetLeft || 0, y = viewport?.offsetTop || 0;
    const rect = trigger.getBoundingClientRect(), mobile = narrow();
    const gap = mobile ? 0 : 12;
    card.style.maxHeight = height - gap * 2 + 'px';
    const { width: w, height: h } = card.getBoundingClientRect();
    const sideBySide = mobile && height < 490 && width >= 640;
    const left = sideBySide ? width - w : mobile ? (width - w) / 2 :
      pack ? rect.right - w : width - w - gap;
    const below = rect.bottom + 10;
    const top = mobile ? height - h : below + h <= height - gap ? below :
      rect.top >= h + 22 ? rect.top - h - 10 : height - h - gap;
    card.style.left = x + Math.max(gap, left) + 'px';
    card.style.top = y + Math.max(gap, top) + 'px';
    if (mobile && !pack) {
      // Fit the whole live poster above the sheet without changing camera zoom.
      const room = Math.max(1, (sideBySide ? height : top) - view.getBoundingClientRect().top - 28);
      const available = sideBySide ? left : width;
      const size = Math.min((available - 28) / 1080, room / board().h);
      view.style.setProperty('--preview-center', available / 2 + 'px');
      view.style.setProperty('--preview-width', 1080 * size + 'px');
      view.style.setProperty('--preview-height', board().h * size + 'px');
    }
  }
  sync();
  trigger.setAttribute('aria-expanded', 'true');
  if (!pack) main.classList.add(phone() ? 'pickingSheet' : 'pickingColour');
  card.showModal();
  card.scrollTop = 0;
  position();
  const resize = new ResizeObserver(position);
  resize.observe(card);
  events.signal.addEventListener('abort', () => resize.disconnect());
  for (const target of [window, window.visualViewport]) {
    target?.addEventListener('resize', position, { signal: events.signal });
  }
  window.visualViewport?.addEventListener('scroll', position, { signal: events.signal });
}

document.addEventListener('click', (e) => {
  const trigger = e.target.closest('.colourChip');
  if (trigger) pickColour(trigger);
});
