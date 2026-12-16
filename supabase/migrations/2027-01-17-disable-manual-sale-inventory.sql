begin;

-- The storefront can still reserve, release and fulfill units through sale operations.
revoke execute on function public.sale_inventory_manage(uuid,text,integer,boolean)
  from public,anon,authenticated;
revoke execute on function public.sale_inventory_manage(uuid,text,integer,boolean,integer,integer)
  from public,anon,authenticated;
notify pgrst,'reload schema';
commit;
