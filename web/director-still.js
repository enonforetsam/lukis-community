// A fixed studio, three lighting setups and five original still lifes. The
// generated SVG is rasterised in a separate 1080 x 1350 image. Keep the upper
// centre clear for Lukis's live wordmark and type. Never accept user markup.
function directorStill(plan) {
  const accent = typeof plan?.accent === 'string' && /^#[0-9a-f]{6}$/i.test(plan.accent)
    ? plan.accent : '#e26930';
  const blue = plan?.light === 'blue', dusk = plan?.light === 'sunset';
  const [sky, wall, shade, glow, floor, ink] = blue
    ? ['#d3d9fc', '#6484c9', '#233069', '#dbf7ff', '#799add', '#101233']
    : dusk
      ? ['#ffe3c3', '#ed906e', '#963d4e', '#ffefbe', '#f8ad76', '#47192d']
      : ['#fff9ea', '#e8cbb0', '#a77b60', '#ffffef', '#f6dbbb', '#432b2b'];
  const mix = (a, b, ratio) => '#' + [1, 3, 5].map((i) =>
    Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - ratio) +
      parseInt(b.slice(i, i + 2), 16) * ratio).toString(16).padStart(2, '0')).join('');
  const color = mix(accent, wall, .14), deep = mix(color, ink, .67), pale = mix(color, glow, .68);
  const white = '#ffffff';
  let seed = Number.isInteger(plan?.seed) && plan.seed > 0 && plan.seed <= 9999 ? plan.seed : 1;
  const random = (min, max) => {
    seed = seed * 16807 % 2147483647;
    return min + Math.floor((max - min + 1) * seed / 2147483647);
  };
  const repeat = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join('');
  let defs = '';
  function paint(id, colors, mode = 'x') {
    const tag = mode === 'r' ? 'radialGradient' : 'linearGradient';
    const axis = mode === 'r' ? 'cx="30%" cy="23%" r="83%"'
      : mode === 'y' ? 'x2="0" y2="1"' : mode === 'd' ? 'x2="1" y2="1"' : '';
    defs += `<${tag} id="ls-${id}" ${axis}>` +
      colors.map((c, i) => `<stop offset="${i / (colors.length - 1)}" stop-color="${c}"/>`).join('') +
      `</${tag}>`;
    return 'url(#ls-' + id + ')';
  }
  const path = (d, fill, opacity = 1) => `<path d="${d}" fill="${fill}" opacity="${opacity}"/>`;
  const line = (d, stroke, width, opacity = 1) =>
    `<path d="${d}" stroke="${stroke}" stroke-width="${width}" fill="none" stroke-linecap="round" stroke-linejoin="round" opacity="${opacity}"/>`;
  const oval = (x, y, rx, ry, fill, opacity = 1) =>
    `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}" opacity="${opacity}"/>`;
  const box = (x, y, w, h, r, fill, opacity = 1) =>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" opacity="${opacity}"/>`;
  const group = (transform, content) => `<g transform="${transform}">${content}</g>`;
  defs += `<radialGradient id="ls-shadow"><stop offset="0" stop-color="${ink}" stop-opacity=".59"/>` +
    `<stop offset=".65" stop-color="${ink}" stop-opacity=".25"/><stop offset="1" stop-color="${ink}" stop-opacity="0"/></radialGradient>`;
  const shadow = (x, y, radius, h) => oval(x, y, radius, h, 'url(#ls-shadow)');
  const metal = paint('metal', [ink, '#987754', glow, '#ca9b64', '#f9cd93', '#925730', ink, '#dca975']);
  const porcelain = paint('porcelain', [wall, glow, white, sky, floor, shade, wall]);
  const fruit = paint('fruit', [glow, '#f6b938', '#ff7c1d', '#db3d16'], 'r');
  const leaf = paint('green', ['#bbe152', '#54964f', '#105743', '#0b423f'], 'd');
  const pearl = paint('pearl', [white, pale, color, deep, ink], 'r');

  function sprig(x, y, angle, size) {
    return group(`translate(${x} ${y}) rotate(${angle}) scale(${size})`,
      path('M0 0Q-65 -76 2 -174Q68 -52 0 0', leaf) +
      path('M0 0Q-10 -85 2 -174Q68 -52 0 0', '#123e33', .28) +
      line('M0 0Q-10 -85 2 -172', '#e2e976', 1.8, .65));
  }

  function coffee() {
    const crema = paint('crema', ['#6b311b', '#cd732b', '#eeb86a', '#9c4f1f'], 'd');
    const glaze = paint('glaze', [deep, color, mix(color, glow, .32), color, deep, ink, deep]);
    const bean = paint('bean', ['#cf8056', '#904524', '#582919', '#2f1914'], 'r');
    function roast(x, y, angle) {
      return shadow(x + 9, y + 12, 39, 14) + group(`translate(${x} ${y}) rotate(${angle})`,
        oval(0, 0, 32, 18, bean) + line('M-29 0C0 -14 -1 13 30 -1', '#32120c', 5) +
        line('M-25 -3Q-13 -10 5 -2', '#d69168', 1.8));
    }
    return shadow(44, 1069, 402, 82) +
      oval(0, 1020, 366, 116, porcelain) + oval(0, 1005, 367, 109, sky) +
      oval(0, 1002, 349, 98, paint('dish', [glow, floor, wall], 'y')) +
      shadow(41, 1001, 278, 86) +
      line('M211 823C412 709 418 946 169 950', deep, 58) +
      line('M211 811C410 704 402 916 170 940', glaze, 47) +
      line('M238 803Q340 748 354 835', pale, 5, .74) +
      oval(0, 983, 139, 53, deep) +
      path('M-248 751C-242 910 -177 1018 0 1018S242 910 248 751Z', glaze) +
      path('M-227 799Q-211 945 -78 987Q-166 947 -174 839Z', glow, .18) +
      line('M-226 817Q-208 926 -136 957', glow, 5, .53) +
      oval(0, 748, 248, 130, porcelain) +
      oval(0, 748, 233, 116, '#642c12') +
      oval(0, 754, 228, 107, crema) +
      oval(0, 755, 218, 101, '#ac5624') +
      oval(0, 757, 213, 98, crema) +
      group('translate(0 752) scale(1 .51) rotate(-16)',
        repeat(6, (i) => group(`translate(0 ${46 - i * 25}) scale(${1 - i * .115})`,
          path('M0 71C-186 61 -200 -73 -106 -57Q-39 -49 0 -5Q39 -49 106 -57C200 -73 186 61 0 71', glow) +
          path('M0 49Q-134 34 -142 -34C-99 -5 -68 -56 0 -8C68 -56 99 -5 142 -34Q134 34 0 49', '#c67838'))) +
        path('M0 -51C-111 -94 -58 -164 0 -113C58 -164 111 -94 0 -51M0 -92Q22 14 -2 164Q-6 23 0 -92', glow)) +
      repeat(36, () => {
        const a = random(0, 628) / 100, d = random(179, 208);
        return oval(Math.round(Math.cos(a) * d), 755 + Math.round(Math.sin(a) * d / 2.16), 2, 1.3, glow, .74);
      }) +
      line('M-155 680C-154 600 -90 619 -114 526M89 670C42 590 121 587 107 511', white, 5, .42) +
      roast(-259, 1009, -12) + roast(-299, 1047, 31) + roast(240, 1100, 16);
  }

  function citrus(x, y, scale) {
    return group(`translate(${x} ${y}) scale(${scale})`,
      oval(0, 0, 100, 100, '#de571c') + oval(-2, -3, 98, 98, '#ffb626') +
      oval(-2, -3, 92, 92, '#ffefaf') +
      repeat(10, (i) => group(`translate(-2 -3) rotate(${i * 36})`,
        path('M0 -6L-24 -78Q-26 -91 0 -86Q26 -91 24 -78Z', fruit) +
        line('M-2 -20L-10 -74M4 -39L12 -79', '#fff4c4', 2.6, .63))) +
      oval(-2, -3, 7, 7, glow));
  }

  function drink() {
    const soda = paint('soda', ['#ffbc4a', '#fcdf89', '#ffab28', color, '#bb3d1f', '#ff9537']);
    const ice = paint('ice', [white, '#fff8c6', '#ffc961', '#f08d16'], 'd');
    const glass = paint('glass', [white, pale, sky, white, '#a0bcb9', ink, white]);
    return shadow(64, 1114, 284, 64) +
      sprig(-47, 688, -47, 1.19) + sprig(-92, 650, -4, .89) +
      citrus(132, 633, .99) +
      path('M-172 667L-129 1095C-124 1152 124 1152 129 1095L172 667Z', glass, .85) +
      oval(0, 666, 172, 44, sky, .78) +
      path('M-157 709L-117 1084C-102 1126 102 1126 117 1084L157 709Z', soda) +
      oval(0, 709, 157, 42, fruit) +
      repeat(6, (i) => group(`translate(${(i % 3 - 1) * 85} ${680 + Math.floor(i / 3) * 79}) rotate(${random(-24, 24)})`,
        box(-43, -37, 85, 77, 13, ice, .92) +
        line('M-38 18V-21Q-38 -31 -28 -31H15', white, 4, .85))) +
      repeat(66, () => {
        const x = random(-107, 107), y = random(799, 1076), r = random(2, 7);
        return oval(x, y, r, r, white, .32) + oval(x - 1, y - 2, r / 2, r / 2, white, .72);
      }) +
      path('M-141 682L-101 1082Q-91 1091 -76 1093L-108 698Z', white, .49) +
      path('M143 676L104 1082L72 1094L90 701Z', '#933114', .18) +
      line('M-150 692L-113 1086M141 704L119 963', white, 5, .87) +
      line('M-172 665C-172 726 172 726 172 665M-172 665C-172 608 172 608 172 665', white, 3.5, .92) +
      line('M-117 1095C-105 1131 105 1131 117 1095', white, 5, .8) +
      shadow(-170, 1112, 132, 27) + sprig(-176, 1099, -67, .88) + citrus(-193, 1029, 1.03);
  }

  function cosmetic() {
    const vessel = paint('vessel', [deep, color, pale, color, color, deep, ink, color]);
    const drop = paint('drop', [white, '#fce89d', '#ea8f2b', '#8a3a0a', '#ffbe4b'], 'r');
    return shadow(37, 1110, 296, 64) +
      line('M-120 1089Q-293 829 -182 640', '#375836', 6) +
      sprig(-218, 785, -28, 1.22) + sprig(-216, 843, 24, 1.14) +
      sprig(-216, 898, -57, 1.12) + sprig(-211, 939, -81, 1.2) +
      sprig(-201, 1009, -32, .9) +
      box(-48, 511, 96, 178, 47, paint('pipette', [ink, '#696260', '#2a2026', '#100e19'])) +
      line('M-28 592V554Q-28 534 -12 530', white, 7, .44) +
      box(-85, 694, 170, 92, 7, deep) +
      box(-98, 628, 196, 92, 10, metal) +
      repeat(34, (i) => box(-94 + i * 5.65, 636, 2, 77, 1, ink, .38)) +
      box(-97, 710, 194, 13, 4, metal) + box(-96, 713, 192, 2, 1, glow) +
      path('M-83 721C-83 764 -162 731 -162 821V1077Q-162 1137 -111 1137H111Q162 1137 162 1077V821C162 731 83 764 83 721Z', vessel) +
      box(-153, 798, 306, 330, 38, paint('serum', [pale, color, deep, ink], 'y'), .4) +
      path('M-144 1110Q-131 1127 -101 1127H101Q131 1127 144 1110C107 1077 -107 1077 -144 1110', metal, .67) +
      box(-142, 808, 9, 268, 5, white, .8) + box(-123, 793, 25, 300, 12, glow, .4) +
      box(136, 809, 5, 266, 2, glow, .5) +
      line('M-139 792Q-131 768 -89 764', glow, 6, .87) +
      line('M-130 1115Q-76 1133 113 1120', glow, 4, .64) +
      repeat(3, (i) => {
        const r = [48, 26, 13][i];
        return oval([264, 207, 271][i], [944, 849, 784][i], r, r, drop);
      });
  }

  function phone() {
    const steel = paint('steel', [ink, '#ccd6df', '#4a566c', white, '#919eaf', ink], 'd');
    const screen = paint('screen', [ink, deep, color, pale], 'd');
    defs += '<clipPath id="ls-phone"><rect x="-152" y="531" width="304" height="580" rx="44"/></clipPath>';
    return shadow(56, 1132, 272, 48) +
      oval(271, 782, 104, 104, pearl) + oval(-288, 638, 36, 36, pearl) +
      group('rotate(-13 0 820)',
        box(-155, 515, 338, 612, 55, steel) +
        box(180, 712, 6, 81, 3, steel) +
        box(-169, 515, 338, 612, 56, '#090d16') +
        box(-166, 518, 332, 606, 54, steel) +
        box(-162, 521, 324, 600, 51, '#070910') +
        '<g clip-path="url(#ls-phone)">' +
        box(-152, 531, 304, 580, 44, screen) +
        oval(101, 879, 239, 239, paint('sun', [pale, color, deep], 'r')) +
        oval(-112, 1101, 282, 280, paint('swell', [glow, color, deep, ink], 'd')) +
        repeat(16, (i) => line(`M-191 ${676 + i * 9}C-28 ${529 + i * 24} 61 ${914 + i * 4} 293 ${698 + i * 14}`, pale, 2, .56)) +
        path('M-169 526H164L-169 891Z', white, .12) + '</g>' +
        box(-48, 545, 96, 26, 13, '#080a12') + oval(33, 558, 6, 6, '#22344a') +
        box(-50, 1094, 100, 4, 2, white)) +
      shadow(-214, 1102, 110, 32) + oval(-224, 1036, 82, 82, pearl);
  }

  function abstract() {
    function ribbon(id, d, light, mid, dark) {
      return line(d, paint(id + 'base', [mid, light, dark, mid], 'd'), 117) +
        line(d, paint(id + 'face', [light, mid, dark, light], 'y'), 90, .67) +
        line(d, paint(id + 'glint', [white, light, mid, dark], 'x'), 39, .33);
    }
    const top = ribbon('top', 'M-107 610A210 210 0 1 0 -106.99 610Z', pale, color, deep);
    const bottom = ribbon('lower', 'M107 610A210 210 0 1 0 107.01 610Z', white, floor, shade);
    // Flip the order at the empty space between the two crossings.
    defs += '<clipPath id="ls-over"><rect x="-410" y="500" width="820" height="320"/></clipPath>';
    return shadow(24, 1110, 355, 73) +
      group('rotate(-26 0 820)', top + bottom + '<g clip-path="url(#ls-over)">' + top + '</g>') +
      shadow(-283, 1094, 89, 30) + oval(-295, 1040, 71, 71, pearl) +
      oval(281, 626, 49, 49, pearl) + oval(241, 518, 18, 18, pearl);
  }

  const right = plan?.focal === 'right';
  // Warm up the generator so consecutive short seeds span the full range.
  random(0, 1);
  const x = (right ? 596 : 484) + random(-25, 25);
  const disk = random(-107, 134), shelf = random(-70, 52);
  const back = paint('back', [sky, mix(sky, wall, .2), wall, shade], 'y');
  const arch = paint('arch', [glow, floor, wall], 'd');
  const base = paint('base', [shade, deep, ink, shade]);
  const top = paint('top', [glow, floor, wall, shade], 'd');
  const set = oval(disk, 837, 348, 348, arch) +
    path('M-700 902L-700 320L-188 1008H-700Z', shade, .41) +
    path('M700 412L314 1012H700Z', deep, .21) +
    path('M-730 1092H742V1360H-730Z', base) +
    oval(shelf, 1092, 670, 178, glow) + oval(shelf, 1090, 670, 173, top) +
    repeat(24, () => {
      const a = random(305, 406) * (random(0, 1) ? -1 : 1);
      return oval(a, random(530, 927), random(1, 4), 2, glow, .75);
    });
  let hero;
  switch (plan?.subject) {
    case 'coffee': hero = coffee(); break;
    case 'drink': hero = drink(); break;
    case 'cosmetic': hero = cosmetic(); break;
    case 'phone': hero = phone(); break;
    default: hero = abstract();
  }
  return '<defs>' + defs + '</defs>' + box(0, 0, 1080, 1350, 0, back) +
    group(`translate(${x} 0) scale(${right ? -1 : 1} 1)`, set + hero);
}
