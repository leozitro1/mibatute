begin;
create table if not exists public.advertising_requests (
  id uuid primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  data jsonb not null check (jsonb_typeof(data)='object' and octet_length(data::text)<=8192),
  image_url text not null,
  status text not null default 'pending' check(status in ('pending','approved','rejected','changes_requested')),
  review_reason text not null default '',
  reviewed_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);
create index if not exists advertising_requests_owner_date on public.advertising_requests(owner_id,created_at desc,id);
create index if not exists advertising_requests_status_date on public.advertising_requests(status,created_at desc,id);
alter table public.advertising_requests enable row level security;
revoke all on public.advertising_requests from public,anon,authenticated;

create or replace function public.submit_advertising_request(p_id uuid,p_data jsonb,p_image_url text)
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
  select * into existing from public.advertising_requests where id=p_id;
  if found then
    if existing.owner_id=uid and existing.data=clean and existing.image_url=p_image_url then return p_id;end if;
    raise exception 'Esta solicitud ya fue enviada. Actualiza la lista antes de crear otra.';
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
    or (select count(*) from public.advertising_requests where owner_id=uid and created_at>now()-interval '24 hours')>=10 then
    raise exception 'Máximo tres solicitudes pendientes y diez envíos por día.';
  end if;
  insert into public.advertising_requests(id,owner_id,data,image_url) values(p_id,uid,clean,p_image_url);
  return p_id;
end;
$$;

create or replace function public.my_advertising_requests(p_page integer default 1)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=auth.uid();total integer;page integer;
begin
  if uid is null then raise exception 'Inicia sesión para consultar tus solicitudes.' using errcode='42501';end if;
  select count(*) into total from public.advertising_requests where owner_id=uid;
  page:=least(greatest(coalesce(p_page,1),1),greatest(1,ceil(total/5.0)::integer));
  return jsonb_build_object('rows',coalesce((select jsonb_agg(to_jsonb(r)-'reviewed_by' order by r.created_at desc,r.id) from
    (select * from public.advertising_requests where owner_id=uid order by created_at desc,id limit 5 offset (page-1)*5) r),'[]'::jsonb),
    'page',page,'pageCount',greatest(1,ceil(total/5.0)::integer),'total',total);
end;
$$;

create or replace function public.my_advertising_request(p_id uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  if auth.uid() is null then raise exception 'Inicia sesión para consultar tu solicitud.' using errcode='42501';end if;
  return (select to_jsonb(r)-'reviewed_by' from public.advertising_requests r where r.id=p_id and r.owner_id=auth.uid());
end;
$$;

create or replace function public.staff_advertising_requests(p_search text default '',p_page integer default 1,p_status text default 'pending')
returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
  perform public.staff_require('sponsors');
  if not exists(select 1 from public.staff_accounts where user_id=auth.uid() and role='master' and active) then raise exception 'Solo Super Admin.' using errcode='42501';end if;
  if length(coalesce(p_search,''))>100 or coalesce(p_status,'') not in ('','pending','approved','rejected','changes_requested') then raise exception 'Filtro no válido.';end if;
  with filtered as materialized (
    select r.*,u.nombre as owner_name from public.advertising_requests r left join public.usuarios u on u.id=r.owner_id
    where (coalesce(p_status,'')='' or r.status=p_status) and
      (coalesce(trim(p_search),'')='' or strpos(lower(r.data->>'brand'),lower(trim(p_search)))>0 or strpos(lower(r.data->>'title'),lower(trim(p_search)))>0)
  ), totals as (select count(*) as total,greatest(1,ceil(count(*)/10.0)::integer) as pages from filtered),
  paging as (select *,least(greatest(coalesce(p_page,1),1),pages) as page from totals)
  select jsonb_build_object('rows',coalesce((select jsonb_agg(to_jsonb(r) order by r.created_at,r.id) from
    (select * from filtered order by created_at,id limit 10 offset (select (page-1)*10 from paging)) r),'[]'::jsonb),
    'page',page,'pageCount',pages,'total',total) into result from paging;
  return result;
end;
$$;

create or replace function public.staff_review_advertising_request(p_id uuid,p_decision text,p_reason text default '')
returns uuid language plpgsql security definer set search_path='' as $$
declare request public.advertising_requests%rowtype;reason text:=trim(coalesce(p_reason,''));
begin
  perform public.staff_require('sponsors');
  if not exists(select 1 from public.staff_accounts where user_id=auth.uid() and role='master' and active) then raise exception 'Solo Super Admin.' using errcode='42501';end if;
  if p_decision is null or p_decision not in ('approved','rejected','changes_requested') or length(reason)>500
    or (p_decision<>'approved' and length(reason)<8) then raise exception 'Indica una decisión y un motivo de al menos ocho caracteres.';end if;
  select * into request from public.advertising_requests where id=p_id for update;
  if not found then raise exception 'Solicitud no disponible.';end if;
  if request.owner_id=auth.uid() then raise exception 'No puedes revisar tu propia solicitud.' using errcode='42501';end if;
  if request.status=p_decision and request.review_reason=reason then return p_id;end if;
  if request.status<>'pending' then raise exception 'Esta solicitud ya fue revisada. Actualiza la lista.';end if;
  update public.advertising_requests set status=p_decision,review_reason=reason,reviewed_by=auth.uid(),reviewed_at=now() where id=p_id;
  return p_id;
end;
$$;
revoke all on function public.submit_advertising_request(uuid,jsonb,text),public.my_advertising_requests(integer),public.my_advertising_request(uuid),
  public.staff_advertising_requests(text,integer,text),public.staff_review_advertising_request(uuid,text,text) from public,anon;
grant execute on function public.submit_advertising_request(uuid,jsonb,text),public.my_advertising_requests(integer),public.my_advertising_request(uuid),
  public.staff_advertising_requests(text,integer,text),public.staff_review_advertising_request(uuid,text,text) to authenticated;
notify pgrst,'reload schema';
commit;
