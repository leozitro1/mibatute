import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { advertisingVisitor,createPrepaidQueue } from '../src/sponsors/prepaidEvents.js';
import { protectedAdvertisingNetwork,advertisingClientAddress } from '../api/advertising-slots.js';
import { advertisingRequestData } from '../src/sponsors/advertisingRequests.js';

const id=n=>`77777777-7777-4777-8777-${String(n).padStart(12,'0')}`;
const read=name=>readFile(new URL(`../supabase/migrations/${name}.sql`,import.meta.url),'utf8');
const draft={placement:'sidebar',brand:'Taller',title:'Muebles de madera',description:'Restauración de muebles',
  link:'https://example.com/',city:'Bogotá',locality:'',category:'Mascotas',consent:true,show_on_home:true,
  billing_model:'prepaid',daily_budget:1000,total_budget:3000,rate_version:1,rate_consent:true};

test('consent controls visitor identifiers and financial queue',async()=>{
  assert.equal(advertisingClientAddress({'x-forwarded-for':'203.0.113.8','x-vercel-forwarded-for':'1.2.3.4'},'127.0.0.1',true),'203.0.113.8');
  assert.equal(advertisingClientAddress({'x-forwarded-for':'1.2.3.4, 203.0.113.8'},'127.0.0.1',true),null);
  assert.equal(advertisingClientAddress({'x-forwarded-for':'1.2.3.4'},'127.0.0.1',false),'127.0.0.1');
  assert.equal(advertisingClientAddress({},'127.0.0.1',true),null);
  assert.equal(protectedAdvertisingNetwork('127.0.0.1','test','2027-01-01').length,64);
  assert.notEqual(protectedAdvertisingNetwork('127.0.0.1','test','2027-01-01'),protectedAdvertisingNetwork('127.0.0.1','test','2027-01-02'));
  const store=new Map(),storage={getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)};
  assert.equal(advertisingVisitor(storage,{},()=>id(1)),null);
  storage.setItem('mb_optional_metrics_v1','accepted');
  storage.setItem('mb_ad_measurement_v1','accepted');
  assert.equal(advertisingVisitor(storage,{},()=>id(1),0),id(1));
  assert.equal(advertisingVisitor(storage,{},()=>id(2),100),id(1));
  assert.equal(advertisingVisitor(storage,{globalPrivacyControl:true},()=>id(2)),null);
  let allowed=true;const batches=[];
  const queue=createPrepaidQueue({allowed:()=>allowed,send:async e=>batches.push(e),schedule:()=>1,cancel:()=>{}});
  queue.add(id(1),'impression',true,1000);queue.add(id(1),'impression',true,1000);await queue.flush();
  assert.equal(batches[0].length,1);
  queue.add(id(1),'click');allowed=false;await queue.flush();assert.equal(batches.length,1);
  assert.equal(advertisingRequestData(draft).daily_budget,1000);
  assert.throws(()=>advertisingRequestData({...draft,daily_budget:1.5}));
  assert.throws(()=>advertisingRequestData({...draft,rate_consent:false}));
});

