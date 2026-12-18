begin;
create or replace function public.staff_delete_catalog_search_synonym(p_id uuid) returns void
language plpgsql security definer set search_path='' as $$
declare prior jsonb;
begin
  perform public.staff_require('team');
  perform pg_advisory_xact_lock(hashtextextended('catalog-search-synonyms',0));
  delete from public.catalog_search_synonyms s where s.id=p_id returning to_jsonb(s) into prior;
  if not found then raise exception 'El grupo no existe.'; end if;
  insert into public.staff_audit(actor_id,action,reason,changes)
  values(auth.uid(),'catalog.search_synonyms','Eliminación de sinónimos',jsonb_build_object('id',p_id,'before',prior));
end
$$;
revoke all on function public.staff_delete_catalog_search_synonym(uuid) from public,anon;
grant execute on function public.staff_delete_catalog_search_synonym(uuid) to authenticated;
notify pgrst, 'reload schema';
commit;
