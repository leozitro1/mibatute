import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';
import {makePublicSeo} from '../server/publicSeo.js';
import { buildSeo, renderHead } from '../scripts/build-seo.mjs';
import { metadataFor, SITE_URL, PRIVATE_PATHS, LEGAL_PATHS } from '../src/seo/metadata.js';

test('public metadata uses the canonical domain; private and draft pages do not enter the index', () => {
  assert.equal(metadataFor('/').index, false);
  assert.ok([...PRIVATE_PATHS, ...LEGAL_PATHS, '/desconocida'].every(path => !metadataFor(path).index));
  const head = renderHead(metadataFor('/'));
  assert.match(head, /rel="canonical" href="https:\/\/mercaremate.com\/"/);
  assert.match(head, /property="og:url" content="https:\/\/mercaremate\.com\/"/);
  assert.match(head, /"url":"https:\/\/mercaremate\.com"/);
  assert.match(head, /"inLanguage":"es-CO"/);
  assert.match(renderHead({ title: '<title>"', description: '<script>', path: '/', index: false }), /&lt;script&gt;/);
  assert.ok(!head.includes('aggregateRating'));
});

test('the build emits initial route metadata and keeps private pages and legal drafts out of the index', async () => {
  const temp = await mkdtemp(join(tmpdir(), 'mibatute-seo-'));
  try {
    const root = pathToFileURL(`${temp}/`);
    await writeFile(new URL('index.html', root), '<html lang="es-CO"><head><!-- seo:start --><title>old</title><!-- seo:end --></head><body><div id="root"></div></body></html>');
    await buildSeo(root);
    const config = JSON.parse(await readFile(new URL('../vercel.json', import.meta.url), 'utf8'));
    for (const rule of config.rewrites.filter(rule=>rule.destination.startsWith('/seo/'))) {
      const html = await readFile(new URL(rule.destination.slice(1), root), 'utf8');
      assert.match(html, /content="noindex, follow"/);
      assert.equal((html.match(/<title>/g) || []).length, 1);
      if (LEGAL_PATHS.includes(rule.source)) assert.ok(html.includes(`${SITE_URL}${rule.source}`));
    }
    const home = await readFile(new URL('index.html', root), 'utf8');
    assert.match(home, /content="noindex, follow"/);
    assert.ok(home.includes('site-structured-data'));
    await assert.rejects(readFile(new URL('sitemap.xml',root)),{code:'ENOENT'});
    assert.ok(config.rewrites.some(rule=>rule.source==='/sitemap.xml'&&rule.destination.startsWith('/api/public-seo')));
    for (const source of ['/gestion/:path*', '/auth/callback', '/reset-password']) {
      assert.ok(config.headers.some(rule => rule.source === source && rule.headers.some(header => header.key === 'X-Robots-Tag' && header.value.includes('noindex'))));
    }
    assert.ok(!config.headers.filter(rule => rule.source === '/(.*)').some(rule => rule.headers.some(header => header.key === 'X-Robots-Tag' && header.value.includes('noindex'))));
  } finally { await rm(temp, { recursive: true, force: true }); }
});

test('public HTTP rendering protects private pages and uses current inventory and stable URLs', async()=>{
 const id='11111111-1111-1111-1111-111111111111', path=`/producto/taladro-${id}`;
 const template=async()=>'<head><!-- seo:start --><!-- seo:end --></head><div id="root"></div>';
 const item={id,seo_slug:'taladro',title:'Taladro <grande>',mode:'venta',price:180000,city:'Bogotá',
  locality:'Chapinero',category:'Herramientas',availability:'disponible',estado_producto:8,
  image:'https://ik.imagekit.io/example/image.jpg',description:'Prueba </script>',brand:'Bosch'};
 const client={rpc:async(name,args)=>({data:{
  seo_article:args?.p_id===id?item:null,
  seo_sitemap:args?.p_page===0?{pages:1,paths:['/ciudad/bogota']}:[path],
  seo_landing:{path:'/ciudad/bogota',label:'Bogotá',city:'Bogotá',has_content:true,items:[item]},
 }[name]})};
 const handler=makePublicSeo({client,template,indexEnabled:false});
 async function get(url){
  const headers={};let body;
  const res={setHeader:(k,v)=>{headers[k]=v;},end:html=>{body=html;}};
  await handler({method:'GET',url},res);
  return {code:res.statusCode,headers,body};
 }
 const initial=await get(path);
 assert.equal(initial.code,200);
 assert.match(initial.body,/<h1>Taladro &lt;grande&gt;<\/h1>/);
 assert.match(initial.body,/Chapinero.*Bogotá/);
 assert.match(initial.body,/Condición 8\/10/);
 assert.match(initial.body,/og:image.*ik\.imagekit\.io/);
 assert.match(initial.body,/rel="canonical"/);
 assert.match(initial.body,/"price":180000,"priceCurrency":"COP"/);
 assert.match(initial.body,/"@type":"Brand","name":"Bosch"/);
 assert.match(initial.body,/\\u003c\/script>/);
 assert.match(initial.headers['X-Robots-Tag'],/noindex/);
 const legacy=await get('/?articulo='+id);
 assert.equal(legacy.code,308);assert.equal(legacy.headers.Location,path);
 item.title='Taladro corregido';item.availability='agotada';
 const depleted=await get(path);
 assert.match(depleted.body,/Taladro corregido/);assert.match(depleted.body,/OutOfStock/);
 assert.match(depleted.body,/"staticOnly":true/);
 assert.equal((await get('/producto/inexistente')).code,404);
 assert.match((await get('/ciudad/bogota')).body,/"@type":"ItemList"/);
 assert.match((await get('/sitemap.xml')).body,/<loc>https:\/\/mercaremate\.com\/sitemap-productos-1\.xml<\/loc>/);
 assert.match((await get('/sitemap-productos-1.xml')).body,new RegExp(path));
 assert.doesNotMatch((await get('/robots.txt')).body,/Sitemap:/);
});
