begin;

-- Preserve existing city URLs across subsequent display-name changes.
alter table public.market_cities add column seo_slug text;
update public.market_cities set seo_slug=public.seo_slug(name);
alter table public.market_cities alter column seo_slug set not null;
alter table public.market_cities add constraint market_cities_seo_slug_format
 check (seo_slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$');
-- Fail safely on collisions for review before applying to production.
create unique index market_cities_seo_slug_key on public.market_cities(seo_slug);

create function public.keep_city_seo_slug() returns trigger
language plpgsql set search_path='' as $$
begin
 if tg_op='INSERT' then new.seo_slug:=public.seo_slug(new.name);
 else new.seo_slug:=old.seo_slug; end if;
 return new;
end $$;
create trigger keep_city_seo_slug before insert or update on public.market_cities
for each row execute function public.keep_city_seo_slug();

create unique index market_categories_seo_slug_key
 on public.market_product_categories(public.seo_slug(filter_key));
create unique index market_subcategories_seo_slug_key
 on public.market_product_subcategories(category_id,public.seo_slug(filter_key));
create function public.keep_taxonomy_seo_slug() returns trigger
language plpgsql set search_path='' as $$
begin
 if public.seo_slug(new.filter_key)<>public.seo_slug(old.filter_key) then
  raise exception 'La URL de una categoría existente debe conservarse.';
 end if;
 return new;
end $$;
create trigger keep_category_seo_slug before update of filter_key on public.market_product_categories
for each row execute function public.keep_taxonomy_seo_slug();
create trigger keep_subcategory_seo_slug before update of filter_key on public.market_product_subcategories
for each row execute function public.keep_taxonomy_seo_slug();

-- Keep the public SEO projection aligned with the catalog's time-based hiding.
do $$
declare definition text:=pg_get_viewdef('public.seo_public_articles'::regclass,true);
begin
 execute 'create or replace view public.seo_public_articles as select q.* from ('||
 regexp_replace(definition,';[[:space:]]*$','')||') q where exists (select 1 from public.articulos a where a.id=q.id
 and (a.catalog_hide_at is null or a.catalog_hide_at>now()))';
end $$;

create or replace function public.seo_landings()
returns table(path text,label text,category text,subcategory text,city text,has_content boolean)
language sql stable security definer set search_path='' as $$
 with available as materialized (
  select city,catalog_category_id,catalog_subcategory_id from public.seo_public_articles
  where availability='disponible'
 )
 select '/categoria/'||public.seo_slug(c.filter_key),c.name,c.filter_key,null::text,null::text,
  exists(select 1 from available a where a.catalog_category_id=c.id)
 from public.market_product_categories c where c.active
 union all
 select '/categoria/'||public.seo_slug(c.filter_key)||'/'||public.seo_slug(s.filter_key),
  c.name||' · '||s.name,c.filter_key,s.filter_key,null::text,
  exists(select 1 from available a where a.catalog_category_id=c.id and a.catalog_subcategory_id=s.id)
 from public.market_product_categories c join public.market_product_subcategories s
 on s.category_id=c.id and s.active where c.active
 union all
 select '/ciudad/'||c.seo_slug,c.name,null::text,null::text,c.name,
  exists(select 1 from available a where a.city=c.name)
 from public.market_cities c where c.active
$$;

create function public.seo_home_links() returns jsonb
language sql stable security definer set search_path='' as $$
 with landings as materialized (select * from public.seo_landings() where has_content),
 cities as (select path,label from landings where path like '/ciudad/%' order by label limit 8),
 categories as (select path,label from landings where path like '/categoria/%'
  and split_part(path,'/',4)='' order by label limit 12)
 select jsonb_build_object(
  'cities',coalesce((select jsonb_agg(to_jsonb(cities) order by label) from cities),'[]'::jsonb),
  'categories',coalesce((select jsonb_agg(to_jsonb(categories) order by label) from categories),'[]'::jsonb)
 )
$$;

-- Fetch one extra row to determine the next page without counting the catalog.
create function public.seo_catalog_page(p_path text,p_page integer default 1) returns jsonb
language plpgsql stable security definer set search_path='' as $$
#variable_conflict use_variable
declare
 city_name text; category_key text; subcategory_key text;
 category_id text; subcategory_id text; label text;
 items jsonb; links jsonb;
begin
 if p_page is null or p_page<1 or p_page>1000000 then return null; end if;
 if p_path ~ '^/ciudad/[a-z0-9]+(-[a-z0-9]+)*$' then
  select c.name,c.name into city_name,label from public.market_cities c
  where c.active and c.seo_slug=split_part(p_path,'/',3);
 elsif p_path ~ '^/categoria/[a-z0-9]+(-[a-z0-9]+)*(/[a-z0-9]+(-[a-z0-9]+)*)?$' then
  select c.id,c.filter_key,c.name into category_id,category_key,label
  from public.market_product_categories c where c.active and public.seo_slug(c.filter_key)=split_part(p_path,'/',3);
  if category_id is not null and split_part(p_path,'/',4)<>'' then
   select s.id,s.filter_key,label||' · '||s.name into subcategory_id,subcategory_key,label
   from public.market_product_subcategories s where s.active and s.category_id=category_id
   and public.seo_slug(s.filter_key)=split_part(p_path,'/',4);
   if subcategory_id is null then return null; end if;
  end if;
 end if;
 if label is null then return null; end if;
 select coalesce(jsonb_agg(to_jsonb(x) order by x.id),'[]'::jsonb) into items
 from (select a.id,a.seo_slug,a.title,a.image,a.price from public.seo_public_articles a
  where a.availability='disponible' and (city_name is null or a.city=city_name)
  and (category_id is null or a.catalog_category_id=category_id)
  and (subcategory_id is null or a.catalog_subcategory_id=subcategory_id)
  order by a.id limit 13 offset ((p_page::bigint-1)*12)) x;
 if jsonb_array_length(items)=0 then return null; end if;
 if category_id is not null and subcategory_id is null then
  select coalesce(jsonb_agg('/categoria/'||public.seo_slug(category_key)||'/'||public.seo_slug(s.filter_key)
   order by s.position,s.name),'[]'::jsonb) into links
  from public.market_product_subcategories s where s.active and s.category_id=category_id
  and exists(select 1 from public.seo_public_articles a where a.availability='disponible'
   and a.catalog_category_id=category_id and a.catalog_subcategory_id=s.id);
 else links:='[]'::jsonb; end if;
 return jsonb_build_object('path',p_path,'label',label,'city',city_name,'category',category_key,
  'subcategory',subcategory_key,'has_content',true,'items',items,'links',links);
end $$;

revoke all on function public.seo_home_links(),public.seo_catalog_page(text,integer),
 public.keep_city_seo_slug(),public.keep_taxonomy_seo_slug() from public,anon,authenticated;
grant execute on function public.seo_home_links(),public.seo_catalog_page(text,integer) to anon,authenticated;
notify pgrst,'reload schema';
commit;
