import test from 'node:test';
import assert from 'node:assert/strict';
import { cityKey, explicitCatalogCity, readCityPreference, resolveCatalogCity, saveCityPreference, vercelCityHint } from '../src/seo/citySelection.js';
import { makePublicSeo } from '../server/publicSeo.js';
import { createLocationCatalog } from '../src/data/locationCatalog.js';
import { ALL_CITIES } from '../src/seo/publicSite.js';

const cities = ['Bogotá','Medellín','Cali','Barranquilla'].map(city=>({city,active:true,localities:['Centro']}));
const resolve = options=>resolveCatalogCity({cities,...options});

test('city priority preserves direct links, then manual preference, profile, IP and Bogotá',()=>{
 assert.equal(resolve({explicitCity:'Medellin',rememberedCity:'Cali',profileCity:'Barranquilla',ipCity:'Bogotá'}),'Medellín');
 assert.equal(resolve({rememberedCity:'Cali',profileCity:'Barranquilla',ipCity:'Medellín'}),'Cali');
 assert.equal(resolve({profileCity:'Barranquilla',ipCity:'Medellín'}),'Barranquilla');
 assert.equal(resolve({ipCity:'Bogotá D.C.'}),'Bogotá');
 assert.equal(resolve({ipCity:'Santiago de Cali'}),'Cali');
 assert.equal(resolve({ipCity:'Medellin'}),'Medellín');
 assert.equal(resolve({ipCity:'Barranquilla'}),'Barranquilla');
 assert.equal(resolve({ipCity:'Desconocida'}),'Bogotá');
 assert.equal(resolve({explicitCity:'Bogotá',manualCity:'Cali'}),'Cali');
 assert.equal(resolve({cities:cities.map(c=>({...c,active:c.city!=='Medellín'})),rememberedCity:'Medellín',profileCity:'Cali'}),'Cali');
 assert.equal(resolve({cities:cities.map(c=>({...c,active:c.city!=='Bogotá'}))}),'Medellín');
 assert.equal(cityKey('BOGOTÁ D. C.'),'bogota');
});
test('explicit city URLs and national category routes keep their scope',()=>{
 const url=new URL('https://mercaremate.com/?ciudad=Cali');
 assert.equal(explicitCatalogCity({filters:{city:'Bogotá'}},url),'Bogotá');
 assert.equal(explicitCatalogCity({article:{city:'Medellín'}},url),'Medellín');
 assert.equal(explicitCatalogCity(null,url),'Cali');
 const category=explicitCatalogCity({filters:{category:'Hogar'}},new URL('https://mercaremate.com/categoria/hogar'));
 assert.equal(category,'');
 assert.equal(resolve({allowAll:true,explicitCity:category,rememberedCity:'Cali'}),'Cali');
 const continuation=explicitCatalogCity({filters:{category:'Hogar'},pagination:{page:2}},new URL('https://mercaremate.com/categoria/hogar/pagina/2'));
 assert.equal(continuation,ALL_CITIES);
 assert.equal(resolve({allowAll:true,explicitCity:continuation,rememberedCity:'Cali'}),ALL_CITIES);
});
test('browser preference stores only the manually selected city and handles unavailable storage',()=>{
 const entries=new Map(),storage={getItem:key=>entries.get(key),setItem:(key,value)=>entries.set(key,value)};
 assert.equal(readCityPreference(storage),'');
 saveCityPreference('Cali',storage);
 assert.equal(readCityPreference(storage),'Cali');
 assert.deepEqual([...entries.values()],['Cali']);
 assert.equal(readCityPreference({getItem(){throw Error('blocked');}}),'');
});
test('Vercel hint accepts encoded Colombian cities and rejects non-Colombian locations and malformed headers',()=>{
 assert.equal(vercelCityHint({'x-vercel-ip-country':'CO','x-vercel-ip-city':'Medell%C3%ADn'}),'Medellín');
 assert.equal(vercelCityHint({'x-vercel-ip-country':'US','x-vercel-ip-city':'Cali'}),undefined);
 assert.equal(vercelCityHint({'x-vercel-ip-country':'CO','x-vercel-ip-city':'%zz'}),undefined);
 assert.equal(vercelCityHint({'x-vercel-ip-country':'CO','x-vercel-ip-city':'<script>'}),undefined);
 assert.equal(vercelCityHint({}),undefined);
});
test('initial location snapshot resolves using the existing single request, including offline fallback',async()=>{
 let calls=0;
 const catalog=createLocationCatalog({rpc:async()=>{calls++;return {data:cities};}});
 assert.equal(catalog.getSnapshot().ready,false);
 await Promise.all([catalog.refresh(),catalog.refresh()]);
 assert.equal(calls,1);
 assert.equal(catalog.getSnapshot().ready,true);
 const offline=createLocationCatalog({rpc:async()=>({error:Error('offline')})});
 await assert.rejects(offline.refresh(),/offline/);
 assert.equal(offline.getSnapshot().ready,true);
 assert.equal(resolveCatalogCity({cities:offline.getSnapshot().ACTIVE_COLOMBIA_DATA}),'Bogotá');
});
test('initial SEO HTML includes only city hint, remains canonical and uncached, and makes no extra RPC',async()=>{
 let calls=0,body;
 const headers={};
 const handler=makePublicSeo({client:{rpc:async()=>{calls++;throw Error('unexpected');}},indexEnabled:true,
  template:async()=>'<head><!-- seo:start --><!-- seo:end --></head><div id="root"></div>'});
 const response={setHeader:(key,value)=>{headers[key]=value;},end:value=>{body=value;}};
 await handler({method:'GET',url:'/',headers:{'x-vercel-ip-country':'CO','x-vercel-ip-city':'Medell%C3%ADn',
  'x-vercel-forwarded-for':'192.0.2.123','x-vercel-ip-latitude':'6.25'}},response);
 assert.equal(response.statusCode,200);
 assert.equal(calls,0);
 assert.equal(headers['Cache-Control'],'no-store');
 assert.match(body,/"ipCity":"Medellín"/);
 assert.match(body,/rel="canonical" href="https:\/\/mercaremate\.com\/"/);
 assert.doesNotMatch(body,/192\.0\.2\.123|6\.25|x-vercel-ip-country/);
});
