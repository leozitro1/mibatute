import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { commitPublication, publicationStatus, publicationQuote } from '../src/supabase/publicationCredits.js';
import {checkSellerRegistration,SELLER_NOTICE_VERSION,SELLER_REGISTRATION_REQUIRED} from '../src/supabase/sellerRegistration.js';
const id = n => `00000000-0000-0000-0000-${String(n).padStart(12,'0')}`;
const owner=id(1), buyer=id(2), other=id(3);

test('daily donation quota and paid publication rules are enforced by PostgreSQL', async t => {
 const db = new PGlite();
 try {
    await db.exec(`create role anon; create role authenticated; create schema auth;
      create function auth.uid() returns uuid language sql stable as 'select nullif(current_setting(''request.jwt.claim.sub'',true),'''')::uuid';
      create table auth.users(id uuid primary key,email_confirmed_at timestamptz default now());
      create table public.usuarios(id uuid,is_blocked bool default false,bloqueado bool default false);
      create table public.articulos(id uuid primary key,owner_id uuid,usuario_id uuid generated always as(owner_id) stored,mode text default 'donacion',
        estado text default 'disponible',status text default 'disponible',ganador_id uuid,winner_id uuid,recipient_id uuid,buyer_id uuid,
        title text,city text,locality text,price numeric,image_url text,imagen_url_principal text,imagenes jsonb,
        delivered_at timestamptz,updated_at timestamptz,created_at timestamptz default now(),is_featured bool default false);
      create table public.postulaciones(id uuid primary key default gen_random_uuid(),articulo_id uuid references public.articulos on delete cascade,
        usuario_id uuid,justificacion text,created_at timestamptz default now(),unique(articulo_id,usuario_id));
      create table public.postulacion_historial(id uuid primary key default gen_random_uuid(),usuario_id uuid,articulo_id uuid,created_at timestamptz default now());
      create table public.postulaciones_rechazadas(id uuid primary key default gen_random_uuid(),usuario_id uuid,articulo_id uuid,created_at timestamptz default now(),unique(articulo_id,usuario_id));
      create table public.cupos(usuario_id uuid primary key,saldo int default 0,updated_at timestamptz);
      create table public.cupos_historial(usuario_id uuid,cantidad int,concepto text,referencia_id uuid);
      create table public.cupos_extra_donacion(id uuid,usuario_id uuid,created_at timestamptz);
      create table public.chats(id uuid primary key default gen_random_uuid(),articulo_id uuid,buyer_id uuid,seller_id uuid,owner_id uuid,usuario_id uuid,status text,updated_at timestamptz,unique(articulo_id,buyer_id));
      create table public.chat_messages(chat_id uuid,sender_id uuid);
      create table public.articulo_imagenes(id uuid,articulo_id uuid,url text,position int);
      alter table public.articulos enable row level security;
      create policy read_articles on public.articulos for select using(true);
      create policy edit_owned on public.articulos for update using(owner_id=auth.uid());
      create policy delete_owned on public.articulos for delete using(owner_id=auth.uid());
      alter table public.postulaciones enable row level security;
      create policy read_posts on public.postulaciones for select using(usuario_id=auth.uid() or exists(select 1 from public.articulos a where a.id=articulo_id and a.owner_id=auth.uid()));
      create policy delete_posts on public.postulaciones for delete using(usuario_id=auth.uid() or exists(select 1 from public.articulos a where a.id=articulo_id and a.owner_id=auth.uid()));
      grant usage on schema public,auth to authenticated;
      grant select,insert,update,delete on all tables in schema public to authenticated;
      insert into auth.users(id) values('${owner}'),('${buyer}'),('${other}');
      insert into public.usuarios(id) select id from auth.users;
    `);

  await db.exec(`alter table public.usuarios add column nombre text;
    alter table public.articulos add column owner_name text;
    alter table public.articulos add column imagen_url text;
    alter table public.articulos alter column imagenes type text[] using '{}'::text[];
    create policy insert_owned on public.articulos for insert with check(owner_id=auth.uid());
    alter table public.articulos add column description text;
    alter table public.articulos add column category text;
    alter table public.articulos add column subcategory text;
    alter table public.articulos add column subcategoria text;
    alter table public.articulos add column estado_producto smallint;`);
  const migration = name => readFile(new URL(`../supabase/migrations/${name}.sql`,import.meta.url),'utf8');
  for(const name of ['2026-10-01-donation-decisions','2026-10-13-donation-credits',
    '2026-10-01-publication-limit','2026-10-20-donation-daily-quota','2026-10-20-publication-credits','2026-10-20-publish-with-highlight']) await db.exec(await migration(name));
  const asUser=async uid=>{await db.exec('reset role; set role authenticated');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[uid]);};
  const reset=async()=>{
    await db.exec('reset role; truncate public.article_publication_credits,public.donation_application_credits,public.postulaciones,public.postulacion_historial,public.postulaciones_rechazadas,public.cupos_historial,public.cupos,public.articulos cascade');
    await db.query('insert into public.cupos values($1,5,null),($2,5,null)',[owner,buyer]);
    await asUser(owner);
  };
  const payload = mode=>({title:'Artículo de prueba',description:'Prueba',mode,price:10000,city:'Bogotá',locality:'Suba',category:'Hogar',subcategory:'Muebles',imagenes:['https://example.com/test.jpg']});
  const publish=async(n,paid=false,extra={})=>(await db.query('select public.publish_article_with_credit($1,$2,$3) as r',[{...payload('venta'),...extra},id(n),paid])).rows[0].r;
  const sales=async()=>(await db.query('select public.sale_publication_status() as r')).rows[0].r;
  const donationStatus=async()=>(await db.query('select public.donation_application_status() as r')).rows[0].r;
  const apply=async(n,paid=false)=>(await db.query('select public.apply_for_donation($1,$2,$3) as r',[id(n),'Necesito este articulo de prueba',paid])).rows[0].r;
  const donationSetup=async()=>{await reset();for(let n=10;n<16;n++)await publish(n,false,{mode:'donacion'});await asUser(buyer);};

  await t.test('three free sales, consent before fourth, one debit, duplicate retries and insufficient funds',async()=>{
    await reset();for(let n=10;n<13;n++)assert.equal((await publish(n)).cost,0);
    assert.equal((await sales()).balance,5);assert.equal((await sales()).active,3);
    assert.equal((await publish(13)).code,'PUBLICATION_CREDIT_REQUIRED');assert.equal((await sales()).active,3);
    const fourth=await publish(13,true);assert.equal(fourth.cost,1);assert.equal(fourth.balance,4);
    const retry=await publish(13,true);assert.equal(retry.alreadyExists,true);assert.equal(retry.balance,4);
    await db.exec('reset role');await db.query('update public.cupos set saldo=0 where usuario_id=$1',[owner]);await asUser(owner);
    assert.equal((await publish(14,true)).code,'INSUFFICIENT_CREDITS');assert.equal((await sales()).active,4);
    assert.equal((await db.query('select * from public.cupos_historial')).rows.length,1);
  });
  await t.test('donations are free; paused and reserved sales occupy slots; completion releases a slot',async()=>{
    await reset();await publish(10);await publish(11);await publish(12);
    await db.query("update public.articulos set status='pausado',estado='pausado' where id=$1",[id(10)]);
    await db.query("update public.articulos set status='reservado',estado='reservado' where id=$1",[id(11)]);
    assert.equal((await sales()).active,3);assert.equal((await publish(13)).code,'PUBLICATION_CREDIT_REQUIRED');
    assert.equal((await publish(14,false,{mode:'donacion'})).cost,0);
    await db.query("update public.articulos set status='entregado',estado='entregado' where id=$1",[id(10)]);
    assert.equal((await publish(15,true)).cost,0);assert.equal((await sales()).balance,5);
  });
  await t.test('direct inserts, mode conversion and reactivation cannot bypass paid consent or forge receipts',async()=>{
    await reset();for(let n=10;n<13;n++)await publish(n);
    await assert.rejects(db.query("insert into public.articulos(id,owner_id,mode) values($1,$2,'venta')",[id(13),owner]),/requiere confirmar/);
    await publish(14,false,{mode:'donacion'});
    await assert.rejects(db.query("update public.articulos set mode='venta' where id=$1",[id(14)]),/requiere confirmar/);
    await assert.rejects(db.query('insert into public.article_publication_credits(article_id,usuario_id,cost) values($1,$2,1)',[id(13),owner]),/permission/);
    await db.query("update public.articulos set status='entregado',estado='entregado' where id=$1",[id(10)]);
    await publish(15);await assert.rejects(db.query("update public.articulos set status='disponible',estado='disponible' where id=$1",[id(10)]),/requiere confirmar/);
  });
  await t.test('failed insert rolls back debit and receipt; deletion does not refund a published sale',async()=>{
    await reset();for(let n=10;n<13;n++)await publish(n);
    await db.exec(`reset role;create function public.reject_test_publication() returns trigger language plpgsql as $$begin if new.title='REJECT' then raise exception 'invalid test article';end if;return new;end;$$;
      create trigger zzz_test_rejection before insert on public.articulos for each row execute function public.reject_test_publication();`);
    await asUser(owner);await assert.rejects(publish(13,true,{title:'REJECT'}),/invalid test article/);
    assert.equal((await sales()).balance,5);assert.equal((await sales()).active,3);
    assert.equal((await publish(13,true)).balance,4);
    await db.query('delete from public.articulos where id=$1',[id(13)]);assert.equal((await sales()).balance,4);
    await assert.rejects(publish(13,true),/eliminada/);
    await assert.rejects(db.query("insert into public.articulos(id,owner_id,mode) values($1,$2,'venta')",[id(13),owner]),/identificador/);
  });
  await t.test('highlight costs one separate credit, direct writes are denied, and retries are free',async()=>{
    await reset();await publish(10,false,{is_featured:true});
    await assert.rejects(db.query('update public.articulos set is_featured=true where id=$1',[id(10)]),/Destacar requiere/);
    const feature=async()=> (await db.query('select public.feature_article($1) as r',[id(10)])).rows[0].r;
    assert.equal((await feature()).balance,4);assert.equal((await feature()).balance,4);
    await db.query('update public.articulos set is_featured=false where id=$1',[id(10)]);
    await assert.rejects(db.query('update public.articulos set is_featured=true where id=$1',[id(10)]),/Destacar requiere/);
    await asUser(buyer);await assert.rejects(feature(),/Solo puedes/);
  });
  await t.test('two free donations then consent, single paid debit, duplicate protection and pending cap',async()=>{
    await donationSetup();assert.equal((await apply(10)).cost,0);assert.equal((await apply(11,true)).cost,0);
    assert.equal((await donationStatus()).freeRemaining,0);assert.equal((await apply(12)).code,'RATE_LIMIT_REACHED');
    const paid=await apply(12,true);assert.equal(paid.cost,1);assert.equal(paid.balance,4);
    assert.equal((await apply(12,true)).alreadyExists,true);assert.equal((await donationStatus()).balance,4);
    assert.equal((await apply(13,true)).code,'PENDING_LIMIT');
  });
  await t.test('withdrawal/rejection never resets free quota; rolling boundary reopens one slot',async()=>{
    await donationSetup();const first=await apply(10);await apply(11);
    await db.query('delete from public.postulaciones where id=$1',[first.id]);
    assert.equal((await apply(12)).code,'RATE_LIMIT_REACHED');
    await db.exec('reset role');await db.query("update public.donation_application_credits set created_at=now()-interval '23 hours 59 minutes' where id=$1",[first.id]);await asUser(buyer);
    assert.equal((await donationStatus()).freeAvailable,false);
    await db.exec('reset role');await db.query("update public.donation_application_credits set created_at=now()-interval '24 hours' where id=$1",[first.id]);await asUser(buyer);
    assert.equal((await donationStatus()).freeRemaining,1);assert.equal((await apply(12)).cost,0);
  });
  await t.test('legacy users with more than two free receipts wait until only one remains in the window',async()=>{
    await donationSetup();const first=await apply(10);const second=await apply(11);
    await db.exec('reset role');
    await db.query("update public.donation_application_credits set created_at=now()-interval '23 hours' where id=$1",[first.id]);
    await db.query("update public.donation_application_credits set created_at=now()-interval '20 hours' where id=$1",[second.id]);
    await db.query("insert into public.donation_application_credits(id,usuario_id,articulo_id,cost,state,created_at) values($1,$2,$3,0,'withdrawn',now()-interval '10 hours')",[id(99),buyer,id(12)]);
    await asUser(buyer);const status=await donationStatus();assert.equal(status.freeUsed,3);assert.equal(status.freeAvailable,false);
    const hours=(Date.parse(status.nextFreeAt)-Date.now())/3600000;
    assert.ok(hours>3.9&&hours<4.1);
  });
  await t.test('paid rejection refunds only once without restoring daily free uses; zero balance and validation rollback',async()=>{
    await donationSetup();await apply(10);await apply(11);const paid=await apply(12,true);
    await asUser(owner);await db.query('delete from public.postulaciones where id=$1',[paid.id]);await asUser(buyer);
    assert.equal((await donationStatus()).balance,5);assert.equal((await donationStatus()).freeRemaining,0);
    await db.exec('reset role');await db.query('update public.cupos set saldo=0 where usuario_id=$1',[buyer]);await asUser(buyer);
    assert.equal((await apply(13,true)).code,'INSUFFICIENT_CREDITS');
    await db.exec('reset role');await db.query('update public.cupos set saldo=1 where usuario_id=$1',[buyer]);await db.query("update public.articulos set status='pausado',estado='pausado' where id=$1",[id(13)]);await asUser(buyer);
    await assert.rejects(apply(13,true));assert.equal((await donationStatus()).balance,1);
  });
  await t.test('publishing and highlighting charge one credit for free slots or donations and retries never charge twice',async()=>{
    await reset();
    const bundle=async(n,extra={})=>(await db.query('select public.publish_article_with_credit($1,$2,$3,$4) as r',[{...payload('venta'),...extra},id(n),false,true])).rows[0].r;
    let result=await bundle(40);assert.equal(result.cost,1);assert.equal(result.publicationCost,0);assert.equal(result.featureCost,1);assert.equal(result.article.is_featured,true);assert.equal(result.balance,4);
    result=await bundle(41,{mode:'donacion'});assert.equal(result.cost,1);assert.equal(result.article.is_featured,true);assert.equal(result.balance,3);
    await db.exec('reset role');await db.query('update cupos set saldo=0 where usuario_id=$1',[owner]);await asUser(owner);
    result=await bundle(40);assert.equal(result.alreadyExists,true);assert.equal(result.cost,0);assert.equal(result.balance,0);assert.equal(result.article.is_featured,true);
    assert.equal((await db.query('select * from cupos_historial')).rows.length,2);
    await asUser(other);await assert.rejects(bundle(40),/Identificador/);
  });
  await t.test('fourth sale plus highlight requires two credits and explicit publication consent, without partial charges',async()=>{
    await reset();for(let n=10;n<13;n++)await publish(n);
    const bundle=async(paid=true)=>(await db.query('select public.publish_article_with_credit($1,$2,$3,true) as r',[payload('venta'),id(40),paid])).rows[0].r;
    assert.equal((await bundle(false)).code,'PUBLICATION_CREDIT_REQUIRED');assert.equal((await sales()).balance,5);
    await db.exec('reset role');await db.query('update cupos set saldo=1 where usuario_id=$1',[owner]);await asUser(owner);
    assert.equal((await bundle()).code,'INSUFFICIENT_CREDITS');assert.equal((await sales()).active,3);assert.equal((await sales()).balance,1);
    assert.equal((await db.query('select count(*)::int n from article_publication_credits where article_id=$1',[id(40)])).rows[0].n,0);
    await db.exec('reset role');await db.query('update cupos set saldo=2 where usuario_id=$1',[owner]);await asUser(owner);
    const result=await bundle();assert.equal(result.cost,2);assert.equal(result.publicationCost,1);assert.equal(result.featureCost,1);assert.equal(result.balance,0);assert.equal(result.article.is_featured,true);
    const ledger=(await db.query('select concepto,cantidad from cupos_historial')).rows;assert.deepEqual(ledger.map(row=>row.concepto).sort(),['destacado','publicacion_venta']);assert.equal(ledger.reduce((sum,row)=>sum+row.cantidad,0),-2);
    assert.equal((await bundle()).cost,0);assert.equal((await sales()).balance,0);
  });
  await t.test('a failure while enabling the highlight rolls back the publication, both debits, receipt and ledger',async()=>{
    await reset();for(let n=10;n<13;n++)await publish(n);
    await db.exec(`reset role;create function public.reject_test_feature() returns trigger language plpgsql as $$begin if new.title='REJECT_FEATURE' and new.is_featured then raise exception 'invalid test highlight';end if;return new;end;$$;create trigger zzz_test_feature before update on public.articulos for each row execute function public.reject_test_feature();`);
    await asUser(owner);
    await assert.rejects(db.query('select public.publish_article_with_credit($1,$2,true,true)',[{...payload('venta'),title:'REJECT_FEATURE'},id(40)]),/invalid test highlight/);
    assert.equal((await sales()).balance,5);assert.equal((await sales()).active,3);assert.equal((await db.query('select * from cupos_historial')).rows.length,0);
    assert.equal((await db.query('select count(*)::int n from article_publication_credits where article_id=$1',[id(40)])).rows[0].n,0);
  });
  await t.test('old requests cannot be retroactively charged or highlighted through a retry of the new bundle',async()=>{
    await reset();await publish(40);
    const result=(await db.query('select public.publish_article_with_credit($1,$2,false,true) as r',[payload('venta'),id(40)])).rows[0].r;
    assert.equal(result.alreadyExists,true);assert.equal(result.article.is_featured,false);assert.equal(result.balance,5);assert.equal(result.cost,0);
  });
  await t.test('unverified, blocked and foreign identity cannot publish; migrations are repeatable',async()=>{
    await reset();await db.exec('reset role');await db.query('update auth.users set email_confirmed_at=null where id=$1',[buyer]);await asUser(buyer);
    await assert.rejects(publish(10),/verificar/);await asUser(owner);
    const result=await publish(10,false,{owner_id:buyer,is_featured:true});assert.equal(result.article.owner_id,owner);assert.equal(result.article.is_featured,false);
    await asUser(other);await assert.rejects(publish(10),/Identificador/);
    await db.exec('reset role');await db.exec(await migration('2026-10-20-donation-daily-quota'));await db.exec(await migration('2026-10-20-publication-credits'));
    await asUser(owner);assert.equal((await sales()).active,1);
  });
  await t.test('one valid available donation unlocks only one sale slot; removal never charges existing sales',async()=>{
    await db.exec('reset role;alter table articulos add column size_class text;alter table articulos add column review_status text;');
    await db.exec(await migration('2026-10-28-donation-sale-bonus'));
    await reset();for(let n=10;n<13;n++)await publish(n);
    assert.equal((await sales()).freeLimit,3);
    await publish(20,false,{mode:'donacion'});
    assert.equal((await sales()).freeLimit,4);assert.equal((await sales()).donationBonus,true);
    await assert.rejects(db.query("update articulos set mode='venta',price=10000 where id=$1",[id(20)]),/requiere confirmar/);
    const fourth=await publish(13,true);assert.equal(fourth.cost,0);assert.equal(fourth.balance,5);
    assert.equal((await publish(14)).code,'PUBLICATION_CREDIT_REQUIRED');
    await assert.rejects(db.query("insert into articulos(id,owner_id,mode,status,estado,created_at) values($1,$2,'venta','disponible','disponible',now())",[id(30),owner]),/requiere confirmar/);
    assert.equal((await publish(14,true)).cost,1);
    await db.query("update articulos set status='pausado',estado='pausado' where id=$1",[id(20)]);
    assert.equal((await sales()).freeLimit,3);assert.equal((await sales()).active,5);assert.equal((await sales()).balance,4);
    await db.query('update articulos set title=$1 where id=$2',['Sigue publicada',id(13)]);
    assert.equal((await sales()).balance,4);
    await db.query('delete from articulos where id=any($1)',[[id(13),id(14)]]);
    assert.equal((await publish(15)).code,'PUBLICATION_CREDIT_REQUIRED');
    await publish(21,false,{mode:'donacion'});await publish(22,false,{mode:'donacion'});
    assert.equal((await sales()).freeLimit,4,'multiple donations do not stack');
    assert.equal((await publish(15)).cost,0);
    await db.query("update articulos set status='entregado',estado='entregado' where id=any($1)",[[id(21),id(22)]]);
    assert.equal((await sales()).freeLimit,3);assert.equal((await sales()).active,4);assert.equal((await sales()).balance,4);
    await db.exec('reset role');await db.exec(await migration('2026-10-28-donation-sale-bonus'));await asUser(owner);
    assert.equal((await sales()).active,4);assert.equal((await sales()).balance,4);
    await reset();for(let n=10;n<13;n++)await publish(n);await publish(20,false,{mode:'donacion'});
    const highlighted=(await db.query('select publish_article_with_credit($1,$2,false,true) as r',[payload('venta'),id(13)])).rows[0].r;
    assert.equal(highlighted.publicationCost,0);assert.equal(highlighted.featureCost,1);assert.equal(highlighted.balance,4);
  });
  await t.test('bonus ignores unavailable, incomplete and foreign donations and keeps staff/public access private',async()=>{
    await reset();await publish(20,false,{mode:'donacion'});
    for(const state of ['pausado','reservado','en_revision','entregado']){
      await db.query('update articulos set status=$1,estado=$1 where id=$2',[state,id(20)]);
      assert.equal((await sales()).freeLimit,3,state);
    }
    await db.query("update articulos set status='disponible',estado='disponible',created_at=now()-interval '60 days' where id=$1",[id(20)]);
    assert.equal((await sales()).freeLimit,3,'expired');
    await db.query("update articulos set created_at=now(),review_status='en_revision' where id=$1",[id(20)]);
    assert.equal((await sales()).freeLimit,3,'review flag despite available status');
    await db.query("update articulos set review_status='approved',description='' where id=$1",[id(20)]);
    assert.equal((await sales()).freeLimit,3,'missing description');
    await db.query("update articulos set description='Usada pero funciona',imagenes='{}',image_url=null,imagen_url_principal=null where id=$1",[id(20)]);
    assert.equal((await sales()).freeLimit,3,'missing photos');
    await db.query("update articulos set image_url='https://example.com/test.jpg' where id=$1",[id(20)]);
    assert.equal((await sales()).freeLimit,4,'complete approved available donation');
    await asUser(buyer);assert.equal((await sales()).freeLimit,3,'another owner');
    await assert.rejects(db.query('select sale_free_limit($1)',[owner]),/permission denied/);
    await db.exec('reset role;set role anon');await assert.rejects(db.query('select sale_publication_status()'),/permission denied/);
  });
  await t.test('seller registration gates new offers without spending credits or interrupting ongoing sales',async()=>{
    await reset();
    await db.exec('reset role; alter table public.usuarios add column direccion text,add column movil text,add column ban_until timestamptz;');
    const sql=await migration('2026-11-10-seller-registration');
    await db.exec(sql);
    const status=async()=>(await db.query('select public.my_seller_registration_status() as r')).rows[0].r;
    const details=async()=>(await db.query('select public.my_seller_registration() as r')).rows[0].r;
    const save=(consent=true)=>db.query('select public.save_my_seller_registration($1,$2,$3,$4,$5,$6,$7)',
      ['Vendedor Ficticio','CC','1000000000','Calle de prueba 12, Bogotá','3000000000',consent,SELLER_NOTICE_VERSION]);
    await asUser(owner);
    assert.deepEqual(await status(),{enabled:false,enrollmentOpen:false,ready:false});
    await assert.rejects(save(),{code:'42501'});
    await publish(10);
    await db.exec('reset role; update public.seller_registration_settings set enrollment_open=true;');
    await asUser(owner);
    assert.deepEqual(await status(),{enabled:false,enrollmentOpen:true,ready:false});
    await publish(11);
    await assert.rejects(save(false),{code:'22023'});
    await save();
    assert.deepEqual(await status(),{enabled:false,enrollmentOpen:true,ready:true});
    assert.equal((await details()).documentNumber,'1000000000');
    await asUser(other);
    assert.equal((await details()).documentNumber,undefined);
    await db.exec('reset role; delete from public.seller_registrations; update public.seller_registration_settings set enrollment_open=false;');
    await asUser(owner);
    await publish(12);
    await db.exec('reset role; update public.seller_registration_settings set enabled=true;');
    await db.exec(sql);
    await asUser(owner);
    assert.deepEqual(await status(),{enabled:true,enrollmentOpen:true,ready:false});
    await assert.rejects(publish(13,true),{code:SELLER_REGISTRATION_REQUIRED});
    assert.equal((await sales()).balance,5);
    assert.equal((await db.query('select count(*)::int as n from cupos_historial')).rows[0].n,0);
    assert.equal((await db.query('select id from articulos where id=$1',[id(13)])).rows.length,0);
    await publish(14,false,{mode:'donacion'});
    await assert.rejects(db.query("update articulos set mode='venta' where id=$1",[id(14)]),{code:SELLER_REGISTRATION_REQUIRED});
    await db.query("update articulos set estado='pausado',status='pausado' where id=$1",[id(14)]);
    await db.query("update articulos set estado='reservado',status='reservado' where id=$1",[id(10)]);
    await db.query("update articulos set estado='disponible',status='disponible' where id=$1",[id(10)]);
    await db.query("update articulos set estado='pausado',status='pausado' where id=$1",[id(10)]);
    await assert.rejects(db.query("update articulos set estado='disponible',status='disponible' where id=$1",[id(10)]),{code:SELLER_REGISTRATION_REQUIRED});
    await assert.rejects(save(false),{code:'22023'});
    await save();
    assert.deepEqual(await status(),{enabled:true,enrollmentOpen:true,ready:true});
    assert.equal((await details()).documentNumber,'1000000000');
    assert.equal((await publish(13,true)).balance,4);
    await asUser(other);
    assert.equal((await details()).documentNumber,undefined);
    await assert.rejects(db.query('select * from public.seller_registrations'),{code:'42501'});
    await assert.rejects(db.query('update public.seller_registration_settings set enabled=false'),{code:'42501'});
    await db.exec('reset role; set role anon;');
    await assert.rejects(db.query('select public.my_seller_registration()'),{code:'42501'});
    await db.exec('reset role;');
    const {rows:[proof]}=await db.query('select consent_at,consent_version from public.seller_registrations where user_id=$1',[owner]);
    assert.ok(proof.consent_at);assert.equal(proof.consent_version,SELLER_NOTICE_VERSION);
  });
  await t.test('donation limit blocks fourth offer, conversion and reactivation, preserves history and rejects prices', async()=>{
    await reset();
    for(let n=100;n<104;n++) await publish(n,false,{mode:'donacion'});
    await db.exec('reset role');
    const sql=await migration('2026-11-18-donation-publication-limit');
    await db.exec(sql);await db.exec(sql);await asUser(owner);
    assert.equal((await sales()).donationActive,4);
    await db.query("update public.articulos set title='Donación histórica editada' where id=$1",[id(100)]);
    await assert.rejects(publish(104,false,{mode:'donacion'}),/máximo 3 donaciones/);
    await reset();
    for(let n=100;n<103;n++) assert.equal((await publish(n,false,{mode:'donacion'})).cost,0);
    assert.equal((await sales()).donationRemaining,0);
    assert.equal((await sales()).balance,5);
    await db.query("update public.articulos set estado='pausado',status='pausado' where id=$1",[id(100)]);
    await db.query("update public.articulos set estado='reservado',status='reservado',created_at=now()-interval '80 days' where id=$1",[id(101)]);
    assert.equal((await sales()).donationActive,3);
    await assert.rejects(publish(103,true,{mode:'donacion'}),/máximo 3 donaciones/);
    await assert.rejects(db.query("insert into public.articulos(id,owner_id,mode,price) values($1,$2,'donacion',0)",[id(104),owner]),/máximo 3 donaciones/);
    await publish(105);
    await assert.rejects(db.query("update public.articulos set mode='donacion',price=0 where id=$1",[id(105)]),/máximo 3 donaciones/);
    await assert.rejects(db.query('update public.articulos set price=1 where id=$1',[id(100)]),/debe ser gratuita/);
    await db.query("update public.articulos set estado='entregado',status='entregado' where id=$1",[id(100)]);
    assert.equal((await sales()).donationRemaining,1);
    await publish(103,false,{mode:'donacion'});
    await assert.rejects(db.query("update public.articulos set estado='disponible',status='disponible' where id=$1",[id(100)]),/máximo 3 donaciones/);
    await db.query('delete from public.articulos where id=$1',[id(103)]);
    await publish(104,false,{mode:'donacion'});
    await db.query("update public.articulos set created_at=now()-interval '61 days' where id=$1",[id(102)]);
    assert.equal((await sales()).donationActive,2);
    await publish(106,false,{mode:'donacion'});
    assert.equal((await sales()).donationActive,3);
    assert.equal((await sales()).balance,5);
    await asUser(other);assert.equal((await sales()).donationActive,0);
    await db.exec('reset role; set role anon');
    await assert.rejects(db.query('select public.sale_publication_status()'),{code:'42501'});
  });
  await t.test('deleting after twelve hours retains sale and donation slots for ten days with private server metadata', async()=>{
    await db.exec('reset role');
    const sql=await migration('2026-11-18-deleted-publication-slots');
    await db.exec(sql);await db.exec(sql);
    const clean=async()=>{await db.exec('reset role;truncate public.publication_slot_history');await reset();};
    const age=async(n,hours)=>{
      await db.exec('reset role');
      await db.query("update public.publication_slot_history set published_at=now()-$2*interval '1 hour' where article_id=$1",[id(n),hours]);
      await asUser(owner);
    };
    const preview=async n=>(await db.query('select public.publication_deletion_status($1) as r',[id(n)])).rows[0].r;
    const remove=async n=>db.query('delete from public.articulos where id=$1',[id(n)]);
    await clean();
    await publish(200,false,{mode:'donacion'});await age(200,11);
    assert.equal((await preview(200)).holdsSlot,false);await remove(200);
    assert.equal((await sales()).heldDonations,0);
    await publish(201,false,{mode:'donacion'});
    await db.exec('begin;reset role');
    await db.query("update public.publication_slot_history set published_at=now()-interval '12 hours' where article_id=$1",[id(201)]);
    await asUser(owner);assert.equal((await preview(201)).holdsSlot,false);await remove(201);await db.exec('commit');
    assert.equal((await sales()).heldDonations,0);
    await clean();
    for(let n=200;n<203;n++)await publish(n,false,{mode:'donacion'});
    await age(200,13);
    const warning=await preview(200);assert.equal(warning.holdsSlot,true);
    assert.ok(Date.parse(warning.releaseAt)-Date.now()>9.99*86400000);
    await remove(200);
    assert.equal((await sales()).donationActive,2);assert.equal((await sales()).donationOccupied,3);
    assert.equal((await sales()).heldDonations,1);assert.equal((await sales()).donationRemaining,0);
    await assert.rejects(publish(203,true,{mode:'donacion'}),/máximo 3 donaciones/);
    assert.equal((await sales()).balance,5);
    await assert.rejects(db.query('update public.publication_slot_history set held_until=now()'),{code:'42501'});
    await assert.rejects(db.query('select * from public.publication_slot_history'),{code:'42501'});
    await asUser(other);assert.equal((await sales()).heldDonations,0);
    await assert.rejects(preview(201),{code:'42501'});
    await db.exec('reset role');
    await db.query("update public.publication_slot_history set held_until=now()-interval '1 second' where article_id=$1",[id(200)]);
    await asUser(owner);assert.equal((await sales()).donationRemaining,1);
    await publish(203,false,{mode:'donacion'});
    await clean();for(let n=210;n<213;n++)await publish(n);
    await age(210,13);await remove(210);
    assert.equal((await sales()).active,2);assert.equal((await sales()).occupied,3);assert.equal((await sales()).heldSales,1);
    assert.equal((await publish(213)).code,'PUBLICATION_CREDIT_REQUIRED');
    assert.equal((await publish(213,true)).cost,1);
    await assert.rejects(db.query("insert into public.articulos(id,owner_id,mode,price) values($1,$2,'venta',1000)",[id(214),owner]),/credito/);
    await clean();await publish(220,false,{mode:'donacion'});await age(220,13);
    await db.query("update public.articulos set created_at=now()+interval '1 day' where id=$1",[id(220)]);
    assert.equal((await preview(220)).holdsSlot,true);
    await db.exec('begin');await remove(220);await db.exec('rollback');
    assert.equal((await sales()).heldDonations,0);assert.equal((await sales()).donationActive,1);
    await db.query("update public.articulos set estado='entregado',status='entregado' where id=$1",[id(220)]);
    assert.equal((await preview(220)).holdsSlot,false);await remove(220);
    assert.equal((await sales()).heldDonations,0);
    await publish(221,false,{mode:'donacion'});await age(221,70*24);
    await db.query("update public.articulos set created_at=now()-interval '61 days' where id=$1",[id(221)]);
    assert.equal((await preview(221)).holdsSlot,false);await remove(221);
    assert.equal((await sales()).heldDonations,0);
    await db.exec('reset role;set role anon');
    await assert.rejects(preview(221),{code:'42501'});
  });
  await t.test('half minimum wage applies to publication and direct edits without changing credits or donations', async()=>{
    await db.exec('reset role');
    await db.exec('alter table public.articulos add column titulo text, add column categoria text, alter column price type numeric(12,2)');
    await db.exec(await migration('2026-10-21-article-photo-order'));
    const sql=await migration('2026-11-24-half-minimum-wage-sale-limit');
    await db.exec(sql);await db.exec(sql);
    await reset();
    assert.equal(Number((await db.query('select sale_price_limit_cop(2026) as n')).rows[0].n),875452);
    assert.equal((await publish(300,false,{price:875452})).cost,0);
    await assert.rejects(publish(301,false,{price:875453}),/salario mínimo/);
    await db.query('update articulos set price=800000 where id=$1',[id(300)]);
    await assert.rejects(db.query('update articulos set price=875453 where id=$1',[id(300)]),/salario mínimo/);
    await assert.rejects(db.query('update articulos set price=0 where id=$1',[id(300)]),/salario mínimo/);
    await publish(302,false,{mode:'donacion'});
    assert.equal((await sales()).balance,5);
    await assert.rejects(db.query('update market_minimum_wages set monthly_cop=9000000'),{code:'42501'});
    await db.exec('reset role');
    await db.exec("insert into market_minimum_wages values(2027,2000000,'test future configuration')");
    assert.equal(Number((await db.query('select sale_price_limit_cop(2027) as n')).rows[0].n),1000000);
    assert.equal(Number((await db.query('select sale_price_limit_cop(2026) as n')).rows[0].n),875452);
  });
  await t.test('the new price rule accepts large prices on publish and edit without changing credits or donations', async()=>{
    await db.exec('reset role');
    const sql=await migration('2026-11-30-remove-sale-price-cap');
    await db.exec(sql);await db.exec(sql);
    await reset();

    for (const [index, price] of [50_000, 5_000_000, 500_000_000].entries()) {
      const result=await publish(310+index,false,{price});
      assert.equal(result.cost,0);
      assert.equal(Number(result.article.price),price);
    }
    await reset();
    const highPrice=12_345_678_901.25;
    assert.equal((await publish(303,false,{price:highPrice})).cost,0);
    await db.query('insert into articulo_imagenes(id,articulo_id,url,position) values($1,$2,$3,0)',[id(304),id(303),'https://example.com/test.jpg']);
    const editedPrice=highPrice+100;
    const {rows:[{article}]}=await db.query('select owner_save_article_photo_order($1,$2,$3) as article',
      [id(303),[id(304)],{...payload('venta'),price:editedPrice}]);
    assert.equal(Number(article.price),editedPrice);
    await db.query('update articulos set price=$1 where id=$2',[highPrice,id(303)]);
    assert.equal(Number((await db.query('select price from articulos where id=$1',[id(303)])).rows[0].price),highPrice);
    for(const invalid of [0,-1,'NaN','Infinity']){
      await assert.rejects(publish(305,false,{price:invalid}),/precio de venta/);
      await assert.rejects(db.query('update articulos set price=$1 where id=$2',[invalid,id(303)]),/precio de venta/);
    }
    assert.equal((await publish(306,false,{mode:'donacion',price:0})).cost,0);
    assert.equal((await sales()).balance,5);
  });
  await t.test('republication lasts exactly thirty days, preserves the original article and obeys expiry and quotas',async()=>{
    await db.exec('reset role;alter table public.articulos add column if not exists categoria text');
    const legacy=await migration('2026-10-02-publication-expiry');
    for(const name of ['home_article_page','guard_expired_application']){
      const start=legacy.indexOf(`create or replace function public.${name}(`);
      await db.exec(legacy.slice(start,legacy.indexOf('$$;',start)+3));
    }
    await db.exec('create trigger expired_application before insert or update on public.postulaciones for each row execute function public.guard_expired_application()');
    const sql=await migration('2026-11-25-republish-30-days');
    await db.exec(sql);await db.exec(sql);
    const expire=async n=>{
      await db.exec('reset role');
      await db.query("insert into publication_republications values($1,$2,now()-interval '31 days',now()-interval '1 hour') on conflict(article_id) do update set expires_at=excluded.expires_at",[id(n),owner]);
      await db.query('update articulos set publication_expires_at=(select expires_at from publication_republications where article_id=$1) where id=$1',[id(n)]);
      await asUser(owner);
    };
    const renew=async n=>(await db.query('select owner_republish_article($1) as r',[id(n)])).rows[0].r;
    const page=async()=>(await db.query("select home_article_page('{\"city\":\"Bogotá\"}'::jsonb,1) as r")).rows[0].r;
    await reset();await publish(400,false,{mode:'donacion'});
    const original=(await db.query('select * from articulos where id=$1',[id(400)])).rows[0];
    await db.exec('reset role');
    await db.query("update publication_slot_history set published_at=now()-interval '61 days' where article_id=$1",[id(400)]);
    await expire(400);assert.equal((await page()).total,0);assert.equal((await sales()).donationActive,0);
    await asUser(other);await assert.rejects(renew(400),{code:'42501'});await asUser(owner);
    const renewed=await renew(400);
    assert.equal(renewed.article.id,original.id);assert.equal(Date.parse(renewed.article.created_at),original.created_at.getTime());
    assert.equal(renewed.article.is_featured,false);assert.deepEqual(renewed.article.imagenes,original.imagenes);
    assert.equal((await page()).total,1);assert.equal((await sales()).donationActive,1);assert.equal((await sales()).balance,5);
    assert.equal((await db.query('select publication_deletion_status($1) as r',[id(400)])).rows[0].r.holdsSlot,true,'Renewal must not restart the twelve-hour free-deletion window');
    await db.exec('reset role');
    assert.equal(Number((await db.query("select extract(epoch from expires_at-republished_at) as n from publication_republications where article_id=$1",[id(400)])).rows[0].n),30*86400);
    await asUser(owner);
    const retry=await renew(400);assert.equal(retry.alreadyRepublished,true);assert.equal(retry.article.publication_expires_at,renewed.article.publication_expires_at);
    await assert.rejects(db.query("update articulos set publication_expires_at=now()+interval '60 days' where id=$1",[id(400)]),{code:'42501'});
    await assert.rejects(db.query('select * from publication_republications'),{code:'42501'});
    await assert.rejects(db.query("update articulos set created_at=now()+interval '1 day' where id=$1",[id(400)]),{code:'42501'});
    await expire(400);assert.equal((await page()).total,0);assert.equal((await sales()).donationActive,0);
    await asUser(buyer);await assert.rejects(apply(400),/venci|no esta disponible/);await asUser(owner);
    for(let n=401;n<404;n++)await publish(n,false,{mode:'donacion'});
    await assert.rejects(renew(400),/máximo 3 donaciones/);
    await assert.rejects(renew(401),/vigente/);
    await reset();await publish(410);await expire(410);
    for(let n=411;n<414;n++)await publish(n);
    await assert.rejects(renew(410),/credito|crédito|cupos/i);
    await db.query("update articulos set estado='entregado',status='entregado' where id=$1",[id(411)]);
    assert.ok((await renew(410)).article.publication_expires_at);assert.equal((await sales()).balance,5);
    await db.exec('reset role;set role anon');await assert.rejects(renew(410),{code:'42501'});
  });
 } finally { await db.close(); }
});

