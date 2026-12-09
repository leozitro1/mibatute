import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, readdir, realpath } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { brotliCompressSync, gzipSync } from 'node:zlib';
import { createRequire } from 'node:module';
import { createClient } from '@supabase/supabase-js';
import { loadEnv } from 'vite';

const host = '127.0.0.1';
const port = Number(process.env.STAGE11_PORT || 5181);
assert.ok([5181, 5182, 5183].includes(port));
const origin = `http://127.0.0.1:${port}`;
const api = 'http://127.0.0.1:54321';
const env = loadEnv('development', process.cwd(), '');
const out = await realpath(process.env.STAGE11_DIST || '/tmp/mercaremate-e11-dist');
const entry = await readFile(resolve(out, 'index.html'));
assert.equal(env.VITE_SUPABASE_URL, api);
assert.equal(env.VITE_LOCAL_SERVICES, 'true');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
const files = new Map();
for (const name of await readdir(out, { recursive: true })) {
  const ext = extname(name);
  if (!types[ext]) continue;
  const path = await realpath(resolve(out, name));
  assert.ok(path.startsWith(out + sep));
  let raw = await readFile(path);
  if ('index.html' === name && process.env.STAGE11_FIXED_HTML === 'true') {
    const harness = `<script>
      let stage11Random = 11;
      Math.random = () => ((stage11Random = (Math.imul(1664525, stage11Random) + 1013904223) >>> 0) / 4294967296);
      window.stage11Shifts = [];
      new PerformanceObserver(list => {
        for (const entry of list.getEntries()) if (!entry.hadRecentInput) {
          window.stage11Shifts.push({ at: Math.round(entry.startTime), score: entry.value,
            sources: entry.sources.map(item => ({ tag: item.node?.tagName, id: item.node?.id,
              cls: String(item.node?.className || '').slice(0, 100), from: item.previousRect.y, to: item.currentRect.y })) });
        }
      }).observe({ type: 'layout-shift', buffered: true });
    </script>`;
    raw = Buffer.from(raw.toString().replace('<head>', '<head>' + harness));
  }
  const gzip = /\.(html|js|css|svg|json|webmanifest)$/.test(name) ? gzipSync(raw) : raw;
  files.set('/' + name, { raw, gzip, ext });
}
const main = [...files].find(([name]) => /\/main-.*\.js$/.test(name))?.[1].raw.toString();
assert.ok(main?.includes(api), 'Compilar con --mode development y Supabase local.');
assert.doesNotMatch(main, /https?:\/\/[a-z0-9]+\.supabase\.co/);
const server = createServer((req, res) => {
  if (req.headers.host !== `127.0.0.1:${port}` || !['GET', 'HEAD'].includes(req.method)) {
    res.writeHead(405).end();
    return;
  }
  const path = new URL(req.url, origin).pathname;
  const file = files.get(path);
  if (!file && (path.startsWith('/api/') || extname(path))) {
    res.writeHead(404).end();
    return;
  }
  const data = file || files.get('/index.html');
  const compressed = data.gzip !== data.raw && /gzip/.test(req.headers['accept-encoding'] || '');
  const body = compressed ? data.gzip : data.raw;
  res.setHeader('Content-Type', types[data.ext]);
  res.setHeader('Content-Length', body.length);
  res.setHeader('Cache-Control', path.startsWith('/assets/') ? 'public,max-age=31536000,immutable' :
    data.ext === '.html' ? 'no-store' : 'public,max-age=3600');
  res.setHeader('Vary', 'Accept-Encoding');
  if (compressed) res.setHeader('Content-Encoding', 'gzip');
  res.end(req.method === 'HEAD' ? undefined : body);
});
const emit = value => console.log(JSON.stringify(value));
const args = ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1', '--no-proxy-server',
  '--disable-background-networking', '--disable-component-update'];
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const sum = (items, fn) => items.reduce((total, item) => total + (fn(item) || 0), 0);
const local = row => row.origin === origin || row.origin === api;

