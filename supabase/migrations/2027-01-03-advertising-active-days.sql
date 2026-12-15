begin;

alter table public.patrocinadores add column if not exists ad_time_left interval;

-- Preserve the remaining scheduled time of existing campaigns.
update public.patrocinadores
set ad_time_left=greatest(interval '0',coalesce(
  ends_at-greatest(coalesce(starts_at,now()),now()),interval '30 days'))
where request_id is not null and ad_time_left is null;

create or replace function public.track_advertising_active_time()
returns trigger language plpgsql security definer set search_path='' as $$
declare moment timestamptz:=clock_timestamp(); days integer;
begin
  if new.request_id is null then return new; end if;
  if tg_op='INSERT' then
    select (data->>'duration_days')::integer into days from public.advertising_requests where id=new.request_id;
    new.ad_time_left:=case when days is not null then make_interval(hours=>24*days)
      else coalesce(new.ends_at-new.starts_at,interval '30 days') end;
    new.starts_at:=null;
    new.ends_at:=null;
    return new;
  end if;

  new.ad_time_left:=old.ad_time_left;
  new.starts_at:=old.starts_at;
  new.ends_at:=old.ends_at;
  if old.activo and not new.activo then
    new.ad_time_left:=greatest(interval '0',coalesce(old.ends_at-greatest(moment,coalesce(old.starts_at,moment)),old.ad_time_left));
    new.starts_at:=null;
    new.ends_at:=null;
  elsif new.activo and not old.activo then
    if new.payment_confirmed_at is null then raise exception 'Confirma el pago antes de activar la pauta.'; end if;
    if old.ad_time_left<=interval '0' then raise exception 'La campaña ya consumió su duración.'; end if;
    new.starts_at:=moment;
    new.ends_at:=moment+make_interval(secs=>extract(epoch from old.ad_time_left));
  end if;
  return new;
end;
$$;
drop trigger if exists advertising_active_time on public.patrocinadores;
create trigger advertising_active_time before insert or update of activo,starts_at,ends_at on public.patrocinadores
for each row execute function public.track_advertising_active_time();

create or replace function public.staff_toggle_advertising_campaign(p_id uuid,p_active boolean,p_version timestamptz)
returns void language plpgsql security definer set search_path='' as $$
begin
  perform public.staff_require('sponsors');
  if not exists(select 1 from public.staff_accounts where user_id=auth.uid() and role='master' and active) then
    raise exception 'Solo Super Admin.' using errcode='42501';
  end if;
  update public.patrocinadores set activo=p_active,updated_at=clock_timestamp()
  where id=p_id and request_id is not null and payment_confirmed_at is not null and updated_at=p_version;
  if not found then raise exception 'La campaña cambió o el pago está pendiente. Actualiza la lista.'; end if;
  insert into public.staff_audit(actor_id,action,target_id,reason,changes)
  values(auth.uid(),'sponsor.save',p_id,case when p_active then 'Activación de pauta' else 'Pausa de pauta' end,
    jsonb_build_object('activo',p_active));
end;
$$;
revoke all on function public.staff_toggle_advertising_campaign(uuid,boolean,timestamptz) from public,anon;
grant execute on function public.staff_toggle_advertising_campaign(uuid,boolean,timestamptz) to authenticated;

do $migration$
declare definition text; anchor text;
begin
  definition:=pg_get_functiondef('public.write_advertising_request(uuid,jsonb,text,timestamptz)'::regprocedure);
  anchor:=$a$  if coalesce(clean->>'starts_on','')!~$a$;
  if strpos(definition,'duration_days')=0 then
    if strpos(definition,anchor)=0 then raise exception 'Revisar validación de vigencia de pauta'; end if;
    definition:=replace(definition,'  perform pg_advisory_xact_lock',$a$  if p_data ? 'duration_days' then
    if jsonb_typeof(p_data->'duration_days') is distinct from 'number'
      or coalesce(p_data->>'duration_days','') !~ '^[0-9]{1,2}$' then
      raise exception 'Selecciona entre 1 y 90 días de pauta.';
    end if;
    if (p_data->>'duration_days')::integer not between 1 and 90 then
      raise exception 'Selecciona entre 1 y 90 días de pauta.';
    end if;
    clean:=(clean-'starts_on'-'ends_on')||jsonb_build_object('duration_days',p_data->'duration_days');
  end if;
  perform pg_advisory_xact_lock$a$);
    definition:=replace(definition,anchor,$a$  if not (p_data ? 'duration_days') then
$a$||anchor);
    definition:=replace(definition,$a$  if clean->>'placement'='listing' and$a$,E'  end if;\n'||$a$  if clean->>'placement'='listing' and$a$);
    execute definition;
  end if;

  definition:=pg_get_functiondef('public.staff_advertising_requests(text,integer,text)'::regprocedure);
  anchor:=$a$'starts_at',p.starts_at,'ends_at',p.ends_at,'state',case$a$;
  if strpos(definition,'seconds_left')=0 then
    if strpos(definition,anchor)=0 then raise exception 'Revisar listado de solicitudes'; end if;
    execute replace(definition,anchor,$a$'updated_at',p.updated_at,'impressions',p.impresiones,'clicks',p.clics,
      'seconds_left',greatest(0,extract(epoch from case when p.activo and p.ends_at is not null
        then p.ends_at-greatest(now(),coalesce(p.starts_at,now())) else p.ad_time_left end)),
      'starts_at',p.starts_at,'ends_at',p.ends_at,'state',case
      when p.payment_confirmed_at is not null and p.ad_time_left<=interval '0' then 'expired'$a$);
  end if;
end;
$migration$;

alter table public.email_outbox drop constraint email_outbox_kind_check;
alter table public.email_outbox add constraint email_outbox_kind_check check(kind in (
 'published','request','sale','suspension','review','deleted','credits_purchase','credits_gift',
 'account_verified','purchase_accepted','donation_selected','donation_delivered','donation_credit',
 'unread_digest','expiry_digest','advertising_approved'
));
update public.email_controls set events=jsonb_build_object('advertising_approved',true)||events where id;
do $email$
declare definition text:=pg_get_functiondef('public.staff_email_save(boolean,integer,jsonb,timestamptz,boolean,time,time,integer)'::regprocedure);
begin
  if strpos(definition,'advertising_approved')=0 then
    if strpos(definition,$a$'unread_digest','expiry_digest'];$a$)=0 then raise exception 'Revisar configuración de correos'; end if;
    execute replace(definition,$a$'unread_digest','expiry_digest'];$a$,$a$'unread_digest','expiry_digest','advertising_approved'];
$a$);
  end if;
end;
$email$;

create or replace function public.queue_advertising_approval_email()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  perform public.queue_market_email(new.owner_id,'advertising_approved','advertising-approved:'||new.id,
    'Aprobamos tu anuncio',format('Tu anuncio «%s» fue aprobado. El equipo se pondrá en contacto contigo para coordinar el pago.',new.data->>'title'));
  return new;
end;
$$;
drop trigger if exists advertising_approval_email on public.advertising_requests;
create trigger advertising_approval_email after update of status on public.advertising_requests
for each row when (old.status is distinct from new.status and new.status='approved')
execute function public.queue_advertising_approval_email();
revoke all on function public.track_advertising_active_time(),public.queue_advertising_approval_email() from public,anon,authenticated;
notify pgrst,'reload schema';
commit;
