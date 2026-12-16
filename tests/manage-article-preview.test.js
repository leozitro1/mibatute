import test from 'node:test';
import assert from 'node:assert/strict';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {createServer} from 'vite';

test('publication management shows the public detail and keeps sale/donation controls in a single dialog',async()=>{
 const server=await createServer({server:{middlewareMode:true},appType:'custom',logLevel:'silent'});
 try{
  const {default:ManageArticleModal}=await server.ssrLoadModule('/src/components/ManageArticleModal.jsx');
  const article={id:'preview-article',owner_id:'owner',title:'Mesa de madera',description:'Descripción completa de la mesa',city:'Bogotá',locality:'Fontibón',location_reference:'Cerca a Hayuelos',status:'disponible',estado:'disponible',mode:'venta',price:25000,estado_producto:8,imagenes:['https://example.com/cover.jpg','https://example.com/second.jpg'],created_at:new Date().toISOString()};
  const render=patch=>renderToStaticMarkup(createElement(ManageArticleModal,{isOpen:true,article:{...article,...patch},user:{id:'owner'},onClose:()=>{}}));
  const inventoryOnly=renderToStaticMarkup(createElement(ManageArticleModal,{
   isOpen:true,inventoryManagementOnly:true,user:{id:'owner'},onClose:()=>{},
   article:{...article,inventory_limit:5,inventory_added:1,inventory_available:1,inventory_reserved:0,inventory_sold:0},
  }));
  assert.doesNotMatch(inventoryOnly,/Registrar venta externa|Aumentar cantidad|Disminuir cantidad/);
  assert.doesNotMatch(inventoryOnly,/Reserva de la venta|Este artículo aún no está reservado/);
  const sale=render({});
  for(const text of ['Mesa de madera','Descripción completa de la mesa','Fontibón','Cerca a Hayuelos','cover.jpg','second.jpg','Reserva de la venta','Este artículo aún no está reservado.'])assert.ok(sale.includes(text),text);
  assert.equal((sale.match(/role="dialog"/g)||[]).length,1);
  assert.ok(!sale.includes('Contactar vendedor'));
  const inventory=render({inventory_limit:5,inventory_added:4,inventory_available:1,
   inventory_reserved:1,inventory_sold:2,inventory_withdrawn:0});
  assert.match(inventory,/aria-label="Cantidad disponible"[^>]*>1<\/output>/);
  assert.doesNotMatch(inventory,/Aumentar cantidad|Disminuir cantidad/);
  for (const text of ['Inventario ·', 'Registrar venta externa', 'Retirar unidades', 'Ver historial']) {
   assert.ok(!inventory.includes(text),text);
  }
  const unsold = render({inventory_limit:5,inventory_added:5,inventory_available:4,
   inventory_reserved:0,inventory_sold:0,inventory_withdrawn:1});
  assert.doesNotMatch(unsold,/Aumentar cantidad|Disminuir cantidad/);
  const expiredInventory = {inventory_limit:5,inventory_added:1,inventory_available:1,
   inventory_reserved:0,inventory_sold:0,publication_expires_at:'2020-01-01T00:00:00Z'};
  const expiredUnsold = render(expiredInventory);
  assert.match(expiredUnsold,/Renovar publicación/);
  assert.doesNotMatch(expiredUnsold,/Reserva de la venta|Este artículo aún no está reservado/);
  assert.match(render({...expiredInventory,status:'reservado',estado:'reservado',inventory_reserved:1}),/Reserva activa/);
  assert.match(render({...expiredInventory,inventory_sold:1}),/Reserva de la venta/);

  const full = render({inventory_limit:5,inventory_added:5,inventory_available:5,
   inventory_reserved:0,inventory_sold:0,inventory_withdrawn:0});
  assert.doesNotMatch(full,/Aumentar cantidad|Disminuir cantidad/);
  const {default:EditArticleModal}=await server.ssrLoadModule('/src/components/EditArticleModal.jsx');
  const quantityEdit=renderToStaticMarkup(createElement(EditArticleModal,{
   isOpen:true,inventoryOnly:true,onClose:()=>{},article:{...article,inventory_limit:5,inventory_added:4,
    inventory_available:2,inventory_reserved:1,inventory_sold:1,inventory_withdrawn:0},
  }));
  assert.match(quantityEdit,/aria-label="Cantidad disponible"[^>]*>2<\/output>/);
  assert.doesNotMatch(quantityEdit,/<form|Guardar Cambios/);
  const expired = render({inventory_limit:5,inventory_added:4,inventory_available:3,
   inventory_reserved:0,inventory_sold:1,inventory_withdrawn:0,publication_expires_at:'2020-12-02T20:00:00Z'});
  assert.match(expired,/aria-label="Cantidad disponible"[^>]*>3<\/output>/);
  assert.doesNotMatch(expired,/Aumentar cantidad|Disminuir cantidad/);
  assert.match(expired,/>Renovar publicación<\/button>/);
  const reserved=render({status:'reservado',estado:'reservado',buyer_id:'buyer',transaction_chat:{status:'open'}});
  for(const text of ['Marcar entregado','Abrir chat','Reserva'])assert.ok(reserved.includes(text),text);
  const donation=render({mode:'donacion',price:0});
  assert.ok(donation.includes('Postulaciones'));
  assert.ok(donation.includes('Descripción completa de la mesa'));
  const selected=render({mode:'donacion',price:0,status:'reservado',estado:'reservado',ganador_id:'recipient'});
  for(const action of ['donation-action-chat','donation-action-deliver','donation-action-cancel'])assert.ok(selected.includes(action));
  assert.ok(selected.includes('Reservado para entrega'));
  const delivered=render({mode:'donacion',price:0,status:'entregado',estado:'entregado',ganador_id:'recipient'});
  assert.ok(delivered.includes('donation-action-chat'));
  assert.ok(!delivered.includes('donation-action-deliver'));
  assert.ok(!delivered.includes('donation-action-cancel'));
  const {default:ProductDetail}=await server.ssrLoadModule('/src/components/ProductDetail.jsx');
  const faq=[{question:'¿Incluye <estuche>?',answer:'Sí, incluye <estuche>.'}];
  const publicDetail=renderToStaticMarkup(createElement(ProductDetail,{isOpen:true,item:{...article,inventory_available:3,faq},user:{id:'buyer'},onContactSeller:()=>{},onClose:()=>{}}));
  assert.match(publicDetail, />Comprar<\/button>/);
  assert.match(publicDetail,/Precio por unidad.*text-right text-xs[^>]*>Disponibles: <strong[^>]*>3<\/strong>/);
  const guestDetail=renderToStaticMarkup(createElement(ProductDetail,{isOpen:true,item:{...article,inventory_available:0},onClose:()=>{}}));
  assert.match(guestDetail,/Precio por unidad.*Disponibles: <strong[^>]*>0<\/strong>/);
  assert.ok(publicDetail.includes('Cantidad'));
  assert.match(publicDetail,/Descripción de la publicación.*<details><summary>¿Incluye &lt;estuche&gt;\?<\/summary><p>Sí, incluye &lt;estuche&gt;\.<\/p><\/details>/);
  assert.doesNotMatch(guestDetail,/class="article-faq"/);
  const {default:ArticleFaqEditor}=await server.ssrLoadModule('/src/components/ArticleFaqEditor.jsx');
  const editor=entries=>renderToStaticMarkup(createElement(ArticleFaqEditor,{faq:entries,onChange:()=>{}}));
  assert.doesNotMatch(editor([]),/<textarea/);
  assert.match(editor([]),/Agregar pregunta/);
  const populated=editor([{question:'Tiene garantia',answer:'Sí.'},{question:'¿Es importado?',answer:'Sí.'}]);
  assert.match(populated,/2 de 5/);
  assert.equal((populated.match(/aria-expanded="false"/g) || []).length,2);
  assert.equal((populated.match(/hidden="" class="space-y-3/g) || []).length,2);
  assert.match(populated,/<span class="truncate">¿Es importado\?<\/span>/);
  assert.match(populated,/Crear una pregunta personalizada/);
  assert.equal((populated.match(/<option value="¿Tiene garantía\?"/g) || []).length,1);
  assert.match(populated,/<option value="custom" selected="">/);
  const suggested=editor([{question:'¿Tiene garantía?',answer:'Sí.'}]);
  assert.match(suggested,/<option value="¿Tiene garantía\?" selected="">/);
  assert.doesNotMatch(suggested,/<input/);
  assert.match(populated,/Subir pregunta 2/);
  assert.match(populated,/Bajar pregunta 1/);
  assert.ok(!publicDetail.includes('data-management-body'));
  assert.ok(!publicDetail.includes('Marcar entregado'));
  const {default:RescateArticleDetail}=await server.ssrLoadModule('/src/components/RescateArticleDetail.jsx');
  for(const mode of ['venta','donacion']) {
   const request=renderToStaticMarkup(createElement(RescateArticleDetail,{row:{articulo:{...article,mode}},user:{id:'buyer'},onClose:()=>{},actions:createElement('button',null,'Acción de la solicitud')}));
   assert.ok(request.includes(mode==='venta'?'Solicitud de compra enviada':'Solicitud de donación enviada'));
   assert.ok(request.includes('Descripción completa de la mesa'));
   assert.ok(request.includes('Acción de la solicitud'));
   assert.ok(!request.includes('Contactar vendedor'));
   assert.ok(!request.includes('<textarea'));
   assert.equal((request.match(/role="dialog"/g)||[]).length,1);
  }
 }finally{await server.close();}
});
