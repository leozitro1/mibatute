begin;

create or replace function public.staff_location_add_localities(p_city_id uuid,p_localities text[])
returns jsonb language plpgsql security definer set search_path='' as $$
declare zone text;
begin
  perform public.staff_require('team');
  if p_localities is null or cardinality(p_localities) not between 1 and 100 then
    raise exception 'Añade entre 1 y 100 localidades.';
  end if;
  foreach zone in array p_localities loop
    perform public.staff_location_save('add_locality',p_city_id,zone,null);
  end loop;
  return public.staff_location_catalog();
end;
$$;

revoke all on function public.staff_location_add_localities(uuid,text[]) from public,anon,authenticated;
grant execute on function public.staff_location_add_localities(uuid,text[]) to authenticated;
notify pgrst,'reload schema';
commit;
