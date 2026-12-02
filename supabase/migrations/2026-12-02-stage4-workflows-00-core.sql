begin;

-- Exhausted cycles keep their free allocation until the listing's current term ends.
create function public.sale_extra_free_usage(p_owner uuid) returns integer
language sql stable security definer set search_path='' as $$
 select count(*)::integer from public.sale_inventory_cycles c join public.articulos a on a.id=c.article_id
 where a.owner_id=p_owner and c.cycle>1 and c.credit_cost=0
 and coalesce(a.publication_expires_at,a.created_at+interval '60 days')>now()
$$;
revoke all on function public.sale_extra_free_usage(uuid) from public,anon,authenticated;

do $$
declare definition text;
begin
 definition:=pg_get_functiondef('public.sale_publication_status()'::regprocedure);
 execute replace(definition,' free_limit:=public.sale_free_limit(uid);',
 ' active_count:=active_count+public.sale_extra_free_usage(uid);
 free_limit:=public.sale_free_limit(uid);');
 definition:=pg_get_functiondef('public.guard_publication_credit()'::regprocedure);
 execute replace(definition,'  free_limit:=public.sale_free_limit(new.owner_id,new.id);',
 '  active_count:=active_count+public.sale_extra_free_usage(new.owner_id);
  free_limit:=public.sale_free_limit(new.owner_id,new.id);');
 definition:=pg_get_functiondef('public.sale_inventory_manage(uuid,text,integer,boolean)'::regprocedure);
 definition:=replace(definition,' if exists(select 1 from public.sale_dispute_holds',
 $new$ if a.status not in ('disponible','pausado','reservado') then
    raise exception 'La publicación no admite movimientos de inventario.';
 end if;
 if seller_transition.offer_paused('venta',uid) then raise exception 'Completa el registro de vendedor.';end if;
 if exists(select 1 from public.sale_dispute_holds$new$);
 definition:=replace(definition,'inventory_available=q,inventory_reserved=0,inventory_sold=0,inventory_withdrawn=0 where',
 'inventory_available=q,inventory_reserved=0,inventory_sold=0,inventory_withdrawn=0,
    status=''disponible'',estado=''disponible'',updated_at=now() where');
 execute definition;

 definition:=pg_get_functiondef('public.owner_republish_article(uuid)'::regprocedure);
 execute replace(definition,$old$or exists(select 1 from public.chats c where c.articulo_id=a.id and c.status in ('pending','open'))$old$,
 $new$or exists(select 1 from public.chats c where c.articulo_id=a.id and not c.direct_sale and c.status in ('pending','open'))
  or coalesce(a.inventory_reserved,0)>0$new$);

 definition:=pg_get_functiondef('public.transition_sale_with_credit(uuid,text,boolean)'::regprocedure);
 execute replace(definition,$old$    -- A zero-cost record preserves the existing reservation guard and settlement tracking.
    insert into public.sale_purchase_credits(usuario_id,articulo_id,cost,state)
      values(uid,p_articulo_id,0,'held');$old$,
 $new$    raise exception 'Contacta al vendedor. Solo el vendedor puede reservar unidades.';$new$);

 definition:=pg_get_functiondef('public.lock_pickup_chat(uuid)'::regprocedure);
 execute replace(definition,$old$  recipient := case a.mode when 'venta' then a.buyer_id$old$,
 $new$  if c.direct_sale then
    if c.status='open' and exists(select 1 from public.sale_reservations r where r.chat_id=c.id
      and r.ended_at is null and r.expires_at>now()) then return c;end if;
    raise exception 'La recogida requiere una reserva activa.';
  end if;
  recipient := case a.mode when 'venta' then a.buyer_id$new$);

 definition:=pg_get_functiondef('public.sale_inventory_reservation(uuid,text,integer)'::regprocedure);
 definition:=replace(definition,' if exists(select 1 from public.sale_dispute_holds',
 ' perform public.expire_sale_inventory_reservations(a.id);
 select * into a from public.articulos where id=c.articulo_id;
 if exists(select 1 from public.sale_dispute_holds');
 definition:=replace(definition,$old$  return jsonb_build_object('reservation',to_jsonb(r),'available',a.inventory_available,'interest',c.interested_units);
 end if;$old$,
 $new$  if r.id is null then
   select * into r from public.sale_reservations where chat_id=c.id order by created_at desc,id desc limit 1;
  end if;
  return jsonb_build_object('reservation',to_jsonb(r),'available',a.inventory_available,'interest',c.interested_units);
 end if;$new$);
 definition:=replace(definition,$old$  where id=r.id returning * into r;
  update public.articulos$old$,
 $new$  where id=r.id returning * into r;
  update public.chat_pickups set ended_at=now(),ended_by=uid,
    status=case when p_action='deliver' and status='confirmed' then 'completed' else 'canceled' end
    where chat_id=c.id and status in ('pending','confirmed');
  update public.articulos$new$);
 execute definition;
end;
$$;

-- Prevent article deletion from discarding a committed multi-unit reservation.
create function public.guard_inventory_article_delete() returns trigger language plpgsql set search_path='' as $$
begin
 if coalesce(old.inventory_reserved,0)>0 then
  raise exception 'Resuelve las reservas antes de retirar la publicación.';
 end if;
 return old;
end;
$$;
create trigger guard_inventory_article_delete before delete on public.articulos for each row execute function public.guard_inventory_article_delete();

notify pgrst,'reload schema';
commit;
