import { Buffer } from 'node:buffer';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {DELIVERY_PREVIEWS,EMAIL_PREVIEWS,renderActivityEmail} from '../src/email/templates.js';

test('every transactional email has matching HTML and plain text, context-specific safety and a canonical destination',()=>{
 assert.equal(EMAIL_PREVIEWS.length,11);
 for(const example of EMAIL_PREVIEWS){
  const {subject,text,html}=renderActivityEmail(example);
  assert.equal(subject,`Mercaremate · ${example.title}`);
  assert.ok(text.includes(example.detail));assert.ok(html.includes(example.detail));
  assert.match(text,/Tu seguridad primero/);assert.match(html,/Tu seguridad primero/);
  assert.match(html,/<html lang="es">/);assert.match(html,/max-width:600px/);
  const urls=[...html.matchAll(/href="([^"]+)"/g)].map(match=>match[1]);
  const destination=new URL(urls[0]);
  assert.equal(destination.origin,'https://mercaremate.com');
  assert.ok(['cuenta','publicaciones','mensajes','buzon','creditos'].includes(destination.searchParams.get('aviso')));
  assert.deepEqual(urls.slice(1),['https://mercaremate.com/','mailto:info@mercaremate.com']);
  assert.deepEqual([...html.matchAll(/<img[^>]+src="([^"]+)"/gi)].map(match=>match[1]),
   ['https://mercaremate.com/mercaremate-192.png']);
  assert.match(text,/info@mercaremate\.com/);
  assert.doesNotMatch(html,/<script|<iframe|<form|<link|@import|url\(/i);
 }
});
test('untrusted article text is escaped, never interpreted as markup, attributes or email header content',()=>{
 const {html,subject}=renderActivityEmail({kind:'published',title:'<img src=x onerror=alert(1)>\r\nBcc: victim',detail:'<a href="https://evil.example">&private</a>'});
 assert.doesNotMatch(html,/<img src=x|onerror="|<a href="https:\/\/evil/);assert.match(html,/&lt;a href=&quot;https:\/\/evil/);
 assert.doesNotMatch(subject,/[\r\n]/);
 assert.ok(html.length<30000);
});
test('moderation explains recourse and sale templates do not present an email as proof of payment',()=>{
 assert.match(renderActivityEmail(EMAIL_PREVIEWS.find(item=>item.kind==='suspension')).text,/No necesitas pagar para pedir esa revisión/);
 assert.match(renderActivityEmail(EMAIL_PREVIEWS.find(item=>item.kind==='sale')).text,/no certifica el pago/);
 assert.match(renderActivityEmail(EMAIL_PREVIEWS.find(item=>item.kind==='request')).text,/verifica el dinero directamente en tu banco/);
});

test('publication describes the optional highlight and credit notices distinguish awards from purchases',()=>{
 const published=renderActivityEmail(EMAIL_PREVIEWS.find(item=>item.kind==='published'));
 assert.match(published.text,/costo vigente en créditos para destacar este anuncio/);
 assert.match(published.html,/es opcional y no garantiza/);
 const gift=renderActivityEmail(EMAIL_PREVIEWS.find(item=>item.kind==='credits_gift'));
 assert.match(gift.text,/No es una compra ni genera un cobro/);
 const purchase=renderActivityEmail(EMAIL_PREVIEWS.find(item=>item.kind==='credits_purchase'));
 assert.match(purchase.text,/Gracias por recargar/);assert.match(purchase.text,/Últimas 5 recargas/);
 assert.match(purchase.text,/Los créditos comprados no vencen/);assert.match(purchase.text,/MB-EJEMPLO/);
});


test('only paid top-up emails identify MITRIAPP without treating it as the legal operator',()=>{
 const purchase=renderActivityEmail(EMAIL_PREVIEWS.find(item=>item.kind==='credits_purchase'));
 assert.match(purchase.text,/comercio puede aparecer como MITRIAPP/);assert.match(purchase.html,/comercio puede aparecer como MITRIAPP/);
 assert.match(purchase.text,/recarga de créditos de Mercaremate/);
 for(const item of EMAIL_PREVIEWS.filter(item=>item.kind!=='credits_purchase'))assert.doesNotMatch(renderActivityEmail(item).text,/MITRIAPP/);
});

 test('account approval email explains the badge without including private document fields',()=>{
 const item=EMAIL_PREVIEWS.find(item=>item.kind==='account_verified');
 const email=renderActivityEmail({...item,document_number:'123456789',issue_date:'2005-01-01'});
 assert.match(email.text,/revisión manual/);assert.match(email.text,/notificaciones/);assert.match(email.html,/insignia/);
 assert.doesNotMatch(email.text+email.html,/123456789|2005-01-01/);
 });

test('Auth email HTML keeps the original dynamic actions and supported security variables',async()=>{
 const variables={
  'confirm-signup':['ConfirmationURL'], 'reset-password':['ConfirmationURL'],
  'invite-user':['ConfirmationURL'], 'change-email':['NewEmail','ConfirmationURL'],
  'magic-link':['ConfirmationURL','Token'], 'reauthentication':['Token'],
  'password-changed':[], 'email-changed':['OldEmail','Email'],
  'phone-changed':['OldPhone','Phone'],
  'identity-linked':['Provider','Email'], 'identity-unlinked':['Provider','Email'],
  'factor-enrolled':['FactorType'], 'factor-unenrolled':['FactorType'],
 };
 for(const [template,expected] of Object.entries(variables)){
  const html=await readFile(new URL(`../supabase/email-templates/${template}.html`,import.meta.url),'utf8');
  assert.deepEqual([...new Set([...html.matchAll(/{{\s*\.(\w+)\s*}}/g)].map(match=>match[1]))],expected,template);
  assert.equal(html.includes('href="{{ .ConfirmationURL }}"'),expected.includes('ConfirmationURL'),template);
  assert.match(html,/<html lang="es">/);
  assert.match(html,/src="https:\/\/mercaremate\.com\/mercaremate-192\.png"/);
  assert.match(html,/mailto:info@mercaremate\.com/);
  assert.doesNotMatch(html,/www\.mibatute\.com|<script|<iframe|<form/i);
 }
});

test('digest links use private destinations and expiry titles are escaped',()=>{
 const unread=renderActivityEmail(DELIVERY_PREVIEWS.find(item=>item.kind==='unread_digest'));
 assert.match(unread.text,/Mensajes nuevos sin leer: 4. Conversaciones pendientes: 2/);
 assert.ok(unread.html.includes('?aviso=mensajes'));
 const expiry=renderActivityEmail({kind:'expiry_digest',digest:{
  upcoming:[{title:'<script>contenido</script>',date:'14/12/2026'}],expired:[{title:'Anuncio',date:'10/12/2026'}]
 }});
 assert.ok(expiry.text.includes('Próximas a vencer')&&expiry.text.includes('Vencidas'));
 assert.ok(expiry.html.includes('&lt;script&gt;contenido&lt;/script&gt;'));
 assert.doesNotMatch(expiry.html,/<script>/);
 assert.ok(expiry.html.includes('?aviso=publicaciones'));
});

test('all 30 variants use the shared email styling and stay lightweight', async()=>{
 const directory = new URL('../supabase/email-templates/',import.meta.url);
 const auth = JSON.parse(await readFile(new URL('manifest.json',directory),'utf8'));
 const authHtml = await Promise.all(auth.map(item=>readFile(new URL(item.file,directory),'utf8')));
 assert.equal(authHtml.length,13);
 assert.equal(DELIVERY_PREVIEWS.length,17);
 for(const html of [...authHtml,...DELIVERY_PREVIEWS.map(item=>renderActivityEmail(item).html)]){
  assert.match(html,/Compra, vende y dona sin comisiones\./);
  assert.match(html,/prefers-color-scheme:dark/);
  assert.match(html,/max-width:600px/);
  assert.match(html,/href="https:\/\/mercaremate\.com\/"/);
  assert.match(html,/href="mailto:info@mercaremate.com"/);
  assert.equal((html.match(/<img\b/g) || []).length,1);
  assert.doesNotMatch(html,/MiBatute|<script|<form|@import/i);
  assert.ok(Buffer.byteLength(html)<8000);
 }
});
