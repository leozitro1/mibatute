begin;

-- Expose only month-level account age in the existing public profile projection.
do $$
declare definition text:=rtrim(pg_get_viewdef('public.usuarios_publicos'::regclass), E';\n ');
begin
 execute 'create or replace view public.usuarios_publicos with (security_invoker=false,security_barrier=true) as
 select v.*, (date_trunc(''month'',u.created_at))::date as member_since
 from ('||definition||') v join public.usuarios u on u.id=v.id';
end;
$$;

create function public.guard_inventory_product_identity() returns trigger language plpgsql set search_path='' as $$
begin
 if old.inventory_cycle is not null and (old.inventory_reserved>0 or old.inventory_sold>0)
  and (new.title,new.price,new.estado_producto,new.category,new.subcategory,new.catalog_attributes)
  is distinct from (old.title,old.price,old.estado_producto,old.category,old.subcategory,old.catalog_attributes) then
  raise exception 'El producto, precio y características del ciclo no cambian después de reservar o vender unidades.';
 end if;
 return new;
end;
$$;
create trigger zz_inventory_product_identity before update on public.articulos for each row execute function public.guard_inventory_product_identity();

do $$
declare definition text;
begin
 definition:=pg_get_functiondef('public.sale_inventory_reservation(uuid,text,integer)'::regprocedure);
 definition:=replace(definition,$old$    canceled_by=case when p_action='cancel' then uid end$old$,
 $new$    canceled_by=case when p_action='cancel' then uid end,
    cancel_reason=case when p_action='cancel' then 'Reserva cancelada por el participante.' end$new$);
 definition:=replace(definition,$old$  where id=r.id returning * into r;
  update public.chat_pickups$old$,
 $new$  where id=r.id returning * into r;
  if p_action='cancel' and uid=c.seller_id then
   insert into public.sale_buyer_blocks(articulo_id,buyer_id,reservation_id) values(a.id,c.buyer_id,r.id)
   on conflict(articulo_id,buyer_id) do update set reservation_id=excluded.reservation_id,created_at=now();
  end if;
  update public.chat_pickups$new$);
 execute definition;

 definition:=pg_get_functiondef('public.expire_sale_inventory_reservations(uuid)'::regprocedure);
 definition:=replace(definition,'returning s.articulo_id,s.inventory_cycle,s.quantity','returning s.articulo_id,s.inventory_cycle,s.quantity,s.chat_id');
 definition:=replace(definition,$old$  ), recorded as ($old$,
 $new$  ), ended_pickups as (
   update public.chat_pickups set ended_at=now(),status='canceled'
   where chat_id in (select chat_id from released) and status in ('pending','confirmed')
  ), recorded as ($new$);
 execute definition;
end;
$$;

-- A client cannot bypass a sale reservation by deleting its conversation directly.
create function public.guard_direct_sale_chat_delete() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if old.direct_sale and auth.uid() is not null
   and exists(select 1 from public.sale_reservations where chat_id=old.id and ended_at is null) then
  raise exception 'Cancela o confirma la reserva antes de retirar el chat.' using errcode='42501';
 end if;
 return old;
end;
$$;
create trigger guard_direct_sale_chat_delete before delete on public.chats for each row execute function public.guard_direct_sale_chat_delete();
revoke all on function public.guard_direct_sale_chat_delete() from public,anon,authenticated;

notify pgrst,'reload schema';
commit;
