// Anonymous, bounded first-party evidence. This reads public HTML and static
// image bytes, never executes page code or treats a social card as gameplay.
const invalid = () => {
  throw Error('Invalid public URL');
};
const privateName =
  /(?:^|\.)(?:localhost|metadata)(?:\.|$)|(?:^|\.)(?:localhost|localhost6|local|internal|intranet|home|corp|lan|onion|arpa|test|invalid|example|alt|localdomain|metadata|nip\.io|sslip\.io|localtest\.me|lvh\.me)$/i;
const sensitivePath =
  /(?:^|\/)(?:\.|account|login|logout|sign[-_]?in|sign[-_]?out|admin|api|oauth|auth|session|settings|token|forgot|share|invite|private|reset|password|unsubscribe|confirm|verify|callback|redirect|webhook|checkout|cart)(?:[._/-]|$)/i;

// MCP and the browser request use identical syntax. Restrict to ordinary
// public marketing pages: no ports (even explicit :443), credentials, query,
// encoded delimiters, opaque share links, fragments or numeric destinations.
export function publicLink(raw) {
  if (typeof raw !== 'string' || !raw.length || raw.length > 512) return invalid();
  const plain = raw.replace(/^https:\/\//i, '');
  const host = plain.split('/')[0];
  if (
    host.length > 253 ||
    privateName.test(host) ||
    !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i.test(host)
  )
    return invalid();
  const path = plain.slice(host.length);
  if (
    !/^(?:\/[a-z0-9][a-z0-9._~-]{0,79})*\/?$/i.test(path) ||
    sensitivePath.test(path) ||
    /[a-z0-9]{28}/i.test(path)
  )
    return invalid();
  const url = new URL('https://' + plain);
  if (url.hostname !== host.toLowerCase() || url.port) return invalid();
  return url;
}

async function bytes(response, limit) {
  if (!response.body || Number(response.headers.get('content-length')) > limit) {
    await response.body?.cancel();
    throw Error('Invalid size');
  }
  const reader = response.body.getReader();
  const parts = [];
  let n = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    n += value.length;
    if (n > limit) {
      await reader.cancel();
      throw Error('Too large');
    }
    parts.push(value);
  }
  const result = new Uint8Array(n);
  n = 0;
  for (const part of parts) {
    result.set(part, n);
    n += part.length;
  }
  return result;
}

async function download(url, accept, limit, signal) {
  // No ambient request headers or credentials. Redirect destinations are never fetched.
  const res = await fetch(url, {
    method: 'GET',
    headers: { Accept: accept },
    redirect: 'manual',
    credentials: 'omit',
    signal,
  });
  const type = res.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
  if (res.status !== 200 || !accept.split(',').includes(type)) {
    await res.body?.cancel();
    throw Error('Unavailable');
  }
  return { type, data: await bytes(res, limit) };
}

function publicAddress(address) {
  if (typeof address !== 'string') return false;
  if (address.includes(':')) {
    if (!/^[a-f0-9:]+$/i.test(address)) return false;
    const u = new URL('https://[' + address + ']/');
    const h = u.hostname.slice(1, -1);
    return /^[23][a-f0-9]{3}:/.test(h) && !/^(?:2001:(?:[a-f0-9]{0,2}|db8):|2002:|3fff:)/.test(h);
  }
  if (!/^\d{1,3}(?:\.\d{1,3}){3}$/.test(address)) return false;
  const parts = address.split('.').map(Number);
  if (parts.some((v) => v > 255)) return false;
  const [a, b, c] = parts;
  return (
    a > 0 &&
    a < 224 &&
    ![10, 127].includes(a) &&
    !(a === 100 && b >= 64 && b < 128) &&
    !(a === 169 && b === 254) &&
    !(a === 172 && b >= 16 && b < 32) &&
    !(a === 192 && (b === 168 || b === 0 || (b === 88 && c === 99))) &&
    !(a === 198 && ([18, 19].includes(b) || (b === 51 && c === 100))) &&
    !(a === 203 && b === 0 && c === 113)
  );
}

