// Accent and Border on phones: the tools strip (phone-tools.js) opens this
// swatch sheet, the same rows as the Colour sheet in mobile-quick.js (this
// design, Brand Kit, palette, recent), for the design accent that
// illustrations share or a shape's border. Border also has No border.
function phonePaintProp(prop) {
  const scene = design(),
    page = key(),
    id = selected,
    l = layer(),
    accent = prop === 'accent';
  const current = ((accent ? scene.accent : l[prop]) || '').toLowerCase();
  const kit = (doc.brandKit || []).filter((item) => item.kind === 'colour');
  const sheet = document.createElement('dialog');
  sheet.id = 'phonePaint';
  sheet.className = 'phoneProp';
  sheet.setAttribute('aria-labelledby', 'phonePaintTitle');
  const rowOf = (key, label, values) =>
    !values.length ? '' : `<section data-row="${key}"><h3>${label}</h3><div class="phoneSwatches">${paintChoices(values, current)}</div></section>`;
  sheet.innerHTML =
    `<div class="dialogHead"><h2 id="phonePaintTitle">${accent ? phoneWord('Accent colour', 'Warna aksen') : phoneWord('Border colour', 'Warna garis luar')}</h2>` +
    `${toolButton('phonePaintClose', 'close', phoneWord('Close', 'Tutup'))}</div>` +
    (accent ? `<small>${phoneWord('Shared by everything that uses the accent in this design.', 'Dikongsi oleh semua yang guna aksen dalam reka bentuk ini.')}</small>` : '') +
    rowOf('board', phoneWord('On this design', 'Pada reka bentuk ini'), pagePaints()) +
    rowOf('kit', phoneWord('Brand Kit', 'Kit jenama'), kit.map((item) => item.value)) +
    rowOf('palette', phoneWord('Palette', 'Palet'), [...palette, '#ffffff', '#10372e', '#000000']) +
    rowOf('recent', phoneWord('Recent', 'Terkini'), phoneRecents) +
    (accent ? '' : `<button type="button" class="phoneNone" aria-pressed="${!current}">${phoneWord('No border', 'Tiada garis')}</button>`) +
    `<button type="button" class="phoneCustom" aria-haspopup="dialog" style="--paint:${current || 'transparent'}">${phoneWord('Custom colour', 'Warna pilihan')}</button>`;
  document.body.append(sheet);
  sheet.onclose = () => {
    sheet.remove();
    $('holder').style.removeProperty('--paint-rise');
  };
  const paintIt = (a, s, value) => {
    if (accent) s.accent = value;
    else if (value) a[prop] = value;
    else delete a[prop];
  };
  function apply(value) {
    sheet.close();
    if (page !== key() || id !== selected || value === current) return;
    changeLayer((a, s) => paintIt(a, s, value));
    if (!value) return;
    const recent = phoneRecents.indexOf(value);
    if (recent >= 0) phoneRecents.splice(recent, 1);
    phoneRecents.unshift(value);
    if (phoneRecents.length > 8) phoneRecents.pop();
  }
  $('phonePaintClose').onclick = () => sheet.close();
  sheet.onclick = (e) => {
    const b = e.target.closest('.phoneSwatches button');
    if (b) apply(b.value.toLowerCase());
    else if (e.target.closest('.phoneNone')) apply('');
    else if (e.target === sheet && e.clientY < sheet.getBoundingClientRect().top) sheet.close();
  };
  sheet.querySelector('.phoneCustom').onclick = () => {
    const trigger = document.querySelector('#toolStrip [data-tool=' + (accent ? 'accent' : 'border') + ']');
    trigger.value = current;
    trigger.dataset.seed = current || l.fill || '#271913';
    sheet.close();
    let previous = scene;
    pickColour(trigger, (value) => apply(value.toLowerCase()), 1, (value) => {
      if (page !== key() || id !== selected) return;
      const next = accent
        ? { ...scene, accent: value || scene.accent }
        : {
            ...scene,
            layers: scene.layers.map((a) => {
              if (a.id !== id) return a;
              const b = { ...a };
              paintIt(b, null, value);
              return b;
            }),
          };
      updatePoster(next, patchRender(previous, next));
      previous = next;
    });
  };
  sheet.showModal();
  const target = $('hit').querySelector('.target.selected');
  if (!target) return;
  const rect = target.getBoundingClientRect(),
    top = view.getBoundingClientRect().top + 12;
  const room = sheet.getBoundingClientRect().top - top - 12;
  const dy = Math.min(0, top + room - rect.bottom);
  $('holder').style.setProperty('--paint-rise', Math.max(dy, top - rect.top) + 'px');
}
