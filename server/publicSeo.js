import { createClient } from '@supabase/supabase-js';
import { ARTICLE_ID, SITE_URL, PUBLIC_INDEX_ENABLED, productPath } from '../src/seo/publicSite.js';
import { metadataFor, organization } from '../src/seo/metadata.js';
import { articleImage } from '../src/seo/articleImage.js';
import {catalogPageRoute,catalogPageInfo,homeDiscoveryGroups,SEO_PAGE_SIZE} from '../src/seo/catalogDiscovery.js';

const text = value => String(value ?? '').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const json = value => JSON.stringify(value).replace(/</g,'\\u003c');
const money = new Intl.NumberFormat('es-CO',{style:'currency',currency:'COP',maximumFractionDigits:2});
const states = {disponible:'Disponible', agotada:'Agotada', reservada:'Reservada', vendida:'Finalizada', vencida:'Vencida'};

export const isPublicSeoRoute = pathname => pathname==='/' || /^\/(producto|categoria|ciudad)(?:\/|$)/.test(pathname)
  || /^\/(robots\.txt|sitemap(?:-catalogo|-productos-[0-9]+)?\.xml)$/.test(pathname);

function renderArticleFaq(faq) {
  if (!Array.isArray(faq) || !faq.length) return '';
  return `<section class="article-faq" data-seo-article-faq aria-label="Preguntas frecuentes">
    <h3>Preguntas frecuentes</h3>${faq.map(({ question, answer }) =>
      `<details><summary>${text(question)}</summary><p>${text(answer)}</p></details>`).join('')}
  </section>`;
}

function product(article) {
  const path=productPath(article.id,article.seo_slug);
  const url=SITE_URL+path;
  const sale=article.mode==='venta';
  const image=articleImage(article.image,1200);
  const price=sale&&article.price!=null?money.format(article.price):'Gratis';
  const condition=Number(article.estado_producto);
  const crumbs=[['Inicio','/']];
  if(article.categoryId)crumbs.push([article.category,'/categoria/'+article.categoryId]);
  if(article.subcategoryId)crumbs.push([article.subcategory,'/categoria/'+article.categoryId+'/'+article.subcategoryId]);
  crumbs.push([article.title,path]);
  const data={'@context':'https://schema.org','@type':'BreadcrumbList',itemListElement:crumbs.map(([name,href],i)=>({
    '@type':'ListItem',position:i+1,name,item:SITE_URL+href,
  }))};
  const graph=[data];
  if(sale&&article.price>0&&['disponible','agotada'].includes(article.availability)) graph.push({
    '@context':'https://schema.org','@type':'Product',name:article.title,
    ...(article.description?{description:article.description}:{}),...(image?{image:[image]}:{}),url,
    ...(article.brand?{brand:{'@type':'Brand',name:article.brand}}:{}),
    ...(condition>=1&&condition<=10?{additionalProperty:{'@type':'PropertyValue',name:'Condición',value:`${condition}/10`}}:{}),
    offers:{'@type':'Offer',price:article.price,priceCurrency:'COP',url,
     availability:'https://schema.org/'+(article.availability==='disponible'?'InStock':'OutOfStock')},
  });
  const seed={id:article.id,city:article.city};
  return {path,seed,staticOnly:article.availability!=='disponible',title:`${article.title} en ${article.city} | Mercaremate`,image,graph,index:article.availability==='disponible',
    description:[article.title,price+' en '+article.city,states[article.availability],article.description?.trim()].filter(Boolean).join('. ').slice(0,160),
    content:`<nav aria-label="Ruta">${crumbs.slice(0,-1).map(([name,href])=>`<a href="${text(href)}">${text(name)}</a>`).join(' › ')}</nav>
    <h1>${text(article.title)}</h1>
    ${image?`<img class="seo-product-img" src="${text(articleImage(article.image,640))}" srcset="${text(articleImage(article.image,480))} 480w, ${text(articleImage(article.image,800))} 800w" sizes="(max-width: 600px) 100vw, 540px" width="540" height="540" fetchpriority="high" alt="${text(article.title)}">`:''}
    <p><strong>${text(price)}</strong> · ${text(states[article.availability])}</p>
    <p>${text([article.category,article.subcategory,article.locality,article.city].filter(Boolean).join(' · '))}</p>
    ${condition>=1&&condition<=10?`<p>Condición ${condition}/10</p>`:''}
    <p class="seo-description">${text(article.description)}</p>${renderArticleFaq(article.faq)}`};
}