async function checkDNS(host, signal) {
  // Reject mixed and special-use answers before the Worker's public HTTPS
  // fetch. Keep this route on public Worker egress, never a VPC binding.
  const addresses = await Promise.all(
    ['A', 'AAAA'].map(async (type) => {
      const u = 'https://cloudflare-dns.com/dns-query?name=' + host + '&type=' + type;
      const { data } = await download(u, 'application/dns-json', 24576, signal);
      const result = JSON.parse(new TextDecoder().decode(data));
      if (result.Status !== 0 || result.TC) return invalid();
      return (result.Answer || []).filter((r) => r.type === 1 || r.type === 28).map((r) => r.data);
    }),
  );
  if (!addresses.flat().length || !addresses.flat().every(publicAddress)) return invalid();
}

function text(s, max) {
  const escapes = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ' };
  return (s || '')
    .slice(0, 1024)
    .replace(/&(amp|quot|apos|lt|gt|nbsp|#\d{1,7}|#x[a-f0-9]{1,6});/gi, (_, k) => {
      if (k[0] !== '#') return escapes[k.toLowerCase()];
      const n = Number(k.slice(1).replace(/^x/i, '0x'));
      return n > 0 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : ' ';
    })
    .replace(/[\s\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]+/g, ' ')
    .trim()
    .slice(0, max);
}

