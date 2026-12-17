begin;

create table public.advertising_rate_versions (
  id bigint generated always as identity primary key,
  sidebar_impression bigint not null check(sidebar_impression>0),
  sidebar_click bigint not null check(sidebar_click>0),
  listing_impression bigint not null check(listing_impression>0),
  listing_click bigint not null check(listing_click>0),
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id)
);
insert into public.advertising_rate_versions(sidebar_impression,sidebar_click,listing_impression,listing_click)
values(1,100,2,150);
create table public.advertising_settings (
  singleton boolean primary key default true check(singleton),
  enabled boolean not null default false,
  simulation_allowed boolean not null default false,
  check(not enabled or simulation_allowed),
  rate_version bigint not null references public.advertising_rate_versions(id),
  minimum_topup bigint not null default 20000 check(minimum_topup>=20000),
  impression_window integer not null default 1800 check(impression_window between 1800 and 86400),
  click_window integer not null default 86400 check(click_window between 86400 and 604800),
  minute_limit integer not null default 300 check(minute_limit between 1 and 10000),
  visitor_limit integer not null default 60 check(visitor_limit between 1 and 1000)
);
insert into public.advertising_settings(rate_version) select id from public.advertising_rate_versions;
create table public.advertising_accounts (
  owner_id uuid primary key references auth.users(id),
  balance bigint not null default 0 check(balance>=0)
);
create table public.advertising_ledger (
  id bigint generated always as identity primary key,
  owner_id uuid not null references public.advertising_accounts(owner_id),
  campaign_id uuid references public.patrocinadores(id),
  kind text not null check(kind in ('simulated_topup','impression','click','refund','adjustment')),
  amount bigint not null check(amount<>0),
  unit_rate bigint check(unit_rate>0),
  rate_version bigint references public.advertising_rate_versions(id),
  reference text not null unique,
  balance_after bigint not null check(balance_after>=0),
  reason text,
  actor_id uuid references auth.users(id),
  created_at timestamptz not null default clock_timestamp(),
  check((kind in ('impression','click') and amount=-unit_rate and rate_version is not null and campaign_id is not null)
    or (kind='simulated_topup' and amount>0) or (kind in ('refund','adjustment') and length(reason)>=8))
);
create index advertising_ledger_owner_time on public.advertising_ledger(owner_id,created_at desc);
create index advertising_ledger_campaign_time on public.advertising_ledger(campaign_id,created_at desc);
alter table public.advertising_requests
  add column billing_model text not null default 'legacy' check(billing_model in ('legacy','prepaid')),
  add column daily_budget bigint, add column total_budget bigint,
  add column accepted_rate_version bigint references public.advertising_rate_versions(id),
  add column terms_accepted_at timestamptz, add column terms_version text,
  add column replaces_campaign_id uuid references public.patrocinadores(id),
  add column replaces_version integer;
alter table public.patrocinadores
  add column billing_model text not null default 'legacy' check(billing_model in ('legacy','prepaid')),
  add column daily_budget bigint, add column total_budget bigint,
  add column accepted_rate_version bigint references public.advertising_rate_versions(id),
  add column prepaid_state text check(prepaid_state in ('active','advertiser_paused','admin_paused','finished')),
  add column billed_total bigint not null default 0 check(billed_total>=0),
  add column billed_impressions bigint not null default 0 check(billed_impressions>=0),
  add column billed_clicks bigint not null default 0 check(billed_clicks>=0),
  add column creative_version integer not null default 0,
  add column creative_request_id uuid references public.advertising_requests(id);
