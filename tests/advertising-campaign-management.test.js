import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { createSponsorMetrics } from '../src/sponsors/metricsQueue.js';
import { listingCampaignCard,listingCampaignMatches,sponsorPlacementLabel } from '../src/sponsors/listingCampaign.js';
import { advertisingRequestBadges,AD_REQUEST_FILTERS } from '../src/sponsors/advertisingRequestStatus.js';

const id=n=>`77777777-7777-4777-8777-${String(n).padStart(12,'0')}`;
const master=id(1),owner=id(2),admin=id(3),requestId=id(10),sidebarId=id(11);
const read=name=>readFile(new URL(`../supabase/migrations/${name}.sql`,import.meta.url),'utf8');

test('request badges separate review, confirmed payment and publication without assuming approval is payment',()=>{
  const labels=request=>advertisingRequestBadges(request).map(item=>item.label);
  assert.deepEqual(labels({status:'pending'}),['Pendiente de revisión']);
  assert.deepEqual(labels({status:'rejected',campaign:{payment_confirmed_at:'2026-11-27'}}),['Rechazada']);
  assert.deepEqual(labels({status:'approved'}),['Aprobada','No pagada','Sin publicar']);
  assert.deepEqual(labels({status:'approved',campaign:{state:'active'}}),['Aprobada','No pagada','Sin publicar']);
  for(const [state,label] of Object.entries({active:'Publicada',paused:'Pausada',scheduled:'Programada',expired:'Vencida'})) {
    assert.deepEqual(labels({status:'approved',campaign:{payment_confirmed_at:'2026-11-27',state}}),['Aprobada','Pagada',label]);
  }
  assert.equal(AD_REQUEST_FILTERS.paid,'Pagadas');assert.equal(AD_REQUEST_FILTERS.unpaid,'No pagadas');
});

test('listing campaign search, presentation and metrics keep the real campaign identifier',async()=>{
  const campaign={id:id(5),texto:'Sillas reparadas',descripcion:'Madera para tu hogar',brand:'Taller Vuelta',ad_city:'Bogotá',ad_locality:'Suba',price:80000,imagen_url:'https://example.com/photo.jpg',enlace:'https://example.com/'};
  assert.equal(listingCampaignMatches(campaign,'BOGOTA silla'),true);
  assert.equal(listingCampaignMatches(campaign,'bicicleta'),false);
  assert.deepEqual(listingCampaignCard(campaign),{id:campaign.id,title:campaign.texto,description:campaign.descripcion,brand:campaign.brand,city:'Bogotá',locality:'Suba',image:campaign.imagen_url,price:80000,link:campaign.enlace});
  assert.equal(sponsorPlacementLabel('footer'),'Menú lateral');assert.equal(sponsorPlacementLabel('listing'),'Lista de productos');
  const batches=[];
  const queue=createSponsorMetrics({visit:id(7),send:async batch=>batches.push(batch),schedule:()=>1,cancel:()=>{}});
  queue.impression(campaign.id,'listing');queue.impression(campaign.id,'listing');queue.click(campaign.id,'listing');await queue.flush();
  queue.click(campaign.id,'listing');await queue.flush();
  assert.equal(batches.length,1);assert.deepEqual(batches[0].p_events,[{id:campaign.id,placement:'listing',seen:true,clicked:true}]);
});

