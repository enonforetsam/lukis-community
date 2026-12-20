// Build a fresh, editable page. Source artwork, bindings and hidden layers are never inherited.
// Dimensions below use a 1080-unit design field. Only its vertical rhythm stretches for tall media.
function composePoster(brief, blankScene, style, tuning = {}) {
  const { sku, lang, size } = blankScene;
  const height = { square: 1080, portrait: 1350, story: 1920 }[size];
  if (!height) throw Error('Unknown poster format.');
  if (!brief || typeof brief.title !== 'string' || !brief.title.trim()) throw Error('A headline is required.');
  const alt = tuning.layout === 1;
  const type = tuning.type === 1;
  const air = tuning.space === 1;
  const strong = tuning.hierarchy === 1;
  const palettes = {
    swiss: [
      ['#FFFFFF', '#131515', '#E5261E', '#C9D0CF'],
      ['#FFE931', '#131313', '#213EA2', '#FFFFFF'],
    ],
    editorial: [
      ['#F8F3E7', '#18382D', '#D95932', '#EAD8B8'],
      ['#F8ECF3', '#3B193F', '#90376F', '#F2B286'],
    ],
    gig: [
      ['#101025', '#F6FD72', '#6240E5', '#FF684A'],
      ['#240A0D', '#FFF1DA', '#E23731', '#B6FAEE'],
    ],
    playful: [
      ['#FFE458', '#232043', '#FC6243', '#FFF7DC'],
      ['#FFDDE0', '#092E37', '#00A880', '#FFEE76'],
    ],
    minimal: [
      ['#F5F5F3', '#242824', '#8F9F83', '#E3E6DE'],
      ['#102527', '#FCF5EA', '#E2A77B', '#274143'],
    ],
    deco: [
      ['#092F33', '#FFE2A5', '#AA6E36', '#125657'],
      ['#311527', '#FFDABC', '#D28F68', '#642744'],
    ],
  };
  if (!Object.hasOwn(palettes, style)) throw Error('Unknown design style.');
  const [paper, ink, spot, tint] = palettes[style][tuning.colour === 1 ? 1 : 0];
  const layers = [];
  const start = size === 'story' ? 240 : 0;
  const scale = (size === 'story' ? 1360 : height) / 1080;
  const y = u => start + Math.round(u * scale);
  const width = m => 1080 - 2 * m;
  const margin = air ? 88 : 56;
  function add(kind, x, top, w, h, fill, fields = {}) {
    layers.push({
      kind, x, y: top, w, h, fill, font: 'sans', px: 0, align: 'center',
      text: '', hidden: false, ...fields, id: 'compose-' + style + '-' + layers.length,
    });
  }
  function rect(x, top, w, h, fill = ink) {
    add('rect', x, y(top), w, y(top + h) - y(top), fill);
  }
  function stripes(x, top, w, h, pitch, count, fill) {
    // On the alternate story layout, rounding both edges separately produces
    // two different bar heights. Keep the established geometry elsewhere.
    for (let i = 0; i < count; i++) {
      if (alt && size === 'story')
        add('rect', x, y(top) + i * Math.round(pitch * scale), w, Math.round(h * scale), fill);
      else rect(x, top + i * pitch, w, h, fill);
    }
  }
  function disc(x, cy, r, fill) {
    add('ellipse', x - r, y(cy) - r, 2 * r, 2 * r, fill);
  }
  function subject(x, cy, side, fill, fallback = 'spark') {
    const key = brief.symbol;
    add(key ? 'icon' : 'motif', x - side / 2, y(cy) - side / 2, side, side, fill,
      { text: key || fallback });
  }
  function words(role, x, top, w, h, px, font, weight, align = 'center', fill = ink) {
    const value = brief[role];
    if (!value) return;
    // Lukis fits glyph outlines within the box and retains the original copy.
    add('text', x, y(top), w, y(top + h) - y(top), fill, {
      text: value, role, font, weight, align, px: Math.round(px * (1 + (scale - 1) * 0.55)),
    });
  }
  function footer(m, top, h, fg, face, weight, right = false) {
    const pair = brief.price && brief.cta;
    const gap = air ? 44 : 24;
    const half = (width(m) - gap) / 2;
    const w = pair ? half : width(m);
    const leftX = m, rightX = 1080 - m - w;
    words('price', right ? rightX : leftX, top, w, h, strong ? 70 : 96, face, weight,
      pair ? (right ? 'right' : 'left') : 'center', fg);
    words('cta', right ? leftX : rightX, top, w, h, strong ? 48 : 54, 'sans', 700,
      pair ? (right ? 'left' : 'right') : 'center', fg);
  }
  function swiss() {
    // Four columns share one gutter. The dense type block and the optical target trade places.
    const m = margin, g = air ? 36 : 24, col = (width(m) - 3 * g) / 4;
    const band = alt ? 122 : 435;
    const title = alt ? 612 : 112;
    const subtitle = alt ? 824 : 331;
    const x = alt ? m : m + col + g;
    const w = 3 * col + 2 * g;
    rect(m, 26, width(m), 10);
    rect(1080 - m - col, 54, col, 43, spot);
    words('eyebrow', m, 44, w, 62, 42, type ? 'mono' : 'sans', 750, 'left');
    words('title', m, title, width(m), 203, strong ? 220 : 151,
      type ? 'condensed' : 'sans', type ? 400 : 900, 'left');
    words('subtitle', m, subtitle, width(m), 68, 48, 'sans', 600, 'left');
    rect(x, band, w, 446, spot);
    const rail = alt ? 1080 - m - col : m;
    stripes(rail, band, col, 38, 68, 7, ink);
    const cx = x + w / 2, cy = band + 223, r = Math.min(214, 190 * scale);
    disc(cx, cy, r, ink);
    disc(cx, cy, r - 22, '#FFFFFF');
    subject(cx, cy, Math.round(r * 1.34), ink);
    rect(m, 925, width(m), 6);
    footer(m, 943, 108, ink, type ? 'condensed' : 'sans', 800);
  }
  function editorial() {
    // A masthead, a framed still life and a small colophon on a common optical axis.
    const m = air ? 108 : 68;
    const band = alt ? 121 : 348, title = alt ? 605 : 107;
    rect(m, 33, width(m), 3);
    words('eyebrow', m, 42, width(m), 58, 40, type ? 'sans' : 'mono', 600);
    rect(m, band, width(m), 447, tint);
    const x = alt ? 480 : 600, cy = band + 224;
    const r = Math.min(215 * scale, 255);
    disc(x, cy, r, spot);
    const offset = alt ? 68 : -68;
    disc(x + offset, cy, r * 0.86, ink);
    subject(x + offset, cy, Math.floor(1.22 * r), paper);
    for (const [xx, yy, s] of [[m + 64, band + 65, 52], [1016 - m, band + 382, 39]]) {
      add('motif', xx - s / 2, y(yy) - s / 2, s, s, ink, { text: 'spark' });
    }
    words('title', m - 10, title, width(m - 10), 211, strong ? 191 : 143,
      type ? 'sans' : 'serif', type ? 750 : 600);
    words('subtitle', m, 843, width(m), 76, 47, type ? 'serif' : 'sans', 500);
    rect(m, 940, width(m), 3);
    footer(m, 950, 100, ink, type ? 'sans' : 'serif', 650);
  }
  function gig() {
    // A high-contrast concert bill. A central disc interrupts a field of parallel sound waves.
    const m = margin, title = alt ? 612 : 112, band = alt ? 120 : 353;
    if (start) {
      for (let i = 0; i < 5; i++) add('rect', 0, 28 + i * 40, 1080, 14, spot);
      add('rect', 0, 1600, 1080, 320, ink);
    }
    words('eyebrow', m, 33, width(m) - 194, 62, 42, 'mono', 750, 'left');
    for (let i = 0; i < 3; i++) disc(1062 - m - i * 55, 64, 17, i === 2 ? tint : ink);
    rect(0, band, 1080, 448, spot);
    stripes(0, band + 20, 1080, 14, 56, 8, paper);
    const r = Math.min(242 * scale, 283);
    const cx = alt ? 432 : 596, cy = band + 224;
    disc(cx, cy, r, ink);
    disc(cx, cy, r - 9, paper);
    for (const n of [20, 39, 58]) {
      disc(cx, cy, r - n, spot);
      disc(cx, cy, r - n - 5, paper);
    }
    disc(cx, cy, r - 77, tint);
    subject(cx, cy, Math.round((r - 77) * 1.54), paper);
    words('title', m, title, width(m), 202, strong ? 225 : 164,
      type ? 'poster' : 'condensed', 400, alt ? 'left' : 'center');
    words('subtitle', m, 845, width(m), 75, 52, 'sans', 700);
    rect(0, 942, 1080, 138, ink);
    footer(m, 951, 116, paper, type ? 'poster' : 'condensed', 400, alt);
  }
  function playful() {
    // A scalloped paper seal and opposing registration marks cut into a two-tone print.
    const m = margin, cy = alt ? 331 : 562, cx = alt ? 465 : 540;
    const r = Math.min(174 * scale, 206);
    const edge = Math.round(r * 0.32);
    const title = alt ? 565 : 111;
    if (start) {
      add('rect', 0, 0, 1080, 174, spot);
      add('rect', 0, 1640, 1080, 280, spot);
    }
    words('eyebrow', m + 74, 34, width(m + 74), 64, 42, 'sans', 800);
    disc(m + 22, 66, 20, ink);
    disc(1058 - m, 66, 20, ink);
    for (let i = 0; i < 12; i++) {
      const a = i * Math.PI / 6;
      disc(cx + Math.round(r * Math.cos(a)), cy + Math.round(r * Math.sin(a) / scale), edge, spot);
    }
    disc(cx, cy, r, spot);
    disc(cx, cy, r * 0.94, ink);
    disc(cx, cy, r * 0.88, tint);
    subject(cx, cy, Math.round(1.3 * r), ink);
    for (const [x, dy, w] of [[m + 56, -58, 96],[885, 114, 68],[931, -98, 112],[m + 108, 103, 46]]) {
      add('motif', x - w / 2, y(cy + dy) - w / 2, w, w, ink, { text: 'spark' });
    }
    words('title', m, title, width(m), 183, strong ? 189 : 139, type ? 'sans' : 'poster', 850);
    words('subtitle', m, 813, width(m), 77, 50, 'sans', 650);
    rect(m, 906, width(m), 5);
    footer(m, 917, 103, ink, type ? 'sans' : 'poster', 850);
    for (let i = 0; i < 20; i++) rect(i * 54, 1032 + (i % 2) * 24, 54, 24);
  }
  function minimal() {
    // Put the visual weight at one end of a deliberately open field.
    const m = air ? 120 : 76, cx = alt ? 714 : 358, cy = alt ? 561 : 354;
    const align = alt ? 'right' : 'left', r = Math.min(194 * scale, 224);
    const top = alt ? 120 : 605;
    words('eyebrow', m, 35, width(m), 62, 40, type ? 'sans' : 'mono', 500, align);
    rect(m, 111, width(m), 2);
    disc(cx, cy, r, tint);
    disc(cx, cy, r - 12, paper);
    disc(cx, cy, r - 32, tint);
    subject(cx, cy, Math.round(1.15 * r), ink);
    disc(1080 - cx, cy, 47, spot);
    rect(alt ? 416 : 612, cy - 2, 52, 4, ink);
    words('title', m, top, width(m), 160, strong ? 152 : 103, type ? 'serif' : 'sans', 550, align);
    words('subtitle', m, 800, width(m), 76, 45, 'sans', 450, align);
    rect(m, 940, width(m), 2);
    footer(m, 956, 86, ink, 'sans', 550, alt);
  }
  function deco() {
    // Double filet, stepped fan and a sun medallion on the centre axis.
    const m = air ? 104 : 74, title = alt ? 550 : 128, cy = alt ? 337 : 548;
    for (const [x, h] of [[24, 6], [40, 3]]) {
      add('rect', x, x, width(x), h, ink);
      add('rect', x, height - x - h, width(x), h, ink);
      add('rect', x, x, h, height - 2 * x, ink);
      add('rect', 1080 - x - h, x, h, height - 2 * x, ink);
    }
    words('eyebrow', m, 59, width(m), 56, 39, 'mono', 600);
    for (let i = 0; i < 7; i++) {
      const h = 102 + 43 * i;
      for (const x of [m + i * 46, 1080 - m - 34 - i * 46]) {
        rect(x, cy - h / 2, 34, h, i % 2 === 0 ? spot : tint);
      }
    }
    const r = Math.min(208 * scale, 244);
    disc(540, cy, r, ink);
    disc(540, cy, r - 8, paper);
    disc(540, cy, r - 20, ink);
    subject(540, cy, Math.round(r * 1.28), paper);
    words('title', m, title, width(m), 182, strong ? 165 : 128, type ? 'condensed' : 'serif', 700);
    words('subtitle', m, 772, width(m), 78, 46, type ? 'serif' : 'sans', 550);
    rect(m, 886, 451 - m, 3);
    rect(629, 886, 451 - m, 3);
    add('motif', 515, y(887) - 25, 50, 50, ink, { text: 'spark' });
    footer(m, 918, 96, ink, type ? 'condensed' : 'serif', 650);
  }
  ({ swiss, editorial, gig, playful, minimal, deco })[style]();
  return {
    version: 1, sku, lang, size, name: brief.title,
    price: /^(?:RM\s*)?(\d{1,6}\.\d{2})$/i.exec(brief.price || '')?.[1] || '0.00',
    cta: brief.cta || '', bg: paper, accent: spot, template: 'blank', layers,
  };
}
