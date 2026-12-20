// The brief is data, never markup. Only local catalogue keys can load artwork.
// Keep the PNG in the scene so a saved design needs no network or asset server.
const studioIllustrations = [
  'cup',
  'cold',
  'bake',
  'fruit',
  'pastry',
  'pie',
  'cookie',
  'cake',
  'bao',
  'toast',
  'kopi',
  'breakfast',
  'carton',
];

const studioPhotoFrame = (() => {
  // Bound decoded data when iterating through alternatives from the same shoot.
  const cache = new Map();
  async function decode(photo, ratio) {
    const image = new Image();
    image.src = photo.src;
    await image.decode();
    if (!ratio)
      return {
        text: flatten(image, image.naturalWidth, image.naturalHeight),
        aspect: image.naturalWidth / image.naturalHeight,
      };
    const canvas = document.createElement('canvas');
    canvas.width = Math.min(1080, Math.round(1080 * ratio));
    canvas.height = Math.round(canvas.width / ratio);
    const scale = Math.max(canvas.width / image.naturalWidth, canvas.height / image.naturalHeight);
    const w = image.naturalWidth * scale,
      h = image.naturalHeight * scale;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(image, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
    return { text: flatten(canvas, canvas.width, canvas.height), aspect: ratio };
  }
  return async (photo, ratio) => {
    const key = photo.id + '/' + ratio;
    if (cache.has(key)) return cache.get(key);
    const frame = await decode(photo, ratio);
    if (cache.size >= 3) cache.delete(cache.keys().next().value);
    cache.set(key, frame);
    return frame;
  };
})();

async function studioAssetLayer(assetId, crop = 0) {
  if (typeof assetId !== 'string' || !/^(icon|art|photo):[a-z0-9-]{1,64}$/.test(assetId))
    throw Error('Choose a built-in photo, illustration or icon by its catalogue ID.');
  const [kind, key] = assetId.split(':');
  const ink = '#271913';
  if (kind === 'icon') {
    const base = key.replace(/-(fill|regular|duotone)$/, '');
    if (Object.hasOwn(ICON_NAMES, base)) {
      const symbol = key === base ? base + '-fill' : key;
      if (Object.hasOwn(SYMBOLS, symbol)) return shape('icon', symbol, ink, 0, 0, 360, 360);
    }
  }
  if (kind === 'art' && studioIllustrations.includes(key))
    return shape('art', key, ink, 0, 0, 720, 504);
  if (kind === 'photo') {
    const photo = PHOTOS.find((p) => p.id === key);
    if (photo) {
      if (!Number.isFinite(crop) || crop < 0 || (crop > 0 && crop < 0.25) || crop > 4)
        throw Error('Choose a valid crop ratio.');
      const frame = await studioPhotoFrame(photo, crop);
      const width = Math.min(720, 900 * frame.aspect);
      return {
        ...shape('image', frame.text, ink, 0, 0, width, width / frame.aspect),
        photoId: photo.id,
      };
    }
  }
  throw Error('Unknown asset. Search the built-in library and use an exact ID.');
}

// New art uses the normal editable vector importer. Only geometric constants
// and validated palette colours enter SVG. Copy stays in live type layers.
function studioGraphic(subject, variant, ink, paper, spot, feature) {
  const parts = [];
  const path = (c, d) => parts.push(`<path fill="${c}" d="${d}"/>`);
  const stroke = (c, w, d) =>
    parts.push(`<path stroke="${c}" stroke-width="${w}" fill="none" d="${d}"/>`);
  const disc = (c, x, y, r) => parts.push(`<circle fill="${c}" cx="${x}" cy="${y}" r="${r}"/>`);
  const group = (make) => {
    parts.push('<g>');
    make();
    parts.push('</g>');
  };
  // The screen icon changes with the task; share a 240 x 240 inset across devices.
  function screen(x, y, colour) {
    parts.push(`<g transform="translate(${x} ${y})">`);
    if (feature === 'map') {
      stroke(colour, 23, 'M27 202L94 116H158L215 36');
      for (const [cx, cy] of [
        [27, 202],
        [215, 36],
      ])
        disc(colour, cx, cy, 23);
    } else if (feature === 'chat') {
      path(colour, 'M12 19H168V105H62L24 141V105H12ZM96 124H230V192H216V226L177 192H96Z');
    } else if (feature === 'search') {
      stroke(colour, 24, 'M165 161L223 222M179 99a80 80 0 1 1 -160 0a80 80 0 1 1 160 0');
    } else if (feature === 'shop') {
      stroke(colour, 20, 'M68 118V69a52 52 0 0 1 104 0v49');
      path(colour, 'M34 81H206L223 218H17Z');
    } else if (feature === 'audio') {
      stroke(colour, 26, 'M40 160v-80M80 197V43M120 230V10M160 177V63M200 154V86');
    } else if (feature === 'calendar') {
      stroke(colour, 18, 'M22 54H218V214H22ZM70 15V89M170 15V89M22 105H218');
      path(colour, 'M54 134h44v44H54Z');
    }
    parts.push('</g>');
  }
  if (subject === 'city' && variant === 0) {
    // Isometric block. Each tower can be separated as a unit after ungrouping.
    const tower = (x, y, r, h, light) =>
      group(() => {
        const a = x - r,
          b = x + r,
          t = y - h;
        path(ink, `M${x} ${t - r / 2}L${b} ${t}v${h}l-${r} ${r / 2}l-${r} -${r / 2}V${t}Z`);
        path(
          light,
          `M${a + 6} ${t}l${r - 6} -${r / 2 - 3}l${r - 6} ${r / 2 - 3}l-${r - 6} ${r / 2 - 3}Z`,
        );
        path(light, `M${a + 6} ${t + 7}l${r - 9} ${r / 2 - 5}v${h - 13}l-${r - 9} -${r / 2 - 5}Z`);
        for (let i = 22; i < h - 12; i += 24) {
          stroke(ink, 10, `M${a + 13} ${t + i + 6}l${r - 26} ${r / 2 - 13}`);
          stroke(light, 8, `M${x + 15} ${t + i + r / 2 - 6}l${r - 30} -${r / 2 - 15}`);
        }
      });
    disc(spot, 708, 207, 175);
    path(ink, 'M25 426L500 189L975 426V480L500 718L25 480Z');
    path(paper, 'M38 426L500 195L962 426L500 657Z');
    stroke(ink, 42, 'M262 307L738 545M262 545L738 307');
    stroke(paper, 4, 'M262 307L738 545M262 545L738 307');
    stroke(spot, 12, 'M36 451L500 683L964 451');
    tower(470, 291, 94, 223, paper);
    tower(603, 302, 70, 139, paper);
    tower(450, 347, 86, 137, paper);
    tower(267, 421, 108, 205, paper);
    tower(743, 432, 96, 110, paper);
    tower(500, 548, 102, 70, paper);
    for (const [x, y] of [
      [139, 416],
      [207, 455],
      [353, 472],
      [871, 426],
      [626, 561],
      [688, 531],
    ]) {
      stroke(ink, 9, `M${x} ${y}v-42`);
      disc(ink, x, y - 46, 30);
      disc(spot, x - 6, y - 51, 21);
    }
  } else if (subject === 'city' && variant === 1) {
    // City at dusk. The road and windows cut back through the ink.
    disc(spot, 633, 349, 319);
    for (let i = 0; i < 6; i++) stroke(paper, 6 + i * 3, `M0 ${308 + i * 47}h1000`);
    path(
      ink,
      'M0 496V370H75V458H134V250H193V348H263V532H335V418H388V264H436V473H529V412H590V506H685V382H814V463H872V270H945V395H1000V740H0Z',
    );
    for (const [x, y] of [
      [261, 105],
      [430, 105],
      [735, 189],
    ])
      group(() => {
        stroke(ink, 7, `M${x} ${y - 78}v100`);
        path(ink, `M${x - 54} 580V${y + 94}h12v-42h14v-30h14v-22h28v22h14v30h14v42h12V580Z`);
        for (let j = y + 48; j < 535; j += 24) {
          const half = j < y + 92 ? 32 : 46;
          stroke(paper, 6, `M${x - half} ${j}h${2 * half}`);
        }
      });
    stroke(ink, 24, 'M310 285h84');
    stroke(paper, 11, 'M0 727C250 517 820 680 1000 464M190 740C438 553 810 713 1000 485');
    stroke(spot, 24, 'M91 740C300 539 808 699 1000 473');
  } else if (subject === 'city') {
    // Transfer stations and interchanges make the network legible at feed size.
    stroke(spot, 64, 'M35 539H211L563 187H821L961 47M599 700V342L693 248V27');
    stroke(ink, 42, 'M40 169H255L666 580H958M219 697V48M58 363H772L878 160');
    for (const [x, y] of [
      [40, 169],
      [219, 169],
      [219, 363],
      [219, 539],
      [219, 690],
      [449, 363],
      [599, 363],
      [599, 513],
      [693, 187],
      [878, 160],
      [945, 580],
      [958, 50],
      [599, 693],
    ]) {
      disc(ink, x, y, 34);
      disc(paper, x, y, 21);
    }
    path(ink, 'M822 532C784 479 704 412 704 337a118 118 0 1 1 236 0C940 408 858 487 822 532Z');
    disc(paper, 822, 336, 58);
  } else if (subject === 'games') {
    if (variant === 0) {
      disc(spot, 488, 367, 360);
      stroke(ink, 24, 'M99 145Q253 -35 459 110T855 88M509 136V316');
      path(
        ink,
        'M49 329Q85 201 222 201H778Q915 201 951 329L979 577Q985 698 859 707Q793 715 681 565H319Q207 715 141 707Q15 698 21 577Z',
      );
      path(paper, 'M210 254H790A136 136 0 0 1 790 526H210A136 136 0 0 1 210 254Z');
      stroke(ink, 60, 'M119 390h182M210 299v182');
      stroke(ink, 24, 'M390 453h83M527 453h83');
      for (const [x, y] of [
        [770, 324],
        [853, 390],
        [688, 390],
        [770, 456],
      ])
        disc(ink, x, y, 36);
    } else if (variant === 1) {
      path(ink, 'M61 494L471 310L939 505V590L526 740L61 566Z');
      path(paper, 'M88 493L471 325L909 503L526 656Z');
      path(spot, 'M104 495L470 340L701 433L330 582Z');
      disc(ink, 383, 461, 97);
      stroke(ink, 82, 'M383 461L480 184');
      disc(ink, 480, 161, 156);
      disc(paper, 441, 101, 52);
      for (const x of [585, 734]) disc(ink, x, x === 585 ? 529 : 472, 62);
    } else {
      // A stepped 8-bit heart.
      const rows = ['01100110', '11111111', '11111111', '01111110', '00111100', '00011000'];
      for (const [i, row] of rows.entries())
        for (const [j, on] of [...row].entries()) {
          if (on === '1')
            path(
              i === 1 && j === 1 ? paper : i < 3 ? ink : spot,
              `M${48 + 114 * j} ${31 + 114 * i}h106v106h-106Z`,
            );
        }
    }
  } else if (subject === 'website') {
    // Browser frame, web globe and a command key. No simulated copy or URLs.
    const pointer = (x, y) => {
      parts.push(
        `<path transform="translate(${x} ${y})" stroke="${paper}" stroke-width="14" fill="${ink}" d="M0 0L302 160L193 179L267 290L184 342L114 223L49 311Z"/>`,
      );
    };
    if (variant === 0) {
      path(spot, 'M119 98H950V654H119Z');
      path(ink, 'M54 42H881V599H54Z');
      path(paper, 'M80 153H855V573H80Z');
      for (let x = 119; x <= 247; x += 64) disc(paper, x, 98, 18);
      stroke(ink, 27, 'M133 229h320M133 290h250M133 351h161');
      path(ink, 'M132 435H430V514H132Z');
      stroke(paper, 13, 'M216 475h120m-34 -25l34 25 -34 25');
      disc(spot, 649, 358, 163);
      if (feature) screen(529, 238, paper);
      else stroke(paper, 14, 'M496 358h306M649 196Q478 358 649 521Q820 358 649 196Z');
      pointer(576, 379);
    } else if (variant === 1) {
      disc(spot, 500, 370, 353);
      for (const width of [334, 220, 85])
        parts.push(
          `<ellipse cx="500" cy="370" rx="${width}" ry="334" stroke="${ink}" stroke-width="20" fill="none"/>`,
        );
      stroke(ink, 20, 'M166 370h668M222 194Q500 255 778 194M222 546Q500 485 778 546');
      // An orbit passes behind the globe at the top and in front below.
      stroke(ink, 26, 'M151 395C-125 725 218 721 602 473S1101 -31 821 132');
      disc(ink, 190, 622, 56);
      disc(paper, 190, 622, 28);
    } else {
      stroke(ink, 84, 'M308 123L66 351L308 579M692 123L934 351L692 579');
      stroke(spot, 92, 'M614 41L374 680');
      pointer(590, 365);
    }
  } else if (subject === 'app') {
    // Content stays illustrative. No invented metrics, people, or text.
    if (variant === 0) {
      disc(spot, 500, 370, 346);
      parts.push(
        `<g transform="rotate(-10 500 370)"><rect x="303" y="29" width="394" height="682" rx="69" fill="${ink}"/><rect x="327" y="53" width="346" height="634" rx="48" fill="${paper}"/>`,
      );
      stroke(ink, 21, 'M438 86h124M424 651h152');
      path(ink, 'M357 148H642V420H357Z');
      if (feature) screen(380, 164, paper);
      else {
        for (let i = 0; i < 5; i++)
          stroke(i === 4 ? spot : paper, 26, `M${408 + 46 * i} 378v-${[66, 122, 83, 147, 189][i]}`);
      }
      stroke(ink, 18, 'M363 470h199M363 511h140');
      parts.push(`<rect x="349" y="556" width="297" height="56" rx="28" fill="${ink}"/></g>`);
    } else if (variant === 1) {
      // An app tile lifted out of its dock.
      for (const [y, color] of [
        [258, ink],
        [148, paper],
        [38, spot],
      ]) {
        parts.push(
          `<path stroke="${ink}" stroke-width="19" fill="${color}" d="M124 ${y + 170}l300 -149q76 -38 152 0l300 149q87 44 0 88l-300 149q-76 38 -152 0l-300 -149q-87 -44 0 -88Z"/>`,
        );
      }
      stroke(ink, 50, 'M305 241L435 306L690 180');
    } else {
      for (const [r, c] of [
        [322, ink],
        [242, paper],
        [195, spot],
        [127, paper],
        [81, ink],
      ])
        disc(c, 435, 338, r);
      parts.push(
        `<path stroke="${paper}" stroke-width="23" fill="${ink}" stroke-linejoin="round" d="M627 710L364 618Q318 592 345 549Q366 519 411 531L494 553L380 308Q361 266 402 245Q446 224 467 270L542 427Q548 355 626 386Q645 321 710 353Q748 289 808 353L899 522L916 610L731 717Z"/>`,
      );
    }
  } else {
    // A non-literal brief gets an optical print, never a guessed product.
    if (variant === 0) {
      for (let i = 0; i < 24; i++)
        parts.push(
          `<ellipse transform="rotate(${i * 7.5} 500 370)" cx="500" cy="370" rx="355" ry="96" fill="none" stroke="${i % 2 ? spot : ink}" stroke-width="11"/>`,
        );
      disc(ink, 500, 370, 101);
      disc(paper, 500, 370, 48);
    } else if (variant === 1) {
      for (let i = 0; i < 4; i++)
        for (let j = 0; j < 3; j++) {
          const x = i * 250,
            y = j * 246;
          const turn = (i + j) % 2 === 0;
          path(turn ? ink : spot, `M${x} ${y}h250v246h-250Z`);
          path(paper, `M${x} ${y}h250a250 246 0 0 1 -250 246Z`);
          disc(turn ? spot : ink, x + 78, y + 78, 61);
        }
    } else {
      for (let i = 0; i < 17; i++)
        parts.push(
          `<ellipse transform="rotate(${i * 4 - 32} 500 370)" cx="500" cy="370" rx="${460 - 21 * i}" ry="${260 - 12 * i}" fill="${i % 2 ? paper : i > 8 ? spot : ink}"/>`,
        );
    }
  }
  return parseVector(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 740">${parts.join('')}</svg>`,
  );
}

// Create fresh, independently editable scenes. Never inherit hidden layers,
// customer assets, campaign bindings, metadata or approvals from the source.
// Explicit opt-in. The gallery and connected assistants use the same brief field.
const studioPosterStyles = [
  'Lukis Swiss', 'Lukis Editorial', 'Lukis Gig', 'Lukis Playful', 'Lukis Minimal', 'Lukis Deco',
];

async function studioDirections(brief, source, brandKit = [], pageArt = null, reference = []) {
  if (!brief || typeof brief !== 'object' || Array.isArray(brief))
    throw Error('Enter a design brief with a title.');
  function read(key, max = 160) {
    const v = brief[key] ?? '';
    if (
      typeof v !== 'string' ||
      v.length > max ||
      /[\x00-\x1f\x7f]/.test(v) ||
      (key !== 'context' && enc.encode(v).length > 512)
    )
      throw Error('Use a single line of up to ' + max + ' characters for ' + key + '.');
    return v.trim();
  }
  const title = read('title', 120),
    eyebrow = read('eyebrow'),
    subtitle = read('subtitle'),
    cta = read('cta'),
    price = read('price'),
    style = read('style', 240),
    kind = read('kind', 12),
    context = read('context', 360),
    asset = read('asset_id', 72);
  if (!title) throw Error('Add a title to your brief.');
  const { sku, lang, size } = source,
    height = SIZES[size];
  if (!Object.hasOwn(SIZES, size)) throw Error('Choose a supported artboard size.');
  if (!['', 'game', 'website', 'app', 'food', 'event', 'product'].includes(kind))
    throw Error('Choose a supported brief category.');
  const preset = studioPosterStyles.find((name) => name.toLowerCase() === style.toLowerCase());
  // A style such as Lukis Gig is not evidence that the subject is music.
  const subject = [title, context, eyebrow, subtitle, preset ? '' : style].join(' ').toLowerCase();
  const restrained = /\b(minimal\w*|quiet|clean|simple|sparse|subtle|ringkas)\b/i.test(style);
  const formal = /\b(elegant|lux\w*|premium|serif|classic|mewah)\b/i.test(style);
  const bold = /\b(bold|impact|loud|maximal\w*|tebal)\b/i.test(style);

  // Keywords guide local art and colour choices, never the copy of the poster.
  const food = [
    [/cold brew|\biced|\bais |boba|matcha|tea\b|teh\b/, 'art:cold', 'latte', 'tea-bag'],
    [
      /kopi|coffee|kopitiam|latte|cappuccino|cafe|café|espresso|mocha|kafe|roast|barista|brew/,
      'art:cup',
      'latte',
      'coffee-bean',
    ],
    [/bread|bake|pastry|croissant|baker|roti|toast/, 'art:pastry', 'latte', 'bread'],
    [/cookie|biskut|biscuit/, 'art:cookie', 'latte', 'cookie'],
    [/cake|kek\b|birthday|dessert/, 'art:cake', 'vase', 'cake'],
    [/citrus|smoothie|\bjus|juice|fruit|buah|pineapple/, 'art:fruit', 'tropics', 'orange-slice'],
    [/\b(?:bao|pau)\b/, 'art:bao', 'tropics', 'bowl-steam'],
    [/\b(?:nasi|rice|noodles?)\b/, 'icon:bowl-food', 'tropics', 'bowl-steam'],
    [
      /food|lunch|kitchen|restaurant|makan/,
      kind ? 'icon:bowl-food' : 'art:bao',
      'tropics',
      'bowl-steam',
    ],
  ];
  const event = [
    [
      /music|vinyl|stereo|gig\b|concert|festival|jazz|beats|night|muzik|\bdj\b|malam/,
      'icon:vinyl-record',
      'dusk',
      'music-notes',
    ],
    [/wedding|love|romantic|cinta|kahwin/, 'icon:heart', 'vase', 'heart'],
  ];
  const products = [
    [/flower|bloom|flor|spring|bunga|botanic|garden/, 'icon:flower', 'vase', 'flower-tulip'],
    [/outdoor|summit|hike|mountain|gunung/, 'icon:mountains', 'summit', 'compass'],
    [/summer|sea\b|surf|beach|wave|island|ocean|laut|pantai/, 'icon:tree-palm', 'surf', 'waves'],
    [/plant|green|leaf|nature|forest|hutan/, 'icon:plant', 'rubber', 'leaf'],
  ];
  const sales = [
    [/sale|shop|deal|market|launch|diskaun|store/, 'icon:shopping-bag', 'bauhaus', 'tag'],
  ];
  // A topic guides the visuals. Only the five copy fields are typeset.
  const city =
    /\b(?:my\s*)?city[\s-]*(?:build\w*|sim\w*|game)\b|\b(?:build\w*|manage\w*|grow\w*|design\w*|simulat\w*)\b.{0,32}\b(?:city|cities|town)\b|\b(?:bina|simulasi|membina|urus|membangun\w*)\b.{0,24}\b(?:kota|bandar)\b/.test(
      subject,
    );
  const gaming = /\b(?:game|games|gaming|video[ -]?games?|esports?|arcade|permainan)\b/.test(
    subject,
  );
  const website =
    /\b(?:web[ -]?sites?|web[ -]?pages?|landing page|laman (?:sesawang|web)|portal web|situs web)\b/.test(
      subject,
    );
  const app = /(?:^|[^.\w])(?:apps?|application|aplikasi|android|ios|mobile software)\b/.test(
    subject,
  );
  const tasks = {
    map: /\b(routes?|transit|trains?|navigation|directions|peta|laluan|maps?)\b/,
    chat: /\b(chats?|social|messages?|messaging|mesej|sembang)\b/,
    calendar:
      /\b(booking|bookings|calendar|appointments?|schedule|scheduling|tempahan|tempah|jadual)\b/,
    audio: /\b(music|podcasts?|songs?|sound|audio|muzik|lagu)\b/,
    search: /\b(search|finder|finds?|cari|directory|compare|discover)\b/,
    shop: /\b(shop|marketplace|buy|sell|kedai|beli|jualan|ecommerce|store)\b/,
  };
  const feature = Object.keys(tasks).find((k) => tasks[k].test(subject));
  // Select a family first, then the most specific cue within that family.
  const matches =
    kind === 'event'
      ? event
      : kind === 'food'
        ? food
        : kind === 'product'
          ? [...food, ...products]
          : [...food, ...event, ...products, ...sales];
  const defaults = {
    food: [null, 'icon:bowl-food', 'tropics', 'fork-knife'],
    event: [null, 'icon:ticket', 'dusk', 'calendar-blank'],
    product: [null, 'icon:package', 'bauhaus', 'tag'],
  };
  const cue =
    matches.find(([p]) => p.test(context.toLowerCase())) ||
    matches.find(([p]) => p.test(subject)) ||
    defaults[kind];
  function topic() {
    if (kind === 'app' || kind === 'website') return kind;
    if (kind === 'game')
      return city || /\b(mayor|zoning|skyscrapers?|datuk bandar)\b/.test(subject)
        ? 'city'
        : 'games';
    if (kind) return null;
    if (city) return 'city';
    if (gaming) return 'games';
    if (website) return 'website';
    if (app) return 'app';
    if (cue) return null;
    return /\b(?:city|skyline|bandar|buildings)\b/.test(subject) ? 'city' : 'optical';
  }
  const graphic = topic();
  const [, defaultArt, defaultPhoto, symbol] = graphic ? [] : cue;
  const photoId = asset.startsWith('photo:') ? asset : 'photo:' + defaultPhoto;
  const illustration = asset && !asset.startsWith('photo:') ? asset : defaultArt;
  const useDrawing = graphic && (!asset || asset.startsWith('photo:'));
  const useCover = graphic && !asset.startsWith('photo:');
  const subjectArt = pageArt || useDrawing ? null : await studioAssetLayer(illustration);
  const mark =
    pageArt || useDrawing
      ? null
      : await studioAssetLayer(
          asset.startsWith('icon:') ? asset : symbol ? 'icon:' + symbol : illustration,
        );
  const kitColours = (brandKit || []).filter((v) => v.kind === 'colour' && kitHex(v.value));
  const styles = (brandKit || []).filter(
    (v) => v.kind === 'type' && typefaces.some(([k]) => k === v.value?.font),
  );
  // Sampled colours belong to this brief. Only real Brand Kit tokens create links.
  const palette = kitColours.length
    ? kitColours
        .map((v) => v.value.toUpperCase())
        .filter((v, i, a) => a.indexOf(v) === i)
    : reference.filter((c) => kitHex(c));
  const lum = (hex) =>
    [0.2126, 0.7152, 0.0722].reduce((sum, n, i) => {
      const v = parseInt(hex.slice(i * 2 + 1, i * 2 + 3), 16) / 255;
      return sum + n * (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    }, 0);
  const contrast = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
  const byContrast = (ref, items) =>
    items.slice().sort((a, b) => contrast(ref, b) - contrast(ref, a))[0];

  function colours(index) {
    const key = style.toLowerCase();
    let base = [
      ['#FFD25A', '#321813', '#FA593A'],
      ['#F9F3E6', '#192D25', '#B53720'],
      ['#2724BE', '#F9FF8C', '#FF7D59'],
    ];
    if (graphic === 'city' || graphic === 'games')
      base = [
        ['#F9DD63', '#141840', '#FD5A38'],
        ['#FFF3D7', '#17283D', '#F55032'],
        ['#161544', '#FBF2D4', '#F95752'],
      ];
    if (graphic === 'app' || graphic === 'website')
      base = [
        ['#D4FABB', '#112852', '#639AFF'],
        ['#FFF2CA', '#2D1554', '#FD7647'],
        ['#181244', '#F3FFB1', '#B799FF'],
      ];
    if (restrained)
      base = [
        ['#F6F1DB', '#16433A', '#FD9C60'],
        ['#FAF9F5', '#1E1D17', '#753519'],
        ['#202124', '#FAF5E8', '#A0CFD9'],
      ];
    if (formal)
      base = [
        ['#F7EBCC', '#2F1927', '#C07740'],
        ['#182E23', '#F5E9C3', '#D1A45A'],
        ['#301421', '#F7E9B3', '#E5987C'],
      ];
    if (bold)
      base = [
        ['#FFDB0F', '#170E22', '#FF503E'],
        ['#FFF2D0', '#0B0B0D', '#CC1B0A'],
        ['#1D0B4E', '#BEFF16', '#FF5842'],
      ];
    if (/pink|rose|floral|pastel|blush/.test(key))
      base = [
        ['#FFCECD', '#661638', '#E44841'],
        ['#FFF2E7', '#502036', '#AB3655'],
        ['#551442', '#FFDAEE', '#FF6851'],
      ];
    else if (/green|sage|leaf|mint|forest|hijau/.test(key))
      base = [
        ['#CDEAC6', '#123E2D', '#FE7C40'],
        ['#F2F1D9', '#113F2A', '#AC3B15'],
        ['#00473F', '#EAFF83', '#46DABD'],
      ];
    else if (/blue|ocean|azure|cobalt|biru/.test(key))
      base = [
        ['#B0DCF8', '#112663', '#F66333'],
        ['#EDEFF2', '#112F53', '#993839'],
        ['#1338CA', '#F9FF9D', '#5FE2CB'],
      ];
    else if (/red|merah|cherry|orange|sunset/.test(key))
      base = [
        ['#FFE5AB', '#6E151A', '#FF4722'],
        ['#FFF3D9', '#691719', '#A83313'],
        ['#95172A', '#FFF0B8', '#FF9660'],
      ];
    else if (/dark|night|black|neon|noir|gelap/.test(key))
      base = [
        ['#301D27', '#FFEDBD', '#FF7538'],
        ['#191D22', '#EDE7DA', '#F09B6B'],
        ['#1B1827', '#DAFF4F', '#CF82FF'],
      ];
    else if (/retro|vintage|nostalg|heritage|kopitiam/.test(key))
      base = [
        ['#FFE291', '#452012', '#EF4D25'],
        ['#F7F0DC', '#133F35', '#A03719'],
        ['#A62418', '#FFF0C9', '#FFAB40'],
      ];
    if (pageArt && !palette.length) base = pageArt.palettes;
    let [bg, ink, accent] = base[index];
    if (palette.length) {
      bg = palette[0];
      // Give the editorial direction a light stock when the reference
      // contains one, keeping a saturated wordmark visible on the page.
      if (index === 1 && palette.length > 2)
        bg = palette.find((c) => lum(c) > 0.8) || bg;
      ink = byContrast(bg, palette);
      if (contrast(bg, ink) < 4.5)
        ink = byContrast(bg, ['#171413', '#FFFBF3', '#000000', '#FFFFFF']);
      accent = palette.find((c) => c !== ink && c !== bg && contrast(c, bg) >= 1.4) || ink;
      if (index === 2) [ink, bg] = [bg, ink];
      if (index === 1 && lum(bg) < lum(ink)) [ink, bg] = [bg, ink];
    }
    if (/mono|greyscale|grayscale/.test(key) && !palette.length)
      [bg, ink, accent] =
        index === 2 ? ['#171717', '#FAF8ED', '#919191'] : ['#FAF8ED', '#171717', '#C2BFB5'];
    return { bg, ink, accent };
  }
  function board(index) {
    const { bg, ink, accent } = colours(index);
    const priceNumber = /^(?:RM\s*)?(\d{1,6}\.\d{2})$/i.exec(price)?.[1] || '0.00';
    const scene = {
      version: 1,
      sku,
      lang,
      size,
      name: title,
      price: priceNumber,
      cta,
      bg,
      accent,
      layers: [],
      template: 'blank',
    };
    // Keep generated Story copy clear of the 240px and 320px app overlays.
    // Page-art layouts already reserve their own insets in studioArtPosters.
    const safe = !pageArt && size === 'story';
    const K = (safe ? height - 560 : height) / 1350;
    const Y = (n) => (safe ? 240 : 0) + Math.round(n * K);
    const swatch = (c) => kitColours.find((v) => v.value.toUpperCase() === c);
    if (swatch(bg)) kitApply(scene, swatch(bg));
    function put(kind, text, fill, x, y, w, h, extra = {}) {
      const a = {
        font: 'sans',
        align: 'center',
        px: 0,
        hidden: false,
        ...extra,
        id: 'direction-' + index + '-' + scene.layers.length,
        kind,
        text,
        fill,
        x,
        y,
        w,
        h,
      };
      if (swatch(fill) && kitAccepts(a, 'colour')) kitApply(a, swatch(fill));
      scene.layers.push(a);
      return a;
    }
    function words(value, role, x, y, w, h, px, font, fill, extra = {}) {
      if (!value) return;
      const style =
        styles.find((s) =>
          role === 'headline'
            ? /head|title|display/i.test(s.name)
            : /body|label|copy|caption/i.test(s.name),
        ) || styles[0];
      const attrs = {
        ...extra,
        role: role === 'headline' ? 'title' : role === 'action' ? 'cta' : role,
        px: Math.round(px * Math.min(K, 1.19)),
        font,
      };
      if (role === 'headline') {
        if (restrained)
          Object.assign(attrs, {
            font: index === 1 ? 'serif' : 'sans',
            weight: 550,
            px: Math.round(attrs.px * 0.73),
          });
        if (formal)
          Object.assign(attrs, { font: index === 2 ? 'condensed' : 'serif', weight: 600 });
        if (bold) Object.assign(attrs, { weight: index === 1 ? 900 : 700 });
      }
      if (style) {
        attrs.font = style.value.font;
        attrs.weight = style.value.weight;
        attrs.italic = style.value.italic;
      }
      return put('text', value, fill, x, Y(y), w, Y(y + h) - Y(y), attrs);
    }
    const rule = (x, y, w, h, fill = ink) => put('rect', '', fill, x, Y(y), w, h);
    const ellipse = (x, y, w, h, fill, rotation = 0) =>
      put('ellipse', '', fill, x - w / 2, Y(y) - h / 2, w, h, { rotation });
    const spark = (x, y, d, fill, rotation = 0) =>
      put('motif', 'spark', fill, x - d / 2, Y(y) - d / 2, d, d, { rotation });
    function symbolAt(layer, fill, x, y, width, rotation = 0) {
      const h = (width * layer.h) / layer.w;
      put(layer.kind, layer.text, fill, x - width / 2, Y(y) - h / 2, width, h, { rotation });
    }
    return { scene, bg, ink, accent, put, words, rule, ellipse, spark, symbolAt, Y, K };
  }

  function print(put, Y, variant, top, bottom, ink, bg, accent) {
    const interval = Y(bottom) - Y(top);
    const w = Math.min(variant === 1 ? 1080 : 970, interval / 0.74);
    const h = w * 0.74;
    const label = {
      city: ['City block', 'Skyline', 'Transit map'],
      games: ['Controller', 'Arcade stick', 'Pixel heart'],
      website: ['Browser window', 'World wide web', 'Source code'],
      app: ['Mobile screen', 'App tile', 'Tap gesture'],
      optical: ['Rosette', 'Repeat print', 'Orbit'],
    }[graphic][variant];
    // Keep two-tone brand kits legible when the accent is also the ink.
    const spot =
      contrast(accent, bg) < 1.5 || accent === ink
        ? '#' +
          [1, 3, 5]
            .map((i) =>
              Math.round((parseInt(ink.slice(i, i + 2), 16) + parseInt(bg.slice(i, i + 2), 16)) / 2)
                .toString(16)
                .padStart(2, '0'),
            )
            .join('')
        : accent;
    const art = studioGraphic(graphic, variant, ink, bg, spot, feature);
    put('vector', art.text, art.fill, (1080 - w) / 2, Y(top) + (interval - h) / 2, w, h, { label });
  }

  // A loose typographic canopy and a large character read well on packaging.
  function playful() {
    const { scene, bg, ink, accent, put, words, rule, ellipse, spark, symbolAt, Y, K } = board(0);
    const solid = lum(ink) < lum(bg) ? ink : bg;
    const topic = eyebrow || (!useDrawing && subtitle);
    if (topic) {
      rule(64, 80, 144, 4);
      rule(872, 80, 144, 4);
      spark(243, 82, 36, ink);
      spark(837, 82, 36, ink);
      words(topic, 'label', 289, 45, 502, 74, 38, 'mono', ink, { weight: 750, tracking: 1 });
    } else if (!useDrawing) {
      spark(478, 84, 27, ink);
      spark(540, 76, 58, ink);
      spark(602, 84, 27, ink);
    }
    const rise = useDrawing && !topic ? 88 : 0;
    words(title, 'headline', 55, 152 - rise, 970, 242 + rise, 306, 'poster', ink, {
      leading: 0.94,
    });
    if ((eyebrow || useDrawing) && subtitle)
      words(subtitle, 'label', 104, 420, 872, 82, useDrawing ? 57 : 49, 'sans', ink, {
        weight: 620,
      });
    const top = (eyebrow || useDrawing) && subtitle ? 533 : 453;
    const bottom = price || cta ? 1087 : 1235;
    if (useDrawing) {
      print(put, Y, 0, top - 12, bottom, ink, bg, accent);
    } else {
      const mid = (top + bottom) / 2;
      const d = Math.min(Y(bottom) - Y(top), 770);
      const halo = contrast(accent, bg) > 1.05 && accent !== ink ? accent : ink;
      const hasMascot = subjectArt.kind === 'art';
      const graphic = contrast(ink, halo) > 3 ? ink : bg;
      const burstW = d * 1.08;
      if (restrained) ellipse(540, mid, d, d, halo);
      else
        put('motif', 'burst', halo, 540 - burstW / 2, Y(mid) - d / 2, burstW, d, { rotation: 9 });
      if (hasMascot) {
        const width = Math.min(850, d * 1.5);
        symbolAt(subjectArt, solid, 540, mid, width, -6);
      } else {
        symbolAt(subjectArt, graphic, 540, mid, d * 0.66, -12);
      }
      if (!restrained) {
        if (!hasMascot) {
          spark(133, mid - 120, Math.min(103, 92 * K), ink, -12);
          spark(955, mid + 70, Math.min(102, 90 * K), ink, 14);
        }
        spark(960, mid - 122, Math.min(56, 54 * K), ink, 8);
        spark(146, mid + 151, Math.min(52, 47 * K), ink, -8);
      }
    }
    if (price || cta) {
      const both = price && cta;
      rule(64, 1123, 952, 4);
      words(price, 'price', 64, 1156, both ? 483 : 952, 112, 121, 'poster', ink, {
        align: both ? 'left' : 'center',
      });
      if (cta) {
        const pillWidth = both ? 408 : 640,
          x = both ? 608 : 220;
        if (contrast('#FFF6DF', ink) >= 4.5 && !styles.length)
          put('button', cta, ink, x, Y(1155), pillWidth, Y(1274) - Y(1155), {
            role: 'cta',
            px: Math.round(48 * Math.min(K, 1.2)),
            weight: 750,
          });
        else
          words(cta, 'action', x, 1155, pillWidth, 119, 55, 'sans', ink, {
            weight: 800,
            align: both ? 'right' : 'center',
          });
      }
    }
    if (!restrained && !useDrawing)
      put('checks', '', ink, 0, height - (Y(42) - Y(0)), 1080, Y(42) - Y(0));
    if (useDrawing)
      return {
        name: scene.layers.find((l) => l.kind === 'vector').label,
        description: 'A bold title with a cut-paper illustration.',
        scene,
      };
    return { name: 'Playful', description: 'A central illustration and a cut-paper seal.', scene };
  }
  // Give the subject a full-width photograph and a much quieter lower register.
  async function editorial() {
    const { scene, bg, ink, accent, put, words, rule, symbolAt, Y, K } = board(1);
    const top = eyebrow ? 122 : 0;
    const edge = price || cta || subtitle ? 798 : 941;
    if (eyebrow) {
      words(eyebrow, 'label', 65, 34, 805, 55, 35, 'mono', ink, {
        weight: 550,
        align: 'left',
        tracking: 2,
      });
      if (mark) symbolAt(mark, ink, 985, 61, Math.min(56, 57 * K));
    }
    if (useCover) {
      print(put, Y, 1, top, edge, ink, bg, accent);
    } else {
      const frame = Y(edge) - Y(top);
      const pic = await studioAssetLayer(photoId, 1080 / frame);
      put('image', pic.text, bg, 0, Y(top), 1080, frame, {
        photoId: pic.photoId,
        label: PHOTOS.find((p) => p.id === pic.photoId).name,
      });
    }
    const delta = price || cta ? 0 : 60;
    const upper = edge + 42;
    const lower = subtitle ? 1062 + delta : price || cta ? 1144 : 1295;
    words(title, 'headline', 60, upper, 960, lower - upper, 222, 'serif', ink, {
      italic: true,
      weight: 600,
      align: 'left',
      leading: 1.08,
    });
    if (subtitle)
      words(subtitle, 'label', 65, 1084 + delta, 947, 76 + delta, 43, 'sans', ink, {
        weight: 500,
        align: 'left',
      });
    if (price || cta) {
      const keyline = contrast(accent, bg) >= 4.5 ? accent : ink;
      rule(65, 1197, 950, 3);
      words(price, 'price', 65, 1220, cta ? 405 : 950, 91, 73, 'serif', ink, {
        weight: 700,
        align: 'left',
      });
      if (cta) {
        words(cta, 'action', price ? 536 : 65, 1220, price ? 387 : 844, 91, 43, 'sans', keyline, {
          weight: 700,
          align: price ? 'right' : 'left',
        });
        put('icon', 'arrow-up-right-regular', keyline, 950, Y(1266) - 32, 64, 64);
      }
    }
    return {
      name: 'Editorial',
      description: useCover
        ? 'A graphic print above a serif headline.'
        : 'A wide photograph with a serif headline.',
      scene,
    };
  }
  // Nested tilted rings form one editable, kinetic screen-print composition.
  function electric() {
    const { scene, bg, ink, accent, put, words, rule, ellipse, spark, symbolAt, Y, K } = board(2);
    const orbit = accent === bg ? ink : accent;
    const upper = eyebrow ? 128 : 59;
    if (eyebrow) {
      words(eyebrow, 'label', 62, 36, 829, 58, 38, 'sans', ink, {
        weight: 800,
        align: 'left',
        tracking: 1.6,
      });
      for (let i = 0; i < 3; i++) ellipse(932 + i * 35, 65, 26, 26, ink);
    }
    const finish = price || cta ? 1169 : 1291;
    const lower = subtitle ? finish - 112 : finish;
    const sh = title.length > 20 ? 340 : 284;
    words(title, 'headline', 58, upper, 964, sh, 330, 'condensed', ink, {
      weight: 400,
      leading: 0.99,
      align: 'left',
    });
    const top = upper + sh + 22,
      mid = (top + lower) / 2;
    if (useDrawing) {
      print(put, Y, 2, top, lower, ink, bg, accent);
    } else {
      // The editor rotates rectangular handles about the ellipse's centre.
      // Leave room for those handles too, including on tall story boards.
      const rad = Math.PI / 9;
      const room = (2 * (height - Y(mid) - 10)) / (Math.cos(rad) + 1.48 * Math.sin(rad));
      const h = Math.min((Y(lower) - Y(top)) * 0.86, 770, room);
      const w = Math.min(952, h * 1.48, (1060 - h * Math.sin(rad)) / Math.cos(rad));
      const count = restrained ? 5 : 9;
      for (let i = 0; i < count; i++) {
        const k = 1 - (i * 0.616) / (count - 1);
        ellipse(540, mid, w * k, h * k, i % 2 ? bg : orbit, -20 + (i * 40) / (count - 1));
      }
      const d = Math.min(w * 0.35, h * 0.43);
      ellipse(540, mid, d, d, ink);
      symbolAt(mark, bg, 540, mid, d * 0.68, 12);
      spark(119, top + 82, 88, ink);
      spark(950, lower - 66, 69, ink, 17);
    }
    if (subtitle)
      words(subtitle, 'label', 62, finish - 95, 954, 78, 52, 'sans', ink, {
        weight: 740,
        align: 'left',
      });
    if (price || cta) {
      put('rect', '', ink, 0, Y(1195), 1080, height - Y(1195));
      words(price, 'price', 63, 1214, cta ? 442 : 954, 113, 103, 'condensed', bg, {
        align: 'left',
      });
      if (cta) {
        words(cta, 'action', price ? 530 : 63, 1214, price ? 386 : 837, 113, 54, 'sans', bg, {
          weight: 800,
          align: price ? 'right' : 'left',
        });
        put('icon', 'arrow-right-fill', bg, 941, Y(1272) - 36, 72, 72);
      }
    }
    if (useDrawing)
      return {
        name: scene.layers.find((l) => l.kind === 'vector').label,
        description: 'Condensed type and a high-contrast graphic.',
        scene,
      };
    return { name: 'Electric', description: 'Tilted rings and bold condensed type.', scene };
  }
  const directions = pageArt
    ? studioArtPosters(pageArt, board, { title, eyebrow, subtitle, price, cta })
    : [playful(), await editorial(), electric()];
  // Leave the full Studio pipeline in charge of long copy, brand links, sampled
  // palettes, photos and artwork. Never truncate the brief to force a preset.
  if (preset && !pageArt && !brandKit?.length && !reference?.length &&
      (!asset || asset.startsWith('icon:')) &&
      title.length <= 19 && eyebrow.length <= 23 && subtitle.length <= 38 &&
      price.length <= 10 && cta.length <= 16 &&
      typeof composePoster === 'function' && typeof lukisKnowledge !== 'undefined') {
    const key = preset.slice(6).toLowerCase();
    const tuning = lukisKnowledge?.styles?.[key]?.tuning;
    if (tuning) {
      const fallback = {
        city: 'buildings-fill', games: 'game-controller-fill',
        website: 'browser-fill', app: 'device-mobile-fill',
      }[graphic];
      const icon = subjectArt?.kind === 'icon' ? subjectArt.text : mark?.text || fallback;
      const copy = { title, eyebrow, subtitle, price, cta };
      if (icon && Object.hasOwn(SYMBOLS, icon)) copy.symbol = icon;
      const scene = composePoster(copy, { sku, lang, size }, key, tuning);
      if (!overflow(scene)) {
        directions[0] = {
          name: preset,
          description: 'Editable poster using the shared Lukis design settings.',
          scene,
        };
      }
    }
  }
  if (!preset && !brandKit?.length && !pageArt && !reference?.length &&
      !asset && kind === 'product' && directions[0]?.name === 'Playful') {
    const candidate = structuredClone(directions[0].scene);
    if (applyProductLesson({ title, kind }, candidate, lukisProducts) && !overflow(candidate)) {
      directions[0].scene = candidate;
    }
  }
  for (const { scene } of directions) {
    if (overflow(scene)) throw Error('Shorten the brief so the text fits the chosen format.');
  }
  return directions;
}
