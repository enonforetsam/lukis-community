// Independent formats share the editor's 1080-unit ruler. Keep them out of
// campaign enumeration: each product still has exactly six linked designs.
const socialSizes = {
  product: [1200, 1200], cover: [1640, 720],
  event: [1920, 1005], post: [1200, 900], banner: [1200, 600], header: [1200, 400],
};
(() => {
  function social(id, name, ms, platform, width, height, bg, accent, compose, slides = 1) {
    const grid = width;
    if (width === 1024) width = height = 1200;
    const preferredSize = width === 1080 ? (height === 1920 ? 'story' : 'square') :
      Object.keys(socialSizes).find(k => socialSizes[k][0] === width && socialSizes[k][1] === height);
    const category = slides > 1 ? 'Instagram carousel' : platform === 'WhatsApp' ? 'WhatsApp catalogue' : platform;
    TEMPLATES.push({
      id, name, nameMs: ms, category, platform, width, height, preferredSize, slides, bg, linked: false,
      build(source, slide = 0) {
        const layers = [], scale = 1080 / grid;
        const t = (en, malay) => source.lang === 'ms' ? malay : en;
        let activeGroup;
        function group(key, en, ms, draw) {
          const previous = activeGroup;
          activeGroup = { id: `${id}-${key}`, name: t(en, ms) };
          try { draw(); } finally { activeGroup = previous; }
        }
        function place(kind, fill, x, y, w, h, options = {}) {
          const a = {
            id: 'piece-' + layers.length, kind, fill, x: x * scale, y: y * scale,
            w: w * scale, h: h * scale, text: '', hidden: false, px: 0,
            align: 'center', font: 'sans', ...options,
          };
          if (activeGroup) a.layerGroup = { ...activeGroup };
          a.px *= scale;
          if (a.tracking) a.tracking *= scale;
          layers.push(a);
          return a;
        }
        const rect = (...args) => place('rect', ...args);
        const oval = (fill, x, y, w, h, opts) => place('ellipse', fill, x-w/2, y-h/2, w, h, opts);
        const disc = (fill, x, y, d) => oval(fill, x, y, d, d);
        const motif = (text, fill, x, y, w, h, opts) =>
          place('motif', fill, x-w/2, y-h/2, w, h, { text, ...opts });
        const star = (fill, x, y, d, rotation = 0) => motif('spark', fill, x, y, d, d, { rotation });
        const line = (text, font, px, fill, x, y, w, h, opts) =>
          place('text', fill, x, y, w, h, { text, font, px, ...opts });
        compose({ t, slide, line, rect, oval, disc, motif, star, bg, accent, group });
        return { ...source, size: preferredSize, bg, accent, layers, template: id, slide };
      },
    });
  }

  social('wa-flash-sale', 'Flash sale', 'Jualan kilat', 'WhatsApp Status', 1080, 1920, '#1532DB', '#CDFF24',
    ({ line, rect, star, t, accent }) => {
      const paper = '#EEFFE4', ink = '#0E052F';
      for (const y of [0, 1650]) {
        for (let x = -160; x < 1260; x += 180) rect(accent, x, y - 66, 88, 402, { rotation: 32 });
      }
      line(t('TODAY ONLY', 'HARI INI SAHAJA'), 'sans', 46, paper, 100, 408, 880, 70, { tracking: 6, weight: 800 });
      line(t('FLASH', 'JUALAN'), 'condensed', 345, accent, 112, 530, 856, 315);
      line(t('SALE', 'KILAT'), 'condensed', 420, paper, 80, 864, 920, 380);
      rect(ink, 92, 1320, 896, 152);
      star(accent, 177, 1396, 76);
      star(accent, 903, 1396, 76);
      line(t('6 PM TO 9 PM', '6 PTG – 9 MLM'), 'sans', 70, paper, 234, 1340, 612, 112, { weight: 850 });
    });

  social('wa-new-arrival', 'New arrival', 'Produk baharu', 'WhatsApp Status', 1080, 1920, '#FFD4E2', '#E62962',
    ({ group, line, rect, disc, oval, motif, t, accent, bg }) => {
      const ink = '#521931', cream = '#FFFAE6';
      line(t('NEW ARRIVAL', 'BARU TIBA'), 'sans', 40, ink, 90, 302, 900, 65, { tracking: 8, weight: 780 });
      line('Tote Bunga', 'serif', 168, ink, 72, 394, 936, 194, { italic: true });
      group('tote', 'Flower tote', 'Beg bunga', () => {
        oval(ink, 540, 1375, 754, 60);
        oval(accent, 540, 862, 338, 462);
        oval(bg, 540, 862, 254, 378);
        rect(accent, 234, 850, 612, 526);
        rect(cream, 234, 896, 612, 6);
        motif('flower', cream, 540, 1136, 388, 388, { rotation: 12 });
        disc('#FF932F', 540, 1136, 124);
      });
      line(t('Reply to order', 'Balas untuk tempah'), 'sans', 60, ink, 90, 1460, 900, 94, { weight: 710 });
    });

  social('wa-free-delivery', 'Free delivery', 'Penghantaran percuma', 'WhatsApp Status', 1080, 1920, '#AFDFFF', '#275CF0',
    ({ group, line, rect, disc, star, t, accent, bg }) => {
      const ink = '#132759', cream = '#FFF4D1', coral = '#FF6546';
      line(t('FREE', 'PENGHANTARAN'), 'condensed', 248, ink, 106, 308, 868, 212);
      line(t('DELIVERY', 'PERCUMA'), 'condensed', 248, ink, 72, 542, 936, 248);
      rect(ink, 0, 1278, 1080, 642);
      group('truck', 'Delivery truck', 'Lori penghantaran', () => {
        rect(coral, 672, 966, 210, 230);
        rect(bg, 738, 1006, 144, 90);
        rect(coral, 793, 1096, 153, 100);
        rect(accent, 216, 868, 494, 328);
        star(cream, 463, 1032, 190, 12);
        [72, 134, 0].forEach((x, i) => rect(accent, x, 946 + 76 * i, 296 - x, 24));
        for (const x of [348, 794]) {
          disc(ink, x, 1198, 176);
          disc(cream, x, 1198, 90);
          disc(accent, x, 1198, 36);
        }
      });
      line(t('Orders from RM 50', 'Belian RM 50 ke atas'), 'sans', 68, cream, 72, 1374, 936, 110, { weight: 760 });
      for (let x = -60; x < 1080; x += 240) rect(cream, x, 1730, 140, 18);
    });

  social('wa-preorder-closing', 'Preorder deadline', 'Tarikh tutup pratempahan', 'WhatsApp Status', 1080, 1920, '#421D32', '#FFB884',
    ({ group, line, rect, oval, disc, t, accent, bg }) => {
      const cream = '#FFF3D9', red = '#C12734';
      line(t('PREORDERS CLOSE', 'PRATEMPAHAN DITUTUP'), 'sans', 44, accent, 72, 300, 936, 76, { weight: 770, tracking: 3 });
      line(t('Tonight', 'Malam ini'), 'serif', 174, cream, 108, 401, 864, 212, { italic: true });
      group('clock', 'Alarm clock', 'Jam loceng', () => {
        for (const side of [-1, 1]) oval(accent, 540 + side * 238, 784, 260, 146, { rotation: side * 40 });
        disc(bg, 540, 1016, 674);
        disc(accent, 540, 1016, 640);
        disc(cream, 540, 1016, 590);
        for (let i = 0; i < 12; i++) {
          const a = i * Math.PI / 6;
          rect(bg, 533 + 248 * Math.sin(a), 996 - 248 * Math.cos(a), 14, 40, { rotation: i * 30 });
        }
        rect(bg, 527, 808, 26, 208);
        rect(red, 393, 1000, 147, 32);
        disc(red, 540, 1016, 58);
      });
      line(t('9:00 PM', '9:00 MALAM'), 'sans', 100, cream, 72, 1402, 936, 138, { weight: 850 });
    });

  social('ig-restock', 'Perfume restock', 'Stok semula minyak wangi', 'Instagram Story', 1080, 1920, '#361654', '#E9D5FF',
    ({ group, line, rect, oval, star, t, accent, bg }) => {
      const gold = '#FFF1C9', violet = '#8442D7';
      oval(violet, 540, 930, 840, 1110);
      rect(violet, 120, 930, 840, 990);
      line(t('BACK IN STOCK', 'STOK ADA SEMULA'), 'sans', 40, gold, 72, 272, 936, 68, { tracking: 7, weight: 730 });
      star(gold, 278, 710, 110);
      star(gold, 785, 586, 72);
      group('perfume', 'Perfume bottle', 'Botol minyak wangi', () => {
        oval(bg, 540, 1146, 626, 72);
        rect(gold, 478, 652, 124, 144);
        oval(accent, 540, 608, 248, 186);
        oval(gold, 500, 568, 76, 29, { rotation: -24 });
        rect(accent, 313, 752, 454, 394);
        rect(gold, 339, 779, 12, 338);
        rect(bg, 390, 854, 300, 180);
        line('IRIS', 'serif', 80, gold, 407, 879, 266, 130, { tracking: 5 });
      });
      line('Iris No. 5', 'serif', 164, gold, 140, 1230, 800, 184, { italic: true });
      line(t('Perfume  /  50 ml', 'Minyak wangi  /  50 ml'), 'sans', 50, gold, 140, 1450, 800, 82, { weight: 600 });
    });

  social('ig-payday', 'Payday voucher', 'Baucar hari gaji', 'Instagram Story', 1080, 1920, '#102F33', '#D6F79C',
    ({ group, line, rect, disc, t, accent, bg }) => {
      const paper = '#FEFFDC';
      group('voucher', 'Payday voucher', 'Baucar hari gaji', () => {
        rect(accent, 80, 210, 920, 955);
        rect(paper, 80, 1165, 920, 545);
        for (const y of [210, 1710]) for (let x = 100; x < 1000; x += 40) disc(bg, x, y, 30);
        for (const x of [80, 1000]) disc(bg, x, 1165, 130);
        for (let x = 168; x < 936; x += 48) rect(bg, x, 1161, 24, 8);
        line(t('PAYDAY VOUCHER', 'BAUCAR HARI GAJI'), 'sans', 56, bg, 130, 350, 820, 90, { weight: 850 });
        rect(bg, 146, 478, 788, 6);
        line(t('SAVE', 'JIMAT'), 'condensed', 142, bg, 140, 544, 800, 144);
        line('RM 20', 'condensed', 320, bg, 130, 708, 820, 332);
        line(t('Use code', 'Guna kod'), 'sans', 56, bg, 140, 1260, 800, 84);
        line('GAJI20', 'sans', 142, bg, 140, 1360, 800, 174, { weight: 920 });
      });
    });

  social('ig-review', 'Review invitation', 'Jemputan beri ulasan', 'Instagram Story', 1080, 1920, '#FF92C5', '#FFDA47',
    ({ group, line, rect, oval, disc, t, accent }) => {
      const ink = '#410B26', paper = '#FFF6D7', left = { align: 'left', weight: 800 };
      line(t('YOUR REVIEW', 'ULASAN ANDA'), 'sans', 40, ink, 90, 316, 900, 62, { ...left, tracking: 6 });
      line(t('How was', 'Macam mana'), 'serif', 138, ink, 118, 420, 844, 174);
      line(t('your order?', 'pesanan anda?'), 'serif', 138, ink, 118, 608, 844, 174, { italic: true });
      group('review-bubble', 'Reaction faces', 'Ekspresi wajah', () => {
        rect(ink, 212, 1114, 152, 152, { rotation: 45 });
        oval(ink, 540, 1052, 920, 422);
        for (const x of [298, 540, 782]) {
          disc(accent, x, 1052, 201);
        }
        oval(ink, 298, 1114, 96, 70);
        oval(accent, 298, 1129, 111, 72);
        rect(ink, 494, 1082, 92, 12);
        oval(ink, 782, 1067, 114, 92);
        oval(accent, 782, 1047, 134, 92);
        for (const x of [298, 540, 782])
          for (const dx of [-33, 33]) oval(ink, x + dx, 1027, 16, 32);
      });
      rect(ink, 90, 1392, 900, 130);
      line(t('Reply with a review', 'Balas dengan ulasan'), 'sans', 60, paper, 116, 1410, 848, 94, { weight: 710 });
    });

  social('ig-11-11', '11.11 sale', 'Jualan 11.11', 'Instagram Story', 1080, 1920, '#150F13', '#FF4694',
    ({ line, rect, star, t, accent, bg }) => {
      const peach = '#FFCD70';
      for (const y of [0, 1650]) for (let i = 0; i < 16; i++) {
        if ((i + Math.floor(i / 8)) % 2) rect(accent, 135 * (i % 8), y + 135 * Math.floor(i / 8), 135, 135);
      }
      star(peach, 540, 462, 226, 15);
      line('11.11', 'condensed', 528, accent, 82, 608, 916, 468);
      rect(peach, 82, 1136, 916, 178);
      line(t('MEGA SALE', 'JUALAN MEGA'), 'sans', 106, bg, 112, 1154, 856, 142, { weight: 950 });
      line(t('Starts at midnight', 'Mula tengah malam'), 'sans', 62, peach, 82, 1402, 916, 96, { weight: 720 });
    });

  social('tt-unboxing', 'Unboxing', 'Buka bungkusan', 'TikTok Cover', 1080, 1920, '#FFE49A', '#F05B29',
    ({ group, line, rect, star, t, accent, bg }) => {
      const ink = '#16382E', cream = '#FFF9DB';
      line(t('UNBOXING', 'BUKA KOTAK'), 'sans', 44, ink, 96, 412, 792, 72, { weight: 790, tracking: 5 });
      line(t('WHAT’S', 'APA'), 'condensed', 219, ink, 96, 510, 792, 198);
      line(t('INSIDE?', 'ISINYA?'), 'condensed', 219, ink, 96, 748, 792, 198);
      rect(ink, 0, 1424, 1080, 496);
      group('box', 'Open parcel', 'Bungkusan terbuka', () => {
        rect(ink, 207, 1150, 570, 268);
        rect(accent, 207, 1204, 570, 258);
        rect(cream, 445, 1204, 94, 258);
        for (const side of [-1, 1]) {
          rect(accent, 384 + side * 296, 1116, 216, 90, { rotation: -side * 34 });
          star(ink, 492 + side * 158, 1054, 68, side * 15);
        }
        star(accent, 492, 1052, 196);
        rect(bg, 445, 1368, 94, 16);
      });
    });

  social('tt-three-looks', 'Three ways to style a scarf', 'Tiga gaya selendang', 'TikTok Cover', 1080, 1920, '#0B5D3B', '#E3B23C',
    ({ group, line, rect, motif, disc, t, accent, bg }) => {
      const paper = '#FFF6DF';
      for (const y of [0, 1440]) for (let i = 0; i < 6; i++) {
        const x = i % 3 * 360, top = y + Math.floor(i / 3) * 240;
        group(`tile-${y}-${i}`, 'Scarf pattern', 'Corak selendang', () => {
          rect(i % 2 ? accent : paper, x, top, 360, 240);
          motif('flower', bg, x + 180, top + 120, 222, 222, { rotation: 22 });
          disc(i % 2 ? paper : accent, x + 180, top + 120, 58);
        });
      }
      const left = { align: 'left', weight: 690 };
      line(t('ONE SCARF', 'SATU SELENDANG'), 'sans', 52, paper, 104, 572, 784, 86, { ...left, tracking: 4 });
      rect(accent, 104, 700, 784, 5);
      line('3', 'serif', 582, accent, 94, 732, 356, 566, left);
      line(t('ways', 'cara'), 'serif', 158, paper, 470, 862, 418, 178, { align: 'left', italic: true });
      line(t('to style it', 'bergaya'), 'sans', 82, paper, 470, 1074, 418, 120, left);
      rect(accent, 104, 1340, 784, 5);
    });

  social('raya-parcel', 'Raya cookie box', 'Kotak biskut Raya', 'Instagram', 1080, 1080, '#0B5D3B', '#E3B23C',
    ({ group, line, rect, oval, disc, star, t, bg, accent, slide }) => {
      const cream = '#FFF6DF', leaf = '#269572';
      const [title, detail] = [
        [t('Raya gifts', 'Hadiah Raya'), t('Pineapple tarts & semprit', 'Tart nanas dan semprit')],
        [t('Two jars', 'Dua balang'), t('Share one, keep one', 'Kongsi satu, simpan satu')],
        ['RM 68.00', t('One gift box with two jars', 'Satu kotak hadiah berisi dua balang')],
        [t('DM to order', 'Tempah melalui DM'), t('Send us your box count', 'Beritahu kami berapa kotak')],
      ][slide];
      line(`DAPUR SERI    /    0${slide + 1}`, 'sans', 40, cream, 72, 58, 936, 52, { tracking: 5 });
      line(title, 'serif', 170, cream, 105, 124, 870, 201, { weight: 600 });
      line(detail, 'sans', 54, cream, 72, 915, 936, 94, { weight: 690 });
      if (slide === 1) {
        for (const x of [372, 708]) {
          group(`jar-${x}`, 'Cookie jar', 'Balang biskut', () => {
            rect(cream, x - 140, 481, 280, 352);
            oval(cream, x, 831, 280, 57);
            rect(accent, x - 151, 401, 302, 70);
            oval(accent, x, 401, 302, 42);
            for (const y of [550, 654, 758]) for (const dx of [-60, 60]) {
              disc(accent, x + dx, y, 94);
              disc(x < 540 ? bg : leaf, x + dx, y, 38);
            }
          });
        }
        return;
      }
      group('gift', 'Raya gift', 'Hadiah Raya', () => {
        disc(accent, 540, 560, 416);
        disc(bg, 603, 520, 368);
        star(cream, 650, 434, 91);
        for (const side of [-1, 1]) {
          star(accent, 540 + side * 350, 505, 68);
          oval(cream, 540 + side * 64, 587, 149, 64, { rotation: side * -27 });
          oval(bg, 540 + side * 64, 587, 96, 27, { rotation: side * -27 });
        }
        for (let i = 0; i < 8; i++) {
          for (let j = 0; j < 3; j++) rect((i + j) % 2 ? leaf : cream, 300 + i * 60, 676 + j * 60, 60, 60);
        }
        rect(accent, 275, 622, 530, 62);
        rect(bg, 492, 622, 96, 234);
        rect(accent, 506, 622, 68, 234);
      });
    }, 4);

  social('cny-mandarins', 'CNY mandarin crate', 'Peti limau Tahun Baharu Cina', 'Instagram', 1080, 1080, '#C8102E', '#F2C14E',
    ({ group, line, rect, oval, disc, motif, t, bg, accent, slide }) => {
      const cream = '#FFF6DF', green = '#16382E', left = { align: 'left' };
      const [a, b, note] = [
        [t('GOLDEN', 'LIMAU'), t('GIFT', 'EMAS'), t('Mandarins for Chinese New Year', 'Hadiah Tahun Baharu Cina')],
        [t('EASY', 'MUDAH'), t('PEEL', 'DIKUPAS'), t('Little hands can help too', 'Si kecil pun boleh bantu')],
        ['RM 38.00', t('A CRATE', 'SEPETI'), t('12 mandarins in each crate', '12 biji limau mandarin sepeti')],
        [t('DM TO', 'TEMPAH'), t('ORDER', 'MELALUI DM'), t('Tell us how many crates', 'Beritahu kami berapa peti')],
      ][slide];
      rect(cream, 660, 0, 420, 860);
      line(`LIM KEE   /   0${slide + 1}`, 'mono', 36, cream, 72, 72, 540, 56, left);
      line(a, 'condensed', 236, cream, 72, 192, 550, 258, left);
      line(b, 'condensed', 236, cream, 72, 468, 550, 258, left);
      for (const [x, y, side] of [[851, 267, -1], [872, 646, 1]]) {
        group(`mandarin-${x}`, 'Mandarin orange', 'Limau mandarin', () => {
          oval(accent, x, y, 347, 298);
          oval('#FF692D', x - 9, y + 12, 322, 273);
          oval(green, x + side * 66, y - 145, 170, 60, { rotation: side * -30 });
          motif('flower', green, x, y - 103, 54, 36);
          for (let i = 0; i < 3; i++) disc(accent, x + 55 + 31 * i, y + 66 - i * 22, 14);
        });
      }
      rect(accent, 0, 860, 1080, 220);
      line(note, 'sans', 57, green, 72, 911, 936, 118, { weight: 820, ...left });
    }, 4);

  social('deepavali-lights', 'Deepavali lamp set', 'Set pelita Deepavali', 'Instagram', 1080, 1080, '#361654', '#F85B91',
    ({ group, line, rect, oval, disc, star, t, bg, accent, slide }) => {
      const gold = '#FFF1C9', violet = '#8442D7';
      const [title, detail] = [
        [t('Gifts of light', 'Hadiah cahaya'), t('Four clay lamps for Deepavali', 'Empat pelita tanah liat untuk Deepavali')],
        [t('Cotton wicks', 'Sumbu kapas'), t('Included in the lamp set', 'Disertakan dalam set pelita')],
        ['RM 32.00', t('A boxed set of four lamps', 'Empat pelita dalam satu kotak')],
        [t('Order by DM', 'Tempah melalui DM'), t('Send your name and pickup date', 'Nama dan tarikh pengambilan')],
      ][slide];
      line(`NILA   /   DEEPAVALI   /   0${slide + 1}`, 'sans', 31, gold, 72, 54, 936, 52, { tracking: 4 });
      group('lamp', 'Deepavali lamp', 'Pelita Deepavali', () => {
        for (let i = 0; i < 12; i++) {
          const angle = i * Math.PI / 6;
          oval(violet, 540 + 180 * Math.sin(angle), 407 - 180 * Math.cos(angle), 77, 190, { rotation: i * 30 });
        }
        disc(bg, 540, 407, 310);
        oval(accent, 540, 503, 574, 335);
        rect(bg, 242, 330, 596, 178);
        oval(accent, 540, 386, 129, 241);
        oval(gold, 540, 425, 72, 163);
        oval(gold, 540, 509, 575, 69);
        oval(bg, 540, 509, 500, 36);
        for (const x of [153, 927]) star(gold, x, 371, 94);
        for (const x of [445, 540, 635]) star(gold, x, 593, 48);
      });
      line(title, 'serif', 157, gold, 72, 706, 936, 173, { italic: true, weight: 580 });
      line(detail, 'sans', 51, gold, 72, 908, 936, 91, { weight: 650 });
    }, 4);

  social('ipoh-drip', 'Ipoh drip coffee', 'Kopi titis Ipoh', 'Instagram', 1080, 1080, '#FF692D', '#150F13',
    ({ group, line, rect, oval, disc, t, bg, accent, slide }) => {
      const paper = '#FFDFCF';
      const [title, detail] = [
        [t('DRIP COFFEE', 'KOPI TITIS'), t('Roasted in Ipoh', 'Disangai di Ipoh')],
        [t('JUST POUR', 'TUANG SAHAJA'), t('Hot water, a mug and one bag', 'Air panas, cawan, uncang')],
        ['RM 25.00', t('Ten drip bags per pack', 'Sepuluh uncang setiap pek')],
        [t('DM TO ORDER', 'TEMPAH MELALUI DM'), t('Choose a light or dark roast', 'Pilih sangai ringan atau gelap')],
      ][slide];
      rect(paper, 72, 72, 936, 936);
      line(`KOPI LORONG    /    IPOH    /    0${slide + 1}`, 'sans', 33, accent, 111, 99, 858, 58, { weight: 800, tracking: 3 });
      rect(accent, 112, 175, 856, 5);
      group('mug', 'Coffee mug', 'Cawan kopi', () => {
        oval(accent, 540, 737, 627, 101);
        oval(bg, 738, 596, 212, 178, { rotation: -25 });
        oval(paper, 738, 596, 143, 108, { rotation: -25 });
        oval(bg, 507, 549, 427, 392);
        rect(paper, 287, 334, 440, 173);
      });
      line(title, 'condensed', 222, accent, 108, 195, 864, 220);
      group('mug', 'Coffee mug', 'Cawan kopi', () => {
        oval(bg, 507, 506, 427, 118);
        oval(paper, 507, 506, 398, 94);
        oval(accent, 507, 515, 361, 70);
        for (let i = 0; i < 3; i++) rect(paper, 400, 605 + 22 * i, 214, 8);
      });
      for (const x of [72, 1008]) disc(bg, x, 840, 68);
      for (let i = 0; i < 17; i++) rect(accent, 112 + i * 51, 837, 36, 6);
      line(detail, 'sans', 54, accent, 112, 869, 856, 103, { weight: 850 });
    }, 4);

  social('batik-tote', 'Batik tote', 'Beg batik', 'Instagram', 1080, 1080, '#AFDFFF', '#275CF0',
    ({ group, line, rect, oval, disc, motif, t, bg, accent, slide }) => {
      const ink = '#132759', coral = '#FF6546', cream = '#FFF4D1', left = { align: 'left', weight: 900 };
      const [a, b, note] = [
        [t('Batik', 'Beg'), t('tote', 'batik'), t('Cotton from Kelantan', 'Kapas dari Kelantan')],
        [t('Room', 'Muat'), t('for A4', 'fail A4'), t('A pocket for your keys', 'Poket untuk kunci')],
        ['RM', '49', t('One cotton tote', 'Satu beg kapas')],
        [t('DM to', 'Tempah'), t('order', 'melalui DM'), t('Pick your favourite print', 'Pilih corak kegemaran anda')],
      ][slide];
      line('KAIN KOTA', 'sans', 36, ink, 72, 65, 600, 62, { ...left, tracking: 5 });
      line(`0${slide + 1} / 04`, 'mono', 34, ink, 746, 65, 262, 62, { align: 'right' });
      rect(ink, 72, 148, 936, 5);
      line(a, 'sans', 190, ink, 72, 314, 405, 206, left);
      line(b, 'sans', 190, ink, 72, 521, 405, 206, left);
      group('bag', 'Batik bag', 'Beg batik', () => {
        oval(accent, 783, 412, 275, 385);
        oval(bg, 783, 412, 216, 327);
        rect(ink, 558, 441, 450, 405);
        rect(accent, 558, 416, 450, 405);
        for (let i = 0; i < 9; i++) {
          const x = 639 + i % 3 * 144, y = 489 + Math.floor(i / 3) * 128;
          motif('flower', i % 2 ? cream : coral, x, y, 123, 123, { rotation: 10 * (slide + i) });
          disc(ink, x, y, 36);
        }
      });
      rect(ink, 72, 898, 936, 5);
      line(note, 'sans', 58, ink, 72, 922, 936, 91, { ...left, weight: 650 });
    }, 4);

  social('shopee-coffee', 'Coffee pouch', 'Pek kopi', 'Shopee', 1024, 1024, '#FFFFFF', '#F05B29',
    ({ group, rect, disc, oval, line, t, accent }) => {
      const ink = '#16382E', paper = '#FFF9DB';
      group('pouch', 'Coffee pouch', 'Pek kopi', () => {
        rect(ink, 198, 58, 628, 908);
        rect('#269572', 198, 58, 628, 47);
        rect('#269572', 198, 902, 628, 54);
        [74, 87, 920, 934].forEach(y => rect(ink, 216, y, 592, 4));
        rect(paper, 237, 154, 550, 704);
        line('BUKIT', 'condensed', 174, ink, 265, 180, 494, 178);
        line(t('GROUND COFFEE', 'KOPI KISAR'), 'sans', 34, ink, 260, 372, 504, 52, { weight: 800, tracking: 3 });
        disc(accent, 512, 573, 238);
        oval('#269572', 427, 663, 360, 180, { rotation: -18 });
        oval(ink, 599, 680, 350, 143, { rotation: 16 });
        line('250 g', 'sans', 33, ink, 312, 786, 400, 48);
      });
    });

  social('shopee-mug', 'Daisy mug', 'Mug daisi', 'Shopee', 1024, 1024, '#FFFFFF', '#1532DB',
    ({ group, rect, oval, disc, motif, line, t, accent, bg }) => {
      const glaze = '#D6D0FF';
      group('mug', 'Daisy mug', 'Mug daisi', () => {
        oval(accent, 765, 490, 418, 430);
        oval(bg, 775, 490, 264, 274);
        oval(accent, 405, 811, 596, 104);
        oval(glaze, 405, 748, 664, 190);
        rect(glaze, 73, 222, 664, 526);
        oval(accent, 405, 222, 684, 148);
        oval('#0E052F', 405, 218, 616, 99);
        oval(glaze, 405, 233, 552, 62);
        motif('flower', accent, 405, 554, 434, 434, { rotation: 12 });
        disc('#CDFF24', 405, 554, 168);
        line(t('Bloom', 'Mekar'), 'sans', 35, '#0E052F', 332, 524, 146, 60);
        rect(bg, 108, 319, 18, 293, { opacity: 65 });
      });
    });

  social('lazada-radio', 'Pocket radio', 'Radio poket', 'Lazada', 1200, 1200, '#FFFFFF', '#FF692D',
    ({ group, rect, oval, disc, line, t, accent }) => {
      const ink = '#150F13', cream = '#FFDFCF';
      group('radio', 'Pocket radio', 'Radio poket', () => {
        rect(ink, 214, 143, 772, 246);
        rect('#FFFFFF', 267, 199, 666, 190);
        [165, 898].forEach(x => rect(ink, x, 989, 137, 66));
        rect('#C22157', 78, 343, 1044, 674);
        rect(accent, 78, 319, 1044, 667);
        disc(ink, 419, 652, 571);
        [490, 429, 366, 289].forEach(d => {
          disc('#C22157', 419, 652, d);
          disc(ink, 419, 652, d - 10);
        });
        disc(cream, 419, 652, 190);
        line(t('Wave', 'Irama'), 'sans', 45, ink, 334, 613, 170, 78);
        rect(ink, 752, 400, 310, 139);
        for (let i = 0; i < 13; i++) rect(cream, 784 + i * 20, 428, 5, i % 3 ? 28 : 56);
        rect(accent, 938, 413, 10, 109);
        [658, 853].forEach((y, i) => {
          disc(ink, 906, y + 9, 168);
          disc(cream, 906, y, 144);
          oval(ink, 906, y, 16, 119, { rotation: i ? -32 : 44 });
        });
      });
    });

  social('lazada-wash', 'Rose hand wash', 'Sabun tangan mawar', 'Lazada', 1200, 1200, '#FFFFFF', '#FF92C5',
    ({ group, rect, oval, disc, motif, line, t, accent }) => {
      const ink = '#410B26', berry = '#800C45', cream = '#FFF6D7';
      group('bottle', 'Hand wash bottle', 'Botol sabun tangan', () => {
        rect(ink, 550, 94, 100, 149);
        rect(ink, 283, 65, 433, 66);
        rect(ink, 283, 128, 60, 39);
        oval(berry, 600, 436, 604, 312);
        rect(berry, 298, 436, 604, 614);
        oval(berry, 600, 1050, 604, 162);
        rect(ink, 457, 213, 286, 118);
        for (let i = 0; i < 12; i++) rect(berry, 475 + 22 * i, 227, 7, 90);
        rect(accent, 298, 467, 604, 523);
        motif('flower', ink, 600, 592, 187, 187);
        disc('#FFDA47', 600, 592, 52);
        line(t('Rose', 'Mawar'), 'serif', 149, ink, 322, 690, 556, 159, { italic: true });
        line(t('HAND WASH', 'SABUN TANGAN'), 'sans', 34, ink, 326, 872, 548, 60, { tracking: 4, weight: 750 });
        line('500 ml', 'sans', 32, cream, 400, 1016, 400, 52);
      });
    });

  social('whatsapp-doughnuts', 'Doughnut box', 'Kotak donat', 'WhatsApp', 1080, 1080, '#FF92C5', '#410B26',
    ({ group, rect, disc, line, t, accent }) => {
      const cream = '#FFF6D7', jam = '#800C45', gold = '#FFDA47';
      line(t('DOUGHNUTS', 'DONAT'), 'condensed', 211, accent, 72, 54, 936, 220);
      group('tray', 'Doughnut tray', 'Dulang donat', () => {
        rect(accent, 88, 320, 936, 552);
        rect(cream, 72, 304, 936, 552);
        for (let i = 0; i < 6; i++) {
          const x = 240 + 300 * (i % 3), y = i < 3 ? 448 : 712;
          disc('#FF5A19', x, y + 9, 241);
          disc(i % 2 ? jam : gold, x, y, 235);
          disc(accent, x, y, 76);
          disc(cream, x, y + 6, 63);
          for (let j = 0; j < 7; j++) {
            const a = j * 2 * Math.PI / 7 + i;
            rect(i % 2 ? gold : jam, x + 78 * Math.cos(a) - 15, y + 78 * Math.sin(a) - 5, 30, 10, { rotation: j * 71 });
          }
        }
      });
      line(t('Box of 6', '6 biji sekotak'), 'sans', 56, accent, 72, 912, 587, 96, { align: 'left', weight: 700 });
      line('RM 18.00', 'condensed', 96, accent, 680, 896, 328, 124, { align: 'right' });
    });

  social('whatsapp-tote', 'Sun tote', 'Beg tote suria', 'WhatsApp', 1080, 1080, '#16382E', '#FFE49A',
    ({ group, rect, oval, disc, line, t, bg, accent }) => {
      const paper = '#FFF9DB';
      group('tote', 'Sun tote', 'Beg tote suria', () => {
        oval(paper, 716, 335, 360, 512);
        oval(bg, 716, 335, 270, 422);
        rect(accent, 426, 365, 582, 629);
        rect(paper, 426, 365, 582, 603);
        [536, 851].forEach(x => rect(accent, x, 365, 45, 86));
        disc('#F05B29', 717, 664, 398);
        [8, 16, 24, 32, 40].forEach((h, i) => rect(paper, 511, 659 + i * 46, 412, h));
      });
      line(t('Canvas', 'Beg'), 'serif', 90, paper, 72, 325, 306, 123, { align: 'left' });
      line(t('tote', 'tote'), 'serif', 145, accent, 72, 451, 330, 157, { align: 'left', italic: true });
      line(t('Cotton', 'Kapas'), 'sans', 43, paper, 72, 653, 320, 62, { align: 'left' });
      line('RM 32.00', 'sans', 91, accent, 72, 866, 331, 128, { align: 'left', weight: 800 });
    });

  social('whatsapp-cactus', 'Mini cactus', 'Kaktus mini', 'WhatsApp', 1080, 1080, '#FFF9DB', '#F05B29',
    ({ group, rect, oval, disc, motif, line, t, bg, accent }) => {
      const green = '#269572', ink = '#16382E';
      line(t('Mini cactus', 'Kaktus mini'), 'serif', 144, ink, 72, 62, 936, 172, { weight: 680 });
      group('cactus', 'Potted cactus', 'Kaktus dalam pasu', () => {
        disc('#FFE49A', 540, 587, 669);
        oval(ink, 536, 934, 632, 80);
        oval(ink, 430, 530, 190, 303, { rotation: -42 });
        oval(green, 610, 483, 208, 363, { rotation: 28 });
        oval(green, 506, 612, 249, 320);
        [[400,487], [469,560], [537,532], [600,442], [661,398], [500,624], [615,511]].forEach(([x,y]) => disc(bg, x, y, 14));
        motif('flower', accent, 657, 322, 146, 146);
        disc(ink, 657, 322, 40);
        rect(accent, 364, 706, 352, 227);
        rect('#972D16', 364, 723, 352, 27);
        rect(accent, 328, 659, 424, 67);
        for (let i = 0; i < 7; i++) rect('#972D16', 390 + 46 * i, 782, 24, 119);
      });
      group('price', 'Price badge', 'Lencana harga', () => {
        disc(ink, 869, 644, 264);
        line('RM 12.00', 'sans', 46, bg, 755, 591, 228, 106, { weight: 850 });
      });
    });

  social('whatsapp-vinyl', 'Vinyl record', 'Piring hitam', 'WhatsApp', 1080, 1080, '#141317', '#D1FE21',
    ({ group, rect, disc, line, star, t, bg, accent }) => {
      const lilac = '#B69AFF', paper = '#F1EDE8';
      line(t('VINYL', 'PIRING HITAM'), 'condensed', 104, paper, 72, 56, 590, 133, { align: 'left' });
      line('RM 85.00', 'condensed', 75, accent, 688, 56, 320, 133, { align: 'right' });
      group('record', 'Record and sleeve', 'Piring hitam dan sarung', () => {
        disc(lilac, 682, 556, 652);
        disc(bg, 682, 556, 644);
        for (let i = 0; i < 9; i++) {
          disc(lilac, 682, 556, 610 - 38 * i);
          disc(bg, 682, 556, 606 - 38 * i);
        }
        disc(accent, 682, 556, 242);
        disc(bg, 682, 556, 29);
        rect(lilac, 72, 270, 572, 572);
        for (let i = 0; i < 6; i++) star(i % 2 ? accent : bg, 358, 556, 559 - 81 * i, i * 14);
      });
      line(t('12-inch LP', 'LP 12 inci'), 'sans', 42, paper, 72, 928, 532, 80, { align: 'left' });
      line('33 RPM', 'sans', 42, paper, 669, 928, 339, 80, { align: 'right', tracking: 4 });
    });

  social('facebook-florist', 'Florist cover photo', 'Foto muka depan kedai bunga', 'Facebook', 1640, 720, '#FFEBE1', '#83113E',
    ({ group, line, oval, disc, motif, t, accent }) => {
      const green = '#12634D', orange = '#FD5D2E';
      for (const side of [-1, 1]) {
        const x = 820 + side * 618;
        group(`flower-${side}`, 'Flower', 'Bunga', () => {
          oval(green, x, 412, 17, 508, { rotation: side * 12 });
          oval(green, x + side * 89, 468, 116, 270, { rotation: side * 48 });
          oval(green, x - side * 101, 536, 104, 222, { rotation: -side * 41 });
          motif('flower', side < 0 ? orange : accent, x + side * 41, 198, 312, 312, { rotation: side * 16 });
          disc('#FFCF29', x + side * 41, 198, 98);
        });
      }
      line('PETALING JAYA', 'sans', 46, green, 430, 146, 780, 55, { weight: 800, tracking: 9 });
      line('Seroja', 'serif', 244, accent, 375, 202, 890, 279, { italic: true, weight: 700 });
      line(t('Fresh bouquets every day', 'Sejambak bunga segar setiap hari'), 'sans', 48, green, 386, 522, 868, 74);
    });

  social('facebook-jazz', 'Jazz night event', 'Acara malam jaz', 'Facebook', 1920, 1005, '#171535', '#FFA642',
    ({ group, line, rect, disc, star, t, bg, accent }) => {
      const paper = '#FFF2D9', violet = '#9378FD', left = { align: 'left' };
      group('record', 'Jazz record', 'Piring hitam jaz', () => {
        disc(violet, 1444, 503, 844);
        disc(bg, 1444, 503, 762);
        for (let d = 702; d > 390; d -= 65) {
          disc(violet, 1444, 503, d);
          disc(bg, 1444, 503, d - 6);
        }
        disc(accent, 1444, 503, 340);
        disc(bg, 1444, 503, 52);
        star(paper, 1172, 208, 218, 16);
        star(paper, 1748, 774, 152, -8);
      });
      line('PENTAS   /   IPOH', 'sans', 53, paper, 106, 106, 822, 72, { ...left, tracking: 6 });
      line(t('JAZZ', 'MALAM'), 'condensed', 249, accent, 96, 213, 854, 269, left);
      line(t('NIGHT', 'JAZ'), 'condensed', 249, paper, 96, 474, 854, 269, left);
      rect(violet, 106, 788, 802, 6);
      line(t('14 JUN / 8 PM / RM 35.00', '14 JUN / 8 MLM / RM 35.00'), 'sans', 68, paper, 106, 815, 922, 103, { ...left, weight: 750 });
    });

  social('google-tailor', 'Google tailor testimonial', 'Testimoni kedai jahit', 'Google Business', 1200, 900, '#FFF5D9', '#163E36',
    ({ group, line, rect, oval, t, accent }) => {
      const red = '#B8391F', gold = '#FFBA40', left = { align: 'left' };
      rect(accent, 0, 0, 1200, 128);
      line('JAHITAN RINA', 'sans', 36, gold, 74, 32, 520, 64, { ...left, tracking: 5, weight: 800 });
      line(t('Customer review', 'Ulasan pelanggan'), 'sans', 36, '#FFFFFF', 640, 32, 486, 64, { align: 'right' });
      group('spool', 'Thread spool', 'Gelendong benang', () => {
        oval(accent, 948, 350, 288, 80);
        rect(red, 837, 351, 222, 233);
        for (let i = 0; i < 11; i++) rect(gold, 837, 369 + 19 * i, 222, 5);
        oval(accent, 948, 586, 288, 80);
        oval(gold, 948, 337, 288, 80);
        oval(accent, 948, 337, 96, 30);
      });
      line(t('“My baju kurung', '“Baju kurung saya'), 'serif', 89, accent, 72, 254, 682, 119, left);
      line(t('fits perfectly.', 'ngam betul.'), 'serif', 89, accent, 72, 381, 682, 119, left);
      line(t('So neat!”', 'Jahitan kemas!”'), 'serif', 89, red, 72, 508, 682, 119, { ...left, italic: true });
      rect(accent, 74, 710, 1052, 4);
      line('Nadia   /   Shah Alam', 'sans', 43, accent, 74, 747, 1052, 76, { ...left, weight: 700 });
    });

  social('google-breakfast', 'Breakfast hours', 'Waktu sarapan', 'Google Business', 1200, 900, '#FFCD47', '#35211B',
    ({ group, line, rect, oval, disc, t, accent }) => {
      const paper = '#FFFAEA';
      line(t('BREAKFAST', 'SARAPAN'), 'condensed', 174, accent, 64, 41, 1072, 196);
      group('breakfast', 'Breakfast plate', 'Pinggan sarapan', () => {
        disc(accent, 355, 543, 510);
        disc(paper, 355, 533, 504);
        disc('#F6DFA6', 355, 533, 424);
        rect('#9C401D', 215, 439, 280, 249);
        oval('#9C401D', 355, 439, 330, 170);
        rect('#F49339', 236, 439, 238, 228);
        oval('#F49339', 355, 439, 284, 126);
        oval(paper, 355, 521, 210, 233, { rotation: 36 });
        disc('#FFAB00', 368, 503, 119);
        oval(paper, 390, 478, 34, 17, { rotation: 28 });
      });
      line(t('Every day', 'Setiap hari'), 'sans', 74, accent, 642, 338, 482, 113, { italic: true });
      rect(accent, 662, 476, 442, 5);
      line('7:00 – 11:00', 'condensed', 100, accent, 642, 507, 482, 133);
      line(t('IN THE MORNING', 'PAGI'), 'sans', 33, accent, 642, 655, 482, 58, { tracking: 4, weight: 800 });
    });

  social('shopee-1212', '12.12 gift sale', 'Jualan hadiah 12.12', 'Shopee', 1200, 600, '#BD1536', '#FFE547',
    ({ group, line, rect, oval, star, t, bg, accent }) => {
      const paper = '#FFF4DC', pink = '#FF99BA';
      line('12.12', 'condensed', 242, paper, 58, 44, 565, 261);
      line(t('30% off gifts', 'Diskaun hadiah 30%'), 'sans', 64, accent, 48, 319, 585, 86, { weight: 850 });
      rect(accent, 144, 445, 393, 97);
      line(t('Shop now', 'Beli sekarang'), 'sans', 43, bg, 160, 458, 361, 71, { weight: 800 });
      group('gift', 'Gift box', 'Kotak hadiah', () => {
        for (const side of [-1, 1]) {
          oval(accent, 903 + side * 64, 153, 176, 94, { rotation: -side * 39 });
          oval(bg, 903 + side * 64, 153, 115, 44, { rotation: -side * 39 });
        }
        rect(pink, 724, 250, 358, 271);
        rect('#E9446C', 724, 250, 358, 49);
        rect(paper, 699, 198, 408, 80);
        rect(accent, 866, 198, 74, 323);
        star(paper, 700, 101, 87, 17);
        star(accent, 1123, 412, 108, -12);
      });
    });

  social('shopee-citrus', 'Citrus soap duo', 'Duo sabun sitrus', 'Shopee', 1200, 600, '#DFF5CA', '#064936',
    ({ group, line, rect, oval, disc, t, accent }) => {
      const paper = '#FFFAE9', orange = '#FF7026', left = { align: 'left' };
      group('soap', 'Soap duo', 'Duo sabun', () => {
        oval(accent, 298, 493, 504, 68);
        [orange, '#FFCF39'].forEach((fill, i) => {
          const x = 75 + i * 48, y = 99 + i * 199;
          rect(fill, x, y, 390, 196);
          rect(paper, x + 105, y, 180, 196);
          disc(fill, x + 195, y + 105, 116);
          oval(accent, x + 222, y + 46, 75, 31, { rotation: -26 });
        });
      });
      line(t('Citrus soap', 'Sabun sitrus'), 'sans', 69, accent, 599, 98, 547, 134, { ...left, italic: true });
      line(t('Orange & lemon', 'Oren dan lemon'), 'sans', 45, accent, 601, 243, 530, 67, left);
      rect(accent, 601, 343, 523, 4);
      line(t('2 for RM 18.00', '2 ketul RM 18.00'), 'condensed', 124, accent, 599, 376, 535, 127, left);
    });

  social('lazada-headphones', 'Headphone offer', 'Promosi fon kepala', 'Lazada', 1200, 400, '#211142', '#60F8DA',
    ({ group, line, rect, disc, t, bg, accent }) => {
      const violet = '#987AFF', paper = '#F8F2FF', left = { align: 'left' };
      for (let i = 0; i < 15; i++) {
        const h = [40, 100, 170, 112, 60][i % 5];
        rect(violet, 52 + 26 * i, 216 - h / 2, 10, h);
      }
      group('headphones', 'Headphones', 'Fon kepala', () => {
        disc(accent, 239, 186, 300);
        disc(bg, 239, 186, 244);
        rect(bg, 89, 186, 300, 172);
        for (const x of [89, 361]) {
          rect(accent, x, 180, 28, 112);
          rect(violet, x - 17, 223, 62, 112);
          rect(paper, x < 239 ? x + 35 : x - 41, 206, 34, 146);
        }
      });
      line(t('WIRELESS', 'TANPA WAYAR'), 'sans', 35, accent, 486, 66, 620, 47, { ...left, tracking: 5 });
      line(t('HEADPHONES', 'FON KEPALA'), 'condensed', 116, paper, 482, 122, 662, 137, left);
      line('RM 89.00', 'sans', 56, accent, 484, 268, 247, 83, { ...left, weight: 850 });
      rect(accent, 741, 266, 413, 88);
      line(t('Shop now', 'Beli sekarang'), 'sans', 55, bg, 750, 268, 395, 84, { weight: 800 });
    });

})();

