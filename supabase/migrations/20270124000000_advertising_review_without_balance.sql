begin;

create or replace function public.submit_prepaid_advertising(p_id uuid,p_data jsonb,p_image_url text,p_daily bigint,
  p_total bigint,p_rate bigint,p_consent boolean,p_reviewed_at timestamptz default null,p_replaces uuid default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); existing public.advertising_requests%rowtype; result uuid; current_rate bigint; revision integer;
begin
  -- La revisión del contenido no requiere saldo ni habilitar cobros.
  select rate_version into current_rate from public.advertising_settings where singleton;
  if current_rate is null then raise exception 'No hay tarifas configuradas para la revisión.'; end if;
  if p_daily is null or p_daily<1 or p_daily>1000000000 or (p_total is not null and (p_total<1 or p_total>100000000000))
    or p_consent is distinct from true or p_rate is distinct from current_rate then
    raise exception 'Revisa presupuestos y acepta las tarifas vigentes.';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(uid::text,2727));
  if p_replaces is not null then
    select p.creative_version into revision from public.patrocinadores p
      join public.advertising_requests r on r.id=p.request_id where p.id=p_replaces and r.owner_id=uid
        and p.billing_model='prepaid' and p.prepaid_state<>'finished'
        and p.placement=case when p_data->>'placement'='sidebar' then 'footer' else 'listing' end;
    if not found then raise exception 'Campaña no disponible o formato diferente.' using errcode='42501'; end if;
  end if;
  select * into existing from public.advertising_requests where id=p_id;
  if found and existing.billing_model='prepaid' and existing.owner_id=uid and existing.status='pending'
    and existing.daily_budget=p_daily and existing.total_budget is not distinct from p_total
    and existing.accepted_rate_version=p_rate and existing.replaces_campaign_id is not distinct from p_replaces then
    -- The original validator checks the creative and image for an idempotent retry.
    return public.write_advertising_request(p_id,p_data||'{"duration_days":1}'::jsonb,p_image_url,null);
  end if;
  if existing.id is not null and p_reviewed_at is null then
    raise exception 'La solicitud ya existe o cambió. Actualiza la lista.'; end if;
  result:=public.write_advertising_request(p_id,p_data||'{"duration_days":1}'::jsonb,p_image_url,p_reviewed_at);
  insert into public.advertising_accounts(owner_id) values(uid) on conflict do nothing;
  update public.advertising_requests set billing_model='prepaid',daily_budget=p_daily,total_budget=p_total,
    accepted_rate_version=p_rate,terms_accepted_at=clock_timestamp(),terms_version='prepaid-local-v1',replaces_campaign_id=p_replaces,replaces_version=revision where id=result;
  return result;
end $$;

notify pgrst,'reload schema';
commit;
