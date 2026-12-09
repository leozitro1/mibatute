begin;

do $$
declare
 original text;
 definition text;
begin
 original:=pg_get_functiondef('public.sale_inventory_manage(uuid,text,integer,boolean)'::regprocedure);
 definition:=replace(original,$old$ when 'add' then$old$,$new$ when 'add' then
  if a.inventory_sold>0 then
   raise exception 'Solo puedes reducir la cantidad después de una venta.';
  end if;
  if coalesce(a.publication_expires_at,a.created_at+interval '60 days')<=now() then
   raise exception 'La publicación está vencida.';
  end if;$new$);
 definition:=replace(definition,'q>a.inventory_limit-a.inventory_added',
  'q>least(a.inventory_limit,5)-a.inventory_added+a.inventory_withdrawn');
 definition:=replace(definition,'inventory_added=inventory_added+q,inventory_available=inventory_available+q',
  $new$inventory_added=inventory_added+greatest(q-inventory_withdrawn,0),
   inventory_withdrawn=greatest(inventory_withdrawn-q,0),inventory_available=inventory_available+q$new$);
 if strpos(definition,'a.inventory_sold>0')=0
    or strpos(definition,'least(a.inventory_limit,5)')=0
    or strpos(definition,'greatest(inventory_withdrawn-q,0)')=0 then
  raise exception 'Cambió la gestión de cantidades.';
 end if;
 execute definition;

 original:=pg_get_functiondef('public.sale_inventory_manage(uuid,text,integer,boolean,integer,integer)'::regprocedure);
 definition:=replace(original,' if a.inventory_unlocked then',$new$ if a.inventory_sold>0 then
  raise exception 'Solo puedes reducir la cantidad después de una venta.';
 end if;
 if a.inventory_unlocked then$new$);
 definition:=replace(definition,'p_quantity>cap-a.inventory_added',
  'p_quantity>cap-a.inventory_added+a.inventory_withdrawn');
 if strpos(definition,'a.inventory_sold>0')=0
    or strpos(definition,'p_quantity>cap-a.inventory_added+a.inventory_withdrawn')=0 then
  raise exception 'Cambió el desbloqueo de cantidades.';
 end if;
 execute definition;
end
$$;

commit;
