begin;

create or replace function public.staff_location_add_city(p_name text,p_localities text[])
returns jsonb language plpgsql security definer set search_path='' as $$
declare zone text; city_id uuid; clean_name text;
begin
  perform public.staff_require('team');
  if p_localities is null or cardinality(p_localities) not between 1 and 100 then
    raise exception 'Añade entre 1 y 100 localidades.';
  end if;
  foreach zone in array p_localities loop
    if zone is null or char_length(btrim(zone)) not between 2 and 80 or zone ~ '[[:cntrl:]]' then
      raise exception 'Cada localidad debe tener entre 2 y 80 caracteres.';
    end if;
  end loop;
  perform public.staff_location_save('add_city',null,p_name,p_localities[1]);
  clean_name:=regexp_replace(btrim(p_name),'\s+',' ','g');
  select id into strict city_id from public.market_cities where name=clean_name;
  foreach zone in array p_localities[2:cardinality(p_localities)] loop
    perform public.staff_location_save('add_locality',city_id,zone,null);
  end loop;
  return public.staff_location_catalog();
end;
$$;

revoke all on function public.staff_location_add_city(text,text[]) from public,anon,authenticated;
grant execute on function public.staff_location_add_city(text,text[]) to authenticated;

commit;
