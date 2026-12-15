begin;

-- Keep the existing submission limits, revision checks and catalog-specific slot queries.
do $migration$
declare
  fn regprocedure;
  definition text;
  anchor text;
begin
  fn := 'public.write_advertising_request(uuid,jsonb,text,timestamptz)'::regprocedure;
  definition := pg_get_functiondef(fn);
  anchor := $a$'category',trim(p_data->>'category'),$a$;
  if position('show_on_home' in definition)=0 then
    if position(anchor in definition)=0 then raise exception 'Revisar escritura de pauta'; end if;
    execute replace(definition,anchor,anchor || $a$
    'show_on_home',coalesce(p_data->'show_on_home'='true'::jsonb,false),$a$);
  end if;

  fn := 'public.staff_advertising_requests(text,integer,text)'::regprocedure;
  definition := pg_get_functiondef(fn);
  anchor := 'u.nombre as owner_name,';
  if position('owner_phone' in definition)=0 then
    if position(anchor in definition)=0 or position('Solo Super Admin' in definition)=0 then
      raise exception 'Revisar permisos de solicitudes de pauta';
    end if;
    execute replace(definition,anchor,anchor || $a$
      case when r.status='pending' then (select a.email from auth.users a where a.id=r.owner_id) end as owner_email,
      case when r.status='pending' then u.movil end as owner_phone,$a$);
  end if;

  -- Some installations delegate the public RPC to a catalog-specific function.
  for fn in select oid::regprocedure from pg_proc where pronamespace='public'::regnamespace
    and proname in ('public_sponsor_slots','sponsor_slots_for_catalog') and prosrc like '%target_categories%'
  loop
    definition := pg_get_functiondef(fn);
    anchor := $a$target_categories='[]' or coalesce(p_category,'') in ('','Todo') or public.catalog_campaign_category_matches(target_categories,p_category)$a$;
    if position('show_on_home' in definition)=0 then
      if position(anchor in definition)=0 then raise exception 'Revisar segmentación de %',fn; end if;
      execute replace(definition,anchor,$a$
        case when p.request_id is null then
          target_categories='[]' or coalesce(p_category,'') in ('','Todo')
          or public.catalog_campaign_category_matches(target_categories,p_category)
        when coalesce(p_category,'') in ('','Todo') then
          exists(select 1 from public.advertising_requests ad
                 where ad.id=p.request_id and ad.data->'show_on_home'='true'::jsonb)
        when exists(select 1 from public.market_product_categories c where p.target_categories ? c.filter_key)
          then p.target_categories ? p_category
        else public.catalog_campaign_category_matches(p.target_categories,p_category)
        end$a$);
    end if;
  end loop;
  if not found then raise exception 'No se encontró la consulta de pauta'; end if;
end;
$migration$;

-- Change the category before the existing approval creates its unpaid campaign, in one transaction.
create or replace function public.staff_approve_advertising_category(
  p_id uuid, p_revision integer, p_reason text, p_category text
) returns uuid language plpgsql security definer set search_path='' as $$
begin
  perform public.staff_require('sponsors');
  if not exists(select 1 from public.staff_accounts where user_id=auth.uid() and role='master' and active) then
    raise exception 'Solo Super Admin.' using errcode='42501';
  end if;
  if not exists(select 1 from public.market_product_categories where active and filter_key=p_category) then
    raise exception 'Selecciona una categoría activa.';
  end if;
  update public.advertising_requests set data=jsonb_set(data,'{category}',to_jsonb(p_category))
    where id=p_id and status='pending' and request_revision=p_revision and owner_id<>auth.uid();
  if not found then raise exception 'Solicitud no disponible o modificada. Actualiza la lista.'; end if;
  return public.staff_review_advertising_revision(p_id,'approved',p_reason,p_revision);
end;
$$;
revoke all on function public.staff_approve_advertising_category(uuid,integer,text,text) from public,anon;
grant execute on function public.staff_approve_advertising_category(uuid,integer,text,text) to authenticated;
notify pgrst,'reload schema';
commit;
