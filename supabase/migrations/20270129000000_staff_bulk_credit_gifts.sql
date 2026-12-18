begin;

create or replace function public.staff_credit_gift_require_master()
returns void language plpgsql security definer set search_path='' as $$
begin
  perform public.staff_require('team');
  if not exists (select 1 from public.staff_accounts where user_id=auth.uid() and active and role='master') then
    raise exception 'Solo el Super Admin puede regalar créditos masivamente.' using errcode='42501';
  end if;
end
$$;

create or replace function public.staff_credit_gift_audience()
returns table(user_id uuid, email_ready boolean)
language sql stable security definer set search_path='' as $$
  select u.id, (a.email_confirmed_at is not null and nullif(a.email,'') is not null)
  from public.usuarios u
  join auth.users a on a.id=u.id
  where not coalesce(u.is_blocked,false) and not coalesce(u.bloqueado,false)
    and (u.ban_until is null or u.ban_until<=now())
    and not exists (select 1 from public.staff_accounts s where s.user_id=u.id)
$$;

create or replace function public.staff_prepare_credit_gift()
returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
  perform public.staff_credit_gift_require_master();
  select jsonb_build_object(
    'count',count(*),'emails',count(*) filter(where email_ready),
    'fingerprint',md5(coalesce(string_agg(user_id::text||':'||email_ready::text,',' order by user_id),'')),
    'emailEnabled',coalesce((select enabled and events->>'credits_gift'='true' from public.email_controls where id),false),
    'dailyLimit',coalesce((select daily_limit from public.email_controls where id),0))
  into result from public.staff_credit_gift_audience();
  return result;
end
$$;

create or replace function public.staff_send_credit_gift(
  p_request uuid,p_amount integer,p_reason text,p_title text,p_message text,p_fingerprint text
)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  previous public.staff_audit%rowtype;
  reason text:=trim(coalesce(p_reason,''));
  gift_title text:=trim(coalesce(p_title,''));
  message text:=trim(coalesce(p_message,''));
  sid text:=auth.jwt()->>'session_id';
  recipients uuid[];
  email_count integer;
  actual_fingerprint text;
  queued integer;
  result jsonb;
begin
  perform public.staff_credit_gift_require_master();
  perform public.staff_require_recent_mfa();
  if not exists (select 1 from jsonb_array_elements(coalesce(auth.jwt()->'amr','[]')) amr
      where amr->>'method'='password' and (amr->>'timestamp')::numeric>=extract(epoch from now()-interval '5 minutes')) then
    raise exception 'Confirma nuevamente tu contraseña.' using errcode='42501';
  end if;
  if p_request is null or p_amount is null or p_amount not between 1 and 5
    or length(reason) not between 8 and 150 or length(gift_title) not between 3 and 120
    or gift_title ~ '[[:cntrl:]]' or length(message) not between 5 and 250
    or p_fingerprint is null then
    raise exception 'Completa los datos del regalo y selecciona entre 1 y 5 créditos.';
  end if;

  perform pg_advisory_xact_lock(20270129,1);
  select * into previous from public.staff_audit where id=p_request;
  if found then
    if previous.action is distinct from 'user.credit_gift_bulk' or previous.actor_id is distinct from auth.uid()
      or previous.reason is distinct from reason or previous.changes->>'amount' is distinct from p_amount::text
      or previous.changes->>'title' is distinct from gift_title or previous.changes->>'message' is distinct from message
      or previous.changes->>'fingerprint' is distinct from p_fingerprint then
      raise exception 'Esta solicitud corresponde a un regalo diferente.';
    end if;
    return previous.changes->'result';
  end if;
  if exists (select 1 from public.staff_audit where action='user.credit_gift_bulk' and changes->>'session' = sid) then
    raise exception 'Confirma tu contraseña en una nueva sesión para otro regalo.';
  end if;

  select array_agg(user_id order by user_id),count(*) filter(where email_ready),
    md5(coalesce(string_agg(user_id::text||':'||email_ready::text,',' order by user_id),''))
  into recipients,email_count,actual_fingerprint from public.staff_credit_gift_audience();
  if actual_fingerprint is distinct from p_fingerprint then
    raise exception 'Los beneficiarios cambiaron. Revisa nuevamente el resumen.';
  end if;
  if coalesce(cardinality(recipients),0)=0 then raise exception 'No hay beneficiarios disponibles.'; end if;
  if not exists(select 1 from public.email_controls where id and enabled and events->>'credits_gift'='true') then
    raise exception 'Activa los avisos de créditos de regalo en Correos antes de realizar el envío.';
  end if;

  insert into public.cupos(usuario_id,saldo)
    select user_id,p_amount from unnest(recipients) user_id order by user_id
    on conflict(usuario_id) do update set saldo=public.cupos.saldo+excluded.saldo,updated_at=now();
  insert into public.cupos_historial(usuario_id,cantidad,concepto,referencia_id)
    select user_id,p_amount,'regalo',p_request from unnest(recipients) user_id;

  -- The existing credit notification trigger queues the gift email. Preserve the
  -- event identity, replacing its generic copy with the administrator's message.
  update public.email_outbox o
    set title=gift_title,detail=concat('Mercaremate te regaló ',p_amount,case when p_amount=1 then ' crédito.' else ' créditos.' end,
      E'\nMotivo: ',reason,E'\n',message),
      event_key='bulk-credit-gift:'||h.id
    from public.cupos_historial h
    where h.referencia_id=p_request and h.concepto='regalo'
      and o.event_key='credit-award:'||h.id and o.state='pending';
  get diagnostics queued=row_count;
  if queued<>email_count then raise exception 'No se pudieron preparar todos los correos previstos. No se entregaron créditos.'; end if;

  result:=jsonb_build_object('count',cardinality(recipients),'credits',cardinality(recipients)::bigint*p_amount,'emails',queued);
  insert into public.staff_audit(id,actor_id,action,reason,changes)
    values(p_request,auth.uid(),'user.credit_gift_bulk',reason,
      jsonb_build_object('amount',p_amount,'title',gift_title,'message',message,'fingerprint',p_fingerprint,'session',sid,'result',result));
  return result;
