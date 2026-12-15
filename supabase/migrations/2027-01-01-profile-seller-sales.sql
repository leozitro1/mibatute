begin;

create index if not exists profile_sale_operations_seller
 on public.sale_reservations(seller_id,created_at desc,id);

create function public.profile_pending_sales() returns integer
language sql stable security definer set search_path='' as $$
 select count(*)::integer from public.chats c
 join public.articulos a on a.id=c.articulo_id and a.owner_id=c.seller_id and a.mode='venta'
 where c.seller_id=auth.uid() and c.status='pending' and (
  (c.purchase_request->>'outcome'='pending' and (c.purchase_request->>'expires_at')::timestamptz>statement_timestamp())
  or (c.purchase_request is null and not c.direct_sale and a.status in ('reservado','reserved'))
 )
$$;

create function public.profile_seller_sales(p_status text default 'all',p_page integer default 1,
 p_chat uuid default null,p_article uuid default null,p_buyer uuid default null,p_search text default '',
 p_activity text default 'todos',p_sort text default 'priority')
returns jsonb language sql stable security definer set search_path='' as $$
 with seller_chats as (
  select c.* from public.chats c
  join public.articulos a on a.id=c.articulo_id and a.mode='venta'
  where auth.uid()=c.seller_id
 ), reservations as (
  select r.id,r.articulo_id as article_id,r.chat_id,r.buyer_id,r.quantity,
   case when c.purchase_request->>'outcome'='accepted'
     and (c.purchase_request->>'cycle')::integer=r.inventory_cycle
     and r.created_at between (c.purchase_request->>'expires_at')::timestamptz-interval '36 hours'
                          and (c.purchase_request->>'resolved_at')::timestamptz
     then (c.purchase_request->>'price')::numeric end as unit_price,
   coalesce(r.fulfilled_at,r.ended_at,r.created_at) as activity_at,
   case when r.canceled_by is not null or r.cancel_reason is not null then 'canceled'
        when r.fulfilled_at is not null then 'finished'
        when r.ended_at is not null then 'canceled' else 'negotiating' end as state,
   r.id as reservation, c.id is not null as chat_available,true as direct_sale,null::jsonb as purchase_request,
   r.cancel_reason as reason
  from public.sale_reservations r left join seller_chats c on c.id=r.chat_id
  where r.seller_id=auth.uid()
 ), operations as (
  select * from reservations
  union all
  select coalesce((c.purchase_request->>'id')::uuid,c.id),a.id,c.id,c.buyer_id,
   coalesce(c.interested_units,1),coalesce((c.purchase_request->>'price')::numeric,a.price),
   coalesce((c.purchase_request->>'resolved_at')::timestamptz,
    (c.purchase_request->>'expires_at')::timestamptz-interval '36 hours',c.updated_at,c.created_at),
   case when c.purchase_request->>'outcome' in ('rejected','canceled','expired','unavailable','price_changed')
     or (c.status='pending' and (c.purchase_request->>'expires_at')::timestamptz<=statement_timestamp()) then 'canceled'
    when c.status='pending' then 'pending'
    when not c.direct_sale and a.status in ('entregado','delivered') and a.buyer_id=c.buyer_id then 'finished'
    when c.status='closed' then 'canceled' else 'negotiating' end,
   null::uuid,true,c.direct_sale,c.purchase_request,null::text
  from seller_chats c join public.articulos a on a.id=c.articulo_id
  where (c.status='pending' or c.purchase_request->>'outcome' in ('rejected','canceled','expired','unavailable','price_changed')
    or not exists(select 1 from reservations r where r.chat_id=c.id))
  union all
  select a.id,a.id,null::uuid,a.buyer_id,1,a.price,a.delivered_at,'finished',
   null::uuid,false,false,null::jsonb,null::text
  from public.articulos a where a.owner_id=auth.uid() and a.mode='venta'
   and a.status in ('entregado','delivered') and a.buyer_id is not null and a.buyer_id<>auth.uid()
   and not exists(select 1 from seller_chats c where c.articulo_id=a.id and c.buyer_id=a.buyer_id)
   and not exists(select 1 from reservations r where r.article_id=a.id and r.buyer_id=a.buyer_id)
 ), matching as (
  select o.* from operations o
  where (case when p_chat is not null then o.chat_id=p_chat
             when p_article is not null then o.article_id=p_article and (p_buyer is null or o.buyer_id=p_buyer)
             else p_status='all' or o.state=p_status end)
    and (p_activity='todos' or p_activity='chat' and o.chat_available or p_activity='no_chat' and not o.chat_available)
    and (coalesce(btrim(p_search),'')='' or exists (
      select 1 from (select 1) base
      left join public.articulos a on a.id=o.article_id
      left join public.usuarios_publicos u on u.id=o.buyer_id
      where strpos(lower(concat_ws(' ',coalesce(a.title,a.titulo),u.nombre)),lower(left(btrim(p_search),100)))>0
    ))
 ), pagination as (
  select (least(500,greatest(1,coalesce(p_page,1)))-1)*12 as page_offset
 ), page as (
  select o.*,
   case when o.state not in ('pending','negotiating') then 2
        when o.state='pending' or p_sort in ('oldest','newest') then 0
        else 1 end as sort_priority,
   case when p_sort='oldest' then o.activity_at end as sort_oldest,
   case when p_sort is distinct from 'oldest' then o.activity_at end as sort_newest
  from matching o
  order by sort_priority,sort_oldest asc nulls last,sort_newest desc nulls last,o.id desc
  limit 12 offset (select page_offset from pagination)
 ), projected as (
  select p.*,coalesce(a.title,a.titulo,'Publicación retirada') as title,
   coalesce(nullif(a.image_url,''),a.imagen_url_principal) as image_url,
   coalesce(u.nombre,'Comprador') as other_name,a.inventory_available,rep.promedio as buyer_rating,rep.total as buyer_rating_count,
   p.state='finished' and a.id is not null and prior.id is null
     and (not rules.advanced or op.completed+make_interval(hours=>24*rules.days)>statement_timestamp())
     and op.reviewed=p.buyer_id as can_rate
  from page p left join public.articulos a on a.id=p.article_id
  left join public.usuarios_publicos u on u.id=p.buyer_id
  left join lateral (select promedio,total from public.reputacion_promedio where usuario_id=p.buyer_id) rep on p.state='pending'
  left join lateral public.reputation_operation(p.article_id,p.reservation,auth.uid()) op on p.state='finished'
  left join lateral public.reputation_rules_at(op.completed) rules on op.reviewed is not null
  left join lateral public.reputation_prior(p.article_id,p.reservation,auth.uid(),p.buyer_id) prior on op.reviewed is not null
 )
 select jsonb_build_object('rows',coalesce((
   select jsonb_agg(to_jsonb(p)-'sort_priority'-'sort_oldest'-'sort_newest'
     order by p.sort_priority,p.sort_oldest asc nulls last,p.sort_newest desc nulls last,p.id desc)
   from projected p
  ),'[]'),
  'hasMore',filtered.count > pagination.page_offset + 12,
  'count',filtered.count,'total',(select count(*) from operations))
 from pagination cross join (select count(*) from matching) filtered