test('approved advertising campaigns remain unpaid until confirmation and share bounded, deduplicated metrics',async t=>{
  const db=new PGlite();
  try {
    await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;
      create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.uid',true),'')::uuid$$;
      create table auth.users(id uuid primary key,email_confirmed_at timestamptz);
      create table usuarios(id uuid primary key,nombre text,is_blocked boolean default false,bloqueado boolean default false,ban_until timestamptz);
      create table staff_accounts(user_id uuid primary key,role text,active boolean,permissions text[] default '{}');
      create table staff_audit(actor_id uuid,action text,target_id uuid,reason text,changes jsonb);
      create function staff_require(text) returns void language plpgsql as $$begin
        if current_setting('request.aal',true) is distinct from 'aal2' or not exists(select 1 from public.staff_accounts where user_id=auth.uid() and active and role='master') then raise exception 'Acceso no autorizado' using errcode='42501';end if;
      end;$$;
      create table patrocinadores(id uuid primary key default gen_random_uuid(),texto text,descripcion text,imagen_url text,enlace text,activo boolean default true,impresiones bigint default 0,clics bigint default 0,created_at timestamptz default now());
      alter table patrocinadores enable row level security;
      grant usage on schema public,auth to anon,authenticated,service_role;
      insert into auth.users values('${master}',now()),('${owner}',now()),('${admin}',now());
      insert into usuarios(id,nombre) select id,'Prueba local' from auth.users;
      insert into staff_accounts(user_id,role,active) values('${master}','master',true),('${admin}','admin',true);`);
    await db.exec(await read('2026-10-15-sponsor-campaigns'));
    await db.exec(await read('2026-11-27-advertising-requests'));
    await db.exec(`create function record_article_view(p_article uuid,p_session uuid) returns boolean language plpgsql security definer as $$begin if p_session is null then return false;end if;return true;end;$$;
      create function record_market_metrics(p_visit uuid,p_events jsonb) returns void language plpgsql security definer as $$begin perform pg_advisory_xact_lock(hashtextextended(p_visit::text,20261017));end;$$;`);
    await db.exec(await read('2026-11-05-global-metric-budgets'));
    const migration=await read('2026-11-27-advertising-campaign-management');await db.exec(migration);await db.exec(migration);
    const statusMigration=await read('2026-11-27-advertising-request-status');await db.exec(statusMigration);await db.exec(statusMigration);
    const as=async(uid='',aal='aal1')=>{await db.exec('reset role');await db.query("select set_config('request.uid',$1,false),set_config('request.aal',$2,false)",[uid,aal]);await db.exec(uid?'set role authenticated':'set role anon');};
    const rpc=async(name,args=[])=>{const result=await db.query(`select public.${name}(${args.map((_,i)=>`$${i+1}`).join(',')}) as result`,args);return result.rows[0].result;};
    const prepare=(request=requestId)=>rpc('staff_prepare_advertising_campaign',[request]);
    const slots=(category='',locality='')=>rpc('public_sponsor_slots',['Bogotá',locality,category,id(99)]);
    const current=async campaign=>{await db.exec('reset role');return (await db.query('select to_jsonb(p) as row from patrocinadores p where id=$1',[campaign.id])).rows[0].row;};
    const draft={brand:'Taller de pruebas',title:'Sillas reparadas',description:'Restauración local de muebles de madera',link:'https://example.com/',city:'Bogotá',locality:'Suba',category:'Hogar & Muebles',price:80000,placement:'listing',starts_on:new Date().toISOString().slice(0,10),ends_on:new Date(Date.now()+7*86400000).toISOString().slice(0,10)};
    await db.query("insert into advertising_requests(id,owner_id,data,image_url,status) values($1,$2,$3,'http://127.0.0.1:54321/storage/v1/object/public/local-images/photo.jpg','approved')",[requestId,owner,draft]);
    await db.query("insert into advertising_requests(id,owner_id,data,image_url,status) values($1,$2,$3,'https://example.com/photo.jpg','pending')",[sidebarId,owner,{...draft,placement:'sidebar',price:null}]);
    let campaign;
    await t.test('private setup requires MFA and master; preparing never activates or duplicates',async()=>{
      await as();await assert.rejects(prepare(),/permission denied/);
      await assert.rejects(rpc('staff_advertising_requests'),/permission denied/);
      await as(owner);await assert.rejects(prepare(),/no autorizado/);
      await as(admin,'aal2');await assert.rejects(prepare(),/no autorizado/);
      await as(master);await assert.rejects(prepare(),/no autorizado/);
      await as(master,'aal2');await assert.rejects(prepare(sidebarId),/aprueba/);
      campaign=await prepare();assert.equal(campaign.activo,false);assert.equal(campaign.payment_confirmed_at,null);
      assert.equal((await prepare()).id,campaign.id);assert.equal(campaign.brand,draft.brand);
      const all=await rpc('staff_advertising_requests');assert.equal(all.total,2);assert.equal(all.rows.find(row=>row.id===requestId).campaign.state,'unpaid');
      assert.equal((await rpc('staff_advertising_requests',['',1,'unpaid'])).total,1);
      assert.equal((await rpc('staff_advertising_requests',['',1,'pending'])).total,1);
      assert.equal((await rpc('staff_advertising_requests',['',1,'paid'])).total,0);
      await as();assert.equal((await slots()).some(row=>row.id===campaign.id),false);
      await assert.rejects(rpc('staff_sponsor_report',[campaign.id,7]),/permission denied/);
    });
    await t.test('payment, format, optimistic concurrency, targeting and public privacy are enforced',async()=>{
      await as(master,'aal2');
      await assert.rejects(rpc('staff_save_sponsor',[campaign.id,{...campaign,activo:true},campaign.updated_at]),/Confirma el pago/);
      await assert.rejects(rpc('staff_save_sponsor',[campaign.id,{...campaign,placement:'hero'},campaign.updated_at]),/formato aprobado/);
      await assert.rejects(rpc('staff_save_sponsor',[campaign.id,{...campaign,price:0},campaign.updated_at]),/marca y el precio/);
      await rpc('staff_save_sponsor',[campaign.id,{...campaign,activo:true,payment_confirmed:true},campaign.updated_at]);
      await assert.rejects(rpc('staff_save_sponsor',[campaign.id,{...campaign,activo:false},campaign.updated_at]),/cambio/);
      campaign=await current(campaign);assert.ok(campaign.payment_confirmed_at);
      await as(master,'aal2');assert.equal((await rpc('staff_advertising_requests',['',1,'paid'])).total,1);
      assert.equal((await rpc('staff_advertising_requests',['',1,'active'])).rows[0].campaign.state,'active');
      assert.equal((await rpc('staff_advertising_requests',['',1,'unpaid'])).total,0);
      await as();
      const publicRow=(await slots()).find(row=>row.id===campaign.id);assert.equal(publicRow.price,80000);
      assert.equal(Object.hasOwn(publicRow,'request_id'),false);assert.equal(Object.hasOwn(publicRow,'payment_confirmed_at'),false);
      assert.equal((await slots('Mascotas')).some(row=>row.id===campaign.id),false);
      assert.equal((await slots('Hogar & Muebles','Chapinero')).some(row=>row.id===campaign.id),false);
      assert.equal((await slots('Hogar & Muebles','Suba')).some(row=>row.id===campaign.id),true);
      await assert.rejects(db.exec('select * from sponsor_daily_metrics'),/permission denied/);
    });
    await t.test('batches deduplicate impressions and clicks; reports reconcile and old data respects periods',async()=>{
      await as();const event={id:campaign.id,placement:'listing',seen:true,clicked:false};
      await rpc('record_sponsor_metrics',[id(100),[event]]);await rpc('record_sponsor_metrics',[id(100),[event]]);
      await rpc('record_sponsor_metrics',[id(100),[{...event,clicked:true}]]);await rpc('record_sponsor_metrics',[id(100),[{...event,clicked:true}]]);
      await rpc('record_sponsor_metrics',[id(101),[event]]);
      await as(master,'aal2');let report=await rpc('staff_sponsor_report',[campaign.id,7]);
      assert.deepEqual(report.totals,{impressions:2,clicks:1});assert.equal(report.trend.length,7);
      let dashboard=await rpc('staff_sponsor_dashboard',['Sillas reparadas',1,7,'listing','active']);
      assert.equal(dashboard.total,1);assert.deepEqual(dashboard.totals,report.totals);assert.equal(dashboard.rows[0].period_clicks,1);
      await db.exec('reset role');await db.query("insert into sponsor_daily_metrics(sponsor_id,day,placement,impressions,clicks) values($1,(now() at time zone 'America/Bogota')::date-15,'listing',8,2)",[campaign.id]);
      await as(master,'aal2');assert.equal((await rpc('staff_sponsor_report',[campaign.id,7])).totals.impressions,2);
      assert.equal((await rpc('staff_sponsor_report',[campaign.id,30])).totals.impressions,10);
      await assert.rejects(rpc('staff_sponsor_report',[campaign.id,365]),/Período/);
      await as(owner);await assert.rejects(rpc('staff_sponsor_report',[campaign.id,7]),/no autorizado/);
    });
    await t.test('pauses and expiry stop serving and recording; resuming preserves history and budget caps survive',async()=>{
      await as(master,'aal2');await rpc('staff_save_sponsor',[campaign.id,{...campaign,activo:false},campaign.updated_at]);
      campaign=await current(campaign);await as();assert.equal((await slots()).some(row=>row.id===campaign.id),false);
      await rpc('record_sponsor_metrics',[id(102),[{id:campaign.id,placement:'listing',seen:true,clicked:true}]]);
      await as(master,'aal2');assert.equal((await rpc('staff_sponsor_report',[campaign.id,7])).totals.impressions,2);
      await rpc('staff_save_sponsor',[campaign.id,{...campaign,activo:true},campaign.updated_at]);campaign=await current(campaign);
      await db.exec("update metric_write_budgets set day_limit=1,day_used=1,window_day=(now() at time zone 'America/Bogota')::date where kind='sponsors'");
      await as();await rpc('record_sponsor_metrics',[id(103),[{id:campaign.id,placement:'listing',seen:true,clicked:true}]]);
      await as(master,'aal2');assert.equal((await rpc('staff_sponsor_report',[campaign.id,7])).totals.impressions,2);
      await rpc('staff_save_sponsor',[campaign.id,{...campaign,starts_at:'2020-01-01T00:00:00Z',ends_at:'2020-01-02T00:00:00Z'},campaign.updated_at]);
      await as();assert.equal((await slots()).some(row=>row.id===campaign.id),false);
      await as(master,'aal2');assert.equal((await rpc('staff_sponsor_dashboard',['Sillas reparadas',1,7,'listing','expired'])).total,1);
      assert.equal((await rpc('staff_advertising_requests',['',1,'expired'])).total,1);
    });
    await t.test('approvals automatically prepare unpaid drafts and migration backfill is idempotent',async()=>{
      await as(master,'aal2');await rpc('staff_review_advertising_request',[sidebarId,'approved','']);
      const sidebar=await prepare(sidebarId);assert.equal(sidebar.placement,'footer');assert.equal(sidebar.activo,false);assert.equal(sidebar.payment_confirmed_at,null);
      await db.exec('reset role');
      await db.query("insert into advertising_requests(id,owner_id,data,image_url,status) values($1,$2,$3,'https://example.com/photo.jpg','approved')",[id(12),owner,draft]);
      await db.exec(migration);await db.exec(migration);
      const migrated=(await db.query('select * from patrocinadores where request_id=$1',[id(12)])).rows;
      assert.equal(migrated.length,1);assert.equal(migrated[0].activo,false);assert.equal(migrated[0].payment_confirmed_at,null);
    });
    await t.test('request status filters apply before totals and pagination and remain private',async()=>{
      await db.exec('reset role');
      for(let i=30;i<42;i++)await db.query("insert into advertising_requests(id,owner_id,data,image_url) values($1,$2,$3,'https://example.com/photo.jpg')",[id(i),owner,draft]);
      await as(master,'aal2');
      const all=await rpc('staff_advertising_requests');assert.equal(all.total,15);assert.equal(all.rows.length,10);assert.equal(all.pageCount,2);
      const unpaid=await rpc('staff_advertising_requests',['',99,'unpaid']);assert.equal(unpaid.total,2);assert.equal(unpaid.pageCount,1);assert.equal(unpaid.page,1);
      assert.equal((await rpc('staff_advertising_requests',['',2,'pending'])).rows.length,2);
      assert.equal((await rpc('staff_advertising_requests',['Sin coincidencias',1,''])).total,0);
      await assert.rejects(rpc('staff_advertising_requests',['',1,'unknown']),/Filtro/);
      await as(owner);await assert.rejects(rpc('staff_advertising_requests'),/no autorizado/);
    });
  } finally {await db.close();}
});
