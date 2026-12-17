// Personal, loopback-only editor companion. Never serve this on a public
// host. Authentication stays inside the user's own local CLI processes.
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { randomBytes } = require('node:crypto');
const { inspectProduct, chooseLogo } = require('./campaign-browser.cjs');
const { askClaude } = require('./director-claude.cjs');

const nonce = () => randomBytes(24).toString('hex');
function mime(b) {
  if (b.toString('hex', 0, 8) === '89504e470d0a1a0a') return 'image/png';
  if (b.toString('hex', 0, 3) === 'ffd8ff') return 'image/jpeg';
  if (b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  throw Error('Invalid preview.');
}
const dataURL = (bytes) => 'data:' + mime(bytes) + ';base64,' + bytes.toString('base64');
const bad = (reason) => {
  throw Error(reason);
};
function imageInput(value) {
  const match =
    typeof value === 'string' && /^data:image\/(jpeg|png|webp);base64,([a-zA-Z0-9+/=]+)$/.exec(value);
  if (!match || match[2].length > 1800000) bad('Use a smaller preview.');
  const bytes = Buffer.from(match[2], 'base64');
  if (!bytes.length || mime(bytes) !== 'image/' + match[1]) bad('Invalid preview.');
  return { bytes, mimeType: mime(bytes) };
}
function bounded(value, limit) {
  if (typeof value !== 'string' || value.length > limit) bad('Shorten the message or brief.');
  return value;
}
function briefInput(value) {
  if (!value) return null;
  const obj = {};
  for (const k of ['title', 'subtitle', 'cta', 'context', 'style']) obj[k] = bounded(value[k] || '', 360);
  return obj;
}
function serveDirector({
  port,
  editor,
  model,
  available = { claude: true, codex: true },
  requestModel = askClaude,
  inspect = inspectProduct,
}) {
  const origin = 'http://127.0.0.1:' + port,
    secret = nonce();
  const sessions = new Map();
  const pair = editor
    ? null
    : fs
        .readFileSync(path.join(__dirname, 'director-pair.html'), 'utf8')
        .replace('__NONCE__', secret)
        .replace('__AVAILABLE__', JSON.stringify({ claude: !!available.claude, codex: !!available.codex }));
  const html =
    pair ||
    fs
      .readFileSync(editor, 'utf8')
      .replace('<head>', '<head><meta name="lukis-director" content="' + secret + '">');

  // The grant is fixed at pairing. A turn can never opt into another account.
  async function job(s, msg, signal) {
    if (!s.codex || msg.provider !== 'codex')
      bad('Use Lukis illustration. Only a Codex connection can request its own native images.');
    if (!s.reference) bad('Prepare an art brief first.');
    const prompt = bounded(msg.prompt, 5000);
    if (!prompt.startsWith('Create one original ')) bad('Prepare an art brief first.');
    if (++s.images > 6) bad('Image limit reached for this connection.');
    const { generateCodex } = require('./director-codex.cjs');
    const bytes = await generateCodex({ prompt, size: msg.size, frames: s.reference.frames, signal });
    return { image: dataURL(bytes) };
  }
  async function turn(s, msg, signal) {
    const node = bounded(msg.node, 24);
    const message = bounded(msg.message, 1600).trim();
    const brief = briefInput(msg.brief);
    const history = (Array.isArray(msg.history) ? msg.history.slice(-8) : []).map((m) => ({
      role: m.role === 'user' ? 'user' : 'assistant',
      text: bounded(m.text, 1600),
    }));
    const frames = [];
    let ref = null;
    if (msg.url) {
      if (brief || !['product', 'brief'].includes(node))
        bad('Start a new project to inspect another product.');
      const link = new URL(bounded(msg.url, 2048));
      if (
        ![
          link.href,
          link.href.replace(/^https:\/\//, '').replace(/\/$/, ''),
          link.href.replace(/\/$/, ''),
          link.href.replace(/^https:\/\//, ''),
        ].includes(message)
      )
        bad('Send the public link on its own.');
      if (++s.views > 4) bad('Inspection limit reached. Reconnect to inspect another product.');
      s.reference = null;
      s.pending = null;
      const browser = await require('playwright').chromium.launch({
        headless: true,
        executablePath: process.env.PLAYWRIGHT_CHROME || undefined,
        args: ['--enable-gpu'],
      });
      const stop = () => browser.close().catch(() => {});
      signal.addEventListener('abort', stop, { once: true });
      try {
        ref = await inspect(browser, link.href);
      } finally {
        signal.removeEventListener('abort', stop);
        await stop();
      }
      const mark = chooseLogo(ref.candidates, link.href);
      if (!mark) bad('No unique official logo found. Use AI Studio with your approved logo and artwork.');
      ref.mark = mark;
    } else if (!brief && s.pending) {
      ref = s.pending;
    }
    if (ref) {
      const mark = ref.mark;
      ref.frames.forEach((f) => frames.push({ bytes: f.bytes, mimeType: 'image/jpeg' }));
      frames.push({ bytes: mark.bytes, mimeType: mime(mark.bytes) });
    } else if (msg.preview) frames.push(imageInput(msg.preview));
    if (signal.aborted) bad('Stopped.');
    const chat = s.codex ? require('./director-codex.cjs').askCodex : requestModel;
    const result = await chat({ node, message, history, brief, images: frames, signal, model });
    if (signal.aborted) bad('Stopped.');
    s.pending = ref && result.action === 'ask' ? ref : null;
    if (ref && result.action === 'create' && result.matchesBrand === true) {
      s.reference = ref;
      return {
        ...result,
        reference: {
          url: ref.url,
          mark: dataURL(ref.mark.bytes),
          frames: ref.frames.map((f) => dataURL(f.bytes)),
        },
      };
    }
    if (ref && result.action === 'create') bad('The assistant could not confirm the logo. Check the product first.');
    return result;
  }
  const server = http.createServer(async (req, res) => {
    const controller = new AbortController();
    res.once('close', () => {
      if (!res.writableEnded) controller.abort();
    });
    const respond = (code, value) => {
      if (res.destroyed) return;
      res.writeHead(code, {
        'content-type': typeof value === 'string' ? 'text/html;charset=utf-8' : 'application/json',
        'cache-control': 'no-store',
        'referrer-policy': 'no-referrer',
        'x-frame-options': 'DENY',
        'cross-origin-resource-policy': 'same-origin',
        'x-content-type-options': 'nosniff',
      });
      res.end(typeof value === 'string' ? value : JSON.stringify(value));
    };
    if (req.headers.host !== '127.0.0.1:' + port) return respond(403, {});
    if (req.method === 'GET' && pair && req.url === '/pair') return respond(200, pair);
    if (req.method === 'GET' && !pair && ['/', '/editor'].includes(req.url)) return respond(200, html);
    if (
      req.method !== 'POST' ||
      req.url !== '/api/director' ||
      req.headers.origin !== origin ||
      req.headers['x-lukis-director'] !== secret ||
      req.headers['content-type'] !== 'application/json'
    )
      return respond(403, {});
    try {
      let total = 0;
      const chunks = [];
      for await (const part of req) {
        total += part.length;
        if (total > 2200000) bad('Request too large.');
        chunks.push(part);
      }
      const msg = JSON.parse(Buffer.concat(chunks).toString());
      for (const [key, s] of sessions)
        if (s.expires < Date.now()) {
          s.busy?.abort();
          sessions.delete(key);
        }
      if (msg.op === 'open') {
        if (sessions.size >= 8) bad('Close an unused connection first.');
        const id = nonce();
        if (!pair && msg.mode !== undefined && msg.mode !== 'claude')
          bad('The local editor uses Claude Code only.');
        const mode = pair ? msg.mode : 'claude';
        if (!['codex', 'claude'].includes(mode)) bad('Select one connected AI.');
        const codex = mode === 'codex';
        if (!available[mode]) bad('That CLI is not installed.');
        sessions.set(id, { codex, expires: Date.now() + 1800000, turns: 0, views: 0, images: 0 });
        return respond(200, {
          session: id,
          provider: codex ? 'Codex' : 'Claude Code',
          art: codex,
          imageProvider: codex ? 'codex' : null,
          vision: true,
        });
      }
      const s = sessions.get(msg.session);
      if (!s) return respond(401, { error: 'Connection expired. Reconnect to your AI.' });
      if (msg.op === 'close') {
        s.busy?.abort();
        sessions.delete(msg.session);
        return respond(200, { closed: true });
      }
      if (s.busy) bad('Wait for this request to finish.');
      if (++s.turns > 70) bad('Session limit reached. Reconnect to continue.');
      s.busy = controller;
      try {
        if (!['turn', 'art'].includes(msg.op)) bad('Unknown request.');
        const answer = await (msg.op === 'turn' ? turn : job)(s, msg, controller.signal);
        if (!controller.signal.aborted) respond(200, answer);
      } finally {
        s.busy = null;
      }
    } catch (e) {
      const safe = String(e.message).split('\n')[0].slice(0, 180);
      respond(400, {
        error: /^(page\.|browser\.|Unexpected|https?:|TypeError|ENOENT)/i.test(safe)
          ? 'Could not complete this step. Check the link and local connection.'
          : safe,
      });
    }
  });
  server.on('close', () => {
    for (const s of sessions.values()) s.busy?.abort();
    sessions.clear();
  });
  return server.listen(port, '127.0.0.1', () =>
    console.log(
      pair
        ? 'Lukis Connect is ready. Open https://lukis.io/editor#director and choose Connect this computer. Keep this window open.'
        : 'Lukis Art Director · ' + origin + '/editor#director',
    ),
  );
}
module.exports = { serveDirector };
if (require.main === module) {
  const port = Number(process.argv[2] || 18945);
  if (!Number.isInteger(port) || port < 1024 || port > 65535) bad('Choose a local port.');
  serveDirector({
    port,
    editor: path.resolve(__dirname, '../dist/Lukis.html'),
    model: process.env.LUKIS_MODEL,
  });
}
