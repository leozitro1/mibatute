import process from 'node:process';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { wompiConfig, checkoutUrl, sha256, verifyWompiEvent } from '../server/wompi.js';
import checkout from '../api/wompi-checkout.js';
import events from '../api/wompi-events.js';
import {hostedSandboxCheckoutUrl} from '../src/components/wompiWidget.js';

const configEnv = {
  WOMPI_ENABLED:'true', WOMPI_ENVIRONMENT:'test', WOMPI_PUBLIC_KEY:'pub_test_fixture', WOMPI_PRIVATE_KEY:'prv_test_fixture',
  WOMPI_INTEGRITY_SECRET:'test_integrity_fixture', WOMPI_EVENTS_SECRET:'test_events_fixture',
  SUPABASE_URL:'https://fixture.supabase.co', SUPABASE_ANON_KEY:'fixture-anon', SUPABASE_SERVICE_ROLE_KEY:'fixture-service',
};
const makeEvent = () => {
  const data = { transaction:{id:'transaction-1',status:'APPROVED',amount_in_cents:200000,reference:'untrusted-reference',currency:'USD'} };
  const timestamp=1234567890;
  return { event:'transaction.updated',environment:'test',data,timestamp,
    signature:{properties:['transaction.id','transaction.status','transaction.amount_in_cents'],
      checksum:sha256(`transaction-1APPROVED200000${timestamp}${configEnv.WOMPI_EVENTS_SECRET}`)} };
};
const call = async (handler,method,body) => {
  let status,result;
  const headers={};
  await handler({method,body,headers:{},url:'/api/wompi-checkout'},
    {setHeader(k,v){headers[k]=v;},end(value){status=this.statusCode;result=JSON.parse(value);}});
  return {status,result,headers};
};

test('Wompi is opt-in, separates environments and never exposes secrets in checkout URLs', () => {
  assert.equal(wompiConfig({...configEnv,WOMPI_ENABLED:undefined}).configured,false);
  assert.equal(wompiConfig({...configEnv,WOMPI_ENABLED:'false'}).configured,false);
  assert.equal(wompiConfig(configEnv).configured,true);
  assert.equal(wompiConfig({...configEnv,WOMPI_ENVIRONMENT:'prod'}).configured,false);
  const order={reference:'MB-fixture',amount_in_cents:200000,currency:'COP',expires_at:'2026-10-14T00:00:00Z'};
  const url=new URL(checkoutUrl(order,wompiConfig(configEnv)));
  assert.equal(url.origin,'https://checkout.wompi.co');
  assert.equal(url.searchParams.get('amount-in-cents'),'200000');
  assert.equal(url.searchParams.get('signature:integrity'),sha256(`MB-fixture200000COP${order.expires_at}${configEnv.WOMPI_INTEGRITY_SECRET}`));
  for(const key of ['WOMPI_PRIVATE_KEY','WOMPI_INTEGRITY_SECRET','WOMPI_EVENTS_SECRET','SUPABASE_SERVICE_ROLE_KEY']) {
    assert.equal(url.href.includes(configEnv[key]),false);
  }
  const event=makeEvent();
  assert.equal(verifyWompiEvent(event,configEnv.WOMPI_EVENTS_SECRET),true);
  event.data.transaction.amount_in_cents=100000;
  assert.equal(verifyWompiEvent(event,configEnv.WOMPI_EVENTS_SECRET),false);
  assert.equal(verifyWompiEvent({signature:{properties:['__proto__']},timestamp:0},'secret'),false);
});

