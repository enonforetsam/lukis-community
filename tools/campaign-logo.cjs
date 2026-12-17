// Observe one fresh, anonymous page. We never request a second URL or read
// scripts. A visible <img> and its original first-party raster response must
// agree. Candidates still need a designer's confirmation before reuse.
const { randomUUID } = require('node:crypto');
const maxBytes = 3 * 1024 * 1024;

function scoreLogo({ url, label, hint, title, header }) {
  const u = new URL(url);
  const file = u.pathname.split('/').pop();
  const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
  const host = u.hostname.replace(/^www\./, '').split('.')[0];
  const name = slug(label.replace(/\b(?:logo|wordmark|home)\b/gi, ''));
  const brand = name.length >= 3 && [host, title.split(/\s+[|–—-]\s+/)[0]].some((s) => slug(s) === name);
  const mark = /(?:logo(?:type)?|wordmark|brand[-_ ]?mark)/i;
  if (/favicon|avatar|sprite|sponsor|partner|(?:^|\W)(?:icon|badge)(?:\W|$)/i.test([file, hint, label].join(' ')))
    return 0;
  const score = 50 * brand + 25 * mark.test(hint + ' ' + label) + 20 * mark.test(file);
  return score && score + 5 * header;
}

async function raster(res) {
  const type = res.headers()['content-type']?.split(';')[0].trim().toLowerCase();
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(type)) return;
  if (Number(res.headers()['content-length']) > maxBytes) return;
  const req = res.request();
  if (await req.headerValue('authorization') || await req.headerValue('cookie')) return;
  const bytes = await res.body();
  if (bytes.length < 24 || bytes.length > maxBytes) return;
  if (type === 'image/png' && bytes.toString('hex', 0, 8) === '89504e470d0a1a0a') return bytes;
  if (type === 'image/jpeg' && bytes.toString('hex', 0, 3) === 'ffd8ff') return bytes;
  if (type === 'image/webp' && bytes.toString('ascii', 0, 4) === 'RIFF' &&
      bytes.toString('ascii', 8, 12) === 'WEBP') return bytes;
}

async function watchLogo(page, origin) {
  const u = new URL(origin);
  if (u.protocol !== 'https:' || u.port || u.username || u.password || u.href !== u.origin + '/' ||
      !/^(?:[a-z\d-]+\.)+[a-z]{2,63}$/i.test(u.hostname) ||
      /\.(?:local|localhost|internal|home|lan|onion)$/i.test(u.hostname))
    throw Error('Expected a public HTTPS origin.');
  const key = randomUUID();
  // The logo may be visible only on a loading screen that the app removes.
  const script = await page.addInitScript(({ key, origin }) => {
    if (window !== window.top || location.origin !== origin) return;
    const seen = new Map();
    function record(img) {
      if (!(img instanceof HTMLImageElement) || !img.complete || !img.isConnected) return;
      const { naturalWidth: width, naturalHeight: height, currentSrc: url } = img;
      if (!url.startsWith(origin + '/') || url.length > 1024 || /[?#]/.test(url)) return;
      if (Math.min(width, height) < 24 || Math.max(width, height) < 90 || width * height > 16777216)
        return;
      const r = img.getBoundingClientRect();
      if (Math.min(r.width, r.height) < 12 || r.right <= 0 || r.bottom <= 0 ||
          r.left >= innerWidth || r.top >= innerHeight ||
          !img.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return;
      if (seen.size >= 100 && !seen.has(url)) return;
      seen.set(url, {
        url, width, height, title: document.title.slice(0, 128),
        label: (img.alt || img.getAttribute('aria-label') || img.title || '').trim().slice(0, 92),
        hint: (img.id + ' ' + img.className).slice(0, 128),
        header: !!img.closest('header,nav,[role=banner]'),
      });
    }
    const load = ({ target }) => {
      if (!(target instanceof HTMLImageElement)) return;
      record(target);
      // Some splash images start transparent and fade in after their load event.
      setTimeout(() => record(target), 100);
    };
    document.addEventListener('load', load, true);
    window[key] = () => {
      document.removeEventListener('load', load, true);
      for (const img of document.images) record(img);
      delete window[key];
      return Array.from(seen.values());
    };
  }, { key, origin: u.origin });

  const responses = new Map();
  function observe(res) {
    const req = res.request();
    if (req.resourceType() !== 'image' || req.method() !== 'GET' || res.status() !== 200 ||
        req.redirectedFrom() || res.fromServiceWorker() || responses.size >= 160) return;
    const url = new URL(res.url());
    if (url.origin === u.origin && !url.search && !url.hash && !url.username && !url.password &&
        req.frame() === page.mainFrame()) responses.set(url.href, res);
  }
  page.on('response', observe);
  return async () => {
    try {
      if (page.isClosed() || new URL(page.url()).origin !== u.origin) return [];
      const images = await page.evaluate((k) => window[k]?.() || [], key);
      if (!Array.isArray(images)) return [];
      const ranked = images.slice(0, 100).filter((img) => responses.has(img?.url) &&
          [img.label, img.hint, img.title].every((s) => typeof s === 'string') &&
          typeof img.header === 'boolean' && [img.width, img.height].every(Number.isSafeInteger))
        .map((img) => ({ ...img, score: scoreLogo(img) }))
        .filter((img) => img.score)
        .sort((a, b) => b.score - a.score);
      const results = [];
      for (const { url, width, height, label, score } of ranked.slice(0, 12)) {
        // Chromium may evict a cached response. Skip it without downloading again.
        const bytes = await raster(responses.get(url)).catch(() => null);
        if (bytes) results.push({ url, width, height, label: label.replace(/[\p{Cc}\p{Cf}]/gu, ''), score, bytes });
        if (results.length >= 5) break;
      }
      return results;
    } finally {
      page.off('response', observe);
      responses.clear();
      await script?.[Symbol.asyncDispose]?.();
    }
  };
}

module.exports = { watchLogo };
