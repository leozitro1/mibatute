begin;
-- Keep the existing visibility checks and return only prices already visible in the public catalogue.
do $patch$
declare
 definition text:=pg_get_functiondef('public.my_article_favorites()'::regprocedure);
 anchor text:=$key$'lifecycle',jsonb_build_object($key$;
begin
 if strpos(definition,anchor)=0 or strpos(definition,'v.allowed')=0 or strpos(definition,'f.user_id=auth.uid()')=0 then
  raise exception 'Revisar el contrato de favoritos';
 end if;
 execute replace(definition,anchor,$fields$
  'price',case when v.allowed then (
    select p.price from public.seo_public_articles p where p.id=a.id and p.availability='disponible'
  ) end,
  'lifecycle',jsonb_build_object($fields$);
end $patch$;
notify pgrst,'reload schema';
commit;