test('seller preflight skips donations and blocks uploads when sales cannot be verified',async()=>{
  const client={rpc:async()=>{throw new Error('unexpected request');}};
  assert.equal(await checkSellerRegistration(client,'donacion',true),null);
  assert.equal(await checkSellerRegistration(client,'venta',false),null);
  assert.equal((await checkSellerRegistration(client,'venta',true)).success,false);
  assert.equal((await checkSellerRegistration({rpc:async()=>({data:{enabled:true,ready:false}})},'venta',true)).code,SELLER_REGISTRATION_REQUIRED);
  assert.equal(await checkSellerRegistration({rpc:async()=>({data:{enabled:true,ready:true}})},'venta',true),null);
});

test('publication client passes consent and stable id and never falls back to unguarded insert',async()=>{
 const client={rpc:async(name,args)=>{assert.equal(name,'publish_article_with_credit');assert.equal(args.p_request_id,'request');assert.equal(args.p_use_credit,true);return {data:{success:true,cost:1,balance:2,article:{id:'request'}}};}};
 assert.equal((await commitPublication(client,{article:{mode:'venta'},requestId:'request',useCredit:true})).cost,1);
 const faq=[{question:'¿Se puede probar?',answer:'Sí.'}];
 const rejected={rpc:async(name,args)=>{
   assert.equal(name,'publish_article_with_credit');
   assert.deepEqual(args.p_article.faq,faq);
   return {error:{code:'23514',message:'Pregunta 1: revisa el texto.'}};
 }};
 assert.equal((await commitPublication(rejected,{article:{faq},requestId:'request'})).code,'INVALID_ARTICLE_FAQ');
 const missing={rpc:async()=>({error:{code:'PGRST202'}})};
 assert.equal((await commitPublication(missing,{article:{},requestId:'x'})).success,false);
 await assert.rejects(publicationStatus(missing),/Falta habilitar/);
});

