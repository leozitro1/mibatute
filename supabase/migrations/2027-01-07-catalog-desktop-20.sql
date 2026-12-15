begin;

do $migration$
declare
  definition text:=pg_get_functiondef('public.home_article_page(jsonb,integer)'::regprocedure);
  count_anchor text:=$a$when p_filters->>'desktopPageSize' = '18' then 18.0$a$;
  page_anchor text:=$a$when p_filters->>'desktopPageSize' = '18' then 18 when$a$;
begin
  if strpos(definition,$a$when p_filters->>'desktopPageSize' = '20' then 20.0$a$)>0 then return; end if;
  if strpos(definition,count_anchor)=0 or strpos(definition,page_anchor)=0 then
    raise exception 'Falta la paginación de 18 publicaciones del catálogo.';
  end if;
  definition:=replace(definition,count_anchor,count_anchor ||
    $a$ when p_filters->>'desktopPageSize' = '19' then 19.0 when p_filters->>'desktopPageSize' = '20' then 20.0$a$);
  definition:=replace(definition,page_anchor,
    $a$when p_filters->>'desktopPageSize' = '18' then 18 when p_filters->>'desktopPageSize' = '19' then 19 when p_filters->>'desktopPageSize' = '20' then 20 when$a$);
  execute definition;
end;
$migration$;

notify pgrst,'reload schema';
commit;
