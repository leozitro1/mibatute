begin;
create function public.seo_slug(p_value text) returns text language sql immutable set search_path='' as $$
 select coalesce(nullif(trim(both '-' from left(regexp_replace(translate(lower(coalesce(p_value,'')),
 'áéíóúüñàèìòùäëïöâêîôûç','aeiouunaeiouaeioaeiouc'),'[^a-z0-9]+','-','g'),85)),''),'publicacion')
$$;
alter table public.articulos add column seo_slug text;
update public.articulos set seo_slug=public.seo_slug(coalesce(nullif(title,''),titulo));
alter table public.articulos alter column seo_slug set not null;
create function public.keep_article_seo_slug() returns trigger language plpgsql set search_path='' as $$
begin
 if tg_op='INSERT' then new.seo_slug:=public.seo_slug(coalesce(nullif(new.title,''),new.titulo));
 else new.seo_slug:=old.seo_slug; end if;
 return new;
end;
$$;
create trigger zz_keep_article_seo_slug before insert or update on public.articulos
for each row execute function public.keep_article_seo_slug();

create view public.seo_public_articles as
select a.id,a.seo_slug,a.title,a.description,a.price,a.mode,a.city,a.locality,
 a.category,a.subcategory,a.catalog_category_id,a.catalog_subcategory_id,a.estado_producto,
 coalesce(nullif(a.image_url,''),nullif(a.imagen_url_principal,''),a.imagenes[1]) image,
 case when a.status in ('entregado','delivered','vendido','sold') or a.estado in ('entregado','delivered','vendido','sold') then 'vendida'
      when a.status='vencido' or a.estado='vencido'
       or coalesce(a.publication_expires_at,a.created_at+interval '1440 hours')<=now() then 'vencida'
      when a.status in ('reservado','reserved') or a.estado in ('reservado','reserved') then 'reservada'
      when a.mode='venta' and coalesce(a.inventory_available,0)<=0 then 'agotada'
      else 'disponible' end availability,
 case when jsonb_typeof(a.catalog_attributes->'marca')='string'
   and lower(a.catalog_attributes->>'marca') not in ('otra','sin marca')
   then nullif(trim(a.catalog_attributes->>'marca'),'') end brand
from public.articulos a
where a.mode in ('venta','donacion') and not a.catalog_review
 and coalesce(nullif(a.estado,''),a.status) in ('disponible','available','reservado','reserved','entregado','delivered','vendido','sold','vencido')
 and a.status in ('disponible','available','reservado','reserved','entregado','delivered','vendido','sold','vencido')
 and not exists(select 1 from jsonb_each_text(to_jsonb(a)) m
  where m.key in ('review_status','approval_status','moderation_status','revision_status')
  and lower(btrim(coalesce(m.value,''))) not in ('','approved','aprobado','none'))
 and not exists(select 1 from public.sale_dispute_holds h where h.articulo_id=a.id)
 and not public.account_publications_paused(a.owner_id)
 and not seller_transition.offer_paused(a.mode,a.owner_id)
 and exists(select 1 from public.market_cities c where c.name=a.city and c.active);
revoke all on public.seo_public_articles from public,anon,authenticated;

create function public.seo_article(p_id uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select to_jsonb(a) - 'catalog_category_id' - 'catalog_subcategory_id' ||
 jsonb_build_object('categoryId',case when c.id is not null then public.seo_slug(c.filter_key) end,
 'subcategoryId',case when s.id is not null then public.seo_slug(s.filter_key) end)
 from public.seo_public_articles a
 left join public.market_product_categories c on c.id=a.catalog_category_id and c.active
 left join public.market_product_subcategories s on s.id=a.catalog_subcategory_id and s.category_id=c.id and s.active
 where a.id=p_id
$$;
create function public.seo_landings() returns table(path text,label text,category text,subcategory text,city text,has_content boolean)
language sql stable security definer set search_path='' as $$
 with available as materialized (select * from public.seo_public_articles where availability='disponible')
 select '/categoria/'||public.seo_slug(c.filter_key),c.name,c.filter_key,null::text,coalesce(h.city,'Bogotá'),h.city is not null
 from public.market_product_categories c
 left join lateral(select a.city from available a where a.catalog_category_id=c.id order by (a.city='Bogotá') desc,a.city limit 1) h on true
 where c.active
 union all
 select '/categoria/'||public.seo_slug(c.filter_key)||'/'||public.seo_slug(s.filter_key),c.name||' · '||s.name,c.filter_key,s.filter_key,coalesce(h.city,'Bogotá'),h.city is not null
 from public.market_product_categories c join public.market_product_subcategories s on s.category_id=c.id and s.active
 left join lateral(select a.city from available a where a.catalog_category_id=c.id and a.catalog_subcategory_id=s.id order by (a.city='Bogotá') desc,a.city limit 1) h on true
 where c.active
 union all
 select '/ciudad/'||public.seo_slug(c.name),c.name,null,null,c.name,exists(select 1 from available a where a.city=c.name)
 from public.market_cities c where c.active
$$;

create function public.seo_landing(p_path text) returns jsonb
language sql stable security definer set search_path='' as $$
 with landings as materialized (select * from public.seo_landings())
 select to_jsonb(l)||jsonb_build_object('links',(select coalesce(jsonb_agg(path order by path),'[]')
   from landings where has_content and starts_with(path,l.path||'/')), 'items',(select coalesce(jsonb_agg(to_jsonb(a)),'[]') from
 (select id,seo_slug,title,price,image,city from public.seo_public_articles a where a.city=l.city and a.availability='disponible'
 and (l.category is null or a.category=l.category) and (l.subcategory is null or a.subcategory=l.subcategory)
 order by a.id limit 12) a))
 from landings l where l.path=p_path
$$;

create function public.seo_sitemap(p_page integer default 0) returns jsonb
language sql stable security definer set search_path='' as $$
 select case when p_page=0 then jsonb_build_object(
 'pages',ceil((select count(*) from public.seo_public_articles where availability='disponible')/5000.0),
 'paths',(select coalesce(jsonb_agg(path order by path),'[]') from public.seo_landings() where has_content))
 else (select coalesce(jsonb_agg('/producto/'||seo_slug||'-'||id order by id),'[]') from
  (select id,seo_slug from public.seo_public_articles where availability='disponible'
   order by id limit 5000 offset ((greatest(p_page,1)::bigint-1)*5000)) a) end
$$;

revoke all on function public.seo_landings(),public.keep_article_seo_slug(), public.seo_article(uuid),public.seo_landing(text),public.seo_sitemap(integer) from public,anon,authenticated;
grant execute on function public.seo_article(uuid),public.seo_landing(text),public.seo_sitemap(integer) to anon,authenticated;
notify pgrst,'reload schema';
commit;