function socialPreview(t) {
  let language = lang, slide = 0;
  const pages = Array.from({ length: t.slides }, (_, i) => i);
  const choice = (id, label) => button('social-' + id, label, '', 'border');
  dialog(language === 'ms' ? t.nameMs : t.name, '<div id="socialContent"><div class="templatePreview"><img alt=""></div>' +
    '<p id="socialInfo" aria-live="polite"></p><p class="sub" id="socialSample"></p>' +
    '<div class="socialChoices" id="socialLanguages" role="group">' + choice('en', 'English') + choice('ms', 'Bahasa Melayu') + '</div>' +
    (t.slides > 1 ? '<div class="socialChoices" id="socialSlides" role="group">' + pages.map(i => choice(i, String(i + 1))).join('') + '</div>' : '') +
    '</div>' + button('newFromTemplate', '', 'plus', 'primary'), language);
  for (const l of langs) $('social-' + l).lang = l;
  const img = $('dialogBody').querySelector('img');
  const build = i => t.build(make(row(), language, t.preferredSize), i);
  const previews = new Map();
  function show() {
    const ms = uiLanguage === 'ms';
    $('modal').lang = uiLanguage;
    $('close').setAttribute('aria-label', ms ? 'Tutup' : 'Close');
    $('socialLanguages').setAttribute('aria-label', ms ? 'Bahasa' : 'Language');
    if (t.slides > 1) $('socialSlides').setAttribute('aria-label', ms ? 'Slaid' : 'Slides');
    $('socialSample').textContent = ms ?
      'Harga, teks dan grafik hanyalah contoh. Gantikan sebelum disiarkan.' :
      'Prices, text and artwork are samples. Replace them before posting.';
    const key = language + slide;
    if (!previews.has(key)) previews.set(key, thumbSvg(render(build(slide))));
    img.src = previews.get(key);
    $('dialogTitle').textContent = img.alt = ms ? t.nameMs : t.name;
    const label = ms ? 'Slaid' : 'Slide';
    const platform = templateCategory(t.category, uiLanguage);
    $('socialInfo').textContent = `${platform} · ${t.width} × ${t.height} px` +
      (t.slides > 1 ? ` · ${label} ${slide + 1}/${t.slides}` : '');
    for (const id of [...langs, ...(t.slides > 1 ? pages : [])]) {
      const selected = id === language || id === slide;
      const b = $('social-' + id);
      if (typeof id === 'number') b.setAttribute('aria-label', `${label} ${id + 1}`);
      b.setAttribute('aria-pressed', selected);
      b.className = selected ? 'primary' : 'border';
    }
    $('newFromTemplate').textContent = ms ? `Tambah ${t.slides} papan seni` :
      `Add ${t.slides} artboard${t.slides > 1 ? 's' : ''}`;
    const focused = document.activeElement;
    if (focused?.closest('.socialChoices') && getComputedStyle($('socialContent')).overflowY === 'auto')
      focused.scrollIntoView({ block: 'nearest' });
  }
  for (const l of langs) act('social-' + l, () => { language = l; show(); });
  if (t.slides > 1) for (const i of pages) act('social-' + i, () => { slide = i; show(); });
  act('newFromTemplate', () => {
    const name = language === 'ms' ? t.nameMs : t.name;
    const pieces = pages.map(i => independentCopy(build(i), name + (t.slides > 1 ? ' ' + (i + 1) : '')));
    const set = t.slides > 1 ? uid() : null;
    pieces.forEach(({ product }, slide) => {
      delete product.carousel;
      if (set) product.carousel = { id: set, slide, sku: product.sku };
    });
    closeDialog();
    insertBoardSet(pieces);
  });
  show();
}
