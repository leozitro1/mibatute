begin;
-- These legacy multi-unit cases exercise other rules with the former fixture allowance.
-- The production default and the new billing rules are tested in check-sale-inventory-unlock-local.sql.
update public.market_commercial_settings set free_inventory_units=5;
set local client_min_messages=warning;
do $$
declare seller uuid; buyer uuid; outsider uuid; item uuid:=gen_random_uuid(); chat uuid;
 draft jsonb; state jsonb; before_state jsonb;
begin
 select id into strict seller from auth.users where email='aspirante1@example.com'
  and raw_app_meta_data->>'local_fixture'='mibatute-applicants';
 select id into strict buyer from auth.users where email='cliente2@example.com'
  and raw_app_meta_data->>'local_fixture'='mibatute';
 select id into strict outsider from auth.users where email='cliente3@example.com'
  and raw_app_meta_data->>'local_fixture'='mibatute';
 insert into public.seller_registrations(user_id,legal_name,document_type,document_number,notification_address,phone,consent_version)
 values(seller,'Vendedor de prueba','CC','PRIVACIDAD-8C','Dirección de prueba','3001234567','seller-2026-11-10.1') on conflict(user_id) do nothing;
 insert into public.cupos(usuario_id,saldo) values(seller,2) on conflict(usuario_id) do update set saldo=2;
 draft:=jsonb_build_object('mode','venta','title','Control de Xbox inventario local','description','Control en buen estado.',
  'city','Bogotá','locality','Chapinero','price',50000,'location_reference','Referencia sintética privada',
  'imagenes',jsonb_build_array('https://example.com/stage8c.jpg'),'estado_producto',8,
  'category','Videojuegos y consolas','subcategory','Controles y periféricos de consolas','inventory_added',3);
 perform set_config('request.jwt.claim.sub',seller::text,true);
 assert (public.publish_article_with_credit(draft,item,true)->>'success')::boolean;
 perform set_config('request.jwt.claim.sub',buyer::text,true);
 chat:=(public.contact_sale_seller(item,1)->>'id')::uuid;
 perform set_config('request.jwt.claim.sub',seller::text,true);
 assert (public.sale_inventory_reservation(chat,'reserve',1)->>'available')::int=2;
 update public.sale_reservations set expires_at=now()-interval '1 minute' where chat_id=chat and ended_at is null;
 before_state:=public.sale_inventory_status(chat);
 state:=public.sale_inventory_reservation(chat,'status');
 assert state->'reservation'->>'active'='false','Una reserva vencida se muestra activa';
 assert state=before_state,'La lectura anterior no delega a estado';
 assert exists(select 1 from public.sale_reservations where chat_id=chat and ended_at is null),'Una lectura modificó una reserva vencida';
 assert not (state->'reservation' ?| array['buyer_id','seller_id','cancel_reason','payment_declared_at']);
 assert not (pg_get_functiondef('public.sale_inventory_status(uuid)'::regprocedure) ~* 'for update|expire_sale_inventory_reservations');
 assert not has_function_privilege('anon','public.sale_inventory_status(uuid)','execute');
 perform set_config('request.jwt.claim.sub',outsider::text,true);
 begin
  perform public.sale_inventory_status(chat);
  raise exception 'Un tercero pudo consultar inventario del chat';
 exception when insufficient_privilege then null;end;
 execute 'set local role anon';
 state:=public.seo_article(item);
 assert state->'card'->>'inventory_available'='2';
 assert not (state->'card' ?| array['location_reference','buyer_id','ganador_id']);
 execute 'reset role';
 perform set_config('request.jwt.claim.sub','',true);
 perform public.expire_sale_inventory_reservations(item);
 perform set_config('request.jwt.claim.sub',seller::text,true);
 assert public.sale_inventory_status(chat)->>'available'='3';
 raise notice 'Lectura sin mutaciones, autorización, expiración y proyección pública verificadas.';
end;
$$;
rollback;
