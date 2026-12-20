const $ = (id) => document.getElementById(id);
const editor = '__EDITOR__';
function menu(active) {
  $('nav').classList.toggle('open', active);
  $('menu').setAttribute('aria-expanded', active);
}
$('menu').onclick = () => menu(!$('nav').classList.contains('open'));
document.addEventListener('click', (e) => {
  if (!e.target.closest('#menu')) menu(false);
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && $('nav').classList.contains('open')) {
    menu(false);
    $('menu').focus();
  }
});
const homeLanguageKey = 'lukis.uiLanguage';
const homeText = (en, ms) => document.documentElement.lang === 'ms' ? ms : en;
let homeLanguageChoice;

// Capture only explicitly labelled copy. Keep controls, links, SVGs and user input intact.
// The pipe separates direct text nodes around inline markup like <em> and <br>.
function setupHomeLanguage() {
  const trigger = $('homeLanguage');
  const list = $('homeLanguageChoices');
  const choices = [...list.querySelectorAll('[data-language]')];
  const changes = [];
  const copy = (node, ms) => {
    const en = node.data;
    const translated = en.replace(en.trim(), ms ?? en.trim());
    changes.push(() => { node.data = homeText(en, translated); });
  };
  for (const el of document.querySelectorAll('[data-ms]')) {
    const words = el.dataset.ms.split('|');
    for (const node of el.childNodes) {
      if (node.nodeType === Node.TEXT_NODE && node.data.trim()) copy(node, words.shift());
    }
  }
  for (const [key, name] of [['label', 'aria-label'], ['alt', 'alt'], ['title', 'title']]) {
    for (const el of document.querySelectorAll('[data-ms-' + key + ']')) {
      const en = el.getAttribute(name);
      const ms = el.getAttribute('data-ms-' + key);
      changes.push(() => el.setAttribute(name, homeText(en, ms)));
    }
  }
  const source = document.querySelector('.navend .src');
  const repo = $('sourceLink');
  if ($('github-star').hidden) {
    copy(source.lastChild, 'Kod sumber');
    copy(repo.firstChild, 'Muat turun sumber');
  } else copy(repo.firstChild, 'Lihat di GitHub');
  const note = document.querySelector('footer p').firstChild;
  copy(note, 'Dibina dengan Rust dan WebAssembly.' + (note.data.endsWith('WebAssembly') ? '' :
    ' Lawatan dikira tanpa kuki dan tidak merangkumi rekaan anda.'));
  function close(restore) {
    list.hidden = true;
    trigger.setAttribute('aria-expanded', 'false');
    if (restore) trigger.focus({ preventScroll: true });
  }
  function apply(code) {
    homeLanguageChoice = code === 'ms' || code === 'en' ? code : null;
    document.documentElement.lang = homeLanguageChoice || 'en';
    document.title = homeText('Lukis — Open-source design studio', 'Lukis — Studio rekaan sumber terbuka');
    trigger.querySelector('use').setAttribute('href', '#flag-' + document.documentElement.lang);
    trigger.querySelector('span').textContent = homeText('EN', 'BM');
    const label = homeText('Language, English', 'Bahasa, Bahasa Melayu');
    trigger.setAttribute('aria-label', label);
    trigger.title = label;
    for (const item of choices)
      item.setAttribute('aria-pressed', String(item.dataset.language === document.documentElement.lang));
    for (const update of changes) update();
    window.dispatchEvent(new Event('lukis:home-language'));
  }
  function restore() {
    let choice = homeLanguageChoice;
    try { choice = localStorage.getItem(homeLanguageKey); } catch {}
    apply(choice);
  }
  function open() {
    menu(false);
    list.hidden = false;
    trigger.setAttribute('aria-expanded', 'true');
    list.querySelector('[aria-pressed=true]').focus({ preventScroll: true });
  }
  trigger.onclick = () => list.hidden ? open() : close(true);
  for (const button of choices) {
    button.onclick = () => {
      close(true);
      const code = button.dataset.language;
      try { localStorage.setItem(homeLanguageKey, code); } catch {}
      apply(code);
    };
  }
  trigger.parentElement.addEventListener('keydown', event => {
    const key = event.key;
    if (key === 'Escape' && !list.hidden) close(true);
    else if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(key)) {
      if (list.hidden) open();
      const next = key === 'Home' ? choices[0] : key === 'End' ? choices.at(-1) :
        choices.find(button => button !== document.activeElement);
      next.focus();
    } else return;
    event.preventDefault();
  });
  for (const name of ['click', 'focusin']) {
    document.addEventListener(name, e => {
      if (!list.hidden && !trigger.parentElement.contains(e.target)) close(false);
    });
  }
  restore();
  window.addEventListener('pageshow', event => { if (event.persisted) restore(); });
  window.addEventListener('storage', event => {
    if (event.key === homeLanguageKey || event.key === null) restore();
  });
}
setupHomeLanguage();