function paginationHtml(pagination) {
  if(!pagination||(!pagination.previous&&!pagination.next))return '';
  return `<nav class="seo-pagination" aria-label="Páginas del catálogo">
   ${pagination.previous?`<a rel="prev" href="${text(pagination.previous)}">Anterior</a>`:''}
   <span aria-current="page">Página ${pagination.page}</span>
   ${pagination.next?`<a rel="next" href="${text(pagination.next)}">Siguiente</a>`:''}</nav>`;
}

function homeDiscoveryHtml(data) {
  const groups=homeDiscoveryGroups(data);
  return groups.length?`<nav class="catalog-discovery" aria-label="Explorar catálogo"><h2>Explora Mercaremate</h2>
   <div class="catalog-discovery-groups">${groups.map(({label,links})=>`<div><h3>${text(label)}</h3>
    <ul>${links.map(link=>`<li><a href="${text(link.path)}">${text(link.label)}</a></li>`).join('')}</ul></div>`).join('')}</div></nav>`:'';
}

function landing(route,parsed) {
  const description=`Consulta publicaciones de ${route.label} en Mercaremate.`;
  const pagination=catalogPageInfo(parsed,route.items);
  const visible=route.items.slice(0,SEO_PAGE_SIZE);
  const items=visible.map(item=>({name:item.title,url:SITE_URL+productPath(item.id,item.seo_slug)}));
  const title=route.label+(parsed.page>1?` · Página ${parsed.page}`:'');
  const path=parsed.page===1?parsed.base:parsed.base+'/pagina/'+parsed.page;
  return {path,label:route.label,links:route.links,pagination,seoItems:parsed.page>1?visible.map(({id,seo_slug,title,image,price})=>({id,seo_slug,title,image:articleImage(image,480),price})):undefined,title:`${title} | Mercaremate`,description,index:route.has_content&&items.length>0,
    filters:{city:route.city,category:route.category,subcategory:route.subcategory},
    graph:[{'@context':'https://schema.org','@type':'ItemList',itemListElement:items.map((item,i)=>({'@type':'ListItem',position:i+1,...item}))}],
    content:`<nav><a href="/">Inicio</a></nav><h1>${text(route.label)}</h1><p>${text(description)}</p>
      ${route.links?.length? `<nav aria-label="Subcategorías">${route.links.map(href=>`<p><a href="${text(href)}">${text(href.split('/').at(-1).replaceAll('-',' '))}</a></p>`).join('')}</nav>`:''}
      <ul>${visible.map(item=>`<li><a href="${text(productPath(item.id,item.seo_slug))}">${text(item.title)}</a></li>`).join('')}</ul>
      ${paginationHtml(pagination)}`};
}

export function renderPublicSeo(template,page,indexEnabled=false) {
  const url=SITE_URL+page.path;
  const index=indexEnabled&&page.index;
  const image=page.image || SITE_URL+'/mercaremate-512.png';
  const metas={description:page.description,robots:index?'index, follow, max-image-preview:large':'noindex, follow',
    'twitter:card':'summary_large_image','twitter:title':page.title,'twitter:description':page.description,'twitter:image':image};
  const og={type:'website',site_name:'Mercaremate',locale:'es_CO',title:page.title,description:page.description,url,image};
  const head=`<title>${text(page.title)}</title><link rel="canonical" href="${text(url)}">
    ${Object.entries(metas).map(([key,value])=>`<meta name="${key}" content="${text(value)}">`).join('')}
    ${Object.entries(og).map(([key,value])=>`<meta property="og:${key}" content="${text(value)}">`).join('')}
    ${page.graph?.map(item=>`<script data-public-seo-graph type="application/ld+json">${json(item)}</script>`).join('')??''}`;
  return template.replace(/<!-- seo:start -->[\s\S]*?<!-- seo:end -->/,()=>head)
    .replace('<div id="root"></div>',()=>`<div id="root"><main class="seo-initial">${page.content}</main></div>
      <script id="public-seo-page" type="application/json">${json({path:page.path,filters:page.filters,label:page.label,links:page.links,homeLinks:page.homeLinks,pagination:page.pagination,seoItems:page.seoItems,article:page.seed,index,staticOnly:page.staticOnly,unavailable:page.unavailable})}</script>`);
}

