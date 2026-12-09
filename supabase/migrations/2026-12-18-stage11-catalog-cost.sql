-- Avoid executing purchase checks for rows that cannot have a qualifying reservation.
-- Keep the same invoker/RLS, ranking, output and three-valued SQL behaviour.
do $$
declare
 code text := pg_get_functiondef('public.home_article_page(jsonb,integer)'::regprocedure);
 original text := code;
 old_reservation text := $source$(public.has_open_purchase(a.id) and (coalesce(a.publication_expires_at,a.created_at+interval '1440 hours')<=now() or a.inventory_available=0 or a.status='vencido' or a.estado='vencido')) as reserved$source$;
 new_reservation text := $source$case when a.mode='venta' and a.inventory_reserved>0 then
      case (coalesce(a.publication_expires_at,a.created_at+interval '1440 hours')<=now() or a.inventory_available=0 or a.status='vencido' or a.estado='vencido')
        when false then false when true then public.has_open_purchase(a.id)
        else public.has_open_purchase(a.id) and null::boolean end
      else false end as reserved$source$;
begin
 if strpos(code,old_reservation)=0 then raise exception 'La definición de catálogo difiere de la evaluada'; end if;
 code:=replace(code,old_reservation,new_reservation);
 code:=replace(code,'public.catalog_search_prefix(term) as query','case when term<>'''' then public.catalog_search_prefix(term) end as query');
 code:=replace(code,'public.catalog_search_prefix(left(anchors[1],3)) as typo_prefix_first',
  'case when anchors[1] is not null then public.catalog_search_prefix(left(anchors[1],3)) end as typo_prefix_first');
 code:=replace(code,'public.catalog_search_prefix(left(anchors[2],3)) as typo_prefix_second',
  'case when anchors[2] is not null then public.catalog_search_prefix(left(anchors[2],3)) end as typo_prefix_second');
 if code=original then raise exception 'La optimización no se aplicó'; end if;
 execute code;
end $$;