function group(box, onChange) {
  const buttons = [...box.querySelectorAll('button')];
  buttons.forEach((b) => {
    b.onclick = () => {
      buttons.forEach((el) => el.setAttribute('aria-pressed', el === b));
      onChange(b);
    };
  });
  onChange(buttons.find((b) => b.getAttribute('aria-pressed') === 'true'));
}
function setupBrandDemo() {
  const section = $('campaign'),
    field = $('restaurant'),
    preview = $('proof');
  const measure = document.createElement('canvas').getContext('2d');
  const ns = 'http://www.w3.org/2000/svg';
  const keys = Object.keys(RestaurantKit.examples);
  const drafts = new Map(keys.map((id) => [id, RestaurantKit.initial(id)]));
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const roots = {};
  let current, example, state, boards, faces, titles, previous, proofKind;
  let inView = false,
    playing = !reduced.matches,
    timer;

  const terms = {
    Restaurant: 'Restoran', Café: 'Kafe', Toast: 'Roti', 'Takeaway box': 'Kotak makanan',
    Barbershop: 'Kedai gunting', Barber: 'Gunting', 'Service poster': 'Poster perkhidmatan',
    'Barber badge': 'Lencana', 'Loyalty card': 'Kad kesetiaan', Shears: 'Gunting', Crown: 'Mahkota', Gem: 'Permata',
    School: 'Sekolah', 'Open day poster': 'Poster hari terbuka', 'School emblem': 'Lencana sekolah',
    Notebook: 'Buku nota', Book: 'Buku', Pencil: 'Pensel', Event: 'Acara', 'Festival poster': 'Poster pesta',
    'Event logo': 'Logo acara', Ticket: 'Tiket', Vinyl: 'Piring', Bolt: 'Kilat', Music: 'Muzik',
    Cherry: 'Ceri', Berry: 'Beri', Ocean: 'Laut', Plum: 'Plum', Classic: 'Klasik', Pine: 'Pain', Disco: 'Disko',
  };
  const term = name => homeText(name, terms[name] || name);
  function schedule() {
    clearTimeout(timer);
    if (!inView || !playing || document.hidden || preview.open) return;
    timer = setTimeout(() => {
      select(keys[(keys.indexOf(current) + 1) % keys.length]);
      schedule();
    }, 5000);
  }
  function play(value) {
    playing = value;
    const label = playing ? homeText('Pause rotation', 'Jeda giliran') : homeText('Play rotation', 'Sambung giliran');
    $('kitPlay').setAttribute('aria-label', label);
    $('kitPlay').title = label;
    $('kitPlay').dataset.playing = String(playing);
    schedule();
  }
  function choose(id) {
    play(false);
    if (id !== current) select(id);
    announce();
  }
  for (const key of keys) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.kit = key;
    button.onclick = () => choose(key);
    $('kitTabs').append(button);
  }
  $('kitPlay').onclick = () => play(!playing);
  reduced.addEventListener('change', () => {
    if (reduced.matches) play(false);
  });
  document.addEventListener('visibilitychange', schedule);
  if (window.IntersectionObserver) {
    const observer = new IntersectionObserver((entries) => {
      // Opening #campaign can queue both the initial layout and the anchor jump.
      inView = entries.at(-1).isIntersecting;
      schedule();
    });
    observer.observe($('kitStage'));
  } else inView = true;
  for (const area of [section.querySelector('.kit-tools'), $('kitStage')]) {
    area.addEventListener('focusin', () => play(false));
    area.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'touch' && e.target.closest('button, a, input')) play(false);
    });
    area.addEventListener('click', () => play(false), true);
  }
  $('dismissProof').onclick = () => preview.close();
  preview.addEventListener('click', (e) => {
    const r = preview.getBoundingClientRect();
    if (
      e.target === preview &&
      (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
    )
      preview.close();
  });

  function mount(kind, board) {
    const button = $(kind + 'Art');
    button.title = homeText('Preview and save ', 'Pratonton dan simpan ') + titles[kind].toLowerCase();
    button.setAttribute('aria-label', homeText('Enlarge ', 'Besarkan ') + titles[kind].toLowerCase());
    button.innerHTML = board.svg;
    const svg = button.firstElementChild;
    svg.setAttribute('aria-hidden', 'true');
    for (const key of ['name', 'price', 'cta', 'sku', 'lang']) delete svg.dataset[key];
    const holder = svg.querySelector('[data-layer="mascot"]');
    const rect = holder.firstElementChild;
    const shape = document.createElementNS(ns, 'g');
    shape.setAttribute(
      'transform',
      'scale(' + rect.getAttribute('width') / 600 + ' ' + rect.getAttribute('height') / 420 + ')',
    );
    holder.replaceChildren(shape);
    const name = document.createElementNS(ns, 'text');
    name.dataset.layer = 'restaurant-name';
    name.setAttribute('font-size', board.px);
    svg.querySelector('g[data-layer="restaurant-name"]').replaceChildren(name);
    roots[kind] = { svg, name, shape };
    button.onclick = () => {
      play(false);
      proofKind = kind;
      $('proofTitle').textContent = titles[kind];
      $('proofArt').replaceChildren(svg.cloneNode(true));
      $('proofError').hidden = true;
      $('saveProof').onclick = () => savePiece(kind);
      preview.showModal();
    };
  }

  function choice(container, key, id, label) {
    const button = document.createElement('button');
    button.type = 'button';
    button.title = label;
    button.setAttribute('aria-label', label);
    button.dataset[key] = id;
    button.onclick = () => {
      state[key] = id;
      update();
      announce();
    };
    $(container).append(button);
    return button;
  }

  function select(id, refresh = false) {
    const animate = !refresh && current && !reduced.matches;
    current = id;
    section.dataset.kit = id;
    example = RestaurantKit.examples[id];
    state = drafts.get(id);
    previous = null;
    titles = Object.fromEntries(Object.entries(example.pieces).map(([key, name]) => [key, term(name)]));
    ({ boards, faces } = DATA.brandSets[id]);
    const title = term(example.title).toLowerCase();
    $('kitTitle').textContent = title + '.';
    $('restaurantLabel').textContent = homeText(example.title + ' name', 'Nama ' + title);
    $('markLabel').textContent = id === 'restaurant' ? homeText('Mascot', 'Maskot') : homeText('Symbol', 'Simbol');
    field.placeholder = homeText('Your ' + title, term(example.title) + ' anda');
    field.value = state.restaurant;
    for (const button of $('kitTabs').children) {
      const item = RestaurantKit.examples[button.dataset.kit];
      button.textContent = term(item.tab);
      button.title = term(item.title);
      button.setAttribute('aria-pressed', String(button.dataset.kit === id));
    }
    for (const [kind, board] of Object.entries(boards)) mount(kind, board);
    $('mascots').replaceChildren();
    for (const [key, label] of Object.entries(example.marks)) {
      const b = choice('mascots', 'mascot', key, term(label));
      b.innerHTML =
        '<svg aria-hidden="true" viewBox="0 0 600 420" preserveAspectRatio="none">' +
        faces[key] +
        '</svg>';
      b.append(term(label));
    }
    $('paint').replaceChildren();
    for (const [key, colors] of Object.entries(example.palettes)) {
      const b = choice('paint', 'palette', key, term(key[0].toUpperCase() + key.slice(1)));
      b.style.setProperty('--a', colors[3]);
      b.style.setProperty('--b', colors[2]);
    }
    update();
    if (animate && $('kitTitle').animate) {
      $('kitTitle').animate(
        [
          { opacity: 0, transform: 'translateY(8px)' },
          { opacity: 1, transform: 'none' },
        ],
        { duration: 240, easing: 'ease-out' },
      );
      Object.values(roots).forEach(({ svg }, i) =>
        svg.animate(
          [
            { opacity: 0, transform: 'translateY(9px) scale(.97)' },
            { opacity: 1, transform: 'none' },
          ],
          { duration: 280, delay: i * 45, easing: 'ease-out', fill: 'backwards' },
        ),
      );
    }
  }

  function different(options, value) {
    const list = options.filter((item) => item !== value);
    return list[Math.floor(Math.random() * list.length)];
  }
  $('roll').onclick = () => {
    field.value = different(example.names, state.restaurant);
    update();
    announce();
  };
  $('mix').onclick = () => {
    state.mascot = different(Object.keys(example.marks), state.mascot);
    state.palette = different(Object.keys(example.palettes), state.palette);
    update();
    announce();
  };
  function announce() {
    $('kitStatus').textContent =
      term(example.title) +
      '. ' +
      Object.values(titles).join(', ') +
      homeText(' for ', ' untuk ') +
      (state.restaurant || field.placeholder) +
      '. ' +
      term(example.marks[state.mascot]) +
      ', ' +
      term(state.palette[0].toUpperCase() + state.palette.slice(1)).toLowerCase() +
      '.';
  }

  function fitNames() {
    const display =
      field.getAttribute('aria-invalid') === 'true'
        ? field.placeholder
        : state.restaurant.normalize('NFC').trim().replace(/ +/g, ' ');
    for (const [kind, { name }] of Object.entries(roots)) {
      const { px, w, h } = boards[kind];
      measure.font = px + 'px Lilita';
      measure.fontKerning = 'none';
      name.textContent = display;
      const metrics = measure.measureText(display);
      const width = metrics.actualBoundingBoxRight + metrics.actualBoundingBoxLeft;
      const height = metrics.actualBoundingBoxAscent + metrics.actualBoundingBoxDescent;
      const scale = Math.min(1, (w * 0.995) / width, (h * 0.995) / height);
      const x = metrics.actualBoundingBoxLeft - width / 2;
      const y = metrics.actualBoundingBoxAscent - height / 2;
      name.setAttribute(
        'transform',
        `translate(${w / 2} ${h / 2}) scale(${scale}) translate(${x} ${y})`,
      );
    }
  }
  function update() {
    state.restaurant = field.value;
    const config = RestaurantKit.parse(new URLSearchParams(state));
    const link = $('createKit');
    field.setAttribute('aria-invalid', String(!config));
    $('nameHint').hidden = !!config;
    $('nameHint').textContent = config
      ? ''
      : field.value.trim()
        ? homeText('Use Latin letters, numbers or simple punctuation.', 'Gunakan huruf Latin, nombor atau tanda baca ringkas.')
        : homeText('Enter a name to open your designs in Lukis.', 'Masukkan nama untuk membuka rekaan anda di Lukis.');
    if (config) {
      link.href = editor + '#' + new URLSearchParams(config);
      link.removeAttribute('aria-disabled');
    } else {
      link.removeAttribute('href');
      link.setAttribute('aria-disabled', 'true');
    }
    if (state.mascot !== previous) {
      for (const { shape } of Object.values(roots)) shape.innerHTML = faces[state.mascot];
      previous = state.mascot;
    }
    example.palettes[state.palette].forEach((c, i) =>
      $('campaign').style.setProperty('--paint' + i, c),
    );
    for (const [container, key] of [
      ['mascots', 'mascot'],
      ['paint', 'palette'],
    ])
      for (const b of $(container).children)
        b.setAttribute('aria-pressed', String(b.dataset[key] === state[key]));
    fitNames();
  }
  field.addEventListener('input', () => {
    play(false);
    update();
  });
  field.addEventListener('focus', () => field.select());
  window.addEventListener('pageshow', update);
  window.addEventListener('lukis:home-language', () => {
    select(current, true);
    play(playing);
    if (preview.open) $('proofTitle').textContent = titles[proofKind];
    announce();
  });
  select(keys[0]);
  play(playing);
  document.fonts.load('90px Lilita').then(fitNames);
  async function savePiece(kind) {
    $('saveProof').disabled = true;
    try {
      await document.fonts.load('90px Lilita');
      const svg = roots[kind].svg.cloneNode(true);
      const face = [...document.styleSheets]
        .flatMap((sheet) => [...sheet.cssRules])
        .find((r) => r.type === CSSRule.FONT_FACE_RULE && r.style.fontFamily.includes('Lilita'));
      const style = document.createElementNS(ns, 'style');
      style.textContent = face.cssText + ' text{font-family:Lilita;font-kerning:none}';
      svg.prepend(style);
      example.palettes[state.palette].forEach((c, i) => svg.style.setProperty('--paint' + i, c));
      const img = new Image();
      img.src =
        'data:image/svg+xml;charset=utf-8,' +
        encodeURIComponent(new XMLSerializer().serializeToString(svg));
      await img.decode();
      const canvas = document.createElement('canvas');
      canvas.width = 1080;
      canvas.height = kind === 'menu' ? 1350 : 1080;
      canvas.getContext('2d').drawImage(img, 0, 0);
      const a = document.createElement('a');
      a.download = state.restaurant.replaceAll('/', '-') + ' - ' + titles[kind] + '.png';
      a.href = canvas.toDataURL('image/png');
      a.click();
    } catch {
      $('proofError').textContent =
        homeText('Couldn’t save the PNG here. You can also export it from the editor.', 'PNG gagal disimpan di sini. Anda boleh mengeksportnya daripada editor.');
      $('proofError').hidden = false;
    } finally {
      $('saveProof').disabled = false;
    }
  }
}
setupBrandDemo();
function price(button) {
  const cents = button.dataset.price;
  const amount = (Number(cents) / 100).toFixed(2);
  const href = editor + '#offer=' + amount;
  const cards = [];
  const formats = { square: 'segi empat', portrait: 'potret', story: 'cerita' };
  for (const lang of ['en', 'ms'])
    for (const format of ['square', 'portrait', 'story']) {
      const caption = (lang === 'en' ? 'EN' : homeText('MS', 'BM')) + ' / ' + homeText(format, formats[format]);
      const card = document.createElement('figure');
      const img = new Image();
      img.src = DATA.images[[cents, lang, format].join('-')];
      img.alt = homeText((lang === 'en' ? 'English' : 'Malay') + ' ' + format + ' at RM ',
        formats[format] + ' dalam bahasa ' + (lang === 'en' ? 'Inggeris' : 'Melayu') + ' pada harga RM ') + amount;
      const label = document.createElement('figcaption');
      label.textContent = caption;
      card.append(img, label);
      cards.push(card);
    }
  $('gallery').replaceChildren(...cards);
  $('review').href = href;
  $('change').textContent =
    cents === '1290' ? homeText('Original price · 180 unchanged', 'Harga asal · 180 kekal') : homeText('6 changed · 174 unchanged', '6 berubah · 174 kekal');
}
group($('prices'), price);
const order = [
  'kopi',
  'tidal',
  'paper',
  'nusa',
  'stereo',
  'flower-market',
  'stride',
  'roast',
  'orbit',
  'form',
  'counter',
  'vows',
];
let category = 'All',
  expanded = false;