export function makePublicSeo({url,key,template,indexEnabled=PUBLIC_INDEX_ENABLED,client}) {
 const db=client??createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false},global:{fetch:(input,options)=>fetch(input,{...options,signal:AbortSignal.timeout(5000)})}});
 const rpc=async(name,args)=>{
  const {data,error}=await db.rpc(name,args);
  if(error)throw new Error('SEO query failed');
  return data;
 };
 const xml=(tag,paths,entry)=>`<?xml version="1.0" encoding="UTF-8"?><${tag} xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${paths.map(path=>`<${entry}><loc>${text(SITE_URL+path)}</loc></${entry}>`).join('')}</${tag}>`;
 return async (req,res,requestUrl=req.url)=>{
  const uri=new URL(requestUrl,'http://localhost');
  const path=uri.pathname.replace(/\/$/,'')||'/';
  const send=(status,type,body,index=false)=>{
   res.statusCode=status;
   res.setHeader('Content-Type',type+'; charset=utf-8');
   res.setHeader('Cache-Control','no-store');
   if(!index)res.setHeader('X-Robots-Tag','noindex, follow');
   res.end(req.method==='HEAD'?undefined:body);
  };
  if(!['GET','HEAD'].includes(req.method))return send(405,'text/plain','Método inválido.');
  try {
   if(path==='/robots.txt')return send(200,'text/plain',`User-agent: *\nDisallow: /api/\n${indexEnabled?`Sitemap: ${SITE_URL}/sitemap.xml\n`:''}`,true);
   if(path.startsWith('/sitemap')) {
    if(path==='/sitemap.xml'||path==='/sitemap-catalogo.xml'){
     const result=await rpc('seo_sitemap',{p_page:0});
     const root=path==='/sitemap.xml';
     const paths=root?['/sitemap-catalogo.xml',...Array.from({length:Number(result.pages)},(_,i)=>`/sitemap-productos-${i+1}.xml`)]:['/',...result.paths];
     return send(200,'application/xml',xml(root?'sitemapindex':'urlset',paths,root?'sitemap':'url'),true);
    }
    const number=Number(path.match(/^\/sitemap-productos-(\d+)\.xml$/)?.[1]);
    if(!Number.isSafeInteger(number)||number<1||number>100000)return send(404,'text/plain','Sitemap inexistente.');
    const paths=await rpc('seo_sitemap',{p_page:number});
    return send(paths.length?200:404,'application/xml',xml('urlset',paths,'url'),true);
   }
   let page,status=200;
   const old=path==='/'&&uri.searchParams.has('articulo');
   if(old||path.startsWith('/producto/')){
    const id=old?uri.searchParams.get('articulo'):path.slice(-36);
    const article=ARTICLE_ID.test(id||'')?await rpc('seo_article',{p_id:id}):null;
    if(article){
     page=product(article);
     if(path!==page.path){
      res.setHeader('Location',page.path);
      return send(308,'text/plain','Publicación.');
     }
    }
   } else if(path==='/' || path.startsWith('/categoria/')||path.startsWith('/ciudad/')){
    if(path==='/'){
     const homeLinks=await rpc('seo_home_links');
     page={...metadataFor('/'),index:true,homeLinks,content:`<h1>Mercaremate</h1><p>${text(metadataFor('/').description)}</p>${homeDiscoveryHtml(homeLinks)}`,
      graph:[organization,
       {'@context':'https://schema.org','@type':'WebSite',name:'Mercaremate',url:SITE_URL,inLanguage:'es-CO'}]};
    } else {
     const parsed=catalogPageRoute(path);
     if(parsed){
      const route=await rpc('seo_catalog_page',{p_path:parsed.base,p_page:parsed.page});
      if(route&&parsed.explicitFirst){
       res.setHeader('Location',parsed.base);
       return send(308,'text/plain','Catálogo.');
      }
      if(route)page=landing(route,parsed);
     }
    }
   }
   if(!page){
    status=404;
    page={path,index:false,unavailable:true,title:'Página no disponible | Mercaremate',description:'La página solicitada no está disponible.',
     content:'<h1>Página no disponible</h1><a href="/">Volver al catálogo</a>'};
   }
   if(uri.searchParams.size)page.index=false;
   return send(status,'text/html',renderPublicSeo(await template(uri.pathname),page,indexEnabled),indexEnabled&&page.index);
  } catch {
   return send(503,'text/plain','No pudimos consultar el catálogo. Intenta de nuevo.');
  }
 };
}
