-- Run only in local Supabase. All writes are reverted.
begin;
do $$
declare seller uuid:=gen_random_uuid(); free_sale uuid:=gen_random_uuid();
 combined uuid:=gen_random_uuid(); single_sale uuid:=gen_random_uuid(); paid uuid:=gen_random_uuid();
 result jsonb; draft jsonb; deadline timestamptz; buyer uuid; chat uuid; request uuid;
begin
 insert into public.legal_releases(version,enabled,published_at,documents)
 values('unlock-fixture',true,now(),'{"version":"unlock-fixture","operator":{"name":"Fixture","entityType":"Fixture","address":"Fixture","phone":"Fixture","email":"fixture@example.com"},"policies":{"/terminos":{},"/privacidad":{},"/pagos":{}}}');
 insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data)
 values(seller,'unlock-'||seller||'@example.com',now(),'{"nombre":"Vendedor de prueba","legal_acceptance":{"terms_accepted":true,"privacy_accepted":true,"adult_confirmed":true,"terms_version":"unlock-fixture","privacy_version":"unlock-fixture"}}');
 insert into public.seller_registrations(user_id,legal_name,document_type,document_number,notification_address,phone,consent_version)
 values(seller,'Vendedor de prueba','CC','PRUEBA-UNLOCK','Dirección de prueba','3001234567','seller-2026-11-10.1');
 perform set_config('request.jwt.claim.sub',seller::text,true);
 assert (public.sale_publication_status()->>'free_inventory_units')::int=1;
 assert (public.sale_publication_status()->>'inventory_unlock_cost')::int=1;
 assert not has_function_privilege('anon','public.sale_inventory_manage(uuid,text,integer,boolean,integer,integer)','execute');
 begin
  update public.sale_inventory_settings set units_limit=6;
  raise exception 'Se configuró un ciclo de seis unidades';
 exception when check_violation then null;end;
 draft:='{"mode":"venta","title":"Control de Xbox","description":"Control físico en buen estado.","city":"Bogotá","locality":"Chapinero","price":50000,"location_reference":"Cerca al parque","imagenes":["https://example.com/unlock.jpg"],"estado_producto":8,"category":"Videojuegos y consolas","subcategory":"Controles y periféricos de consolas","inventory_added":1,"max_credit_cost":2}';
 result:=public.publish_article_with_credit(draft,free_sale,false);
 assert (result->>'cost')::int=0 and (result->'article'->>'inventory_limit')::int=1
   and not (result->'article'->>'inventory_unlocked')::boolean;
 deadline:=(result->'article'->>'publication_expires_at')::timestamptz;
 begin
  perform public.sale_inventory_manage(free_sale,'add',1,false);
  raise exception 'Se agregaron unidades sin autorización';
 exception when raise_exception then if sqlerrm not like 'Has utilizado el límite%' then raise;end if;end;

 assert public.publish_article_with_credit(draft||'{"inventory_added":3}',combined,false,true)->>'code'='INVENTORY_UNLOCK_REQUIRED';
 assert (select saldo from public.cupos where usuario_id=seller)=2;
 assert not exists(select 1 from public.articulos where id=combined);
 assert public.publish_article_with_credit(draft||'{"inventory_added":3,"max_credit_cost":1,"max_inventory_unlock_cost":1}',combined,false,true)->>'code'='QUOTE_CHANGED';
 result:=public.publish_article_with_credit(draft||'{"inventory_added":3,"max_inventory_unlock_cost":1}',combined,false,true);
 assert (result->>'cost')::int=2 and (result->>'unlockCost')::int=1
  and (result->'article'->>'inventory_unlocked')::boolean and (result->'article'->>'is_featured')::boolean;
 assert (public.publish_article_with_credit(draft,combined,false,true)->>'alreadyExists')::boolean;
 assert (select saldo from public.cupos where usuario_id=seller)=0;
 assert (select credit_cost from public.sale_inventory_cycles where article_id=combined and cycle=1)=0;
 assert (select count(*) from public.cupos_historial where usuario_id=seller and referencia_id=combined and concepto='desbloqueo_inventario')=1;

 perform public.sale_inventory_manage(combined,'add',2);
 perform public.sale_inventory_manage(combined,'withdraw',1);
 result:=public.sale_inventory_manage(combined,'add',1);
 assert (result->'article'->>'inventory_available')::int=5;
 perform public.sale_inventory_manage(combined,'external_sale',1);
 begin
  perform public.sale_inventory_manage(combined,'add',1);
  raise exception 'Se aumentó la cantidad después de una venta';
 exception when raise_exception then if sqlerrm not like 'Solo puedes reducir%' then raise;end if;end;
 result:=public.sale_inventory_manage(combined,'withdraw',1);
 assert (result->'article'->>'inventory_available')::int=3;

 result:=public.sale_inventory_manage(free_sale,'unlock',2,false,1,null);
 assert result->>'code'='CONFIRM_INVENTORY_UNLOCK' and (result->>'balance')::int=0;
 assert public.sale_inventory_manage(free_sale,'unlock',2,true,1,1)->>'code'='INSUFFICIENT_CREDITS';
 assert (select inventory_limit from public.articulos where id=free_sale)=1;
 update public.cupos set saldo=1 where usuario_id=seller;
 assert public.sale_inventory_manage(free_sale,'unlock',2,true,1,0)->>'code'='CONFIRM_INVENTORY_UNLOCK';
 result:=public.sale_inventory_manage(free_sale,'unlock',2,true,1,1);
 assert (result->>'cost')::int=1 and (result->'article'->>'inventory_added')::int=3;
 assert (result->'article'->>'publication_expires_at')::timestamptz=deadline;
 assert (public.sale_inventory_manage(free_sale,'unlock',2,true,1,1)->>'alreadyUnlocked')::boolean;
 assert (select inventory_added from public.articulos where id=free_sale)=3;
 assert (select saldo from public.cupos where usuario_id=seller)=0;
 perform public.sale_inventory_manage(free_sale,'add',2,false);
 begin
  perform public.sale_inventory_manage(free_sale,'add',1,false);
  raise exception 'Se superaron cinco unidades';
 exception when raise_exception then if sqlerrm not like 'Has utilizado el límite%' then raise;end if;end;

 assert (public.publish_article_with_credit(draft,single_sale,false)->>'cost')::int=0;
 update public.cupos set saldo=1 where usuario_id=seller;
 result:=public.publish_article_with_credit(draft||'{"inventory_added":5}',paid,true);
 assert (result->>'cost')::int=1 and (result->'article'->>'inventory_unlocked')::boolean;
 assert not exists(select 1 from public.cupos_historial where usuario_id=seller and referencia_id=paid and concepto='desbloqueo_inventario');

 select id into strict buyer from auth.users where email='cliente2@example.com'
  and raw_app_meta_data->>'local_fixture'='mibatute';
 perform set_config('request.jwt.claim.sub',buyer::text,true);
 chat:=(public.request_sale_purchase(single_sale,1,50000)->>'id')::uuid;
 select (purchase_request->>'id')::uuid into strict request from public.chats where id=chat;
 perform set_config('request.jwt.claim.sub',seller::text,true);
 assert (public.resolve_purchase_request(chat,'accept',request,50000,1,1)->>'accepted')::boolean;
 perform public.cancel_sale_inventory_reservation(chat,'Operación de prueba cancelada.');
 assert (select inventory_available=0 from public.articulos where id=single_sale);
 assert (select commitment_closed from public.sale_inventory_cycles where article_id=single_sale and cycle=1);
 begin
  perform public.sale_inventory_manage(single_sale,'unlock',1,true,1,1);
  raise exception 'El desbloqueo reabrió un ciclo cerrado';
 exception when raise_exception then if sqlerrm not like 'Este ciclo no admite%' then raise;end if;end;
 perform public.sale_inventory_manage(free_sale,'external_sale',5,false);
 assert public.renew_sale_article(free_sale,3,1,true,5)->>'code'='CONFIRM_INVENTORY_UNLOCK';
 assert public.renew_sale_article(free_sale,3,1,true,1,true)->>'code'='INSUFFICIENT_CREDITS';
 update public.cupos set saldo=2 where usuario_id=seller;
 result:=public.renew_sale_article(free_sale,3,1,true,1,true);
 assert (result->>'unlockCost')::int=1 and (result->'article'->>'inventory_unlocked')::boolean;
 assert (select credit_cost from public.sale_inventory_cycles where article_id=free_sale and cycle=2)=0;
 assert public.sale_inventory_manage(free_sale,'unlock',1,true,1,1)->>'code'='INVENTORY_CYCLE_CHANGED';
 assert (public.renew_sale_article(free_sale,3,1,true,1,true)->>'alreadyRenewed')::boolean;
 assert (select saldo from public.cupos where usuario_id=seller)=1;
 perform public.sale_inventory_manage(paid,'external_sale',5,false);
 result:=public.renew_sale_article(paid,5,1,true,1);
 assert (result->>'cost')::int=1 and (result->>'unlockCost')::int=0
  and (result->'article'->>'inventory_unlocked')::boolean;
 result:=public.renew_sale_article(single_sale,1,1,true,0);
 assert (result->>'cost')::int=0 and not (result->'article'->>'inventory_unlocked')::boolean
   and (result->'article'->>'inventory_limit')::int=1;
 assert (select saldo from public.cupos where usuario_id=seller)=0;
 perform public.sale_inventory_manage(free_sale,'add',2,false);
 perform public.sale_inventory_manage(free_sale,'external_sale',5,false);
 result:=public.renew_sale_article(free_sale,1,2,true,0);
 assert (result->>'cost')::int=0 and not (result->'article'->>'inventory_unlocked')::boolean
  and (result->'article'->>'inventory_limit')::int=1;
end;
$$;
rollback;
