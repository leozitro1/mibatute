import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createClient } from '@supabase/supabase-js';
import { localStatus } from './seed-applicants-local.mjs';

const offerTest=process.argv.includes('--offer');
const config=offerTest?{API_URL:process.env.VITE_SUPABASE_URL,SERVICE_ROLE_KEY:process.env.SUPABASE_SERVICE_ROLE_KEY,ANON_KEY:process.env.VITE_SUPABASE_ANON_KEY}:localStatus();
assert.equal(new URL(config.API_URL).hostname,'127.0.0.1');
const price=offerTest?45000:50000;
const options={auth:{persistSession:false,autoRefreshToken:false}};
const admin=createClient(config.API_URL,config.SERVICE_ROLE_KEY,options);
const checked=({data,error})=>{if(error)throw error;return data;};
const users=[];const article=randomUUID();
const execute=promisify(execFile);
const release=checked(await admin.from('legal_releases').select('version').eq('enabled',true).single());
async function account(name){
  const email=`purchase-candidates-${randomUUID()}@example.com`,password=randomUUID();
  const {user}=checked(await admin.auth.admin.createUser({email,password,email_confirm:true,user_metadata:{nombre:name,legal_acceptance:{terms_accepted:true,privacy_accepted:true,adult_confirmed:true,terms_version:release.version,privacy_version:release.version}}}));
  users.push(user.id);
  const client=createClient(config.API_URL,config.ANON_KEY,options);
  checked(await client.auth.signInWithPassword({email,password}));
  return {user,client};
}
const psql=(sql)=>execute('docker',['exec','supabase_db_mibatute','psql','-U','postgres','-d','postgres','-X','-qAt','-v','ON_ERROR_STOP=1','-c',sql]);
try {
  const seller=await account('Vendedor de prueba');
  const buyers=[];for(const name of ['Ana','Carlos','Laura','Diego','Sofía','Mateo'])buyers.push(await account(name));
  checked(await admin.from('seller_registrations').insert({user_id:seller.user.id,legal_name:'Vendedor de prueba',document_type:'CC',document_number:`PRUEBA-${article.slice(0,8).toUpperCase()}`,notification_address:'Dirección de prueba',phone:'3001234567',consent_version:'seller-2026-11-10.1'}));
  const draft={mode:'venta',title:'Control de Xbox — prueba solicitudes',description:'Control físico en buen estado.',city:'Bogotá',locality:'Chapinero',price:50000,location_reference:'Cerca al parque principal',imagenes:['https://ik.imagekit.io/demo/mibatute/articulos/demo/control.jpg'],estado_producto:8,category:'Videojuegos y consolas',subcategory:'Controles y periféricos de consolas',inventory_added:1};
  checked(await seller.client.rpc('publish_article_with_credit',{p_article:draft,p_request_id:article,p_use_credit:false}));
  if(offerTest){
    checked(await seller.client.rpc('schedule_offer',{article_id:article,expected:50000,delay_days:7,percentage:10}));
    await psql("update public.sale_offers set due=clock_timestamp() where article='"+article+"'");
    const stale=await buyers[0].client.rpc('request_sale_purchase',{p_article:article,p_quantity:1,p_price:50000});
    assert.match(stale.error?.message||'',/precio cambió/);
  }
  const call=(member,message)=>psql(`set role authenticated; select set_config('request.jwt.claim.sub','${member.user.id}',false); select public.request_sale_purchase('${article}',1,${price},'${message}');`);
  const invalid=await buyers[0].client.rpc('request_sale_purchase',{p_article:article,p_quantity:1,p_price:price,p_message:'usuario@example.com'});assert.match(invalid.error?.message||'',/datos de contacto/);
  let barrier;
  if (offerTest) {
    // Hold the article lock while the activation time passes, then let the six buyers proceed.
    barrier=psql(`begin; select id from public.articulos where id='${article}' for update;
      update public.sale_offers set due=clock_timestamp()+interval '450 milliseconds' where article='${article}';
      select pg_sleep(0.65); commit;`);
    await new Promise(resolve=>setTimeout(resolve,150));
  }
  const results=await Promise.allSettled(buyers.map(member=>call(member,'Puedo recogerlo a las 18:30.')));
  await barrier;
  assert.equal(results.filter(result=>result.status==='fulfilled').length,3);
  for(const result of results.filter(result=>result.status==='rejected'))assert.match(result.reason.stderr,/máximo de solicitudes pendientes/);
  const {rows}=checked(await seller.client.rpc('profile_seller_sales',{p_group_pending:true,p_status:'pending',p_page:1}));
  assert.equal(rows.length,3);assert.equal(new Set(rows.map(row=>row.article_id)).size,1);
  assert.ok(rows.every(row=>Number(row.purchase_request.price)===price));
  assert.ok(rows.every(row=>row.purchase_request.message==='Puedo recogerlo a las 18:30.' && row.quantity===1));
  const outsider=buyers.find(member=>!rows.some(row=>row.buyer_id===member.user.id));
  assert.equal(checked(await outsider.client.rpc('profile_seller_sales',{p_group_pending:true,p_status:'pending'})).rows.length,0);
  const privateRows=checked(await outsider.client.from('chats').select('purchase_request').eq('articulo_id',article));assert.equal(privateRows.length,0);
  const winner=buyers.find(member=>member.user.id===rows[0].buyer_id);
  assert.equal(checked(await winner.client.rpc('request_sale_purchase',{p_article:article,p_quantity:1,p_price:price})).alreadyPending,true);
  console.log('OK: 6 conexiones PostgreSQL independientes, 3 admitidas, 3 bloqueadas, privacidad y compatibilidad.');
  const accepted=checked(await seller.client.rpc('resolve_purchase_request',{p_chat:rows[0].chat_id,p_action:'accept',p_request:rows[0].purchase_request.id,p_price:price,p_quantity:1,p_available:1}));assert.equal(accepted.accepted,true);
  const after=checked(await admin.from('chats').select('status,purchase_request').eq('articulo_id',article));
  assert.equal(after.filter(row=>row.status==='open').length,1);assert.equal(after.filter(row=>row.purchase_request.outcome==='unavailable').length,2);
  console.log('OK: aceptación, apertura de chat y cierre de dos solicitudes sin inventario.');
}finally{
  await admin.from('activity_notifications').delete().eq('articulo_id',article);
  await admin.from('articulos').delete().eq('id',article);
  for(const id of users)await admin.auth.admin.deleteUser(id);
}
