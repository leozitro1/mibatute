import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir,mkdtemp,rm,access} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {pathToFileURL} from 'node:url';
import {join} from 'node:path';
import {PGlite} from '@electric-sql/pglite';
import {makePublicSeo} from '../server/publicSeo.js';
import {catalogPageRoute,homeDiscoveryGroups} from '../src/seo/catalogDiscovery.js';
import {prepareSeoShell} from '../scripts/build-seo.mjs';

test('build leaves the root available for the server rewrite and marks the shell noindex',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'mercaremate-seo-shell-'));
 try {
  await mkdir(join(dir,'seo'));
  await writeFile(join(dir,'index.html'),'<head><!-- seo:start --><title>Home</title><!-- seo:end --></head><div id="root"></div>');
  await prepareSeoShell(pathToFileURL(dir+'/'));
  await assert.rejects(access(join(dir,'index.html')));
  const shell=await readFile(join(dir,'seo/shell.html'),'utf8');
  assert.match(shell,/noindex, follow/);
  assert.match(shell,/<!-- seo:start -->/);
  assert.match(shell,/<div id="root"><\/div>/);
 } finally {await rm(dir,{recursive:true,force:true});}
});

test('canonical catalog paths reject filters, malformed pages and extra segments',()=>{
 assert.deepEqual(catalogPageRoute('/categoria/hogar/pagina/2'),{base:'/categoria/hogar',page:2,explicitFirst:false});
 assert.equal(catalogPageRoute('/categoria/hogar/muebles/pagina/3').page,3);
 assert.equal(catalogPageRoute('/ciudad/bogota/pagina/1').explicitFirst,true);
 for(const path of ['/ciudad/bogota/pagina/0','/ciudad/bogota/pagina/02','/categoria/a/b/c','/ciudad/bogota/pagina/-1'])
  assert.equal(catalogPageRoute(path),null);
 assert.equal(homeDiscoveryGroups({cities:[{path:'//evil.test',label:'No'}]}).length,0);
});

test('forward migration discovers active cities and paginates only public inventory',async()=>{
 const db=new PGlite();
 try {
  await db.exec(`
   create role anon; create role authenticated;
   create table public.market_cities(id text primary key,name text,active boolean);
   create table public.market_product_categories(id text primary key,filter_key text,name text,active boolean);
   create table public.market_product_subcategories(id text primary key,category_id text,filter_key text,name text,active boolean,position integer);
   create table public.articulos(id text primary key,city text,catalog_category_id text,catalog_subcategory_id text,
    seo_slug text,title text,availability text,catalog_hide_at timestamptz);
   create function public.seo_slug(t text) returns text language sql immutable as $$
    select coalesce(nullif(trim(both '-' from left(regexp_replace(translate(lower(coalesce(t,'')),
    'áéíóúüñàèìòùäëïöâêîôûç','aeiouunaeiouaeioaeiou c'),'[^a-z0-9]+','-','g'),85)),''),'publicacion')
   $$;
   create view public.seo_public_articles as select id,city,catalog_category_id,catalog_subcategory_id,
    seo_slug,title,availability,null::text as image,null::numeric as price from public.articulos a where availability<>'privada' and exists(select 1 from public.market_cities c where c.name=a.city and c.active);
   insert into public.market_cities values ('1','Bogotá',true),('2','Medellín',true),('3','Cali',true),
    ('4','Barranquilla',true),('5','Cartagena',true),('6','Bucaramanga',true),('7','Otra',false);
   insert into public.market_product_categories values ('hogar','Hogar','Hogar',true);
   insert into public.market_product_subcategories values ('muebles','hogar','Muebles','Muebles',true,1);
  `);
  const migration=await readFile(new URL('../supabase/migrations/20270126000000_stage15b_seo_discovery.sql',import.meta.url),'utf8');
  await db.exec(migration);
  const original=await readFile(new URL('../supabase/migrations/2026-12-06-stage7-public-seo.sql',import.meta.url),'utf8');
  await db.exec(original.slice(original.indexOf('create function public.seo_sitemap('),original.indexOf('revoke all on function public.seo_landings()')));
  const query=async(sql,params=[]) => (await db.query(sql,params)).rows;
  const scalar=async(sql,params=[]) => Object.values((await query(sql,params))[0])[0];
  assert.deepEqual(await scalar('select public.seo_home_links()'),{cities:[],categories:[]});
  await db.exec(`insert into public.articulos
   select lpad(n::text,3,'0'),'Bogotá','hogar','muebles','item-'||n,'Item '||n,'disponible',null
   from generate_series(1,25) n;
   insert into public.articulos values
   ('hidden','Bogotá','hogar','muebles','hidden','Hidden','disponible',now()-interval '1 day'),
   ('private','Bogotá','hogar','muebles','private','Private','privada',null),
   ('expired','Bogotá','hogar','muebles','expired','Expired','vencida',null),
   ('inactive','Otra','hogar','muebles','inactive','Inactive','disponible',null);
  `);
  for(const [city,slug] of [['Medellín','medellin'],['Cali','cali'],['Barranquilla','barranquilla'],['Cartagena','cartagena'],['Bucaramanga','bucaramanga']]){
   assert.equal(await scalar('select public.seo_catalog_page($1,1)',['/ciudad/'+slug]),null);
   await db.query("insert into public.articulos values ($1,$2,'hogar','muebles','item','Item','disponible',null)",[slug,city]);
  }
  const home=await scalar('select public.seo_home_links()');
  assert.equal(home.cities.length,6);
  assert.equal(home.categories.length,1);
  const sitemap=await scalar('select public.seo_sitemap(0)');
  assert.ok(sitemap.paths.includes('/ciudad/medellin'));
  assert.ok(sitemap.paths.includes('/categoria/hogar/muebles'));
  assert.equal((await scalar('select public.seo_sitemap(1)')).length,30);
  for(const base of ['/ciudad/bogota','/categoria/hogar','/categoria/hogar/muebles']){
   const first=await scalar('select public.seo_catalog_page($1,1)',[base]);
   const second=await scalar('select public.seo_catalog_page($1,2)',[base]);
   assert.equal(first.items.length,13);
   assert.equal(second.items.length,13);
   assert.ok(!first.items.some(x=>['hidden','private','expired'].includes(x.id)));
   assert.ok(!first.items.slice(0,12).some(x=>second.items.slice(0,12).some(y=>y.id===x.id)));
  }
  assert.equal(await scalar('select public.seo_catalog_page($1,4)',['/ciudad/bogota']),null);
  assert.equal(await scalar('select public.seo_catalog_page($1,1)',['/ciudad/otra']),null);
  await db.exec("delete from public.articulos where city='Medellín'; update public.market_cities set name='Medellin nuevo' where id='2';");
  assert.ok(!(await scalar('select public.seo_home_links()')).cities.some(x=>x.path==='/ciudad/medellin'));
  assert.ok(!(await scalar('select public.seo_sitemap(0)')).paths.includes('/ciudad/medellin'));
  assert.equal((await query("select seo_slug from public.market_cities where id='2'"))[0].seo_slug,'medellin');
  await assert.rejects(db.exec("insert into public.market_cities(id,name,active) values ('8','Bogota',true)"));
 } finally {await db.close();}
});