function asset(raw, page, vector = false) {
  if (
    !raw ||
    raw.length > 512 ||
    /[?#@\\\s%]/.test(raw) ||
    raw.startsWith('//') ||
    !/^(?:https:\/\/[a-z0-9.-]+\/)?[a-z0-9_./~-]+$/i.test(raw)
  )
    return;
  let u;
  try {
    u = new URL(raw, page);
  } catch {
    return;
  }
  if (
    u.origin !== page.origin ||
    u.username ||
    u.password ||
    u.port ||
    sensitivePath.test(u.pathname) ||
    !(vector ? /\.svg$/ : /\.(?:png|jpg|jpeg|webp)$/i).test(u.pathname)
  )
    return;
  return u.href;
}

function collect() {
  let value = '',
    seen = false,
    done = false;
  return {
    element(e) {
      if (seen) return;
      seen = true;
      e.onEndTag(() => (done = true));
    },
    text(chunk) {
      if (!done && value.length < 1024) value += chunk.text.slice(0, 1024);
    },
    get: () => text(value, 256),
  };
}

async function inspect(page, data) {
  const title = collect(),
    h1 = collect();
  const tags = new Map(),
    marks = new Map();
  const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
  const brand = slug(page.hostname.replace(/^www\./, '').split('.')[0]);
  let unsafeBase = false,
    home = null,
    vector = null;
  const reader = new HTMLRewriter()
    .on('title', title)
    .on('h1', h1)
    .on('base[href]', {
      element(el) {
        try {
          if (new URL(el.getAttribute('href'), page).href !== page.href) unsafeBase = true;
        } catch {
          unsafeBase = true;
        }
      },
    })
    .on('meta[content]', {
      element(el) {
        const name = (el.getAttribute('property') || el.getAttribute('name') || '').toLowerCase();
        if (
          !tags.has(name) &&
          ['description', 'og:description', 'og:title', 'og:site_name', 'og:image', 'twitter:image'].includes(
            name,
          )
        )
          tags.set(name, text(el.getAttribute('content'), 512));
      },
    })
    .on('header a[aria-label]', {
      element(el) {
        home = null;
        const href = el.getAttribute('href') || '';
        if (
          !/^(?:\/|\.\/|#[a-z0-9_-]*)$/i.test(href) ||
          el.hasAttribute('hidden') ||
          el.getAttribute('aria-hidden') === 'true' ||
          !/(?:wordmark|logo)/i.test(el.getAttribute('class') || '')
        )
          return;
        const label = text(el.getAttribute('aria-label'), 140)
          .replace(/\b(?:home|wordmark|logo)\b/gi, '')
          .trim();
        const site = tags.get('og:site_name') || '';
        if (
          brand.length < 3 ||
          !(slug(label) === brand || (slug(label.split(/\s/)[0]) === brand && slug(label) === slug(site)))
        )
          return;
        home = { label };
        el.onEndTag(() => (home = null));
      },
    })
    .on('header a[aria-label] svg', {
      element(el) {
        if (home) home.box = el.getAttribute('viewBox');
      },
    })
    .on('header a[aria-label] svg use[href]', {
      element(el) {
        if (!home?.box || home.box.length > 100 || marks.size > 1) return;
        const match = /^([^#]+\.svg)#([a-zA-Z][\w.-]{0,63})$/.exec(el.getAttribute('href') || '');
        if (!match) return;
        const src = asset(match[1], page, true);
        if (
          !src ||
          !/(?:logo|wordmark)/i.test(src.split('/').pop()) ||
          /(?:partner|sprite|sponsor|avatar|favicon|badge|icon)/i.test(src.split('/').pop())
        )
          return;
        vector = { brand, box: home.box };
        marks.set(src + '#' + match[2], home.label);
      },
    })
    .on('img[src]', {
      element(el) {
        if (
          marks.size > 1 ||
          brand.length < 3 ||
          el.hasAttribute('hidden') ||
          el.getAttribute('aria-hidden') === 'true'
        )
          return;
        const src = asset(el.getAttribute('src'), page);
        if (!src) return;
        const label = text(
          el.getAttribute('alt') || el.getAttribute('aria-label') || el.getAttribute('title'),
          140,
        );
        const hint = [src.split('/').pop(), el.getAttribute('id'), el.getAttribute('class'), label].join(' ');
        if (
          slug(label.replace(/\b(?:logo|wordmark|home)\b/gi, '')) !== brand ||
          !/(?:logo|wordmark|brand[-_ ]?mark)/i.test(hint) ||
          /favicon|avatar|sprite|sponsor|partner|(?:^|[\W_])(?:icon|badge)(?:[\W_]|$)/i.test(hint)
        )
          return;
        marks.set(src, label);
      },
    });
  await reader
    .transform(new Response(data, { headers: { 'Content-Type': 'text/html;charset=utf-8' } }))
    .arrayBuffer();
  if (unsafeBase || marks.size !== 1) throw Error('Ambiguous mark');
  const [[markUrl, label]] = marks;
  const brandName = text(label.replace(/\b(?:logo|wordmark|home)\b/gi, ''), 120);
  const tag = tags.get('og:title') || title.get();
  const split = tag.split(/\s*(?:[|:–—]|\s-\s)\s*/);
  const motto = split.length === 2 && slug(split[0]) === brand ? split[1] : '';
  const headline = motto || h1.get();
  const coverUrl = asset(tags.get('og:image') || tags.get('twitter:image'), page);
  return {
    url: page.href,
    title: brandName,
    description: text(tags.get('description') || tags.get('og:description'), 360),
    headline: headline.length <= 64 && slug(headline) !== brand ? headline : '',
    markUrl,
    ...(vector ? { vector } : {}),
    ...(coverUrl && coverUrl !== markUrl ? { coverUrl } : {}),
  };
}

// A linked, one-colour wordmark is eligible only if it has this entire static
// grammar. We never forward SVG, interpret CSS, resolve entities or follow
// links inside the file. The browser receives only finite drawing commands.
function decimal(value) {
  if (!/^[+-]?(?:\d{1,5}(?:\.\d{1,10})?|\.\d{1,10})$/.test(value) || Math.abs(+value) > 32768)
    return invalid();
  return +value;
}
function vectorBox(raw) {
  const values = raw
    .trim()
    .split(/[\s,]+/)
    .map(decimal);
  const [, , w, h] = values;
  if (values.length !== 4 || Math.min(w, h) < 1 || Math.max(w, h) > Math.min(w, h) * 32) return invalid();
  return values;
}
function drawPath(raw) {
  // An explicit move, line, cubic or close command followed by its coordinates.
  const tokens = raw
    .trim()
    .replace(/([MLCZ])/g, ' $1 ')
    .trim()
    .split(/[\s,]+/);
  if (tokens[0] !== 'M' || tokens.length > 8192) return invalid();
  const out = [];
  for (let i = 0; i < tokens.length; ) {
    const op = tokens[i++];
    if (!/^[MLCZ]$/.test(op)) return invalid();
    out.push(op);
    const n = op === 'Z' ? 0 : op === 'C' ? 6 : 2;
    for (let j = 0; j < n; j++) out.push(decimal(tokens[i++]));
  }
  return out.join(' ');
}

export function staticWordmark(source, fragment, box, owner) {
  if (!source || source.length > 65536) return invalid();
  const nodes = source.trim().split(/>\s*</);
  const first = nodes[0];
  // Separate the opening svg, title and group from self-closing paths.
  if (!first.startsWith('<svg ') || nodes.pop() !== '/svg>' || nodes.pop() !== '/g') return invalid();
  function attrs(tag, name, allowed) {
    if (!tag?.startsWith(name + ' ')) return invalid();
    const result = Object.create(null);
    const field = /\s+([a-zA-Z]+)\s*=\s*(?:"([^<>&"]*)"|'([^<>&']*)')/y;
    let pos = name.length;
    tag = tag.trimEnd();
    while (pos < tag.length) {
      field.lastIndex = pos;
      const m = field.exec(tag);
      if (!m || !allowed.includes(m[1]) || m[1] in result) return invalid();
      result[m[1]] = m[2] ?? m[3];
      pos = field.lastIndex;
    }
    return result;
  }
  const svg = attrs(nodes.shift(), '<svg', ['xmlns', 'viewBox', 'width', 'height']);
  if (svg.xmlns !== 'http://www.w3.org/2000/svg' || !svg.viewBox) return invalid();
  const viewBox = vectorBox(svg.viewBox);
  if (
    viewBox.join() !== vectorBox(box).join() ||
    (svg.width && decimal(svg.width) !== viewBox[2]) ||
    (svg.height && decimal(svg.height) !== viewBox[3])
  )
    return invalid();
  const title = /^title>([^<>&]{1,120})<\/title$/.exec(nodes.shift());
  if (!title || title[1].toLowerCase().replace(/[^a-z0-9]/g, '') !== owner) return invalid();
  const group = attrs(nodes.shift(), 'g', ['id', 'fill']);
  if (group.id !== fragment || !nodes.length || nodes.length > 128) return invalid();
  const fill = group.fill === 'currentColor' ? '#111111' : group.fill;
  if (!/^#[a-f0-9]{6}$/i.test(fill)) return invalid();
  const paths = nodes.map((node) => {
    if (!node.endsWith('/')) return invalid();
    const path = attrs(node.slice(0, -1), 'path', ['transform', 'd']);
    const match = /^translate\(\s*([0-9.+-]+)[,\s]+([0-9.+-]+)\s*\)$/.exec(
      path.transform ?? 'translate(0 0)',
    );
    if (!match || !path.d) return invalid();
    return { x: decimal(match[1]), y: decimal(match[2]), d: drawPath(path.d) };
  });
  return { viewBox, fill, paths };
}

async function readMark(info, signal) {
  if (!info.vector) return { mark: await raster(info.markUrl, signal) };
  const { vector } = info;
  delete info.vector;
  const [src, fragment] = info.markUrl.split('#');
  const { data } = await download(src, 'image/svg+xml', 65536, signal);
  const source = new TextDecoder('utf-8', { fatal: true }).decode(data);
  return { markPaths: staticWordmark(source, fragment, vector.box, vector.brand) };
}

// Bound decoded pixel counts as well as transfer sizes. Leave the final image
// decode to the editor. SVG, HTML, animated WebP and redirects are not eligible.
function dimensions(type, data) {
  const view = new DataView(data.buffer, data.byteOffset, data.length);
  if (data.length < 40) return invalid();
  const tag = (i) => String.fromCharCode(...data.subarray(i, i + 4));
  if (
    type === 'image/png' &&
    view.getUint32(0) === 0x89504e47 &&
    view.getUint32(4) === 0x0d0a1a0a &&
    tag(12) === 'IHDR' &&
    tag(data.length - 8) === 'IEND'
  )
    return [view.getUint32(16), view.getUint32(20)];
  if (
    type === 'image/webp' &&
    tag(0) === 'RIFF' &&
    tag(8) === 'WEBP' &&
    view.getUint32(4, true) === data.length - 8
  ) {
    if (tag(12) === 'VP8X' && !(data[20] & 2))
      return [(view.getUint32(24, true) & 0xffffff) + 1, (view.getUint32(27, true) & 0xffffff) + 1];
    if (tag(12) === 'VP8L' && data[20] === 47) {
      const size = view.getUint32(21, true);
      return [(size & 16383) + 1, ((size >>> 14) & 16383) + 1];
    }
    if (tag(12) === 'VP8 ' && view.getUint16(23) === 0x9d01 && data[25] === 0x2a)
      return [view.getUint16(26, true) & 16383, view.getUint16(28, true) & 16383];
  }
  if (type === 'image/jpeg' && view.getUint16(0) === 0xffd8 && view.getUint16(data.length - 2) === 0xffd9) {
    let i = 2;
    for (let n = 0; n < 128 && i + 9 < data.length && data[i] === 255; n++) {
      if ([192, 193, 194].includes(data[i + 1])) return [view.getUint16(i + 7), view.getUint16(i + 5)];
      const length = view.getUint16(i + 2);
      if (length < 2) break;
      i += length + 2;
    }
  }
  return invalid();
}

async function raster(url, signal) {
  const { type, data } = await download(url, 'image/jpeg,image/png,image/webp', 1536 * 1024, signal);
  const [w, h] = dimensions(type, data);
  if (Math.min(w, h) < 24 || Math.max(w, h) < 90 || Math.max(w, h) > 8192 || w * h > 12000000)
    return invalid();
  let binary = '';
  for (let i = 0; i < data.length; i += 8192) binary += String.fromCharCode(...data.subarray(i, i + 8192));
  return 'data:' + type + ';base64,' + btoa(binary);
}

export async function readBrand(request, env) {
  const url = new URL(request.url);
  const reply = (data, status = 200) =>
    Response.json(data, {
      status,
      headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
    });
  const fail = (error, status) => reply({ error }, status);
  if (request.method !== 'POST') return fail('Send a public product link.', 405);
  if (request.headers.get('Origin') !== url.origin || url.search)
    return fail('Open the Lukis editor to check a link.', 403);
  if (!/^application\/json(?:;\s*charset=utf-8)?$/i.test(request.headers.get('Content-Type') || ''))
    return fail('Expected JSON.', 415);
  let page;
  try {
    const body = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(await bytes(request, 2048)));
    if (Object.keys(body).length !== 1) return invalid();
    page = publicLink(body.url);
  } catch {
    return fail('Enter a public HTTPS address without credentials, parameters or a private link.', 400);
  }
  try {
    const ip = request.headers.get('CF-Connecting-IP') || 'local';
    if (!(await env.PAIR_LIMIT.limit({ key: 'brand:' + ip })).success)
      return fail('Too many product links. Please wait a minute.', 429);
  } catch {
    return fail('Link checks are unavailable. Try again later.', 503);
  }
  const signal = AbortSignal.timeout(7500);
  try {
    await checkDNS(page.hostname, signal);
    const { data } = await download(page.href, 'text/html', 768 * 1024, signal);
    const info = await inspect(page, data);
    const [mark, cover] = await Promise.all([
      readMark(info, signal),
      info.coverUrl && raster(info.coverUrl, signal).catch(() => null),
    ]);
    if (!cover) delete info.coverUrl;
    return reply({ ...info, ...mark, ...(cover ? { cover } : {}) });
  } catch {
    return fail(
      'Could not confirm one original logo on this public page. Try a direct link or add approved assets in AI Studio.',
      422,
    );
  }
}
