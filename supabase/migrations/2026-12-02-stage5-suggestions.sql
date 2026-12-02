begin;
create function public.catalog_search_suggestions(p_term text,p_city text default 'Bogotá')
returns setof text language plpgsql stable security invoker set search_path=public,extensions as $$
declare term text;
begin
 if length(coalesce(p_term,''))>160 or length(coalesce(p_city,''))>100 then
  raise exception 'Acorta el término de búsqueda.' using errcode='22023';
 end if;
 term:=public.catalog_search_normalize(p_term);
 if length(term)<2 then return;end if;
 return query
 with articles as materialized (
  select coalesce(nullif(a.title,''),a.titulo) title,a.catalog_attributes attrs
  from public.articulos a where a.city=p_city
   and a.catalog_search_rank_document @@ public.catalog_search_prefix(term)
   and coalesce(a.estado,a.status) in ('disponible','available')
   and (a.mode<>'venta' or a.inventory_available>0)
   and coalesce(a.publication_expires_at,a.created_at+interval '60 days')>now()
   and (a.catalog_hide_at is null or a.catalog_hide_at>now())
   and not public.account_publications_paused(coalesce(a.owner_id,a.usuario_id))
   and not seller_transition.offer_paused(a.mode,coalesce(a.owner_id,a.usuario_id))
   and not exists(select 1 from jsonb_each_text(to_jsonb(a)) f where f.key in ('review_status','approval_status','moderation_status','revision_status')
      and lower(btrim(coalesce(f.value,''))) not in ('','approved','aprobado','none'))
  order by ts_rank_cd(a.catalog_search_rank_document,public.catalog_search_prefix(term)) desc,a.id limit 24
 ), taxonomy as materialized (
  select value as category from jsonb_array_elements(public.market_product_taxonomy())
 ), labels as (
  select title label,1 priority from articles
  union all select attrs->>'marca',2 from articles
  union all select attrs->>'modelo',2 from articles
  union all select concat_ws(' ',attrs->>'marca',attrs->>'modelo'),2 from articles
  union all select category->>'label',3 from taxonomy
  union all select s->>'label',3 from taxonomy,
   jsonb_array_elements(category->'children') s
 )
 select label from labels
 where label is not null and length(label) between 2 and 160
  and public.catalog_search_normalize(label) like term||'%'
 group by label order by min(priority),length(label),label limit 6;
end;
$$;
revoke all on function public.catalog_search_suggestions(text,text) from public;
grant execute on function public.catalog_search_suggestions(text,text) to anon,authenticated;
notify pgrst,'reload schema';
commit;
