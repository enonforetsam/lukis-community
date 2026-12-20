const tasteIntent = (() => {
  const options = [
    ['product', 'Product', 'Produk'],
    ['price', 'Price', 'Harga'],
    ['offer', 'Offer', 'Tawaran'],
    ['date', 'Event date', 'Tarikh acara'],
  ];
  const choices = new Map();
  const pages = new WeakMap();

  function storageKey(page) {
    return `lukis.taste.intent.${versionIdentity().project}.${page}`;
  }

  function get(scene, page = pages.get(scene)) {
    if (!page && typeof doc !== 'undefined' && doc.scenes) {
      page = doc.scenes[key()] === scene ? key() :
        Object.keys(doc.scenes).find(id => doc.scenes[id] === scene);
    }
    if (page) {
      const id = storageKey(page);
      let value = choices.get(id);
      try { value ??= localStorage.getItem(id); } catch {}
      if (options.some(([v]) => v === value)) return value;
    }
    const visible = scene.layers.filter(l => !l.hidden);
    const roles = new Set(visible.map(l => l.role));
    if (roles.has('date') || roles.has('event_date')) return 'date';
    if (roles.has('offer')) return 'offer';
    if (roles.has('price')) return 'price';
    if (roles.has('product') || roles.has('title')) return 'product';
    // Linked café templates use fixed layer IDs rather than role fields.
    const ids = new Set(visible.map(l => l.id));
    if (ids.has('brand') && ids.has('origin') && ids.has('cta')) {
      if (ids.has('price')) return 'price';
      if (ids.has('title')) return 'product';
    }
    return '';
  }

  function picker(scene, t = (en, bm) => uiLanguage === 'ms' ? bm : en) {
    const current = get(scene, key());
    return `<fieldset id="tasteIntent">
      <legend>${t('What should people notice first?', 'Apa yang patut orang lihat dahulu?')}</legend>
      <div>${options.map(([value, en, bm]) => `<label>
        <input type="radio" name="tasteIntent" value="${value}"${value === current ? ' checked' : ''}>
        ${t(en, bm)}</label>`).join('')}</div>
    </fieldset>`;
  }

  function bind(scene, callback) {
    const group = document.getElementById('tasteIntent');
    if (!group) return;
    pages.set(scene, key());
    const id = storageKey(key());
    group.onchange = ({target}) => {
      if (!target.checked || storageKey(key()) !== id) return;
      choices.set(id, target.value);
      try { localStorage.setItem(id, target.value); } catch {}
      callback(target.value);
      if (!target.isConnected) document.querySelector('#tasteIntent input:checked')?.focus();
    };
  }

  return {picker, bind, get};
})();
