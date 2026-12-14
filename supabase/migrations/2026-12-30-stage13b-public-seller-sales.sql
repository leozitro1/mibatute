begin;

create index if not exists reputation_legacy_seller_sales_idx
 on public.articulos(owner_id,id)
 where mode='venta' and status in ('entregado','delivered') and delivered_at is not null and buyer_id is not null;

create function public.public_seller_reputation(p_seller uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object(
  'promedio',rep.promedio,'total',coalesce(rep.total,0),
  'sales',
   (select count(*) from public.sale_reservations r
     where r.seller_id=p_seller and r.buyer_id<>p_seller and r.fulfilled_at is not null
       and r.canceled_by is null and r.cancel_reason is null)
   + (select count(*) from public.articulos a
       where a.owner_id=p_seller and a.mode='venta' and a.status in ('entregado','delivered')
         and a.delivered_at is not null and a.buyer_id is not null and a.buyer_id<>p_seller
         and not exists (
          select 1 from public.sale_reservations r
           where r.articulo_id=a.id and r.seller_id=p_seller and r.buyer_id=a.buyer_id
         ))
 )
 from public.usuarios_publicos u
 left join public.reputacion_promedio rep on rep.usuario_id=u.id
 where u.id=p_seller
$$;

revoke all on function public.public_seller_reputation(uuid) from public,anon,authenticated;
grant execute on function public.public_seller_reputation(uuid) to anon,authenticated;
notify pgrst,'reload schema';

commit;