function shelf() {
  const templates = DATA.templates
    .filter((t) => category === 'All' || category === t.category)
    .sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
  $('more').hidden = templates.length <= 4;
  $('more').setAttribute('aria-expanded', expanded);
  $('more').innerHTML =
    (expanded ? homeText('Show fewer', 'Tunjukkan kurang') : homeText('Show all ' + templates.length + ' templates', 'Semua ' + templates.length + ' templat')) +
    ' <svg aria-hidden="true"><use href="#down"/></svg>';
  const links = templates.slice(0, expanded ? templates.length : 4).map((t) => {
    const card = document.createElement('a');
    card.href = editor + '#template=' + t.id;
    card.setAttribute('aria-label', homeText('Use ' + t.name + ' template', 'Gunakan templat ' + t.name));
    card.className = 'tile';
    const img = new Image();
    img.alt = '';
    img.loading = 'lazy';
    img.src = DATA.images[t.id];
    const label = document.createElement('span');
    label.textContent = t.name;
    const arrow = document.createElement('span');
    arrow.innerHTML = '<svg aria-hidden="true"><use href="#link"/></svg>';
    card.append(img, label, arrow);
    return card;
  });
  $('shelf').replaceChildren(...links);
}
const categories = { All: 'Semua', Events: 'Acara', Social: 'Sosial', Food: 'Makanan', Brand: 'Jenama' };
for (const name of Object.keys(categories)) {
  const b = document.createElement('button');
  b.dataset.category = name;
  b.textContent = homeText(name, categories[name]);
  b.setAttribute('aria-pressed', name === 'All');
  $('filters').appendChild(b);
}
group($('filters'), (b) => {
  category = b.dataset.category;
  expanded = false;
  shelf();
});
$('more').onclick = () => {
  expanded = !expanded;
  shelf();
  if (!expanded) $('templates').scrollIntoView({ block: 'start' });
  else $('shelf').children[4].focus({ preventScroll: true });
};
// An offline page offers the file-based server first. Connecting a live
// canvas requires the hosted editor, even with a local AI client.
const offline = location.protocol === 'file:';
const hosted = editor === '/editor' && !offline && window.isSecureContext;
const endpoint = hosted ? location.origin + '/mcp' : $('mcpUrl').defaultValue;

