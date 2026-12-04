-- Run only on local Supabase. Every fixture rolls back.
begin;
-- These legacy multi-unit cases exercise other rules with the former fixture allowance.
-- The production default and the new billing rules are tested in check-sale-inventory-unlock-local.sql.
update public.market_commercial_settings set free_inventory_units=5;
do $$
declare seller uuid:=gen_random_uuid(); old_user uuid; legacy_balance integer; future_user uuid:=gen_random_uuid();
 draft jsonb; result jsonb; legal jsonb;
 first uuid:=gen_random_uuid(); second uuid:=gen_random_uuid(); third uuid:=gen_random_uuid();
 fourth uuid:=gen_random_uuid(); fifth uuid:=gen_random_uuid(); replacement uuid:=gen_random_uuid();
 master uuid; staff_session uuid:=gen_random_uuid(); cfg jsonb;
begin
 select id into strict old_user from auth.users where email='cliente2@example.com'
  and raw_app_meta_data->>'local_fixture'='mibatute';
 select coalesce((select saldo from public.cupos where usuario_id=old_user),0) into legacy_balance;
 assert not exists(select 1 from public.cupos_historial where usuario_id=old_user and concepto='creditos_bienvenida');
 update auth.users set email_confirmed_at=null where id=old_user;
 update auth.users set email_confirmed_at=now() where id=old_user;
 assert coalesce((select saldo from public.cupos where usuario_id=old_user),0)=legacy_balance;
 perform set_config('request.jwt.claim.sub',old_user::text,true);
 assert (public.sale_publication_status()->>'freeLimit')::int=3;

 insert into public.legal_releases(version,enabled,published_at,documents)
 values('permanent-slots-fixture',true,now(),'{"version":"permanent-slots-fixture","operator":{"name":"Fixture","entityType":"Fixture","address":"Fixture","phone":"Fixture","email":"fixture@example.com"},"policies":{"/terminos":{},"/privacidad":{},"/pagos":{}}}');
 legal:='{"nombre":"Vendedor de prueba","legal_acceptance":{"terms_accepted":true,"privacy_accepted":true,"adult_confirmed":true,"terms_version":"permanent-slots-fixture","privacy_version":"permanent-slots-fixture"}}';
 insert into auth.users(id,email,raw_user_meta_data)
 values(seller,'slots-'||seller||'@example.com',legal);
 assert coalesce((select saldo from public.cupos where usuario_id=seller),0)=0;
 assert not exists(select 1 from public.cupos_historial where usuario_id=seller and concepto='creditos_bienvenida');

 select u.id into strict master from auth.users u join public.staff_accounts a on a.user_id=u.id
 where a.role='master' and a.active and u.raw_app_meta_data->>'local_fixture'='mibatute-master';
 perform set_config('request.jwt.claim.sub','',true);
 insert into auth.sessions(id,user_id) values(staff_session,master);
 insert into auth.mfa_factors(id,user_id,factor_type,status,secret,created_at,updated_at)
 values(gen_random_uuid(),master,'totp','verified','local-fixture',now(),now());
 insert into public.staff_sessions(session_id,user_id) values(staff_session,master);
 perform set_config('request.jwt.claim.sub',master::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',master,'aal','aal2','session_id',staff_session)::text,true);
 cfg:=public.market_commercial_config()||'{"welcome_credit_amount":4}';
 assert (public.staff_set_commercial_config(cfg)->>'welcome_credit_amount')::int=4;
 assert exists(select 1 from public.staff_audit where actor_id=master and action='settings.commercial' and changes->'current'=cfg);
 perform set_config('request.jwt.claims','{}',true);
 perform set_config('request.jwt.claim.sub','',true);
 insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data)
 values(future_user,'slots-'||future_user||'@example.com',now(),legal);
 assert (select saldo from public.cupos where usuario_id=future_user)=4;

 update auth.users set email_confirmed_at=now() where id=seller;
 assert (select saldo from public.cupos where usuario_id=seller)=2;
 update auth.users set email_confirmed_at=now()-interval '1 minute',email='updated-'||seller||'@example.com' where id=seller;
 update auth.users set email_confirmed_at=null where id=seller;
 update auth.users set email_confirmed_at=now() where id=seller;
 assert (select saldo from public.cupos where usuario_id=seller)=2;
 assert (select count(*) from public.cupos_historial where usuario_id=seller and concepto='creditos_bienvenida' and cantidad=2)=1;

 perform set_config('request.jwt.claim.sub',seller::text,true);
 insert into public.seller_registrations(user_id,legal_name,document_type,document_number,notification_address,phone,consent_version)
 values(seller,'Vendedor de prueba','CC','PRUEBA-SLOTS','Dirección de prueba','3001234567','seller-2026-11-10.1');
 draft:='{"mode":"venta","title":"Control de Xbox","description":"Control físico en buen estado.","city":"Bogotá","locality":"Chapinero","price":50000,"location_reference":"Cerca al parque","imagenes":["https://example.com/slots.jpg"],"estado_producto":8,"category":"Videojuegos y consolas","subcategory":"Controles y periféricos de consolas","inventory_added":5,"max_credit_cost":1}';
 assert (public.publish_article_with_credit(draft,first,false)->>'cost')::int=0;
 assert (public.publish_article_with_credit(draft,second,false)->>'cost')::int=0;
 assert (public.publish_article_with_credit(draft,third,false)->>'cost')::int=0;
 update public.articulos set estado='pausado',status='pausado' where id=first;
 assert (public.sale_publication_status()->>'freeUsed')::int=3;
 assert public.publish_article_with_credit(draft,fourth,false)->>'code'='PUBLICATION_CREDIT_REQUIRED';
 assert (public.publish_article_with_credit(draft,fourth,true)->>'cost')::int=1;
 assert (public.publish_article_with_credit(draft,fifth,true)->>'cost')::int=1;
 assert (public.publish_article_with_credit(draft,fifth,true)->>'alreadyExists')::boolean;
 assert (public.sale_publication_status()->>'paidPublications')::int=2;
 assert (select saldo from public.cupos where usuario_id=seller)=0;

 perform public.sale_inventory_manage(second,'external_sale',5);
 assert (public.sale_publication_status()->>'freeRemaining')::int=1;
 assert (public.renew_sale_article(second,5,1,false)->>'cost')::int=0;
 assert (public.renew_sale_article(second,5,1,true,0)->>'cost')::int=0;
 delete from public.articulos where id=third;
 assert (public.sale_publication_status()->>'freeRemaining')::int=1;
 perform public.sale_inventory_manage(fourth,'external_sale',5);
 assert (public.renew_sale_article(fourth,5,1,false)->>'cost')::int=1;
 assert public.renew_sale_article(fourth,5,1,true,1)->>'code'='INSUFFICIENT_CREDITS';
 assert (public.publish_article_with_credit(draft,replacement,true)->>'cost')::int=0;

 perform set_config('request.jwt.claim.sub',future_user::text,true);
 insert into public.seller_registrations(user_id,legal_name,document_type,document_number,notification_address,phone,consent_version)
 values(future_user,'Vendedor de prueba','CC','PRUEBA-SLOTS-2','Dirección de prueba','3001234567','seller-2026-11-10.1');
 result:=public.publish_article_with_credit(draft,gen_random_uuid(),false,true);
 assert (result->>'publicationCost')::int=0 and (result->>'featureCost')::int=1;
 assert (result->>'balance')::int=3;
 assert (public.publish_article_with_credit(draft,gen_random_uuid(),false)->>'cost')::int=0;
 assert (public.publish_article_with_credit(draft,gen_random_uuid(),false)->>'cost')::int=0;
 fourth:=gen_random_uuid();
 assert (public.publish_article_with_credit(draft,fourth,true)->>'cost')::int=1;
 perform public.sale_inventory_manage(fourth,'external_sale',5);
 assert (public.renew_sale_article(fourth,5,1,true,1)->>'cost')::int=1;
 assert (select saldo from public.cupos where usuario_id=future_user)=1;
 assert not has_function_privilege('authenticated','public.sale_slot_counts(uuid,uuid)','execute');
 assert not has_table_privilege('authenticated','public.sale_welcome_entitlements','UPDATE');
end;
$$;
rollback;
