begin;

-- Corrección hacia adelante. La definición ya puede existir en instalaciones
-- que recibieron esta operación directamente desde el editor SQL.
create or replace function public.staff_location_edit(
  p_city_id uuid, p_action text, p_locality_id uuid default null, p_name text default null
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  city public.market_cities%rowtype;
  zone public.market_localities%rowtype;
  clean_name text:=regexp_replace(btrim(p_name),'\s+',' ','g');
  old_name text;
  target uuid;
  used boolean;
begin
  perform public.staff_require('team');
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('mibatute:location-catalog'));
  if p_action is null or p_action not in ('rename_city','rename_locality','remove_locality') then
    raise exception 'Acción no válida.';
  end if;
  select * into city from public.market_cities where id=p_city_id for update;
  if not found then raise exception 'Selecciona una ciudad válida.'; end if;
  if p_action in ('rename_city','rename_locality')
    and (clean_name is null or char_length(clean_name) not between 2 and 80 or p_name ~ '[[:cntrl:]]') then
    raise exception 'Escribe un nombre de 2 a 80 caracteres, sin saltos de línea.';
  end if;
  if p_action='rename_city' then
    old_name:=city.name; target:=city.id;
    if clean_name=old_name then return public.staff_location_catalog(); end if;
    if city.active then raise exception 'Desactiva la ciudad antes de cambiar su nombre.'; end if;
  else
    select * into zone from public.market_localities
      where id=p_locality_id and city_id=city.id for update;
    if not found then raise exception 'Selecciona una localidad de esta ciudad.'; end if;
    old_name:=zone.name; target:=zone.id;
    if p_action='rename_locality' and clean_name=old_name then return public.staff_location_catalog(); end if;
    if p_action='remove_locality' then
      if city.active and zone.active and
        (select count(*) from public.market_localities where city_id=city.id and active)<=1 then
        raise exception 'Debe quedar una localidad disponible en una ciudad activa. Desactiva la ciudad antes de eliminar la última.';
      end if;
      delete from public.market_localities where id=zone.id;
    end if;
  end if;
  if p_action in ('rename_city','rename_locality') then
    select exists(select 1 from public.articulos a where a.city=city.name and (p_action='rename_city' or a.locality=zone.name))
      or exists(select 1 from public.usuarios where ciudad=city.name and (p_action='rename_city' or localidad=zone.name))
      or exists(select 1 from public.staff_publication_history h where h.city=city.name and (p_action='rename_city' or h.locality=zone.name))
      or exists(select 1 from public.market_daily_metrics m where m.city=city.name and (p_action='rename_city' or m.locality=zone.name))
      or exists(select 1 from public.patrocinadores s cross join lateral jsonb_array_elements(s.target_locations) z
        where z->>'city'=city.name and (p_action='rename_city' or z->>'locality'=zone.name))
      into used;
    if used then
      raise exception 'Este nombre ya tiene historial o está en uso. Consérvalo; puedes eliminar la localidad y añadir otra sin alterar los datos existentes.';
    end if;
    if p_action='rename_city' then
      update public.market_cities set name=clean_name where id=city.id;
    else
      update public.market_localities set name=clean_name where id=zone.id;
    end if;
  end if;
  insert into public.staff_audit(actor_id,action,target_id,reason,changes)
    values(auth.uid(),'locations.'||p_action,target,
      case p_action when 'rename_city' then 'Nombre de ciudad corregido'
        when 'rename_locality' then 'Nombre de localidad corregido' when 'remove_locality' then 'Localidad eliminada del catálogo' end,
      jsonb_build_object('city',city.name,'before',old_name,'after',case when p_action<>'remove_locality' then clean_name end,'active',null));
  return public.staff_location_catalog();
exception when unique_violation then raise exception 'Ya existe una ciudad o localidad con ese nombre.';
end;
$$;
revoke all on function public.staff_location_edit(uuid,text,uuid,text) from public,anon,authenticated;
grant execute on function public.staff_location_edit(uuid,text,uuid,text) to authenticated;
notify pgrst,'reload schema';
commit;