end
$$;
revoke all on function public.staff_credit_gift_require_master(),public.staff_credit_gift_audience(),
  public.staff_prepare_credit_gift(),public.staff_send_credit_gift(uuid,integer,text,text,text,text) from public,anon,authenticated;
grant execute on function public.staff_prepare_credit_gift(),public.staff_send_credit_gift(uuid,integer,text,text,text,text) to authenticated;

-- Bulk gifts remain eligible beyond 24 hours so the existing daily queue can
-- deliver a large campaign without discarding the remaining notifications.
do $$
declare definition text:=pg_get_functiondef('public.email_claim()'::regprocedure);
begin
  if strpos(definition,'created_at<now()-interval ''24 hours''')=0 then
    if strpos(definition,'bulk-credit-gift:')=0 then raise exception 'Revisa la función de cola de correo antes de aplicar.'; end if;
  elsif strpos(definition,'bulk-credit-gift:')=0 then
    definition:=replace(definition,'created_at<now()-interval ''24 hours''',
      '(created_at<now()-interval ''24 hours'' and event_key not like ''bulk-credit-gift:%'')');
    execute definition;
  end if;
end
$$;
-- Make the mass operation visible among credit actions in the current audit list.
do $$
declare definition text;
begin
  definition:=pg_get_functiondef('public.staff_audit_label(text,jsonb)'::regprocedure);
  if strpos(definition,'user.credit_gift_bulk')=0 then
    if strpos(definition,'when ''user.credit_compensation''')=0 then raise exception 'Revisa el catálogo de auditoría.'; end if;
    execute replace(definition,'when ''user.credit_compensation''',
      'when ''user.credit_gift_bulk'' then ''Regalo masivo de créditos'' when ''user.credit_compensation''');
  end if;
  definition:=pg_get_functiondef('public.staff_audit_group(text)'::regprocedure);
  if strpos(definition,'user.credit_gift_bulk')=0 then
    if strpos(definition,'p_action=''user.credit_compensation''')=0 then raise exception 'Revisa el filtro de auditoría.'; end if;
    execute replace(definition,'p_action=''user.credit_compensation''',
      'p_action in (''user.credit_compensation'',''user.credit_gift_bulk'')');
  end if;
end
$$;
notify pgrst,'reload schema';
commit;
