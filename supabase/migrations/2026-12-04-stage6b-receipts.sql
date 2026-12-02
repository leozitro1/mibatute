begin;

create or replace function public.record_wompi_inbox(p_id uuid)
returns void language plpgsql security definer set search_path='' as $$
declare r public.wompi_topups%rowtype; inserted_id uuid; balance integer; receipt text;
begin
 select * into r from public.wompi_topups where id=p_id and state='approved';
 if not found or (r.environment<>'prod' and current_setting('app.settings.wompi_test_credits',true) is distinct from 'on')
  or not exists(select 1 from public.cupos_historial where usuario_id=r.usuario_id and referencia_id=r.id
     and concepto='recarga_wompi' and cantidad=r.credits) then return; end if;
 select saldo into balance from public.cupos where usuario_id=r.usuario_id;
 receipt:=concat(case when r.environment='test' then 'Prueba Sandbox, sin dinero real. ' end,
  'Se abonaron ',r.credits,case when r.credits=1 then ' crédito' else ' créditos' end,
  ' a tu cuenta. ',case when r.environment='test' then 'Valor simulado: ' else 'Total pagado: ' end,
  to_char(r.amount_in_cents::numeric/100,'FM999999990.00'),' ',r.currency,
  '. Nuevo saldo: ',coalesce(balance,0),' créditos. Referencia: ',r.reference,'. Consulta el historial en tu perfil.');
 insert into public.system_messages(id,title,body,created_at)
 values(r.id,'Recarga confirmada',receipt,coalesce(r.credited_at,r.created_at))
 on conflict(id) do nothing returning id into inserted_id;
 if inserted_id is not null then
  insert into public.system_message_receipts(message_id,user_id,created_at)
  values(inserted_id,r.usuario_id,coalesce(r.credited_at,r.created_at));
  -- Optional local outbox test. Never opt in to external email delivery from this migration.
  if r.environment='test' and r.package_id is not null
    and current_setting('app.settings.wompi_test_email',true)='on' then
   perform public.queue_market_email(r.usuario_id,'credits_purchase','wompi:'||r.id,'Compra de créditos confirmada',receipt);
  end if;
 end if;
end;
$$;

commit;
