-- Only in supabase_db_mibatute, after the 18 migration.
begin;
set local plpgsql.check_asserts=on;
set local client_min_messages=warning;
update market_commercial_settings set free_inventory_units=3;
do $test$
declare seller uuid;buyer uuid;admin uuid;sid uuid:=gen_random_uuid();sale uuid:=gen_random_uuid();gift uuid:=gen_random_uuid();
 draft jsonb;ctx jsonb;before_counts jsonb; bad text:='Escríbeme al 311#123#4567'; picked uuid:=gen_random_uuid();
begin
 select id into strict seller from auth.users where email='aspirante1@example.com' and raw_app_meta_data->>'local_fixture'='mibatute-applicants';
 select id into strict buyer from auth.users where email='cliente2@example.com' and raw_app_meta_data->>'local_fixture'='mibatute';
 select id into strict admin from auth.users where email='cliente4@example.com' and raw_app_meta_data->>'local_fixture'='mibatute';
 insert into public.seller_registrations(user_id,legal_name,document_type,document_number,notification_address,phone,consent_version)
 values(seller,'Vendedor de prueba','CC','PRUEBA-18','Dirección de prueba','3001234567','seller-2026-11-10.1') on conflict(user_id) do nothing;
 insert into public.cupos(usuario_id,saldo) values(seller,5) on conflict(usuario_id) do update set saldo=5;
 perform set_config('request.jwt.claim.sub',seller::text,true);
 draft:=jsonb_build_object('mode','venta','title','Control de Xbox prueba','description','Control en buen estado.',
 'city','Bogotá','locality','Chapinero','price',50000,'location_reference','Cerca al parque',
 'imagenes',jsonb_build_array('https://example.com/control.jpg'),'estado_producto',8,
 'category','Videojuegos y consolas','subcategory','Controles y periféricos de consolas','inventory_added',1);
 assert (public.publish_article_with_credit(draft||'{"offer":{"days":7,"rate":5}}',sale,false)->>'success')::boolean;
 assert exists(select from sale_offers where article=sale);
 for d in 1..3 loop
  for i in 1..4 loop
   perform schedule_offer(sale,50000,(array[7,14,30])[d],5*i);
   assert exists(select from sale_offers where article=sale and amount=50000-2500*i and due-started=make_interval(hours=>days*24));
  end loop;
 end loop;
 perform schedule_offer(sale,50000,null,null);
 assert not exists(select from sale_offers where article=sale);
 perform schedule_offer(sale,50000,7,10);
 update articulos set price=51000 where id=sale;
 assert not exists(select from sale_offers where article=sale);
 perform schedule_offer(sale,51000,7,10);
 perform set_config('request.jwt.claim.sub',buyer::text,true);
 assert (select sale_offer(a) is null from articulos a where id=sale);
 begin perform schedule_offer(sale,51000,7,5);raise exception 'Acceso indebido';
 exception when others then if sqlerrm not like 'Verifica%' then raise;end if;end;
 update articulos set status='pausado',estado='pausado' where id=sale;
 update sale_offers set due=statement_timestamp() where article=sale;
 assert not exists(select from current_sale_offers where article=sale);
 perform prepare_offer_mail();
 assert not exists(select from email_outbox where event_key like 'sale-offer:'||sale||'%');
 update articulos set status='disponible',estado='disponible' where id=sale;
 assert (select price=45900 from seo_public_articles where id=sale),'SEO';
 assert (seo_article(sale)->>'price')::numeric=45900,'Precio SSR';
 begin perform offer_settings(offer_settings());raise exception 'Usuario pudo configurar ofertas';
 exception when insufficient_privilege then null;end;
 update market_commercial_settings set offer_options=offer_options||'{"enabled":false}';
 assert (select amount=45900 from current_sale_offers where article=sale);
 update market_commercial_settings set offer_options=offer_options||'{"enabled":true}';
 assert (select sale_offer(a)->>'amount'='45900' and not sale_offer(a)?'due' from articulos a where id=sale),'Tarjeta';

 assert (home_article_page('{"offers":true,"city":"Bogotá","locality":"Chapinero","search":"control","maxPrice":46000,"sort":"price-asc"}',1)->'ids')?sale::text,'Filtro';
 update email_controls set enabled=true,events=events||'{"published":true}' where id;
 perform prepare_offer_mail();perform prepare_offer_mail();
 assert (select count(*) from email_outbox where event_key like 'sale-offer:'||sale||'%')=1;
 -- Isolate the local outbox inside this rollback-only fixture.
 update email_outbox set state='skipped' where state in ('processing','pending') and event_key not like 'sale-offer:'||sale||'%';
 update email_outbox set attempted_at=null where attempted_at is not null;
 update email_controls set daily_limit=1 where id;
 ctx:=email_claim();
 assert ctx->'offer'->>'id'=sale::text,'Correo sin contexto';
 assert ctx->'offer'->>'amount'='45900';
 update email_outbox set state='sent' where id=(ctx->>'id')::uuid;
 perform queue_market_email(seller,'published','test-limit-'||sale,'Prueba','Prueba');
 assert email_claim() is null,'Límite de envío';
 ctx:=request_sale_purchase(sale,1,45900,'Puedo recoger hoy');
 assert (market_private_article(sale)->>'price')::numeric=45900,'Ficha';
 assert (select purchase_request->>'price'='45900' from chats where id=(ctx->>'id')::uuid);
 perform set_config('request.jwt.claim.sub',seller::text,true);
 ctx:=resolve_purchase_request((ctx->>'id')::uuid,'accept',(select (purchase_request->>'id')::uuid from chats where id=(ctx->>'id')::uuid),45900,1,1);
 assert (ctx->>'accepted')::boolean;
 assert (publish_article_with_credit(draft||'{"inventory_added":3}',picked,true)->>'success')::boolean;
 perform schedule_offer(picked,50000,7,20);
 perform sale_inventory_manage(picked,'external_sale',1,false);
 assert (select inventory_available=2 from articulos where id=picked);
 update sale_offers set due=statement_timestamp() where article=picked;
 assert (select price=40000 from seo_public_articles where id=picked);
 update articulos set price=52000 where id=picked;
 assert (select retired from sale_offers where article=picked);
 begin ctx:=schedule_offer(picked,52000,0,5);
 assert (ctx->>'active')::boolean and (ctx->>'amount')::numeric=49400;raise exception 'Segundo descuento';
 exception when others then if sqlerrm not like 'Este ciclo%' then raise;end if;end;
 perform sale_inventory_manage(picked,'external_sale',2,false);
 ctx:=renew_sale_article(picked,1,1,true,5,true);
 assert not exists(select from sale_offers where article=picked),'Renovación';
 ctx:=schedule_offer(picked,52000,0,5);
 assert (ctx->>'active')::boolean and (ctx->>'amount')::numeric=49400;
 perform sale_inventory_manage(picked,'external_sale',1,false);
 assert (select retired from sale_offers where article=picked),'Agotada';
 assert (publish_article_with_credit(draft,gift,true)->>'success')::boolean;
 perform schedule_offer(gift,50000,7,10);
 perform set_config('request.jwt.claim.sub',buyer::text,true);
 ctx:=request_sale_purchase(gift,1,50000,'Puedo recoger mañana');
 update sale_offers set due=statement_timestamp() where article=gift;
 perform set_config('request.jwt.claim.sub',seller::text,true);
 assert (select purchase_request->>'price'='50000' from chats where id=(ctx->>'id')::uuid);
 ctx:=resolve_purchase_request((ctx->>'id')::uuid,'accept',(select (purchase_request->>'id')::uuid from chats where id=(ctx->>'id')::uuid),50000,1,1);
 assert (ctx->>'accepted')::boolean;
 -- Immediate offers use the same transaction and consume the cycle once.
 assert (offer_settings()->'days') @> '[0]';
 gift:=gen_random_uuid();
 assert (publish_article_with_credit(draft||'{"offer":{"days":0,"rate":15}}',gift,true)->>'success')::boolean;
 assert (select due=started from sale_offers where article=gift);
 perform set_config('test.offer_id',gift::text,true);
 begin perform schedule_offer(gift,50000,0,10);raise exception 'Segundo descuento inmediato';
 exception when others then if sqlerrm not like 'Este ciclo%' then raise;end if;end;
