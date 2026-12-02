begin;

-- Extend the existing desktop sizes, including the slot reserved for an ad.
do $migration$
declare
 definition text:=pg_get_functiondef('public.home_article_page(jsonb,integer)'::regprocedure);
 count_anchor text:=$anchor$case when p_filters->>'desktopPageSize' = '11' then 11.0$anchor$;
 page_anchor text:=$anchor$case when p_filters->>'desktopPageSize' = '11' then 11 when$anchor$;
begin
 if strpos(definition,$marker$p_filters->>'desktopPageSize' = '15' then 15.0$marker$)>0 then return; end if;
 if strpos(definition,count_anchor)=0 or strpos(definition,page_anchor)=0 then
  raise exception 'Revisa el cálculo de paginación de escritorio antes de ampliarlo.';
 end if;
 definition:=replace(definition,count_anchor,
  $patch$case when p_filters->>'desktopPageSize' = '14' then 14.0 when p_filters->>'desktopPageSize' = '15' then 15.0 when p_filters->>'desktopPageSize' = '11' then 11.0$patch$);
 definition:=replace(definition,page_anchor,
  $patch$case when p_filters->>'desktopPageSize' = '14' then 14 when p_filters->>'desktopPageSize' = '15' then 15 when p_filters->>'desktopPageSize' = '11' then 11 when$patch$);
 execute definition;
end;
$migration$;

notify pgrst,'reload schema';
commit;
