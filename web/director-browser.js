// In-browser art direction. Source assets are evidence. Only the source mark
// is put on the board. An approved session unlocks this step. No provider key is sent to the brand reader.
async function directorReadLink(input, options, signal) {
  const url = studioReference(input);
  const response = await fetch('/api/brand-read', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    credentials: 'omit',
    body: JSON.stringify({ url: url.href }),
    redirect: 'error',
    signal,
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result)
    throw Error(result?.error || 'The public page could not be read. Try a direct link.');
  const { title, description, headline, markUrl, cover, coverUrl } = result;
  const mark = result.markPaths ? directorRasterMark(result.markPaths) : result.mark;
  if (result.url !== url.href || new URL(markUrl).origin !== url.origin || !mark?.startsWith('data:image/'))
    throw Error('The source mark needs verification.');
  const cta = url.hostname.replace(/^www\./, '');
  const subtitle = options.headline || headline || description?.split(/[.!?]/)[0];
  if (!subtitle || subtitle.length > 64 || !title || title.length > 120 || cta.length > 38)
    throw Error(
      'A short headline or clear brand name is missing. Ask your assistant for a headline or use AI Studio.',
    );
  const context = (description || headline || title).slice(0, 360);
  const evidence = [title, context, subtitle].join(' ');
  const place =
    /city|skyline|kampung|mountain|forest|metropolis|river|landscape|village|island|alpine|urban|township|road trip|resort|bandar/i.test(
      evidence,
    );
  const tropical = /tropical|kampung|palm|malaysia|island|paddy/i.test(evidence);
  const architecture =
    options.architecture ||
    (tropical ? 'tropical' : /alpine|glacier|swiss|snow/i.test(evidence) ? 'alpine' : 'urban');
  const path =
    options.path ||
    (/river|water|sungai|village|kampung|island|lake|delta|coast/i.test(evidence) ? 'river' : 'road');
  const theme = options.subject
    ? 'still'
    : place || options.path || options.architecture
      ? 'landscape'
      : 'still';
  const brief = {
    title,
    subtitle,
    cta,
    context,
    style: 'A clean, illustrated campaign with ample space for the original wordmark.',
  };
  const plan = directorPlan(
    {
      ...options,
      theme,
      path,
      architecture,
      light: options.light || (theme === 'landscape' ? 'sunset' : 'day'),
    },
    brief,
  );
  if (!options.accent) {
    const image = await createImageBitmap(directorFile(mark), { resizeWidth: 64, resizeHeight: 64 });
    try {
      const c = document.createElement('canvas');
      c.width = c.height = 64;
      const ctx = c.getContext('2d');
      ctx.drawImage(image, 0, 0);
      const pixels = ctx.getImageData(0, 0, 64, 64).data;
      const counts = new Map();
      let best = 0;
      for (let n = 0; n < pixels.length; n += 4) {
        const rgb = pixels.slice(n, n + 3);
        if (pixels[n + 3] < 200 || Math.max(...rgb) - Math.min(...rgb) < 62) continue;
        const bin = Array.from(rgb, (x) => x >> 4).join('-');
        const count = (counts.get(bin) || 0) + 1;
        counts.set(bin, count);
        if (count > best) {
          plan.accent = '#' + Array.from(rgb, (x) => x.toString(16).padStart(2, '0')).join('');
          best = count;
        }
      }
    } finally {
      image.close();
    }
  }
  const hour = { day: 'daylight', sunset: 'sunset', blue: 'blue hour' }[plan.light];
  brief.style =
    theme === 'landscape'
      ? 'A continuous ' +
        plan.path +
        ' through a ' +
        architecture +
        ' landscape at ' +
        hour +
        ', framed by the original mark.'
      : 'A ' +
        {
          abstract: 'sculptural still life',
          coffee: 'coffee cup',
          cosmetic: 'cosmetic bottle',
          phone: 'phone',
          drink: 'drink can',
        }[plan.subject] +
        ' in ' +
        hour +
        ' with the brand accent.';
  return {
    brief,
    plan,
    ref: { url: url.href, mark, markUrl, coverUrl, frames: [cover || mark], publicPage: true },
    node: 'product',
  };
}

// A digest of the current preview for the pairing socket, well below the
// response limit even for detailed artwork. The original file stays local.
async function directorMcpPreview(proof, max = 110000) {
  const im = new Image();
  im.src = proof;
  await im.decode();
  const c = document.createElement('canvas');
  for (const width of [244, 176, 124, 96]) {
    c.width = width;
    c.height = Math.round((width * im.height) / im.width);
    c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
    const png = c.toDataURL('image/png').split(',')[1];
    if (png.length < max) return png;
  }
  throw Error('Open the preview in Lukis.');
}