$$;

revoke all on function public.profile_pending_sales(),public.profile_seller_sales(text,integer,uuid,uuid,uuid,text,text,text)
 from public,anon,authenticated;
grant execute on function public.profile_pending_sales(),public.profile_seller_sales(text,integer,uuid,uuid,uuid,text,text,text)
 to authenticated;
-- Check the selected reservation under the same article lock used by the existing actions.
create function public.profile_sale_reservation_action(p_chat uuid,p_reservation uuid,p_action text,p_reason text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare sale_article uuid;
begin
 select c.articulo_id into sale_article from public.chats c
 where c.id=p_chat and c.direct_sale and c.seller_id=auth.uid();
 if not found then raise exception 'No puedes gestionar esta operación.' using errcode='42501'; end if;
 perform 1 from public.articulos a where a.id=sale_article for update;
 if not exists(select 1 from public.sale_reservations r
  where r.id=p_reservation and r.chat_id=p_chat and r.articulo_id=sale_article
    and r.seller_id=auth.uid() and r.ended_at is null) then
  raise exception 'La reserva cambió. Actualiza tus ventas antes de continuar.';
 end if;
 if p_action='deliver' then return public.sale_inventory_reservation(p_chat,'deliver',null); end if;
 if p_action='cancel' then return public.cancel_sale_inventory_reservation(p_chat,p_reason); end if;
 raise exception 'Acción no disponible.';
end
$$;
revoke all on function public.profile_sale_reservation_action(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.profile_sale_reservation_action(uuid,uuid,text,text) to authenticated;

notify pgrst,'reload schema';
commit;
