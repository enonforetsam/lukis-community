// Original editable layouts. Dimensions use a 1080 × 1350 design grid.
// Scale vertical intervals for each format. Type stays live, and illustrations
// retain their aspect ratio. The renderer fits long campaign strings on import.
const TEMPLATES = (() => {
  const presets = [];

  function template(id, name, category, bg, accent, compose, linked = false, nameMs) {
    presets.push({
      id,
      name,
      nameMs,
      category,
      bg,
      linked,
      build(source) {
        const scene = { ...source, bg, accent, layers: [] };
        // Bilingual layouts supply final coordinates. Legacy recipes use a portrait grid.
        const k = nameMs ? 1 : { square: 1080, portrait: 1350, story: 1920 }[scene.size] / 1350;
        const productArt = source.layers.find((a) => a.id === 'art')?.text || 'cup';

        function place(kind, fill, x, y, width, height, extra = {}) {
          const layer = {
            id: 'piece-' + scene.layers.length,
            kind,
            fill,
            x,
            y,
            w: width,
            h: height,
            text: '',
            hidden: false,
            px: 0,
            align: 'center',
            font: 'sans',
            ...extra,
          };
          scene.layers.push(layer);
          return layer;
        }

        // Page frames follow the available height. Inside an illustration
        // scale offsets and sizes together about the same anchor, including
        // rotated parts. Keep the original layer order and editable objects.
        function graphics(cx = 0, cy = 0, maxScale, tx = cx, ty = cy * k) {
          const sx = maxScale === undefined ? 1 : nameMs ? maxScale : Math.min(k, maxScale);
          const sy = maxScale === undefined ? k : sx;
          function frame(kind, fill, x, y, width, height, options) {
            return place(
              kind, fill,
              tx + (x - cx) * sx, ty + (y - cy) * sy,
              width * sx, height * sy, options,
            );
          }
          function rect(fill, x, y, width, height, options) {
            return frame('rect', fill, x, y, width, height, options);
          }
          function oval(fill, x, y, width, height, options) {
            return frame('ellipse', fill, x - width / 2, y - height / 2, width, height, options);
          }
          function motif(text, fill, x, y, width, height, options) {
            return frame('motif', fill, x - width / 2, y - height / 2, width, height, {
              text,
              ...options,
            });
          }
          function disc(fill, x, y, d, options) {
            const size = d * Math.min(sx, sy);
            return oval(fill, x, y, size / sx, size / sy, options);
          }
          function star(fill, x, y, d, angle = 0) {
            const size = d * Math.min(sx, sy);
            return motif('spark', fill, x, y, size / sx, size / sy, { rotation: angle });
          }
          return { rect, oval, disc, motif, star };
        }
        function line(text, font, px, fill, x, y, width, height, options = {}) {
          return place('text', fill, x, y * k, width, height * k, {
            text,
            font,
            px: Math.round(px * Math.min(1.22, k)),
            ...options,
          });
        }
        function art(fill, cx, cy, width) {
          const d = width * Math.min(1.12, k);
          return place('art', fill, cx - d / 2, cy * k - d * 0.35, d, d * 0.7, {
            text: productArt,
            id: 'art',
          });
        }
        // All three campaign text bindings use the same ids as make_scene.
        const product = {
          name: scene.name,
          price: 'RM ' + scene.price,
          cta: scene.cta,
          lang: source.lang,
        };
        compose({ ...graphics(), graphics, line, art, product, bg, accent, k, scene });
        return scene;
      },
    });
  }

  template(
    'stereo',
    'Stereo Nights',
    'Events',
    '#2335CC',
    '#FF742E',
    ({ rect, disc, line, star, bg, accent, k }) => {
      const cream = '#FFF5DA';
      line('OPEN AIR', 'mono', 30, cream, 55, 40, 340, 45, { align: 'left', tracking: 3 });
      line('VOL. 06', 'mono', 30, cream, 685, 40, 340, 45, { align: 'right', tracking: 3 });
      star(cream, 540, 64, 58);
      line('STEREO', 'condensed', 357, cream, 43, 112, 994, 278);
      disc(accent, 540, 655, 508 * Math.max(1, k));
      // The horizon cuts the lower half into increasingly narrow bars.
      [5, 9, 14, 18, 23, 28, 33, 38].forEach((h, i) => rect(bg, 165, 628 + i * 37, 750, h));
      star(cream, 134, 550, 131);
      star(cream, 954, 679, 114);
      star(cream, 842, 469, 61);
      line('NIGHTS', 'condensed', 350, cream, 46, 913, 988, 276);
      rect(cream, 56, 1224, 968, 4);
      line('18 JUL    /    8 PM', 'sans', 35, cream, 55, 1250, 490, 54, { align: 'left', weight: 760 });
      line('REX ROOFTOP, KL', 'sans', 35, cream, 556, 1250, 470, 54, { align: 'right', weight: 760 });
    },
  );

  template(
    'flower-market',
    'Flower Market',
    'Social',
    '#FFDADC',
    '#EF4C2F',
    ({ rect: rule, graphics, line, accent }) => {
      const { rect, oval, disc, motif } = graphics(540, 844, 1.1);
      const green = '#163F30',
        sunny = '#FFB831',
        paper = '#FFF4CC';
      line('PETALING STREET', 'sans', 29, green, 56, 44, 968, 49, { weight: 740, tracking: 7 });
      line('Flower', 'serif', 231, green, 75, 101, 930, 205, { weight: 680 });
      line('Market', 'serif', 217, green, 77, 298, 926, 198, { italic: true, weight: 520 });

      // Three cut-paper blooms and a tapered pair of leaves.
      rect(green, 530, 696, 19, 468);
      rect(green, 381, 810, 16, 368, { rotation: -36 });
      rect(green, 693, 791, 16, 391, { rotation: 33 });
      oval(green, 383, 1093, 301, 98, { rotation: 26 });
      oval(green, 690, 1084, 308, 111, { rotation: -31 });
      for (const [x, y, d, petal, centre, tilt] of [
        [258, 801, 315, sunny, green, 11],
        [839, 780, 305, paper, accent, -18],
        [536, 704, 417, accent, sunny, 7],
      ]) {
        motif('flower', petal, x, y, d, d, { rotation: tilt });
        disc(centre, x, y, d * 0.31);
      }
      rule(green, 60, 1203, 960, 3);
      line('EVERY SUNDAY', 'sans', 35, green, 60, 1238, 503, 54, { align: 'left', weight: 750 });
      line('8 AM TO 2 PM', 'sans', 35, green, 580, 1238, 440, 54, { align: 'right', weight: 750 });
    },
  );

  presets.push({
    id: 'kopi',
    name: 'Kopi Club',
    category: 'Food',
    bg: '#FFD35C',
    linked: true,
    build: (source) => ({ ...source, layers: source.layers.map((a) => ({ ...a })) }),
  });

  template(
    'form',
    'Form Study',
    'Brand',
    '#F5EFDE',
    '#EB4926',
    ({ rect: rule, graphics, line, bg, accent }) => {
      const { rect, oval, motif } = graphics(540, 745, 1);
      const ink = '#181815',
        blue = '#224AAA',
        yellow = '#F7B916';
      line('Form', 'sans', 234, ink, 56, 38, 610, 202, { weight: 930, align: 'left', tracking: -7 });
      line('02', 'sans', 222, ink, 720, 40, 306, 198, { weight: 400, align: 'right' });
      rule(ink, 60, 259, 960, 5);
      // A nine-tile construction. Move any component to break the repeat.
      const full = (x, y, fill) => rect(fill, x, y, 320, 300);
      const ball = (x, y, fill, d = 1) => oval(fill, x + 160, y + 150, 320 * d, 300 * d);
      full(60, 295, blue);
      ball(60, 295, yellow);
      full(380, 295, accent);
      rect(ink, 380, 295, 160, 300);
      motif('arch', ink, 860, 445, 320, 300);
      full(60, 595, ink);
      for (let i = 0; i < 4; i++) rect(bg, 60 + i * 80, 595, 39, 300);
      ball(380, 595, blue);
      ball(380, 595, bg, 0.47);
      full(700, 595, yellow);
      ball(700, 595, accent);
      full(60, 895, yellow);
      rect(blue, 60, 1045, 320, 150);
      motif('arch', accent, 540, 1045, 320, 300);
      full(700, 895, ink);
      ball(700, 895, bg);
      ball(700, 895, ink, 0.65);
      line('STUDIES IN COLOUR', 'mono', 31, ink, 60, 1232, 638, 63, { align: 'left', tracking: 3 });
      line('EXHIBITION', 'mono', 31, ink, 703, 1232, 317, 63, { align: 'right', weight: 700 });
    },
  );

  template(
    'nusa',
    'Nusa Atelier',
    'Brand',
    '#48242C',
    '#EFB993',
    ({ rect, graphics, line, bg, accent }) => {
      const { oval, motif, star } = graphics(540, 736, 1.07);
      const sand = '#FFE8C8';
      line('NUSA', 'serif', 303, sand, 66, 44, 948, 235, { weight: 430, tracking: 7 });
      line('A T E L I E R', 'sans', 33, sand, 60, 300, 960, 50, { weight: 470, tracking: 9 });
      for (let i = 0; i < 8; i++) {
        const left = 393 + 42 * i;
        motif('arch', i % 2 ? bg : accent, 540, (left + 1080) / 2, 676 - 76 * i, 1080 - left);
      }
      oval(accent, 540, 873, 83, 85);
      star(sand, 143, 725, 85);
      star(sand, 936, 725, 85);
      line('The linen collection', 'serif', 81, sand, 70, 1119, 940, 105, {
        italic: true,
        weight: 480,
      });
      rect(accent, 91, 1254, 243, 2);
      rect(accent, 746, 1254, 243, 2);
      line('KUALA LUMPUR', 'sans', 28, sand, 343, 1230, 394, 51, { tracking: 4, weight: 540 });
    },
  );

  template(
    'tidal',
    'Moon Pool',
    'Events',
    '#081F36',
    '#65D0E5',
    ({ graphics, line, star, bg, accent }) => {
      const { disc } = graphics(540, 341, 1.32);
      const { motif } = graphics(540, 736, 1);
      const moon = '#FFE5AF';
      line('NIGHT SWIM', 'mono', 31, accent, 60, 48, 440, 52, { align: 'left', tracking: 3 });
      line('24 AUGUST', 'mono', 31, accent, 593, 48, 427, 52, { align: 'right', tracking: 3 });
      disc(moon, 540, 341, 417);
      disc(bg, 462, 295, 372);
      for (const [x, y, d] of [
        [172, 368, 79],
        [884, 276, 43],
        [836, 429, 80],
        [410, 322, 42],
        [524, 217, 32],
        [304, 198, 35],
      ]) {
        star(moon, x, y, d);
      }
      for (let i = 0; i < 6; i++) {
        motif('wave', i === 1 ? moon : accent, 540, 606 + 52 * i, 963, 68, { opacity: 100 - 9 * i });
      }
      line('Moon Pool', 'serif', 206, moon, 40, 929, 1000, 205, { weight: 480 });
      line('SATURDAY   /   9 PM   /   BANGSAR', 'sans', 33, accent, 45, 1203, 990, 60, {
        weight: 600,
        tracking: 4,
      });
    },
  );

  template(
    'paper',
    'Cut & Fold',
    'Events',
    '#FBD049',
    '#E8412B',
    ({ rect: rule, graphics, line, accent }) => {
      const { rect, oval, motif } = graphics(540, 647, 1.18);
      const ink = '#1E1C21',
        paper = '#FFF9E9',
        blue = '#1B4BBB';
      line('PAPER WORKSHOP', 'sans', 31, ink, 58, 42, 700, 48, { align: 'left', tracking: 4 });
      line('22 MAR', 'sans', 31, ink, 781, 42, 241, 48, { align: 'right', tracking: 4 });
      line('CUT', 'condensed', 328, ink, 53, 119, 665, 275, { align: 'left' });
      line('&', 'serif', 301, '#AA2716', 722, 114, 302, 276, { italic: true, weight: 800 });
      // Tilted stock, a perforated spine and screen-printed overprints.
      rect(blue, 189, 440, 484, 398, { rotation: -9 });
      rect(accent, 461, 432, 421, 393, { rotation: 14 });
      rect(paper, 331, 478, 429, 373, { rotation: -4 });
      for (let j = 0; j < 7; j++) oval(ink, 365 + j * 52, 520 - j * 3.6, 23, 23);
      motif('burst', accent, 476, 681, 216, 230);
      motif('flower', blue, 613, 700, 209, 217);
      oval(ink, 613, 700, 61, 60);
      line('FOLD', 'condensed', 385, ink, 52, 892, 976, 291);
      rule(ink, 59, 1211, 962, 5);
      line('BOOKBINDING STUDIO', 'sans', 36, ink, 58, 1242, 703, 57, { align: 'left' });
      line('10 AM', 'sans', 36, ink, 772, 1242, 250, 57, { align: 'right' });
    },
  );

  template(
    'roast',
    'Morning Roast',
    'Food',
    '#F7F1DB',
    '#DB3525',
    ({ rect, graphics, line, art, product: p, accent }) => {
      const { oval } = graphics(540, 529, 1.12);
      const ink = '#252422';
      line('KISSATEN', 'mono', 37, ink, 60, 56, 530, 58, { align: 'left', tracking: 8, weight: 800 });
      line('07:00 - 16:00', 'mono', 29, ink, 608, 58, 411, 52, { align: 'right' });
      rect(ink, 60, 137, 960, 3);
      oval(accent, 546, 486, 610, 606);
      art(ink, 537, 529, 806);
      for (let i = 0; i < 3; i++) {
        rect(ink, 59, 798 + i * 15, 963, 5);
      }
      line(p.name, 'serif', 163, ink, 57, 873, 966, 217, { id: 'title', weight: 630, align: 'left' });
      rect(ink, 60, 1129, 960, 3);
      line(p.price, 'sans', 94, '#B32D1C', 58, 1160, 506, 126, {
        id: 'price',
        align: 'left',
        weight: 850,
      });
      line(p.cta, 'sans', 51, ink, 584, 1160, 438, 126, { id: 'cta', align: 'right', weight: 650 });
    },
    true,
  );

  template('stride', 'Stride Club', 'Social', '#D3FF3F', '#FF5B21', ({ rect, graphics, line, bg, accent }) => {
    const { rect: stripe } = graphics(240, 822, 1.1);
    const ink = '#172220';
    line('STRIDE', 'condensed', 355, ink, 47, 48, 986, 307, { italic: true });
    rect(ink, 55, 393, 966, 6);
    line('KL RUN CLUB', 'sans', 35, ink, 56, 416, 568, 51, { align: 'left', weight: 930, tracking: 4 });
    line('06:30 AM', 'sans', 35, ink, 633, 416, 392, 51, { align: 'right', weight: 930, tracking: 4 });
    rect(ink, 0, 503, 1080, 646);
    // Speed trail. Every stripe stays inside the black centre band.
    for (let i = 0; i < 7; i++) stripe(accent, 95 + i * 44, 574, 11 + i * 3, 497, { rotation: 11 });
    line('5K', 'condensed', 582, bg, 414, 561, 617, 517, { italic: true });
    line('ALL PACES WELCOME', 'sans', 48, ink, 57, 1195, 968, 103, { align: 'left', weight: 920 });
  });

  template(
    'counter',
    'Small Batch',
    'Food',
    '#173D32',
    '#F6AB3B',
    ({ rect, line, motif, art, accent, product: p, bg }) => {
      const paper = '#FFF1CD';
      motif('arch', paper, 540, 658, 953, 1115);
      rect(paper, 63.5, 1012, 953, 229);
      line('SMALL BATCH', 'sans', 44, bg, 212, 188, 656, 71, { tracking: 8, weight: 900 });
      art('#272018', 539, 507, 675);
      line(p.name, 'poster', 154, bg, 112, 756, 856, 211, { id: 'title' });
      rect(bg, 117, 1002, 846, 4);
      line(p.price, 'sans', 78, bg, 112, 1048, 470, 140, { id: 'price', align: 'left' });
      line(p.cta, 'sans', 48, bg, 577, 1048, 386, 140, { id: 'cta', align: 'right', weight: 700 });
      rect(accent, 64, 1240, 952, 21);
    },
    true,
  );

  template(
    'orbit',
    'Orbit Radio',
    'Brand',
    '#E9E5FC',
    '#592BE4',
    ({ rect, graphics, line, bg, accent }) => {
      const { oval, disc } = graphics(540, 788, 1.1);
      const ink = '#18162B';
      line('ORBIT', 'sans', 311, ink, 54, 31, 972, 244, { weight: 970, tracking: -7 });
      rect(ink, 60, 295, 960, 4);
      line('INDEPENDENT RADIO', 'mono', 30, ink, 60, 317, 659, 46, { align: 'left', tracking: 2 });
      line('101.7 FM', 'mono', 30, ink, 720, 317, 300, 46, { align: 'right' });
      // A contour plot built from offset elliptical paper cutouts.
      for (let i = 0; i < 12; i++) {
        const d = i * 41;
        oval(accent, 540, 788, 927 - d, 593 - d, { rotation: -27 });
        oval(bg, 540, 788, 901 - d, 567 - d, { rotation: -27 });
      }
      disc('#FF512E', 536, 788, 171);
      rect(ink, 60, 1197, 960, 4);
      line('LIVE FROM KL', 'mono', 32, ink, 60, 1228, 515, 75, { align: 'left', tracking: 2 });
      line('MON - FRI', 'mono', 32, ink, 598, 1228, 424, 75, { align: 'right' });
    },
  );

  template(
    'vows',
    'Garden Vows',
    'Social',
    '#FFF3E2',
    '#5B743D',
    ({ rect, graphics, line, accent }) => {
      const ink = '#364524',
        coral = '#CC593A',
        butter = '#FFBA48';
      // Hand-set botanical corners around a central invitation.
      for (const side of [-1, 1]) {
        const x = side < 0 ? 155 : 925;
        const y = side < 0 ? 155 : 1195;
        const { oval, disc, motif } = graphics(x, y, 1.1);
        oval(accent, x + side * 53, y - side * 134, 60, 172, { rotation: 19 });
        oval(accent, x - side * 130, y + side * 57, 181, 59, { rotation: -21 });
        motif('flower', coral, x, y, 185, 185, { rotation: side * 13 });
        disc(butter, x, y, 55);
      }
      line('SAVE THE DATE', 'sans', 30, ink, 220, 193, 640, 71, { tracking: 8, weight: 620 });
      line('Nadia', 'serif', 201, ink, 116, 313, 848, 213, { weight: 450 });
      line('&', 'serif', 140, '#B2402B', 393, 554, 294, 138, { weight: 480, italic: true });
      line('Adam', 'serif', 206, ink, 107, 713, 866, 205, { weight: 450 });
      rect(accent, 407, 963, 266, 2);
      line('26 JUNE 2027', 'sans', 44, ink, 193, 1006, 694, 73, { tracking: 6, weight: 600 });
      line('Taman Tun, Kuala Lumpur', 'serif', 40, ink, 185, 1092, 710, 72, {
        italic: true,
        weight: 500,
      });
    },
  );
  const swatches = {
    pandan: 'FDFAE0 133830 087455 C4EDA8',
    cherry: 'FFF4DB 511B18 DD391B FFC9C2',
    berry: 'FFEFEB 530F2C BD1541 FFA5C8',
    ocean: 'F5F7DC 12284B 174BBA A1E0F6',
    plum: 'FFF5E8 351753 6334BF DBCAFF',
    kaya: 'FFE49A 16382E F05B29 269572',
    sorbet: 'FF92C5 410B26 FF5A19 FFDA47',
    volt: 'CDFF24 1532DB D6D0FF FF87BB',
    selat: 'AFDFFF 132759 275CF0 FF6546',
    orkid: 'E9D5FF 361654 8442D7 F85B91',
    limau: 'D6F79C 102F33 048667 FF6C32',
    bandung: 'FFD4E2 521931 E62962 FF932F',
    ember: 'FF4694 150F13 FF692D FFCD70',
    toast: 'FFF4D8 482315 B86120 F6BD60',
  };
  const categories = { food: 'Food', festive: 'Social', events: 'Events', shop: 'Shop', trade: 'Services', notice: 'Notices' };

  function local(id, name, nameMs, family, palette, draw) {
    const [paper, ink, accent, spot] = swatches[palette].split(' ').map(hex => '#' + hex);
    template(id, name, categories[family], paper, accent, ({ product, graphics, line, scene, ...page }) => {
      const ms = product.lang === 'ms';
      function t(copy, font, px, fill, x, cy, w, align = 'center') {
        const [en, bm = en] = copy.split('|');
        const h = px * 1.06;
        line(ms ? bm : en, font, px, fill, x, cy - h / 2, w, h, { align });
      }
      const square = scene.size === 'square', story = scene.size === 'story';
      const art = (x, y, tx = x, ty = y, scale = 1) => graphics(x, y, scale, tx, ty);
      draw({ ...page, ms, square, story, paper, ink, accent, spot, t, art });
      // A full sheet is stock, not a selectable rectangle hiding the page colour.
      const first = scene.layers[0];
      const height = { square: 1080, portrait: 1350, story: 1920 }[scene.size];
      if (first.kind === 'rect' && first.w === 1080 && first.y === 0 && first.h === height) {
        scene.bg = scene.layers.shift().fill;
      }
      const roles = { [paper]: 'paper', [ink]: 'ink', [accent]: 'accent', [spot]: 'spot' };
      if (palette === 'volt' || palette === 'kaya') {
        roles[accent] = 'spot';
        roles[spot] = 'accent';
      }
      scene.stockRole = roles[scene.bg];
      for (const l of scene.layers) l.paletteRole = roles[l.fill];
    }, false, nameMs);
  }
  local('kedai-daun-menu', 'Kedai makan menu board', 'Papan menu kedai makan', 'food', 'pandan', ({ square, story, paper, ink, accent, spot, t, rect, art }) => {
    rect(ink, 0, 0, 1080, square ? 1080 : story ? 1920 : 1350);
    const label = story ? 314 : 98;
    t('KEDAI MAKAN DAUN', 'sans', 44, spot, 72, label, 672, 'left');
    t('IPOH', 'sans', 44, spot, 760, label, 248, 'right');
    rect(spot, 72, label + 56, 936, 6);
    t('MENU', 'condensed', square ? 148 : story ? 264 : 236, paper, 72, square ? 306 : story ? 556 : 326, square ? 334 : 616, 'left');
    const g = art(0, 0, square ? 226 : 850, square ? 600 : story ? 570 : 342, square ? 0.9 : 1);
    g.rect(paper, -62, 88, 124, 22);
    g.oval(paper, 0, -6, 316, 216);
    g.rect(ink, -158, -115, 316, 108);
    g.oval(spot, 0, -14, 258, 168);
    for (const [x, y] of [[-67, -40], [-4, -66], [61, -31]]) g.oval(ink, x, y, 36, 13, { rotation: -24 });
    g.rect(paper, -138, -7, 276, 42);
    g.rect(accent, -158, -12, 316, 16);
    const start = square ? 240 : story ? 754 : 504;
    const step = square ? 146 : story ? 167 : 156;
    const left = square ? 426 : 72;
    const rows = [['Nasi ayam', '8.00'], ['Nasi goreng', '7.50'], ['Mi kari', '7.00'], ['Teh ais', '2.50']];
    rows.forEach(([item, price], i) => {
      const y = start + i * step;
      rect(i ? accent : spot, left, y, 1008 - left, 6);
      t(item, 'sans', square ? 54 : 70, paper, left, y + step / 2, square ? 330 : 594, 'left');
      t('RM ' + price, 'sans', square ? 54 : 70, spot, square ? 768 : 684, y + step / 2, square ? 240 : 324, 'right');
    });
    rect(spot, 72, start + 4 * step, 936, 6);
    t('Daily, 8 am to 4 pm|Setiap hari, 8 pagi - 4 petang', 'condensed', 70, paper, 72, square ? 940 : story ? 1540 : 1220, 936);
    for (let i = 0; i < 9; i++) rect(accent, i * 120, story ? 1740 : square ? 1056 : 1326, 60, story ? 180 : 24);
  });

  local('laksa-midday', 'Daily special: laksa', 'Laksa istimewa hari ini', 'food', 'kaya', ({ square, story, paper, ink, accent, spot, t, rect, art }) => {
    const top = story ? 418 : 172;
    rect(accent, 0, 0, 1080, top);
    t('TODAY’S SPECIAL|ISTIMEWA HARI INI', 'sans', 60, ink, 72, story ? 320 : 94, 936);
    t('LAKSA UTARA', 'condensed', story ? 170 : 152, ink, 72, square ? 300 : story ? 560 : 308, 936);
    const g = art(0, 0, square ? 314 : 540, square ? 653 : story ? 976 : 708, square ? 0.72 : story ? 1.04 : 0.98);
    g.oval(ink, 0, 198, 276, 56);
    g.oval(ink, 0, -54, 674, 548);
    g.rect(paper, -338, -330, 676, 274);
    g.oval(accent, 0, -54, 674, 206);
    g.oval(ink, 0, -50, 621, 168);
    g.oval(accent, 0, -45, 596, 144);
    for (const y of [-67, -40, -13]) {
      g.oval(paper, -54, y, 276, 28);
      g.oval(accent, -54, y, 234, 10);
    }
    g.oval(paper, 149, -66, 146, 108, { rotation: -26 });
    g.disc(accent, 146, -64, 66);
    for (const x of [-225, -174]) g.oval(spot, x, -112, 64, 127, { rotation: x === -225 ? -40 : 34 });
    for (const x of [80, 130]) g.rect(ink, x, -308, 14, 282, { rotation: 38 });
    for (const x of [-112, -56, 0]) g.rect(paper, x, -164, 13, 112);
    g.oval(spot, 0, 112, 112, 65);
    g.oval(paper, 0, 111, 70, 36);
    t('RM 6.50', 'condensed', square ? 122 : story ? 218 : 152, ink, square ? 576 : 72, square ? 624 : story ? 1360 : 1052, square ? 432 : 936);
    const foot = square ? 848 : story ? 1480 : 1162;
    rect(ink, 72, foot, 936, 8);
    t('WARUNG TELUK', 'sans', 44, ink, 72, foot + 80, 456, 'left');
    t('From 11 am|Mulai 11 pagi', 'sans', 60, ink, 552, foot + 80, 456, 'right');
    rect(accent, 0, foot + 174, 1080, square ? 58 : story ? 266 : 14);
  });

  local('pasar-manggis', 'Mangosteen market stall', 'Gerai manggis pasar tani', 'food', 'plum', ({ square, story, paper, ink, accent, spot, t, rect, disc, art, ms }) => {
    for (let i = 0; i < 9; i++) {
      const fill = i%2 ? spot : accent;
      rect(fill, i*120, 0, 120, story ? 160 : 76);
      disc(fill, i*120+60, story ? 160 : 76, 120);
    }
    t('PASAR TANI  /  BANGI', 'sans', 40, ink, 72, story ? 312 : 200, 936);
    t('Mangosteen|Manggis', 'poster', ms ? 196 : story ? 166 : 148, accent, 72, story ? 484 : 358, 936);
    const g = art(540, 764, square ? 344 : 540, square ? 670 : story ? 960 : 740, square ? 0.72 : story ? 1.16 : 1);
    g.oval(spot, 540, 928, 832, 94);
    g.disc(ink, 388, 744, 408);
    g.oval(accent, 334, 752, 246, 322, { rotation: 24 });
    g.oval(spot, 272, 744, 38, 88, { rotation: 24 });
    g.oval(ink, 330, 580, 168, 64, { rotation: -22 });
    g.oval(ink, 462, 576, 158, 66, { rotation: 22 });
    g.rect(ink, 382, 504, 36, 84, { rotation: 14 });
    g.oval(spot, 391, 590, 84, 44);
    g.disc(accent, 708, 780, 376);
    g.disc(ink, 708, 780, 328);
    for (let i = 0; i < 6; i++) {
      const a = i*Math.PI/3;
      g.oval(paper, 708+70*Math.sin(a), 780-70*Math.cos(a), 94, 144, { rotation: i*60 });
    }
    g.disc(spot, 708, 780, 46);
    t('RM 9.00 / kg', 'poster', square ? 64 : 116, ink, square ? 618 : 72, square ? 658 : story ? 1364 : 1064, square ? 414 : 936);
    rect(accent, 0, square ? 892 : story ? 1460 : 1160, 1080, square ? 188 : story ? 460 : 190);
    t('Stall 12  /  Sunday|Gerai 12  /  Ahad', 'sans', 64, paper, 72, square ? 980 : story ? 1540 : 1248, 936);
  });

  local('roti-sabtu', 'Bakery preorder', 'Tempahan awal roti', 'food', 'toast', ({ square, story, paper, ink, accent, spot, t, rect, art }) => {
    const top = story ? 300 : 100;
    t('BAKERI LIMA', 'sans', 40, ink, 72, top, 456, 'left');
    t('PREORDER|TEMPAHAN AWAL', 'sans', 40, ink, 552, top, 456, 'right');
    rect(ink, 72, top + 60, 936, 6);
    t('Milk bread|Roti susu', 'serif', story ? 176 : 152, ink, 72, top + 200, 936, 'left');
    const g = art(0, 0, square ? 768 : 540, square ? 604 : story ? 864 : 684, square ? 0.60 : story ? 1.15 : 1);
    g.oval(spot, 0, 176, 798, 76);
    // Shared crust and crumb contours give the sliced end its two shoulders.
    function slice(x, y, colour, inset) {
      g.rect(colour, x - 136 + inset, y - 80, 272 - 2 * inset, 264 - inset);
      g.oval(colour, x, y - 72, 344 - 2 * inset, 246 - 2 * inset);
    }
    slice(192, -34, ink, 0);
    g.rect(ink, -142, -226, 344, 374);
    g.rect(accent, -142, -208, 340, 334);
    slice(190, -34, accent, 18);
    for (const x of [-10, 98, 206]) g.oval(spot, x, -154, 36, 94, { rotation: 34 });
    for (const x of [-124, -210]) {
      slice(x, 0, ink, 0);
      slice(x, 0, spot, 13);
      slice(x, 0, paper, 32);
    }
    for (const [x, y, d] of [[-268,-72,28],[-151,-94,36],[-226,-26,16],[-256,72,34],[-195,112,24],[-148,26,21]])
      g.disc(spot, x, y, d);
    const y = square ? 550 : story ? 1268 : 1012;
    t('RM 14.00', 'sans', square ? 94 : 124, ink, 72, y, square ? 420 : 580, 'left');
    t('per loaf|sebuku', 'sans', 60, ink, square ? 72 : 668, square ? 680 : y + 20, 308, 'left');
    const line = square ? 802 : story ? 1384 : 1112;
    rect(ink, 72, line, 936, 6);
    t('Order by Thursday|Tempah sebelum Jumaat', 'sans', 72, ink, 72, line + 82, 936, 'left');
    t('Saturday pickup, 9 am|Ambil Sabtu, 9 pagi', 'sans', 40, ink, 72, line + 176, 936, 'left');
    rect(accent, 0, story ? 1830 : line + 226, 1080, square ? 52 : story ? 90 : 12);
  });

  local('kopi-pagi', 'Morning coffee', 'Kopi pagi', 'food', 'ocean', ({ square, story, paper, ink, accent, spot, t, rect, art }) => {
    const title = square ? 392 : story ? 510 : 262;
    const w = square ? 428 : 936;
    t('KOPI MUARA', 'sans', 42, ink, 72, square ? 188 : story ? 306 : 100, w);
    t('Kopi O', 'serif', square ? 130 : story ? 256 : 204, ink, 72, title, w);
    const g = art(0, 0, square ? 766 : 540, square ? 466 : story ? 988 : 722, square ? 0.60 : story ? 1.11 : 0.94);
    g.oval(ink, 0, 206, 810, 172);
    g.oval(spot, 0, 186, 790, 146);
    g.oval(paper, 0, 186, 706, 100);
    g.oval(accent, 210, 4, 270, 212);
    g.oval(paper, 210, 4, 188, 142);
    g.rect(ink, -178, 142, 280, 58);
    g.oval(ink, -38, -18, 502, 424);
    g.rect(paper, -296, -238, 514, 198);
    g.oval(paper, -38, -22, 460, 386);
    g.oval(accent, -38, -36, 502, 136);
    g.oval(paper, -38, -36, 472, 104);
    g.oval(ink, -38, -28, 436, 80);
    g.oval(spot, -112, -36, 152, 16);
    for (const x of [-156, -38, 80]) {
      for (const a of [0, 60, 120]) g.oval(accent, x, 88, 34, 86, { rotation: a });
      g.disc(spot, x, 88, 28);
    }
    for (const x of [-126, -40, 46]) g.oval(spot, x, -190, 24, 128, { rotation: 14 });
    t('RM 3.00', 'sans', square ? 94 : 118, accent, 72, square ? 616 : story ? 1408 : 1110, w);
    const footer = square ? 816 : story ? 1500 : 1200;
    rect(ink, 0, footer, 1080, square ? 264 : story ? 420 : 150);
    t('Daily from 7 am|Setiap hari mulai 7 pagi', 'sans', 66, paper, 72, footer + (square ? 126 : 62), 936);
    for (let i = 0; i < 9; i++) rect(accent, i * 120, 0, 60, story ? 174 : 32);
  });
  local('donut-strawberi', 'New menu item: strawberry doughnut', 'Menu baharu donat strawberi', 'food', 'sorbet', ({ square, story, paper, ink, accent, spot, t, rect, art }) => {
    rect(ink, 0, 0, 1080, square ? 416 : story ? 760 : 510);
    t('NEW ON THE MENU|MENU BAHARU', 'sans', 40, spot, 72, story ? 304 : 88, 936, 'left');
    t('Strawberry|Donat', 'poster', square ? 142 : story ? 174 : 166, paper, 72, square ? 212 : story ? 468 : 236, 936, 'left');
    t('Doughnut|Strawberi', 'poster', square ? 142 : story ? 174 : 166, paper, 72, square ? 350 : story ? 650 : 408, 936, 'left');
    const g = art(404, 822, square ? 312 : 328, square ? 666 : story ? 1104 : 822, square ? 0.73 : story ? 0.90 : 0.84);
    g.disc(ink, 416, 858, 596);
    g.disc(spot, 400, 822, 596);
    g.disc(accent, 400, 804, 544);
    for (let i = 0; i < 12; i++) {
      const a = i*Math.PI/6;
      const x = 400+196*Math.cos(a), y=804+196*Math.sin(a);
      g.rect(i%2 ? ink : spot, x-32, y-10, 64, 20, { rotation: 30*i+42 });
    }
    g.disc(ink, 400, 804, 226);
    g.disc(paper, 400, 826, 188);
    const by = square ? 678 : story ? 1270 : 790;
    const badge = art(812, 728, 824, by, 0.94);
    for (let i = 0; i < 4; i++) badge.rect(ink, 676, 592, 272, 272, { rotation: 22.5*i });
    t('RM', 'sans', 40, spot, 704, by - 66, 240);
    t('4.50', 'poster', 106, spot, 688, by + 28, 272);
    t('Try it at Donat Ria|Cuba di Donat Ria', 'sans', 64, ink, 72, square ? 984 : story ? 1550 : 1224, 936, 'left');
  });

  local('raya-anyaman', 'Raya open house', 'Rumah terbuka Raya', 'festive', 'pandan', ({ paper, ink, accent, spot, t, rect, art, square, story }) => {
    const h = square ? 1080 : story ? 1920 : 1350;
    rect(ink, 0, 0, 1080, h);
    rect(spot, 40, 40, 1000, h-80);
    rect(ink, 48, 48, 984, h-96);
    const g = art(540, 305);
    const pendants = square ? [[728, 256, 43], [824, 670, 72], [926, 398, 46]]
      : story ? [[224, 904, 60], [540, 884, 96], [856, 904, 60]]
      : [[246, 220, 44], [540, 292, 68], [834, 220, 44]];
    const top = story ? 632 : 48;
    for (const [x, y, s] of pendants) {
      g.rect(spot, x-4, top, 8, y-top);
      g.rect(spot, x-s*.56, y+s, s*.45, s*2.8, { rotation: 16 });
      g.rect(accent, x+s*.1, y+s, s*.45, s*2.3, { rotation: -16 });
      g.rect(accent, x-1.5*s, y-1.5*s, 3*s, 3*s, { rotation: 45 });
      for (const [dx, dy] of [[0, -1], [-1, 0], [0, 0], [1, 0], [0, 1]]) {
        g.rect(dx || dy ? spot : paper, x+dx*s*Math.SQRT2-s/2, y+dy*s*Math.SQRT2-s/2, s, s, { rotation: 45 });
      }
    }
    const w = square ? 552 : 936;
    const title = square ? 62 : 100;
    t('Raya Open House|Rumah Terbuka', 'serif', title, paper, 72, square ? 280 : story ? 348 : 680, w);
    t('Keluarga Aziz|Raya Keluarga Aziz', 'serif', title, spot, 72, square ? 368 : story ? 480 : 804, w);
    rect(accent, square ? 128 : story ? 144 : 216, square ? 466 : story ? 626 : 931, square ? 440 : story ? 792 : 648, 6);
    t('14 March|14 Mac', 'sans', square ? 88 : story ? 104 : 64, paper, 72, square ? 584 : story ? 1340 : 1020, w);
    t('12 noon to 5 pm|12 tengah hari – 5 petang', 'sans', story ? 50 : 40, spot, 72, square ? 696 : story ? 1456 : 1100, w);
    t('18, Jalan Melur, Shah Alam', 'sans', story ? 50 : 40, paper, 72, square ? 772 : story ? 1552 : 1200, w);
  });

  local('cny-lantern', 'CNY promotion', 'Promosi Tahun Baharu Cina', 'festive', 'berry', ({ paper, ink, accent, spot, t, rect, art, ms, square, story }) => {
    rect(accent, 0, 0, 1080, square ? 684 : story ? 1152 : 880);
    const g = square ? art(803, 0, 814, 0, .82)
      : story ? art(803, 0, 788, 0, 1.12) : art(803, 410);
    g.rect(ink, 799, 0, 8, 170);
    g.rect(ink, 726, 142, 154, 54);
    g.rect(ink, 726, 544, 154, 54);
    g.oval(ink, 803, 370, 410, 374);
    g.oval(spot, 803, 370, 390, 374);
    g.oval(accent, 803, 370, 296, 374);
    g.oval(paper, 803, 370, 272, 374);
    g.oval(accent, 803, 370, 144, 374);
    g.oval(spot, 803, 370, 118, 374);
    g.rect(ink, 799, 598, 8, 61);
    g.disc(paper, 803, 652, 48);
    for (let i = -2; i <= 2; i++) g.rect(ink, 798+i*17, 682, 10, 134-12*Math.abs(i));
    const deal = square ? 224 : story ? 228 : 220;
    const label = square || story ? 44 : 48;
    const first = square ? 256 : story ? 572 : 355;
    const second = square ? 456 : story ? 816 : 577;
    const shift = ms ? (square ? 44 : 41) : 0;
    t('CNY SPECIAL|TAHUN BAHARU CINA', 'sans', label, paper, 72, square ? 94 : story ? 316 : 124, story ? 470 : 538, 'left');
    t('20%|DISKAUN', 'condensed', ms ? 108 : deal, paper, 72, first-shift, story ? 476 : 510, 'left');
    t('OFF|20%', 'condensed', ms ? deal : 108, paper, 72, second-shift, story ? 476 : 510, 'left');
    t('KEDAI LIM', 'sans', label, paper, 72, square ? 596 : story ? 1032 : 776, 490, 'left');
    t('Pineapple tarts|Tart nanas', 'sans', story ? (ms ? 136 : 120) : 108, ink, 72, square ? 798 : story ? 1308 : 1032, 936, 'left');
    rect(ink, 72, square ? 884 : story ? 1420 : 1130, 936, 6);
    t('1–6 February|1–6 Februari', 'sans', square ? 84 : story ? 96 : 64, ink, 72, square ? 966 : story ? 1532 : 1212, 936, 'left');
  });

  local('deepavali-glow', 'Deepavali silk sale', 'Jualan sutera Deepavali', 'festive', 'orkid', ({ paper, ink, accent, spot, t, rect, art, ms, square, story }) => {
    rect(ink, 0, 0, 1080, square ? 1080 : story ? 1920 : 1350);
    const w = square ? 482 : 936;
    t('SUTERA MAYA', 'sans', story ? 48 : 40, paper, 72, square ? 268 : story ? 308 : 112, w);
    t('Deepavali', 'serif', square ? 104 : story ? 188 : 164, paper, 72, square ? 424 : story ? 488 : 274, w);
    const g = square ? art(540, 676, 790, 554, .66)
      : story ? art(540, 676, 540, 1020, 1.32) : art(540, 676);
    for (let i = -5; i <= 5; i++) {
      const a = i*Math.PI/10;
      g.oval(i%2 ? spot : accent, 540+242*Math.sin(a), 740-242*Math.cos(a), 68, 202, { rotation: i*18 });
    }
    g.disc(ink, 540, 740, 398);
    g.oval(accent, 540, 750, 480, 320);
    g.rect(ink, 298, 584, 484, 166);
    g.oval(spot, 544, 619, 102, 230, { rotation: 12 });
    g.oval(paper, 540, 663, 62, 144, { rotation: -8 });
    g.oval(paper, 540, 750, 480, 42);
    for (let i = -3; i <= 3; i++) g.disc(paper, 540+i*49, 852-i*i*5, 18);
    t('30% off silk|Diskaun sutera 30%', 'sans', story ? (ms ? 92 : 104) : 84, paper, 72, square ? 858 : story ? 1416 : 1056, 936);
    t('24–29 October|24–29 Oktober', 'sans', story ? 76 : 64, paper, 72, square ? 976 : story ? 1540 : 1192, 936);
  });

  local('merdeka-hibiscus', 'Merdeka in bloom', 'Mekar Merdeka', 'festive', 'selat', ({ paper, ink, accent, spot, t, rect, art, square, story }) => {
    const header = square ? 100 : story ? 310 : 112;
    const label = story ? 48 : 40;
    const band = square ? 756 : story ? 1240 : 932;
    t('MALAYSIA', 'sans', label, ink, 72, header, 456, 'left');
    t('NATIONAL DAY|HARI KEBANGSAAN', 'sans', label, ink, 540, header, 468, 'right');
    rect(ink, 72, square ? 152 : story ? 392 : 180, 936, 8);
    t('31', 'condensed', square ? 364 : story ? 476 : 454, ink, 72, square ? 400 : story ? 696 : 472, 430, 'left');
    t('AUGUST|OGOS', 'sans', story ? 100 : 80, ink, 72, square ? 658 : story ? 1052 : 790, 430, 'left');
    const g = square ? art(736, 542, 734, 440, .82)
      : story ? art(736, 542, 752, 774, 1.08) : art(736, 542);
    g.oval(accent, 638, 774, 308, 116, { rotation: -36 });
    g.oval(ink, 851, 783, 310, 112, { rotation: 33 });
    for (let i = 0; i < 5; i++) {
      const a = i*2*Math.PI/5;
      g.oval(spot, 736+130*Math.sin(a), 524-130*Math.cos(a), 238, 294, { rotation: i*72 });
    }
    g.disc(ink, 736, 524, 128);
    g.rect(paper, 799, 332, 14, 222, { rotation: 41 });
    for (const [x, y] of [[849, 344], [888, 358], [903, 395]]) g.disc(ink, x, y, 32);
    rect(ink, 0, band, 1080, (square ? 1080 : story ? 1920 : 1350)-band);
    t('MERDEKA!', 'condensed', story ? 244 : 212, paper, 72, square ? 916 : story ? 1436 : 1122, 936);
  });

  local('kenduri-bloom', 'Wedding invitation', 'Jemputan kenduri kahwin', 'festive', 'berry', ({ ink, accent, spot, t, art, square, story }) => {
    const g = square ? art(540, 312, 790, 580, .7)
      : story ? art(540, 312, 540, 428, 1.44) : art(540, 312);
    for (const side of [-1, 1]) {
      g.oval(ink, 540+side*107, 303, 306, 22, { rotation: -side*26 });
      g.oval(ink, 540+side*101, 267, 108, 45, { rotation: side*54 });
      g.oval(ink, 540+side*172, 310, 116, 46, { rotation: side*18 });
      g.oval(ink, 540+side*274, 212, 124, 46, { rotation: -side*48 });
      for (let i = 0; i < 5; i++) {
        const a = i*2*Math.PI/5;
        g.disc(spot, 540+side*224+49*Math.sin(a), 211-49*Math.cos(a), 82);
      }
      g.disc(accent, 540+side*224, 211, 56);
    }
    const w = square ? 470 : 936;
    const name = square ? 144 : story ? 212 : 168;
    t('WEDDING INVITATION|JEMPUTAN KAHWIN', 'sans', story ? 48 : 40, accent, 72, square ? 154 : story ? 558 : 442, w);
    t('Aina', 'serif', name, ink, 72, square ? 330 : story ? 752 : 602, w);
    t('&', 'serif', story ? 104 : 84, accent, 72, square ? 468 : story ? 948 : 763, w);
    t('Hakim', 'serif', name, ink, 72, square ? 612 : story ? 1136 : 910, w);
    t('12 July 2027|12 Julai 2027', 'sans', story ? 88 : 64, ink, 72, square ? 820 : story ? 1396 : 1128, w);
    t('Dewan Seri Melati, Bangi', 'sans', story ? 52 : 40, ink, 72, square ? 908 : story ? 1528 : 1220, square ? 504 : w);
  });

  local('thanks-parcel', 'Thank-you parcel card', 'Kad terima kasih pelanggan', 'festive', 'kaya', ({ paper, ink, accent, spot, t, rect, art, square, story }) => {
    const title = square ? 158 : story ? 300 : 240;
    const w = square ? 480 : 936;
    t('Thank|Terima', 'poster', title, ink, 72, square ? 208 : story ? 416 : 212, w, 'left');
    t('you!|kasih!', 'poster', title, ink, 72, square ? 384 : story ? 736 : 456, w, 'left');
    const g = square ? art(722, 882, 775, 524, .76)
      : story ? art(722, 882, 706, 1116, 1.03) : art(722, 882, 708, 852, 1.03);
    g.oval(ink, 636, 737, 210, 124, { rotation: 34 });
    g.oval(paper, 636, 737, 148, 62, { rotation: 34 });
    g.oval(ink, 804, 737, 210, 124, { rotation: -34 });
    g.oval(paper, 804, 737, 148, 62, { rotation: -34 });
    g.rect(spot, 468, 830, 504, 250);
    g.rect(ink, 468, 830, 504, 58);
    g.rect(accent, 432, 786, 576, 86);
    g.rect(ink, 682, 786, 76, 294);
    g.disc(ink, 720, 784, 84);
    g.disc(accent, 720, 784, 40);
    const shop = square ? 88 : story ? 104 : 84;
    t('With love,|Salam ikhlas,', 'sans', story ? 44 : 40, ink, 72, square ? 566 : story ? 1040 : 931, story ? 300 : 378, 'left');
    t('Kedai', 'poster', shop, ink, 72, square ? 658 : story ? 1164 : 1010, story ? 300 : 360, 'left');
    t('Kecil', 'poster', shop, ink, 72, square ? 760 : story ? 1288 : 1098, story ? 300 : 360, 'left');
    rect(ink, 72, square ? 864 : story ? 1432 : 1170, 936, 6);
    t('See you again!|Jumpa lagi!', 'sans', square ? 88 : story ? 104 : 64, ink, 72, square ? 960 : story ? 1536 : 1236, 936, 'left');
  });

  local('kopi-pagi-barista', 'Hiring a barista', 'Barista diperlukan', 'events', 'pandan', ({ paper, ink, accent, spot, t, rect, art, square, story }) => {
    rect(ink, 0, 0, 1080, square ? 1080 : story ? 1920 : 1350);
    t('KOPI PAGI', 'sans', 40, spot, 72, square ? 90 : story ? 286 : 104, 456, 'left');
    t('BANGSAR', 'sans', 40, spot, 552, square ? 90 : story ? 286 : 104, 456, 'right');
    rect(spot, 72, square ? 144 : story ? 342 : 156, 936, 6);
    t('Now hiring|Jawatan kosong', 'sans', square ? 60 : 64, paper, 72, square ? 228 : story ? 412 : 237, square ? 496 : 936, 'left');
    t('BARISTA', 'condensed', square ? 156 : story ? 300 : 248, spot, 72, square ? 370 : story ? 626 : 426, square ? 480 : 936, 'left');
    const g = square ? art(345, 802, 778, 322, 0.82) : story ? art(345, 802, 350, 1000, 1.12) : art(345, 802);
    g.oval(accent, 326, 954, 508, 100);
    g.disc(paper, 520, 792, 182);
    g.disc(ink, 520, 792, 112);
    g.oval(paper, 311, 783, 406, 364);
    g.rect(paper, 108, 685, 406, 98);
    g.oval(spot, 311, 685, 406, 155);
    g.oval(ink, 311, 690, 346, 112);
    g.oval(paper, 278, 690, 102, 42, { rotation: 18 });
    g.oval(paper, 344, 690, 102, 42, { rotation: -18 });
    t('Full time|Sepenuh masa', 'sans', story ? 44 : 40, paper, square ? 72 : story ? 668 : 632, square ? 564 : story ? 964 : 695, square ? 310 : story ? 340 : 376, 'right');
    t('Morning shift|Syif pagi', 'sans', story ? 44 : 40, paper, square ? 72 : story ? 668 : 632, square ? 628 : story ? 1040 : 759, square ? 310 : story ? 340 : 376, 'right');
    rect(spot, square ? 72 : story ? 668 : 712, square ? 688 : story ? 1110 : 817, square ? 310 : story ? 340 : 296, 6);
    t('RM 2,400', 'sans', square ? 120 : story ? 132 : 64, spot, square ? 440 : story ? 72 : 632, square ? 577 : story ? 1324 : 891, square ? 568 : story ? 656 : 376, 'right');
    t('per month|sebulan', 'sans', story ? 48 : 40, paper, square ? 456 : story ? 748 : 632, square ? 686 : story ? 1350 : 960, square ? 552 : story ? 260 : 376, 'right');
    rect(accent, 0, square ? 770 : story ? 1416 : 1072, 1080, square ? 310 : story ? 504 : 278);
    t('Email your CV to|Hantar resume ke', 'sans', story ? 48 : 40, paper, 72, square ? 852 : story ? 1464 : 1141, 936, 'left');
    t('kerja@kopipagi.example', 'sans', square || story ? 72 : 64, paper, 72, square ? 948 : story ? 1550 : 1226, 936, 'left');
  });

  local('kira-kira-intake', 'Maths tuition intake', 'Pengambilan kelas matematik', 'events', 'kaya', ({ paper, ink, accent, spot, t, rect, art, square, story }) => {
    t('PUSAT TUISYEN KIRA-KIRA', 'sans', story ? 48 : 40, ink, 72, square ? 106 : story ? 296 : 110, 936);
    t('Maths club|Kelab Matematik', 'poster', square ? 68 : story ? 124 : 116, ink, square ? 492 : 72, square ? 327 : story ? 487 : 270, square ? 516 : 936);
    const g = square ? art(540, 615, 276, 327, 0.45) : story ? art(540, 615, 540, 850, 1.03) : art(540, 615);
    g.rect(ink, 104, 417, 32, 396);
    g.rect(ink, 944, 417, 32, 396);
    g.disc(ink, 120, 417, 32);
    g.disc(ink, 960, 417, 32);
    g.disc(ink, 120, 813, 32);
    g.disc(ink, 960, 813, 32);
    for (let row = 0; row < 3; row++) {
      const y = 475 + row * 140;
      g.rect(ink, 120, y - 7, 840, 14);
      for (let bead = 0; bead < 7; bead++) {
        const x = 189 + bead * 94 + (bead < [2, 5, 3][row] ? 0 : 138);
        g.oval(row === 1 ? spot : accent, x, y, 86, 122);
        g.oval(paper, x - 12, y - 29, 16, 28, { rotation: 26 });
      }
    }
    t('January intake|Pengambilan Januari', 'poster', square ? 96 : story ? 100 : 80, ink, 72, square ? 588 : story ? 1198 : 934, 936);
    t('Years 4 to 6   /   Saturdays at 10 am|Tahun 4 hingga 6   /   Sabtu, 10 pagi', 'sans', square ? 48 : story ? 56 : 40, ink, 72, square ? 700 : story ? 1324 : 1029, 936);
    rect(ink, 72, square ? 802 : story ? 1412 : 1112, 936, square ? 206 : story ? 300 : 166);
    t('Register at the centre|Daftar di pusat', 'sans', square || story ? 80 : 60, paper, 96, square ? 905 : story ? 1512 : 1195, 888);
  });

  local('malam-jazz-stub', 'Jazz night ticket', 'Tiket malam jaz', 'events', 'ember', ({ paper, ink, accent, spot, t, rect, disc, art, square, story }) => {
    rect(ink, 0, 0, 1080, square ? 1080 : story ? 1920 : 1350);
    const tear = square ? 554 : story ? 1140 : 964;
    rect(paper, 48, 48, 984, tear - 48);
    rect(spot, 48, tear, 984, (square ? 1032 : story ? 1872 : 1302) - tear);
    t('PENTAS REX', 'mono', story ? 44 : 36, ink, 96, square ? 124 : story ? 300 : 116, 440, 'left');
    t('KL   /   0086', 'mono', story ? 44 : 36, ink, 544, square ? 124 : story ? 300 : 116, 440, 'right');
    rect(ink, 96, story ? 372 : 168, 888, 6);
    t('JAZZ NIGHT|MALAM JAZ', 'condensed', square ? 100 : story ? 194 : 174, ink, 96, square ? 382 : story ? 536 : 301, square ? 460 : 888);
    const g = square ? art(540, 660, 783, 382, 0.47) : story ? art(540, 660, 540, 886, 1.03) : art(540, 660);
    g.disc(accent, 339, 660, 458);
    g.disc(spot, 540, 660, 458);
    g.disc(ink, 741, 660, 458);
    g.disc(paper, 741, 660, 376);
    g.disc(ink, 741, 660, 360);
    g.disc(paper, 741, 660, 302);
    g.disc(ink, 741, 660, 286);
    g.disc(spot, 741, 660, 174);
    g.disc(ink, 741, 660, 34);
    disc(ink, 48, tear, 92);
    disc(ink, 1032, tear, 92);
    for (let i = 0; i < 18; i++) rect(ink, 109 + i * 49, tear - 4, 29, 8);
    t('18 OCT|18 OKT', 'condensed', square ? 112 : story ? 124 : 100, ink, 96, square ? 710 : story ? 1312 : 1082, 450, 'left');
    t('8 PM|8 MALAM', 'condensed', square ? 112 : story ? 116 : 100, ink, 548, square ? 710 : story ? 1312 : 1082, 436, 'right');
    rect(ink, 96, 1168, 888, 6);
    t('ADMIT ONE|UNTUK SEORANG', 'mono', story ? 44 : 36, ink, 96, square ? 909 : story ? 1510 : 1232, 440, 'left');
    t('RM 45.00', 'mono', square ? 84 : story ? 88 : 36, ink, 544, square ? 909 : story ? 1510 : 1232, 440, 'right');
  });

  local('tanah-studio-workshop', 'Pottery workshop', 'Bengkel tembikar', 'events', 'cherry', ({ paper, ink, accent, spot, t, rect, art, square, story }) => {
    t('STUDIO TANAH   /   IPOH', 'mono', square ? 44 : story ? 52 : 36, ink, 72, square ? 112 : story ? 298 : 105, 936);
    const g = square ? art(540, 489, 296, 409, 0.66) : story ? art(540, 489, 540, 1000, 0.98) : art(540, 489);
    g.disc(spot, 540, 469, 568);
    g.oval(ink, 540, 770, 670, 56);
    g.oval(accent, 540, 579, 442, 396);
    g.rect(accent, 445, 305, 190, 164);
    g.oval(accent, 540, 305, 248, 82);
    g.oval(ink, 540, 305, 202, 46);
    g.oval(paper, 540, 559, 438, 136);
    g.oval(accent, 540, 531, 426, 128);
    g.oval(paper, 540, 612, 430, 132);
    g.oval(accent, 540, 584, 442, 132);
    g.rect(accent, 452, 741, 176, 30);
    g.oval(accent, 540, 771, 176, 26);
    t('Pottery|Bengkel', 'serif', square ? 100 : story ? 144 : 116, ink, square ? 536 : 72, square ? 349 : story ? 451 : 895, square ? 472 : 936);
    t('workshop|tembikar', 'serif', square ? 100 : story ? 144 : 116, ink, square ? 536 : 72, square ? 464 : story ? 608 : 1021, square ? 472 : 936);
    rect(ink, square ? 72 : 416, square ? 674 : story ? 1670 : 1116, square ? 936 : 248, 5);
    t('24 MAY   /   2 PM   /   RM 90.00|24 MEI   /   2 PETANG   /   RM 90.00', 'mono', square || story ? 52 : 36, ink, 72, square ? 785 : story ? 1364 : 1166, 936);
    t('Book a wheel|Tempah tempat', 'serif', square ? 96 : story ? 116 : 64, ink, 72, square ? 930 : story ? 1510 : 1241, 936);
  });

  local('suri-tailor-review', 'Tailor testimonial', 'Testimoni pelanggan butik', 'events', 'plum', ({ ink, accent, spot, t, rect, art, square, story }) => {
    rect(spot, 0, 0, 1080, square ? 1080 : story ? 1920 : 1350);
    t('SURI TAILORS', 'sans', story ? 44 : 36, ink, 72, square ? 104 : story ? 292 : 108, 456, 'left');
    t('CUSTOMER NOTE|KATA PELANGGAN', 'sans', story ? 44 : 36, ink, 552, square ? 104 : story ? 292 : 108, 456, 'right');
    rect(ink, 72, story ? 358 : 166, 936, 5);
    const g = square ? art(258, 359, 170, 350, 0.56) : story ? art(258, 359, 246, 566, 0.88) : art(258, 359, 228, 359, 0.79);
    for (const x of [158, 352]) {
      const offset = 0;
      g.disc(accent, x, 403 + offset, 172);
      g.oval(accent, x + 24, 327 + offset, 116, 224, { rotation: 42 });
      g.disc(spot, x - 28, 403 + offset, 18);
      g.disc(spot, x + 28, 403 + offset, 18);
      g.rect(spot, x - 28, 399 + offset, 56, 8);
    }
    const type = square ? 78 : story ? 112 : 94;
    const left = square ? 366 : 72;
    const width = 1008 - left;
    const first = square ? 297 : story ? 804 : 603;
    const leading = square ? 106 : story ? 132 : 118;
    t('My kurung has|Baju kurung saya', 'serif', type, ink, left, first, width, 'left');
    t('pockets deep|ada poket yang', 'serif', type, ink, left, first + leading, width, 'left');
    t('enough for|cukup dalam', 'serif', type, ink, left, first + leading * 2, width, 'left');
    t('my phone!|untuk telefon!', 'serif', type, accent, left, first + leading * 3, width, 'left');
    for (let i = 0; i < 24; i++) rect(accent, 72 + i * 40, square ? 746 : story ? 1304 : 1072, 16, 6);
    t('Aina, Shah Alam', 'sans', square ? 60 : story ? 80 : 60, ink, 72, square ? 858 : story ? 1412 : 1161, 936, 'left');
    t('Made-to-measure kurung|Baju kurung tempahan khas', 'sans', 48, ink, 72, square ? 954 : story ? 1522 : 1241, 936, 'left');
  });

  local('lintas-school-sports', 'School sports day', 'Hari sukan sekolah', 'events', 'volt', ({ paper, ink, accent, spot, t, rect, art, ms, square, story }) => {
    rect(ink, 0, 0, 1080, square ? 1080 : story ? 1920 : 1350);
    t('SK TAMAN JAYA', 'sans', story ? 48 : 40, paper, 72, square ? 104 : story ? 292 : 108, 616, 'left');
    t(ms ? 'KE-28' : '28TH', 'sans', story ? 48 : 40, paper, 712, square ? 104 : story ? 292 : 108, 296, 'right');
    rect(paper, 72, story ? 354 : 161, 936, 8);
    t('SPORTS|HARI', 'condensed', square ? 184 : story ? 316 : 266, paper, 72, square ? 312 : story ? 552 : 343, square ? 520 : 936, 'left');
    t('DAY|SUKAN', 'condensed', square ? 184 : story ? 316 : 266, paper, 72, square ? 514 : story ? 888 : 628, square ? 520 : 936, 'right');
    const g = square ? art(540, 908, 818, 414, 0.405) : story ? art(540, 908, 540, 1172) : art(540, 908);
    for (let i = 0; i < 3; i++) {
      const y = square ? 908 + (i - 1) * 292 : story ? 908 + (i - 1) * 62 : 829 + i * 78;
      const x = [574, 804, 426][i];
      const weight = square ? 2 : 1;
      g.rect(accent, 72, y - 3 * weight, 936, 6 * weight);
      g.rect(ink, 72, y - 4 * weight, x - 72, 8 * weight);
      g.rect(i === 1 ? spot : paper, 72, y - 12 * weight, x - 72, 24 * weight);
      g.disc(i === 1 ? spot : paper, x, y, 64 * weight);
    }
    rect(paper, 0, square ? 672 : story ? 1276 : 1056, 1080, square ? 408 : story ? 644 : 294);
    t('15 JUN', 'condensed', square ? 144 : story ? 172 : 100, ink, 72, square ? 811 : story ? 1382 : 1156, 456, 'left');
    t('8 AM|8 PAGI', 'condensed', square ? 144 : story ? 172 : 100, ink, 552, square ? 811 : story ? 1382 : 1156, 456, 'right');
    t('School field   /   All welcome|Padang sekolah   /   Semua dijemput', 'sans', square ? 48 : story ? 54 : 40, ink, 72, square ? 959 : story ? 1542 : 1251, 936, 'left');
  });

  local('drop-street', 'Price drop', 'Harga turun', 'shop', 'ember', ({ paper, ink, accent, spot, t, rect, art, ms, square, story }) => {
    rect(ink, 0, 0, 1080, square ? 1080 : story ? 1920 : 1350);
    const brandY = square ? 98 : story ? 304 : 108;
    t('JALAN STUDIO', 'sans', 60, paper, 72, brandY, 456, 'left');
    t('CANVAS TOTE|BEG KANVAS', 'sans', 60, paper, 552, brandY, 456, 'right');
    rect(paper, 72, story ? 376 : square ? 150 : 164, 936, 8);
    const title = square ? (ms ? 146 : 172) : story ? (ms ? 180 : 208) : (ms ? 158 : 183);
    t('PRICE DROP|HARGA TURUN', 'condensed', title, paper, 72, square ? 268 : story ? 528 : 300, 936);
    const g = square ? art(204, 723, 230, 583, 0.76) : story ? art(204, 723, 236, 1020, 1.22) : art(204, 723);
    const shaft = square ? 174 : 116;
    g.rect(accent, 204-shaft/2, 460, shaft, 54);
    g.rect(accent, 204-shaft/2, 534, shaft, 85);
    g.rect(accent, 204-shaft/2, 639, shaft, 274);
    const tip = square ? 266 : 190;
    g.rect(accent, 204-tip/2, 875-tip/2, tip, tip, { rotation: 45 });
    const unit = square ? 90 : 108;
    t('RM', 'condensed', unit, spot, square ? 418 : story ? 430 : 350, square ? 450 : story ? 794 : 510, square ? 124 : 240, 'left');
    t('29', 'condensed', square ? 324 : story ? 430 : 412, spot, square ? 548 : story ? 422 : 340, square ? 574 : story ? 1130 : 813, square ? 330 : story ? 436 : 464, 'left');
    t('.00', 'condensed', unit, spot, square ? 890 : story ? 874 : 820, square ? 450 : story ? 964 : 680, square ? 118 : story ? 134 : 188, 'left');
    const offerY = square ? 920 : story ? 1500 : 1180;
    rect(paper, 72, offerY-(square ? 88 : 98), 936, square ? 176 : 196);
    t('Was RM 45.00|Dulu RM 45.00', 'sans', story ? 80 : 60, ink, 108, offerY, 584, 'left');
    t('Buy|Beli', 'condensed', unit, ink, 712, offerY, 260, 'right');
  });

  local('mekar-opening', 'Florist grand opening', 'Pembukaan kedai bunga', 'shop', 'berry', ({ paper, ink, accent, spot, t, rect, art, ms, square, story }) => {
    const column = square ? 520 : 936;
    t('KEDAI BUNGA MEKAR', 'sans', story ? 48 : 38, ink, 72, square ? 158 : story ? 292 : 112, column);
    const g = square ? art(540, 458, 814, 478, 0.72) : story ? art(540, 458, 540, 1000, 1.18) : art(540, 458);
    g.disc(spot, 540, 453, 536);
    g.rect(spot, 272, 453, 536, square ? 442 : 270);
    g.rect(ink, 530, 416, 20, square ? 479 : 307);
    g.oval(ink, 446, 623, 225, 89, { rotation: 38 });
    g.oval(ink, 634, 590, 225, 89, { rotation: -38 });
    g.oval(accent, 540, 403, 145, 344);
    g.oval(accent, 540, 403, 145, 344, { rotation: 60 });
    g.oval(accent, 540, 403, 145, 344, { rotation: -60 });
    g.disc(paper, 540, 403, 121);
    g.disc(ink, 540, 403, 52);
    const base = square ? 792 : story ? 1313 : 723;
    rect(ink, 72, base, 936, 6);
    const title = square ? (ms ? 92 : 126) : story ? (ms ? 150 : 160) : (ms ? 132 : 146);
    t('Grand|Pembukaan', 'serif', title, ink, 72, square ? 384 : story ? 438 : 838, column);
    t('Opening|Rasmi', 'serif', title, ink, 72, square ? 544 : story ? 610 : 995, column);
    t('12 May, 10 am|12 Mei, 10 pagi', 'sans', square ? 80 : story ? 108 : 64, accent, 72, square ? 876 : story ? 1420 : 1148, 936);
    t('18, Jalan Telawi 3,', 'sans', square || story ? 48 : 38, ink, square ? 72 : 172, square ? 950 : story ? 1540 : 1242, square ? 936 : 484);
    t('Bangsar', 'sans', square || story ? 48 : 38, ink, square ? 72 : 608, square ? 1008 : story ? 1540 : 1242, square ? 936 : 256);
  });

  local('express-runcit', 'Grocery delivery', 'Penghantaran barang dapur', 'shop', 'selat', ({ paper, ink, accent, spot, t, rect, art, square, story }) => {
    const labelY = square ? 94 : story ? 294 : 108;
    const title = square ? 90 : story ? 152 : 140;
    t('RUNCIT KILAT', 'sans', story ? 56 : 40, ink, 72, labelY, 456, 'left');
    t('SHAH ALAM', 'sans', story ? 56 : 40, ink, 552, labelY, 456, 'right');
    t('Groceries|Barang dapur', 'poster', title, ink, 72, square ? 238 : story ? 460 : 270, square ? 552 : 936, 'left');
    t('to your door|sampai rumah', 'poster', title, ink, 72, square ? 342 : story ? 628 : 416, square ? 552 : 936, 'left');
    const g = square ? art(540, 770, 630, 580, 0.84) : story ? art(540, 770, 552, 1008, 1.04) : art(540, 770);
    g.disc(spot, 744, square ? 606 : 738, square ? 396 : 412);
    g.rect(ink, square ? -112 : 72, 702, square ? 382 : 198, 16);
    g.rect(ink, square ? -12 : 152, 755, square ? 282 : 118, 16);
    g.rect(ink, square ? -72 : 104, 808, square ? 342 : 166, 16);
    g.rect(accent, 304, 586, 422, 312);
    g.rect(ink, 726, 677, 154, 221);
    g.disc(ink, 880, 782, 210);
    g.rect(ink, 878, 782, 107, 116);
    g.disc(paper, 872, 779, 134);
    g.rect(paper, 767, 712, 105, 67);
    g.rect(ink, 762, 779, 186, 70);
    g.rect(spot, 934, 825, 51, 28);
    g.rect(paper, 419, 706, 192, 101);
    g.oval(paper, 475, 674, 49, 112, { rotation: -36 });
    g.oval(paper, 555, 674, 49, 112, { rotation: 36 });
    g.rect(accent, 460, 732, 14, 49);
    g.rect(accent, 508, 732, 14, 49);
    g.rect(accent, 556, 732, 14, 49);
    g.disc(ink, 436, 895, 168);
    g.disc(paper, 436, 895, 74);
    g.disc(ink, 831, 895, 168);
    g.disc(paper, 831, 895, 74);
    const band = square ? 798 : story ? 1270 : 1032;
    rect(ink, 0, band, 1080, (square ? 1080 : story ? 1920 : 1350)-band);
    t('Order now|Pesan sekarang', 'poster', story ? 132 : 104, paper, 72, square ? 886 : story ? 1396 : 1140, 936, 'left');
    t('WhatsApp  012-345 6789', 'sans', story ? 72 : 64, paper, 72, square ? 990 : story ? 1530 : 1240, 936, 'left');
  });

  local('donut-duo', 'Doughnut bundle', 'Set dua donat', 'shop', 'kaya', ({ paper, ink, accent, spot, t, rect, art, square, story }) => {
    rect(ink, 0, 0, square ? 618 : 1080, square ? 740 : story ? 810 : 432);
    t('DONAT BULAT', 'sans', story ? 56 : 40, paper, 72, square ? 222 : story ? 304 : 112, square ? 448 : 936);
    t('Double treat|Set berdua', 'poster', square ? 82 : story ? 172 : 148, paper, 72, square ? 382 : story ? 500 : 271, square ? 448 : 936);
    const g = square ? art(331, 608, 730, 282, 0.82) : story ? art(540, 674, 540, 980, 1.04) : art(540, 674);
    g.disc(ink, 331, 608, 492);
    g.disc(accent, 331, 586, 470);
    g.disc(ink, 331, 588, 156);
    g.disc(paper, 331, 599, 126);
    g.rect(paper, 186, 467, 68, 18, { rotation: -38 });
    g.rect(ink, 318, 413, 58, 18, { rotation: 22 });
    g.rect(paper, 446, 505, 59, 18, { rotation: 54 });
    g.rect(ink, 145, 620, 61, 18, { rotation: 37 });
    g.rect(paper, 253, 730, 58, 18, { rotation: 65 });
    g.rect(ink, 396, 709, 62, 18, { rotation: -26 });
    const second = square ? art(749, 744, 816, 584, 0.76) : g;
    second.disc(ink, 749, 744, 492);
    second.disc(spot, 749, 722, 470);
    second.disc(ink, 749, 724, 156);
    second.disc(paper, 749, 735, 126);
    second.rect(ink, 607, 591, 68, 18, { rotation: 38 });
    second.rect(paper, 730, 550, 58, 18, { rotation: -22 });
    second.rect(ink, 866, 633, 59, 18, { rotation: -54 });
    second.rect(paper, 563, 747, 61, 18, { rotation: -37 });
    second.rect(ink, 669, 865, 58, 18, { rotation: 25 });
    second.rect(paper, 811, 847, 62, 18, { rotation: -46 });
    rect(ink, 72, square ? 790 : story ? 1340 : 1032, 936, 8);
    const offerY = square ? 898 : story ? 1474 : 1152;
    t('Pick any 2|Mana-mana 2', 'sans', square || story ? 58 : 64, ink, 72, offerY, 466, 'left');
    t('RM 8.00', 'poster', 116, ink, 558, offerY, 450, 'right');
    rect(ink, 72, square ? 1000 : story ? 1600 : 1270, 936, 8);
  });

  local('kopi-stamp', 'Coffee loyalty card', 'Kad kesetiaan kopi', 'shop', 'pandan', ({ paper, ink, accent, spot, t, rect, art, square, story }) => {
    rect(accent, 0, 0, 1080, square ? 1080 : story ? 1920 : 1350);
    const brandY = square ? 104 : story ? 304 : 110;
    t('KOPI PAGI', 'sans', story ? 56 : 40, paper, 72, brandY, 456, 'left');
    t('LOYALTY CARD|KAD KESETIAAN', 'sans', story ? 56 : 40, paper, 552, brandY, 456, 'right');
    const title = square ? 72 : story ? 136 : 122;
    t('Your sixth cup|Kopi keenam', 'serif', title, paper, 72, square ? 442 : story ? 482 : 282, square ? 490 : 936, 'left');
    t('is on us.|percuma.', 'serif', square ? 108 : story ? 176 : 122, spot, 72, square ? 580 : story ? 660 : 429, square ? 490 : 936, 'left');
    const g = square ? art(828, 942, 900, 680, 0.66) : story ? art(540, 824, 540, 1080, 1.02) : art(540, 824);
    const left = square ? 458 : 72;
    const top = square ? 338 : 568;
    const width = square ? 512 : 936;
    g.rect(paper, left, top, width, square ? 736 : 512);
    g.disc(accent, left, square ? 706 : 824, 72);
    g.disc(accent, left+width, square ? 706 : 824, 72);
    const stamps = square ? [[600,470],[828,470],[600,706],[828,706],[600,942],[828,942]]
      : [[252,706],[252,942],[540,706],[540,942],[828,706],[828,942]];
    for (const [x, y] of stamps) g.disc(spot, x, y, 188);
    for (const [x, y] of square ? [[600,470],[828,470]] : [[252,706],[540,706]]) {
      g.oval(ink, x, y, 102, 148, { rotation: 32 });
      g.rect(spot, x-6, y-80, 12, 160, { rotation: 32 });
    }
    g.disc(ink, 828, 942, 188);
    g.disc(paper, 871, 932, 55);
    g.disc(ink, 871, 932, 31);
    g.disc(paper, 820, 937, 98);
    g.rect(paper, 771, 907, 98, 33);
    g.rect(paper, 766, 995, 108, 9);
    t('One stamp per coffee|Satu cop setiap kopi', 'sans', story ? 84 : 64, paper, 72, square ? 962 : story ? 1496 : 1196, 936);
  });

  local('last-day-clock', 'Sale countdown', 'Detik akhir jualan', 'shop', 'volt', ({ paper, ink, accent, spot, t, rect, art, square, story }) => {
    rect(ink, 0, 0, 1080, square ? 1080 : story ? 1920 : 1350);
    const titleY = square ? 142 : story ? 358 : 148;
    t('FLASH SALE|JUALAN KILAT', 'condensed', story ? 152 : 112, paper, 72, titleY, story ? 776 : 712, 'left');
    t('LOOP', 'sans', story ? 52 : 40, accent, story ? 864 : 808, titleY, story ? 144 : 200, 'right');
    rect(paper, 72, square ? 238 : story ? 500 : 244, 936, 8);
    const cx = square ? 364 : story ? 430 : 442;
    const cy = square ? 546 : story ? 966 : 667;
    const g = art(442, 667, cx, cy, square ? 0.75 : story ? 0.97 : 1);
    g.disc(paper, 442, 667, 740);
    g.disc(ink, 442, 667, 698);
    for (let i = 0; i < 12; i++) {
      const a = i*Math.PI/6;
      g.rect(i%3 ? accent : paper, 434+316*Math.sin(a), 647-316*Math.cos(a), 16, 40, { rotation: i*30 });
    }
    g.disc(spot, 600, 393, 42);
    const digits = square ? 344 : story ? 484 : 460;
    t('24', 'condensed', square ? 302 : story ? 420 : 404, paper, cx-digits/2, cy, digits);
    const unit = square ? 140 : story ? 100 : 82;
    t('HRS|JAM', 'condensed', unit, accent, square ? 708 : story ? 806 : 832, square ? 450 : story ? 896 : 617, square ? 300 : story ? 206 : 176, 'right');
    t('LEFT|LAGI', 'condensed', unit, accent, square ? 708 : story ? 806 : 832, square ? 642 : story ? 1036 : 717, square ? 300 : story ? 206 : 176, 'right');
    rect(paper, 72, square ? 854 : story ? 1420 : 1082, 936, 8);
    t('Ends at midnight|Tamat tengah malam', 'sans', story ? 88 : 82, paper, 72, square ? 948 : story ? 1544 : 1196, 936, 'left');
  });

  local('suri-salon', 'Salon price list', 'Senarai harga salun', 'trade', 'berry', ({ paper, ink, accent, spot, t, rect, art, square, story }) => {
    t('SALUN RAMBUT', 'sans', story ? 46 : 38, accent, 72, square ? 86 : story ? 304 : 110, 580, 'left');
    t('Suri', 'serif', square ? 216 : story ? 270 : 248, ink, 72, square ? 226 : story ? 512 : 305, 550, 'left');
    const g = square ? art(812, 268, 820, 203, 0.86) : story ? art(812, 268, 832, 458, 0.96) : art(812, 268);
    g.disc(spot, 816, 260, 364);
    g.rect(ink, 687, 222, 258, 40);
    g.disc(ink, 687, 242, 40);
    g.disc(ink, 945, 242, 40);
    for (let x = 680; x <= 952; x += 16) {
      g.rect(ink, x - 5, 250, 10, 100);
      g.disc(ink, x, 350, 10);
    }
    for (const rotation of [0, 60, 120]) g.oval(accent, 748, 190, 72, 184, { rotation });
    g.disc(paper, 748, 190, 46);
    t('PRICE LIST|SENARAI HARGA', 'sans', story ? 46 : 38, accent, 72, square ? 388 : story ? 738 : 530, 600, 'left');
    t('FROM|MULAI', 'sans', story ? 46 : 38, accent, 712, square ? 388 : story ? 738 : 530, 296, 'right');
    rect(ink, 72, square ? 438 : story ? 788 : 580, 936, 6);
    t('Haircut|Gunting rambut', 'serif', 64, ink, 72, square ? 493 : story ? 862 : 645, 616, 'left');
    t('RM 35.00', 'sans', 70, ink, 674, square ? 493 : story ? 862 : 645, 334, 'right');
    rect(spot, 72, square ? 546 : story ? 934 : 708, 936, 6);
    t('Wash & blow-dry|Cuci & keringkan', 'serif', 64, ink, 72, square ? 601 : story ? 1008 : 773, 616, 'left');
    t('RM 28.00', 'sans', 70, ink, 674, square ? 601 : story ? 1008 : 773, 334, 'right');
    rect(spot, 72, square ? 654 : story ? 1080 : 836, 936, 6);
    t('Treatment|Rawatan', 'serif', 64, ink, 72, square ? 709 : story ? 1154 : 901, 616, 'left');
    t('RM 65.00', 'sans', 70, ink, 674, square ? 709 : story ? 1154 : 901, 334, 'right');
    rect(spot, 72, square ? 762 : story ? 1226 : 964, 936, 6);
    t('Colour|Warna rambut', 'serif', 64, ink, 72, square ? 817 : story ? 1300 : 1029, 616, 'left');
    t('RM 95.00', 'sans', 70, ink, 674, square ? 817 : story ? 1300 : 1029, 334, 'right');
    rect(ink, 72, square ? 870 : story ? 1372 : 1092, 936, 6);
    t('Tue–Sun|Selasa–Ahad', 'sans', 64, accent, 72, square ? 926 : story ? 1456 : 1178, 936, 'left');
    t('10 am – 7 pm|10 pagi – 7 malam', 'sans', 64, accent, 72, square ? 996 : story ? 1544 : 1256, 936, 'right');
  });

  local('kilat-wash', 'Car wash', 'Cuci kereta', 'trade', 'volt', ({ paper, ink, accent, t, rect, art, ms, square, story }) => {
    rect(ink, 0, 0, 1080, square ? 1080 : story ? 1920 : 1350);
    t('KILAT AUTO', 'sans', 40, paper, 72, square ? 100 : story ? 302 : 110, 456, 'left');
    t('SHAH ALAM', 'sans', 40, paper, 552, square ? 100 : story ? 302 : 110, 456, 'right');
    t('CAR WASH|CUCI KERETA', 'condensed', square ? (ms ? 94 : 110) : story ? (ms ? 184 : 218) : ms ? 155 : 198, paper, 72, square ? 326 : story ? 512 : 280, square ? 448 : 936);
    const g = square ? art(540, 654, 784, 326, 0.54) : story ? art(540, 654, 540, 914, 1.1) : art(540, 654);
    for (const [x, y, d] of [[254, 550, 176], [359, 512, 140], [192, 450, 48], [789, 516, 156], [879, 573, 122], [913, 450, 65]]) {
      g.disc(accent, x, y, d);
      g.disc(ink, x, y, d - 18);
    }
    g.rect(paper, 214, 714, 128, 160);
    g.rect(paper, 738, 714, 128, 160);
    g.oval(paper, 540, 640, 636, 406);
    g.oval(ink, 540, 643, 554, 352);
    g.rect(paper, 175, 610, 730, 200);
    g.oval(paper, 175, 710, 136, 200);
    g.oval(paper, 905, 710, 136, 200);
    g.rect(ink, 159, 649, 762, 117);
    for (const x of [230, 850]) {
      g.disc(accent, x, 707, 88);
      g.disc(paper, x, 707, 55);
    }
    for (const y of [684, 720]) g.rect(paper, 344, y, 392, 12);
    for (const x of [440, 480]) g.rect(accent, x, 486, 18, 120, { rotation: 32 });
    rect(paper, 0, square ? 540 : story ? 1196 : 940, 1080, square ? 540 : story ? 724 : 410);
    t('Wash + vacuum|Cuci + vakum', 'sans', 64, ink, 72, square ? 652 : story ? 1306 : 1038, 720, 'left');
    t('SEDAN', 'sans', 40, ink, 810, square ? 652 : story ? 1306 : 1038, 198, 'right');
    rect(ink, 72, square ? 734 : story ? 1374 : 1106, 936, 8);
    t('RM 18.00', 'condensed', square || story ? 132 : 108, ink, 72, square ? 868 : story ? 1486 : 1203, square || story ? 484 : 424, 'left');
    t('9 am – 7 pm|9 pagi – 7 malam', 'sans', square || story ? 50 : 58, ink, square || story ? 568 : 511, square ? 868 : story ? 1486 : 1203, square || story ? 440 : 497, 'right');
  });

  local('bayu-terrace', 'Property listing: terrace house', 'Rumah teres untuk dijual', 'trade', 'pandan', ({ paper, ink, accent, spot, t, rect, art, square, story }) => {
    t('FOR SALE|UNTUK DIJUAL', 'sans', 38, accent, 72, square ? 104 : story ? 298 : 108, 456, 'left');
    t('SEREMBAN', 'sans', 38, accent, 552, square ? 104 : story ? 298 : 108, 456, 'right');
    rect(ink, 72, square ? 161 : story ? 355 : 165, 936, 6);
    t('Taman Bayu', 'serif', square ? 80 : story ? 156 : 138, ink, 72, square ? 318 : story ? 478 : 283, square ? 468 : 936, 'left');
    rect(spot, square ? 560 : 0, square ? 214 : story ? 622 : 404, square ? 520 : 1080, square ? 464 : story ? 554 : 486);
    const g = square ? art(540, 675, 820, 464, 0.52) : story ? art(540, 675, 540, 920, 1.1) : art(540, 675);
    g.disc(paper, 783, 576, 268);
    g.oval(accent, 158, 667, 164, 352);
    g.rect(ink, 150, 647, 16, 219);
    g.oval(ink, 942, 728, 118, 244);
    g.rect(paper, 245, 534, 594, 318);
    g.rect(ink, 216, 507, 652, 29);
    g.rect(accent, 265, 536, 182, 172);
    for (let x = 284; x < 445; x += 28) g.rect(ink, x, 536, 9, 172);
    g.rect(ink, 483, 560, 323, 123);
    for (const x of [498, 601, 704]) g.rect(spot, x, 574, 91, 109);
    g.rect(ink, 185, 683, 706, 28);
    g.rect(accent, 245, 711, 594, 141);
    g.rect(ink, 285, 739, 114, 113);
    g.disc(paper, 375, 801, 12);
    g.rect(paper, 462, 735, 344, 117);
    for (const y of [758, 786, 814]) g.rect(spot, 462, y, 344, 7);
    g.rect(ink, 72, 852, 936, 14);
    t('2-storey terrace|Teres dua tingkat', 'sans', square ? 48 : 62, ink, 72, square ? 460 : story ? 1256 : 976, square ? 470 : 936, 'left');
    t('4 bedrooms   /   3 bathrooms|4 bilik tidur   /   3 bilik air', 'sans', square ? 48 : 38, ink, 72, square ? 746 : story ? 1344 : 1062, 936, 'left');
    rect(ink, 72, square ? 800 : story ? 1400 : 1120, 936, 6);
    t('RM 485,000', 'serif', square || story ? 148 : 104, accent, 72, square ? 920 : story ? 1508 : 1210, 936, 'left');
  });

  local('sofa-refresh', 'Sofa cleaning before and after', 'Cuci sofa sebelum dan selepas', 'trade', 'plum', ({ paper, ink, accent, spot, t, rect, art, square, story }) => {
    t('RAPI HOME', 'sans', 40, accent, 72, square ? 296 : story ? 312 : 118, square ? 496 : 936);
    t('Sofa cleaning|Cuci sofa', 'sans', square ? 72 : story ? 136 : 122, ink, 72, square ? 424 : story ? 486 : 271, square ? 496 : 936);
    rect(spot, square ? 626 : 0, square ? 0 : story ? 676 : 412, square ? 454 : 540, square ? 540 : story ? 596 : 592);
    rect(accent, square ? 626 : 540, square ? 540 : story ? 676 : 412, square ? 454 : 540, square ? 540 : story ? 596 : 592);
    t('BEFORE|SEBELUM', 'sans', 50, ink, square ? 655 : 72, square ? 95 : story ? 771 : 507, 396);
    t('AFTER|SELEPAS', 'sans', 50, paper, square ? 655 : 612, square ? 635 : story ? 771 : 507, 396);
    for (const x of [270, 810]) {
      const g = square ? art(x, 766, 853, x === 270 ? 326 : 866, 0.88) : story ? art(x, 766, x, 1040, 1.13) : art(x, 766);
      g.oval(ink, x, 909, 392, 32);
      for (const dx of [-137, 113]) g.rect(ink, x + dx, 838, 24, 72);
      g.rect(ink, x - 154, 678, 308, 187);
      for (const dx of [-76, 76]) {
        g.disc(ink, x + dx, 681, 156);
        g.disc(paper, x + dx, 681, 132);
        g.rect(paper, x + dx - 66, 681, 132, 79);
      }
      if (x === 270) {
        g.oval(spot, 194, 692, 80, 54, { rotation: 25 });
        g.disc(spot, 213, 716, 54);
        g.disc(spot, 329, 651, 30);
        g.disc(spot, 359, 680, 18);
      } else {
        for (const rotation of [0, 90]) g.oval(paper, 968, 606, 18, 78, { rotation });
      }
      g.rect(ink, x - 198, 765, 396, 98);
      g.rect(paper, x - 112, 775, 224, 58);
      for (const dx of [-159, 159]) {
        g.disc(ink, x + dx, 765, 78);
        g.disc(paper, x + dx, 765, 54);
        g.rect(paper, x + dx - 27, 765, 54, 68);
      }
    }
    t('Two-seater|Sofa dua tempat duduk', 'sans', square ? 40 : 62, ink, 72, square ? 620 : story ? 1370 : 1104, square ? 496 : 936);
    t('From RM 80.00|Mulai RM 80.00', 'sans', square ? 64 : story ? 110 : 80, accent, 72, square ? 730 : story ? 1514 : 1220, square ? 496 : 936);
  });

  local('nadi-phone', 'Phone repair: battery swap', 'Tukar bateri telefon', 'trade', 'limau', ({ paper, ink, accent, spot, t, rect, art, square, story }) => {
    rect(ink, 0, 0, 1080, square ? 1080 : story ? 1920 : 1350);
    t('NADI MOBILE', 'sans', 40, paper, 72, square ? 94 : story ? 302 : 113, 520, 'left');
    t('BANGI', 'sans', 40, paper, 712, square ? 94 : story ? 302 : 113, 296, 'right');
    rect(paper, 72, square ? 155 : story ? 363 : 174, 936, 6);
    t('PHONE|TUKAR', 'condensed', square ? 116 : story ? 144 : 128, paper, 72, square ? 258 : story ? 524 : 342, story ? 492 : 560, 'left');
    t('BATTERY|BATERI', 'condensed', square ? 116 : story ? 144 : 128, paper, 72, square ? 396 : story ? 726 : 519, story ? 492 : 570, 'left');
    t('SWAP|TELEFON', 'condensed', square ? 116 : story ? 144 : 128, paper, 72, square ? 534 : story ? 928 : 688, story ? 492 : 570, 'left');
    const g = square ? art(840, 534, 798, 388, 0.76) : story ? art(840, 534, 796, 748, 1.23) : art(840, 534);
    g.rect(accent, 704, 287, 304, 554);
    g.rect(paper, 678, 261, 304, 554);
    g.rect(ink, 693, 276, 274, 524);
    g.disc(paper, 830, 312, 19);
    g.rect(paper, 782, 759, 96, 10);
    g.rect(spot, 798, 397, 64, 28);
    g.rect(spot, 748, 421, 164, 242);
    g.rect(ink, 762, 435, 136, 214);
    g.rect(spot, 774, 600, 112, 37);
    rect(spot, 72, square ? 654 : story ? 1216 : 925, 936, 12);
    t('FROM|MULAI', 'sans', 40, paper, 72, square ? 726 : story ? 1300 : 1010, 456, 'left');
    t('RM 89.00', 'condensed', square ? 204 : story ? 220 : 196, spot, 72, square ? 888 : story ? 1476 : 1164, 936, 'left');
  });

  local('buih-laundry', 'Self-service laundry', 'Dobi layan diri', 'trade', 'ocean', ({ paper, ink, accent, spot, t, rect, art, square, story }) => {
    rect(spot, 0, 0, 1080, square ? 604 : story ? 1176 : 912);
    t('Dobi Buih', 'poster', square ? 116 : story ? 208 : 160, ink, 72, square ? 254 : story ? 394 : 184, square ? 492 : 936);
    t('SELF-SERVICE LAUNDRY|DOBI LAYAN DIRI', 'sans', square ? 40 : story ? 46 : 38, ink, 72, square ? 370 : story ? 562 : 321, square ? 492 : 936);
    const g = square ? art(540, 696, 808, 306, 0.72) : story ? art(540, 696, 540, 962, 1.1) : art(540, 696);
    g.disc(ink, 540, 696, 600);
    g.disc(paper, 540, 696, 558);
    g.disc(ink, 540, 696, 454);
    g.disc(accent, 540, 696, 420);
    g.oval(spot, 531, 750, 368, 242, { rotation: -24 });
    g.oval(accent, 492, 678, 270, 174, { rotation: -24 });
    g.disc(spot, 630, 681, 146);
    g.disc(paper, 607, 657, 62);
    g.disc(paper, 556, 588, 37);
    g.disc(paper, 489, 640, 21);
    g.disc(paper, 660, 541, 26);
    g.rect(ink, 761, 637, 46, 118);
    const bubbles = square
      ? [[274, 409, 88], [172, 488, 38], [743, 374, 92], [846, 465, 48], [802, 957, 118], [240, 958, 54]]
      : [[180, 595, 88], [117, 495, 38], [879, 478, 92], [941, 585, 48], [922, 795, 118], [138, 842, 54]];
    for (const [x, y, d] of bubbles) {
      g.disc(paper, x, y, d);
      g.disc(spot, x, y, d - 18);
    }
    t('Wash 10 kg|Cuci 10 kg', 'sans', 62, ink, 72, square ? 740 : story ? 1390 : 1102, 480, 'left');
    t('RM 6.00', 'poster', square || story ? 116 : 86, accent, 552, square ? 740 : story ? 1390 : 1102, 456, 'right');
    rect(ink, 72, square ? 844 : story ? 1480 : 1172, 936, 6);
    t('Open 24 hours|Buka 24 jam', 'sans', 62, ink, 72, square ? 940 : story ? 1550 : 1236, 936);
  });

  local('kedai-pagi-hours', 'Opening hours under the awning', 'Waktu buka kedai', 'notice', 'kaya', ({ square, story, paper, ink, accent, t, rect, disc }) => {
    const depth = story ? 192 : 132;
    for (let i = 0; i < 9; i++) {
      const fill = i % 2 ? accent : ink;
      if (square) {
        rect(fill, 0, i * 120, 144, 120);
        disc(fill, 144, i * 120 + 60, 120);
      } else {
        rect(fill, i * 120, 0, 120, depth);
        disc(fill, i * 120 + 60, depth, 120);
      }
    }
    const x = square ? 264 : 72, w = 1008 - x;
    t('KEDAI PAGI', 'sans', story ? 64 : 44, ink, x, square ? 116 : story ? 366 : 298, w);
    t('Opening hours|Waktu buka', 'condensed', square ? 120 : story ? 152 : 96, ink, x, square ? 270 : story ? 554 : 460, w);
    rect(ink, x, square ? 404 : story ? 738 : 594, w, 8);
    t('Tuesday to Sunday|Selasa hingga Ahad', 'sans', story ? 80 : 64, ink, x, square ? 504 : story ? 884 : 710, w);
    t('8 AM – 4 PM|8 pagi – 4 ptg', 'condensed', square ? 136 : story ? 172 : 150, ink, x, square ? 662 : story ? 1080 : 870, w);
    rect(ink, x, square ? 794 : story ? 1256 : 1008, w, 8);
    const closed = square ? 918 : story ? 1440 : 1136;
    disc(accent, x + 34, closed, 68);
    rect(paper, x + 12, closed - 5, 44, 10);
    t('Closed on Mondays|Tutup setiap Isnin', 'sans', story ? 80 : 64, ink, x + 102, closed, w - 102, 'left');
  });

  local('lantern-holiday-break', 'Lunar New Year closure', 'Cuti Tahun Baharu Cina', 'notice', 'cherry', ({ square, story, paper, ink, accent, spot, t, rect, art }) => {
    rect(ink, 0, 0, 1080, square ? 1080 : story ? 1920 : 1350);
    const g = art(540, 288, 540, story ? 934 : 288, story ? 1.15 : 1);
    const lanterns = square ? [[208, 192, 108], [278, 510, 146], [190, 834, 108]]
      : [[238, 214, 104], [540, 310, 148], [842, 214, 104]];
    for (const [x, y, r] of lanterns) {
      const top = square ? y - r - 58 : 72;
      g.rect(paper, x - 4, top, 8, y - top);
      g.rect(spot, x - 14, y + r * 0.75, 28, square ? 68 : 96);
      g.rect(paper, x - r * 0.4, y - r, r * 0.8, r * 2);
      g.oval(accent, x, y, 2 * r, 1.78 * r);
      g.oval(spot, x, y, 1.38 * r, 1.78 * r);
      g.oval(accent, x, y, 1.22 * r, 1.78 * r);
      g.oval(spot, x, y, 0.46 * r, 1.78 * r);
      g.oval(accent, x, y, 0.32 * r, 1.78 * r);
    }
    const x = square ? 456 : 72, w = 1008 - x;
    t('LUNAR NEW YEAR|TAHUN BAHARU CINA', 'sans', story ? 64 : 40, spot, x, square ? 194 : story ? 304 : 612, w);
    t('Closed|Tutup', 'serif', square ? 168 : story ? 248 : 188, paper, x, square ? 372 : story ? 510 : 774, w);
    t('6 – 8 Feb', 'sans', square ? 120 : story ? 144 : 88, paper, x, square ? 598 : story ? 1352 : 966, w);
    rect(spot, square ? 584 : 392, square ? 740 : story ? 1464 : 1070, 296, 6);
    t('Back on 9 Feb|Buka semula 9 Feb', 'sans', square ? 58 : story ? 80 : 64, spot, x, square ? 856 : story ? 1548 : 1180, w);
  });

  local('klinik-bayu-sessions', 'Clinic hours by session', 'Waktu klinik mengikut sesi', 'notice', 'ocean', ({ square, story, paper, ink, accent, spot, t, rect, art }) => {
    rect(accent, 0, 0, 1080, square ? 376 : story ? 760 : 464);
    const g = art(884, 232, square ? 844 : story ? 792 : 884, square ? 188 : story ? 464 : 232, square ? 1.12 : story ? 1.72 : 1);
    g.rect(spot, 842, 108, 84, 248);
    g.rect(spot, 760, 190, 248, 84);
    g.disc(paper, 884, 232, 84);
    const label = story ? 52 : square ? 50 : 40, title = square ? 96 : story ? 144 : 126;
    const titleW = story ? 480 : 616;
    t('KLINIK BAYU', 'sans', label, paper, 72, square ? 74 : story ? 286 : 112, titleW, 'left');
    t('Clinic|Waktu', 'sans', title, paper, 72, square ? 170 : story ? 442 : 230, titleW, 'left');
    t('hours|klinik', 'sans', title, paper, 72, square ? 282 : story ? 620 : 366, titleW, 'left');
    t('Monday to Saturday|Isnin hingga Sabtu', 'sans', story ? 80 : 64, ink, 72, square ? 456 : story ? 864 : 560, 936, 'left');
    rect(ink, 72, square ? 524 : story ? 956 : 642, 936, 6);
    const morning = square ? 614 : story ? 1068 : 756;
    const afternoon = square ? 790 : story ? 1296 : 976;
    const time = square ? 96 : story ? 100 : 80;
    t('MORNING|PAGI', 'sans', label, accent, 72, morning, 370, 'left');
    t('8:00 – 12:30', 'sans', time, ink, 392, morning, 616, 'right');
    rect(spot, 72, square ? 698 : story ? 1178 : 864, 936, 8);
    t('AFTERNOON|PETANG', 'sans', label, accent, 72, afternoon, 370, 'left');
    t('2:00 – 5:30', 'sans', time, ink, 392, afternoon, 616, 'right');
    rect(spot, 0, square ? 888 : story ? 1416 : 1104, 1080, square ? 192 : story ? 504 : 246);
    t('Closed on Sundays|Tutup setiap Ahad', 'sans', story ? 80 : 64, ink, 72, square ? 980 : story ? 1532 : 1216, 936, 'left');
  });

  local('masjid-saujana-cleanup', 'Mosque clean-up day', 'Gotong-royong masjid', 'notice', 'pandan', ({ square, story, paper, ink, accent, spot, t, art }) => {
    t('MASJID SAUJANA', 'sans', story ? 56 : 40, accent, 72, square ? 122 : story ? 304 : 116, 936);
    const g = art(540, 470, square ? 280 : 540, square ? 596 : story ? 906 : 470, square ? 0.56 : story ? 1.25 : 1);
    g.disc(spot, 540, 466, 544);
    g.disc(paper, 652, 324, 106);
    g.rect(accent, 264, 486, 552, 214);
    for (const x of [264, 816]) {
      g.rect(ink, x - 36, 390, 72, 310);
      g.disc(ink, x, 390, 72);
      g.rect(accent, x - 48, 440, 96, 18);
      g.rect(ink, x - 4, 310, 8, 60);
      g.disc(ink, x, 310, 18);
    }
    g.rect(ink, 535, 276, 10, 110);
    g.disc(ink, 540, 276, 24);
    g.oval(ink, 540, 480, 356, 296);
    g.rect(accent, 344, 486, 392, 214);
    g.rect(ink, 344, 486, 392, 18);
    for (const x of [384, 540, 696]) {
      g.disc(paper, x, 610, 100);
      g.rect(paper, x - 50, 610, 100, 90);
    }
    g.rect(ink, 168, 692, 744, 12);
    t('Clean-up day|Gotong-royong', 'serif', square || story ? 126 : 108, ink, 72, square ? 272 : story ? 454 : 834, 936);
    const x = square ? 520 : 72, w = 1008 - x;
    t('Sunday, 18 July|Ahad, 18 Julai', 'sans', square ? 62 : story ? 96 : 64, accent, x, square ? 538 : story ? 1312 : 990, w);
    t('8 am – 11 am|8 pagi – 11 pagi', 'sans', story ? 72 : 64, ink, x, square ? 654 : story ? 1424 : 1080, w);
    t('Meet in the courtyard|Jumpa di laman masjid', 'sans', square ? 64 : story ? 72 : 50, ink, 72, square ? 910 : story ? 1548 : 1220, 936);
  });

  local('pantry-grocery-drive', 'Charity food drive', 'Kempen sumbangan makanan', 'notice', 'bandung', ({ square, story, paper, ink, accent, spot, t, rect, art }) => {
    const title = square ? 140 : story ? 184 : 164;
    const titleW = square ? 576 : 936;
    t('DAPUR JIRAN', 'sans', story ? 52 : 40, ink, 72, story ? 288 : 112, titleW, 'left');
    t('Donate|Sumbang', 'poster', title, ink, 72, square ? 252 : story ? 432 : 278, titleW, 'left');
    t('groceries|makanan', 'poster', title, ink, 72, square ? 402 : story ? 632 : 458, titleW, 'left');
    const g = art(294, 866, square ? 836 : story ? 332 : 294, square ? 316 : story ? 1080 : 866, square ? 0.77 : story ? 1.17 : 1);
    g.oval(ink, 294, 1078, 444, 42);
    g.rect(ink, 172, 712, 244, 232);
    g.disc(ink, 294, 712, 244);
    g.disc(paper, 294, 712, 190);
    g.rect(paper, 199, 712, 190, 232);
    g.rect(spot, 144, 650, 96, 246, { rotation: -18 });
    g.oval(spot, 154, 656, 96, 118, { rotation: -18 });
    for (const y of [638, 680, 722]) g.rect(ink, 124 + (y - 638) / 3, y, 54, 10, { rotation: -36 });
    g.rect(accent, 352, 644, 112, 206, { rotation: 12 });
    g.rect(ink, 370, 634, 114, 20, { rotation: 12 });
    g.disc(paper, 412, 716, 66);
    g.rect(accent, 104, 772, 380, 300);
    g.rect(ink, 104, 772, 380, 20);
    g.disc(paper, 254, 906, 100);
    g.disc(paper, 334, 906, 100);
    g.rect(paper, 244, 896, 100, 100, { rotation: 45 });
    const x = story ? 616 : 552, w = 1008 - x;
    const item = story ? 88 : 64;
    t('WHAT TO GIVE|KEPERLUAN', 'sans', story ? 52 : 40, ink, square ? 72 : x, square ? 606 : story ? 868 : 666, square ? 936 : w, 'left');
    t('Rice|Beras', 'sans', item, ink, square ? 72 : x, square ? 722 : story ? 1004 : 772, square ? 280 : w, 'left');
    t('Milk|Susu', 'sans', item, ink, square ? 384 : x, square ? 722 : story ? 1132 : 872, square ? 280 : w, 'left');
    t('Sardines|Sardin', 'sans', item, ink, square ? 696 : x, square ? 722 : story ? 1260 : 972, square ? 312 : w, 'left');
    rect(ink, 0, square ? 840 : story ? 1400 : 1140, 1080, square ? 240 : story ? 520 : 210);
    t('Dewan Jati  /  1 – 7 Jun', 'sans', square ? 88 : story ? 88 : 64, paper, 72, square ? 960 : story ? 1532 : 1220, 936);
  });

  local('sk-meranti-book-return', 'School textbook return', 'Pemulangan buku teks', 'notice', 'selat', ({ square, story, paper, ink, accent, spot, t, rect, art }) => {
    const label = story ? 52 : 40, header = story ? 288 : 112;
    t('SK MERANTI', 'sans', label, ink, 72, header, 456, 'left');
    t('YEAR 6|TAHUN 6', 'sans', label, ink, 552, header, 456, 'right');
    rect(ink, 72, story ? 360 : 176, 936, 8);
    const title = square ? 108 : story ? 176 : 152;
    const titleW = square ? 512 : 936;
    t('Return your|Pulangkan', 'condensed', title, ink, 72, square ? 360 : story ? 500 : 310, titleW, 'left');
    t('textbooks|buku teks', 'condensed', title, ink, 72, square ? 480 : story ? 692 : 478, titleW, 'left');
    const g = art(540, 810, square ? 810 : 540, square ? 420 : story ? 1044 : 810, square ? 0.44 : story ? 1.05 : 1);
    for (const [x, y, w, fill] of [[200, 618, 712, accent], [96, 750, 748, ink], [168, 882, 816, spot]]) {
      g.disc(fill, x + 60, y + 60, 120);
      g.rect(fill, x + 60, y, w - 60, 120);
      g.disc(paper, x + 156, y + 60, 76);
      g.rect(paper, x + 156, y + 22, w - 156, 76);
      g.rect(fill, x + 188, y + 56, w - 188, 8);
    }
    g.rect(spot, 690, 640, 56, 136);
    g.rect(ink, 698, 756, 40, 40, { rotation: 45 });
    const detail = story ? 64 : 60;
    t('14 NOV', 'condensed', square ? 144 : story ? 128 : 100, ink, 72, square ? 816 : story ? 1440 : 1164, 456, 'left');
    t('School hall|Dewan sekolah', 'sans', detail, ink, 512, square ? 764 : story ? 1384 : 1124, 496, 'right');
    t('8 am – 10 am|8 pagi – 10 pagi', 'sans', detail, ink, 512, square ? 868 : story ? 1496 : 1210, 496, 'right');
  });

  local('bayu-card-rebate', 'Debit card rebate', 'Rebat kad debit', 'shop', 'selat', ({ square, story, paper, ink, accent, spot, t, rect, art }) => {
    const w = square ? 536 : 936, detail = square ? 38 : story ? 62 : 60;
    t('RM 20.00 rebate|Rebat RM 20.00', 'condensed', square ? 80 : story ? 140 : 132, ink, 72, square ? 304 : story ? 374 : 166, w, 'left');
    t('Bayu debit card|Kad debit Bayu', 'sans', detail, ink, 72, square ? 438 : story ? 562 : 318, w, 'left');
    t('Spend at least RM 150.00|Belanja minimum RM 150.00', 'sans', detail, ink, 72, square ? 510 : story ? 660 : 402, w, 'left');
    const g = art(0, 0, square ? 804 : 540, square ? 418 : story ? 1024 : 766, square ? 0.57 : story ? 1.08 : 1);
    // Keep the chip, number groups and two overlapping discs on the card's axes.
    function strip(fill, x, y, width, height) {
      g.rect(fill, x * 0.985 + y * 0.174 - width / 2, y * 0.985 - x * 0.174 - height / 2, width, height, { rotation: -10 });
    }
    strip(ink, 12, 24, 614, 380);
    strip(accent, 0, 0, 614, 380);
    strip(paper, -194, -36, 126, 94);
    strip(accent, -194, -36, 10, 94);
    strip(accent, -194, -36, 126, 10);
    for (let i = 0; i < 4; i++) strip(paper, -210 + 134 * i, 84, 94, 20);
    strip(paper, -156, 138, 202, 10);
    g.disc(ink, 103, -108, 128);
    g.disc(spot, 188, -123, 128);
    rect(ink, 0, square ? 778 : story ? 1380 : 1104, 1080, square ? 302 : story ? 540 : 246);
    t('Pay at the counter|Bayar di kaunter', 'sans', square ? 64 : story ? 96 : 84, paper, 72, square ? 922 : story ? 1504 : 1224, 936, 'left');
  });

  local('roda-warehouse', 'Furniture warehouse clearance', 'Jualan penghabisan stok perabot', 'shop', 'toast', ({ square, story, paper, ink, accent, spot, t, rect, art }) => {
    const title = square ? 110 : story ? 196 : 162, w = square ? 504 : 936;
    const date = square ? 48 : story ? 56 : 50;
    t('12 – 14 Jun 2027', 'sans', date, ink, 72, square ? 122 : story ? 308 : 116, 936, 'right');
    rect(ink, 72, square ? 202 : story ? 384 : 186, 936, 6);
    t('Warehouse|Jualan', 'condensed', title, ink, 1008 - w, square ? 394 : story ? 518 : 306, w, 'right');
    t('clearance|gudang', 'condensed', title, ink, 1008 - w, square ? 520 : story ? 732 : 486, w, 'right');
    const g = art(0, 0, square ? 270 : 540, square ? 448 : story ? 1072 : 818, square ? 0.76 : story ? 1.26 : 1.18);
    for (const side of [-1, 1]) g.rect(ink, side * 166 - 15, 116, 30, 86, { rotation: -side * 12 });
    g.oval(accent, 0, -78, 380, 232);
    g.rect(accent, -190, -84, 380, 212);
    for (const x of [-70, 0, 70]) g.disc(ink, x, -92, 18);
    g.rect(ink, -186, 12, 372, 116);
    g.rect(spot, -154, 8, 308, 74);
    for (const x of [-188, 188]) {
      g.rect(accent, x - 58, 0, 116, 128);
      g.disc(spot, x, 0, 116);
    }
    t('Armchairs from RM 129.00|Kerusi berlengan mulai RM 129.00', 'condensed', 66, ink, 72, square ? 758 : story ? 1390 : 1110, 936, 'right');
    rect(ink, 72, square ? 838 : story ? 1458 : 1174, 936, 6);
    t('Lot 8, Jalan Roda, Klang', 'sans', date, ink, 72, square ? 932 : story ? 1538 : 1240, 936, 'right');
  });

  local('nasi-ayam-iced-tea', 'Free iced tea with chicken rice', 'Teh ais percuma dengan nasi ayam', 'shop', 'cherry', ({ square, story, paper, ink, accent, spot, t, rect, art }) => {
    const title = square ? 146 : story ? 222 : 186, w = square ? 560 : 936;
    t('Free|Percuma', 'poster', title, ink, 72, square ? 298 : story ? 384 : 174, w);
    t('iced tea|teh ais', 'poster', title, ink, 72, square ? 460 : story ? 624 : 378, w);
    const g = art(0, 0, square ? 822 : 540, square ? 368 : story ? 1034 : 742, square ? 0.98 : story ? 1.24 : 1.02);
    g.disc(spot, 0, 18, 370);
    g.oval(ink, 0, 172, 304, 44);
    g.rect(ink, -113, -110, 226, 270);
    g.oval(ink, 0, 160, 226, 46);
    g.rect(accent, -98, -92, 196, 244);
    g.oval(accent, 0, 152, 196, 32);
    g.oval(ink, 0, -110, 226, 58);
    g.oval(paper, 0, -110, 202, 38);
    g.rect(ink, 52, -240, 21, 170, { rotation: 17 });
    g.rect(ink, 76, -238, 86, 21, { rotation: 12 });
    for (const [x, y, a] of [[-42, -66, 14], [42, -32, -18], [-26, 28, 30]]) {
      g.rect(spot, x - 29, y - 29, 58, 58, { rotation: a });
    }
    g.rect(paper, -78, 22, 12, 108);
    t('One 350 ml glass per set|Satu gelas 350 ml setiap set', 'sans', square ? 52 : story ? 62 : 50, ink, 72, square ? 694 : story ? 1350 : 1052, 936);
    rect(ink, 0, square ? 796 : story ? 1420 : 1130, 1080, square ? 284 : story ? 500 : 220);
    t('Order a chicken rice set|Pesan set nasi ayam', 'sans', square ? 72 : story ? 76 : 72, paper, 72, square ? 930 : story ? 1522 : 1230, 936);
  });

  local('mango-ice-pops', 'Buy two mango ice pops, get one free', 'Beli dua aiskrim mangga, percuma satu', 'shop', 'sorbet', ({ square, story, paper, ink, accent, spot, t, rect, art }) => {
    const w = square ? 540 : 936;
    t('Mango ice pops|Aiskrim batang mangga', 'sans', square ? 58 : story ? 76 : 60, ink, 72, square ? 126 : story ? 310 : 116, 936);
    t('Buy two|Beli dua', 'poster', square ? 148 : story ? 246 : 210, ink, 72, square ? 420 : story ? 512 : 296, w);
    t('Get one free|Percuma satu', 'poster', square ? 92 : story ? 158 : 146, ink, 72, square ? 568 : story ? 744 : 498, w);
    const g = art(0, 0, square ? 836 : 540, square ? 482 : story ? 1110 : 864, square ? 0.70 : story ? 1.39 : 1.28);
    for (const [x, y, fill, stripe] of [[-168, 28, accent, spot], [168, 28, accent, spot], [0, -30, spot, accent]]) {
      g.rect(ink, x - 18, y + 72, 36, 98);
      g.disc(ink, x, y + 170, 36);
      g.disc(fill, x, y - 104, 152);
      g.rect(fill, x - 76, y - 104, 152, 190);
      for (const dx of [-28, 28]) {
        g.disc(stripe, x + dx, y - 98, 24);
        g.rect(stripe, x + dx - 12, y - 98, 24, 138);
        g.disc(stripe, x + dx, y + 40, 24);
      }
    }
    rect(ink, 72, square ? 784 : story ? 1450 : 1184, 936, 7);
    t('Take 3 to the counter|Bawa tiga ke kaunter', 'sans', square ? 80 : story ? 76 : 82, ink, 72, square ? 904 : story ? 1532 : 1252, 936);
  });

  local('jasmine-rice-saving', 'Jasmine rice savings', 'Jimat untuk beras wangi', 'shop', 'ocean', ({ square, story, paper, ink, accent, spot, t, rect, art }) => {
    rect(ink, 0, 0, 1080, square ? 1080 : story ? 1920 : 1350);
    const w = square ? 522 : 936, label = square ? 68 : story ? 86 : 74;
    t('Jasmine rice|Beras wangi', 'sans', label, paper, 72, square ? 216 : story ? 318 : 118, w, 'left');
    t('Save RM 5.00|Jimat RM 5.00', 'condensed', square ? 90 : 162, paper, 72, square ? 386 : story ? 542 : 312, w, 'left');
    t('Per 5 kg bag|Setiap beg 5 kg', 'sans', square ? 50 : story ? 64 : 56, paper, 72, square ? 534 : story ? 738 : 494, w, 'left');
    const g = art(0, 0, square ? 804 : 540, square ? 396 : story ? 1090 : 838, square ? 1 : story ? 1.32 : 1.21);
    g.rect(spot, -165, -210, 330, 420);
    g.oval(paper, 0, 12, 372, 380);
    g.rect(paper, -165, -168, 330, 342);
    for (const y of [-194, 186]) g.rect(accent, -165, y, 330, 8);
    g.disc(accent, 0, 0, 276);
    g.rect(spot, -5, -54, 10, 166);
    g.oval(paper, 0, -78, 30, 60);
    for (const side of [-1, 1]) {
      for (const y of [-34, 14, 62]) g.oval(paper, side * 40, y, 74, 30, { rotation: -side * 36 });
    }
    rect(spot, 72, square ? 754 : story ? 1432 : 1162, 936, 6);
    t('Now RM 28.00 per bag|Kini RM 28.00 sebeg', 'sans', 82, paper, 72, square ? 904 : story ? 1524 : 1236, 936, 'left');
  });

  local('houseplant-assortment', 'Houseplants by the pot', 'Pilihan pokok hiasan', 'shop', 'pandan', ({ square, story, paper, ink, accent, spot, t, rect, art }) => {
    const w = square ? 504 : 936;
    t('Houseplants|Pokok hiasan', 'serif', square ? 80 : story ? 148 : 130, ink, 72, square ? 330 : story ? 360 : 156, w, 'left');
    t('Monstera, fern & ivy|Monstera, pakis & ivy', 'sans', square ? 40 : story ? 62 : 52, ink, 72, square ? 446 : story ? 516 : 284, w, 'left');
    const g = art(0, 0, square ? 798 : 540, square ? 388 : story ? 920 : 660, square ? 0.95 : story ? 1.42 : 1.26);
    g.rect(ink, -8, -86, 16, 194);
    for (const side of [-1, 1]) {
      g.rect(ink, side * 54 - 7, -76, 14, 202, { rotation: side * 34 });
      g.oval(accent, side * 76, -102, 184, 258, { rotation: side * 32 });
      g.oval(paper, side * 156, -112, 126, 28, { rotation: -side * 24 });
      g.oval(paper, side * 124, -40, 130, 24, { rotation: -side * 24 });
      g.oval(paper, side * 46, -146, 24, 60, { rotation: side * 32 });
      g.oval(ink, side * 154, 14, 158, 90, { rotation: -side * 30 });
    }
    g.oval(spot, 0, 214, 380, 44);
    g.rect(accent, -106, 100, 212, 116);
    g.rect(ink, -128, 76, 256, 44);
    g.rect(spot, -106, 180, 212, 12);
    rect(ink, 0, square ? 726 : story ? 1320 : 1032, 1080, square ? 354 : story ? 600 : 318);
    t('From RM 12.00 per pot|Mulai RM 12.00 sepasu', 'sans', 82, paper, 72, square ? 842 : story ? 1424 : 1134, 936, 'left');
    t('While stocks last|Sementara stok masih ada', 'sans', square ? 58 : story ? 62 : 52, paper, 72, square ? 972 : story ? 1550 : 1254, 936, 'left');
  });

  local('jiran-lunch', 'Lunch available', 'Lauk tengah hari', 'notice', 'pandan', ({ ink, paper, accent, spot, rect, art, t, square, story }) => {
    const label = story ? 302 : 104;
    t('DAPUR JIRAN   /   BANGI', 'sans', 44, ink, 72, label, 740, 'left');
    t('12 JUN', 'sans', 44, ink, 786, label, 222, 'right');
    rect(ink, 72, label + 54, 936, 6);
    const title = square ? 120 : story ? 202 : 166;
    t('Lunch|Lauk', 'poster', title, accent, 72, square ? 316 : story ? 482 : 282, square ? 494 : 936, 'left');
    t('is ready!|dah siap!', 'poster', title, ink, 72, square ? 444 : story ? 678 : 450, square ? 494 : 936, 'left');
    const g = art(0, 0, square ? 807 : 550, square ? 445 : story ? 1058 : 810, square ? .78 : story ? 1.14 : 1);
    g.oval(spot, 0, 206, 530, 68);
    g.rect(ink, -96, -248, 192, 74);
    g.rect(paper, -70, -226, 140, 50);
    for (let i = 0; i < 3; i++) {
      const y = -158 + i * 116;
      g.rect(ink, -208, y, 416, 128);
      g.rect(i === 1 ? spot : accent, -194, y + 12, 388, 100);
      g.rect(ink, -220, y, 440, 18);
    }
    g.rect(ink, -32, -176, 64, 378);
    g.disc(paper, 0, 10, 42);
    g.oval(ink, 0, -168, 440, 50);
    const priceY = square ? 651 : story ? 1390 : 1136;
    t('RM 9.00', 'sans', square ? 108 : 130, ink, 72, priceY, square ? 476 : 690, 'left');
    t('per set|satu set', 'sans', 44, ink, square ? 72 : 708, square ? 746 : priceY, 300, 'left');
    const band = square ? 816 : story ? 1498 : 1218;
    rect(ink, 0, band, 1080, square ? 264 : story ? 422 : 132);
    t('Pick up at noon|Ambil pukul 12 tengah hari', 'sans', 62, paper, 72, square ? 940 : band + 64, 936);
  });

  local('jiran-cutoff', 'Last order time', 'Pesanan terakhir', 'notice', 'kaya', ({ ink, paper, accent, spot, rect, art, t, square, story }) => {
    const label = story ? 292 : 90;
    t('DAPUR JIRAN   /   BANGI   /   12 JUN', 'mono', 38, ink, 72, label, 936);
    const headline = square ? 100 : story ? 132 : 130;
    t('LAST ORDER|PESANAN TERAKHIR', 'condensed', headline, ink, 72, story ? 504 : 250, 936);
    const g = art(0, 0, square ? 278 : 540, square ? 584 : story ? 938 : 664, square ? .76 : story ? 1.19 : 1);
    for (const d of [-1, 1]) {
      g.rect(ink, d * 140 - 20, 128, 40, 122, { rotation: -d * 26 });
      g.oval(accent, d * 178, -182, 202, 142, { rotation: d * 38 });
    }
    g.disc(ink, 0, 0, 450);
    g.disc(paper, 0, 0, 404);
    for (let i = 0; i < 12; i++) {
      const a = Math.PI * i / 6;
      g.rect(spot, 172 * Math.sin(a) - 7, 172 * Math.cos(a) - 14, 14, 28, { rotation: -i * 30 });
    }
    g.rect(ink, -12, -150, 24, 150);
    g.rect(ink, 16, -6, 24, 108, { rotation: -30 });
    g.disc(accent, 0, 0, 64);
    t('5 PM|5 PETANG', 'condensed', square ? 132 : story ? 200 : 182, ink, square ? 488 : 72, square ? 576 : story ? 1372 : 1070, square ? 520 : 936);
    const base = square ? 846 : story ? 1494 : 1200;
    rect(ink, 0, base, 1080, square ? 234 : story ? 426 : 150);
    t('Pick up before 7 pm|Ambil sebelum 7 malam', 'condensed', 78, paper, 72, square ? 954 : base + 64, 936);
  });

  local('jiran-next-slot', 'Next available slot', 'Slot seterusnya', 'notice', 'plum', ({ ink, paper, accent, spot, rect, art, t, square, story }) => {
    const head = story ? 302 : 106;
    t('DAPUR JIRAN   /   BANGI', 'sans', 42, ink, 72, head, 936, 'left');
    rect(accent, 72, head + 58, 936, 8);
    t('Afternoon fully booked|Slot petang penuh', 'sans', 80, ink, 72, story ? 492 : 266, 936, 'left');
    const g = art(0, 0, square ? 304 : 540, square ? 584 : story ? 882 : 668, square ? .68 : story ? 1.14 : 1);
    g.rect(ink, -312, -200, 624, 430);
    g.rect(spot, -296, -182, 592, 394);
    g.rect(accent, -312, -200, 624, 106);
    for (const x of [-202, 202]) g.rect(ink, x - 17, -258, 34, 110);
    for (let i = 0; i < 15; i++) {
      const x = -240 + i % 5 * 120, y = -38 + Math.floor(i / 5) * 96;
      g.disc(i === 11 ? accent : paper, x, y, 62);
    }
    t('Next pickup|Pengambilan seterusnya', 'sans', square ? 60 : 42, accent, 72, square ? 360 : story ? 1210 : 954, 936);
    t('12 JUN', 'condensed', square ? 150 : 208, ink, square ? 552 : 72, square ? 646 : story ? 1366 : 1102, square ? 456 : 936);
    t('Book for 7 pm|Tempah slot 7 malam', 'sans', 64, ink, 72, square ? 926 : story ? 1560 : 1280, 936);
  });

  local('jiran-pickup', 'Pickup entrance', 'Pintu pengambilan', 'notice', 'ocean', ({ ink, paper, accent, spot, t, art, rect, square, story }) => {
    const top = story ? 296 : 96;
    t('DAPUR JIRAN   /   BANGI', 'mono', 40, ink, 72, top, 936);
    t('PICKUP|AMBIL DI', 'condensed', square ? 140 : story ? 196 : 176, ink, 72, square ? 368 : story ? 486 : 274, square ? 516 : 936);
    t('AT THE SIDE|PINTU TEPI', 'condensed', square ? 100 : story ? 196 : 176, accent, 72, square ? 506 : story ? 690 : 458, square ? 516 : 936);
    const g = art(0, 0, square ? 822 : 540, square ? 454 : story ? 1086 : 826, square ? .60 : story ? 1.16 : 1);
    g.rect(ink, -266, -130, 532, 340);
    g.rect(spot, -240, -78, 266, 224);
    g.rect(paper, 56, -78, 182, 286);
    g.disc(accent, 198, 76, 28);
    for (let i = 0; i < 7; i++) {
      const color = i % 2 ? paper : accent;
      g.rect(color, i * 84 - 294, -216, 84, 116);
      g.disc(color, i * 84 - 252, -100, 84);
    }
    g.rect(ink, -186, 18, 148, 30);
    for (const d of [-1, 1]) g.rect(ink, -108, 19 + 25 * d, 88, 30, { rotation: d * -42 });
    const footer = square ? 734 : story ? 1370 : 1090;
    rect(ink, 0, footer, 1080, square ? 346 : story ? 550 : 260);
    t('Next to the florist|Sebelah kedai bunga', 'condensed', 86, paper, 72, footer + 86, 936);
    t('12, JALAN MELUR', 'mono', 40, spot, 72, footer + 200, 936);
  });

  local('jiran-delivery', 'Delivery zone', 'Kawasan penghantaran', 'notice', 'berry', ({ ink, paper, accent, spot, t, rect, art, square, story }) => {
    t('DAPUR JIRAN', 'sans', 44, ink, 72, story ? 292 : 104, 936, 'left');
    t('Delivery in|Hantar sekitar', 'sans', 78, ink, 72, story ? 438 : 228, 936, 'left');
    t('Bangi', 'serif', square ? 170 : 254, accent, 72, square ? 414 : story ? 636 : 432, square ? 512 : 936, 'left');
    const g = art(0, 0, square ? 798 : 540, square ? 552 : story ? 1076 : 872, square ? .58 : story ? 1.14 : 1);
    for (const x of [-216, 218]) {
      g.disc(ink, x, 112, 204);
      g.disc(paper, x, 112, 108);
      g.disc(spot, x, 112, 52);
    }
    g.oval(accent, -174, 36, 356, 172);
    g.rect(accent, -262, -80, 220, 136);
    g.rect(ink, -288, -92, 266, 38);
    g.rect(accent, -120, 46, 308, 48);
    g.rect(accent, 130, -172, 66, 268, { rotation: -20 });
    g.rect(ink, 26, -174, 148, 26);
    g.disc(accent, 180, -162, 92);
    g.oval(spot, 212, -162, 36, 70);
    g.rect(ink, -294, -250, 178, 152);
    g.rect(spot, -274, -232, 138, 114);
    g.rect(ink, -216, -236, 22, 126);
    const base = square ? 804 : story ? 1390 : 1160;
    g.rect(ink, -386, 212, 772, 8);
    t('Minimum order|Pesanan minimum', 'sans', 44, ink, 72, base + 108, 470, 'left');
    t('RM 25.00', 'sans', 94, accent, 552, base + 108, 456, 'right');
  });

  local('jiran-reopens', 'Reopening after maintenance', 'Buka semula selepas penyelenggaraan', 'notice', 'pandan', ({ ink, paper, accent, spot, rect, art, t, square, story }) => {
    rect(ink, 0, 0, 1080, square ? 1080 : story ? 1920 : 1350);
    t('DAPUR JIRAN   /   BANGI', 'sans', 44, spot, 72, story ? 294 : 92, 936);
    t('Back on|Buka semula', 'serif', square ? 84 : story ? 144 : 130, paper, square ? 460 : 72, square ? 394 : story ? 494 : 258, square ? 548 : 936);
    const g = art(0, 0, square ? 260 : 540, square ? 480 : story ? 942 : 650, square ? .8 : story ? 1.18 : 1);
    g.rect(paper, -196, -254, 392, 512);
    g.rect(spot, -168, -226, 336, 484);
    g.rect(accent, -168, -226, 234, 484);
    g.disc(paper, 16, 40, 36);
    g.rect(ink, -94, -106, 88, 56);
    for (const side of [-1, 1]) g.rect(ink, -82 + 22 * side, -131, 64, 6, { rotation: side * 45 });
    g.rect(paper, -238, 250, 476, 24);
    t('16 JUN', 'condensed', square ? 184 : 220, spot, square ? 460 : 72, square ? 590 : story ? 1380 : 1084, square ? 548 : 936);
    t('Closed 14–15 Jun for repairs|Tutup 14–15 Jun untuk baik pulih', 'sans', 52, paper, 72, square ? 936 : story ? 1550 : 1264, 936);
  });

  return presets;
})();

// Generated prints use the template workflow without changing the library.
function findTemplate(id) {
  return TEMPLATES.find((t) => t.id === id) || Prints.fromId(id);
}