async function instrument(context, page, slow) {
  const cdp = await context.newCDPSession(page);
  const records = new Map();
  const frames = [];
  await cdp.send('Network.enable');
  await cdp.send('Performance.enable');
  if (slow) {
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 400,
      downloadThroughput: 50000, uploadThroughput: 20000, connectionType: 'cellular3g' });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  }
  cdp.on('Network.requestWillBeSent', ({ requestId, request, type }) => {
    if (!/^https?:/.test(request.url)) return;
    const url = new URL(request.url);
    records.set(requestId, { origin: url.origin, path: url.pathname, key: request.method + ' ' + url.href,
      method: request.method, type, upload: Buffer.byteLength(request.postData || '') });
  });
  function patch(id, change) {
    if (records.has(id)) Object.assign(records.get(id), change);
  }
  cdp.on('Network.requestServedFromCache', ({ requestId }) => patch(requestId, { cache: true }));
  cdp.on('Network.responseReceived', ({ requestId, response, type }) =>
    patch(requestId, { status: response.status, type, cache: response.fromDiskCache || records.get(requestId)?.cache,
      raw: Object.entries(response.headers).find(([name]) => name.toLowerCase() === 'content-length')?.[1] }));
  cdp.on('Network.loadingFinished', ({ requestId, encodedDataLength }) =>
    patch(requestId, { wire: encodedDataLength }));
  cdp.on('Network.loadingFailed', ({ requestId, errorText }) => patch(requestId, { error: errorText }));
  for (const direction of ['Sent', 'Received']) cdp.on('Network.webSocketFrame' + direction, ({ response }) =>
    frames.push({ direction, bytes: Buffer.byteLength(response.payloadData) }));

  const metrics = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(({ name, value }) => [name, value]));
  return { cdp, async measure(profile, step, action, delay = 0) {
    const seen = new Set(records.keys());
    const fromFrame = frames.length;
    const before = await metrics();
    const start = performance.now();
    let details, error;
    try { details = await action(); } catch (cause) { error = String(cause).split('\n')[0]; }
    const readyMs = Math.round(performance.now() - start);
    if (delay) await wait(delay);
    const after = await metrics();
    const rows = [...records].filter(([id]) => !seen.has(id)).map(([, row]) => row);
    const http = rows.filter(local);
    const supa = http.filter(row => row.origin === api);
    const duplicates = http.filter((row, index) => row.method === 'GET' &&
      http.findIndex(candidate => candidate.key === row.key) !== index);
    const downloads = Object.fromEntries([...new Set(http.map(row => row.type))].map(type =>
      [type, { count: http.filter(row => row.type === type).length,
        bytes: sum(http.filter(row => row.type === type), row => row.wire) }]));
    emit({ profile, step, readyMs, windowMs: Math.round(performance.now() - start), details, error,
      requests: http.length, wire: sum(http, row => row.wire), cached: http.filter(row => row.cache).length,
      supa: supa.length, rest: supa.filter(row => row.path.startsWith('/rest/v1/') && row.method !== 'OPTIONS').length,
      supaWire: sum(supa, row => row.wire), supaUpload: sum(supa, row => row.upload),
      frames: frames.length - fromFrame, frameBytes: sum(frames.slice(fromFrame), row => row.bytes),
      heap: after.JSHeapUsedSize, heapBefore: before.JSHeapUsedSize,
      taskMs: Math.round((after.TaskDuration - before.TaskDuration) * 1000),
      scriptMs: Math.round((after.ScriptDuration - before.ScriptDuration) * 1000),
      layoutMs: Math.round((after.LayoutDuration - before.LayoutDuration + after.RecalcStyleDuration - before.RecalcStyleDuration) * 1000),
      duplicates: duplicates.map(row => row.path), failures: http.filter(row => row.status >= 400 || row.error).map(({ path, status, error }) => ({ path, status, error })),
      blocked: [...new Set(rows.filter(row => !local(row)).map(row => row.origin))],
      endpoints: supa.map(({ path, method, status, wire }) => ({ path, method, status, wire })), downloads });
  }};
}

