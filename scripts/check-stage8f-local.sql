begin;
-- These legacy multi-unit cases exercise other rules with the former fixture allowance.
-- The production default and the new billing rules are tested in check-sale-inventory-unlock-local.sql.
update public.market_commercial_settings set free_inventory_units=5;
do $$
declare seller uuid:=gen_random_uuid(); buyer uuid:=gen_random_uuid(); buyer2 uuid:=gen_random_uuid();
 article uuid:=gen_random_uuid(); draft jsonb; c1 uuid; c2 uuid; req uuid; other_req uuid; second_article uuid:=gen_random_uuid(); expiring_article uuid;
 reservation_id uuid; attempt integer; purchase_chat uuid; requested_at timestamptz; expired_at timestamptz:=now()-interval '1 second'; filters jsonb;
begin
 insert into public.legal_releases(version,enabled,published_at,documents)
 values('stage8fb-fixture',true,now(),'{"version":"stage8fb-fixture","operator":{"name":"Fixture","entityType":"Fixture","address":"Fixture","phone":"Fixture","email":"fixture@example.com"},"policies":{"/terminos":{},"/privacidad":{},"/pagos":{}}}');
 insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data)
 values(seller,'stage6a-'||seller::text||'@example.com',now(),'{"nombre":"Vendedor de prueba","legal_acceptance":{"terms_accepted":true,"privacy_accepted":true,"adult_confirmed":true,"terms_version":"stage8fb-fixture","privacy_version":"stage8fb-fixture"}}');
 insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data)
 select id,'stage8fb-'||id||'@example.com',now(),'{"nombre":"Comprador prueba","legal_acceptance":{"terms_accepted":true,"privacy_accepted":true,"adult_confirmed":true,"terms_version":"stage8fb-fixture","privacy_version":"stage8fb-fixture"}}'
 from unnest(array[buyer,buyer2]) id;
 insert into public.usuarios(id,nombre) values(seller,'Vendedor de prueba') on conflict(id) do nothing;
 insert into public.seller_registrations(user_id,legal_name,document_type,document_number,notification_address,phone,consent_version)
 values(seller,'Vendedor de prueba','CC','PRUEBA-2026','Dirección de prueba','3001234567','seller-2026-11-10.1');
 insert into public.cupos(usuario_id,saldo) values(seller,0),(buyer,0),(buyer2,0)
 on conflict(usuario_id) do update set saldo=excluded.saldo;
 draft:=jsonb_build_object('mode','venta','title','Control de Xbox etapa seis','description','Control físico en buen estado.',
  'city','Bogotá','locality','Chapinero','price',50000,'location_reference','Cerca al parque principal',
  'imagenes',jsonb_build_array('https://example.com/stage6a.jpg'),'estado_producto',8,
  'category','Videojuegos y consolas','subcategory','Controles y periféricos de consolas','inventory_added',1);

 perform set_config('request.jwt.claim.sub',seller::text,true);
 perform public.publish_article_with_credit(draft,article,false);
 perform set_config('request.jwt.claim.sub',buyer::text,true);
 begin
   perform public.request_sale_purchase(article,0,50000);
   raise exception 'Se aceptó una cantidad inválida';
 exception when raise_exception then
   if sqlerrm not like 'Escoge una cantidad disponible%' then raise;end if;
 end;
 begin
   perform public.request_sale_purchase(article,1,1);
   raise exception 'Se aceptó un precio distinto del publicado';
 exception when raise_exception then
   if sqlerrm not like 'El precio cambió%' then raise;end if;
 end;
 requested_at:=clock_timestamp();
 c1:=(public.request_sale_purchase(article,1,50000)->>'id')::uuid;
 assert (select (purchase_request->>'expires_at')::timestamptz between requested_at+interval '36 hours'
  and clock_timestamp()+interval '36 hours' from public.chats where id=c1);
 begin
   insert into public.chat_messages(chat_id,sender_id,body) values(c1,buyer,'Mensaje de prueba antes de la aceptación.');
   raise exception 'El chat admitió un mensaje antes de aceptar';
 exception when insufficient_privilege then null;end;
 assert (public.request_sale_purchase(article,1,50000)->>'alreadyPending')::boolean;
 select (purchase_request->>'id')::uuid into req from public.chats where id=c1;
 begin
   perform public.resolve_purchase_request(c1,'accept',req,50000,1,1);
   raise exception 'El comprador pudo aceptar';
 exception when insufficient_privilege then null; end;
 begin
   perform public.resolve_purchase_request(c1,null,req,50000,1,1);
   raise exception 'Una acción nula pudo aceptar';
 exception when insufficient_privilege then null; end;
 perform set_config('request.jwt.claim.sub',buyer2::text,true);
 c2:=(public.request_sale_purchase(article,1,50000)->>'id')::uuid;
 assert (select inventory_available from public.articulos where id=article)=1;
 assert (select saldo from public.cupos where usuario_id=buyer)=0;
 perform set_config('request.jwt.claim.sub',seller::text,true);
 assert (public.resolve_purchase_request(c1,'accept',req,50000,1,2)->>'conditionsChanged')::boolean;
 assert (public.resolve_purchase_request(c1,'accept',req,50000,1,1)->>'accepted')::boolean;
 assert (public.resolve_purchase_request(c1,'accept',req,50000,1,1)->>'accepted')::boolean;
 assert (select purchase_request->>'outcome' from public.chats where id=c2)='unavailable';
 assert (select count(*) from public.sale_reservations where chat_id=c1 and committed and expires_at is null)=1;
 assert (select count(*) from public.activity_notifications
  where chat_id=c1 and recipient_id=buyer and title='Compra aceptada')=1;
 assert (select saldo from public.cupos where usuario_id=seller)=0;
 assert (select availability from public.seo_public_articles where id=article)='reservada';
 assert (public.market_private_article(article)->>'purchase_cycle_closed')::boolean;
 begin
   perform public.sale_inventory_manage(article,'add',1,false);
   raise exception 'El ciclo agotado permitió agregar unidades';
 exception when raise_exception then
   if sqlerrm not like '%ciclo finalizó%' then raise;end if;
 end;
 perform public.sale_inventory_reservation(c1,'cancel');
 assert (select inventory_available=0 and inventory_reserved=0 and inventory_withdrawn=1 from public.articulos where id=article);
 assert (select status from public.chats where id=c1)='closed';
 assert (public.seo_article(article)->>'availability')='agotada';
 assert not ((public.home_article_page('{"city":"Bogotá","search":"Control de Xbox etapa seis"}',1)->'ids') ? article::text);
 assert (select count(*) from public.activity_notifications where articulo_id=article and type='purchase_request')=4;
 assert public.renew_sale_article(article,1,1,false)->>'code'='CONFIRM_RENEWAL';
 perform public.renew_sale_article(article,1,1,true,1);
 assert (select inventory_cycle=2 and inventory_available=1 from public.articulos where id=article);
 perform public.publish_article_with_credit(draft||'{"title":"Control de Xbox para negociación abierta"}'::jsonb,second_article,false);
 perform set_config('request.jwt.claim.sub',buyer::text,true);
 c1:=(public.request_sale_purchase(second_article,1,50000)->>'id')::uuid;
 select (purchase_request->>'id')::uuid into req from public.chats where id=c1;
 assert (public.resolve_purchase_request(c1,'cancel',req)->>'closed')::boolean;
 assert (select purchase_request->>'outcome' from public.chats where id=c1)='canceled';
 perform set_config('request.jwt.claim.sub',seller::text,true);
 assert not exists(select 1 from jsonb_array_elements(public.profile_seller_sales(true,'all',1,null,second_article)->'rows') item where item->>'id'=req::text);
 assert not exists(select 1 from jsonb_array_elements(public.profile_seller_sales('all',1,null,second_article)->'rows') item where item->>'id'=req::text);
 assert not public.profile_sale_can_archive(req);
 perform set_config('request.jwt.claim.sub',buyer::text,true);
 assert (select request_count from public.purchase_request_limits where article_id=second_article and buyer_id=buyer)=1;
 update public.purchase_request_limits set withdrawn_at=clock_timestamp()-interval '23 hours' where article_id=second_article and buyer_id=buyer;
 begin
  perform public.request_sale_purchase(second_article,1,50000,'Puedo recogerlo hoy.');
  raise exception 'Se aceptó una nueva solicitud antes de 24 horas';
 exception when raise_exception then
  if sqlerrm not like 'Debes esperar 24 horas%' then raise;end if;
 end;
 update public.purchase_request_limits set withdrawn_at=clock_timestamp()-interval '24 hours' where article_id=second_article and buyer_id=buyer;
 assert (public.request_sale_purchase(second_article,1,50000)->>'id')::uuid=c1;
 assert (public.request_sale_purchase(second_article,1,50000)->>'alreadyPending')::boolean;
 assert (select request_count from public.purchase_request_limits where article_id=second_article and buyer_id=buyer)=2;
 select (purchase_request->>'id')::uuid into other_req from public.chats where id=c1;
 assert req<>other_req;
 insert into public.sale_contact_permits values(second_article,buyer,txid_current());
 update public.chats set purchase_request=purchase_request||jsonb_build_object('expires_at',clock_timestamp()-interval '1 second') where id=c1;
 delete from public.sale_contact_permits where article_id=second_article and buyer_id=buyer;
 perform set_config('request.jwt.claim.sub',seller::text,true);
 assert (public.resolve_purchase_request(c1,'accept',other_req,50000,1,1)->>'expired')::boolean;
 perform public.expire_purchase_requests();
 perform public.expire_purchase_requests();
 assert (select count(*) from public.activity_notifications where articulo_id=second_article and title='Solicitud sin respuesta')=1;
 perform set_config('request.jwt.claim.sub',buyer::text,true);
 begin
  perform public.request_sale_purchase(second_article,1,50000,'');
  raise exception 'Se aceptó una tercera solicitud';
 exception when raise_exception then
  if sqlerrm not like 'Ya realizaste el máximo de dos solicitudes%' then raise;end if;
 end;
 assert (select request_count from public.purchase_request_limits where article_id=second_article and buyer_id=buyer)=2;
 perform set_config('request.jwt.claim.sub',buyer2::text,true);
 c2:=(public.request_sale_purchase(second_article,1,50000)->>'id')::uuid;
 select (purchase_request->>'id')::uuid into other_req from public.chats where id=c2;
 perform set_config('request.jwt.claim.sub',seller::text,true);
 assert (public.resolve_purchase_request(c2,'reject',other_req)->>'closed')::boolean;
 assert (select count(*) from public.activity_notifications
  where chat_id=c2 and recipient_id=buyer2 and title='Solicitud rechazada')=1;
 assert (select inventory_available from public.articulos where id=second_article)=1;

 -- An expired sale with free stock remains reserved until the last accepted chat closes.
 expiring_article:=second_article;
 -- Isolate the earlier retry-limit scenario from the subsequent inventory lifetime fixture.
 delete from public.purchase_request_limits where article_id=expiring_article;
 perform set_config('request.jwt.claim.sub',seller::text,true);
 perform public.sale_inventory_manage(expiring_article,'add',2,false);
 update public.cupos set saldo=1 where usuario_id=seller;
 perform public.confirm_article_feature(expiring_article,1,
  (select date_trunc('milliseconds',publication_expires_at) from public.articulos where id=expiring_article));
 assert (select saldo from public.cupos where usuario_id=seller)=0;
 perform set_config('request.jwt.claim.sub',buyer::text,true);
 c1:=(public.request_sale_purchase(expiring_article,1,50000)->>'id')::uuid;
 select (purchase_request->>'id')::uuid into req from public.chats where id=c1;
 perform set_config('request.jwt.claim.sub',buyer2::text,true);
 c2:=(public.request_sale_purchase(expiring_article,1,50000)->>'id')::uuid;
 select (purchase_request->>'id')::uuid into other_req from public.chats where id=c2;
 perform set_config('request.jwt.claim.sub',seller::text,true);
 assert (public.resolve_purchase_request(c1,'accept',req,50000,1,3)->>'accepted')::boolean;
 assert (public.resolve_purchase_request(c2,'accept',other_req,50000,1,2)->>'accepted')::boolean;
 select id into reservation_id from public.sale_reservations where chat_id=c2 and ended_at is null;
 perform set_config('request.jwt.claim.sub',buyer2::text,true);
 insert into public.chat_messages(chat_id,sender_id,body) values(c2,buyer2,'Mensaje de prueba después de la aceptación.');
 begin
   insert into public.reputacion(reviewer_id,reviewed_id,articulo_id,sale_reservation_id,estrellas)
    values(buyer2,seller,expiring_article,reservation_id,5);
   raise exception 'La reputación se permitió antes de la entrega';
 exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claim.sub',buyer::text,true);
 insert into public.article_favorites(user_id,article_id) values(buyer,expiring_article);
 perform set_config('request.jwt.claim.sub','',true);
 insert into public.publication_republications(article_id,owner_id,republished_at,expires_at)
 values(expiring_article,seller,expired_at-interval '60 days',expired_at);
 update public.articulos set publication_expires_at=expired_at where id=expiring_article;
 assert (select free_used from public.sale_slot_counts(seller))=
  (select free_used+1 from public.sale_slot_counts(seller,expiring_article)),
  'La negociación abierta no conservó el cupo gratuito tras el vencimiento';
 filters:=jsonb_build_object('city','Bogotá','search','Control de Xbox para negociación abierta');
 assert public.market_catalog_visible(expiring_article);
 assert public.seo_article(expiring_article)->>'availability'='reservada';
 assert ((public.home_article_page(filters,1)->'ids') ? expiring_article::text);
 assert not ((public.home_article_page(filters,1)->'featuredIds') ? expiring_article::text);
 assert exists(select 1 from public.catalog_search_suggestions('Control de Xbox para negociación abierta','Bogotá'));
 perform set_config('request.jwt.claim.sub',buyer::text,true);
 assert exists(select 1 from public.my_article_favorites() f
  where f->>'id'=expiring_article::text and f->'lifecycle'->>'status'='reservado');
 assert (public.market_private_article(expiring_article)->>'has_open_purchase')::boolean;
 begin
   perform public.request_sale_purchase(expiring_article,1,50000);
   raise exception 'La publicación vencida recibió una solicitud';
 exception when insufficient_privilege then null;end;

 perform set_config('request.jwt.claim.sub','',true);
 update public.articulos set status='en_revision',estado='en_revision',review_status='en_revision' where id=expiring_article;
 assert not public.market_catalog_visible(expiring_article);
 assert not ((public.home_article_page(filters,1)->'ids') ? expiring_article::text);
 assert public.seo_article(expiring_article) is null;
 update public.articulos set status='vencido',estado='vencido',review_status=null where id=expiring_article;
 perform set_config('request.jwt.claim.sub',seller::text,true);
 perform public.cancel_sale_inventory_reservation(c1,'La negociación de prueba no se concretó.');
 assert public.seo_article(expiring_article)->>'availability'='reservada';
 perform public.sale_inventory_reservation(c2,'deliver');
 assert (select free_used from public.sale_slot_counts(seller))=
  (select free_used from public.sale_slot_counts(seller,expiring_article)),
  'El cierre de la última negociación no liberó el cupo vencido';
 assert (select fulfilled_at is not null from public.sale_reservations where id=reservation_id);
 perform set_config('request.jwt.claim.sub',buyer2::text,true);
 insert into public.reputacion(reviewer_id,reviewed_id,articulo_id,sale_reservation_id,estrellas)
  values(buyer2,seller,expiring_article,reservation_id,5);
 assert not public.market_catalog_visible(expiring_article);
 assert not ((public.home_article_page(filters,1)->'ids') ? expiring_article::text);
 assert public.seo_article(expiring_article)->>'availability'='vencida';
 assert (select publication_expires_at=expired_at and inventory_available=1 and inventory_reserved=0 and inventory_withdrawn=1 and inventory_sold=1
  from public.articulos where id=expiring_article);
 assert (select saldo from public.cupos where usuario_id=seller)=0;

 -- Isolate the rolling-window check from the earlier functional cases.
 update public.sale_welcome_entitlements set purchase_requests_at='{}' where owner_id=buyer2;
 for attempt in 1..15 loop
  -- This synthetic loop isolates the independent global 15/hour limiter from the per-article policy.
  delete from public.purchase_request_limits where article_id=article and buyer_id=buyer2;
  perform set_config('request.jwt.claim.sub',buyer2::text,true);
  c2:=(public.request_sale_purchase(article,1,50000)->>'id')::uuid;
  purchase_chat:=coalesce(purchase_chat,c2);
  assert c2=purchase_chat;
  assert (public.request_sale_purchase(article,1,50000)->>'alreadyPending')::boolean;
  assert (select cardinality(purchase_requests_at) from public.sale_welcome_entitlements where owner_id=buyer2)=attempt;
  select (purchase_request->>'id')::uuid into req from public.chats where id=c2;
  case attempt%3
  when 0 then
   assert (public.resolve_purchase_request(c2,'cancel',req)->>'closed')::boolean;
  when 1 then
   perform set_config('request.jwt.claim.sub',seller::text,true);
   assert (public.resolve_purchase_request(c2,'reject',req)->>'closed')::boolean;
  else
   insert into public.sale_contact_permits values(article,buyer2,txid_current());
   update public.chats set purchase_request=purchase_request||jsonb_build_object('expires_at',now()-interval '1 second') where id=c2;
   delete from public.sale_contact_permits where article_id=article and buyer_id=buyer2;
   perform public.expire_purchase_requests();
   assert (select purchase_request->>'outcome' from public.chats where id=c2)='expired';
  end case;
 end loop;
 delete from public.purchase_request_limits where article_id=article and buyer_id=buyer2;
 perform set_config('request.jwt.claim.sub',buyer2::text,true);
 begin
  perform public.request_sale_purchase(article,1,50000);
  raise exception 'Se admitió más de 15 solicitudes en una hora';
 exception when raise_exception then
  if sqlerrm not like 'Alcanzaste el límite de 15 solicitudes%' then raise;end if;
 end;
 assert (select status from public.chats where id=c2)='closed';
 update public.sale_welcome_entitlements set purchase_requests_at[1]=clock_timestamp()-interval '1 hour' where owner_id=buyer2;
 assert (public.request_sale_purchase(article,1,50000)->>'id')::uuid=purchase_chat;
 assert (select cardinality(purchase_requests_at) from public.sale_welcome_entitlements where owner_id=buyer2)=15;
 raise notice 'La prueba de solicitud, aceptación idempotente, agotamiento y cierre pasó.';
end $$;
rollback;