let directorExamples;
function directorExamplesHTML() {
  if (directorExamples) return directorExamples;
  const samples = [
    directorStill({ subject: 'coffee', light: 'day', seed: 130, focal: 'left', accent: '#ff784a' }),
    directorLandscape({
      architecture: 'tropical',
      light: 'sunset',
      path: 'river',
      focal: 'right',
      seed: 365,
      accent: '#ff7941',
    }),
    directorStill({ subject: 'drink', light: 'blue', seed: 63, focal: 'right', accent: '#96d769' }),
  ];
  const render = (s) =>
    '<img alt="" src="data:image/svg+xml;charset=utf-8,' +
    encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1350">' + s + '</svg>') +
    '">';
  return (directorExamples =
    '<div class="browserSamples" aria-hidden="true">' + samples.map(render).join('') + '</div>');
}

// Keep the ordinary editor independent. An online Director mounts its canvas
// and product form only after a scoped assistant connection is available.
// The poster uses the editor's own vector wordmark. All its colours are
// inherited, so switching themes never needs a new image or network fetch.
function directorPoster() {
  const wordmark = document.querySelector('header .wordmark path')?.getAttribute('d');
  if (!wordmark) return '';
  const echo = Array.from(
    { length: 6 },
    (_, i) =>
      '<use href="#directorScript" transform="translate(' + -3 * (6 - i) + ' ' + 9 * (6 - i) + ')" />',
  ).join('');
  return `<svg class="dirPoster" viewBox="0 0 400 520" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <path id="directorScript" fill-rule="evenodd" d="${esc(wordmark)}"/>
      <path id="directorShine" d="M0-30Q2-3 22 0Q2 3 0 30Q-2 3-22 0Q-2-3 0-30Z"/>
      <pattern id="directorScreen" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(30)">
        <circle cx="3" cy="3" r="1.8" fill="var(--dir-print)"/>
      </pattern>
      <linearGradient id="directorFade" gradientTransform="rotate(70 .5 .5)">
        <stop stop-color="white"/><stop offset=".95" stop-color="black"/>
      </linearGradient>
      <mask id="directorMask"><rect width="400" height="520" fill="url(#directorFade)"/></mask>
    </defs>
    <rect width="400" height="520" fill="var(--dir-field)"/>
    <circle cx="60" cy="15" r="351" fill="var(--board)"/>
    <path fill="url(#directorScreen)" mask="url(#directorMask)" opacity=".85" d="M0 0H400V400Q110 400 0 200Z"/>
    <circle cx="395" cy="535" r="290" fill="var(--dir-base)"/>
    <circle cx="433" cy="519" r="208" fill="url(#directorScreen)" opacity=".42"/>
    <g fill="none" stroke="var(--dir-print)" stroke-width="1.5">
      <ellipse cx="189" cy="270" rx="362" ry="101" transform="rotate(-34 189 270)"/>
      <ellipse cx="189" cy="270" rx="362" ry="113" transform="rotate(-34 189 270)" opacity=".46"/>
    </g>
  </svg>
  <svg class="dirPoster dirSignature" viewBox="0 135 400 250" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
    <g transform="rotate(-13 200 260) translate(50 187)" stroke-linejoin="round">
      <g fill="var(--dir-print)" stroke="var(--dir-field)" stroke-width="2.5">${echo}</g>
      <use href="#directorScript" stroke="var(--dir-field)" stroke-width="8"/>
      <use href="#directorScript" fill="var(--dir-art)"/>
    </g>
    <g fill="var(--dir-art)">
      <use href="#directorShine" transform="translate(63 182) scale(1.18)"/>
      <use href="#directorShine" transform="translate(343 351) scale(.82)"/>
      <use href="#directorShine" transform="translate(368 155) scale(.45)"/>
    </g>
    <g fill="var(--dir-print)">
      <use href="#directorShine" transform="translate(101 184) scale(.48)"/>
      <use href="#directorShine" transform="translate(316 368) scale(.36)"/>
    </g>
    <g transform="translate(289 270) rotate(-11)" stroke-linejoin="round" stroke-width="3.5" stroke="var(--dir-field)">
      <path fill="var(--dir-print)" d="M0 0L6 49L17 38L30 61L42 54L28 32L46 29Z"/>
    </g>
  </svg>`;
}
function directorEntry({ button, preview, version, title, local, token, guests, status, working, error }) {
  const opening = connectAI.pendingDirector();
  const managed = opening || canvasInvites.active();
  const invite = guests
    .map((g, i) =>
      button('dirGuest' + i, 'Continue with ' + (g.agent === 'codex' ? 'Codex' : 'Claude Code'), true),
    )
    .join('');
  const scope = preview
    ? 'Your preview is still in this tab. Reconnect to keep editing.'
    : 'Turn a product link into an editable ad with Claude, Codex or another assistant.';
  const main = token
    ? '<p>Connect your local assistant to start a campaign. Your brief and previews go to the connected assistant.</p>' +
      button('dirConnect', 'Connect Claude', true)
    : invite
      ? '<p>Choose an approved chat to work on your campaign.</p>' + invite
      : managed
        ? '<p>' +
          (opening === 'pending'
            ? 'Approve this design in your assistant to continue.'
            : 'This connection shares the canvas only. End it and use Copy MCP URL to connect Art Director.') +
          '</p>' +
          button('dirQuick', opening === 'pending' ? 'Finish pairing' : 'Manage connection', true)
        : '<p>' +
          scope +
          '</p>' +
          '<div class="dirAddress"><code>' +
          esc(location.origin + '/mcp') +
          '</code>' +
          button('dirQuick', icon('copy') + 'Copy MCP URL', true) +
          '</div>' +
          '<ol><li>Paste the link into your assistant’s MCP settings.</li><li>Approve this page. Art Director opens automatically.</li></ol>' +
          '<small>Current page only · 30 minutes · You approve changes</small>';
  const more =
    token || working
      ? ''
      : '<details id="dirOther"><summary>More ways to connect</summary>' +
        (local
          ? '<p>For desktop image generation, open <a href="/Lukis-Connect.zip" download>Lukis Connect</a> first.</p>' +
            button('dirLocal', 'Connect this computer')
          : '') +
        '<p>Invite a chat with file access. Turn off other AI connectors there first. Lukis draws the illustration locally.</p><div class="dirInvites">' +
        (guests.some((g) => g.agent === 'codex') ? '' : button('dirInviteCodex', 'Invite Codex')) +
        (guests.some((g) => g.agent === 'claude') ? '' : button('dirInviteClaude', 'Invite Claude Code')) +
        '</div></details>';
  return (
    '<section id="dirGate" aria-labelledby="dirGateTitle"><div class="dirCover">' +
    (preview?.proof ? '<img alt="" src="' + esc(preview.proof) + '">' : directorPoster()) +
    '</div>' +
    '<div class="dirIntro"><h3 id="dirGateTitle">' +
    (preview ? 'Reconnect your AI' : 'Connect your AI') +
    '</h3>' +
    (error ? '<p role="alert" id="dirError">' + esc(error) + '</p>' : '') +
    (working
      ? '<div id="dirWorking" role="status">' + esc(status) + button('dirStop', 'Stop') + '</div>'
      : main) +
    (preview
      ? '<div class="dirRecovery"><span>' +
        esc(title) +
        ' · V' +
        version +
        '</span>' +
        button('dirSave', 'Save .lukis') +
        '</div>'
      : '') +
    more +
    '</div></section>'
  );
}

