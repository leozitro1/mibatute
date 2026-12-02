begin;
do $migration$
declare
 definition text:=pg_get_functiondef('public.home_article_page(jsonb,integer)'::regprocedure);
 count_anchor text:=$anchor$case when p_filters->>'desktopPageSize' = '14' then 14.0$anchor$;
 page_anchor text:=$anchor$case when p_filters->>'desktopPageSize' = '14' then 14 when$anchor$;
begin
 if strpos(definition,$marker$p_filters->>'desktopPageSize' = '18' then 18.0$marker$)>0 then return; end if;
 if strpos(definition,count_anchor)=0 or strpos(definition,page_anchor)=0 then
  raise exception 'Falta aplicar la ampliación anterior del catálogo de escritorio.';
 end if;
 definition:=replace(definition,count_anchor,
  $patch$case when p_filters->>'desktopPageSize' = '16' then 16.0 when p_filters->>'desktopPageSize' = '17' then 17.0 when p_filters->>'desktopPageSize' = '18' then 18.0 when p_filters->>'desktopPageSize' = '14' then 14.0$patch$);
 definition:=replace(definition,page_anchor,
  $patch$case when p_filters->>'desktopPageSize' = '16' then 16 when p_filters->>'desktopPageSize' = '17' then 17 when p_filters->>'desktopPageSize' = '18' then 18 when p_filters->>'desktopPageSize' = '14' then 14 when$patch$);
 execute definition;
end;
$migration$;
notify pgrst,'reload schema';
commit;
