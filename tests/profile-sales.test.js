import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

test('sales cards keep separate operations and only show actions valid for the state',async()=>{
 const server=await createServer({server:{middlewareMode:true},appType:'custom',logLevel:'silent'});
 try {
  const {default:ProfileSales,SellerSaleRow,SaleSummary}=await server.ssrLoadModule('/src/components/ProfileSales.jsx');
  const panel=renderToStaticMarkup(createElement(ProfileSales,{userId:'seller'}));
  assert.equal((panel.match(/aria-label="Filtros de mis ventas"/g)||[]).length,1);
  assert.match(panel,/^<section aria-label="Filtros de mis ventas" class="profile-list-filters" data-has-featured="false">/);
  assert.match(panel,/<\/section><section class="profile-sales" aria-label="Operaciones como vendedor">/);
  assert.equal((panel.match(/type="search"/g)||[]).length,1);
  assert.match(panel,/aria-expanded="false"/);
  assert.deepEqual([...panel.matchAll(/<span class="mb-1 block text-xs font-semibold text-gray-600">([^<]+)<\/span>/g)]
    .map(match=>match[1]), ['Estado','Actividad','Orden']);
  assert.deepEqual([...panel.matchAll(/<option [^>]*>([^<]+)<\/option>/g)].map(match=>match[1]), [
    'Todas','Pendientes','Finalizadas','Canceladas','Archivadas',
    'Toda la actividad','Con chat','Sin chat',
    'Prioridad','Más recientes','Más antiguos',
  ]);
  assert.doesNotMatch(panel,/profile-sales-toolbar|profile-sales-filters/);
  const sale={id:'one',title:'Mesa',other_name:'Compradora Alba',quantity:2,unit_price:20000,image_url:'/mesa.jpg'};
  const summary=patch=>renderToStaticMarkup(createElement(SaleSummary,{row:{...sale,...patch}}));
  const detail=summary({state:'finished',activity_at:'2026-01-01T15:00:00Z'});
  assert.match(detail,/mesa.jpg.*Mesa.*Finalizada.*Compradora Alba.*Última actividad.*2 unidades.*Precio unitario.*20[.,]000.*Total.*40[.,]000/s);
  const activeDetail=summary({state:'negotiating',activity_at:'2026-01-01T15:00:00Z'});
  assert.doesNotMatch(activeDetail,/Última actividad|Cantidad/);
  assert.match(activeDetail,/Compradora Alba.*Precio unitario.*20[.,]000.*Total.*40[.,]000/s);
  const canceled=summary({state:'canceled',purchase_request:{outcome:'expired'},quantity:1,unit_price:null,image_url:null,reason:'Sin respuesta'});
  assert.match(canceled,/profile-sale-placeholder.*Solicitud vencida.*1 unidad<.*Sin valor registrado.*Sin respuesta/s);
  assert.doesNotMatch(canceled,/Precio unitario|Última actividad/);
  const fallback = {unit_price:null,publication_price:18000,state:'finished'};
  assert.match(summary(fallback),/Precio.*18[.,]000/s);
  const rowWithPublicationPrice=renderToStaticMarkup(createElement(SellerSaleRow,{row:{...sale,...fallback}}));
  assert.match(rowWithPublicationPrice,/18[.,]000.*Precio publicado/s);
  assert.doesNotMatch(rowWithPublicationPrice,/Sin valor registrado/);
  const render=(patch,readOnly=false)=>renderToStaticMarkup(createElement(SellerSaleRow,{row:{...sale,...patch},readOnly}));
  const pending=render({state:'pending',purchase_request:{id:'request'},chat_available:true});
  assert.match(pending,/mesa.jpg/);
  assert.match(pending,/Compradora Alba/);
  assert.match(pending,/2 unidades/);
  assert.match(pending,/40[.,]000/);
  assert.match(pending,/class="profile-compact-actions"/);
  assert.match(pending,/class="profile-row-primary">Aceptar/);
  assert.match(pending,/Rechazar/);
  assert.doesNotMatch(pending,/Abrir conversación|Calificar/);
  assert.doesNotMatch(render({state:'pending',purchase_request:{}},true),/Aceptar|Rechazar/);
  assert.match(render({id:'two',other_name:'Comprador Luis',state:'negotiating',chat_available:true}),/Comprador Luis.*Acciones/);
  assert.match(render({state:'finished',can_rate:true}),/data-rating-action="true".*aria-label="Calificar al comprador"/);
  assert.doesNotMatch(render({state:'canceled',chat_available:false}),/Abrir conversación|Calificar|Aceptar/);
 } finally {
  await server.close();
 }
});

test('desktop and mobile consume the same ordered activity menu',async()=>{
 const source=await readFile(new URL('../src/components/UserProfile.jsx',import.meta.url),'utf8');
 const activity=source.slice(source.indexOf("['Mi actividad'"), source.indexOf("['Mi cuenta'"));
 const items=[...activity.matchAll(/\['(\w+)', '/g)].map(match=>match[1]);
 assert.deepEqual(items,['publicaciones','ventas','buzon','rescates','favoritos','donaciones']);
 assert.match(source,/navigation\[0\]\[1\]\.slice\(0, 4\)/);
 assert.match(source,/index === 0 \? links\.slice\(4\)/);
 assert.equal((source.match(/<ProfileSales\b/g)||[]).length,1);
 assert.match(source,/className="profile-activity-body[^"]*"[^>]*>\s*\{section === 'ventas' && <ProfileSales/);
});
