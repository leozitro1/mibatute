begin;
alter table public.chats add column direct_sale boolean not null default false,
 add column interested_units integer check(interested_units>0);
alter table public.sale_reservations add column inventory_cycle integer,
 add column quantity integer not null default 1 check(quantity>0),
 add column expires_at timestamptz, add column fulfilled_at timestamptz;

create table public.sale_contact_permits (
 article_id uuid not null,buyer_id uuid not null,transaction_id bigint not null,
 primary key(article_id,buyer_id)
);
alter table public.sale_contact_permits enable row level security;
revoke all on public.sale_contact_permits from public,anon,authenticated;

do $$
declare definition text:=pg_get_functiondef('public.guard_sale_chat()'::regprocedure);
begin
 execute replace(definition,'  if new.status in (''open'', ''pending'') then',$branch$
  if new.direct_sale then
   if new.buyer_id=new.seller_id or new.seller_id is distinct from a.owner_id
     or new.owner_id is distinct from a.owner_id then
    raise exception 'Participantes inválidos para este contacto.' using errcode='42501';
   end if;
   if tg_op='UPDATE' and old.direct_sale and new.status is not distinct from old.status
       and new.interested_units is not distinct from old.interested_units then return new;end if;
   delete from public.sale_contact_permits where article_id=new.articulo_id and buyer_id=new.buyer_id
     and transaction_id=txid_current();
   if not found then raise exception 'Abre la conversación desde Contactar vendedor.' using errcode='42501';end if;
   return new;
  elsif tg_op='UPDATE' and old.direct_sale then
   raise exception 'No se puede cambiar el tipo de conversación.' using errcode='42501';
  end if;
  if new.status in ('open', 'pending') then$branch$);
 definition:=pg_get_functiondef('public.guard_sale_message()'::regprocedure);
 execute replace(definition,'  if a.mode = ''venta'' and (c.status',$branch$
  if a.mode='venta' and c.direct_sale then
   if c.status<>'open' or new.sender_id not in (c.buyer_id,c.seller_id)
      or public.account_publications_paused(new.sender_id)
      or exists(select 1 from public.sale_buyer_blocks where articulo_id=a.id and buyer_id=c.buyer_id)
      or exists(select 1 from public.sale_dispute_holds where articulo_id=a.id) then
    raise exception 'La conversación no permite mensajes.' using errcode='42501';
   end if;
   return new;
  end if;
  if a.mode = 'venta' and (c.status$branch$);
 definition:=pg_get_functiondef('public.record_sale_reservation()'::regprocedure);
 execute replace(definition,' if exists(select 1 from public.articulos',' if new.direct_sale then return new;end if;
 if exists(select 1 from public.articulos');
end;
$$;

create function public.contact_sale_seller(p_article uuid,p_quantity integer default 1) returns jsonb
language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); a public.articulos%rowtype;c public.chats%rowtype;
begin
 if uid is null or not exists(select 1 from auth.users where id=uid and email_confirmed_at is not null)
   or public.account_publications_paused(uid) then raise exception 'Inicia sesión con una cuenta habilitada.' using errcode='42501';end if;
 perform pg_advisory_xact_lock(hashtextextended('sale-contact:'||uid,0));
 select * into a from public.articulos where id=p_article and mode='venta' for update;
 if not found or a.owner_id=uid or public.account_publications_paused(a.owner_id)
   or seller_transition.offer_paused('venta',a.owner_id)
   or a.status not in ('disponible','reservado') or a.estado not in ('disponible','reservado')
   or coalesce(a.publication_expires_at,a.created_at+interval '60 days')<=now()
   or exists(select 1 from jsonb_each_text(to_jsonb(a)) f where f.key in ('review_status','approval_status','moderation_status','revision_status')
      and lower(btrim(coalesce(f.value,''))) not in ('','approved','aprobado','none'))
   or exists(select 1 from public.sale_buyer_blocks where articulo_id=p_article and buyer_id=uid)
   or exists(select 1 from public.sale_dispute_holds where articulo_id=p_article) then
  raise exception 'La publicación no admite nuevos contactos.' using errcode='42501';
 end if;
 if p_quantity is null or p_quantity<1 or p_quantity>a.inventory_available then raise exception 'Escoge una cantidad disponible.';end if;
 select * into c from public.chats where articulo_id=a.id and buyer_id=uid;
 if c.id is not null and c.status='open' and not c.direct_sale then
  return jsonb_build_object('id',c.id);
 end if;
 if c.id is null and (select count(*) from public.chats where buyer_id=uid and direct_sale and created_at>now()-interval '1 hour')>=15 then
  raise exception 'Alcanzaste el límite temporal de nuevos contactos.';
 end if;
 insert into public.sale_contact_permits values(a.id,uid,txid_current());
 insert into public.chats(articulo_id,buyer_id,seller_id,owner_id,status,direct_sale,interested_units)
 values(a.id,uid,a.owner_id,a.owner_id,'open',true,p_quantity)
 on conflict(articulo_id,buyer_id) do update set status='open',direct_sale=true,interested_units=excluded.interested_units,updated_at=now()
 returning * into c;
 delete from public.sale_contact_permits where article_id=a.id and buyer_id=uid;
 return jsonb_build_object('id',c.id);
end;
$$;

create function public.sale_inventory_reservation(p_chat uuid,p_action text,p_quantity integer default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid();c public.chats%rowtype;a public.articulos%rowtype;r public.sale_reservations%rowtype;q integer;
begin
 select * into c from public.chats where id=p_chat and direct_sale;
 if uid is null or not found or uid not in (c.seller_id,c.buyer_id) or public.account_publications_paused(uid) then
  raise exception 'Conversación ajena o inexistente.' using errcode='42501';
 end if;
 select * into a from public.articulos where id=c.articulo_id for update;
 if exists(select 1 from public.sale_dispute_holds where articulo_id=a.id) then raise exception 'La publicación está en revisión.';end if;
 select * into r from public.sale_reservations where chat_id=c.id and ended_at is null for update;
 if p_action='reserve' then
  if uid<>c.seller_id or c.status<>'open' or a.status<>'disponible' or a.estado<>'disponible'
    or public.account_publications_paused(c.buyer_id)
    or exists(select 1 from public.sale_buyer_blocks where articulo_id=a.id and buyer_id=c.buyer_id)
    or coalesce(a.publication_expires_at,a.created_at+interval '60 days')<=now() then raise exception 'Esta conversación no admite reservas.';end if;
  if r.id is not null then raise exception 'Esta conversación ya tiene una reserva activa.';end if;
  q:=p_quantity;
  if q is null or q<1 or q>a.inventory_available then raise exception 'La cantidad supera las unidades disponibles.';end if;
  insert into public.sale_reservations(chat_id,articulo_id,buyer_id,seller_id,inventory_cycle,quantity,expires_at)
  values(c.id,a.id,c.buyer_id,c.seller_id,a.inventory_cycle,q,now()+interval '72 hours') returning * into r;
  update public.articulos set inventory_available=inventory_available-q,inventory_reserved=inventory_reserved+q where id=a.id returning * into a;
 elsif p_action in ('cancel','deliver') then
  if r.id is null or r.inventory_cycle is distinct from a.inventory_cycle then raise exception 'No hay una reserva activa.';end if;
  if p_action='deliver' and (uid<>c.seller_id or r.expires_at<=now()) then raise exception 'Solo el vendedor puede confirmar una reserva vigente.';end if;
  q:=r.quantity;
  update public.sale_reservations set ended_at=now(),
    fulfilled_at=case when p_action='deliver' then now() end,
    canceled_by=case when p_action='cancel' then uid end
  where id=r.id returning * into r;
  update public.articulos set inventory_reserved=inventory_reserved-q,
    inventory_available=inventory_available+case when p_action='cancel' then q else 0 end,
    inventory_sold=inventory_sold+case when p_action='deliver' then q else 0 end where id=a.id returning * into a;
 else
  if p_action is distinct from 'status' then raise exception 'Acción inválida.';end if;
  return jsonb_build_object('reservation',to_jsonb(r),'available',a.inventory_available,'interest',c.interested_units);
 end if;
 insert into public.sale_inventory_movements(article_id,cycle,actor_id,kind,quantity)
 values(a.id,a.inventory_cycle,uid,p_action,q);
 return jsonb_build_object('reservation',to_jsonb(r),'available',a.inventory_available,'interest',c.interested_units);
end;
$$;

-- Keep old reservations and clients balanced through their original state transitions.
create function public.record_legacy_inventory_transition() returns trigger
language plpgsql security definer set search_path='' as $$
declare action text;
begin
 if new.mode<>'venta' or new.inventory_cycle is null or new.status is not distinct from old.status then return new;end if;
 if old.status='disponible' and new.status='reservado' then
  action:='reserve';
  update public.articulos set inventory_available=inventory_available-1,inventory_reserved=inventory_reserved+1 where id=new.id;
 elsif old.status='reservado' and new.status in ('disponible','entregado') then
  action:=case when new.status='entregado' then 'deliver' else 'cancel' end;
  update public.articulos set inventory_reserved=inventory_reserved-1,
   inventory_available=inventory_available+case when action='cancel' then 1 else 0 end,
   inventory_sold=inventory_sold+case when action='deliver' then 1 else 0 end where id=new.id;
 end if;
 if action is not null then
  insert into public.sale_inventory_movements(article_id,cycle,actor_id,kind,quantity)
  values(new.id,new.inventory_cycle,auth.uid(),action,1);
 end if;
 return new;
end;
$$;
create trigger zz_inventory_legacy after update of status on public.articulos for each row execute function public.record_legacy_inventory_transition();

revoke all on function public.record_legacy_inventory_transition() from public,anon,authenticated;
revoke all on function public.contact_sale_seller(uuid,integer),public.sale_inventory_reservation(uuid,text,integer) from public,anon;
grant execute on function public.contact_sale_seller(uuid,integer),public.sale_inventory_reservation(uuid,text,integer) to authenticated;
notify pgrst,'reload schema';
commit;
