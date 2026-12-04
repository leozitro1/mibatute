begin;
-- These legacy multi-unit cases exercise other rules with the former fixture allowance.
-- The production default and the new billing rules are tested in check-sale-inventory-unlock-local.sql.
update public.market_commercial_settings set free_inventory_units=5;
set local client_min_messages=warning;
do $$
declare seller uuid; buyer uuid; outsider uuid; admin uuid; master uuid; sid uuid;
 direct_chat uuid; sale uuid:=gen_random_uuid(); gift uuid:=gen_random_uuid(); photo uuid:=gen_random_uuid();
 draft jsonb; ctx jsonb; actor uuid; payload jsonb;
begin
 select id into strict seller from auth.users where email='aspirante1@example.com' and raw_app_meta_data->>'local_fixture'='mibatute-applicants';
 select id into strict buyer from auth.users where email='cliente2@example.com' and raw_app_meta_data->>'local_fixture'='mibatute';
 select id into strict outsider from auth.users where email='cliente3@example.com' and raw_app_meta_data->>'local_fixture'='mibatute';
 select id into strict admin from auth.users where email='cliente4@example.com' and raw_app_meta_data->>'local_fixture'='mibatute';
 select u.id into strict master from auth.users u join public.staff_accounts s on s.user_id=u.id
 where s.role='master' and s.active and u.raw_app_meta_data->>'local_fixture'='mibatute-master';
 insert into public.seller_registrations(user_id,legal_name,document_type,document_number,notification_address,phone,consent_version)
 values(seller,'Vendedor de prueba','CC','PRIVACIDAD-8B','Dirección de prueba','3001234567','seller-2026-11-10.1') on conflict(user_id) do nothing;
 insert into public.cupos(usuario_id,saldo) values(seller,5) on conflict(usuario_id) do update set saldo=5;
 draft:=jsonb_build_object('mode','venta','title','Control de Xbox privacidad prueba','description','Control en buen estado.',
 'city','Bogotá','locality','Chapinero','price',50000,'location_reference','Referencia sintética privada',
 'imagenes',jsonb_build_array('https://example.com/shadow.jpg'),'estado_producto',8,
 'category','Videojuegos y consolas','subcategory','Controles y periféricos de consolas','inventory_added',2);
 perform set_config('request.jwt.claim.sub',seller::text,true);
 assert (public.publish_article_with_credit(draft,sale,true)->>'success')::boolean;
 assert (public.publish_article_with_credit(draft||'{"mode":"donacion","price":0}',gift,false)->>'success')::boolean;
 execute 'set local role authenticated';
 insert into public.articulo_imagenes(id,articulo_id,owner_id,url,path,file_id,position)
 values(photo,sale,seller,'https://example.com/shadow.jpg','/fixture/image','synthetic-file',0);
 assert (select item->>'file_id' from public.my_article_image_files(sale) item)='synthetic-file';
 update public.articulo_imagenes set position=1 where id=photo;
 update public.articulos set description='Control físico en buen estado.' where id=sale;
 assert exists(select 1 from public.articulos where id=sale and description='Control físico en buen estado.');
 execute 'reset role';
 perform set_config('request.jwt.claim.sub','',true);
 execute 'set local role anon';
 assert exists(select 1 from public.articulos where id=sale);
 assert exists(select 1 from public.articulo_imagenes where id=photo);
 assert not has_column_privilege(current_user,'public.articulos','location_reference','SELECT');
 assert not has_column_privilege(current_user,'public.articulos','buyer_id','SELECT');
 assert not has_column_privilege(current_user,'public.articulo_imagenes','file_id','SELECT');
 assert not has_function_privilege(current_user,'public.article_context(uuid)','EXECUTE');
 assert not (public.seo_article(sale) ?| array['location_reference','buyer_id','winner_id']);
 execute 'reset role';

 perform set_config('request.jwt.claim.sub',outsider::text,true);
 execute 'set local role authenticated';
 assert not exists(select 1 from public.article_context(sale));
 assert not exists(select 1 from public.my_article_image_files(sale));
 begin
  insert into public.articulo_imagenes(articulo_id,owner_id,url,path,position)
  values(sale,outsider,'https://example.com/foreign.jpg','/fixture/foreign',1);
  raise exception 'Un tercero pudo anexar una fotografía';
 exception when insufficient_privilege then null;end;
 execute 'reset role';
 perform public.contact_sale_seller(sale,1);

 perform set_config('request.jwt.claim.sub',buyer::text,true);
 direct_chat:=(public.contact_sale_seller(sale,1)->>'id')::uuid;
 assert (public.apply_for_donation(gift,'Me interesa para mi consola.',false)->>'success')::boolean;
 perform set_config('request.jwt.claim.sub',seller::text,true);
 update public.articulos set status='reservado',estado='reservado',ganador_id=buyer where id=gift;
 perform public.sale_inventory_reservation(direct_chat,'reserve',1);
 perform set_config('request.jwt.claim.sub',buyer::text,true);
 assert (select item->>'location_reference' from public.article_context(sale) item)='Referencia sintética privada';
 perform set_config('request.jwt.claim.sub',seller::text,true);
 perform public.sale_inventory_reservation(direct_chat,'cancel');
 -- Simulate an assigned legacy purchase independently of the modern stock reservations.
 alter table public.articulos disable trigger user;
 update public.articulos set buyer_id=buyer where id=sale;
 alter table public.articulos enable trigger user;

 perform set_config('request.jwt.claim.sub',outsider::text,true);
 ctx:=(select item from public.article_context(sale) item);
 assert ctx is not null and not (ctx ?| array['location_reference','buyer_id','ganador_id']),'El chat ajeno al comprador filtró sus datos';
 payload:=(select item from public.notification_chat_context((select id from public.chats where articulo_id=sale and buyer_id=outsider)) item);
 assert payload->>'buyer_id' is null,'Una notificación filtró el comprador asignado a otra conversación';

 perform set_config('request.jwt.claim.sub',buyer::text,true);
 ctx:=(select item from public.article_context(sale) item);
 assert ctx->>'buyer_id'=buyer::text and ctx->>'location_reference'='Referencia sintética privada';
 assert not ((ctx->'articulo_imagenes'->0) ? 'file_id');
 assert exists(select 1 from public.my_market_purchases() item where item->>'id'=sale::text);
 assert (select item->>'ganador_id' from public.article_context(gift) item)=buyer::text;

 alter table public.articulos disable trigger user;
 update public.articulos set status='pausado',estado='pausado' where id=sale;
 alter table public.articulos enable trigger user;
 perform set_config('request.jwt.claim.sub','',true);
 execute 'set local role anon';
 assert not exists(select 1 from public.articulos where id=sale);
 assert not exists(select 1 from public.articulo_imagenes where id=photo);
 execute 'reset role';
 update public.usuarios set ban_until=now()+interval '1 day' where id=seller;
 assert public.seo_article(gift) is null,'Suspensión no ocultó la donación';
 alter table public.articulos disable trigger user;
 update public.articulos set status='en_revision',estado='en_revision' where id=sale;
 alter table public.articulos enable trigger user;

 insert into public.staff_accounts(user_id,role,permissions) values(admin,'admin',array['moderation'])
 on conflict(user_id) do update set role='admin',permissions=array['moderation'];
 foreach actor in array array[admin,master] loop
  perform set_config('request.jwt.claim.sub',actor::text,true);
  perform set_config('request.jwt.claims','{}',true);
  assert not exists(select 1 from public.article_context(sale)),'Personal sin MFA leyó una ficha privada';
  sid:=gen_random_uuid();
  insert into auth.sessions(id,user_id) values(sid,actor);
  insert into auth.mfa_factors(id,user_id,factor_type,status,secret,created_at,updated_at)
  values(gen_random_uuid(),actor,'totp','verified','local-fixture',now(),now());
  insert into public.staff_sessions(session_id,user_id) values(sid,actor);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',actor,'aal','aal2','session_id',sid)::text,true);
  assert exists(select 1 from public.article_context(sale)),'Moderación autorizada no puede auditar';
 end loop;
 perform set_config('request.jwt.claims','{}',true);
 perform set_config('request.jwt.claim.sub','',true);
 assert public.seo_article(sale) is null,'Moderación filtró SEO';
 delete from public.articulo_imagenes where id=photo;
 delete from public.chats where articulo_id=sale;
 delete from public.articulos where id=sale;
 assert public.seo_article(sale) is null;
 raise notice 'Permisos, fotos, actores, sanción, moderación y retiro verificados.';
end;
$$;
rollback;