alter table public.patrocinadores add constraint prepaid_budget_valid check(
  billing_model='legacy' or (request_id is not null and placement in ('footer','listing')
    and daily_budget>0 and (total_budget is null or total_budget>0) and accepted_rate_version is not null and prepaid_state is not null)
);
create table public.advertising_daily_spend (
  campaign_id uuid not null references public.patrocinadores(id), day date not null,
  amount bigint not null check(amount>=0), primary key(campaign_id,day)
);
create table public.advertising_exposures (
  token uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.patrocinadores(id),
  visitor_hash text not null,
  network_hash text not null,
  viewer_id uuid,
  issued_at timestamptz not null default clock_timestamp(),
  expires_at timestamptz not null default (clock_timestamp()+interval '10 minutes')
);
create index advertising_exposure_expiry on public.advertising_exposures(expires_at);
create index advertising_exposure_visitor on public.advertising_exposures(visitor_hash,issued_at);
create table public.advertising_event_receipts (
  token uuid not null, kind text not null check(kind in ('impression','click')),
  campaign_id uuid not null references public.patrocinadores(id),
  visitor_hash text not null, network_hash text not null, accepted_at timestamptz not null default clock_timestamp(),
  ledger_id bigint not null references public.advertising_ledger(id),
  primary key(token,kind)
);
create index advertising_receipt_dedup on public.advertising_event_receipts(campaign_id,visitor_hash,kind,accepted_at desc);
create index advertising_receipt_network on public.advertising_event_receipts(campaign_id,network_hash,kind,accepted_at desc);
create table public.advertising_review_log (
  id bigint generated always as identity primary key, actor_id uuid references auth.users(id),
  action text not null, target_id uuid, reason text, details jsonb not null default '{}',
  created_at timestamptz not null default clock_timestamp()
);
create table public.advertising_suspicious_events (
  id bigint generated always as identity primary key, campaign_id uuid,
  reason text not null, created_at timestamptz not null default clock_timestamp()
);
create index advertising_suspicious_time on public.advertising_suspicious_events(created_at);
create table public.advertising_network_limits (
  network_hash text not null, minute bigint not null, count integer not null,
  primary key(network_hash,minute)
);
create index advertising_network_expiry on public.advertising_network_limits(minute);
create table public.advertising_activity_limits (
  bucket bigint primary key, count integer not null default 0 check(count>=0)
);
do $$
declare t text;
begin
  foreach t in array array['advertising_rate_versions','advertising_settings','advertising_accounts',
    'advertising_ledger','advertising_daily_spend','advertising_exposures','advertising_event_receipts','advertising_review_log',
    'advertising_suspicious_events','advertising_activity_limits','advertising_network_limits'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on public.%I from public,anon,authenticated',t);
  end loop;
end $$;
create function public.advertising_immutable() returns trigger language plpgsql set search_path='' as $$
begin raise exception 'El historial financiero es inmutable.' using errcode='42501'; end $$;
create trigger immutable_advertising_ledger before update or delete on public.advertising_ledger
for each row execute function public.advertising_immutable();
create trigger immutable_advertising_rates before update or delete on public.advertising_rate_versions
for each row execute function public.advertising_immutable();
create trigger immutable_advertising_audit before update or delete on public.advertising_review_log
for each row execute function public.advertising_immutable();

create function public.advertising_master() returns void language plpgsql security definer set search_path='' as $$
begin
  perform public.staff_require('sponsors');
  if not exists(select 1 from public.staff_accounts where user_id=auth.uid() and role='master' and active) then
    raise exception 'Solo Super Admin.' using errcode='42501';
  end if;
end $$;
create function public.advertising_audit(p_action text,p_target uuid,p_reason text,p_details jsonb)
returns void language sql security definer set search_path='' as $$
  insert into public.advertising_review_log(actor_id,action,target_id,reason,details)
  values(auth.uid(),p_action,p_target,p_reason,p_details)
$$;
create function public.advertising_config() returns jsonb language sql stable security definer set search_path='' as $$
  select to_jsonb(s)||jsonb_build_object('rates',to_jsonb(r)) from public.advertising_settings s
  join public.advertising_rate_versions r on r.id=s.rate_version where s.singleton
$$;
create function public.advertising_public_rates() returns jsonb language sql stable security definer set search_path='' as $$
  select jsonb_build_object('enabled',s.enabled,'simulation_allowed',s.simulation_allowed,'minimum_topup',s.minimum_topup,'rates',to_jsonb(r))
  from public.advertising_settings s join public.advertising_rate_versions r on r.id=s.rate_version where s.singleton
$$;

-- The previous request validator remains responsible for creative validation and submission limits.
create function public.submit_prepaid_advertising(p_id uuid,p_data jsonb,p_image_url text,p_daily bigint,
  p_total bigint,p_rate bigint,p_consent boolean,p_reviewed_at timestamptz default null,p_replaces uuid default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); existing public.advertising_requests%rowtype; result uuid; current_rate bigint; revision integer;
begin
  if not exists(select 1 from public.advertising_settings where singleton and enabled and simulation_allowed) then
    raise exception 'La contratación de publicidad prepago está deshabilitada.';
  end if;
  select rate_version into current_rate from public.advertising_settings where singleton;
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
revoke execute on function public.submit_advertising_request(uuid,jsonb,text),
  public.resubmit_advertising_request(uuid,jsonb,text,timestamptz) from authenticated,anon,public;

alter function public.staff_prepare_advertising_campaign(uuid) rename to advertising_prepare_legacy;
revoke all on function public.advertising_prepare_legacy(uuid) from public,anon,authenticated;
create function public.staff_prepare_advertising_campaign(p_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r public.advertising_requests%rowtype; p public.patrocinadores%rowtype; result jsonb;
begin
  perform public.advertising_master();
  select * into r from public.advertising_requests where id=p_id for update;
  if not found or r.status<>'approved' or r.owner_id=auth.uid() then raise exception 'Solicitud no disponible.'; end if;
  if r.billing_model='legacy' then
    select * into p from public.patrocinadores where request_id=p_id;
    if not found then raise exception 'Las solicitudes nuevas deben usar prepago.'; end if;
    return to_jsonb(p);
  end if;
  if r.replaces_campaign_id is not null then
    select * into p from public.patrocinadores where id=r.replaces_campaign_id for update;
    if found and p.creative_request_id=r.id then return to_jsonb(p); end if;
    if not found or p.billing_model<>'prepaid' or p.prepaid_state='finished' or p.creative_version is distinct from r.replaces_version
      or (r.total_budget is not null and r.total_budget<p.billed_total)
      or not exists(select 1 from public.advertising_requests where id=p.request_id and owner_id=r.owner_id) then
      raise exception 'Campaña no disponible para revisión.';
    end if;
    perform set_config('app.advertising_review','approved',true);
    update public.patrocinadores set texto=r.data->>'title',descripcion=r.data->>'description',
      imagen_url=r.image_url,mobile_image_url='',creative_assets='[]',enlace=r.data->>'link',
      brand=r.data->>'brand',price=case when r.data->>'placement'='listing' then (r.data->>'price')::bigint end,
      placement=case when r.data->>'placement'='sidebar' then 'footer' else 'listing' end,
      ad_city=r.data->>'city',ad_locality=r.data->>'locality',
      target_locations=jsonb_build_array(jsonb_build_object('city',r.data->>'city','locality',r.data->>'locality')),
      target_categories=jsonb_build_array(r.data->>'category'),
      daily_budget=r.daily_budget,total_budget=r.total_budget,accepted_rate_version=r.accepted_rate_version,
      creative_version=creative_version+1,creative_request_id=r.id,updated_at=clock_timestamp() where id=p.id returning * into p;
  else
    select * into p from public.patrocinadores where request_id=p_id;
    if found then return to_jsonb(p); end if;
    perform set_config('app.advertising_review','approved',true);
    result:=public.advertising_prepare_legacy(p_id);
    update public.patrocinadores set billing_model='prepaid',daily_budget=r.daily_budget,total_budget=r.total_budget,
      accepted_rate_version=r.accepted_rate_version,prepaid_state='admin_paused',creative_request_id=r.id,
      ad_time_left=null,starts_at=null,ends_at=null where request_id=p_id returning * into p;
  end if;
  perform public.advertising_audit('creative_approved',p.id,'Moderación de solicitud',jsonb_build_object('request_id',p_id));
  return to_jsonb(p);
end $$;

-- Aprobaciones y operaciones específicas son las únicas vías para modificar campañas prepago.
create function public.guard_prepaid_campaign() returns trigger language plpgsql set search_path='' as $$
begin
  if tg_op='INSERT' then
    -- ON CONFLICT ejecuta primero el disparador de inserción.
    if exists(select 1 from public.patrocinadores where id=new.id) and new.placement<>'hero' then return new; end if;
    if new.placement='hero' or current_setting('app.advertising_review',true) is distinct from 'approved' then
      raise exception 'Crea campañas comerciales mediante una solicitud prepago.';
    end if;
  else
    if old.billing_model='legacy' and old.request_id is not null
      and (to_jsonb(new)-array['activo','starts_at','ends_at','ad_time_left','paused_by_advertiser','updated_at','payment_confirmed_at','impresiones','clics'])
       is distinct from
      (to_jsonb(old)-array['activo','starts_at','ends_at','ad_time_left','paused_by_advertiser','updated_at','payment_confirmed_at','impresiones','clics'])
      and coalesce(current_setting('app.advertising_review',true),'')<>'approved' then
      raise exception 'Los cambios de contenido requieren una nueva solicitud de revisión.';
    end if;
    if new.placement='hero' and new.activo and not old.activo then
      raise exception 'El banner principal es institucional.';
    end if;
    if old.billing_model='prepaid' and (to_jsonb(new)-'impresiones'-'clics')=(to_jsonb(old)-'impresiones'-'clics') then return new; end if;
    if (old.billing_model='prepaid' or new.billing_model='prepaid')
      and coalesce(current_setting('app.advertising_review',true),'') not in ('approved','state','terms') then
      raise exception 'Los cambios prepago requieren revisión o una acción autorizada.';
    end if;
  end if;
  return new;
end $$;
create trigger guard_prepaid_campaign before insert or update on public.patrocinadores
for each row execute function public.guard_prepaid_campaign();

create or replace function public.queue_advertising_approval_email() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  perform public.queue_market_email(new.owner_id,'advertising_approved','advertising-approved:'||new.id,
    'Aprobamos tu anuncio',case when new.billing_model='prepaid'
      then format('Tu anuncio «%s» fue aprobado. Su publicación depende de la habilitación y del saldo publicitario.',new.data->>'title')
      else format('Tu anuncio «%s» fue aprobado. El equipo se pondrá en contacto contigo para coordinar el pago.',new.data->>'title') end);
  return new;
end $$;

-- El disparador histórico de duración sigue gestionando las campañas antiguas.
do $patch$
declare definition text:=pg_get_functiondef('public.track_advertising_active_time()'::regprocedure);
begin
  if strpos(definition,'begin')=0 then raise exception 'No se encontró el disparador de vigencia.'; end if;
  execute replace(definition,'begin','begin
  if new.billing_model=''prepaid'' then return new; end if;');
end $patch$;

create or replace function public.public_sponsor_slots(p_city text default '',p_locality text default '',
  p_category text default '',p_seed uuid default null)
returns jsonb language sql stable security definer set search_path='' as $$
  with eligible as (
    select p.* from public.patrocinadores p cross join public.advertising_settings s
    left join public.advertising_accounts a on a.owner_id=(select owner_id from public.advertising_requests where id=p.request_id)
    left join public.advertising_daily_spend d on d.campaign_id=p.id and d.day=(now() at time zone 'America/Bogota')::date
    join public.advertising_rate_versions rate on rate.id=s.rate_version
    where s.singleton and p.placement in ('footer','listing') and p.activo
      and ((p.billing_model='legacy' and (p.request_id is null or p.payment_confirmed_at is not null)
        and (p.starts_at is null or p.starts_at<=now()) and (p.ends_at is null or p.ends_at>now()))
      or (p.billing_model='prepaid' and s.enabled and p.prepaid_state='active'
        and p.accepted_rate_version=s.rate_version
        and a.balance>=case when p.placement='footer' then rate.sidebar_impression else rate.listing_impression end
        and (p.total_budget is null or p.total_budget-p.billed_total>=case when p.placement='footer' then rate.sidebar_impression else rate.listing_impression end)
        and p.daily_budget-coalesce(d.amount,0)>=case when p.placement='footer' then rate.sidebar_impression else rate.listing_impression end))
      and case when p.request_id is null then
        p.target_categories='[]' or coalesce(p_category,'') in ('','Todo')
          or public.catalog_campaign_category_matches(p.target_categories,p_category)
        when coalesce(p_category,'') in ('','Todo') then exists(select 1 from public.advertising_requests r
          where r.id=p.request_id and r.data->'show_on_home'='true'::jsonb)
        when exists(select 1 from public.market_product_categories c where p.target_categories ? c.filter_key)
          then p.target_categories ? p_category
        else public.catalog_campaign_category_matches(p.target_categories,p_category) end
      and (p.target_locations='[]' or exists(select 1 from jsonb_array_elements(p.target_locations) z
        where z->>'city'=left(coalesce(p_city,''),100) and (coalesce(p_locality,'') in ('','Todas')
          or coalesce(z->>'locality','')='' or z->>'locality'=left(p_locality,100))))
  ), sampled as (
    select p.*,row_number() over(partition by placement order by md5(id::text||coalesce(p_seed::text,''))) as n from eligible p
  )
  select coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) from (
    select id,texto,descripcion,imagen_url,mobile_image_url,creative_assets,enlace,placement,position,badge,
      button_text,destination,brand,price,ad_city,ad_locality,billing_model
    from sampled where n<=6 order by placement,position,n
  ) r
$$;

-- Las capacidades de exposición se emiten únicamente para resultados elegibles del selector.
-- El visitante debe consentir y aportar un identificador aleatorio propio, nunca una huella.
create function public.serve_prepaid_sponsor_slots(p_city text,p_locality text,p_category text,p_seed uuid,p_visitor uuid,p_consent boolean,p_viewer uuid,p_network text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare items jsonb; item jsonb; result jsonb:='[]'; tok uuid; vh text; cfg public.advertising_settings%rowtype;
  bucket_id bigint; used integer; network_count integer; moment timestamptz:=clock_timestamp();
begin
  items:=public.public_sponsor_slots(p_city,p_locality,p_category,p_seed);
  select * into cfg from public.advertising_settings where singleton;
  if not cfg.enabled or not cfg.simulation_allowed or p_consent is distinct from true or p_visitor is null or coalesce(current_setting('request.headers',true),'{}')::jsonb->>'dnt'='1'
    or coalesce(current_setting('request.headers',true),'{}')::jsonb->>'sec-gpc'='1'
    or coalesce(current_setting('request.headers',true),'{}')::jsonb->>'user-agent' ~* '(bot|crawler|spider|headless|curl|wget)' then return items; end if;
  if coalesce(p_network,'') !~ '^[a-f0-9]{64}$' then return items; end if;
  bucket_id:=floor(extract(epoch from moment)/60)::bigint;
  insert into public.advertising_network_limits(network_hash,minute,count) values(p_network,bucket_id,1)
    on conflict(network_hash,minute) do update set count=public.advertising_network_limits.count+1
      where public.advertising_network_limits.count<cfg.visitor_limit returning count into network_count;
  if not found then return items; end if;
  delete from public.advertising_network_limits where (network_hash,minute) in
    (select network_hash,minute from public.advertising_network_limits where minute<bucket_id-1440 limit 100);
  vh:=md5(p_visitor::text);
  bucket_id:=floor(extract(epoch from moment)/60)::bigint;
  insert into public.advertising_activity_limits(bucket) values(bucket_id) on conflict do nothing;
  update public.advertising_activity_limits set count=count+1 where bucket=bucket_id and count<cfg.minute_limit returning count into used;
  if not found then return items; end if;
  if (select count(*) from public.advertising_exposures where visitor_hash=vh and issued_at>moment-interval '1 minute')>=cfg.visitor_limit then
    return items;
  end if;
  for item in select value from jsonb_array_elements(items) loop
    tok:=null;
    if item->>'billing_model'='prepaid' then
      select token into tok from public.advertising_exposures where campaign_id=(item->>'id')::uuid
        and visitor_hash=vh and viewer_id is not distinct from p_viewer and expires_at>moment+interval '30 seconds' order by issued_at desc limit 1;
      if tok is null then
        insert into public.advertising_exposures(campaign_id,visitor_hash,network_hash,viewer_id)
          values((item->>'id')::uuid,vh,p_network,p_viewer) returning token into tok;
      end if;
    end if;
    result:=result||jsonb_build_array(item||jsonb_build_object('exposure_token',tok));
  end loop;
  -- Limpieza acotada de datos técnicos. El libro financiero nunca se depura aquí.
  delete from public.advertising_exposures where token in
    (select token from public.advertising_exposures where expires_at<moment-interval '1 day' limit 100);
  delete from public.advertising_event_receipts where (token,kind) in
    (select token,kind from public.advertising_event_receipts where accepted_at<moment-interval '8 days' limit 100);
  delete from public.advertising_activity_limits where bucket>=0 and bucket<bucket_id-1440;
  return result;
end $$;

create function public.charge_prepaid_sponsor_event(p_token uuid,p_kind text,p_visible boolean,p_continuous_ms integer)
returns text language plpgsql security definer set search_path='' as $$
declare e public.advertising_exposures%rowtype; p public.patrocinadores%rowtype; cfg public.advertising_settings%rowtype;
  rates public.advertising_rate_versions%rowtype; owner uuid; bal bigint; rate bigint; spent bigint; entry bigint;
  moment timestamptz:=clock_timestamp(); win integer; day_start timestamptz;
begin
  if p_kind not in ('impression','click') or p_kind is null then return 'invalid'; end if;
  select * into e from public.advertising_exposures where token=p_token and expires_at>moment;
  if not found or e.viewer_id is distinct from auth.uid() then return 'invalid'; end if;
  if p_kind='impression' and (p_visible is distinct from true or coalesce(p_continuous_ms,0)<1000
      or moment-e.issued_at<interval '1 second') then return 'invalid'; end if;
  select r.owner_id into owner from public.patrocinadores c join public.advertising_requests r on r.id=c.request_id
    where c.id=e.campaign_id;
  if owner is null or owner=auth.uid() or exists(select 1 from public.staff_accounts where user_id=auth.uid() and active) then return 'owner'; end if;
  if coalesce(current_setting('request.headers',true),'{}')::jsonb->>'user-agent' ~* '(bot|crawler|spider|headless|curl|wget)' then return 'automated'; end if;
  if coalesce(current_setting('request.headers',true),'{}')::jsonb->>'dnt'='1' or coalesce(current_setting('request.headers',true),'{}')::jsonb->>'sec-gpc'='1' then return 'privacy'; end if;
  -- Una sola fila serializa todas las campañas del anunciante.
  select balance into bal from public.advertising_accounts where owner_id=owner for update;
  if not found then return 'balance'; end if;
  select * into p from public.patrocinadores where id=e.campaign_id for update;
  select * into cfg from public.advertising_settings where singleton for share;
  moment:=clock_timestamp();
  if e.expires_at<=moment then return 'invalid'; end if;
  if not cfg.enabled or not cfg.simulation_allowed or not p.activo or p.billing_model<>'prepaid' or p.prepaid_state<>'active'
    or p.placement not in ('footer','listing') or p.accepted_rate_version<>cfg.rate_version
    or not exists(select 1 from public.advertising_requests where id=p.request_id and status='approved') then return 'inactive'; end if;
  if exists(select 1 from public.advertising_event_receipts where token=p_token and kind=p_kind) then return 'duplicate'; end if;
  win:=case when p_kind='impression' then cfg.impression_window else cfg.click_window end;
  if exists(select 1 from public.advertising_event_receipts where campaign_id=p.id and (visitor_hash=e.visitor_hash or network_hash=e.network_hash)
    and kind=p_kind and accepted_at>moment-make_interval(secs=>win)) then return 'duplicate'; end if;
  select * into rates from public.advertising_rate_versions where id=p.accepted_rate_version;
  rate:=case when p.placement='footer' and p_kind='impression' then rates.sidebar_impression
    when p.placement='footer' then rates.sidebar_click when p_kind='impression' then rates.listing_impression else rates.listing_click end;
  day_start:=date_trunc('day',moment at time zone 'America/Bogota') at time zone 'America/Bogota';
  select coalesce((select amount from public.advertising_daily_spend where campaign_id=p.id
    and day=(day_start at time zone 'America/Bogota')::date),0) into spent;
  if bal<rate then return 'balance'; end if;
  if spent+rate>p.daily_budget then return 'daily'; end if;
  if p.total_budget is not null and p.billed_total+rate>p.total_budget then return 'total'; end if;
  update public.advertising_accounts set balance=balance-rate where owner_id=owner returning balance into bal;
  insert into public.advertising_ledger(owner_id,campaign_id,kind,amount,unit_rate,rate_version,reference,balance_after)
    values(owner,p.id,p_kind,-rate,rate,rates.id,'event:'||p_token||':'||p_kind,bal) returning id into entry;
  insert into public.advertising_daily_spend(campaign_id,day,amount)
    values(p.id,(day_start at time zone 'America/Bogota')::date,rate)
    on conflict(campaign_id,day) do update set amount=public.advertising_daily_spend.amount+excluded.amount;
  insert into public.advertising_event_receipts(token,kind,campaign_id,visitor_hash,network_hash,accepted_at,ledger_id)
    values(p_token,p_kind,p.id,e.visitor_hash,e.network_hash,moment,entry);
  perform set_config('app.advertising_review','state',true);
  update public.patrocinadores set billed_total=billed_total+rate,
    billed_impressions=billed_impressions+case when p_kind='impression' then 1 else 0 end,
    billed_clicks=billed_clicks+case when p_kind='click' then 1 else 0 end where id=p.id;
  return 'charged';
end $$;

-- No se conceden operaciones de crédito a usuarios. Solo un operador SQL local puede simular fondos.
create function public.local_simulate_advertising_topup(p_owner uuid,p_amount bigint,p_reference text)
returns bigint language plpgsql security definer set search_path='' as $$
declare bal bigint; prior public.advertising_ledger%rowtype;
begin
  if not (select simulation_allowed from public.advertising_settings where singleton) then
    raise exception 'La simulación local está deshabilitada.'; end if;
  if p_amount is null or p_amount<(select minimum_topup from public.advertising_settings where singleton) or p_amount>100000000000 or length(coalesce(p_reference,''))<8 then
    raise exception 'Recarga simulada inválida.'; end if;
  insert into public.advertising_accounts(owner_id) values(p_owner) on conflict do nothing;
  select balance into bal from public.advertising_accounts where owner_id=p_owner for update;
  select * into prior from public.advertising_ledger where reference='simulation:'||p_reference;
  if found then
    if prior.owner_id<>p_owner or prior.amount<>p_amount then raise exception 'Referencia incompatible.'; end if;
    return prior.balance_after;
  end if;
  update public.advertising_accounts set balance=balance+p_amount where owner_id=p_owner returning balance into bal;
  insert into public.advertising_ledger(owner_id,kind,amount,reference,balance_after,reason)
    values(p_owner,'simulated_topup',p_amount,'simulation:'||p_reference,bal,'Simulación local');
  return bal;
end $$;

create function public.my_toggle_prepaid_campaign(p_id uuid,p_active boolean) returns void
language plpgsql security definer set search_path='' as $$
declare p public.patrocinadores%rowtype;
begin
  if auth.uid() is null or not exists(select 1 from auth.users where id=auth.uid() and email_confirmed_at is not null)
    or exists(select 1 from public.usuarios where id=auth.uid() and (is_blocked or bloqueado or ban_until>now())) then
    raise exception 'Cuenta no habilitada.' using errcode='42501'; end if;
  select c.* into p from public.patrocinadores c join public.advertising_requests r on r.id=c.request_id
    where c.id=p_id and r.owner_id=auth.uid() and c.billing_model='prepaid' for update of c;
  if not found or p.prepaid_state not in ('active','advertiser_paused') then raise exception 'Acción no disponible.'; end if;
  if p_active and p.accepted_rate_version<>(select rate_version from public.advertising_settings where singleton) then
    raise exception 'Acepta las tarifas vigentes antes de reactivar.'; end if;
  perform set_config('app.advertising_review','state',true);
  update public.patrocinadores set activo=p_active,prepaid_state=case when p_active then 'active' else 'advertiser_paused' end,
    updated_at=clock_timestamp() where id=p_id;
  perform public.advertising_audit('advertiser_state',p_id,'Acción del anunciante',jsonb_build_object('active',p_active));
end $$;

create function public.my_accept_prepaid_rates(p_id uuid,p_version bigint,p_consent boolean) returns void
language plpgsql security definer set search_path='' as $$
begin
  if p_consent is distinct from true or p_version is distinct from
    (select rate_version from public.advertising_settings where singleton) then raise exception 'Tarifa no aceptada.'; end if;
  perform set_config('app.advertising_review','terms',true);
  update public.patrocinadores c set accepted_rate_version=p_version,updated_at=clock_timestamp()
    from public.advertising_requests r where c.id=p_id and c.request_id=r.id and r.owner_id=auth.uid()
      and c.billing_model='prepaid' and c.prepaid_state<>'finished';
  if not found then raise exception 'Campaña no disponible.' using errcode='42501'; end if;
  perform public.advertising_audit('rates_accepted',p_id,'Aceptación de tarifas',jsonb_build_object('version',p_version));
end $$;

create function public.staff_prepaid_state(p_id uuid,p_state text,p_reason text) returns void
language plpgsql security definer set search_path='' as $$
begin
  perform public.advertising_master();
  if p_state not in ('active','admin_paused','finished') or length(coalesce(trim(p_reason),''))<8 then
    raise exception 'Indica estado y motivo.'; end if;
  perform set_config('app.advertising_review','state',true);
  update public.patrocinadores set activo=(p_state='active'),prepaid_state=p_state,updated_at=clock_timestamp()
    where id=p_id and billing_model='prepaid' and prepaid_state<>'finished'
      and (p_state<>'active' or accepted_rate_version=(select rate_version from public.advertising_settings where singleton));
  if not found then raise exception 'Campaña no disponible o tarifas pendientes de aceptación.'; end if;
  perform public.advertising_audit('staff_state',p_id,p_reason,jsonb_build_object('state',p_state));
end $$;

alter table public.advertising_ledger add column reverses_id bigint references public.advertising_ledger(id);
create index advertising_ledger_reverses on public.advertising_ledger(reverses_id) where reverses_id is not null;

create function public.staff_advertising_settings(p_config jsonb,p_reason text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare s public.advertising_settings%rowtype; r public.advertising_rate_versions%rowtype; v bigint;
begin
  perform public.advertising_master();
  if length(coalesce(trim(p_reason),''))<8 then raise exception 'Indica el motivo.'; end if;
  select * into s from public.advertising_settings where singleton for update;
  select * into r from public.advertising_rate_versions where id=s.rate_version;
  if (p_config->>'sidebar_impression')::bigint is distinct from r.sidebar_impression
    or (p_config->>'sidebar_click')::bigint is distinct from r.sidebar_click
    or (p_config->>'listing_impression')::bigint is distinct from r.listing_impression
    or (p_config->>'listing_click')::bigint is distinct from r.listing_click then
    insert into public.advertising_rate_versions(sidebar_impression,sidebar_click,listing_impression,listing_click,created_by)
      values((p_config->>'sidebar_impression')::bigint,(p_config->>'sidebar_click')::bigint,
      (p_config->>'listing_impression')::bigint,(p_config->>'listing_click')::bigint,auth.uid()) returning id into v;
  else v:=s.rate_version; end if;
  update public.advertising_settings set enabled=(p_config->>'enabled')::boolean,rate_version=v,
    minimum_topup=(p_config->>'minimum_topup')::bigint,impression_window=(p_config->>'impression_window')::integer,
    click_window=(p_config->>'click_window')::integer,minute_limit=(p_config->>'minute_limit')::integer,
    visitor_limit=(p_config->>'visitor_limit')::integer where singleton;
  perform public.advertising_audit('settings',null,p_reason,p_config||jsonb_build_object('rate_version',v));
  return public.advertising_config();
end $$;

create function public.staff_advertising_correction(p_owner uuid,p_kind text,p_amount bigint,p_reference text,
  p_reason text,p_original bigint default null) returns bigint
language plpgsql security definer set search_path='' as $$
declare bal bigint; prior public.advertising_ledger%rowtype; original public.advertising_ledger%rowtype; refunded bigint;
begin
  perform public.advertising_master();
  if not (select simulation_allowed from public.advertising_settings where singleton) then
    raise exception 'La simulación local está deshabilitada.'; end if;
  if p_owner=auth.uid() or p_owner is null or p_kind not in ('refund','adjustment') or p_amount is null or p_amount=0
    or abs(p_amount::numeric)>100000000000 or length(coalesce(trim(p_reason),''))<8
    or length(coalesce(p_reference,'')) not between 8 and 100 then raise exception 'Corrección inválida.'; end if;
  select balance into bal from public.advertising_accounts where owner_id=p_owner for update;
  if not found then raise exception 'Cuenta no disponible.'; end if;
  select * into prior from public.advertising_ledger where reference='correction:'||p_reference;
  if found then
    if prior.owner_id<>p_owner or prior.amount<>p_amount or prior.kind<>p_kind or prior.reverses_id is distinct from p_original
      or prior.reason<>p_reason then raise exception 'Referencia incompatible.'; end if;
    return prior.balance_after;
  end if;
  if p_kind='refund' then
    select * into original from public.advertising_ledger where id=p_original and owner_id=p_owner and kind in ('impression','click');
    if not found or p_amount<=0 then raise exception 'Movimiento original inválido.'; end if;
    select coalesce(sum(amount),0) into refunded from public.advertising_ledger where reverses_id=p_original and kind='refund';
    if refunded+p_amount> -original.amount then raise exception 'La devolución supera el consumo.'; end if;
  elsif p_original is not null then raise exception 'Referencia original solo para devoluciones.'; end if;
  if bal::numeric+p_amount<0 then raise exception 'Saldo insuficiente.'; end if;
  update public.advertising_accounts set balance=balance+p_amount where owner_id=p_owner returning balance into bal;
  insert into public.advertising_ledger(owner_id,campaign_id,kind,amount,reference,balance_after,reason,actor_id,reverses_id)
    values(p_owner,original.campaign_id,p_kind,p_amount,'correction:'||p_reference,bal,p_reason,auth.uid(),p_original);
  perform public.advertising_audit('financial_correction',p_owner,p_reason,
    jsonb_build_object('reference',p_reference,'amount',p_amount,'original',p_original,'kind',p_kind));
  return bal;
end $$;

create function public.my_prepaid_summary() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=auth.uid();
begin
  if uid is null then raise exception 'Inicia sesión.' using errcode='42501'; end if;
  return jsonb_build_object('balance',coalesce((select balance from public.advertising_accounts where owner_id=uid),0),
    'rates',public.advertising_public_rates(),
    'active',(select count(*) from public.patrocinadores p join public.advertising_requests r on r.id=p.request_id
      where r.owner_id=uid and p.billing_model='prepaid' and p.prepaid_state='active'),
    'campaigns',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'request_id',p.request_id,
      'state',case when p.prepaid_state<>'active' then p.prepaid_state
        when p.accepted_rate_version<>(select rate_version from public.advertising_settings where singleton) then 'rates'
        when not (select enabled from public.advertising_settings where singleton) then 'disabled'
        when p.total_budget is not null and p.billed_total>=p.total_budget then 'total'
        when coalesce(a.balance,0)=0 then 'balance'
        when coalesce(d.spent,0)>=p.daily_budget then 'daily' else 'active' end,
      'daily_budget',p.daily_budget,'total_budget',p.total_budget,'rate_version',p.accepted_rate_version,
      'impressions',p.billed_impressions,'clicks',p.billed_clicks,'total',p.billed_total,
      'today',coalesce(d.spent,0),'impression_spend',coalesce(d.views,0),'click_spend',coalesce(d.clicks,0)))
      from public.patrocinadores p join public.advertising_requests r on r.id=p.request_id
      left join public.advertising_accounts a on a.owner_id=r.owner_id
      left join lateral (select sum(-amount) spent,sum(-amount) filter(where kind='impression') views,
        sum(-amount) filter(where kind='click') clicks from public.advertising_ledger
        where campaign_id=p.id and kind in ('impression','click')
          and created_at>=(date_trunc('day',now() at time zone 'America/Bogota') at time zone 'America/Bogota')) d on true
      where r.owner_id=uid and p.billing_model='prepaid'),'[]'::jsonb));