// Copying the public endpoint never starts a session. Only the online
// editor can approve pairing with an assistant.
function setupMcpBar() {
  const field = $('mcpUrl'), button = $('copyMcp');
  field.defaultValue = endpoint;
  if (hosted) $('pairEditor').href = '/editor#connect';
  field.onclick = () => field.select();
  let reset;
  button.onclick = async () => {
    clearTimeout(reset);
    button.removeAttribute('data-copied');
    try {
      await navigator.clipboard.writeText(endpoint);
      button.setAttribute('data-copied', '');
      notifyCopy(homeText('MCP URL copied', 'URL MCP disalin'));
      reset = setTimeout(() => button.removeAttribute('data-copied'), 2200);
    } catch {
      field.focus();
      field.select();
      notifyCopy(homeText('Copy the selected URL manually.', 'Salin URL yang dipilih secara manual.'));
    }
  };
}
// The invitation ID only identifies a waiting room. The editor still needs
// the owner's approval. Keep the handoff in this tab and out of URL history.
function setupInvite() {
  const button = $('copyInvite');
  const key = 'lukis.pendingInvite';
  const destination = '/editor#invite';
  let agent;
  function inviteHint() {
    const name = $('inviteAgents').querySelector('[aria-pressed=true]').textContent;
    $('inviteHint').textContent = homeText('Paste into a new ' + name + ' chat, then approve in Lukis.',
      'Tampal dalam sembang ' + name + ' baharu, kemudian luluskan di Lukis.');
  }
  window.addEventListener('lukis:home-language', inviteHint);
  group($('inviteAgents'), (b) => {
    agent = b.dataset.agent;
    inviteHint();
  });
  button.onclick = async () => {
    if (button.disabled) return;
    button.disabled = true;
    const invite = { agent, id: crypto.randomUUID(), copied: false };
    try {
      sessionStorage.setItem(key, JSON.stringify(invite));
      await navigator.clipboard.writeText(lukisInvitePrompt(invite.agent, invite.id));
      invite.copied = true;
      sessionStorage.setItem(key, JSON.stringify(invite));
    } catch {
      // Storage blocked: start in the editor. Clipboard blocked: copy there.
    }
    location.assign(destination);
  };
  // Back may restore the old document from the browser's page cache.
  window.addEventListener('pageshow', () => { button.disabled = false; });
}
setupMcpBar();
if (hosted && crypto.randomUUID) {
  $('promptOnline').hidden = true;
  $('inviteHome').hidden = false;
  setupInvite();
}
const [firstClient, codexClient, codeClient] = $('clients').querySelectorAll('button');
let savedFiles = offline;
function showSetup(button) {
  const codex = button === codexClient;
  const web = !savedFiles && button === firstClient;
  const hint = $('setupHint');
  $('copy').setAttribute('aria-label', web ? homeText('Copy connector URL', 'Salin URL penyambung') : homeText('Copy setup commands', 'Salin perintah persediaan'));
  if (savedFiles) {
    hint.textContent = homeText('With Rust installed, run these commands in the source folder on macOS or Linux.', 'Selepas memasang Rust, jalankan perintah ini dalam folder sumber pada macOS atau Linux.');
    const launch = codex ? 'codex mcp add lukis' : 'claude mcp add --transport stdio lukis';
    $('cli').textContent =
      'cargo build --release --locked\nmkdir -p designs\n' +
      launch +
      ' -- "$PWD/target/release/lukis" mcp --workspace "$PWD/designs"';
    $('authorizeHint').textContent = homeText('Start a new chat. The local server can read saved files in the designs folder. It cannot see an open tab.', 'Mulakan sembang baharu. Pelayan tempatan boleh membaca fail yang disimpan dalam folder designs. Pelayan tidak dapat melihat tab yang terbuka.');
    return;
  }
  if (web) {
    hint.innerHTML = homeText('Add this URL as a custom connector in ', 'Tambahkan URL ini sebagai penyambung tersuai dalam ') +
      '<a href="https://claude.ai/customize/connectors" target="_blank" rel="noopener">Claude Connectors ↗</a>' +
      homeText('. Choose OAuth and Automatic registration (DCR).', '. Pilih OAuth dan pendaftaran automatik (DCR).');
    $('cli').textContent = endpoint;
  } else {
    const login = codex ? 'codex' : 'claude';
    hint.innerHTML = homeText('Run this in your terminal. If already configured, run ', 'Jalankan perintah ini dalam terminal. Jika sudah disediakan, jalankan ') +
      '<code>' + login + ' mcp login lukis-web</code>' + homeText(' to reconnect.', ' untuk menyambung semula.');
    $('cli').textContent = codex
      ? 'codex mcp add lukis-web --url ' + endpoint
      : 'claude mcp add --transport http lukis-web ' + endpoint + '\nclaude mcp login lukis-web';
  }
  $('authorizeHint').innerHTML = homeText('Choose what to share in <b>Connect AI</b>. Keep the editor open. Enter the 12-character code only on the Lukis authorization page within five minutes.', 'Pilih bahan untuk dikongsi dalam <b>Sambung AI</b>. Biarkan editor terbuka. Masukkan kod 12 aksara dalam masa lima minit di halaman kebenaran Lukis sahaja.');
}
function setupMode() {
  $('hostedIntro').hidden = savedFiles;
  $('localIntro').hidden = !savedFiles;
  $('onlineSetup').hidden = !offline;
  $('changeSetup').hidden = offline;
  $('changeSetup').textContent = savedFiles ? homeText('Use the live editor instead', 'Gunakan editor dalam talian') : homeText('Use saved files instead', 'Gunakan fail tersimpan');
  firstClient.textContent = savedFiles ? 'Claude Code' : 'Claude';
  codeClient.hidden = savedFiles;
  $('task').textContent = savedFiles
    ? homeText('Use Lukis to preview K17 at RM 10.90 in the sample. Show the Malay story and list affected designs. Wait for my approval before saving a copy.', 'Gunakan Lukis untuk mempratonton K17 pada harga RM 10.90 dalam contoh. Tunjukkan paparan cerita bahasa Melayu dan senaraikan rekaan yang terlibat. Tunggu kelulusan saya sebelum menyimpan salinan.')
    : homeText('Use Lukis Web to read the shared design. Preview a soft yellow background and send me the proposal to review in Lukis.', 'Gunakan Lukis Web untuk membaca rekaan yang dikongsi. Tunjukkan pratonton latar kuning lembut dan hantar cadangan itu untuk saya semak di Lukis.');
  $('agentPrivacy').textContent = (savedFiles ? '' : homeText('No Lukis account or API key needed. ', 'Akaun Lukis dan kunci API tidak diperlukan. ')) +
    homeText('Your AI provider may receive design text and previews.', 'Penyedia AI anda mungkin menerima teks dan pratonton rekaan.');
}
setupMode();
group($('clients'), showSetup);
$('changeSetup').onclick = () => {
  const keepCodex = codexClient.getAttribute('aria-pressed') === 'true';
  savedFiles = !savedFiles;
  setupMode();
  (keepCodex ? codexClient : firstClient).click();
};
let timeout;
function notifyCopy(message) {
  $('toast').textContent = message;
  clearTimeout(timeout);
  timeout = setTimeout(() => {
    $('toast').textContent = '';
  }, 2200);
}
async function copy(content) {
  try {
    await navigator.clipboard.writeText(content);
    notifyCopy(homeText('Copied to clipboard', 'Disalin ke papan klip'));
  } catch {
    $('fallback').value = content;
    $('manual').showModal();
    $('fallback').select();
  }
}
$('dismiss').onclick = () => $('manual').close();
$('copy').onclick = () => copy($('cli').textContent);
$('prompt').onclick = () => copy($('task').textContent);