// A same-origin monochrome wordmark may consist of an outline per letter.
// Only geometry reaches Path2D. No third-party SVG markup is embedded.
function directorRasterMark(input) {
  const invalid = () => {
    throw Error('Could not verify the original wordmark. Choose a direct product link.');
  };
  const { viewBox, paths, fill } = input || {};
  if (
    !Array.isArray(viewBox) ||
    viewBox.length !== 4 ||
    !viewBox.every(Number.isFinite) ||
    !Array.isArray(paths) ||
    !paths.length ||
    paths.length > 128 ||
    !/^#[0-9a-f]{6}$/i.test(fill)
  )
    invalid();
  const [x, y, w, h] = viewBox;
  if (w < 1 || h < 1 || w / h > 32 || h / w > 32 || Math.max(...viewBox.map(Math.abs)) > 32768) invalid();
  const scale = 1600 / Math.max(w, h);
  const c = document.createElement('canvas');
  c.width = Math.ceil(w * scale);
  c.height = Math.ceil(h * scale);
  const ctx = c.getContext('2d');
  ctx.setTransform(scale, 0, 0, scale, -x * scale, -y * scale);
  ctx.fillStyle = fill;
  let length = 0;
  for (const part of paths) {
    if (
      !Number.isFinite(part?.x) ||
      !Number.isFinite(part?.y) ||
      Math.max(Math.abs(part.x), Math.abs(part.y)) > 32768 ||
      typeof part.d !== 'string' ||
      (length += part.d.length) > 100000 ||
      !/^[MmLlCcZz0-9.,+\s-]+$/.test(part.d)
    )
      invalid();
    ctx.save();
    ctx.translate(part.x, part.y);
    ctx.fill(new Path2D(part.d));
    ctx.restore();
  }
  const pixels = ctx.getImageData(0, 0, c.width, c.height).data;
  let count = 0;
  for (let i = 3; i < pixels.length; i += 4) if (pixels[i] > 64) count++;
  if (count < 50) invalid();
  return c.toDataURL('image/png');
}