end $$;

create function public.my_advertising_movements(p_before bigint default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  if auth.uid() is null then raise exception 'Inicia sesión.' using errcode='42501'; end if;
  return coalesce((select jsonb_agg(to_jsonb(l) order by l.id desc) from
    (select id,campaign_id,kind,amount,unit_rate,rate_version,reference,balance_after,reason,created_at
      from public.advertising_ledger where owner_id=auth.uid() and (p_before is null or id<p_before)
      order by id desc limit 50) l),'[]'::jsonb);
end $$;

create function public.staff_advertising_finance(p_section text,p_before bigint default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  perform public.advertising_master();
  case p_section
    when 'settings' then return public.advertising_config();
    when 'ledger' then return coalesce((select jsonb_agg(to_jsonb(l) order by l.id desc) from
      (select * from public.advertising_ledger where p_before is null or id<p_before order by id desc limit 50) l),'[]'::jsonb);
    when 'accounts' then return coalesce((select jsonb_agg(to_jsonb(a)) from
      (select * from public.advertising_accounts order by owner_id limit 100) a),'[]'::jsonb);
    when 'suspicious' then return coalesce((select jsonb_agg(to_jsonb(e) order by id desc) from
      (select * from public.advertising_suspicious_events order by id desc limit 100) e),'[]'::jsonb);
    when 'legacy_banner' then return coalesce((select jsonb_agg(to_jsonb(p)) from
      (select id,texto,request_id,activo,payment_confirmed_at,starts_at,ends_at,ad_time_left
        from public.patrocinadores where placement='hero' order by created_at desc limit 100) p),'[]'::jsonb);
    when 'statistics' then return (select jsonb_build_object('impressions',coalesce(sum(billed_impressions),0),
      'clicks',coalesce(sum(billed_clicks),0),'consumption',coalesce(sum(billed_total),0),
      'campaigns',count(*)) from public.patrocinadores where billing_model='prepaid');
    when 'audit' then return coalesce((select jsonb_agg(to_jsonb(a) order by id desc) from
      (select * from public.advertising_review_log where p_before is null or id<p_before order by id desc limit 50) a),'[]'::jsonb);
    else raise exception 'Sección no disponible.';
  end case;
end $$;

revoke all on function public.advertising_immutable(),public.guard_prepaid_campaign(),
  public.advertising_master(),public.advertising_audit(text,uuid,text,jsonb),public.advertising_config(),
  public.local_simulate_advertising_topup(uuid,bigint,text) from public,anon,authenticated;
revoke all on function public.advertising_public_rates(),
  public.submit_prepaid_advertising(uuid,jsonb,text,bigint,bigint,bigint,boolean,timestamptz,uuid),
  public.staff_prepare_advertising_campaign(uuid),public.serve_prepaid_sponsor_slots(text,text,text,uuid,uuid,boolean,uuid,text),
  public.charge_prepaid_sponsor_event(uuid,text,boolean,integer),public.my_toggle_prepaid_campaign(uuid,boolean),
  public.my_accept_prepaid_rates(uuid,bigint,boolean),public.staff_prepaid_state(uuid,text,text),
  public.staff_advertising_settings(jsonb,text),public.staff_advertising_correction(uuid,text,bigint,text,text,bigint),
  public.my_prepaid_summary(),public.my_advertising_movements(bigint),public.staff_advertising_finance(text,bigint)
  from public,anon,authenticated;
grant execute on function public.advertising_public_rates(),
  public.charge_prepaid_sponsor_event(uuid,text,boolean,integer) to anon,authenticated;
grant execute on function public.submit_prepaid_advertising(uuid,jsonb,text,bigint,bigint,bigint,boolean,timestamptz,uuid),
  public.staff_prepare_advertising_campaign(uuid),public.my_toggle_prepaid_campaign(uuid,boolean),
  public.my_accept_prepaid_rates(uuid,bigint,boolean),public.staff_prepaid_state(uuid,text,text),
  public.staff_advertising_settings(jsonb,text),public.staff_advertising_correction(uuid,text,bigint,text,text,bigint),
  public.my_prepaid_summary(),public.my_advertising_movements(bigint),public.staff_advertising_finance(text,bigint)
  to authenticated;
create function public.prepaid_campaign_info(p_id uuid,p_detail boolean default true) returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object('id',p.id,'billing_model','prepaid','manual_state',p.prepaid_state,'state',case
    when p.prepaid_state<>'active' then p.prepaid_state
    when p.accepted_rate_version<>s.rate_version then 'rates'
    when not s.enabled then 'disabled'
    when p.total_budget is not null and p.billed_total>=p.total_budget then 'total'
    when coalesce(a.balance,0)=0 then 'balance'
    when coalesce(ds.amount,0)>=p.daily_budget then 'daily' else 'active' end,
    'daily_budget',p.daily_budget,'total_budget',p.total_budget,'rate_version',p.accepted_rate_version,
    'current_rate_version',s.rate_version,'impressions',p.impresiones,'clicks',p.clics,
    'billed_impressions',p.billed_impressions,'billed_clicks',p.billed_clicks,'total',p.billed_total,
    'today',coalesce(ds.amount,0),'impression_spend',coalesce(d.views,0),'click_spend',coalesce(d.clicks,0),
    'total_impression_spend',coalesce(d.all_views,0),'total_click_spend',coalesce(d.all_clicks,0))
  from public.patrocinadores p join public.advertising_requests r on r.id=p.request_id
  cross join public.advertising_settings s left join public.advertising_accounts a on a.owner_id=r.owner_id
  left join public.advertising_daily_spend ds on ds.campaign_id=p.id and ds.day=(now() at time zone 'America/Bogota')::date
  left join lateral (
    select sum(-amount) filter(where created_at>=(date_trunc('day',now() at time zone 'America/Bogota') at time zone 'America/Bogota')) today,
      sum(-amount) filter(where kind='impression' and created_at>=(date_trunc('day',now() at time zone 'America/Bogota') at time zone 'America/Bogota')) views,
      sum(-amount) filter(where kind='click' and created_at>=(date_trunc('day',now() at time zone 'America/Bogota') at time zone 'America/Bogota')) clicks,
      sum(-amount) filter(where kind='impression') all_views,sum(-amount) filter(where kind='click') all_clicks
    from public.advertising_ledger where p_detail and campaign_id=p.id and kind in ('impression','click')
  ) d on true where p.id=p_id and p.billing_model='prepaid'
$$;
alter function public.my_advertising_request(uuid) rename to advertising_request_legacy_detail;
alter function public.my_advertising_requests(integer) rename to advertising_request_legacy_list;
revoke all on function public.advertising_request_legacy_detail(uuid),public.advertising_request_legacy_list(integer)
  from public,anon,authenticated;
create function public.my_advertising_request(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare r jsonb; info jsonb; info_image text;
begin
  r:=public.advertising_request_legacy_detail(p_id);
  if r is null then return null; end if;
  if r->>'billing_model'='prepaid' then
    select public.prepaid_campaign_info(p.id) into info from public.patrocinadores p where p.request_id=p_id;
    if info is not null then
      r:=jsonb_set(r,'{campaign}',coalesce(r->'campaign','{}'::jsonb)||info);
      select to_jsonb(q)->'data' into info from public.patrocinadores p
        join public.advertising_requests q on q.id=p.creative_request_id where p.request_id=p_id;
      if info is not null then r:=jsonb_set(r,'{data}',info); end if;
      select p.imagen_url into info_image from public.patrocinadores p where p.request_id=p_id;
      if info_image is not null then r:=jsonb_set(r,'{image_url}',to_jsonb(info_image)); end if;
    end if;
  end if;
  return r;
end $$;
create function public.my_advertising_requests(p_page integer default 1) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result jsonb; row_data jsonb; rows jsonb:='[]'; info jsonb;
begin
  result:=public.advertising_request_legacy_list(p_page);
  for row_data in select value from jsonb_array_elements(result->'rows') loop
    if row_data->>'billing_model'='prepaid' then
      select public.prepaid_campaign_info(p.id,false) into info from public.patrocinadores p where p.request_id=(row_data->>'id')::uuid;
      if info is not null then
        row_data:=jsonb_set(row_data,'{campaign}',coalesce(row_data->'campaign','{}'::jsonb)||info);
        select q.data into info from public.patrocinadores p join public.advertising_requests q on q.id=p.creative_request_id
          where p.request_id=(row_data->>'id')::uuid;
        if info is not null then row_data:=jsonb_set(row_data,'{data}',info); end if;
      end if;
    end if;
    rows:=rows||jsonb_build_array(row_data);
  end loop;
  return jsonb_set(result,'{rows}',rows);
end $$;
create or replace function public.my_prepaid_summary() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=auth.uid();
begin
  if uid is null then raise exception 'Inicia sesión.' using errcode='42501'; end if;
  return jsonb_build_object('balance',coalesce((select balance from public.advertising_accounts where owner_id=uid),0),
    'rates',public.advertising_public_rates(),'active',(select count(*) from public.patrocinadores p
      join public.advertising_requests r on r.id=p.request_id where r.owner_id=uid and p.billing_model='prepaid' and p.prepaid_state='active'));
end $$;
revoke all on function public.prepaid_campaign_info(uuid,boolean),public.my_advertising_request(uuid),
  public.my_advertising_requests(integer) from public,anon,authenticated;
grant execute on function public.my_advertising_request(uuid),public.my_advertising_requests(integer) to authenticated;

-- Un lote conserva la validación individual y toma cuentas en orden estable.
create function public.record_prepaid_sponsor_events(p_events jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare e record; outcome text; results jsonb:='[]'; cfg public.advertising_settings%rowtype;
  minute bigint; shard integer; shards integer; bucket_id bigint; used integer;
begin
  if jsonb_typeof(p_events) is distinct from 'array' or jsonb_array_length(p_events)>20
    or octet_length(p_events::text)>8192 then raise exception 'Lote inválido.'; end if;
  select * into cfg from public.advertising_settings where singleton;
  if not cfg.enabled or not cfg.simulation_allowed or jsonb_array_length(p_events)=0 then return '[]'; end if;
  minute:=floor(extract(epoch from clock_timestamp())/60)::bigint;
  shards:=least(32,cfg.minute_limit);
  shard:=mod(abs(hashtext(coalesce(p_events->0->>'token',''))::bigint),shards)::integer;
  bucket_id:=-((minute*32)+shard+1);
  if not pg_try_advisory_xact_lock(bucket_id) then return '[]'; end if;
  insert into public.advertising_activity_limits(bucket) values(bucket_id) on conflict do nothing;
  update public.advertising_activity_limits set count=count+1 where bucket=bucket_id
    and count<cfg.minute_limit/shards+case when shard<mod(cfg.minute_limit,shards) then 1 else 0 end returning count into used;
  if not found then return '[]'; end if;
  delete from public.advertising_activity_limits where bucket in
    (select bucket from public.advertising_activity_limits where bucket<0 and bucket> -((minute-1440)*32) limit 100);
  delete from public.advertising_suspicious_events where id in
    (select id from public.advertising_suspicious_events where created_at<now()-interval '30 days' limit 100);
  for e in
    select x.value, r.owner_id from jsonb_array_elements(p_events) x
    left join public.advertising_exposures t on t.token::text=x.value->>'token'
    left join public.patrocinadores p on p.id=t.campaign_id
    left join public.advertising_requests r on r.id=p.request_id
    order by r.owner_id nulls last,x.value->>'token',x.value->>'kind'
  loop
    if coalesce(e.value->>'token','') !~ '^[0-9a-fA-F-]{36}$' then outcome:='invalid';
    else
      begin
        outcome:=public.charge_prepaid_sponsor_event((e.value->>'token')::uuid,e.value->>'kind',
          (e.value->>'visible')::boolean, (e.value->>'continuous_ms')::integer);
      exception when invalid_text_representation or numeric_value_out_of_range then outcome:='invalid';
      end;
    end if;
    if outcome in ('invalid','owner','privacy','automated') and random()<0.01 then
      insert into public.advertising_suspicious_events(reason) values(outcome);
    end if;
    results:=results||jsonb_build_array(outcome);
  end loop;
  return results;
end $$;
revoke all on function public.charge_prepaid_sponsor_event(uuid,text,boolean,integer) from public,anon,authenticated;
revoke all on function public.record_prepaid_sponsor_events(jsonb) from public,anon,authenticated;
grant execute on function public.record_prepaid_sponsor_events(jsonb) to anon,authenticated;
revoke all on function public.serve_prepaid_sponsor_slots(text,text,text,uuid,uuid,boolean,uuid,text) from public,anon,authenticated;
grant execute on function public.serve_prepaid_sponsor_slots(text,text,text,uuid,uuid,boolean,uuid,text) to service_role;
notify pgrst,'reload schema';
commit;