// The published page asks our own Worker only. Offline builds use the plain GitHub link.
async function loadStarCount() {
  const star = $('github-star');
  if (star.hidden || !star.hasAttribute('data-live') || location.protocol === 'file:') return;
  try {
    const response = await fetch('/api/github-stars?v=3', {
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    });
    if (!response.ok || response.status === 204) return;
    const { url, stars } = await response.json();
    if (url !== star.href || !Number.isSafeInteger(stars) || stars < 0) return;
    const count = $('star-count');
    count.textContent = new Intl.NumberFormat('en', {
      notation: 'compact',
      maximumFractionDigits: 1,
    }).format(stars);
    function describeStars() {
      const total = stars.toLocaleString('en') + homeText(stars === 1 ? ' star' : ' stars', ' bintang');
      count.title = total;
      star.setAttribute('aria-label', homeText('Star Lukis on GitHub, ', 'Bintangi Lukis di GitHub, ') + total);
    }
    describeStars();
    count.hidden = false;
    window.addEventListener('lukis:home-language', describeStars);
  } catch {
    // The link works even if a cached count isn't available.
  }
}
loadStarCount();

window.addEventListener('lukis:home-language', () => {
  price($('prices').querySelector('[aria-pressed=true]'));
  for (const button of $('filters').children) {
    const name = button.dataset.category;
    button.textContent = homeText(name, categories[name]);
  }
  shelf();
  setupMode();
  showSetup($('clients').querySelector('[aria-pressed=true]'));
});

