begin;

alter table public.advertising_requests add column request_revision integer not null default 0;

create table public.advertising_request_resubmissions (
  request_id uuid not null references public.advertising_requests(id) on delete cascade,
  reviewed_at timestamptz not null,
  review_reason text not null,
  reviewed_by uuid references auth.users(id) on delete set null,
  resubmitted_at timestamptz not null default clock_timestamp(),
  primary key(request_id,reviewed_at)
);
alter table public.advertising_request_resubmissions enable row level security;
revoke all on public.advertising_request_resubmissions from public,anon,authenticated;

create function public.write_advertising_request(p_id uuid,p_data jsonb,p_image_url text,p_reviewed_at timestamptz)
returns uuid language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid();existing public.advertising_requests%rowtype;clean jsonb;starts date;ends date;
  url_pattern text:='^https://[a-zA-Z0-9][a-zA-Z0-9.-]*(:[0-9]{1,5})?([/?#][^[:space:]<>]*)?$';
begin
  if uid is null or not exists(select 1 from auth.users where id=uid and email_confirmed_at is not null)
    or not exists(select 1 from public.usuarios where id=uid)
    or exists(select 1 from public.usuarios where id=uid and (is_blocked or bloqueado or ban_until>now())) then
    raise exception 'Inicia sesión con una cuenta confirmada y activa para enviar tu solicitud.' using errcode='42501';
  end if;
  if p_id is null or jsonb_typeof(p_data) is distinct from 'object' or octet_length(p_data::text)>8192 then raise exception 'Solicitud no válida.';end if;
  clean:=jsonb_build_object('placement',p_data->>'placement','brand',trim(p_data->>'brand'),'title',trim(p_data->>'title'),
    'description',trim(p_data->>'description'),'link',trim(p_data->>'link'),'city',trim(p_data->>'city'),
    'locality',trim(coalesce(p_data->>'locality','')),'category',trim(p_data->>'category'),
    'starts_on',p_data->>'starts_on','ends_on',p_data->>'ends_on',
    'price',case when p_data->>'placement'='listing' then p_data->'price' else 'null'::jsonb end,
    'consent',p_data->'consent','notice_version','advertising-local-v1');
  perform pg_advisory_xact_lock(hashtextextended(uid::text,2727));
  select * into existing from public.advertising_requests where id=p_id for update;
  if p_reviewed_at is null then
    if found then
      if existing.owner_id=uid and existing.data=clean and existing.image_url=p_image_url then return p_id;end if;
      raise exception 'Esta solicitud ya fue enviada. Actualiza la lista antes de crear otra.';
    end if;
  else
    if not found or existing.owner_id<>uid then raise exception 'Solicitud no disponible para tu cuenta.' using errcode='42501';end if;
    if existing.data=clean and existing.image_url=p_image_url
      and exists(select 1 from public.advertising_request_resubmissions where request_id=p_id and reviewed_at=p_reviewed_at) then return p_id;end if;
    if existing.status<>'changes_requested' or existing.reviewed_at is distinct from p_reviewed_at then
      raise exception 'La solicitud cambió de estado. Abre de nuevo sus detalles.';
    end if;
  end if;
  if clean->'consent' is distinct from 'true'::jsonb or coalesce(clean->>'placement','') not in ('sidebar','listing')
    or coalesce(length(clean->>'brand'),0) not between 2 and 80
    or coalesce(length(clean->>'title'),0) not between 4 and 100
    or coalesce(length(clean->>'description'),0) not between 10 and 250
    or coalesce(length(clean->>'city'),0) not between 1 and 100
    or coalesce(length(clean->>'category'),0) not between 1 and 100 or length(clean->>'locality')>100
    or length(clean->>'link')>2048 or coalesce(clean->>'link','')!~url_pattern
    or coalesce(p_image_url,'')='' or length(p_image_url)>2048
    or p_image_url!~'^(https://ik[.]imagekit[.]io/|https://[a-z0-9-]+[.]supabase[.]co/storage/v1/object/public/|http://(127[.]0[.]0[.]1|localhost)(:[0-9]+)?/storage/v1/object/public/)[^[:space:]<>]+$' then
    raise exception 'Revisa los datos, la imagen y el enlace HTTPS de la solicitud.';
  end if;
  if coalesce(clean->>'starts_on','')!~'^\d{4}-\d{2}-\d{2}$' or coalesce(clean->>'ends_on','')!~'^\d{4}-\d{2}-\d{2}$' then raise exception 'Selecciona las fechas solicitadas.';end if;
  starts:=(clean->>'starts_on')::date;ends:=(clean->>'ends_on')::date;
  if starts<(now() at time zone 'America/Bogota')::date or ends<starts or ends-starts>90 then raise exception 'La vigencia debe iniciar desde hoy y durar hasta 90 días.';end if;
  if clean->>'placement'='listing' and (jsonb_typeof(clean->'price') is distinct from 'number'
    or (clean->>'price')::numeric not between 1 and 1000000000 or (clean->>'price')::numeric<>trunc((clean->>'price')::numeric)) then raise exception 'Ingresa un precio válido en pesos, sin decimales.';end if;
  if (select count(*) from public.advertising_requests where owner_id=uid and status='pending')>=3
    or (
      (select count(*) from public.advertising_requests where owner_id=uid and created_at>now()-interval '24 hours')
      + (select count(*) from public.advertising_request_resubmissions h
          join public.advertising_requests r on r.id=h.request_id
          where r.owner_id=uid and h.resubmitted_at>now()-interval '24 hours')
    )>=10 then
    raise exception 'Máximo tres solicitudes pendientes y diez envíos por día.';
  end if;
  if p_reviewed_at is null then
    insert into public.advertising_requests(id,owner_id,data,image_url) values(p_id,uid,clean,p_image_url);
  else
    insert into public.advertising_request_resubmissions(request_id,reviewed_at,review_reason,reviewed_by)
      values(p_id,p_reviewed_at,existing.review_reason,existing.reviewed_by);
    update public.advertising_requests
      set data=clean,image_url=p_image_url,status='pending',review_reason='',reviewed_by=null,reviewed_at=null,
          request_revision=existing.request_revision+1
      where id=p_id;
  end if;
  return p_id;
