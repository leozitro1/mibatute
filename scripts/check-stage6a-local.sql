-- Run only in Supabase local. Every fixture and write rolls back.
begin;
-- These legacy multi-unit cases exercise other rules with the former fixture allowance.
-- The production default and the new billing rules are tested in check-sale-inventory-unlock-local.sql.
update public.market_commercial_settings set free_inventory_units=5;
do $$
declare
 seller uuid:=gen_random_uuid(); newcomer uuid:=gen_random_uuid(); buyer uuid; master uuid; staff_session uuid:=gen_random_uuid();
 first uuid:=gen_random_uuid(); second uuid:=gen_random_uuid(); third uuid:=gen_random_uuid();
 paid uuid:=gen_random_uuid(); gift uuid:=gen_random_uuid(); extra uuid:=gen_random_uuid();
 draft jsonb; donation jsonb; result jsonb; deadline timestamptz; chat uuid; config jsonb;
begin
 select id into strict buyer from auth.users where email='cliente2@example.com'
  and raw_app_meta_data->>'local_fixture'='mibatute';
 insert into public.legal_releases(version,enabled,published_at,documents)
 values('stage6a-fixture',true,now(),'{"version":"stage6a-fixture","operator":{"name":"Fixture","entityType":"Fixture","address":"Fixture","phone":"Fixture","email":"fixture@example.com"},"policies":{"/terminos":{},"/privacidad":{},"/pagos":{}}}');
 insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data)
 values(seller,'stage6a-'||seller::text||'@example.com',now(),'{"nombre":"Vendedor de prueba","legal_acceptance":{"terms_accepted":true,"privacy_accepted":true,"adult_confirmed":true,"terms_version":"stage6a-fixture","privacy_version":"stage6a-fixture"}}');
 insert into public.usuarios(id,nombre) values(seller,'Vendedor de prueba') on conflict(id) do nothing;
 insert into public.seller_registrations(user_id,legal_name,document_type,document_number,notification_address,phone,consent_version)
 values(seller,'Vendedor de prueba','CC','PRUEBA-2026','Dirección de prueba','3001234567','seller-2026-11-10.1');
 insert into public.cupos(usuario_id,saldo) values(seller,0),(buyer,0)
 on conflict(usuario_id) do update set saldo=excluded.saldo;
 draft:=jsonb_build_object('mode','venta','title','Control de Xbox etapa seis','description','Control físico en buen estado.',
  'city','Bogotá','locality','Chapinero','price',50000,'location_reference','Cerca al parque principal',
  'imagenes',jsonb_build_array('https://example.com/stage6a.jpg'),'estado_producto',8,
  'category','Videojuegos y consolas','subcategory','Controles y periféricos de consolas','inventory_added',5);
 donation:=draft||'{"mode":"donacion","price":0}';
 perform set_config('request.jwt.claim.sub',seller::text,true);
 assert (public.sale_publication_status()->>'freeRemaining')::int=3,'Cuenta nueva sin tres cupos';
 assert (public.publish_article_with_credit(draft,first,false)->>'cost')::int=0,'Primera venta no gratuita';
 assert (public.publish_article_with_credit(draft,second,false)->>'cost')::int=0,'Segunda venta no gratuita';
 assert (public.publish_article_with_credit(draft,third,false)->>'cost')::int=0,'Tercera venta no gratuita';
 assert public.publish_article_with_credit(draft,paid,true)->>'code'='INSUFFICIENT_CREDITS','Cuarta venta sin saldo';
 select publication_expires_at into deadline from public.articulos where id=first;
 assert deadline=now()+interval '1440 hours','Vigencia inicial distinta de 60 días';
 update public.articulos set status='pausado',estado='pausado' where id=first;
 assert (select publication_expires_at from public.articulos where id=first)=deadline,'Pausar cambió la vigencia';
 update public.articulos set status='disponible',estado='disponible' where id=first;
 assert (select publication_expires_at from public.articulos where id=first)=deadline,'Reactivar cambió la vigencia';
 delete from public.articulos where id=second;
 perform public.sale_inventory_manage(first,'external_sale',5);
 assert (public.sale_publication_status()->>'freeRemaining')::int=2,'Borrado o venta no liberó cupos';
 assert public.renew_sale_article(first,5,1,false)->>'code'='CONFIRM_RENEWAL','Renovación sin confirmación';
 assert (public.renew_sale_article(first,5,1,false)->>'cost')::int=0,'Renovación gratuita cotizó un cargo';
 assert (public.publish_article_with_credit(draft,gen_random_uuid(),false)->>'cost')::int=0;
 assert (public.publish_article_with_credit(draft,gen_random_uuid(),false)->>'cost')::int=0;
 assert public.renew_sale_article(first,5,1,true,0)->>'code'='FREE_SLOT_UNAVAILABLE','Renovación gratuita sin cupo';

 assert (public.publish_article_with_credit(donation,gift,false)->>'success')::boolean,'Donación inicial fallida';
 assert (public.publish_article_with_credit(donation,extra,false)->>'success')::boolean,'Segunda donación fallida';
 begin
  perform public.publish_article_with_credit(donation,gen_random_uuid(),false);
  raise exception 'Se aceptó una tercera donación';
 exception when raise_exception then if sqlerrm not like 'Puedes tener máximo 2 donaciones%' then raise;end if;end;
 delete from public.articulos where id=extra;
 assert (select saldo from public.cupos where usuario_id=seller)=0,'Publicar o borrar donaciones otorgó saldo';
 perform set_config('request.jwt.claim.sub',buyer::text,true);
 result:=public.apply_for_donation(gift,'Me interesa el control para mi consola.',false);
 assert (result->>'success')::boolean,'No se pudo postular: '||result::text;
 chat:=(public.contact_sale_seller(third,2)->>'id')::uuid;
 assert chat is not null and (select saldo from public.cupos where usuario_id=buyer)=0,'Contacto con saldo cero falló';
 insert into public.chat_messages(chat_id,sender_id,body) values(chat,buyer,'Puedo recoger mañana.');
 perform set_config('request.jwt.claim.sub',seller::text,true);
 update public.articulos set status='reservado',estado='reservado',ganador_id=buyer where id=gift;
 assert (select saldo from public.cupos where usuario_id=seller)=0,'Reservar donación otorgó saldo';
 update public.articulos set status='entregado',estado='entregado',delivered_at=now() where id=gift;
 update public.articulos set status='entregado',estado='entregado',delivered_at=now() where id=gift;
 assert (select saldo from public.cupos where usuario_id=seller)=1,'Bonificación ausente o duplicada';
 assert (public.my_commercial_credits()->>'donationEarned')::int=1,'Historial de bonificación incorrecto';
 begin
  perform public.publish_article_with_credit(draft||'{"inventory_added":6}',gen_random_uuid(),true);
  raise exception 'Se admitió excedente de inventario';
 exception when raise_exception then if sqlerrm not like 'Selecciona una cantidad entera%' then raise;end if;end;
 assert (select saldo from public.cupos where usuario_id=seller)=1,'Fallo perdió créditos';
 assert (public.publish_article_with_credit(draft,paid,true)->>'cost')::int=1,'Cuarta venta no debitó el crédito de la donación';
 assert (public.publish_article_with_credit(draft,paid,true)->>'alreadyExists')::boolean,'Reintento duplicó publicación';
 assert (select saldo from public.cupos where usuario_id=seller)=0,'Consumo de publicación incorrecto';
 update public.cupos set saldo=3 where usuario_id=seller;
 select publication_expires_at into deadline from public.articulos where id=paid;
 result:=public.confirm_article_feature(paid,1,date_trunc('milliseconds',deadline));
 assert (result->'article'->>'is_featured')::boolean and (result->>'balance')::int=2,'No se destacó con un crédito';
 result:=public.confirm_article_feature(paid,1,date_trunc('milliseconds',deadline));
 assert (result->>'balance')::int=2,'Se duplicó el consumo de destacado';
 perform public.sale_inventory_manage(paid,'external_sale',5);
 result:=public.renew_sale_article(paid,5,1,true,1);
 assert (result->>'cost')::int=1 and (result->'article'->>'inventory_available')::int=5,'Renovación pagada incorrecta';
 assert (public.renew_sale_article(paid,5,1,true,1)->>'alreadyRenewed')::boolean,'Renovación duplicada';
 assert (select saldo from public.cupos where usuario_id=seller)=1,'La renovación se debitó más de una vez';

 perform public.sale_inventory_reservation(chat,'reserve',2);
 insert into public.publication_republications(article_id,owner_id,republished_at,expires_at)
 values(third,seller,now()-interval '61 days',now()-interval '1 day');
 update public.articulos set publication_expires_at=now()-interval '1 day' where id=third;
 begin
  perform public.renew_sale_article(third,5,1,true,1);
  raise exception 'Renovó con reserva activa';
 exception when raise_exception then if sqlerrm not like 'Resuelve la reserva%' then raise;end if;end;
 assert (select inventory_reserved from public.articulos where id=third)=2,'La renovación alteró la reserva';
 perform public.cancel_sale_inventory_reservation(chat,'Se cancela el encuentro de prueba.');
 assert (select inventory_available from public.articulos where id=third)=5,'No devolvió las unidades';
 insert into public.publication_republications(article_id,owner_id,republished_at,expires_at)
 values(paid,seller,now()-interval '61 days',now()-interval '1 day')
 on conflict(article_id) do update set republished_at=excluded.republished_at,expires_at=excluded.expires_at;
 update public.articulos set publication_expires_at=now()-interval '1 day' where id=paid;
 result:=public.renew_sale_article(paid,5,2,true,1);
 assert (result->>'carried')::int=5 and not (result->'article'->>'is_featured')::boolean
  and (result->'article'->>'publication_expires_at')::timestamptz=now()+interval '1440 hours','Renovación vencida perdió inventario o destacado incorrecto';
 assert (select count(*) from public.sale_inventory_cycles where article_id=paid)=3,'No conservó los ciclos';

 -- Confirm an expired sale is hidden and cannot be contacted or highlighted.
 assert not (public.home_article_page(jsonb_build_object('sellerId',seller::text),1)->'featuredIds' ? third::text),'Un anuncio vencido sigue destacado';
 begin
  perform public.confirm_article_feature(third,1,date_trunc('milliseconds',now()-interval '1 day'));
  raise exception 'Destacó una publicación vencida';
 exception when raise_exception then if sqlerrm not like 'Solo puedes destacar publicaciones vigentes%' then raise;end if;end;
 perform set_config('request.jwt.claim.sub',buyer::text,true);
 begin
  perform public.contact_sale_seller(third,1);
  raise exception 'El comprador pudo contactar un anuncio vencido';
 exception when others then if sqlerrm='El comprador pudo contactar un anuncio vencido' then raise;end if;end;
 perform set_config('request.jwt.claim.sub',seller::text,true);

 result:=public.create_wompi_topup(1,'test');
 assert (result->>'amount_in_cents')::int=250000,'Precio unitario distinto de 2500 COP';
 -- Simulate a historical sandbox order, with no call to a payment provider.
 insert into public.wompi_topups(usuario_id,reference,credits,amount_in_cents,environment,expires_at)
 values(seller,'MB-stage6a-legacy',3,700000,'test',now()-interval '1 month');
 perform set_config('app.settings.wompi_test_credits','on',true);
 perform public.credit_wompi_topup('MB-stage6a-legacy','fixture-stage6a',700000,'COP','test');
 assert (select saldo from public.cupos where usuario_id=seller)=3
  and (public.my_commercial_credits()->>'purchased')::int=3,'No se conservó una recarga histórica';

 insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data)
 select newcomer,'stage6a-'||newcomer::text||'@example.com',now(),raw_user_meta_data from auth.users where id=seller;
 insert into public.usuarios(id,nombre) values(newcomer,'Vendedor de prueba') on conflict(id) do nothing;
 insert into public.seller_registrations(user_id,legal_name,document_type,document_number,notification_address,phone,consent_version)
 values(newcomer,'Vendedor de prueba','CC','PRUEBA-2026','Dirección de prueba','3001234567','seller-2026-11-10.1');
 extra:=gen_random_uuid();
 perform set_config('request.jwt.claim.sub',newcomer::text,true);
 assert (public.publish_article_with_credit(draft,extra,false)->>'cost')::int=0,'Falló publicación gratuita';
 perform public.sale_inventory_manage(extra,'external_sale',5);
 result:=public.renew_sale_article(extra,5,1,true,0);
 assert (result->>'cost')::int=0 and (public.sale_publication_status()->>'freeRemaining')::int=2,'La renovación no reutilizó el cupo gratuito';

 select u.id into strict master from auth.users u join public.staff_accounts a on a.user_id=u.id
 where a.role='master' and a.active and u.raw_app_meta_data->>'local_fixture'='mibatute-master';
 perform set_config('request.jwt.claim.sub','',true);
 insert into auth.sessions(id,user_id) values(staff_session,master);
 insert into auth.mfa_factors(id,user_id,factor_type,status,secret,created_at,updated_at)
 values(gen_random_uuid(),master,'totp','verified','local-fixture',now(),now());
 insert into public.staff_sessions(session_id,user_id) values(staff_session,master);
 perform set_config('request.jwt.claim.sub',master::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',master,'aal','aal2','session_id',staff_session)::text,true);
 config:=public.market_commercial_config()||'{"welcome_allowance":4,"welcome_credit_amount":3,"publication_days":90,"unit_price_cop":3000,"units_limit":4,"free_inventory_units":2,"inventory_unlock_cost":2,"publication_cost":2,"renewal_cost":3,"feature_cost":2,"donation_limit":3,"donation_reward":2}';
 assert public.staff_set_commercial_config(config)=config,'Super Admin no guardó todas las reglas';
 assert exists(select 1 from public.staff_audit where actor_id=master and action='settings.commercial' and changes->'current'=config),'Falta auditoría';
 assert (select allowance from public.sale_welcome_entitlements where owner_id=seller)=3,'Cambió el beneficio histórico';
 assert (select publication_expires_at from public.articulos where id=paid)=now()+interval '1440 hours','Cambió plazo adquirido';
 assert not has_table_privilege('authenticated','public.cupos','UPDATE'),'Permite modificar saldo desde el cliente';
 raise notice 'Etapa 6A: publicación, saldo, expiración, renovación, donaciones, reservas y auditoría verificados.';
end;
$$;
rollback;
