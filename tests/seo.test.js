import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import process from 'node:process';

import { mkdtemp, writeFile, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';
import {makePublicSeo} from '../server/publicSeo.js';
import {resolvePublicSeoUrl} from '../api/public-seo.js';
import { buildSeo, renderHead } from '../scripts/build-seo.mjs';
import { metadataFor, SITE_URL, PRIVATE_PATHS, LEGAL_PATHS } from '../src/seo/metadata.js';
import { initialArticleFaq } from '../src/seo/readPublicPage.js';

test('the static homepage starts without SEO article data and a direct product reuses only its own FAQ', () => {
  assert.equal(initialArticleFaq(null, undefined, 0), undefined);
  assert.equal(initialArticleFaq({ path: '/' }, undefined, 0), undefined);
  const faq = [{ question: '¿Incluye estuche?', answer: 'Sí.' }];
  const page = { article: { id: 'product' }, faq };
  assert.equal(initialArticleFaq(page, 'product', 0), faq);
  assert.equal(initialArticleFaq(page, 'another-product', 0), undefined);
  assert.equal(initialArticleFaq(page, 'product', 1), undefined);
});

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
    for (const source of ['/gestion/:path*', '/auth/callback', '/reset-password', '/datos-personales']) {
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
  image:'https://ik.imagekit.io/example/image.jpg',description:'Prueba </script>',brand:'Bosch',
  card:{owner_id:'seller'},faq:[{question:'¿Qué incluye <el kit>?',answer:'Incluye <script>una pieza</script> & estuche.'}]};
 const client={rpc:async(name,args)=>({data:{
  seo_article:args?.p_id===id?item:null,
  seo_sitemap:args?.p_page===0?{pages:1,paths:['/ciudad/bogota']}:[path],
  seo_catalog_page:{path:'/ciudad/bogota',label:'Bogotá',city:'Bogotá',has_content:true,items:[item],links:[]},
  seo_home_links:{cities:[{path:'/ciudad/bogota',label:'Bogotá'}],categories:[]},
 }[name]})};
 const handler=makePublicSeo({client,template,indexEnabled:false});
 async function get(url, render=handler){
  const headers={};let body;
  const res={setHeader:(k,v)=>{headers[k]=v;},end:html=>{body=html;}};
  await render({method:'GET',url},res);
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
 assert.doesNotMatch(initial.body,/"owner_id"|"card"/);
 assert.match(initial.body,/<details><summary>¿Qué incluye &lt;el kit&gt;\?<\/summary><p>Incluye &lt;script&gt;una pieza&lt;\/script&gt; &amp; estuche\.<\/p><\/details>/);
 assert.equal((initial.body.match(/una pieza/g) || []).length,1);
 assert.doesNotMatch(initial.body,/FAQPage|<script>una pieza/);
 assert.doesNotMatch((await get('/ciudad/bogota')).body,/data-seo-article-faq|una pieza/);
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

 const enabled=makePublicSeo({client,template,indexEnabled:true});
 item.availability='disponible';
 for (const url of ['/',path,'/ciudad/bogota']) {
  const page=await get(url,enabled);
  assert.equal(page.code,200);
  assert.match(page.body,/content="index, follow, max-image-preview:large"/);
  assert.equal(page.headers['X-Robots-Tag'],undefined);
 }
 assert.match((await get('/robots.txt',enabled)).body,/Sitemap: https:\/\/mercaremate\.com\/sitemap\.xml/);
 for (const url of [path+'?origen=prueba','/producto/inexistente','/gestion/operaciones']) {
  const page=await get(url,enabled);
  assert.equal(page.code,url.includes('?')?200:404);
  assert.match(page.headers['X-Robots-Tag'],/noindex/);
 }
 item.availability='reservada';
 assert.match((await get(path,enabled)).headers['X-Robots-Tag'],/noindex/);
});

test('the production SEO flag indexes the catalog independently of legal review', () => {
  const result=JSON.parse(execFileSync(process.execPath,['--input-type=module','-e',`
    import {LEGAL_READY,LEGAL_REVIEW} from './src/legal/config.js';
    import {metadataFor} from './src/seo/metadata.js';
    import {PUBLIC_OPERATOR} from './src/legal/publicOperator.js';
    import {LEGAL_OPERATOR} from './server/legalOperator.js';
    console.log(JSON.stringify({
      legal:LEGAL_READY, reviewed:LEGAL_REVIEW.professionalReview,
      routes:['/','/privacidad','/datos-personales','/gestion/direccion','/auth/callback','/reset-password','/mensajes']
        .map(path=>metadataFor(path).index),
      publicFields:Object.keys(PUBLIC_OPERATOR).sort(),
      matches:['name','nit','domicile','email'].every(key=>PUBLIC_OPERATOR[key]===LEGAL_OPERATOR[key]),
    }));
  `],{cwd:new URL('..',import.meta.url),env:{...process.env,VITE_PUBLIC_INDEX_ENABLED:'true'},encoding:'utf8'}));
  assert.deepEqual(result,{
    legal:false,reviewed:false,routes:[true,false,false,false,false,false,false],
    publicFields:['brand','commercialRegistration','domicile','economicActivity','email','entityType','incorporationDate','legalRepresentative','name','nit','registry','website'],matches:true,
  });
});


test('Vercel rewrite captures never count as public URL filters', async () => {
  const path='/categoria/computadores-y-accesorios';
  const config=JSON.parse(await readFile(new URL('../vercel.json',import.meta.url),'utf8'));
  const rule=config.rewrites.find(route=>route.source.includes('seoPath(categoria'));
  assert.equal(rule.source,'/:seoPath(categoria(?:/.*)?)');
  assert.equal(rule.destination,'/api/public-seo?seoPath=/:seoPath');
  assert.equal(resolvePublicSeoUrl(`/api/public-seo?seoPath=categoria/computadores-y-accesorios&seoPath=${path}`),path);
  assert.equal(resolvePublicSeoUrl(`/api/public-seo?seoPath=${path}&seoPath=categoria/computadores-y-accesorios&filtro=uno&filtro=dos`),path+'?filtro=uno&filtro=dos');
  assert.equal(resolvePublicSeoUrl(path+'?seoPath=/otra&filtro=uno'),path+'?filtro=uno');
  assert.equal(resolvePublicSeoUrl('/api/public-seo?seoPath=foo'),null);
  assert.equal(resolvePublicSeoUrl('/api/public-seo?seoPath=sitemap-productos-1.xml'),'/sitemap-productos-1.xml');
});