test('disabled payment routes do no network work; signed webhooks use canonical server-side payment data', async t => {
  const local={...configEnv,WOMPI_LOCAL_SANDBOX:'true',SUPABASE_URL:'http://127.0.0.1:54321'};
  const previous=Object.fromEntries(Object.keys(local).map(key=>[key,process.env[key]]));
  Object.assign(process.env,local);
  t.after(()=>{for(const [key,value] of Object.entries(previous)) {if(value===undefined)delete process.env[key];else process.env[key]=value;}});
  const calls=[];
  t.mock.method(globalThis,'fetch',async(input,options)=>{
    const url=String(input);calls.push({url,options});
    if(url.includes('/transactions/')) {
      return new Response(JSON.stringify({data:{id:'transaction-1',status:'APPROVED',amount_in_cents:200000,currency:'COP',reference:'MB-canonical'}}),{status:200});
    }
    if(url.endsWith('/rpc/reconcile_wompi_sandbox')) return new Response(JSON.stringify({accepted:true,credited:true,balance:2}),{status:200});
    throw new Error('Unexpected network request');
  });
  process.env.WOMPI_ENABLED='false';
  const disabled=await call(checkout,'GET');
  assert.equal(disabled.status,200);assert.equal(disabled.result.configured,false);
  assert.equal(disabled.headers['Cache-Control'],'no-store');
  assert.equal((await call(checkout,'POST',{credits:2})).status,503);
  assert.equal((await call(events,'POST',makeEvent())).status,503);
  assert.equal(calls.length,0);
  process.env.WOMPI_ENABLED='true';
  assert.equal((await call(events,'POST',{...makeEvent(),environment:'prod'})).status,401);
  assert.equal((await call(events,'POST',{...makeEvent(),signature:{checksum:'bad'}})).status,401);
  assert.equal((await call(checkout,'POST',{credits:999})).status,401);
  assert.equal(calls.length,0);
  assert.equal((await call(events,'POST',makeEvent())).status,200);
  assert.equal(calls.length,2);
  assert.equal(calls[0].options.headers.Authorization,`Bearer ${configEnv.WOMPI_PRIVATE_KEY}`);
  const settlement=JSON.parse(calls[1].options.body);
  assert.equal(settlement.p_order_reference,'MB-canonical');assert.equal(settlement.p_currency,'COP');
  assert.equal(settlement.p_provider_reference,'MB-canonical');
});