end $test$;
-- A fresh statement models the next catalogue request after the write.
do $read$
declare gift uuid:=current_setting('test.offer_id')::uuid;
begin
 assert (select amount=42500 from current_sale_offers where article=gift);
 assert (seo_article(gift)->>'price')::numeric=42500;
 assert (home_article_page('{"offers":true,"city":"Bogotá","search":"control"}',1)->'ids')?gift::text;
end $read$;
set local role anon;
do $public$
declare gift uuid:=current_setting('test.offer_id')::uuid;
begin
 assert (select original=50000 and amount=42500 and rate=15 from public.sale_offers where article=gift);
 assert not has_column_privilege('anon','public.sale_offers','due','select');
end $public$;
reset role;
do $extra$
declare
  gift uuid:=current_setting('test.offer_id')::uuid;
  viewer uuid; master uuid; sid uuid:=gen_random_uuid(); cfg jsonb; result jsonb;
begin
 select id into strict viewer from auth.users where email='cliente2@example.com' and raw_app_meta_data->>'local_fixture'='mibatute';
 perform set_config('request.jwt.claim.sub',viewer::text,true);
 execute 'set local role authenticated';
 insert into public.article_favorites(user_id,article_id) values(viewer,gift);
 select item into result from public.my_article_favorites() item where item->>'id'=gift::text;
 assert (result->>'price')::numeric=42500,'Favoritos fuera de página';
 execute 'reset role';
 select u.id into strict master from auth.users u join public.staff_accounts s on s.user_id=u.id
 where s.role='master' and s.active and u.raw_app_meta_data->>'local_fixture'='mibatute-master';
 perform set_config('request.jwt.claim.sub',master::text,true);
 insert into auth.sessions(id,user_id) values(sid,master);
 insert into auth.mfa_factors(id,user_id,factor_type,status,secret,created_at,updated_at)
 values(gen_random_uuid(),master,'totp','verified','local-fixture',now(),now());
 insert into public.staff_sessions(session_id,user_id) values(sid,master);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',master,'aal','aal2','session_id',sid)::text,true);
 execute 'set local role authenticated';
 cfg:=public.offer_settings();
 result:=public.offer_settings(cfg||'{"days":[7,14],"rates":[10,15],"filter":false,"email":false,"enabled":false}');
 assert not (result->>'filter')::boolean and result->'days'='[7,14]' and result->'rates'='[10,15]';
 assert (public.home_article_page('{"offers":true}',1)->>'total')::int=0;
 assert (public.seo_article(gift)->>'price')::numeric=42500;
 perform public.offer_settings(cfg);
 execute 'reset role';
 assert exists(select from public.staff_audit where actor_id=master and action='settings.offers');
 perform set_config('request.jwt.claims','{}',true);
 perform set_config('request.jwt.claim.sub','',true);
end $extra$;
-- Simulate the passage of time in this rollback-only fixture. Read using the normal expiry logic.
alter table public.articulos disable trigger aaa_publication_lifetime;
update public.articulos set publication_expires_at=transaction_timestamp()-interval '1 second'
 where id=current_setting('test.offer_id')::uuid;
alter table public.articulos enable trigger aaa_publication_lifetime;
do $expiry$
declare gift uuid:=current_setting('test.offer_id')::uuid;
begin
 assert not exists(select from public.current_sale_offers where article=gift);
 assert not (public.home_article_page('{"offers":true,"city":"Bogotá","search":"control"}',1)->'ids')?gift::text;
 assert public.seo_article(gift)->>'availability'='vencida';
 perform public.prepare_offer_mail();
 assert not exists(select from public.email_outbox where event_key like 'sale-offer:'||gift||'%');
end $expiry$;
select 'OK 18';
rollback;
