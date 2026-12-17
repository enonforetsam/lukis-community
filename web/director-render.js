// The model selects art direction, never executable markup or remote resources.
// Keep the recipe on the image layer so lighting edits survive a file round trip.
function directorPlan(input, brief, prior = null, relight = false) {
  const text = [brief.context, brief.style, brief.title].join(' ').toLowerCase();
  const light = /night|moon|blue hour|blue-hour|dusk|midnight|malam|senja|twilight/.test(
    brief.style.toLowerCase(),
  )
    ? 'blue'
    : /golden.hour|sunset|sunrise|dawn/.test(brief.style.toLowerCase())
      ? 'sunset'
      : 'day';
  const source = input && typeof input === 'object' && !Array.isArray(input) ? input : {};
  const valid = (field, choices, otherwise) => (choices.includes(source[field]) ? source[field] : otherwise);
  if (relight && prior) return { ...prior, light: valid('light', ['day', 'sunset', 'blue'], light) };
  const code = Array.from(brief.title).reduce((n, c) => (n * 31 + c.codePointAt(0)) % 9999, 0) + 1;
  const kind =
    /city|village|landscape|river|skyline|forest|mountain|valley|town|road trip|urban|resort|island/.test(
      text,
    )
      ? 'landscape'
      : 'still';
  const subject = /coffee|espresso|cappuccino|kopi|latte|café|cafe/.test(text)
    ? 'coffee'
    : /drink|beverage|soda|juice|tea |matcha/.test(text)
      ? 'drink'
      : /phone|mobile|website|app |software/.test(text)
        ? 'phone'
        : /beauty|skin care|cosmetic|serum|perfume|fragrance/.test(text)
          ? 'cosmetic'
          : 'abstract';
  const theme = valid('theme', ['landscape', 'still'], kind);
  return {
    theme,
    light: valid('light', ['day', 'sunset', 'blue'], light),
    seed: Number.isInteger(source.seed) && source.seed > 0 && source.seed <= 9999 ? source.seed : code,
    focal: valid('focal', ['left', 'right'], 'right'),
    accent:
      typeof source.accent === 'string' && /^#[a-f0-9]{6}$/i.test(source.accent) ? source.accent : '#ed7133',
    ...(theme === 'landscape'
      ? {
          path: valid('path', ['river', 'road'], /river|waterway|stream|canal/.test(text) ? 'river' : 'road'),
          architecture: valid(
            'architecture',
            ['tropical', 'alpine', 'urban'],
            /alpine|swiss|snow/.test(text)
              ? 'alpine'
              : /tropical|palm|paddy|kampung|island/.test(text)
                ? 'tropical'
                : 'urban',
          ),
        }
      : { subject: valid('subject', ['coffee', 'drink', 'cosmetic', 'phone', 'abstract'], subject) }),
  };
}
async function directorIllustrate(plan, format) {
  const h = SIZES[format];
  if (!h) throw Error('Choose an ad format first.');
  const inner = plan.theme === 'landscape' ? directorLandscape(plan) : directorStill(plan);
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="' +
    h +
    '" viewBox="0 0 1080 1350" preserveAspectRatio="xMidYMid slice">' +
    inner +
    '</svg>';
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  try {
    const im = new Image();
    im.src = url;
    await im.decode();
    const c = document.createElement('canvas');
    c.width = 1080;
    c.height = h;
    c.getContext('2d').drawImage(im, 0, 0);
    const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
    if (!blob) throw Error('Could not render this illustration.');
    return new File([blob], 'lukis-art.png', { type: 'image/png' });
  } finally {
    URL.revokeObjectURL(url);
  }
}
