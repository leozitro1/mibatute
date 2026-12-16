begin;
do $migration$
declare
  definition text:=pg_get_functiondef('public.profile_seller_sales(text,integer,uuid,uuid,uuid,text,text,text)'::regprocedure);
  anchor text:='a.inventory_available,rep.promedio as buyer_rating';
begin
  if strpos(definition,'as publication_price')>0 then return; end if;
  if strpos(definition,anchor)=0 then raise exception 'Revisar el precio en la proyección de Mis ventas.'; end if;
  execute replace(definition,anchor,'a.inventory_available,a.price as publication_price,rep.promedio as buyer_rating');
end;
$migration$;
notify pgrst,'reload schema';
commit;