test('publication highlight selection is explicit and the quote includes both costs without extra queries',async()=>{
 const quote=publicationQuote({requiresCredit:true,balance:1},'venta',true);assert.equal(quote.total,2);assert.equal(quote.sufficient,false);assert.equal(quote.canAddFeature,false);
 assert.equal(publicationQuote({requiresCredit:true,balance:2},'venta',true).sufficient,true);
 assert.equal(publicationQuote({requiresCredit:true,balance:1},'donacion',true).total,1);
 assert.equal(publicationQuote({requiresCredit:false,balance:0},'venta',false).total,0);
 assert.equal(publicationQuote(null,'venta',true).sufficient,false);
 const calls=[];const client={rpc:async(name,args)=>{calls.push({name,args});return {data:{success:true,cost:1,article:{id:'request',is_featured:!!args.p_feature}}};}};
 assert.equal((await commitPublication(client,{article:{},requestId:'request',feature:true})).article.is_featured,true);
 assert.equal(calls.length,1);assert.equal(calls[0].args.p_feature,true);
 await commitPublication(client,{article:{},requestId:'request'});assert.ok(!('p_feature' in calls[1].args));
});

test('publication review uses configured prices and forwards the confirmed maximum', async () => {
 const status={requiresCredit:true,balance:7,publication_cost:2,feature_cost:4};
 const quote=publicationQuote(status,'venta',true);
 assert.equal(quote.total,6);
 const client={rpc:async(name,args)=>{
   assert.equal(name,'publish_article_with_credit');
   assert.equal(args.p_article.max_credit_cost,6);
   assert.equal(args.p_feature,true);
   return {data:{success:true}};
 }};
 await commitPublication(client,{article:{mode:'venta'},requestId:'request',feature:true,maxCost:quote.total});
});

test('a free multi-unit quote includes one inventory unlock and separates the highlight charge', async () => {
 const status={requiresCredit:false,balance:2,free_inventory_units:1,units_limit:5,inventory_unlock_cost:1};
 const single=publicationQuote(status,'venta',false,1);
 assert.equal(single.total,0);
 const unlock=publicationQuote(status,'venta',true,5);
 assert.equal(unlock.unlockCost,1);
 assert.equal(unlock.featureCost,1);
 assert.equal(unlock.total,2);
 assert.equal(unlock.sufficient,true);
 assert.equal(publicationQuote({...status,requiresCredit:true},'venta',true,5).unlockCost,0);
 assert.equal(publicationQuote(status,'donacion',true,5).unlockCost,0);
});