async function navigate(page) {
  await page.goto(origin, { waitUntil: 'domcontentloaded' });
  await page.getByRole('searchbox').or(page.getByRole('textbox', { name: 'Buscar', exact: true })).first().waitFor();
  await page.waitForLoadState('networkidle');
  return page.evaluate(() => {
    const n = performance.getEntriesByType('navigation')[0];
    return { ttfb: Math.round(n.responseStart), downloadMs: Math.round(n.responseEnd - n.responseStart),
      dcl: Math.round(n.domContentLoadedEventEnd),
      catalogImages: [...document.images].filter(image =>
        image.currentSrc.startsWith('http://127.0.0.1:54321/storage/v1/object/public/local-images/') && image.complete && image.naturalWidth)
        .map(image => ({ path: new URL(image.currentSrc).pathname, cssWidth: Math.ceil(image.getBoundingClientRect().width),
          role: image.closest('.featured-ticker-card') ? 'featured' : 'card' })),
      dpr: devicePixelRatio,
      paints: Object.fromEntries(performance.getEntriesByType('paint')
        .map(item => [item.name, Math.round(item.startTime)])) };
  });
}
async function login(context, role) {
  const client = createClient(api, env.VITE_SUPABASE_ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await client.auth.signInWithPassword({ email: role + '@example.com', password: '123456' });
  assert.ifError(error);
  await context.addInitScript(({ key, session, allowed }) => {
    if (location.origin === allowed && !localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(session));
  }, { key: client.auth.storageKey, session: data.session, allowed: origin });
}
async function compareSigned(browser, options, profile) {
  for (const role of ['comprador', 'vendedor']) {
    const context = await browser.newContext({ ...options, serviceWorkers: 'block', reducedMotion: 'reduce' });
    await login(context, role);
    const page = await context.newPage();
    const probe = await instrument(context, page, false);
    await probe.measure(profile, 'Portada ' + role, () => navigate(page), 700);
    await context.close();
  }
}

const modes = [
  ['escritorio', { viewport: { width: 1440, height: 900 } }],
  ['móvil', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }],
  ['móvil 3G', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }],
];
const title = process.env.STAGE11_FAQ_TITLE || 'Huevos de Carton';

