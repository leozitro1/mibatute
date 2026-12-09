import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { makePublicSeo } from '../server/publicSeo.js';
import { SITE_URL } from '../src/seo/publicSite.js';
import { localStatus } from './seed-applicants-local.mjs';

const supabase = localStatus();
assert.equal(supabase.API_URL, 'http://127.0.0.1:54321');
const shell = await readFile(process.env.STAGE11_SSR_SHELL, 'utf8');
const moderated = process.env.STAGE11_MODERATED_ARTICLE;
assert.match(moderated, /^[0-9a-f-]{36}$/);
const productionHandler = makePublicSeo({ url: supabase.API_URL, key: supabase.ANON_KEY,
  template: async () => shell, indexEnabled: true });
const server = createServer(productionHandler);
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const origin = 'http://127.0.0.1:' + server.address().port;

async function get(path, status = 200) {
  const start = performance.now();
  const response = await fetch(origin + path, { redirect: 'manual', signal: AbortSignal.timeout(8000) });
  const body = await response.text();
  assert.equal(response.status, status, path);
  console.log(JSON.stringify({ path, status, ms: Math.round(performance.now() - start), bytes: Buffer.byteLength(body) }));
  return { body, response };
}

async function page(path) {
  const { body, response } = await get(path);
  assert.ok(body.includes('rel="canonical" href="' + SITE_URL + path + '"'), path);
  assert.ok(body.includes('content="index, follow, max-image-preview:large"'), path);
  assert.equal(response.headers.get('x-robots-tag'), null, path);
  assert.match(body, /name="description" content="[^"]+"/);
  assert.match(body, /property="og:title"/);
  assert.match(body, /id="public-seo-page"/);
  return body;
}

try {
  await page('/');
  await page('/ciudad/bogota');
  await page('/categoria/ciclismo');
  const { body: robots } = await get('/robots.txt');
  assert.ok(robots.includes('Sitemap: ' + SITE_URL + '/sitemap.xml'));
  const { body: sitemap } = await get('/sitemap.xml');
  assert.ok(sitemap.includes('/sitemap-catalogo.xml'));
  const { body: catalog } = await get('/sitemap-catalogo.xml');
  assert.ok(catalog.includes('/ciudad/bogota'));
  const { body: products } = await get('/sitemap-productos-1.xml');
  assert.ok(!products.includes(moderated));
  const article = products.match(/<loc>[^<]*?(\/producto\/[^<]+)<\/loc>/)?.[1];
  assert.ok(article);
  const html = await page(article);
  const state = JSON.parse(html.match(/id="public-seo-page"[^>]*>([^<]+)<\/script>/)[1]);
  // The existing public card includes the seller's public ID and product attributes.
  assert.ok(state.article?.id);
  const publicSeed = JSON.stringify(state.article);
  for (const field of ['buyer_id','comprador_id','ganador_id','winner_id','recipient_id','location_reference',
    'catalog_original','email','phone','notification_address','document_number']) {
    assert.ok(!publicSeed.includes(JSON.stringify(field) + ':'), field);
  }
  const { response: redirect } = await get('/producto/' + article.slice(-36), 308);
  assert.equal(redirect.headers.get('location'), article);
  const { response: unavailable } = await get('/producto/' + moderated, 404);
  assert.match(unavailable.headers.get('x-robots-tag'), /^noindex/);
  const { response: filtered } = await get('/?city=Bogota');
  assert.match(filtered.headers.get('x-robots-tag'), /^noindex/);
} finally {
  await new Promise(resolve => server.close(resolve));
}
