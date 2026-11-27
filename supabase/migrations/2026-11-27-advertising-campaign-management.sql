begin;

alter table public.patrocinadores add column if not exists request_id uuid unique references public.advertising_requests(id) on delete set null;
alter table public.patrocinadores drop constraint if exists patrocinadores_request_id_fkey;
alter table public.patrocinadores add constraint patrocinadores_request_id_fkey foreign key(request_id) references public.advertising_requests(id) on delete set null;
alter table public.patrocinadores add column if not exists brand text not null default '';
alter table public.patrocinadores add column if not exists price bigint;
alter table public.patrocinadores add column if not exists ad_city text not null default '';
alter table public.patrocinadores add column if not exists ad_locality text not null default '';
alter table public.patrocinadores add column if not exists payment_confirmed_at timestamptz;

-- Extend the installed implementation instead of replacing its budget, MFA,
-- version checks, audit trail or per-visit deduplication.
do $migration$
declare target text;definition text;source text;patched text;constraint_row record;
begin
  for constraint_row in select conrelid::regclass as tbl,conname from pg_constraint
    where conrelid in ('public.patrocinadores'::regclass,'public.sponsor_daily_metrics'::regclass,'public.sponsor_visit_metrics'::regclass)
      and contype='c' and pg_get_constraintdef(oid) like '%placement%' loop
    execute format('alter table %s drop constraint %I',constraint_row.tbl,constraint_row.conname);
  end loop;
  alter table public.patrocinadores add constraint patrocinadores_placement_check check(placement in ('hero','footer','listing'));
  alter table public.sponsor_daily_metrics add constraint sponsor_daily_metrics_placement_check check(placement in ('hero','footer','listing'));
  alter table public.sponsor_visit_metrics add constraint sponsor_visit_metrics_placement_check check(placement in ('hero','footer','listing'));
  foreach target in array array['public.record_sponsor_metrics(uuid,jsonb)',
    'public.staff_sponsor_dashboard(text,integer,integer,text,text)','public.staff_save_sponsor(uuid,jsonb,timestamptz)'] loop
    select pg_get_functiondef(oid),prosrc into strict definition,source from pg_proc where oid=target::regprocedure;
    if position('advertising_campaign_management_v1' in source)>0 then continue;end if;
    patched:=replace(source,'''hero'',''footer''','''hero'',''footer'',''listing''');
    if target='public.staff_save_sponsor(uuid,jsonb,timestamptz)' then
      patched:=replace(patched,'(slot=''footer'' and destination<>''external'')','(slot in (''footer'',''listing'') and destination<>''external'')');
      if position('insert into public.patrocinadores(id,texto,' in patched)=0 or position('values(target,title,' in patched)=0
        or position('on conflict(id) do update set texto=' in patched)=0 then raise exception 'Revisar staff_save_sponsor antes de ampliar.';end if;
      patched:=replace(patched,'  insert into public.patrocinadores(id,texto,',E'  -- advertising_campaign_management_v1\n'
        ||E'  if slot=''listing'' and (coalesce(length(trim(p_data->>''brand'')),0) not between 2 and 80\n'
        ||E'    or coalesce(p_data->>''price'','''')!~''^[0-9]{1,10}$'' or (p_data->>''price'')::bigint not between 1 and 1000000000) then raise exception ''Revisa la marca y el precio del anuncio.'';end if;\n'
        ||E'  if length(coalesce(p_data->>''brand'',''''))>80 or length(coalesce(p_data->>''ad_city'',''''))>100 or length(coalesce(p_data->>''ad_locality'',''''))>100 then raise exception ''Ubicación o marca no válida.'';end if;\n'
        ||E'  if previous.request_id is not null then\n'
        ||E'    if slot is distinct from previous.placement then raise exception ''El formato aprobado no se puede cambiar.'';end if;\n'
        ||E'    if coalesce((p_data->>''activo'')::boolean,false) and previous.payment_confirmed_at is null and p_data->''payment_confirmed'' is distinct from ''true''::jsonb then raise exception ''Confirma el pago antes de activar la pauta.'';end if;\n'
        ||E'  end if;\n'
        ||'  insert into public.patrocinadores(id,brand,price,ad_city,ad_locality,payment_confirmed_at,texto,');
      patched:=replace(patched,'values(target,title,','values(target,trim(coalesce(p_data->>''brand'','''')),case when slot=''listing'' then (p_data->>''price'')::bigint else null end,trim(coalesce(p_data->>''ad_city'','''')),trim(coalesce(p_data->>''ad_locality'','''')),coalesce(previous.payment_confirmed_at,case when previous.request_id is not null and p_data->''payment_confirmed''=''true''::jsonb then clock_timestamp() end),title,');
      patched:=replace(patched,'on conflict(id) do update set texto=','on conflict(id) do update set brand=excluded.brand,price=excluded.price,ad_city=excluded.ad_city,ad_locality=excluded.ad_locality,payment_confirmed_at=excluded.payment_confirmed_at,texto=');
    else
      patched:=E'-- advertising_campaign_management_v1\n'||patched;
    end if;
    if patched=source then raise exception 'No se pudo ampliar %.',target;end if;
    execute replace(definition,source,patched);
  end loop;
end $migration$;

-- The same cached request supplies the side menu and listing slots.
create or replace function public.public_sponsor_slots(p_city text default '',p_locality text default '',p_category text default '',p_seed uuid default null)
returns jsonb language sql stable security definer set search_path='' as $$
  with eligible as(select p.* from public.patrocinadores p
    where activo and (starts_at is null or starts_at<=now()) and (ends_at is null or ends_at>now())
      and (request_id is null or payment_confirmed_at is not null)
      and (target_categories='[]' or coalesce(p_category,'') in ('','Todo') or target_categories ? left(p_category,100))
      and (target_locations='[]' or exists(select 1 from jsonb_array_elements(target_locations) z
        where z->>'city'=left(coalesce(p_city,''),100) and (coalesce(p_locality,'') in ('','Todas') or coalesce(z->>'locality','')='' or z->>'locality'=left(p_locality,100))))),
  sampled as(select p.*,row_number() over(partition by placement order by md5(id::text||coalesce(p_seed::text,''))) as slot_number from eligible p)
  select coalesce(jsonb_agg(to_jsonb(r)),'[]') from(
    select id,texto,descripcion,imagen_url,mobile_image_url,creative_assets,enlace,placement,position,badge,button_text,destination,brand,price,ad_city,ad_locality
    from sampled where slot_number<=6 order by placement,position,slot_number
  )r;
$$;

create or replace function public.staff_prepare_advertising_campaign(p_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare request public.advertising_requests%rowtype;campaign public.patrocinadores%rowtype;
begin
  perform public.staff_require('sponsors');
  if not exists(select 1 from public.staff_accounts where user_id=auth.uid() and role='master' and active) then raise exception 'Solo Super Admin.' using errcode='42501';end if;
  select * into request from public.advertising_requests where id=p_id for update;
  if not found or request.status<>'approved' then raise exception 'Primero aprueba la solicitud.';end if;
  if request.data->>'placement' not in ('sidebar','listing') then raise exception 'Esta solicitud usa un formato anterior; crea una nueva.';end if;
  if request.owner_id=auth.uid() then raise exception 'No puedes activar tu propia solicitud.' using errcode='42501';end if;
  select * into campaign from public.patrocinadores where request_id=p_id;
  if found then return to_jsonb(campaign);end if;
  insert into public.patrocinadores(id,request_id,texto,descripcion,imagen_url,enlace,activo,placement,brand,price,ad_city,ad_locality,
    badge,button_text,destination,starts_at,ends_at,target_locations,target_categories)
  values(gen_random_uuid(),p_id,request.data->>'title',request.data->>'description',request.image_url,request.data->>'link',false,
    case when request.data->>'placement'='sidebar' then 'footer' else 'listing' end,request.data->>'brand',
    case when request.data->>'placement'='listing' then (request.data->>'price')::bigint end,request.data->>'city',request.data->>'locality',
    'Publicidad','Lo quiero','external',((request.data->>'starts_on')::date::timestamp at time zone 'America/Bogota'),
    (((request.data->>'ends_on')::date+1)::timestamp at time zone 'America/Bogota'),
    jsonb_build_array(jsonb_build_object('city',request.data->>'city','locality',request.data->>'locality')),
    case when request.data->>'category' in ('Todo','Todas','Todas las categorías') then '[]'::jsonb else jsonb_build_array(request.data->>'category') end)
  returning * into campaign;
  insert into public.staff_audit(actor_id,action,target_id,reason,changes) values(auth.uid(),'sponsor.prepare',campaign.id,
    'Campaña preparada desde solicitud aprobada; sin confirmar pago ni activar',jsonb_build_object('request_id',p_id));
  return to_jsonb(campaign);
end;
$$;

create or replace function public.staff_sponsor_report(p_id uuid,p_days integer default 30)
returns jsonb language plpgsql security definer set search_path='' as $$
declare today date:=(now() at time zone 'America/Bogota')::date;result jsonb;
begin
  perform public.staff_require('sponsors');
  if p_days is null or p_days not in (7,30,90) then raise exception 'Período no válido.';end if;
  if not exists(select 1 from public.patrocinadores where id=p_id) then raise exception 'Campaña no disponible.';end if;
  with trend as (select d::date as day,coalesce(sum(m.impressions),0) as impressions,coalesce(sum(m.clicks),0) as clicks
    from generate_series((today-p_days+1)::timestamp,today::timestamp,interval '1 day') d
    left join public.sponsor_daily_metrics m on m.day=d::date and m.sponsor_id=p_id group by d order by d)
  select jsonb_build_object('trend',jsonb_agg(to_jsonb(t) order by day),
    'totals',jsonb_build_object('impressions',sum(impressions),'clicks',sum(clicks))) into result from trend t;
  return result;
end;
$$;
revoke all on function public.staff_prepare_advertising_campaign(uuid),public.staff_sponsor_report(uuid,integer) from public,anon;
grant execute on function public.staff_prepare_advertising_campaign(uuid),public.staff_sponsor_report(uuid,integer) to authenticated;

-- Approval creates an inactive draft, never a paid or live campaign.
do $approval$
declare definition text;source text;anchor text:='update public.advertising_requests set status=p_decision,review_reason=reason,reviewed_by=auth.uid(),reviewed_at=now() where id=p_id;';
begin
  select pg_get_functiondef(oid),prosrc into strict definition,source from pg_proc where oid='public.staff_review_advertising_request(uuid,text,text)'::regprocedure;
  if position('advertising_approval_campaign_v1' in source)=0 then
    if position(anchor in source)=0 then raise exception 'Revisar la función de aprobación antes de conectar campañas.';end if;
    execute replace(definition,source,replace(source,anchor,anchor||E'\n  -- advertising_approval_campaign_v1\n  if p_decision=''approved'' then perform public.staff_prepare_advertising_campaign(p_id);end if;'));
  end if;
end $approval$;

-- Existing approvals get the same unpaid draft, once, so they are visible in Campaigns.
with prepared as (
  insert into public.patrocinadores(id,request_id,texto,descripcion,imagen_url,enlace,activo,placement,brand,price,ad_city,ad_locality,
    badge,button_text,destination,starts_at,ends_at,target_locations,target_categories)
  select gen_random_uuid(),r.id,r.data->>'title',r.data->>'description',r.image_url,r.data->>'link',false,
    case when r.data->>'placement'='sidebar' then 'footer' else 'listing' end,r.data->>'brand',
    case when r.data->>'placement'='listing' then (r.data->>'price')::bigint end,r.data->>'city',r.data->>'locality',
    'Publicidad','Lo quiero','external',((r.data->>'starts_on')::date::timestamp at time zone 'America/Bogota'),
    (((r.data->>'ends_on')::date+1)::timestamp at time zone 'America/Bogota'),
    jsonb_build_array(jsonb_build_object('city',r.data->>'city','locality',r.data->>'locality')),
    case when r.data->>'category' in ('Todo','Todas','Todas las categorías') then '[]'::jsonb else jsonb_build_array(r.data->>'category') end
  from public.advertising_requests r where r.status='approved' and r.data->>'placement' in ('sidebar','listing')
  on conflict(request_id) do nothing returning id,request_id
)
insert into public.staff_audit(actor_id,action,target_id,reason,changes)
select auth.uid(),'sponsor.prepare',id,'Borrador de pauta aprobada; pendiente de pago y activación',jsonb_build_object('request_id',request_id) from prepared;
notify pgrst,'reload schema';
commit;
