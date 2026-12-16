begin;

-- Preserve the transaction summary when its conversation is purged.
create table if not exists public.closed_purchase_summaries (
  operation_id uuid primary key,
  chat_id uuid not null,
  article_id uuid not null,
  seller_id uuid not null references auth.users(id) on delete cascade,
  buyer_id uuid not null references auth.users(id) on delete cascade,
  closed_at timestamptz not null,
  title text not null,
  quantity integer not null,
  price numeric,
  represented_by_reservation boolean not null
);
create index if not exists closed_purchases_by_seller on public.closed_purchase_summaries(seller_id);
create index if not exists closed_purchases_by_buyer on public.closed_purchase_summaries(buyer_id);
alter table public.closed_purchase_summaries enable row level security;
revoke all on public.closed_purchase_summaries from public,anon,authenticated;

create or replace function public.capture_closed_purchase_summary()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if old.status='closed' and old.seller_id is not null and old.buyer_id is not null
    and (old.canceled_at is not null or old.purchase_request->>'outcome' in ('rejected','expired','canceled','unavailable','price_changed')) then
    insert into public.closed_purchase_summaries
    select coalesce((old.purchase_request->>'id')::uuid,old.id),old.id,a.id,old.seller_id,old.buyer_id,
      coalesce(old.canceled_at,(old.purchase_request->>'resolved_at')::timestamptz,old.updated_at),
      coalesce(a.title,a.titulo,'Publicación retirada'),coalesce(old.interested_units,1),
      coalesce((old.purchase_request->>'price')::numeric,a.price),
      exists(select 1 from public.sale_reservations r where r.chat_id=old.id)
    from public.articulos a where a.id=old.articulo_id and a.mode='venta'
      and exists(select 1 from auth.users where id=old.seller_id)
      and exists(select 1 from auth.users where id=old.buyer_id)
    on conflict (operation_id) do nothing;
  end if;
  return old;
end;
$$;
drop trigger if exists retain_closed_purchase_summary on public.chats;
create trigger retain_closed_purchase_summary before delete on public.chats
for each row execute function public.capture_closed_purchase_summary();
revoke all on function public.capture_closed_purchase_summary() from public,anon,authenticated;

create or replace function public.my_closed_purchase_summaries()
returns setof jsonb language sql stable security definer set search_path='' as $$
  select jsonb_build_object('id',s.operation_id,'articulo_id',s.article_id,'created_at',s.closed_at,
    '_closedPurchaseAt',s.closed_at,'_closedPurchaseChat',s.chat_id,
    'articulo',jsonb_build_object('id',s.article_id,'title',s.title,'price',s.price,'mode','venta','status','cancelado'))
  from public.closed_purchase_summaries s where s.buyer_id=auth.uid()
$$;
revoke all on function public.my_closed_purchase_summaries() from public,anon;
grant execute on function public.my_closed_purchase_summaries() to authenticated;

do $migration$
declare
  signature regprocedure;
  definition text;
  anchor text:=$a$  select * from reservations
  union all$a$;
begin
  foreach signature in array array[
    'public.profile_seller_sales(text,integer,uuid,uuid,uuid,text,text,text)'::regprocedure,
    'public.profile_sale_can_archive(uuid)'::regprocedure
  ] loop
    definition:=pg_get_functiondef(signature);
    if strpos(definition,'public.closed_purchase_summaries')>0 then continue; end if;
    if strpos(definition,anchor)=0 then raise exception 'Revisar el historial de ventas'; end if;
    execute replace(definition,anchor,anchor||$a$
  select s.operation_id,s.article_id,null::uuid,s.buyer_id,s.quantity,s.price,
    s.closed_at,'canceled',null::uuid,false,true,null::jsonb,null::text
  from public.closed_purchase_summaries s where s.seller_id=auth.uid() and not s.represented_by_reservation
  union all$a$);
  end loop;
end;
$migration$;
notify pgrst,'reload schema';
commit;
