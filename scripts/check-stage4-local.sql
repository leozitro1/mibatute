-- Run only against the local Supabase fixture database. Every write is rolled back.
begin;
-- These legacy multi-unit cases exercise other rules with the former fixture allowance.
-- The production default and the new billing rules are tested in check-sale-inventory-unlock-local.sql.
update public.market_commercial_settings set free_inventory_units=5;
do $$
declare seller uuid;buyer uuid;other_buyer uuid; dispute uuid; first_article uuid:=gen_random_uuid(); article uuid:=gen_random_uuid();
 chat uuid;second_chat uuid;r uuid;pickup uuid;master uuid;staff_session uuid:=gen_random_uuid();draft jsonb;result jsonb;owner_balance integer;
begin
 select id into strict seller from auth.users where email='aspirante1@example.com' and raw_app_meta_data->>'local_fixture'='mibatute-applicants';
 select id into strict buyer from auth.users where email='cliente2@example.com' and raw_app_meta_data->>'local_fixture'='mibatute';
 select id into strict other_buyer from auth.users where email='cliente3@example.com' and raw_app_meta_data->>'local_fixture'='mibatute';
 insert into public.seller_registrations(user_id,legal_name,document_type,document_number,notification_address,phone,consent_version)
 values(seller,'Vendedor de prueba','CC','PRUEBA-2026','Dirección de prueba','3001234567','seller-2026-11-10.1') on conflict(user_id) do nothing;
 insert into public.cupos(usuario_id,saldo) values(seller,10),(buyer,0),(other_buyer,0) on conflict(usuario_id) do update set saldo=excluded.saldo;
 draft:=jsonb_build_object('mode','venta','title','Control de Xbox prueba etapa cuatro','description','Control físico en buen estado.',
 'city','Bogotá','locality','Chapinero','price',50000,'location_reference','Cerca al parque principal',
 'imagenes',jsonb_build_array((select image_url from public.articulos where image_url like 'http://127.0.0.1:54321/storage/%' limit 1)),
 'estado_producto',8,'category','Videojuegos y consolas','subcategory','Controles y periféricos de consolas');
 perform set_config('request.jwt.claim.sub',seller::text,true);
 result:=public.publish_article_with_credit(draft,first_article,true);
 if (result->'article'->>'inventory_available')::int is distinct from 1 then raise exception 'Falló publicación de una unidad: %',result;end if;
 begin
  perform public.publish_article_with_credit(draft||'{"inventory_added":6}',gen_random_uuid(),true);
  raise exception 'Aceptó seis unidades';
 exception when others then if sqlerrm not like 'Selecciona una cantidad entera%' then raise;end if;end;
 result:=public.publish_article_with_credit(draft||'{"inventory_added":2}',article,true);
 if (result->'article'->>'inventory_available')::int is distinct from 2 then raise exception 'Falló publicación de dos unidades: %',result;end if;
 result:=public.sale_inventory_manage(article,'add',3);
 if (result->'article'->>'inventory_available')::int<>5 then raise exception 'Falló aumento de inventario';end if;
 select saldo into owner_balance from public.cupos where usuario_id=seller;
 perform set_config('request.jwt.claim.sub',buyer::text,true);
 result:=public.contact_sale_seller(article,2);chat:=(result->>'id')::uuid;
 if chat is null or public.contact_sale_seller(article,3)->>'id'<>chat::text
  or (select inventory_available from public.articulos where id=article)<>5
  or (select saldo from public.cupos where usuario_id=buyer)<>0 then raise exception 'Contacto gratuito incorrecto';end if;
 insert into public.chat_messages(chat_id,sender_id,body) values(chat,buyer,'Mi teléfono es 3105558294 y mi correo es prueba@example.com.');
 perform set_config('request.jwt.claim.sub',other_buyer::text,true);
 second_chat:=(public.contact_sale_seller(article,4)->>'id')::uuid;
 perform set_config('request.jwt.claim.sub',seller::text,true);
 perform public.assert_article_editable(article);
 result:=public.sale_inventory_reservation(chat,'reserve',2);
 begin
  perform public.assert_article_editable(article);
  raise exception 'Se pudo editar con una reserva activa.';
 exception when others then if sqlerrm not like 'Esta publicación ya tiene ofertas%' then raise;end if;end;
 if (result->>'available')::int<>3 then raise exception 'Reserva incorrecta';end if;
 perform set_config('request.jwt.claim.sub',buyer::text,true);
 result:=public.cancel_sale_inventory_reservation(chat,'Necesito cambiar la fecha de la reserva.');
 if (result->>'available')::int<>5 or (select inventory_added from public.articulos where id=article)<>5 then
  raise exception 'Cancelar dos unidades alteró el acumulado';
 end if;
 perform set_config('request.jwt.claim.sub',seller::text,true);
 perform public.sale_inventory_reservation(chat,'reserve',2);
 begin
  perform public.sale_inventory_manage(article,'withdraw',4);
  raise exception 'Retiró unidades reservadas';
 exception when others then if sqlerrm not like 'La cantidad supera%' then raise;end if;end;
 begin
  perform public.sale_inventory_manage(article,'external_sale',-1);
  raise exception 'Aceptó una cantidad negativa';
 exception when others then if sqlerrm not like 'Indica una cantidad entera positiva%' then raise;end if;end;
 pickup:=(public.propose_chat_pickup(chat,current_date+2,time '10:00',time '11:00',null,'Parque principal')).id;
 if pickup is null then raise exception 'No se pudo acordar la recogida';end if;
 begin
  perform public.sale_inventory_reservation(second_chat,'reserve',4);
  raise exception 'Permitió sobrerreserva';
 exception when others then if sqlerrm not like 'La cantidad supera%' then raise;end if;end;
 perform public.sale_inventory_reservation(second_chat,'reserve',3);
 result:=public.cancel_sale_inventory_reservation(second_chat,'El comprador necesita otra fecha.');
 if result->'reservation'->>'cancel_reason'<>'El comprador necesita otra fecha.' then raise exception 'No conservó el motivo';end if;
 perform set_config('request.jwt.claim.sub',other_buyer::text,true);
 dispute:=public.review_inventory_cancellation(second_chat,'Solicito revisar la cancelación de la reserva.');
 perform set_config('request.jwt.claim.sub',seller::text,true);
 result:=public.sale_inventory_reservation(chat,'deliver');
 r:=(result->'reservation'->>'id')::uuid;
 if (select inventory_sold from public.articulos where id=article)<>2 then raise exception 'Venta parcial incorrecta';end if;
 if (select status from public.chat_pickups where id=pickup)<>'canceled' then raise exception 'Recogida pendiente no cerrada';end if;
 begin
  perform public.sale_inventory_manage(article,'add',2);
  raise exception 'Reincorporación indebida';
 exception when others then if sqlerrm not like 'Solo puedes reducir la cantidad después de una venta%' then raise;end if;end;
 perform public.sale_inventory_manage(article,'external_sale',2);
 perform public.sale_inventory_manage(article,'withdraw',1);
 perform set_config('request.jwt.claim.sub',buyer::text,true);
 insert into public.reputacion(reviewer_id,reviewed_id,articulo_id,estrellas,sale_reservation_id) values(buyer,seller,article,5,r);
 begin
  insert into public.reputacion(reviewer_id,reviewed_id,articulo_id,estrellas,sale_reservation_id) values(buyer,seller,article,5,r);
  raise exception 'Calificación duplicada permitida';
 exception when unique_violation then null;end;
 perform public.merge_article_favorites(array[article,article]);
 if (select count(*) from public.my_article_favorites() v where v->>'id'=article::text)<>1
   or (select value->'lifecycle'->>'status' from public.my_article_favorites() value where value->>'id'=article::text)<>'agotado' then
  raise exception 'Favorito duplicado o estado incorrecto';
 end if;
 perform set_config('request.jwt.claim.sub',other_buyer::text,true);
 if (select count(*) from public.my_article_favorites() v where v->>'id'=article::text)<>0 then raise exception 'Favorito ajeno visible';end if;
 begin
  insert into public.reputacion(reviewer_id,reviewed_id,articulo_id,estrellas,sale_reservation_id) values(other_buyer,seller,article,5,r);
  raise exception 'Calificación ajena permitida';
 exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claim.sub',seller::text,true);
 result:=public.renew_sale_article(article,5,1,true,1);
 if (result->'article'->>'inventory_cycle')::int is distinct from 2
  or (result->'article'->>'inventory_available')::int is distinct from 5
  or (select count(*) from public.sale_inventory_cycles where article_id=article)<>2
  or (select publication_expires_at from public.articulos where id=article) is distinct from now()+interval '1440 hours' then
  raise exception 'Renovación incorrecta: %',result;
 end if;
 if owner_balance-(select saldo from public.cupos where usuario_id=seller) not between 0 and 1 then raise exception 'Cobro duplicado';end if;
 perform public.sale_inventory_manage(article,'external_sale',5);
 while not (public.sale_publication_status()->>'requiresCredit')::boolean loop
  result:=public.publish_article_with_credit(draft,gen_random_uuid(),false);
  if result->'article' is null then raise exception 'No pudo ocupar un cupo gratuito: %',result;end if;
 end loop;
 update public.cupos set saldo=0 where usuario_id=seller;
 if public.renew_sale_article(article,3,2,false)->>'code' is distinct from 'FREE_SLOT_UNAVAILABLE'
   or public.renew_sale_article(article,3,2,true,1)->>'code' is distinct from 'FREE_SLOT_UNAVAILABLE'
   or (select inventory_cycle from public.articulos where id=article)<>2 then
   raise exception 'Renovación gratuita sin cupo no bloqueada';
 end if;
 delete from public.articulos where id=(select id from public.articulos where owner_id=seller and id<>article and mode='venta'
   order by created_at desc,id desc limit 1);
 result:=public.renew_sale_article(article,5,2,true,0);
 if (result->'article'->>'inventory_cycle')::int is distinct from 3
    or (select saldo from public.cupos where usuario_id=seller)<>0
    or (select credit_cost from public.sale_inventory_cycles where article_id=article and cycle=3)<>0 then
  raise exception 'No reutilizó el cupo libre';
 end if;
 assert (public.renew_sale_article(article,5,2,true,0)->>'alreadyRenewed')::boolean;
 assert (select saldo from public.cupos where usuario_id=seller)=0,'La repetición cobró crédito';
 update public.articulos set status='pausado',estado='pausado' where id=article;
 update public.articulos set status='disponible',estado='disponible' where id=article;
 if (select inventory_added from public.articulos where id=article)<>5 then raise exception 'Pausar reinició el contador';end if;
 perform set_config('request.jwt.claim.sub','',true);
 update public.publication_republications set republished_at=now()-interval '61 days',expires_at=now()-interval '1 day' where article_id=article;
 update public.articulos set publication_expires_at=now()-interval '1 day' where id=article;
 perform set_config('request.jwt.claim.sub',seller::text,true);
 update public.cupos set saldo=1 where usuario_id=seller;
 result:=public.renew_sale_article(article,5,3,true,1);
 if (result->'article'->>'inventory_cycle')::int<>4 or (result->'article'->>'inventory_added')::int<>5
  or (result->>'carried')::int<>5 or (result->>'cost')::int<>0 then
  raise exception 'La renovación temporal reinició el inventario';
 end if;
 perform public.sale_inventory_reservation(chat,'reserve',2);
 update public.sale_reservations set expires_at=now()-interval '1 minute' where chat_id=chat and ended_at is null;
 perform set_config('request.jwt.claim.sub','',true);
 perform public.expire_sale_inventory_reservations();
 perform set_config('request.jwt.claim.sub',seller::text,true);
 if (select inventory_available from public.articulos where id=article)<>5
  or (select inventory_added from public.articulos where id=article)<>5
  or exists(select 1 from public.sale_reservations where chat_id=chat and ended_at is null) then
  raise exception 'Vencimiento alteró el saldo del ciclo';
 end if;
 result:=public.publish_article_with_credit(draft||'{"mode":"donacion","price":0}',gen_random_uuid(),false);
 if result->'article' is null or result->'article'->>'inventory_cycle' is not null then
  raise exception 'Donación afectada por inventario: %',result;
 end if;
 begin
  perform public.staff_set_sale_inventory_limit(3);
  raise exception 'La cuenta vendedora cambió el límite general';
 exception when insufficient_privilege then null;end;
 select u.id into strict master from auth.users u join public.staff_accounts a on a.user_id=u.id
 where a.role='master' and a.active and u.raw_app_meta_data->>'local_fixture'='mibatute-master';
 perform set_config('request.jwt.claim.sub','',true);
 insert into auth.sessions(id,user_id) values(staff_session,master);
 insert into auth.mfa_factors(id,user_id,factor_type,status,secret,created_at,updated_at)
 values(gen_random_uuid(),master,'totp','verified','local-fixture',now(),now());
 insert into public.staff_sessions(session_id,user_id) values(staff_session,master);
 perform set_config('request.jwt.claim.sub',master::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',master,'aal','aal2','session_id',staff_session)::text,true);
 perform public.staff_resolve_sale_dispute(dispute,'restore_buyer','Se revisó la cancelación en la prueba local.');
 if exists(select 1 from public.sale_buyer_blocks where articulo_id=article and buyer_id=other_buyer)
  or (select status from public.sale_disputes where id=dispute)<>'resolved' then raise exception 'Incidencia sin resolver';end if;
 result:=to_jsonb(public.staff_set_sale_inventory_limit(3));
 if (result#>>'{}')::int<>3
  or (select inventory_limit from public.articulos where id=article)<>5
  or not exists(select 1 from public.staff_audit where actor_id=master and action='settings.sale_inventory' and changes->>'current'='3') then
  raise exception 'El límite administrativo no conservó el ciclo anterior o no dejó auditoría';
 end if;
 if jsonb_array_length(public.sale_inventory_history(article)->'cycles')<>4 then raise exception 'Historial incompleto para Super Admin';end if;
 perform set_config('request.jwt.claims','{}',true);
 update public.cupos set saldo=10 where usuario_id=seller;
 perform set_config('request.jwt.claim.sub',seller::text,true);
 result:=public.publish_article_with_credit(draft||'{"inventory_added":3}',gen_random_uuid(),true);
 if (result->'article'->>'inventory_limit')::int is distinct from 3 then raise exception 'La publicación nueva no tomó el nuevo límite';end if;
 raise notice 'Etapa 4: inventario, contacto, reservas, venta, renovación, favoritos y reputación verificados.';
end;
$$;
rollback;