end;
$$;

create or replace function public.submit_advertising_request(p_id uuid,p_data jsonb,p_image_url text)
returns uuid language sql security definer set search_path='' as $$
  select public.write_advertising_request(p_id,p_data,p_image_url,null)
$$;

create function public.resubmit_advertising_request(p_id uuid,p_data jsonb,p_image_url text,p_reviewed_at timestamptz)
returns uuid language plpgsql security definer set search_path='' as $$
begin
  if p_reviewed_at is null then raise exception 'Abre la solicitud con cambios pendientes antes de reenviar.'; end if;
  return public.write_advertising_request(p_id,p_data,p_image_url,p_reviewed_at);
end;
$$;
revoke all on function public.write_advertising_request(uuid,jsonb,text,timestamptz) from public,anon,authenticated;
revoke all on function public.resubmit_advertising_request(uuid,jsonb,text,timestamptz) from public,anon;
grant execute on function public.resubmit_advertising_request(uuid,jsonb,text,timestamptz) to authenticated;
create function public.staff_review_advertising_revision(p_id uuid,p_decision text,p_reason text,p_revision integer)
returns uuid language plpgsql security definer set search_path='' as $$
declare current_revision integer;
begin
  perform public.staff_require('sponsors');
  if not exists(select 1 from public.staff_accounts where user_id=auth.uid() and role='master' and active) then
    raise exception 'Solo Super Admin.' using errcode='42501';
  end if;
  select request_revision into current_revision from public.advertising_requests where id=p_id for update;
  if not found or current_revision is distinct from p_revision then
    raise exception 'El aviso tiene una versión diferente. Cierra el detalle y actualiza las solicitudes antes de revisar.';
  end if;
  return public.staff_review_advertising_request(p_id,p_decision,p_reason);
end;
$$;
revoke all on function public.staff_review_advertising_revision(uuid,text,text,integer) from public,anon;
grant execute on function public.staff_review_advertising_revision(uuid,text,text,integer) to authenticated;

notify pgrst,'reload schema';

commit;