// Only an explicit choice here should replace a personal editor theme.
(() => {
  const root = document.documentElement;
  const group = $('homeColours');
  let handoff = null;
  function sync(id) {
    root.dataset.colour = id;
    group.querySelector('input[value="' + id + '"]').checked = true;
  }
  function choose(event) {
    if (event.target.name !== 'colour') return;
    const id = (handoff = event.target.value);
    try { localStorage.setItem('lukis.theme', handoff); } catch {}
    if (root.dataset.colour === id) return sync(id);
    // The new mode blooms out from its swatch, edged with dither dots.
    bloomTheme(event.target.closest('label').querySelector('.modeSample'), () => sync(id));
  }
  group.addEventListener('click', choose);
  function restore() {
    try {
      const saved = localStorage.getItem('lukis.theme');
      handoff = saved === 'volt' || saved === 'sorbet' ? saved : null;
      sync(handoff || 'volt');
    } catch {
      sync(handoff || 'volt');
    }
  }
  restore();
  addEventListener('pageshow', restore);
  addEventListener('storage', (event) => {
    if (event.key === 'lukis.theme' || event.key === null) restore();
  });

  // Each file URL can have its own storage. Pass the chosen mode on editor
  // links, leaving downloads, unrelated URLs and template fragments intact.
  if (location.protocol === 'file:') {
    const target = new URL(editor, document.baseURI);
    function passChoice(e) {
      const a = e.target.closest('a[href]');
      if (!a || a.hasAttribute('download')) return;
      const url = new URL(a.href);
      if (url.protocol !== 'file:' || url.pathname !== target.pathname) return;
      if (homeLanguageChoice) url.searchParams.set('uiLanguage', homeLanguageChoice);
      else url.searchParams.delete('uiLanguage');
      if (handoff) url.searchParams.set('theme', handoff);
      else url.searchParams.delete('theme');
      a.href = url;
    }
    document.addEventListener('click', passChoice, true);
    document.addEventListener('auxclick', passChoice, true);
  }
})();