test('Wompi ledger protects balances, packages, ownership, environment and duplicate payments', async () => {
  const db=new PGlite();
  const uid='11111111-1111-1111-1111-111111111111';
  const other='22222222-2222-2222-2222-222222222222';
  const migration=await readFile(new URL('../supabase/migrations/2026-10-13-wompi-topups.sql',import.meta.url),'utf8');
  try {
    await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;
      create function auth.uid() returns uuid language sql stable as 'select nullif(current_setting(''request.jwt.claim.sub'',true),'''')::uuid';
      create table auth.users(id uuid primary key,email_confirmed_at timestamptz default now());
      create table public.usuarios(id uuid,is_blocked boolean default false,bloqueado boolean default false);
      create table public.cupos(usuario_id uuid primary key,saldo integer,updated_at timestamptz);
      create table public.cupos_historial(usuario_id uuid,cantidad integer,concepto text,referencia_id uuid);
      grant usage on schema public,auth to authenticated,anon,service_role;
      insert into auth.users(id) values('${uid}'),('${other}');insert into public.usuarios(id) select id from auth.users;`);
    await db.exec(migration);
    const asUser=async user=>{await db.exec('reset role;set role authenticated');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[user]);};
    const create=async(credits=2,env='test')=>(await db.query('select create_wompi_topup($1,$2) as result',[credits,env])).rows[0].result;
    const settle=async(order,tx='tx-1',amount=order.amount_in_cents,env=order.environment)=>
      (await db.query("select credit_wompi_topup($1,$2,$3,'COP',$4) as result",[order.reference,tx,amount,env])).rows[0].result;
    await asUser(uid);
    await assert.rejects(create(999));
    const sandbox=await create();
    assert.equal(sandbox.amount_in_cents,200000);assert.equal((await create()).id,sandbox.id);
    await assert.rejects(settle(sandbox),/permission/);
    await assert.rejects(db.query("update wompi_topups set state='approved'"),/permission/);
    await asUser(other);
    assert.equal((await db.query('select * from wompi_topups')).rows.length,0);
    const status=(await db.query("select wompi_topup_status('test',$1) as result",[sandbox.reference])).rows[0].result;
    assert.equal(status.order,null);
    await db.exec('reset role;set role service_role');
    await assert.rejects(settle(sandbox,'tx-1',1));await assert.rejects(settle(sandbox,'tx-1',200000,'prod'));
    await settle(sandbox);
    await db.exec('reset role');
    assert.equal((await db.query('select * from cupos')).rows.length,0,'Sandbox must not grant cloud credits');
    await asUser(uid);
    const history=await db.query("select reference,amount_in_cents,credits,state,credited_at from wompi_topups where environment='test' order by created_at desc,id desc limit 11");
    assert.equal(history.rows.length,1);assert.equal(history.rows[0].reference,sandbox.reference);
    assert.equal(history.rows[0].state,'approved');assert.equal(history.rows[0].amount_in_cents,200000);
    assert.ok(history.rows[0].credited_at);
    const production=await create(5,'prod');
    await db.exec('reset role;set role service_role');
    assert.equal((await settle(production,'tx-prod')).balance,5);
    assert.equal((await settle(production,'tx-prod')).credited,false);
    await assert.rejects(settle(production,'different-tx'));
    await db.exec('reset role');
    assert.equal((await db.query('select count(*)::int as count from cupos_historial')).rows[0].count,1);
    await db.exec(migration);await asUser(uid);
    assert.equal((await create(5,'prod')).state,'pending');
    await db.exec(`reset role;update usuarios set is_blocked=true where id='${uid}';`);await asUser(uid);
    await assert.rejects(create());
  } finally {await db.close();}
});

test('sandbox checkout requires a loopback database and return origin; production stays off',()=>{
 const local={...configEnv,WOMPI_LOCAL_SANDBOX:'true',SUPABASE_URL:'http://127.0.0.1:54321'};
 assert.equal(wompiConfig(local).checkoutEnabled,true);
 assert.equal(wompiConfig({...local,SUPABASE_URL:'https://fixture.supabase.co'}).checkoutEnabled,false);
 assert.equal(wompiConfig({...local,WOMPI_RETURN_ORIGIN:'https://external.example'}).checkoutEnabled,false);
 assert.equal(wompiConfig({...local,WOMPI_ENVIRONMENT:'prod'}).checkoutEnabled,false);
 const url=new URL(checkoutUrl({reference:'MB-test',amount_in_cents:250000,currency:'COP',expires_at:'2030-01-01T00:00:00Z'},wompiConfig(local)));
 assert.equal(url.searchParams.has('redirect-url'),false);
 const productionUrl=new URL(checkoutUrl({reference:'MB-test',amount_in_cents:250000,currency:'COP',expires_at:'2026-11-01T00:00:00Z'},wompiConfig(configEnv)));
 assert.equal(new URL(productionUrl.searchParams.get('redirect-url')).origin,'https://mercaremate.com');
});

test('updated packages quote exact totals and preserve older pending order amounts',async()=>{
 const db=new PGlite();const uid='11111111-1111-1111-1111-111111111111';
 try{
  await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;
   create function auth.uid() returns uuid language sql as $$select '${uid}'::uuid$$;
   create table auth.users(id uuid primary key,email_confirmed_at timestamptz default now());
   create table usuarios(id uuid,is_blocked boolean default false,bloqueado boolean default false);
   create table cupos(usuario_id uuid primary key,saldo integer,updated_at timestamptz);
   create table cupos_historial(usuario_id uuid,cantidad integer,concepto text,referencia_id uuid);
   insert into auth.users(id) values('${uid}');insert into usuarios(id) values('${uid}');`);
  await db.exec(await readFile(new URL('../supabase/migrations/2026-10-13-wompi-topups.sql',import.meta.url),'utf8'));
  const create=async amount=>(await db.query("select create_wompi_topup($1,'test') result",[amount])).rows[0].result;
  const legacy=await create(5);assert.equal(legacy.amount_in_cents,500000);
  const pricing=await readFile(new URL('../supabase/migrations/2026-10-27-wompi-pack-pricing.sql',import.meta.url),'utf8');await db.exec(pricing);await db.exec(pricing);
  for(const [credits,amount] of [[1,250000],[3,700000],[5,1100000]]){
   const order=await create(credits);assert.equal(order.amount_in_cents,amount);assert.equal((await create(credits)).id,order.id);
  }
  assert.notEqual((await create(5)).id,legacy.id);
  assert.equal((await db.query('select amount_in_cents from wompi_topups where id=$1',[legacy.id])).rows[0].amount_in_cents,500000);
  await assert.rejects(create(2));await assert.rejects(create(10));
  await db.exec("select set_config('app.settings.wompi_test_credits','on',false)");
  const order=await create(3);
  const declined=await create(1);
  await assert.rejects(db.query("select wompi_record_failure($1,'declined-tx','APPROVED','test')",[declined.reference]));
  await db.query("select wompi_record_failure($1,'declined-tx','DECLINED','test')",[declined.reference]);
  assert.notEqual((await create(1)).reference,declined.reference);
  const settle=async()=>(await db.query("select credit_wompi_topup($1,'sandbox-local',700000,'COP','test') result",[order.reference])).rows[0].result;
  assert.equal((await settle()).balance,3);assert.equal((await settle()).credited,false);
  assert.equal((await db.query('select count(*) n from cupos_historial')).rows[0].n,1);
 }finally{await db.close();}
});

test('return verification requires the owner, canonical amount/currency/reference and approval before crediting',async t=>{
 const local={...configEnv,WOMPI_LOCAL_SANDBOX:'true',SUPABASE_URL:'http://127.0.0.1:54321'};
 const previous=Object.fromEntries(Object.keys(local).map(key=>[key,process.env[key]]));Object.assign(process.env,local);
 t.after(()=>{for(const [key,value] of Object.entries(previous)){if(value===undefined)delete process.env[key];else process.env[key]=value;}});
 const reference='MB-11111111-1111-1111-1111-111111111111';
 const order={id:'order',reference,credits:1,amount_in_cents:250000,currency:'COP',state:'pending',expires_at:'2030-01-01T00:00:00Z'};
 let owner=true,state='APPROVED',amount=250000,credited=0,providerCalls=0;
 t.mock.method(globalThis,'fetch',async(input,options)=>{
  const url=String(input);
  if(url.includes('/auth/v1/user'))return new Response(JSON.stringify({id:'11111111-1111-1111-1111-111111111111'}),{status:200});
  if(url.endsWith('/rpc/wompi_topup_status'))return new Response(JSON.stringify({order:owner?{...order,state:credited?'approved':'pending'}:null,balance:credited}),{status:200});
  if(url.includes('/transactions/')){providerCalls++;return new Response(JSON.stringify({data:{id:'tx-1',reference,currency:'COP',amount_in_cents:amount,status:state}}),{status:200});}
  if(url.endsWith('/rpc/reconcile_wompi_sandbox')){
   const payment=JSON.parse(options.body);
   assert.equal(payment.p_order_reference,reference);
   if(payment.p_amount!==250000)return new Response('{"accepted":false,"issue":"amount_mismatch"}',{status:200});
   if(payment.p_status==='APPROVED')credited++;
   return new Response('{"accepted":true}',{status:200});
  }
  throw new Error('Unexpected request');
 });
 const check=async()=>{
  let status,body;await checkout({method:'GET',headers:{authorization:'Bearer fixture-token'},url:`/api/wompi-checkout?reference=${reference}&transaction_id=tx-1`},{setHeader(){},end(value){status=this.statusCode;body=JSON.parse(value);}});return {status,body};
 };
 owner=false;assert.equal((await check()).status,404);assert.equal(providerCalls,0);
 owner=true;amount=1;assert.equal((await check()).status,409);assert.equal(credited,0);
 amount=250000;state='PENDING';assert.equal((await check()).body.paymentStatus,'PENDING');assert.equal(credited,0);
 state='DECLINED';assert.equal((await check()).body.paymentStatus,'DECLINED');assert.equal(credited,0);
 state='APPROVED';assert.equal((await check()).body.order.state,'approved');assert.equal(credited,1);
});


test('local widget accepts only signed unexpired Sandbox options without redirects',async()=>{
 const {sandboxWidgetOptions}=await import('../src/components/wompiWidget.js');
 const config=wompiConfig({...configEnv,WOMPI_LOCAL_SANDBOX:'true',SUPABASE_URL:'http://127.0.0.1:54321'});
 const order={reference:'MB-widget-test',amount_in_cents:700000,currency:'COP',expires_at:'2099-01-01T00:00:00Z'};
 const url=new URL(checkoutUrl(order,config));url.searchParams.set('redirect-url','http://127.0.0.1:5174');
 const options=sandboxWidgetOptions(url.href);
 assert.equal(options.amountInCents,700000);assert.equal(options.reference,order.reference);
 assert.equal(Object.hasOwn(options,'redirectUrl'),false);
 assert.equal(Object.hasOwn(options,'privateKey'),false);
 assert.throws(()=>sandboxWidgetOptions(url.href.replace('checkout.wompi.co','other.example')));
 url.searchParams.set('public-key','pub_prod_fixture');assert.throws(()=>sandboxWidgetOptions(url.href));
 url.searchParams.set('public-key',config.publicKey);url.searchParams.set('expiration-time','2000-01-01');assert.throws(()=>sandboxWidgetOptions(url.href));
});

test('package checkout accepts only an identifier and the confirmed quote', async()=>{
 const {validPackageOrder}=await import('../api/wompi-checkout.js');
 const packageId='11111111-1111-1111-1111-111111111111';
 const order={packageId,requestId:packageId,revision:1,totalCop:11500,listCop:12500};
 assert.equal(validPackageOrder(order),true);
 assert.equal(validPackageOrder({...order,credits:999}),false);
 assert.equal(validPackageOrder({...order,totalCop:-1}),false);
 assert.equal(validPackageOrder({...order,totalCop:'11500'}),false);
});

test('package list shows only quantity and price while the review shows the full breakdown',async()=>{
 const {createServer}=await import('vite');
 const {createElement}=await import('react');
 const {renderToStaticMarkup}=await import('react-dom/server');
 const vite=await createServer({server:{middlewareMode:true},appType:'custom',logLevel:'silent'});
 try {
  const {default:Cards,PackagePrice}=await vite.ssrLoadModule('/src/components/CreditPackageCards.jsx');
  const offer={id:'package',credits:20,recommended:true,totalCop:42000,listCop:50000,discountPct:16,unitCop:2100,savingCop:8000};
  const markup=renderToStaticMarkup(createElement(Cards,{offers:[offer],disabled:false,onSelect:()=>{}}));
  assert.match(markup,/<button[^>]*>.*20 créditos.*42\.000 COP.*<\/button>/);
  for(const text of ['Sin descuento','16%','Recomendado','8.000','Comprar']) assert.ok(!markup.includes(text),text);
  const grid=renderToStaticMarkup(createElement(Cards,{offers:[offer],layout:'grid'}));
  for(const text of ['Recomendado','16%','50.000','8.000','Comprar']) assert.ok(grid.includes(text),text);
  const fullPrice=renderToStaticMarkup(createElement(Cards,{offers:[{...offer,recommended:false,savingCop:0}],layout:'grid'}));
  assert.doesNotMatch(fullPrice, /Recomendado|descuento|Ahorras|<del>/);
  const breakdown=renderToStaticMarkup(createElement(PackagePrice,{offer}));
  for(const text of ['42.000','50.000','16%','2.100','8.000']) assert.ok(breakdown.includes(text),text);
  assert.match(renderToStaticMarkup(createElement(Cards,{offers:[]})),/No hay paquetes disponibles/);
 } finally {await vite.close();}
});

const testerId='11111111-1111-4111-8111-111111111111';
const hostedEnv={...configEnv,WOMPI_HOSTED_SANDBOX:'true',WOMPI_LOCAL_SANDBOX:'false',
 WOMPI_SANDBOX_SUPABASE_URL:'https://isolated-fixture.trycloudflare.com',
 WOMPI_SANDBOX_SUPABASE_ANON_KEY:'isolated-anon',WOMPI_SANDBOX_SUPABASE_SERVICE_ROLE_KEY:'isolated-service',
 WOMPI_SANDBOX_PROXY_TOKEN:'a'.repeat(64),WOMPI_SANDBOX_TESTER_ID:testerId,
 WOMPI_SANDBOX_ACCOUNT_EMAIL:'fixture@example.com',WOMPI_SANDBOX_ACCOUNT_PASSWORD:'fixture-password',
};

test('public Sandbox is opt-in, pins the return, and rejects production data sources and credentials',()=>{
 const config=wompiConfig(hostedEnv);
 assert.equal(config.checkoutEnabled,true);
 assert.equal(config.url,hostedEnv.WOMPI_SANDBOX_SUPABASE_URL);
 assert.equal(config.serviceKey,'isolated-service');
 for(const changes of [
  {WOMPI_HOSTED_SANDBOX:'false'}, {WOMPI_ENVIRONMENT:'prod'},
  {WOMPI_SANDBOX_SUPABASE_URL:configEnv.SUPABASE_URL},
  {WOMPI_SANDBOX_SUPABASE_URL:hostedEnv.WOMPI_SANDBOX_SUPABASE_URL+'/rest/v1'},
  {WOMPI_SANDBOX_SUPABASE_ANON_KEY:configEnv.SUPABASE_ANON_KEY},
  {WOMPI_SANDBOX_SUPABASE_SERVICE_ROLE_KEY:configEnv.SUPABASE_SERVICE_ROLE_KEY},
  {WOMPI_SANDBOX_PROXY_TOKEN:''},
 ]) assert.equal(wompiConfig({...hostedEnv,...changes}).checkoutEnabled,false);
 const url=new URL(checkoutUrl({reference:'MB-fixture',amount_in_cents:250000,currency:'COP',expires_at:'2099-01-01T00:00:00Z'},config));
 assert.equal(url.searchParams.get('redirect-url'),'https://mercaremate.com/?wompi_return=1&reference=MB-fixture');
 assert.equal(url.searchParams.get('public-key'),configEnv.WOMPI_PUBLIC_KEY);
 assert.equal(hostedSandboxCheckoutUrl(url.href),url.href);
 url.searchParams.set('redirect-url','https://www.mibatute.com/');
 assert.throws(()=>hostedSandboxCheckoutUrl(url.href),/retorno/);
});

test('HTTPS checkout and webhook touch Production Auth only; orders, verification and receipt use the isolated backend',async t=>{
 const previous=Object.fromEntries(Object.keys(hostedEnv).map(key=>[key,process.env[key]]));
 Object.assign(process.env,hostedEnv);
 t.after(()=>{for(const [key,value] of Object.entries(previous)){if(value===undefined)delete process.env[key];else process.env[key]=value;}});
 const isolatedId='22222222-2222-4222-8222-222222222222';
 const reference='MB-33333333-3333-4333-8333-333333333333';
 const order={id:'order',usuario_id:isolatedId,reference,amount_in_cents:250000,credits:1,currency:'COP',state:'pending',expires_at:'2099-01-01T00:00:00Z'};
 const offers=[1,5,10,20,50,100].map(credits=>({credits}));
 let authorized=false, approved=false, settlements=0;
 const paths=[];
 const json=(value)=>Response.json(value);
 t.mock.method(globalThis,'fetch',async(input,options)=>{
  const url=new URL(input);
  paths.push(url.pathname);
  if(url.origin===configEnv.SUPABASE_URL){
   assert.equal(url.pathname,'/auth/v1/user');
   assert.equal(options.method,'GET');
   assert.equal(new Headers(options.headers).has('x-mercaremate-sandbox-proxy'),false);
   return json({id:authorized?testerId:isolatedId,email_confirmed_at:'2026-12-04'});
  }
  if(url.origin==='https://sandbox.wompi.co'){
   return json({data:{id:'transaction-1',reference,currency:'COP',amount_in_cents:250000,status:'APPROVED'}});
  }
  assert.equal(url.origin,hostedEnv.WOMPI_SANDBOX_SUPABASE_URL);
  assert.equal(new Headers(options.headers).get('x-mercaremate-sandbox-proxy'),hostedEnv.WOMPI_SANDBOX_PROXY_TOKEN);
  switch(url.pathname){
   case '/auth/v1/token':
    assert.equal(JSON.parse(options.body).email,hostedEnv.WOMPI_SANDBOX_ACCOUNT_EMAIL);
    return json({access_token:'isolated-session',refresh_token:'isolated-refresh',expires_in:3600,user:{id:isolatedId}});
   case '/rest/v1/rpc/wompi_credit_packages':return json(offers);
   case '/rest/v1/rpc/create_wompi_package_topup':return json(order);
   case '/rest/v1/rpc/wompi_topup_status':return json({order:{...order,state:approved?'approved':'pending',
    ...(approved?{credited_at:'2026-12-04T00:00:00Z'}:{})},balance:approved?1:0});
   case '/rest/v1/rpc/reconcile_wompi_sandbox':
    assert.equal(new Headers(options.headers).get('authorization'),'Bearer isolated-service');
    assert.equal(JSON.parse(options.body).p_order_reference,reference);
    approved=true;
    settlements++;
    return json({accepted:true});
   case '/rest/v1/rpc/notification_inbox':return json([{id:order.id,message:'Recibo Sandbox'}]);
   case '/rest/v1/wompi_topups':return json([order]);
   default:throw new Error('Unexpected request');
  }
 });
 const api=async(path='',body)=>{
  let status,result;
  await checkout({method:body?'POST':'GET',body,headers:{authorization:'Bearer production-session'},url:'/api/wompi-checkout'+path},
    {setHeader(){},end(value){status=this.statusCode;result=JSON.parse(value);}});
  return {status,result};
 };
 assert.equal((await api('?view=packages')).status,401);
 assert.deepEqual(paths,['/auth/v1/user']);
 authorized=true;
 assert.deepEqual((await api('?view=packages')).result.offers,offers);
 const created=await api('',{packageId:testerId,requestId:isolatedId,revision:1,totalCop:2500,listCop:2500});
 assert.equal(created.status,200);
 assert.equal(new URL(new URL(created.result.checkoutUrl).searchParams.get('redirect-url')).origin,'https://mercaremate.com');
 assert.equal((await call(events,'POST',makeEvent())).status,200);
 const returned=(await api('?reference='+reference+'&transaction_id=transaction-1')).result;
 assert.equal(returned.receipt,'Recibo Sandbox');
 assert.equal(returned.balance,1);
 assert.equal(settlements,2,'Both webhook and return invoke the same idempotent reconciliation');
 assert.equal((await api('?view=history&page=0')).result.orders.length,1);
});
