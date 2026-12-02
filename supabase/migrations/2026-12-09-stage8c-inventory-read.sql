begin;

create function public.sale_inventory_status(p_chat uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=auth.uid(); c public.chats%rowtype; a public.articulos%rowtype;
 r public.sale_reservations%rowtype;
begin
 select * into c from public.chats where id=p_chat and direct_sale;
 if uid is null or not found or (uid is distinct from c.seller_id and uid is distinct from c.buyer_id) or public.account_publications_paused(uid) then
  raise exception 'Conversación ajena o inexistente.' using errcode='42501';
 end if;
 select * into a from public.articulos where id=c.articulo_id;
 if not found then raise exception 'Publicación no disponible.' using errcode='42501';end if;
 if exists(select 1 from public.sale_dispute_holds where articulo_id=a.id) then raise exception 'La publicación está en revisión.';end if;
 select * into r from public.sale_reservations where chat_id=c.id
 order by (ended_at is null) desc,created_at desc,id desc limit 1;
 return jsonb_build_object('available',a.inventory_available,'interest',c.interested_units,
 'reservation',case when r.id is not null then jsonb_build_object('id',r.id,'quantity',r.quantity,
 'ended_at',r.ended_at,'expires_at',r.expires_at,
 'active',r.ended_at is null and (r.expires_at is null or r.expires_at>now()),'canceled_by',r.canceled_by,'fulfilled_at',r.fulfilled_at) end);
end;
$$;
revoke all on function public.sale_inventory_status(uuid) from public,anon,authenticated;
grant execute on function public.sale_inventory_status(uuid) to authenticated;

-- Older clients retain their read entry point, before any write lock or expiry mutation.
do $$
declare definition text:=pg_get_functiondef('public.sale_inventory_reservation(uuid,text,integer)'::regprocedure);
 anchor text:=' select * into c from public.chats';
begin
 if strpos(definition,anchor)=0 then raise exception 'Cambió el flujo de reservas.';end if;
 execute replace(definition,anchor,
   ' if p_action=''status'' then return public.sale_inventory_status(p_chat);end if;'||chr(10)||anchor);
end $$;

do $$
declare definition text:=pg_get_functiondef('public.market_article_snapshot(jsonb)'::regprocedure);
 anchor text:=$old$'imagenes','interested_count'$old$;
begin
 if strpos(definition,anchor)=0 then raise exception 'Cambió la proyección privada de avisos.';end if;
 execute replace(definition,anchor,anchor||$new$,'inventory_available','inventory_reserved','inventory_sold','inventory_cycle'$new$);
end $$;

notify pgrst,'reload schema';
commit;
