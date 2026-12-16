begin;
do $migration$
declare
  definition text:=pg_get_functiondef('public.profile_seller_sales(text,integer,uuid,uuid,uuid,text,text,text)'::regprocedure);
  anchor text:='r.id as reservation, c.id is not null as chat_available,true as direct_sale';
  replacement text:='r.id as reservation, c.id is not null as chat_available,coalesce(c.direct_sale,false) as direct_sale';
begin
  if strpos(definition,replacement)>0 then return; end if;
  if strpos(definition,anchor)=0 then raise exception 'Revisar la proyección de reservas de Mis ventas.'; end if;
  execute replace(definition,anchor,replacement);
end;
$migration$;
notify pgrst,'reload schema';
commit;
