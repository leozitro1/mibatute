begin;

-- Provider metadata and transactional columns stay behind authorized RPCs.
revoke select on public.articulos,public.articulo_imagenes from public,anon,authenticated;
grant select (id,seo_slug,titulo,title,mode,tipo,estado,status,size_class,city,locality,description,catalog_attributes,
 inventory_available,price,interested_count,usuario_id,owner_id,updated_at,created_at,publication_expires_at,catalog_hide_at,
 image_url,imagen_url_principal,imagenes,is_featured,category,categoria,subcategory,subcategoria,estado_producto,catalog_search_rank_document,catalog_search_identity)
 on public.articulos to anon,authenticated;
grant select (id,articulo_id,url,position) on public.articulo_imagenes to anon,authenticated;

-- The search vectors derive exclusively from fields already public.
create function public.market_catalog_visible(p_id uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.seo_public_articles a where a.id=p_id
  and a.availability in ('disponible','agotada','reservada'))
$$;

create function public.market_article_readable(p_id uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select public.market_catalog_visible(p_id)
 or exists (select 1 from public.articulos a where a.id=p_id and auth.uid() is not null and (
  auth.uid() in (a.owner_id,a.usuario_id,a.buyer_id,a.comprador_id,a.ganador_id,a.winner_id,a.recipient_id)
  or exists(select 1 from public.chats c where c.articulo_id=a.id and auth.uid() in (c.buyer_id,c.seller_id,c.owner_id,c.usuario_id))
  or public.staff_permission('moderation')))
$$;

-- A pending chat grants its own context, never another buyer's identity or pickup reference.
create function public.market_private_article(p_id uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select (case when access.assigned or access.staff then to_jsonb(a)
   else jsonb_build_object('id',a.id,'seo_slug',a.seo_slug,'title',a.title,'description',a.description,
    'mode',a.mode,'status',a.status,'estado',a.estado,'price',a.price,'city',a.city,'locality',a.locality,
    'category',a.category,'subcategory',a.subcategory,'catalog_attributes',a.catalog_attributes,
    'estado_producto',a.estado_producto,'size_class',a.size_class,'inventory_available',a.inventory_available,
    'owner_id',a.owner_id,'usuario_id',a.usuario_id,'is_featured',a.is_featured,
    'image_url',a.image_url,'imagen_url_principal',a.imagen_url_principal,'imagenes',a.imagenes,
    'created_at',a.created_at,'updated_at',a.updated_at,'publication_expires_at',a.publication_expires_at)
    || case when exists(select 1 from public.sale_reservations r where r.articulo_id=a.id and r.buyer_id=auth.uid()
     and ((r.ended_at is null and r.expires_at>now()) or r.fulfilled_at is not null))
     then jsonb_build_object('location_reference',a.location_reference) else '{}'::jsonb end end)
  || jsonb_build_object(
   'article_view_totals',case when access.owner or access.staff then
    (select jsonb_build_object('view_count',v.view_count) from public.article_view_totals v where v.article_id=a.id) end,
   'articulo_imagenes',coalesce((select jsonb_agg(
    case when access.owner or access.staff then to_jsonb(i)
    else jsonb_build_object('id',i.id,'url',i.url,'position',i.position) end order by i.position,i.id)
    from public.articulo_imagenes i where i.articulo_id=a.id),'[]'::jsonb),
   'owner_public',(select jsonb_build_object('id',u.id,'nombre',u.nombre,'foto_url',u.foto_url)
     from public.usuarios_publicos u where u.id=a.owner_id),
   'buyer_public',case when access.assigned or access.staff then
    (select jsonb_build_object('id',u.id,'nombre',u.nombre,'foto_url',u.foto_url)
      from public.usuarios_publicos u where u.id=a.buyer_id) end,
   'transaction_chat',(select to_jsonb(c) from public.chats c where c.articulo_id=a.id
    and auth.uid() in (c.buyer_id,c.seller_id,c.owner_id,c.usuario_id)
    order by (c.buyer_id=coalesce(a.buyer_id,a.ganador_id,a.winner_id,a.recipient_id)) desc nulls last,c.created_at desc limit 1))
 from public.articulos a cross join lateral (select
  auth.uid() in (a.owner_id,a.usuario_id) as owner,
  auth.uid() in (a.owner_id,a.usuario_id,a.buyer_id,a.comprador_id,a.ganador_id,a.winner_id,a.recipient_id) as assigned,
  public.staff_permission('moderation') as staff) access
 where a.id=p_id and auth.uid() is not null and (access.assigned or access.staff
  or exists(select 1 from public.chats c where c.articulo_id=a.id and auth.uid() in (c.buyer_id,c.seller_id,c.owner_id,c.usuario_id)))
$$;

create or replace function public.article_context(p_article_id uuid default null)
returns setof jsonb language sql stable security definer set search_path='' as $$
 select s.item from (
  select a.id from public.articulos a
  where (p_article_id is not null and a.id=p_article_id)
   or (p_article_id is null and auth.uid() in (a.owner_id,a.usuario_id))
  order by a.created_at desc,a.id limit 100
 ) a cross join lateral (select public.market_private_article(a.id) as item) s
 where s.item is not null
$$;

create function public.my_market_purchases() returns setof jsonb
language sql stable security definer set search_path='' as $$
 select s.item from public.articulos a cross join lateral (select public.market_private_article(a.id) as item) s
 where auth.uid() is not null and (
 auth.uid() in (a.buyer_id,a.comprador_id)
 or exists(select 1 from public.chats c where c.articulo_id=a.id and c.buyer_id=auth.uid()))
 and s.item is not null order by a.created_at desc,a.id
$$;

create function public.my_article_image_files(p_article uuid default null,p_image uuid default null) returns setof jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('id',i.id,'articulo_id',i.articulo_id,'url',i.url,'position',i.position,'path',i.path,'file_id',i.file_id)
 from public.articulo_imagenes i join public.articulos a on a.id=i.articulo_id
 where auth.uid() is not null and auth.uid()=i.owner_id and auth.uid() in (a.owner_id,a.usuario_id)
   and ((p_article is not null and i.articulo_id=p_article) or (p_image is not null and i.id=p_image))
$$;

revoke all on function public.market_article_readable(uuid),public.market_private_article(uuid),public.article_context(uuid),
 public.my_market_purchases(),public.my_article_image_files(uuid,uuid) from public,anon,authenticated;
grant execute on function public.market_article_readable(uuid) to anon,authenticated;
grant execute on function public.article_context(uuid),public.my_market_purchases(),public.my_article_image_files(uuid,uuid) to authenticated;

drop policy "Articulos visibles" on public.articulos;
drop policy seller_registration_visibility on public.articulos;
drop policy hide_blocked_owner_articles on public.articulos;
drop policy sanction_publication_visibility on public.articulos;
create policy "Articulos visibles" on public.articulos for select to anon,authenticated
 using(public.market_article_readable(id));

drop policy "Imagenes visibles" on public.articulo_imagenes;
create policy "Imagenes visibles" on public.articulo_imagenes for select to anon,authenticated
 using(public.market_article_readable(articulo_id));

-- Existing favorite records keep their status with removed content redacted.
do $$
declare definition text:=pg_get_functiondef('public.my_article_favorites()'::regprocedure);
begin
 if strpos(definition,'not public.account_publications_paused(a.owner_id)')=0 then raise exception 'Falta la protección de favoritos.';end if;
 execute replace(definition,'not public.account_publications_paused(a.owner_id)',
  'exists (select 1 from public.seo_public_articles p where p.id=a.id) and not public.account_publications_paused(a.owner_id)');
end $$;

create or replace function public.my_rescue_applications()
returns setof jsonb language sql stable security definer set search_path='' as $$
 with applications as (
  select id,articulo_id,created_at,justificacion,false as rejected from public.postulaciones where usuario_id=auth.uid()
  union all
  select id,articulo_id,created_at,null::text,true from public.postulaciones_rechazadas
    where usuario_id=auth.uid() and created_at>now()-interval '24 hours'
 )
 select jsonb_build_object('id',p.id,'articulo_id',p.articulo_id,'created_at',p.created_at,'justificacion',p.justificacion,
 '_source',case when p.rejected then 'rechazadas' else 'postulaciones' end,
 '_rejectedAt',case when p.rejected then p.created_at end,'articulo',
 coalesce(public.market_private_article(a.id),case when exists(select 1 from public.seo_public_articles v where v.id=a.id
 and v.availability in ('disponible','agotada','reservada')) then jsonb_build_object(
 'id',a.id,'title',a.title,'description',a.description,'mode',a.mode,'status',a.status,'estado',a.estado,
 'price',a.price,'city',a.city,'locality',a.locality,'category',a.category,'subcategory',a.subcategory,
 'estado_producto',a.estado_producto,'size_class',a.size_class,'owner_id',a.owner_id,'image_url',a.image_url,
 'imagen_url_principal',a.imagen_url_principal,'imagenes',a.imagenes,'created_at',a.created_at,'updated_at',a.updated_at)
 else jsonb_build_object('id',a.id,'title','Publicación no disponible','mode',a.mode,'status','no-disponible') end))
 from applications p join public.articulos a on a.id=p.articulo_id where auth.uid() is not null
$$;
revoke all on function public.my_rescue_applications() from public,anon;
grant execute on function public.my_rescue_applications() to authenticated;

-- A photograph can only be attached to an article owned by the same account.
drop policy "Gestionar imagenes propias" on public.articulo_imagenes;
create policy market_image_insert on public.articulo_imagenes for insert to authenticated
 with check (owner_id=auth.uid() and exists(select 1 from public.articulos a where a.id=articulo_id and a.owner_id=auth.uid()));
create policy market_image_update on public.articulo_imagenes for update to authenticated
 using (owner_id=auth.uid() and exists(select 1 from public.articulos a where a.id=articulo_id and a.owner_id=auth.uid()))
 with check (owner_id=auth.uid() and exists(select 1 from public.articulos a where a.id=articulo_id and a.owner_id=auth.uid()));
create policy market_image_delete on public.articulo_imagenes for delete to authenticated
 using (owner_id=auth.uid() and exists(select 1 from public.articulos a where a.id=articulo_id and a.owner_id=auth.uid()));

create or replace function public.notification_chat_context(p_chat_id uuid)
returns setof jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id',a.id,'title',a.title,'mode',a.mode,'owner_id',a.owner_id,
    'buyer_id',case when auth.uid()=a.owner_id or auth.uid()=a.buyer_id then a.buyer_id end,'ganador_id',case when auth.uid()=a.owner_id or auth.uid()=a.ganador_id then a.ganador_id end,'winner_id',case when auth.uid()=a.owner_id or auth.uid()=a.winner_id then a.winner_id end,'recipient_id',case when auth.uid()=a.owner_id or auth.uid()=a.recipient_id then a.recipient_id end,
    'status',a.status,'estado',a.estado,'created_at',a.created_at,'delivered_at',a.delivered_at,
    'image_url',a.image_url,'imagen_url_principal',a.imagen_url_principal,
    'transaction_chat',to_jsonb(c),
    'owner_public',(select jsonb_build_object('id',u.id,'nombre',u.nombre,'foto_url',u.foto_url)
      from public.usuarios_publicos u where u.id=c.seller_id),
    'buyer_public',(select jsonb_build_object('id',u.id,'nombre',u.nombre,'foto_url',u.foto_url)
      from public.usuarios_publicos u where u.id=c.buyer_id)
  )
  from public.chats c join public.articulos a on a.id=c.articulo_id
  where c.id=p_chat_id and auth.uid() is not null and auth.uid() in (c.buyer_id,c.seller_id)
    and not exists(select 1 from public.usuarios u where u.id=auth.uid() and (
      coalesce((to_jsonb(u)->>'is_blocked')::boolean,false)
      or coalesce((to_jsonb(u)->>'bloqueado')::boolean,false)
      or coalesce((to_jsonb(u)->>'blocked')::boolean,false)
      or (to_jsonb(u)->>'ban_until')::timestamptz>now()));
$$;

revoke all on function public.market_catalog_visible(uuid) from public,anon,authenticated;
grant execute on function public.market_catalog_visible(uuid) to anon,authenticated;
-- Keep the indexed ranking unchanged and avoid reading the whole article row.
do $$
declare definition text:=pg_get_functiondef('public.catalog_search_suggestions(text,text)'::regprocedure);
 original text:=$old$and not exists(select 1 from jsonb_each_text(to_jsonb(a)) f where f.key in ('review_status','approval_status','moderation_status','revision_status')
      and lower(btrim(coalesce(f.value,''))) not in ('','approved','aprobado','none'))$old$;
begin
 if strpos(definition,original)=0 then raise exception 'Cambió la consulta de sugerencias.';end if;
 execute replace(definition,original,'and public.market_catalog_visible(a.id)');
end $$;

-- Former participants receive lifecycle changes without the next participant's identity.
do $$
declare definition text:=pg_get_functiondef('public.market_user_signal()'::regprocedure);
 original text:=$old$'kind','article','action',tg_op,'article',state)$old$;
begin
 if strpos(definition,original)=0 then raise exception 'Cambió el aviso privado de publicación.';end if;
 execute replace(definition,original,$new$'kind','article','action',tg_op,'article',case
  when member=(r->>'owner_id')::uuid or member in ((r->>'buyer_id')::uuid,(r->>'ganador_id')::uuid,
    (r->>'winner_id')::uuid,(r->>'recipient_id')::uuid) then state
  else state || jsonb_build_object('buyer_id',null,'ganador_id',null,'winner_id',null,'recipient_id',null)
 end)$new$);
end $$;

notify pgrst,'reload schema';
commit;
