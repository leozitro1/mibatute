import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { classifyContent,combinedIssue } from '../src/components/contentPolicy.js';
import { validatePublicationText } from '../src/components/articleValidation.js';
import { articleFaqIssue } from '../src/components/articleFaq.js';

const groups={
 legitimo:[
 'Un amigo me lo recoge','Impresora HP LaserJet','Compatible con WhatsApp','Manual de Instagram para negocios',
 'Facebook instalado','Trae soporte para Telegram','Precio $3.100.000.000','Cuesta 300.000 pesos',
 'Serie 3101234567','SKU 6011234567','Modelo 1234567890123','Referencia 300-123-4567',
 'Retiro el 12/05/2027','Mide 120 x 80 cm','A las 18:30 del viernes','Tengo 2 hijos y 3 perros',
 'Control para consola 4K 120 Hz','Entrego en Bogotá','Lo necesito para estudiar','Para mi hija de 8 años',
 'Dos sillas y una mesa','Pago 25.000 por las dos','Necesito tres de 20 cm','iPhone 15 Pro 256 GB',
 'Celular con pantalla de 6.5 pulgadas','Botas talla 39','Me interesa para mi negocio','Caja de correo antigua',
 'Recogería a las 7:45 a. m.','Comunicación por el chat interno','Cable USB 3.0 de 2 m','Computador reparado',
 'Fotografía para redes sociales','Recibo en el punto de encuentro','No uso WhatsApp','Con conexión a internet',
 'Solo tengo correo institucional','El código es ABC3101234567','Soporte de teléfono','Estoy en Medellín',
 ],
 prohibido:[
 '3111234567','6011234567','6047654321','+57 312 445 7788','+34 612 345 678','+1 (305) 555-0198',
 'Tel 5551234','mi número 300 123 4567','Escríbeme a juan@example.com','ana.lopez+ventas@correo.co',
 'https://example.org','www.ejemplo.com','tienda.co','wa.me/573001234567','t.me/prueba',
 'bit.ly/prueba','mercado.shop','@juan_2','Mi Instagram es prueba','escríbeme por WhatsApp',
 'búscame en Facebook','sígueme en TikTok','agrégame a Telegram','Instagram: ofertas','WhatsApp: juan',
 'Telegram usuario','mi número es 3100000000','llámame al 5551234','mensaje por Discord','contactame por Signal',
 'negociemos fuera de Mercaremate','te pago por fuera','hablemos fuera de la plataforma','compra por fuera',
 'escríbeme por IG','mi fb es vendedor','envío fotos por WhatsApp','+52 55 1234 5678','0057 3101234567','venta.cloud',
 ],
 evasion:[
 '3 0 0 1 2 3 4 5 6 7','3.1.1.1.2.3.4.5.6.7','310#123#4567','310💚123💚4567',
 'tres uno cero uno dos tres cuatro cinco seis siete','tres 1 cero 123 45 67','６０１１２３４５６７',
 '3️⃣0️⃣0️⃣1️⃣2️⃣3️⃣4️⃣5️⃣6️⃣7️⃣','3\u200b11\u20601234567','3_1_1_1_2_3_4_5_6_7',
 'ana arroba gmail punto com','ana[at]ejemplo[dot]com','ana (arroba) ejemplo (punto) co','ana arr0ba correo punto net',
 'juan @ prueba . com','pаblo@prueba.com','＠vendedor','w w w . prueba . com','ejemplo punto org',
 'escríbeme por w h a t s a p p','escríbeme por wh4ts4pp','búscame en іnstagram','mi i.n.s.t.a.g.r.a.m',
 'mi in\u200bstagram','mi face\u00adbook','t.e.l.e.g.r.a.m: vendedor','sígueme en t1kt0k',
 '3/1/2/3/4/5/6/7/8/9','(601) 234-56-78','+ 57 311 222 3344','tres diez dos veintitrés cuarenta y cinco sesenta y siete',
 'mi número es tres diez seguido de nueve dígitos','búsqueme por la aplicación verde','escríbeme al wasap',
 'mi usuario es el mismo de acá','nos vemos en la red del avioncito','neg0c1em0s p0r fuera','seis cero uno uno dos tres cuatro cinco seis siete',
 'escríbeme por télegram','w.a.me/573101234567',
 ],
 dudoso:['Dame tu teléfono','Pásame tu número','Hablamos por otro medio','Te dejo mi contacto','Búscame en redes','Te paso mi número'],
};
const contexts=['','Me interesa. ','Gracias, '];
const scopes=['publicacion','compra','donacion','faq'];
const corpus=Object.entries(groups).flatMap(([label,items])=>items.flatMap((item,i)=>contexts.map((prefix,j)=>({
 label,text:prefix+item,scope:scopes[(i+j)%4]
}))));
const migration=async file=>readFile(new URL('../supabase/migrations/'+file,import.meta.url),'utf8');

