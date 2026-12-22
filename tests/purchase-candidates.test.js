import test from 'node:test';
import assert from 'node:assert/strict';
import { purchaseMessageIssue } from '../src/components/articleValidation.js';
import { renderActivityEmail } from '../src/email/templates.js';

test('purchase messages permit product numbers and times and reject private contact details',()=>{
  for(const message of ['', 'Puedo recogerlo hoy y acepto el precio publicado.', 'Busco iPhone 15 de 256 GB. Quiero 2 a las 18:30.', 'Modelo 12345678', 'a'.repeat(200)]) assert.equal(purchaseMessageIssue(message),null,message);
  for(const message of ['3001234567','6011234567','escríbeme al +57 311 222 3333','usuario@example.com','usuario arroba gmail punto com','https://example.com','ejemplo.dev','@comprador','Telegram usuario','WhatsApp 3 0 0 1 2 3 4 5 6 7','a'.repeat(201)]) assert.ok(purchaseMessageIssue(message),message);
});

test('purchase email includes only public structured data and routes to the relevant section',()=>{
  const purchase={outcome:'pending',chatId:'12345678-1234-1234-1234-123456789abc',product:'Bicicleta',buyer:'Ana',quantity:2,total:100000,image:'https://ik.imagekit.io/demo/mibatute/articulos/a/b.jpg',message:'Mensaje privado de prueba'};
  const email=renderActivityEmail({kind:'request',title:'¡Tienes una nueva solicitud de compra!',detail:'Tienes 36 horas para responder.',purchase});
  assert.equal(email.subject,'¡Tienes una nueva solicitud de compra!');
  for(const value of ['Bicicleta','Ana','36 horas','Ver solicitud de compra','aviso=ventas','100.000']) assert.ok(email.text.includes(value),value);
  assert.ok(email.html.includes(purchase.image));
  assert.ok(!email.html.includes(purchase.message));
  assert.ok(!email.text.includes(purchase.message));
  const closed=renderActivityEmail({kind:'purchase_accepted',title:'Solicitud vencida',purchase:{...purchase,outcome:'expired',image:'https://evil.example/image.jpg'}});
  assert.ok(closed.text.includes('aviso=compras'));
  assert.ok(!closed.html.includes('evil.example'));
});
