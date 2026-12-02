begin;

-- Older clients still use this signature. The credit flag has no effect.
create or replace function public.transition_sale_with_credit(p_articulo_id uuid,p_action text,p_use_credit boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); target_uid uuid; a public.articulos%rowtype; result jsonb;
begin
  if uid is null then raise exception 'Debes iniciar sesion.' using errcode='42501'; end if;
  select case when p_action='reserve' then uid else buyer_id end into target_uid from public.articulos where id=p_articulo_id;
  if target_uid is not null then perform pg_advisory_xact_lock(hashtextextended(target_uid::text,1313)); end if;
  select * into a from public.articulos where id=p_articulo_id for update;
  if not found or a.mode<>'venta' then raise exception 'No se encontro una venta valida.'; end if;
  if p_action<>'reserve' and a.buyer_id is distinct from target_uid then
    raise exception 'La compra cambio. Actualiza la pagina antes de continuar.';
  end if;
  if p_action='reserve' and not(a.status='reservado' and a.estado='reservado' and a.buyer_id=uid) then
    if a.status<>'disponible' or a.estado<>'disponible' or a.buyer_id is not null then
      raise exception 'Este articulo ya no esta disponible.';
    end if;
    -- A zero-cost record preserves the existing reservation guard and settlement tracking.
    insert into public.sale_purchase_credits(usuario_id,articulo_id,cost,state)
      values(uid,p_articulo_id,0,'held');
  end if;
  result:=public.transition_sale_unmetered(p_articulo_id,p_action);
  return result;
end;
$$;

create or replace function public.sale_safety_action(p_chat uuid,p_reservation uuid,p_action text,p_reason text default '') returns jsonb
language plpgsql security definer set search_path='' as $$
declare uid uuid:=public.require_report_sender(); r public.sale_reservations%rowtype; a public.articulos%rowtype;
 detail_reason text:=trim(coalesce(p_reason,'')); result jsonb; target_buyer uuid;
begin
 if p_action is distinct from 'cancel' then raise exception 'Solo está disponible la cancelación de reservas.'; end if;
 if length(detail_reason)>500 then raise exception 'El motivo no puede superar 500 caracteres.'; end if;
 if detail_reason='' then detail_reason:='Reserva cancelada por el participante.'; end if;
 select * into r from public.sale_reservations where id=p_reservation and chat_id=p_chat;
 if not found or uid not in (r.buyer_id,r.seller_id) then raise exception 'Reserva ajena o inexistente.' using errcode='42501'; end if;
 select buyer_id into target_buyer from public.articulos where id=r.articulo_id;
 if target_buyer is not null then perform pg_advisory_xact_lock(hashtextextended(target_buyer::text,1313)); end if;
 select * into a from public.articulos where id=r.articulo_id for update;
 if not found or a.mode<>'venta' then raise exception 'La venta ya no está disponible.'; end if;
 if a.buyer_id is distinct from target_buyer then raise exception 'La reserva cambió. Actualiza antes de continuar.'; end if;
 select * into r from public.sale_reservations where id=p_reservation for update;
 if r.ended_at is not null then raise exception 'Esta reserva ya terminó. Actualiza la página.'; end if;
 if exists(select 1 from public.sale_dispute_holds where articulo_id=a.id) then
  raise exception 'Esta reserva tiene una revisión anterior pendiente. Contacta a Mercaremate desde el buzón.';
 end if;
 if a.status<>'reservado' or a.estado<>'reservado' or a.buyer_id is distinct from r.buyer_id then
  raise exception 'La reserva cambió. Actualiza la página.';
 end if;
 update public.sale_reservations set ended_at=now(),canceled_by=uid,cancel_reason=detail_reason where id=r.id;
 if uid=r.seller_id then
  insert into public.sale_buyer_blocks(articulo_id,buyer_id,reservation_id) values(a.id,r.buyer_id,r.id)
   on conflict(articulo_id,buyer_id) do update set reservation_id=excluded.reservation_id,created_at=now();
 end if;
 insert into public.sale_change_permits values(a.id,txid_current(),uid,'disponible',null);
 result:=public.transition_sale_with_credit(a.id,'cancel',false);
 return result||jsonb_build_object('state',public.sale_safety_status(a.id,p_chat),'notice',
  'Reserva cancelada. El artículo vuelve a estar disponible.');
end $$;

notify pgrst,'reload schema';
commit;
