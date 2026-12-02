begin;
-- Public gallery and card fields allow React to reuse the same authorized snapshot.
create or replace function public.seo_article(p_id uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select to_jsonb(a)-'catalog_category_id'-'catalog_subcategory_id' ||
 jsonb_build_object('categoryId',case when c.id is not null then public.seo_slug(c.filter_key) end,
 'subcategoryId',case when s.id is not null then public.seo_slug(s.filter_key) end,
 'card',case when a.availability='disponible' then jsonb_build_object(
 'owner_id',r.owner_id,'inventory_available',r.inventory_available,'interested_count',r.interested_count,
 'is_featured',r.is_featured,'size_class',r.size_class,'catalog_attributes',r.catalog_attributes,
 'created_at',r.created_at,'updated_at',r.updated_at,'publication_expires_at',r.publication_expires_at,
 'image_url',a.image,'imagenes',r.imagenes,'articulo_imagenes',coalesce((
  select jsonb_agg(jsonb_build_object('id',i.id,'url',i.url,'position',i.position) order by i.position,i.id)
  from public.articulo_imagenes i where i.articulo_id=a.id),'[]'::jsonb)) end)
 from public.seo_public_articles a join public.articulos r on r.id=a.id
 left join public.market_product_categories c on c.id=a.catalog_category_id and c.active
 left join public.market_product_subcategories s on s.id=a.catalog_subcategory_id and s.category_id=c.id and s.active
 where a.id=p_id
$$;

notify pgrst,'reload schema';
commit;
