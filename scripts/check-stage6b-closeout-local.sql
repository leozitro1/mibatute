begin;
set local app.settings.wompi_test_credits='on';
do $$
declare customer uuid; master uuid; sid uuid:=gen_random_uuid(); offer jsonb; first_order jsonb; second_order jsonb;
 first_issue uuid; second_issue uuid; balance int;
begin
 select id into strict customer from auth.users where email='aspirante1@example.com'
  and raw_app_meta_data->>'local_fixture'='mibatute-applicants';
 select u.id into strict master from auth.users u join public.staff_accounts a on a.user_id=u.id
 where a.role='master' and a.active and u.raw_app_meta_data->>'local_fixture'='mibatute-master';
 insert into public.cupos(usuario_id,saldo) values(customer,8) on conflict do nothing;
 select saldo into balance from public.cupos where usuario_id=customer;
 perform set_config('request.jwt.claim.sub',customer::text,true);
 select p into offer from public.wompi_credit_packages() p where p->>'credits'='5';
 first_order:=public.create_wompi_package_topup((offer->>'id')::uuid,gen_random_uuid(),1,11500,12500);
 second_order:=public.create_wompi_package_topup((offer->>'id')::uuid,gen_random_uuid(),1,11500,12500);
 update public.wompi_topups set expires_at=now()-interval '5 hours' where id in ((first_order->>'id')::uuid,(second_order->>'id')::uuid);
 perform public.reconcile_wompi_sandbox(first_order->>'reference',first_order->>'reference','closeout-one',1150000,'COP','PENDING');
 assert (select saldo from public.cupos where usuario_id=customer)=balance,'Hubo abono durante la espera';
 perform public.reconcile_wompi_sandbox(first_order->>'reference',first_order->>'reference','closeout-one',1150000,'COP','APPROVED');
 perform public.reconcile_wompi_sandbox(first_order->>'reference',first_order->>'reference','closeout-one',1150000,'COP','APPROVED');
 assert (public.reconcile_wompi_sandbox(second_order->>'reference',second_order->>'reference','closeout-one',1150000,'COP','APPROVED')->>'issue')='transaction_conflict','Transacción reutilizada';
 assert (select count(*) from public.system_message_receipts where message_id=(first_order->>'id')::uuid)=1,'Recibo duplicado';
 perform public.reconcile_wompi_sandbox(first_order->>'reference',first_order->>'reference','closeout-one',1150000,'COP','VOIDED');
 select id into strict first_issue from public.wompi_reconciliation_issues where reference=first_order->>'reference' and reason='reversal_review';
 begin
  perform public.staff_reconcile_wompi_reversal(first_issue);
  raise exception 'Comprador concilió sin permisos';
 exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claim.sub',master::text,true);
 assert public.wompi_topup_status('test',first_order->>'reference')->'order'='null'::jsonb,'Orden ajena visible';
 insert into auth.sessions(id,user_id) values(sid,master);
 insert into auth.mfa_factors(id,user_id,factor_type,status,secret,created_at,updated_at)
 values(gen_random_uuid(),master,'totp','verified','local-fixture',now(),now());
 insert into public.staff_sessions(session_id,user_id) values(sid,master);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',master,'aal','aal2','session_id',sid)::text,true);
 assert (public.staff_reconcile_wompi_reversal(first_issue)->>'resolution')='credits_removed','No se retiró abono intacto';
 perform public.staff_reconcile_wompi_reversal(first_issue);
 assert (select saldo from public.cupos where usuario_id=customer)=balance,'Cambió el saldo legítimo anterior';
 assert (select count(*) from public.cupos_historial where referencia_id=(first_order->>'id')::uuid)=2,'No preservó abono y débito único';
 assert exists(select 1 from public.staff_audit where actor_id=master and action='payments.sandbox_reversal'
  and changes->>'issue'=first_issue::text),'Falta auditoría';

 perform public.reconcile_wompi_sandbox(second_order->>'reference',second_order->>'reference','closeout-two',1150000,'COP','APPROVED');
 update public.cupos set saldo=saldo+2 where usuario_id=customer;
 insert into public.cupos_historial(usuario_id,cantidad,concepto)
 values(customer,3,'bonificacion_donacion'),(customer,-1,'destacado');
 perform public.reconcile_wompi_sandbox(second_order->>'reference',second_order->>'reference','closeout-two',1150000,'COP','REFUNDED');
 select id into strict second_issue from public.wompi_reconciliation_issues where reference=second_order->>'reference' and reason='reversal_review';
 assert (public.staff_reconcile_wompi_reversal(second_issue)->>'resolution')='pending_review','Descontó créditos de procedencia incierta';
 assert (select saldo from public.cupos where usuario_id=customer)=balance+7,'Alteró una donación legítima';
 assert not has_function_privilege('authenticated','public.reconcile_wompi_sandbox(text,text,text,bigint,text,text)','execute'),'Comprador puede acreditar pagos';
 raise notice 'Recuperación tardía, idempotencia, permisos y ambas ramas de reversión verificados.';
end;
$$;
rollback;
