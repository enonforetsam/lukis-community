// One user-selected, anonymous public product view. The caller owns the
// browser. Page text, logos and screenshots are untrusted visual references.
const dns = require('node:dns').promises;
const https = require('node:https');
const { BlockList, isIPv4 } = require('node:net');
const { watchLogo } = require('./campaign-logo.cjs');

const reserved = new BlockList();
for (const [address, mask] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8],
  ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24],
  ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24],
  ['203.0.113.0', 24], ['224.0.0.0', 3],
]) reserved.addSubnet(address, mask);

function productURL(link) {
  const u = new URL(link);
  if (u.protocol !== 'https:' || u.port || u.username || u.password || /[?#]/.test(u.href) ||
      u.href.length > 2048 || !/^(?:[a-z\d-]+\.)+[a-z]{2,63}$/i.test(u.hostname) ||
      /\.(?:local|localhost|internal|home|lan|onion|arpa|invalid|test)$/i.test(u.hostname))
    throw Error('Choose a public HTTPS product link without credentials, parameters or a fragment.');
  return u;
}

function chooseLogo(candidates, link) {
  const { origin, hostname } = productURL(link);
  const normalize = (s) => s.toLowerCase().replace(/[ ._-]/g, '');
  const brand = normalize(hostname.replace(/^www\./, '').split('.')[0]);
  if (brand.length < 3 || !Array.isArray(candidates)) return null;
  const matching = candidates.filter((item) => {
    if (!item || !Buffer.isBuffer(item.bytes) || !item.bytes.length ||
        typeof item.label !== 'string' || !Number.isInteger(item.score) || item.score < 70) return false;
    let url;
    try { url = productURL(item.url); } catch { return false; }
    if (url.origin !== origin || /partner|favicon|avatar|sprite|sponsor|badge/i.test(url.pathname)) return false;
    const label = item.label.replace(/\b(?:logo|wordmark|home)\b/gi, '');
    return normalize(label) === brand;
  });
  return matching.length === 1 ? matching[0] : null;
}

// Fulfill intercepted requests ourselves. Browser redirects never follow a
// 3xx response, DNS cannot change mid-run, and no cookies or auth are sent.
function anonymousFetch(agent, url, method, budget, signal) {
  return new Promise((resolve, reject) => {
    const req = https.request(url, {
      agent, method, signal, headers: { 'Accept-Encoding': 'identity' },
    }, (res) => {
      if (res.statusCode !== 200 || Number(res.headers['content-length']) > budget.remaining ||
          !['identity', undefined].includes(res.headers['content-encoding'])) {
        res.destroy();
        reject(Error('Unexpected response.'));
        return;
      }
      const chunks = [];
      res.on('error', reject);
      res.on('data', (part) => {
        budget.remaining -= part.length;
        if (budget.remaining < 0) res.destroy(Error('Product page exceeds the inspection limit.'));
        else chunks.push(part);
      });
      res.on('end', () => {
        const headers = {};
        for (const key of ['content-type', 'content-security-policy', 'cross-origin-embedder-policy',
          'cross-origin-opener-policy', 'cross-origin-resource-policy', 'x-content-type-options']) {
          if (typeof res.headers[key] === 'string') headers[key] = res.headers[key];
        }
        resolve({ status: 200, headers, body: Buffer.concat(chunks) });
      });
    });
    req.on('error', reject);
    req.end();
  });
}

async function inspectProduct(browser, link, { initialWaitMs = 14000, betweenMs = 8000 } = {}) {
  const target = productURL(link);
  const answers = await dns.lookup(target.hostname, { family: 4, all: true });
  if (!answers.length || answers.some(({ address }) => !isIPv4(address) || reserved.check(address)))
    throw Error('A public product address is required.');
  const ctx = await browser.newContext({
    viewport: { width: 1365, height: 830 }, javaScriptEnabled: true,
    permissions: [], acceptDownloads: false, serviceWorkers: 'block',
  });
  const controller = new AbortController();
  const agent = new https.Agent({
    family: 4, keepAlive: true, maxSockets: 12,
    lookup: (name, opts, cb) => cb(null, opts.all ? [answers[0]] : answers[0].address, 4),
  });
  const budget = { remaining: 96 * 1024 * 1024 };
  let timer;
  try {
    let requests = 0, navigated = false;
    const page = await ctx.newPage();
    ctx.on('page', (popup) => { if (popup !== page) popup.close().catch(() => {}); });
    await ctx.routeWebSocket(/.*/, (socket) => socket.close());
    await ctx.route('**/*', async (route) => {
      const req = route.request();
      try {
        const u = productURL(req.url());
        if (++requests > 512 || budget.remaining <= 0 || u.origin !== target.origin ||
            !['GET', 'HEAD'].includes(req.method()) || req.frame() !== page.mainFrame())
          return await route.abort();
        if (req.isNavigationRequest()) {
          if (navigated || u.href !== target.href) return await route.abort();
          navigated = true;
        }
        await route.fulfill(await anonymousFetch(agent, u, req.method(), budget, controller.signal));
      } catch {
        await route.abort().catch(() => {});
      }
    });
    const collect = await watchLogo(page, target.origin);
    async function capture() {
      await page.goto(target.href, { waitUntil: 'domcontentloaded', timeout: 28000 });
      const frames = [];
      for (const delay of [initialWaitMs, betweenMs]) {
        await page.waitForTimeout(delay);
        if (page.url() !== target.href) throw Error('The product page changed location.');
        const bytes = await page.screenshot({ type: 'jpeg', quality: 90 });
        const title = (await page.title()).slice(0, 180);
        const text = (await page.locator('body').innerText()).slice(0, 2000);
        frames.push({ bytes, title, text });
      }
      return { frames, candidates: await collect(), url: target.href };
    }
    return await Promise.race([
      capture(),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(Error('Product inspection timed out.')), 55000);
      }),
    ]);
  } finally {
    clearTimeout(timer);
    controller.abort();
    agent.destroy();
    await ctx.close();
  }
}

module.exports = { inspectProduct, chooseLogo };
