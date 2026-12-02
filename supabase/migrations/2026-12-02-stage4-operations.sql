begin;
create table public.article_favorites (
 user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 article_id uuid not null references public.articulos(id) on delete cascade,
 created_at timestamptz not null default now(),primary key(user_id,article_id)
);
alter table public.article_favorites enable row level security;
revoke all on public.article_favorites from public,anon,authenticated;
grant select,insert,delete on public.article_favorites to authenticated;
create policy article_favorites_owner on public.article_favorites to authenticated
 using (user_id=auth.uid()) with check(user_id=auth.uid());

create function public.my_article_favorites() returns setof jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('id',a.id,'title',coalesce(a.title,a.titulo),'image',coalesce(a.image_url,a.imagen_url_principal),
  'location',concat_ws(', ',a.city,a.locality),'lifecycle',jsonb_build_object(
   'status',case when a.status not in ('entregado','pausado') and a.mode='venta' and a.inventory_available=0 and a.inventory_reserved=0 then 'agotado'
    else coalesce(a.estado,a.status) end,'created_at',a.created_at,'publication_expires_at',a.publication_expires_at,'updated_at',a.updated_at))
 from public.article_favorites f join public.articulos a on a.id=f.article_id
 where f.user_id=auth.uid() order by f.created_at desc
$$;
create function public.merge_article_favorites(p_articles uuid[]) returns void
language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null then raise exception 'Inicia sesión.' using errcode='42501';end if;
 if cardinality(p_articles)>10 then raise exception 'La lista local supera el límite.';end if;
 insert into public.article_favorites(user_id,article_id)
 select auth.uid(),a.id from public.articulos a where a.id=any(p_articles) on conflict do nothing;
end;
$$;
revoke all on function public.my_article_favorites(),public.merge_article_favorites(uuid[]) from public,anon;
grant execute on function public.my_article_favorites(),public.merge_article_favorites(uuid[]) to authenticated;

alter table public.reputacion add column sale_reservation_id uuid references public.sale_reservations(id);
alter table public.reputacion drop constraint if exists reputacion_reviewer_id_articulo_id_key;
create unique index stage4_rating_legacy_once on public.reputacion(reviewer_id,articulo_id) where sale_reservation_id is null;
create unique index stage4_rating_operation_once on public.reputacion(reviewer_id,sale_reservation_id) where sale_reservation_id is not null;

create function public.guard_stage4_rating() returns trigger
language plpgsql security definer set search_path='' as $$
declare a public.articulos%rowtype; other_user uuid;
begin
 if auth.uid() is null then return new;end if;
 if new.reviewer_id is distinct from auth.uid() or new.reviewed_id is null or new.reviewed_id=new.reviewer_id then
  raise exception 'Solo puedes calificar a la otra persona de una operación elegible.' using errcode='42501';
 end if;
 if tg_op='UPDATE' then raise exception 'La calificación ya fue registrada.' using errcode='42501';end if;
 select * into a from public.articulos where id=new.articulo_id;
 if new.sale_reservation_id is not null then
  if exists(select 1 from public.sale_reservations r where r.id=new.sale_reservation_id and r.articulo_id=a.id
    and r.fulfilled_at is not null and ((r.buyer_id=new.reviewer_id and r.seller_id=new.reviewed_id)
    or (r.seller_id=new.reviewer_id and r.buyer_id=new.reviewed_id))) then return new;end if;
 else
  other_user:=case when a.mode='venta' then a.buyer_id else coalesce(a.ganador_id,a.winner_id,a.recipient_id) end;
  if a.status in ('entregado','delivered') and ((a.owner_id=new.reviewer_id and other_user=new.reviewed_id)
    or (other_user=new.reviewer_id and a.owner_id=new.reviewed_id)) then return new;end if;
 end if;
 raise exception 'Solo puedes calificar después de completar la operación.' using errcode='42501';
end;
$$;
create trigger stage4_rating_guard before insert or update on public.reputacion for each row execute function public.guard_stage4_rating();
revoke all on function public.guard_stage4_rating() from public,anon,authenticated;

create function public.expire_sale_inventory_reservations(p_article uuid default null) returns integer
language plpgsql security definer set search_path='' as $$
declare r record; expired integer:=0;
begin
 for r in select a.id from public.articulos a where (p_article is null or a.id=p_article)
   and exists(select 1 from public.sale_reservations s where s.articulo_id=a.id and s.ended_at is null and s.expires_at<=now()
    and s.payment_declared_at is null) order by a.id limit 100 for update skip locked loop
  with released as (
   update public.sale_reservations s set ended_at=now(),cancel_reason='Vencimiento automático'
   where s.articulo_id=r.id and s.ended_at is null and s.expires_at<=now() and s.payment_declared_at is null
     and not exists(select 1 from public.sale_disputes d where d.reservation_id=s.id and d.status='open')
   returning s.articulo_id,s.inventory_cycle,s.quantity
  ), recorded as (
   insert into public.sale_inventory_movements(article_id,cycle,kind,quantity)
   select articulo_id,inventory_cycle,'expire',quantity from released returning quantity
  )
  update public.articulos a set inventory_available=a.inventory_available+t.quantity, inventory_reserved=a.inventory_reserved-t.quantity
  from (select coalesce(sum(quantity),0)::integer quantity from recorded) t where a.id=r.id and t.quantity>0;
  if found then expired:=expired+1;end if;
 end loop;
 return expired;
end;
$$;
revoke all on function public.expire_sale_inventory_reservations(uuid) from public,anon,authenticated;
do $$begin
 if exists(select 1 from pg_extension where extname='pg_cron') then
  perform cron.schedule('mercaremate-sale-reservation-expiry','*/5 * * * *','select public.expire_sale_inventory_reservations();');
 end if;
end$$;

do $$
declare definition text;
begin
 definition:=pg_get_functiondef('public.home_article_page(jsonb,integer)'::regprocedure);
 if strpos(definition,'from public.articulos a cross join effective_search s')=0 then raise exception 'No se encontró el catálogo de productos.';end if;
 execute replace(definition,'where public.publication_activity_anchor(a.created_at,a.publication_expires_at)',
 'where (a.mode<>''venta'' or a.inventory_available>0) and public.publication_activity_anchor(a.created_at,a.publication_expires_at)');
end;
$$;

notify pgrst,'reload schema';
commit;