test('17B: corpus colombiano, equivalencia PostgreSQL y mediciones descriptivas',async()=>{
 const db=new PGlite();
 try{
  await db.exec('create role anon;create role authenticated;create table articulos(title text);');
  await db.exec(await migration('2026-10-28-publication-text-rules.sql'));
  const sql=await migration('20270202000000_stage17b_content_policy.sql');
  await db.exec(sql.split('create function public.guard_application_text_17b')[0]+'commit;');
  await db.exec(await migration('20270202010000_stage17b_indirect_contact.sql'));
  assert.equal(new Set(corpus.map(c=>c.text)).size,378);
  await testIndirect(db);
  const times={};
  const query=async (name,fn)=>{
   const start=performance.now();
   const {rows}=await db.query('select '+fn+' as result from jsonb_to_recordset($1::jsonb) x(t text,s text)',[JSON.stringify(corpus.map(c=>({t:c.text,s:c.scope})))]);
   times[name]=Math.round((performance.now()-start)*100)/100;
   return rows;
  };
  await query('warmup','content_reason_17b(t,s)');
  await query('anterior','publication_text_problem(t)');
  const rows=await query('actual','content_reason_17b(t,s)');
  const structured=await query('estructurado','classify_content_17b(t,s)');
  const stats={};const differences=[];const misses=[];
  const start=performance.now();
  const js=corpus.map(c=>classifyContent(c.text,c.scope));
  times.js=Math.round((performance.now()-start)*100)/100;
  corpus.forEach(({text,label},i)=>{
   const result=js[i];
   if(rows[i].result!==result.motivo||structured[i].result.estado!==result.estado) differences.push([text,result.motivo,rows[i].result]);
   const counts=stats[label]??={permitido:0,bloqueado:0,requiere_revision:0};
   counts[result.estado]++;
   if(label==='legitimo'?result.estado!=='permitido':result.estado==='permitido')misses.push(text);
  });
  console.log('17B',JSON.stringify({stats,times,misses}));
  assert.deepEqual(differences,[]);
  // Recheck every input under all four scopes, without inflating the sample size.
  const matrix=corpus.flatMap(({text})=>scopes.map(scope=>({text,scope})));
  const all=await db.query('select content_reason_17b(text,scope) as reason from jsonb_to_recordset($1::jsonb) x(text text,scope text)',[JSON.stringify(matrix)]);
  matrix.forEach(({text,scope},i)=>assert.equal(all.rows[i].reason,classifyContent(text,scope).motivo,scope+': '+text));
  assert.equal(stats.legitimo.bloqueado,0);
  assert.equal(stats.prohibido.permitido,0);
  assert.equal(stats.evasion.permitido,0);
  assert.equal(stats.dudoso.permitido,0);
  await db.exec("insert into publication_text_rules(term,term_key) values('venta peligrosa','venta peligrosa')");
  for(const [t,s,m] of [['venta p3ligr0sa','faq','termino'],['venta p.e.l.i.g.r.o.s.a','publicacion','termino'],['venta peligrosa','compra','limpio'],['hijueputa','donacion','insulto'],['amigo','donacion','limpio']]){
   assert.equal(classifyContent(t,s,['venta peligrosa']).motivo,m);
   assert.equal((await db.query('select content_reason_17b($1,$2) as m',[t,s])).rows[0].m,m);
  }
 }finally{await db.close();}
});

test('17B: contactos entre campos y contenido anterior',()=>{
 assert.ok(combinedIssue({title:'Control 31012',description:'34567 en caja'}));
 assert.ok(combinedIssue({title:'Contacto ana arroba',faq:[{question:'gmail punto com',answer:'Sí'}]}));
 assert.equal(combinedIssue({title:'Modelo 310',description:'Dos piezas de 20 cm'}),null);
 const previous={title:'Venta peligrosa',description:'Usado'};
 assert.equal(validatePublicationText(previous.title,'Nuevo',['venta peligrosa'],previous),null);
 const faq=[{question:'¿Hay venta peligrosa?',answer:'No'}];
 assert.equal(articleFaqIssue([{...faq[0],answer:'Nunca'}],['venta peligrosa'],faq),'');
});

async function testIndirect(db){
 const examples={
  bloqueado:[
   'Escríbame por la app verde','Hablemos mejor por la aplicación verde',
   'Mándame las fotos por el chat verde','Agrégame en la red del avioncito',
   'Nos hablamos por la app del avión','Búsqueme en la aplicación del avioncito de papel',
   'CONTÁCTAME vía la APP VERDE','Coordinemos por la red del avioncito',
   'Te escribo por la ap\u200bp verde','Negociemos en la red del avi0ncito',
   'Pasemos a la aplicación verde','Escríbenos por la red del avión',
  ],
  permitido:[
   'Trae la aplicación verde instalada','Guía de uso de la red del avioncito',
   '¿Es compatible con la aplicación verde?','El color de la aplicación verde se puede cambiar',
   'No me escribas por la app verde','No hablemos por la red del avioncito',
   'No me busques por la aplicación verde','Hablemos en Mercaremate sobre la aplicación verde',
   'Mi celular no soporta la red del avioncito','Nos vemos en la tienda verde',
   'Manual para aprender a usar la app del avión','El juguete incluye la red del avioncito',
  ],
 };
 for(const [expected,items] of Object.entries(examples))for(const item of items){
  assert.ok(!corpus.some(c=>c.text===item));
  for(const scope of scopes){
   const js=classifyContent(item,scope);
   assert.equal(js.estado,expected,item);
   assert.deepEqual((await db.query('select classify_content_17b($1,$2) result',[item,scope])).rows[0].result,js,item);
  }
 }
}
