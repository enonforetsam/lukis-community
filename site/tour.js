// All interactions are local to the tour. Never open a visitor's project or change its storage.
(() => {
  const tabs = [...document.querySelectorAll('.tour-tabs [role=tab]')];
  const panel = (tab) => $(tab.getAttribute('aria-controls'));
  function activate(tab, focus) {
    for (const b of tabs) {
      const current = b === tab;
      b.setAttribute('aria-selected', current);
      b.tabIndex = current ? 0 : -1;
      panel(b).hidden = !current;
    }
    if (focus) tab.focus({ preventScroll: true });
  }
  const hashTab = () => tabs.find((b) => panel(b).id === location.hash.slice(1));
  function openLink() {
    const tab = hashTab();
    if (tab) {
      activate(tab, false);
      $('studio').scrollIntoView({ block: 'start' });
    }
  }
  for (const [index, tab] of tabs.entries()) {
    function select(b) {
      activate(b, true);
      const box = $('studio').getBoundingClientRect();
      if (box.top > innerHeight * 0.34 || box.top < -12)
        $('studio').scrollIntoView({ block: 'start' });
      try {
        history.replaceState(null, '', '#' + panel(b).id);
      } catch {}
    }
    tab.addEventListener('click', () => select(tab));
    tab.addEventListener('keydown', (e) => {
      const n = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: tabs.length - 1 }[
        e.key
      ];
      if (!Number.isInteger(n)) return;
      e.preventDefault();
      select(tabs[(n + tabs.length) % tabs.length]);
    });
  }
  window.addEventListener('hashchange', openLink);
  for (const el of document.querySelectorAll('[data-preview]'))
    el.src = DATA.images[el.dataset.preview];
  const state = () => {
    const title = $('fix-title').checked,
      price = $('fix-price').checked;
    const amount = price ? '12.90' : '10.90';
    const page = $('branch-page');
    page.classList.toggle('is-clipped', !title);
    page.classList.toggle('old-price', price);
    const poster = $('branch-poster');
    poster.src =
      DATA.images[
        title ? (price ? '1290' : '1090') + '-ms-story' : price ? 'clipped-main' : 'clipped'
      ];
    poster.alt =
      homeText('Malay story at RM ', 'Cerita bahasa Melayu pada harga RM ') + amount + (title ? homeText(' with title restored', ' dengan tajuk yang dipulihkan') : homeText(' with a clipped title', ' dengan tajuk terpotong'));
    $('branch-state').textContent =
      (title ? homeText('Title restored', 'Tajuk dipulihkan') : homeText('Title clipped', 'Tajuk terpotong')) +
      ' · RM ' +
      amount +
      (price ? homeText(' restored', ' dipulihkan') : homeText(' kept', ' dikekalkan'));
  };
  $('fix-title').onchange = $('fix-price').onchange = state;
  state();
  const renderScan = () => {
    const broken = $('inspect-page').classList.contains('is-clipped');
    $('scan-poster').src = DATA.images[broken ? 'clipped' : '1090-ms-story'];
    $('scan-poster').alt = broken
      ? homeText('Story with a clipped Malay headline', 'Cerita dengan tajuk bahasa Melayu terpotong')
      : homeText('The full Malay title now fits', 'Tajuk bahasa Melayu kini muat sepenuhnya');
    $('issue-title').textContent = broken ? homeText('1 issue to review', '1 isu untuk disemak') : homeText('Headline fixed', 'Tajuk dibetulkan');
    $('issue-body').textContent = broken
      ? homeText('The product name extends beyond the left edge.', 'Nama produk melepasi tepi kiri.')
      : homeText('The title fits. All six designs keep the new price.', 'Tajuk sudah muat. Harga baharu kekal pada keenam-enam rekaan.');
    $('scan-fix').textContent = broken ? homeText('Move inside', 'Alih ke dalam') : homeText('Undo fix', 'Buat asal');
  };
  $('scan-fix').onclick = () => {
    $('inspect-page').classList.toggle('is-clipped');
    renderScan();
  };
  renderScan();
  $('sample-price').onchange = () => {
    const cents = $('sample-price').value;
    for (const lang of ['en', 'ms']) {
      const el = $('client-' + lang);
      el.src = DATA.images[cents + '-' + lang + '-portrait'];
      el.alt =
        homeText((lang === 'en' ? 'English' : 'Malay') + ' latte poster at RM ',
          'Poster latte dalam bahasa ' + (lang === 'en' ? 'Inggeris' : 'Melayu') + ' pada harga RM ') +
        (Number(cents) / 100).toFixed(2);
    }
  };
  $('sample-price').onchange();
  group($('demo-background'), (b) =>
    $('icon-samples').classList.toggle('dark', b === $('demo-background').lastElementChild),
  );
  for (const item of DATA.icons) {
    const img = new Image();
    img.alt = item.name;
    img.src = item.src;
    $('icon-samples').append(img);
  }
  function renderMode(b) {
    const mode = ['Feed', 'Story', 'Dim'][[...$('demo-mode').children].indexOf(b)];
    $('scene-preview').dataset.mode = mode;
    $('preview-note').textContent = {
      Feed: homeText('Feed · 4∶5 portrait', 'Suapan · Potret 4∶5'),
      Story: homeText('Story · 9∶16 centre crop', 'Cerita · Pangkas tengah 9∶16'),
      Dim: homeText('Low light · simulated', 'Malap · Simulasi'),
    }[mode];
  }
  group($('demo-mode'), renderMode);
  window.addEventListener('lukis:home-language', () => {
    state();
    renderScan();
    $('sample-price').onchange();
    renderMode($('demo-mode').querySelector('[aria-pressed=true]'));
  });
  openLink();
})();