await new Promise(done => server.listen(port, host, done));
let browser;
try {
  if (process.argv.includes('--serve')) {
    emit({ origin });
    await new Promise(done => process.once('SIGTERM', done));
  } else {
    const { chromium } = createRequire(import.meta.url)(process.env.STAGE11_PLAYWRIGHT || 'playwright');
    browser = await chromium.launch({ args });
    if (process.argv.includes('--cls')) {
      assert.equal(process.env.STAGE11_FIXED_HTML, 'true');
      const profile = { viewport: { width: 1350, height: 940 }, reducedMotion: 'reduce' };
      for (let run = 1; run <= 3; run++) {
        const context = await browser.newContext(profile);
        const page = await context.newPage();
        const delay = Number(process.env.STAGE11_CLS_RPC_DELAY_MS || 0);
        assert.ok(Number.isFinite(delay) && delay >= 0 && delay <= 4000);
        if (delay) await context.route(api + '/rest/v1/rpc/home_article_page', async route => {
          await wait(delay);
          await route.continue();
        });
        await page.goto(origin);
        await page.waitForLoadState('networkidle');
        await wait(1000);
        emit({ run, shifts: await page.evaluate(() => window.stage11Shifts) });
        await context.close();
      }
    } else if (process.argv.includes('--long')) {
      const context = await browser.newContext(modes[0][1]);
      await login(context, 'vendedor');
      const pages = await Promise.all(Array.from({ length: 3 }, () => context.newPage()));
      const probes = await Promise.all(pages.map(page => instrument(context, page, false)));
      await Promise.all(pages.map(navigate));
      const [active, idle, hidden] = pages;
      const sessionMs = 600000;
      await active.bringToFront();
      const state = page => page.evaluate(() => ({ visibility: document.visibilityState, focus: document.hasFocus() }));
      await Promise.all([
        probes[0].measure('vendedor · 3 pestañas', 'Navegar 10 minutos', async () => {
          const initial = await state(active);
          const actions = ['libros', 'bicicleta', 'mesa', 'ropa', 'celular'];
          const count = 20;
          const start = performance.now();
          for (let index = 0; index < count; index++) {
            const box = active.getByRole('textbox', { name: 'Buscar', exact: true });
            await box.fill(actions[index % actions.length]);
            await box.press('Enter');
            await active.mouse.wheel(0, index % 2 ? -480 : 480);
            await wait(Math.max(0, start + (index + 1) * sessionMs / count - performance.now()));
          }
          return { initial, final: await state(active), actions: count };
        }),
        probes[1].measure('vendedor · 3 pestañas', 'Inactiva 10 minutos', async () => {
          const initial = await state(idle);
          await wait(sessionMs);
          return { initial, final: await state(idle) };
        }),
        probes[2].measure('vendedor · 3 pestañas', 'Tercera pestaña sin interacción 10 minutos', async () => {
          const initial = await state(hidden);
          await wait(sessionMs);
          return { initial, final: await state(hidden) };
        }),
      ]);
    } else {
      for (const [profile, options] of modes) {
        const comparison = process.argv.includes('--compare');
        if (comparison && profile === 'móvil 3G') continue;
        const context = await browser.newContext({ ...options, serviceWorkers: 'block',
          ...(comparison ? { reducedMotion: 'reduce' } : {}) });
        if (comparison) await context.addInitScript(() => {
          let seed = 11;
          Math.random = () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296);
        });
        const page = await context.newPage();
        page.setDefaultTimeout(18000);
        const probe = await instrument(context, page, profile === 'móvil 3G');
        await page.coverage.startJSCoverage({ resetOnNavigation: false });
        await page.coverage.startCSSCoverage({ resetOnNavigation: false });
        await probe.measure(profile, 'Portada fría', () => navigate(page), 700);
        for (const [kind, coverage] of [['JS', await page.coverage.stopJSCoverage()], ['CSS', await page.coverage.stopCSSCoverage()]]) {
          const own = coverage.filter(item => item.url.startsWith(origin + '/assets/'));
          emit({ profile, coverage: kind, files: own.map(item => {
            const path = new URL(item.url).pathname;
            const source = item.source ?? item.text ?? files.get(path).raw.toString();
            const used = new Uint8Array(source.length);
            if (kind === 'JS') {
              const ranges = item.functions.flatMap(fn => fn.ranges)
                .sort((a, b) => (b.endOffset - b.startOffset) - (a.endOffset - a.startOffset));
              for (const range of ranges) used.fill(Number(range.count > 0), range.startOffset, range.endOffset);
            } else {
              for (const range of item.ranges) used.fill(1, range.start, range.end);
            }
            let usedBytes = 0;
            for (let index = used.indexOf(1); index >= 0;) {
              const next = used.indexOf(0, index);
              usedBytes += Buffer.byteLength(source.slice(index, next < 0 ? undefined : next));
              index = next < 0 ? -1 : used.indexOf(1, next);
            }
            return { name: path.split('/').pop(), bytes: Buffer.byteLength(source), usedBytes };
          }) });
        }
        await probe.measure(profile, 'Portada caliente', () => navigate(page), 700);
        await probe.measure(profile, 'Buscar', async () => {
          const box = page.getByRole('textbox', { name: 'Buscar', exact: true });
          await box.fill('libros');
          await box.press('Enter');
          await wait(500);
          await page.waitForLoadState('networkidle');
        }, 1700);
        if (comparison) {
          await context.close();
          if (process.argv.includes('--roles')) await compareSigned(browser, options, profile);
          continue;
        }
        await probe.measure(profile, 'Filtrar', async () => {
          const toggle = page.getByRole('button', { name: 'Categorías', exact: true });
          if (await toggle.isVisible()) await toggle.click();
          await page.locator('#category-filters button[aria-pressed="false"]').first().click();
          await wait(500);
          await page.waitForLoadState('networkidle');
        }, 1700);
        const box = page.getByRole('textbox', { name: 'Buscar', exact: true });
        await page.locator('#category-filters').getByRole('button', { name: 'Todo', exact: true }).click();
        await box.fill(title);
        await box.press('Enter');
        const card = page.getByText(title, { exact: true }).first();
        await probe.measure(profile, 'Abrir ficha', async () => {
          await card.click();
          await page.locator('.article-faq summary').first().waitFor();
          await page.waitForLoadState('networkidle');
        }, 1700);
        await probe.measure(profile, 'Desplegar FAQ', async () => {
          const faq = page.locator('.article-faq summary').first();
          await faq.click();
          await faq.locator('..').evaluate(element => { if (!element.open) throw new Error('FAQ cerrada'); });
        }, 1000);
        await context.close();
        for (const role of ['comprador', 'vendedor']) {
          const signed = await browser.newContext(options);
          await login(signed, role);
          const auth = await signed.newPage();
          const signedProbe = await instrument(signed, auth, profile === 'móvil 3G');
          await signedProbe.measure(profile, 'Portada ' + role, () => navigate(auth), 1000);
          await signed.close();
        }
      }
    }
  }
} finally {
  await browser?.close();
  server.close();
}
if (!process.argv.some(option => ['--serve', '--long', '--cls'].includes(option))) {
  const groups = {};
  for (const [name, { raw, ext }] of files) {
    const kind = ['.js', '.css', '.png', '.jpg', '.svg', '.woff2'].includes(ext) ? ext : 'otros';
    const part = groups[kind] ??= { count: 0, raw: 0, gzip: 0, brotli: 0 };
    part.count++;
    part.raw += raw.length;
    part.gzip += gzipSync(raw).length;
    part.brotli += brotliCompressSync(raw).length;
    if (kind === '.js' || kind === '.css') emit({ asset: name, raw: raw.length, gzip: gzipSync(raw).length, brotli: brotliCompressSync(raw).length });
  }
  emit({ inventory: groups, html: entry.length });
}