test('prepago: permisos, exposición, deduplicación, presupuestos, tarifas y revisiones',async t=>{
  const db=new PGlite();
  try {
    await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;
      create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.uid',true),'')::uuid$$;
      create table auth.users(id uuid primary key,email_confirmed_at timestamptz,email text default 'test@example.com');
      create table usuarios(id uuid primary key,nombre text,movil text default '3001234567',is_blocked boolean default false,bloqueado boolean default false,ban_until timestamptz);
      create table staff_accounts(user_id uuid primary key,role text,active boolean,permissions text[] default '{}');
      create table staff_audit(actor_id uuid,action text,target_id uuid,reason text,changes jsonb);
      create function staff_require(text) returns void language plpgsql as $$begin
        if current_setting('request.aal',true) is distinct from 'aal2' or not exists(select 1 from public.staff_accounts where user_id=auth.uid() and active and role='master')
          then raise exception 'Acceso no autorizado' using errcode='42501';end if;end;$$;
      create table patrocinadores(id uuid primary key default gen_random_uuid(),texto text,descripcion text,imagen_url text,enlace text,activo boolean default true,impresiones bigint default 0,clics bigint default 0,created_at timestamptz default now());
      create table market_product_categories(filter_key text primary key,active boolean);
      insert into market_product_categories values('Mascotas',true);
      create function catalog_campaign_category_matches(jsonb,text) returns boolean language sql as $$select $1 ? $2$$;
      create table email_outbox(user_id uuid,kind text check(kind in ('review')),event_key text unique);
      create table email_controls(id boolean,events jsonb);insert into email_controls values(true,'{}');
      create function queue_market_email(uuid,text,text,text,text) returns void language sql as
        $$insert into public.email_outbox values($1,$2,$3) on conflict(event_key) do nothing$$;
      create function staff_email_save(boolean,integer,jsonb,timestamptz,boolean,time,time,integer) returns jsonb
        language plpgsql as $$declare items text[]:=array['unread_digest','expiry_digest'];begin return to_jsonb(items);end;$$;
      grant usage on schema public,auth to anon,authenticated,service_role;
      insert into auth.users(id,email_confirmed_at) values('${id(1)}',now()),('${id(2)}',now()),('${id(3)}',now());
      insert into usuarios(id,nombre) select id,'Prueba' from auth.users;
      insert into staff_accounts(user_id,role,active) values('${id(1)}','master',true);`);
    for(const name of ['2026-10-15-sponsor-campaigns','2026-11-27-advertising-requests',
      '2026-11-27-advertising-campaign-management','2026-11-27-advertising-request-status',
      '2026-12-31-advertising-request-resubmission',
      '2027-01-02-advertising-category','2027-01-03-advertising-active-days','2027-01-04-advertiser-dashboard',
      '2027-01-05-advertiser-pause','2027-01-06-advertiser-days-left',
      '2027-01-22-stage14-advertising-prepaid']) {
      if(name==='2027-01-22-stage14-advertising-prepaid')await db.exec(`insert into patrocinadores(id,texto,descripcion,imagen_url,enlace,placement,activo)
        values('${id(80)}','Banner anterior','Histórico','https://ik.imagekit.io/demo/ad.jpg','https://example.com/','hero',true),
        ('${id(81)}','Menú anterior','Histórico','https://ik.imagekit.io/demo/ad.jpg','https://example.com/','footer',true)`);
      await db.exec(await read(name));
      if(name==='2026-12-31-advertising-request-resubmission')await db.exec(`do $$begin
        execute replace(pg_get_functiondef('public.public_sponsor_slots(text,text,text,uuid)'::regprocedure),
        'target_categories ? left(p_category,100)','public.catalog_campaign_category_matches(target_categories,p_category)');end;$$;`);
    }
    const as=async(uid='',aal='aal1')=>{
      await db.exec('reset role');
      await db.query("select set_config('request.uid',$1,false),set_config('request.aal',$2,false)",[uid,aal]);
      await db.exec(uid?'set role authenticated':'set role anon');
    };
    const rpc=async(name,args=[])=>{
      const {rows}=await db.query(`select public.${name}(${args.map((_,i)=>'$'+(i+1)).join(',')}) as result`,args);
      return rows[0].result;
    };
    const submit=(key,body=draft,replaces=null)=>rpc('submit_prepaid_advertising',
      [key,body,'https://ik.imagekit.io/demo/ad.jpg',body.daily_budget,body.total_budget,body.rate_version,true,null,replaces]);
    const serve=async(visitor=id(91))=>{
      const identity=(await db.query('select current_user as role,auth.uid() as uid')).rows[0];
      await db.exec('reset role');
      try{return await rpc('serve_prepaid_sponsor_slots',['Bogotá','','',id(90),visitor,true,identity.uid,'a'.repeat(60)+visitor.slice(-4)]);}
      finally{if(identity.role==='anon'||identity.role==='authenticated')await db.exec('set role '+identity.role);}
    };
    const slots=async()=>(await serve()).filter(row=>row.billing_model==='prepaid');
    const charge=(token,kind='impression')=>rpc('record_prepaid_sponsor_events',[[{token,kind,visible:true,continuous_ms:1000}]]);
    await as();
    const legacy=await rpc('public_sponsor_slots',['Bogotá','','',id(90)]);
    assert.ok(legacy.some(row=>row.id===id(81)));assert.ok(!legacy.some(row=>row.id===id(80)));
    await as(id(2));await assert.rejects(submit(id(10)),/deshabilitada/);
    await db.exec('reset role');
    await db.exec(await read('20270124000000_advertising_review_without_balance'));
    await as(id(2));assert.equal(await submit(id(10)),id(10));
    assert.equal((await rpc('my_prepaid_summary')).balance,0);
    await db.exec('reset role');
    assert.equal((await db.query('select status from advertising_requests where id=$1',[id(10)])).rows[0].status,'pending');
    assert.equal((await db.query('select count(*)::int n from advertising_ledger')).rows[0].n,0);
    await db.exec('reset role; update advertising_settings set simulation_allowed=true,enabled=true');
    await as(id(2));assert.equal(await submit(id(10)),id(10));assert.equal(await submit(id(10)),id(10));
    await db.exec('reset role; update advertising_settings set enabled=false');
    await assert.rejects(rpc('staff_advertising_settings',[{},'Prueba de permisos']),/autorizado/);
    await as(id(1),'aal2');
    await rpc('staff_approve_advertising_category',[id(10),0,'','Mascotas']);
    const campaign=await rpc('staff_prepare_advertising_campaign',[id(10)]);
    await rpc('staff_prepaid_state',[campaign.id,'active','Aprobación de prueba']);
    await as();await assert.rejects(rpc('serve_prepaid_sponsor_slots',['Bogotá','','',id(90),id(91),true,null,'a'.repeat(64)]),/permission denied/);
    assert.deepEqual(await slots(),[]);
    await db.exec('reset role; update advertising_settings set simulation_allowed=true');
    await rpc('local_simulate_advertising_topup',[id(2),20000,'local-test-1']);
    assert.equal(await rpc('local_simulate_advertising_topup',[id(2),20000,'local-test-1']),20000);
    await as(id(1),'aal2');
    const cfg=await rpc('staff_advertising_finance',['settings']);
    await rpc('staff_advertising_settings',[{...cfg,...cfg.rates,enabled:true},'Prueba local habilitada']);
    await as();const served=await slots();assert.equal(served.length,1);
    const token=served[0].exposure_token;assert.ok(token);
    await as(id(2));assert.deepEqual(await charge(token),['invalid']);
    const own=(await slots())[0].exposure_token;assert.deepEqual(await charge(own,'click'),['owner']);
    await as();assert.deepEqual(await charge(token,'click'),['charged']);
    assert.deepEqual(await charge(token,'click'),['duplicate']);
    assert.deepEqual(await charge(id(999),'click'),['invalid']);
    await db.exec("reset role; update public.advertising_exposures set issued_at=now()-interval '2 seconds'");
    await as();assert.deepEqual(await charge(token),['charged']);
    assert.deepEqual(await charge(token),['duplicate']);
    await as(id(2));const info=await rpc('my_prepaid_summary');assert.equal(info.balance,19899);
    const detail=await rpc('my_advertising_request',[id(10)]);assert.equal(detail.campaign.billed_clicks,1);
    await assert.rejects(rpc('local_simulate_advertising_topup',[id(2),20000,'self-credit']),/permission denied/);
    await as(id(3));await assert.rejects(rpc('my_advertising_request',[id(10)]).then(r=>{if(r)throw Error('leak');}),/leak/).catch(err=>{if(!/Missing expected rejection/.test(err.message))throw err;});
    await as(id(1),'aal2');const ledger=await rpc('staff_advertising_finance',['ledger']);
    const click=ledger.find(l=>l.kind==='click');
    await rpc('staff_advertising_correction',[id(2),'refund',100,'refund-test','Devolución de prueba',click.id]);
    await assert.rejects(rpc('staff_advertising_correction',[id(2),'refund',1,'refund-test-2','Exceso de devolución',click.id]),/supera/);
    await db.exec('reset role');
    await assert.rejects(db.exec('update advertising_ledger set amount=1'),/inmutable/);
    await assert.rejects(db.exec('delete from advertising_ledger'),/inmutable/);
    await as(id(1),'aal2');
    await rpc('staff_advertising_settings',[{...cfg,...cfg.rates,enabled:true,sidebar_click:101},'Nueva tarifa de prueba']);
    await as();await assert.rejects(rpc('serve_prepaid_sponsor_slots',['Bogotá','','',id(90),id(91),true,null,'a'.repeat(64)]),/permission denied/);
    assert.deepEqual(await slots(),[]);
    await as(id(2));await rpc('my_accept_prepaid_rates',[campaign.id,2,true]);
    await rpc('my_toggle_prepaid_campaign',[campaign.id,false]);
    await rpc('my_toggle_prepaid_campaign',[campaign.id,true]);
    await submit(id(11),{...draft,rate_version:2,title:'Nueva creatividad'},campaign.id);
    await as(id(1),'aal2');await rpc('staff_approve_advertising_category',[id(11),0,'','Mascotas']);
    await db.exec('reset role');
    assert.equal((await db.query('select texto from patrocinadores where id=$1',[campaign.id])).rows[0].texto,'Nueva creatividad');
    assert.equal((await db.query("select count(*)::int n from patrocinadores where billing_model='prepaid'")).rows[0].n,1);
    // PGlite encola las consultas de una conexión. Promise.all prueba el orden lógico,
    // pero la contención entre conexiones PostgreSQL requiere un entorno adicional.
    const tokens=(await db.query(`insert into advertising_exposures(campaign_id,visitor_hash,network_hash,issued_at)
      select $1,md5(n::text),lpad(md5(n::text),64,'0'),now()-interval '3 seconds' from generate_series(1,1000) n returning token`,[campaign.id])).rows.map(r=>r.token);
    await as();
    const started=performance.now();
    const batches=Array.from({length:50},(_,i)=>tokens.slice(i*20,i*20+20).map(token=>({token,kind:'impression',visible:true,continuous_ms:1000})));
    const outcomes=(await Promise.all(batches.map(events=>rpc('record_prepaid_sponsor_events',[events])))).flat();
    const charged=outcomes.filter(x=>x==='charged').length;
    assert.equal(charged,899);
    assert.ok(outcomes.includes('daily'));
    t.diagnostic(`1000 eventos, ${charged} cobros, ${Math.round(performance.now()-started)} ms en PGlite de una conexión`);
    await db.exec("reset role; update advertising_daily_spend set day=day-1");
    const nextDay=(await db.query(`insert into advertising_exposures(campaign_id,visitor_hash,network_hash,issued_at)
      values($1,'next-day','network-next',now()-interval '3 seconds') returning token`,[campaign.id])).rows[0].token;
    await as();assert.deepEqual(await charge(nextDay),['charged']);
    await db.exec("reset role; begin; select set_config('app.advertising_review','state',true); update patrocinadores set daily_budget=10000,total_budget=billed_total+1 where billing_model='prepaid'; commit;");
    await as();const extra=(await serve(id(900))).find(row=>row.billing_model==='prepaid').exposure_token;
    await db.exec("reset role; update advertising_exposures set issued_at=now()-interval '3 seconds'");
    await as();assert.deepEqual(await charge(extra,'click'),['total']);
    assert.deepEqual(await charge(extra),['charged']);
    await as(id(2));await submit(id(12),{...draft,rate_version:2,title:'Segunda campaña',daily_budget:10000,total_budget:null});
    await as(id(1),'aal2');await rpc('staff_approve_advertising_category',[id(12),0,'','Mascotas']);
    const second=await rpc('staff_prepare_advertising_campaign',[id(12)]);
    await rpc('staff_prepaid_state',[second.id,'active','Activación de prueba']);
    const balance=(await rpc('staff_advertising_finance',['accounts']))[0].balance;
    await rpc('staff_advertising_correction',[id(2),'adjustment',5-balance,'balance-test','Ajuste de prueba',null]);
    await db.exec(`reset role; begin; select set_config('app.advertising_review','state',true);
      update patrocinadores set total_budget=null where billing_model='prepaid'; commit;`);
    const more=(await db.query(`insert into advertising_exposures(campaign_id,visitor_hash,network_hash,issued_at)
      select case when n%2=0 then $1::uuid else $2::uuid end,md5(('extra'||n)::text),lpad(md5(('extra'||n)::text),64,'0'),now()-interval '3 seconds'
      from generate_series(1,8) n returning token`,[campaign.id,second.id])).rows.map(r=>r.token);
    await as();
    const parallel=await Promise.all(more.map(token=>charge(token)));
    assert.equal(parallel.flat().filter(x=>x==='charged').length,5);
    await as(id(2));assert.equal((await rpc('my_prepaid_summary')).balance,0);
    await db.exec('reset role');
    const days=(await db.query(`select ('2027-01-02 04:59:59+00'::timestamptz at time zone 'America/Bogota')::date::text a,
      ('2027-01-02 05:00:00+00'::timestamptz at time zone 'America/Bogota')::date::text b`)).rows[0];
    assert.equal(days.a,'2027-01-01');assert.equal(days.b,'2027-01-02');
  } finally {await db.close();}
});
