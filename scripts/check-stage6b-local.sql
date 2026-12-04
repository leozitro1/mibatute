-- Run only in Supabase local. Every fixture and write rolls back.
begin;
-- These legacy multi-unit cases exercise other rules with the former fixture allowance.
-- The production default and the new billing rules are tested in check-sale-inventory-unlock-local.sql.
update public.market_commercial_settings set free_inventory_units=5;
set local app.settings.wompi_test_credits='on';
set local app.settings.wompi_test_email='on';
do $$
declare account uuid; master uuid; staff_session uuid:=gen_random_uuid();
 before_balance int; offer jsonb; order_data jsonb; failed jsonb; draft jsonb;
 expected_prices int[]:=array[2500,11500,22000,42000,100000,187500];
 expected_discounts int[]:=array[0,8,12,16,20,25];
 request uuid; listing uuid:=gen_random_uuid(); result jsonb; index_no int:=0;
begin
 select id into strict account from auth.users where email='aspirante1@example.com'
  and raw_app_meta_data->>'local_fixture'='mibatute-applicants';
 insert into public.cupos(usuario_id,saldo) values(account,11) on conflict do nothing;
 select saldo into before_balance from public.cupos where usuario_id=account;
 update public.email_controls set enabled=true,events=events||'{"credits_purchase":true}' where id;
 perform set_config('request.jwt.claim.sub',account::text,true);
 for offer in select public.wompi_credit_packages() loop
  index_no:=index_no+1;
  request:=gen_random_uuid();
  assert (offer->>'totalCop')::int=expected_prices[index_no]
   and (offer->>'discountPct')::numeric=expected_discounts[index_no],'Precio o descuento incorrecto';
  begin
   perform public.create_wompi_package_topup((offer->>'id')::uuid,request,1,1,(offer->>'listCop')::bigint);
   raise exception 'Aprobó un importe manipulado';
  exception when invalid_parameter_value then null;end;
  order_data:=public.create_wompi_package_topup((offer->>'id')::uuid,request,1,
    (offer->>'totalCop')::int,(offer->>'listCop')::bigint);
  assert order_data=public.create_wompi_package_topup((offer->>'id')::uuid,request,1,
    (offer->>'totalCop')::int,(offer->>'listCop')::bigint),'La misma solicitud generó otra orden';
  assert order_data->>'credits'=offer->>'credits','Cantidad alterada';
  perform public.reconcile_wompi_sandbox(order_data->>'reference',order_data->>'reference','stage6b-'||index_no,
   (order_data->>'amount_in_cents')::int,'COP','PENDING');
  assert (select state from public.wompi_topups where id=(order_data->>'id')::uuid)='pending','Pendiente acreditado';
  result:=public.reconcile_wompi_sandbox(order_data->>'reference',order_data->>'reference','stage6b-'||index_no,
    (order_data->>'amount_in_cents')::int+1,'COP','APPROVED');
  assert result->>'issue'='amount_mismatch','Importe incorrecto no se registró';
  assert not exists(select 1 from public.cupos_historial where referencia_id=(order_data->>'id')::uuid),'Importe incorrecto acreditado';
  assert (public.reconcile_wompi_sandbox(order_data->>'reference',order_data->>'reference','stage6b-'||index_no,
    (order_data->>'amount_in_cents')::int,'COP','APPROVED')->>'credited')::boolean,'No se acreditó';
  assert not (public.reconcile_wompi_sandbox(order_data->>'reference',order_data->>'reference','stage6b-'||index_no,
    (order_data->>'amount_in_cents')::int,'COP','APPROVED')->>'credited')::boolean,'Abono duplicado';
  assert exists(select 1 from public.system_messages where id=(order_data->>'id')::uuid and body like '%Nuevo saldo:%'),'Falta recibo';
  assert exists(select 1 from public.email_outbox where event_key='wompi:'||(order_data->>'id')),'Falta recibo en cola de correo';
 end loop;
 assert index_no=6 and (select saldo from public.cupos where usuario_id=account)=before_balance+186,'Saldo anterior modificado o abono faltante';
 assert (public.reconcile_wompi_sandbox(order_data->>'reference',order_data->>'reference','stage6b-6',
  (order_data->>'amount_in_cents')::int,'COP','VOIDED')->>'issue')='reversal_review','Falta revisión de reversión';
 assert (select state from public.wompi_topups where id=(order_data->>'id')::uuid)='reversed','Reversión no registrada';
 assert (select saldo from public.cupos where usuario_id=account)=before_balance+186,'Reversión alteró saldo sin revisión';

 select x into offer from public.wompi_credit_packages() x where x->>'credits'='5';
 failed:=public.create_wompi_package_topup((offer->>'id')::uuid,gen_random_uuid(),1,11500,12500);
 perform public.reconcile_wompi_sandbox(failed->>'reference',failed->>'reference','stage6b-declined',1150000,'COP','DECLINED');
 assert (select state from public.wompi_topups where id=(failed->>'id')::uuid)='declined','Rechazo no registrado';
 assert not exists(select 1 from public.cupos_historial where referencia_id=(failed->>'id')::uuid),'Rechazo acreditado';
 request:=gen_random_uuid();
 order_data:=public.create_wompi_package_topup((offer->>'id')::uuid,request,1,11500,12500);
 begin
  perform public.staff_save_credit_package((offer->>'id')::uuid,5,11000,null,false,false,20,1);
  raise exception 'El comprador editó los paquetes';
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
 result:=public.staff_save_credit_package((offer->>'id')::uuid,5,null,12,false,true,99,1);
 assert (result->>'price_cop')::int=11000,'Descuento administrativo inconsistente';
 perform public.staff_save_credit_package(null,15,30000,null,true,false,100,null);
 assert exists(select 1 from public.staff_audit where actor_id=master and action='settings.credit_package' and changes->'current'->>'revision'='2'),'Falta auditoría';
 assert jsonb_array_length(public.staff_credit_package_payments(null,0)->'issues')>=7,'Faltan incidencias para Super Admin';
 assert (select amount_in_cents from public.wompi_topups where id=(order_data->>'id')::uuid)=1150000,'Editó una orden pendiente';
 perform set_config('request.jwt.claims','{}',true);
 perform set_config('request.jwt.claim.sub',account::text,true);
 begin
  perform public.create_wompi_package_topup((offer->>'id')::uuid,gen_random_uuid(),2,11000,12500);
  raise exception 'Admitió un paquete desactivado';
 exception when invalid_parameter_value then null;end;
 assert order_data=public.create_wompi_package_topup((offer->>'id')::uuid,request,1,11500,12500),'No se conserva el reintento original';

 insert into public.seller_registrations(user_id,legal_name,document_type,document_number,notification_address,phone,consent_version)
 values(account,'Vendedor de prueba','CC','PRUEBA-2026','Dirección de prueba','3001234567','seller-2026-11-10.1')
 on conflict(user_id) do nothing;

 draft:=jsonb_build_object('mode','venta','title','Control de Xbox etapa seis','description','Control físico en buen estado.',
  'city','Bogotá','locality','Chapinero','price',50000,'location_reference','Cerca al parque principal',
  'imagenes',jsonb_build_array('https://example.com/stage6b.jpg'),'estado_producto',8,
  'category','Videojuegos y consolas','subcategory','Controles y periféricos de consolas','inventory_added',5);
 for slot in 1..3 loop
  assert (public.publish_article_with_credit(draft,gen_random_uuid(),false)->>'cost')::int=0;
 end loop;
 result:=public.publish_article_with_credit(draft,listing,true);
 assert (result->>'cost')::int=1,'No se pudo publicar con crédito';
 perform public.confirm_article_feature(listing,1,date_trunc('milliseconds',(result->'article'->>'publication_expires_at')::timestamptz));
 perform public.sale_inventory_manage(listing,'external_sale',5);
 assert (public.renew_sale_article(listing,5,1,true,1)->>'cost')::int=1,'No se pudo renovar con crédito';
 assert (select saldo from public.cupos where usuario_id=account)=before_balance+183,'No se aplicaron exactamente tres consumos';
 assert not has_function_privilege('authenticated','public.reconcile_wompi_sandbox(text,text,text,bigint,text,text)','execute'),'Cliente puede conciliar';
 raise notice 'Etapa 6B: seis paquetes, abono único, estados, orden inmutable, avisos, administración y consumos verificados.';
end;
$$;
rollback;
