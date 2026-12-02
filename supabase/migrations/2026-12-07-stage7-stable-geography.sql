begin;

create or replace function public.seo_landings() returns table(path text,label text,category text,subcategory text,city text,has_content boolean)
language sql stable security definer set search_path='' as $$
 with available as materialized (select * from public.seo_public_articles where availability='disponible')
 select '/categoria/'||public.seo_slug(c.filter_key),c.name,c.filter_key,null::text,null::text,exists(select 1 from available a where a.catalog_category_id=c.id)
 from public.market_product_categories c
 where c.active
 union all
 select '/categoria/'||public.seo_slug(c.filter_key)||'/'||public.seo_slug(s.filter_key),c.name||' · '||s.name,c.filter_key,s.filter_key,null::text,exists(select 1 from available a where a.catalog_category_id=c.id and a.catalog_subcategory_id=s.id)
 from public.market_product_categories c join public.market_product_subcategories s on s.category_id=c.id and s.active
 where c.active
 union all
 select '/ciudad/'||public.seo_slug(c.name),c.name,null,null,c.name,exists(select 1 from available a where a.city=c.name)
 from public.market_cities c where c.active
$$;

create or replace function public.seo_landing(p_path text) returns jsonb
language sql stable security definer set search_path='' as $$
 with landings as materialized (select * from public.seo_landings())
 select to_jsonb(l)||jsonb_build_object('links',(select coalesce(jsonb_agg(path order by path),'[]')
   from landings where has_content and starts_with(path,l.path||'/')), 'items',(select coalesce(jsonb_agg(to_jsonb(a)),'[]') from
 (select id,seo_slug,title,price,image,city from public.seo_public_articles a where (l.city is null or a.city=l.city) and a.availability='disponible'
 and (l.category is null or a.category=l.category) and (l.subcategory is null or a.subcategory=l.subcategory)
 order by a.id limit 12) a))
 from landings l where l.path=p_path
$$;


-- Keep the approved search and ranking. Expand only the geographic predicate
-- for a category landing whose selector is set to all enabled cities.
do $$
declare definition text:=pg_get_functiondef('public.home_article_page(jsonb,integer)'::regprocedure);
 before_city text:=$old$a.city = coalesce(p_filters->>'city', 'Bogotá')$old$;
 after_city text:=$new$(
   a.city = coalesce(p_filters->>'city', 'Bogotá')
   or (p_filters->>'city'='Todas las ciudades'
    and a.city in (select c->>'city' from jsonb_array_elements(public.market_location_catalog()) c
                  where c->'active'='true'::jsonb))
 )$new$;
begin
 if strpos(definition,before_city)=0 then raise exception 'Falta el selector geográfico del catálogo.';end if;
 execute replace(definition,before_city,after_city);
end;
$$;

notify pgrst,'reload schema';
commit;
