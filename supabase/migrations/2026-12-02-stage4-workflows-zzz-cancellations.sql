begin;

create function public.cancel_sale_inventory_reservation(p_chat uuid,p_reason text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare reason text:=trim(coalesce(p_reason,'')); result jsonb; reservation_id uuid;
begin
 if length(reason) not between 8 and 500 then raise exception 'Explica el motivo entre 8 y 500 caracteres.';end if;
 result:=public.sale_inventory_reservation(p_chat,'cancel');
 reservation_id:=(result->'reservation'->>'id')::uuid;
 update public.sale_reservations set cancel_reason=reason where id=reservation_id;
 return jsonb_set(result,'{reservation,cancel_reason}',to_jsonb(reason));
end;
$$;

-- Reuse the existing case and staff resolution queues for seller cancellations.
create function public.review_inventory_cancellation(p_chat uuid,p_reason text)
returns uuid language plpgsql security definer set search_path='' as $$
declare uid uuid:=public.require_report_sender(); reason text:=trim(coalesce(p_reason,'')); c public.chats%rowtype;
 r public.sale_reservations%rowtype; report uuid; dispute uuid; evidence jsonb;
begin
 if length(reason) not between 8 and 500 then raise exception 'Explica el motivo entre 8 y 500 caracteres.';end if;
 select * into c from public.chats where id=p_chat and direct_sale and buyer_id=uid;
 if not found then raise exception 'Conversación ajena o inexistente.' using errcode='42501';end if;
 perform 1 from public.articulos where id=c.articulo_id for update;
 select s.* into r from public.sale_reservations s join public.sale_buyer_blocks b on b.reservation_id=s.id
 where s.chat_id=c.id and s.ended_at is not null and s.canceled_by=c.seller_id;
 if not found then raise exception 'No hay una cancelación del vendedor para revisar.';end if;
 select id into dispute from public.sale_disputes where reservation_id=r.id and kind='cancellation';
 if dispute is not null then return dispute;end if;
 perform public.check_report_rate(uid);
 select coalesce(jsonb_agg(to_jsonb(m) order by m.created_at,m.id),'[]') into evidence from (
  select id,created_at,sender_id,body from public.chat_messages where chat_id=c.id order by created_at desc,id desc limit 20
 ) m;
 insert into public.chat_reports(chat_id,articulo_id,reporter_id,reported_user_id,reason,details,messages_snapshot,status)
 values(c.id,c.articulo_id,uid,c.seller_id,'otro','Revisión de cancelación: '||reason,evidence,'open') returning id into report;
 insert into public.sale_disputes(reservation_id,report_id,kind)
 values(r.id,report,'cancellation') returning id into dispute;
 return dispute;
end;
$$;

revoke all on function public.cancel_sale_inventory_reservation(uuid,text),public.review_inventory_cancellation(uuid,text) from public,anon;
grant execute on function public.cancel_sale_inventory_reservation(uuid,text),public.review_inventory_cancellation(uuid,text) to authenticated;
-- Treat legacy sale states as server-owned. A browser can only pause or resume.
create function public.guard_stage4_sale_state() returns trigger
language plpgsql set search_path='' as $$
begin
 if new.mode<>'venta' or current_user not in ('anon','authenticated') then return new;end if;
 if tg_op='INSERT' then
  if new.buyer_id is not null or new.comprador_id is not null or new.delivered_at is not null
    or new.reserved_at is not null or new.status is distinct from 'disponible'
    or coalesce(new.estado,'disponible')<>'disponible' then
   raise exception 'La publicación debe comenzar disponible y sin comprador.' using errcode='42501';
  end if;
  return new;
 end if;
 if (new.buyer_id,new.comprador_id,new.reserved_at,new.delivered_at) is distinct from
   (old.buyer_id,old.comprador_id,old.reserved_at,old.delivered_at)
   or ((new.status,new.estado) is distinct from (old.status,old.estado)
    and not (old.status in ('disponible','pausado') and new.status in ('disponible','pausado')
      and new.estado=new.status)) then
  raise exception 'Cambia la reserva o venta desde el chat y el inventario.' using errcode='42501';
 end if;
 return new;
end;
$$;
create trigger zz_stage4_sale_state before insert or update on public.articulos
for each row execute function public.guard_stage4_sale_state();
revoke all on function public.guard_stage4_sale_state() from public,anon,authenticated;

-- A conversation is not a commitment. Legacy requests and active reservations still lock edits.
create or replace function public.article_has_interested(p_article_id uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.postulaciones p where p.articulo_id=p_article_id)
 or exists(select 1 from public.articulos a where a.id=p_article_id
  and (a.buyer_id is not null or coalesce(a.ganador_id,a.winner_id,a.recipient_id) is not null
    or coalesce(a.inventory_reserved,0)>0))
 or exists(select 1 from public.chats c where c.articulo_id=p_article_id
  and not c.direct_sale and c.status in ('pending','open'));
$$;

notify pgrst,'reload schema';
commit;
