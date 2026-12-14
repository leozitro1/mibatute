begin;
create index if not exists reputation_fulfilled_buyer_idx on public.sale_reservations(buyer_id,fulfilled_at desc,id)
 where fulfilled_at is not null and canceled_by is null and cancel_reason is null;
create index if not exists reputation_fulfilled_seller_idx on public.sale_reservations(seller_id,fulfilled_at desc,id)
 where fulfilled_at is not null and canceled_by is null and cancel_reason is null;

create function public.my_reputation_sales() returns jsonb
language sql stable security definer set search_path='' as $$
 with recent as (
  (select id,articulo_id,fulfilled_at from public.sale_reservations
   where buyer_id=auth.uid() and fulfilled_at is not null and canceled_by is null and cancel_reason is null
   order by fulfilled_at desc,id limit 30)
  union all
  (select id,articulo_id,fulfilled_at from public.sale_reservations
   where seller_id=auth.uid() and fulfilled_at is not null and canceled_by is null and cancel_reason is null and buyer_id<>auth.uid()
   order by fulfilled_at desc,id limit 30)
 ), page as (
  select * from recent order by fulfilled_at desc,id limit 30
 )
 select coalesce(jsonb_agg(jsonb_build_object('reservation',r.id,'article',a.id,'title',coalesce(a.title,a.titulo),
  'image',coalesce(nullif(a.image_url,''),a.imagen_url_principal),'role',op.role_name,'deadline',
  case when p.advanced then op.completed+make_interval(hours=>24*p.days) end,
  'submitted',prior.id is not null) order by r.fulfilled_at desc,r.id),'[]')
 from page r join public.articulos a on a.id=r.articulo_id
 join lateral public.reputation_operation(r.articulo_id,r.id,auth.uid()) op on true
 cross join lateral public.reputation_rules_at(op.completed) p
 left join lateral public.reputation_prior(a.id,r.id,auth.uid(),op.reviewed) prior on true
 where prior.id is not null or not p.advanced or op.completed+make_interval(hours=>24*p.days)>statement_timestamp()
$$;
revoke all on function public.my_reputation_sales() from public,anon,authenticated;
grant execute on function public.my_reputation_sales() to authenticated;

notify pgrst,'reload schema';
commit;