test('server emits initial links, self-canonicals, 404 and first-page redirects',async()=>{
 const items=Array.from({length:13},(_,i)=>({id:String(i),seo_slug:'item',title:'Item '+i}));
 const client={rpc:async(name,args)=>({data:name==='seo_home_links'?{
  cities:[{path:'/ciudad/bogota',label:'Bogotá'}],categories:[{path:'/categoria/hogar',label:'Hogar'}]
 }:name==='seo_catalog_page'?(args.p_page===1?{path:args.p_path,label:'Bogotá',has_content:true,items,links:[]}:
 args.p_page===2?{path:args.p_path,label:'Bogotá',has_content:true,items:items.slice(0,1),links:[]}:null):null})};
 const handler=makePublicSeo({client,indexEnabled:true,template:async()=>'<head><!-- seo:start --><!-- seo:end --></head><div id="root"></div>'});
 const get=async url=>{const headers={};let body;const res={setHeader:(k,v)=>headers[k]=v,end:b=>body=b};
  await handler({method:'GET',url},res);return {status:res.statusCode,headers,body};};
 const home=await get('/');
 assert.match(home.body,/<h1>Mercaremate<\/h1>/);
 assert.match(home.body,/<a href="\/ciudad\/bogota">Bogotá<\/a>/);
 assert.match(home.body,/<a href="\/categoria\/hogar">Hogar<\/a>/);
 const first=await get('/ciudad/bogota');
 assert.match(first.body,/href="\/ciudad\/bogota\/pagina\/2"/);
 const second=await get('/ciudad/bogota/pagina/2');
 assert.match(second.body,/rel="canonical" href="https:\/\/mercaremate.com\/ciudad\/bogota\/pagina\/2"/);
 assert.match(second.body,/rel="prev" href="\/ciudad\/bogota"/);
 assert.equal((await get('/ciudad/bogota/pagina/1')).headers.Location,'/ciudad/bogota');
 assert.equal((await get('/ciudad/bogota/pagina/3')).status,404);
 assert.match((await get('/ciudad/bogota?filter=anything')).headers['X-Robots-Tag'],/noindex/);
 assert.equal(second.headers['Cache-Control'],'no-store');
});
