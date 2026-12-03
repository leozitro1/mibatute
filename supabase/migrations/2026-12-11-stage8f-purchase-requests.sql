begin;
alter table public.chats add column purchase_request jsonb;
alter table public.sale_reservations add column committed boolean not null default false;
alter table public.sale_inventory_cycles add column commitment_closed boolean not null default false;

create function public.purchase_notice(c public.chats, recipient uuid, event text, label text)
returns void language sql security definer set search_path='' as $$
 insert into public.activity_notifications(id,recipient_id,type,articulo_id,chat_id,buyer_id,title,subtitle)
 values('purchase-'||(c.purchase_request->>'id')||'-'||event,recipient,'purchase_request',
  c.articulo_id,c.id,c.buyer_id,label,'Consulta el estado en Mi Mercaremate.')
 on conflict do nothing
$$;
revoke all on function public.purchase_notice(public.chats,uuid,text,text) from public,anon,authenticated;

create function public.guard_purchase_request() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if (tg_op='INSERT' and new.purchase_request is not null)
    or (tg_op='UPDATE' and (new.purchase_request is distinct from old.purchase_request
      or (old.purchase_request is not null and (new.status,new.interested_units,new.buyer_id,new.seller_id,new.articulo_id)
      is distinct from (old.status,old.interested_units,old.buyer_id,old.seller_id,old.articulo_id)))) then
  if not exists(select 1 from public.sale_contact_permits where article_id=new.articulo_id
   and buyer_id=new.buyer_id and transaction_id=txid_current()) then
   raise exception 'La solicitud se gestiona mediante el flujo de compra.' using errcode='42501';
  end if;
 end if;
 return new;
end $$;
create trigger aaa_guard_purchase_request before insert or update on public.chats
 for each row execute function public.guard_purchase_request();
revoke all on function public.guard_purchase_request() from public,anon,authenticated;

create function public.finish_purchase_request(c public.chats, outcome text, label text)
returns void language plpgsql security definer set search_path='' as $$
declare updated public.chats;
begin
 insert into public.sale_contact_permits values(c.articulo_id,c.buyer_id,txid_current());
 update public.chats set status='closed', updated_at=clock_timestamp(),
  purchase_request=c.purchase_request||jsonb_build_object('outcome',outcome,'resolved_at',clock_timestamp())
 where id=c.id returning * into updated;
 delete from public.sale_contact_permits where article_id=c.articulo_id and buyer_id=c.buyer_id;
 perform public.purchase_notice(updated,case when outcome='canceled' then c.seller_id else c.buyer_id end,outcome,label);
end $$;
revoke all on function public.finish_purchase_request(public.chats,text,text) from public,anon,authenticated;

create function public.resolve_purchase_request(p_chat uuid,p_action text,p_request uuid,p_price numeric default null,
 p_quantity integer default null,p_available integer default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); c public.chats; a public.articulos; competing public.chats; r public.sale_reservations;
 q integer; quoted numeric;
begin
 select * into c from public.chats where id=p_chat;
 if not found or uid is null or uid not in (c.buyer_id,c.seller_id) or public.account_publications_paused(uid) then
  raise exception 'Solicitud no disponible.' using errcode='42501';
 end if;
 select * into a from public.articulos where id=c.articulo_id for update;
 select * into c from public.chats where id=p_chat for update;
 if c.purchase_request is null or (c.purchase_request->>'id')::uuid is distinct from p_request
  or p_action is null or p_action not in ('accept','reject','cancel') or (p_action='cancel' and uid<>c.buyer_id)
  or (p_action<>'cancel' and (uid<>c.seller_id or uid is distinct from a.owner_id)) then
  raise exception 'Solicitud o acción no autorizada.' using errcode='42501';
 end if;
 if p_action='accept' and c.purchase_request->>'outcome'='accepted' then return jsonb_build_object('id',c.id,'accepted',true);end if;
 if c.status<>'pending' then raise exception 'La solicitud ya fue resuelta.';end if;
 if (c.purchase_request->>'expires_at')::timestamptz<=clock_timestamp() then
  perform public.finish_purchase_request(c,'expired','Solicitud sin respuesta');
  return jsonb_build_object('expired',true);
 end if;
 if p_action='cancel' then
  perform public.finish_purchase_request(c,'canceled','Solicitud cancelada'); return jsonb_build_object('closed',true);
 elsif p_action='reject' then
  perform public.finish_purchase_request(c,'rejected','Solicitud rechazada'); return jsonb_build_object('closed',true);
 end if;
 q:=c.interested_units; quoted:=(c.purchase_request->>'price')::numeric;
 if a.inventory_cycle is distinct from (c.purchase_request->>'cycle')::integer or a.inventory_available<q
   or exists(select 1 from public.sale_inventory_cycles where article_id=a.id and cycle=a.inventory_cycle and commitment_closed) then
  perform public.finish_purchase_request(c,'unavailable','Solicitud cerrada por falta de unidades');
  return jsonb_build_object('unavailable',true);
 end if;
 if a.mode<>'venta' or a.status<>'disponible' or a.estado<>'disponible'
  or coalesce(a.publication_expires_at,a.created_at+interval '60 days')<=clock_timestamp()
  or public.account_publications_paused(c.buyer_id) or seller_transition.offer_paused('venta',uid)
  or exists(select 1 from public.sale_buyer_blocks where articulo_id=a.id and buyer_id=c.buyer_id)
  or exists(select 1 from public.sale_dispute_holds where articulo_id=a.id)
  or exists(select 1 from jsonb_each_text(to_jsonb(a)) f
   where f.key in ('review_status','approval_status','moderation_status','revision_status')
   and lower(btrim(coalesce(f.value,''))) not in ('','approved','aprobado','none')) then
  raise exception 'La publicación no admite la aceptación.';
 end if;
 if quoted is distinct from a.price then
  perform public.finish_purchase_request(c,'price_changed','Solicitud cerrada por cambio de precio');
  return jsonb_build_object('priceChanged',true);
 end if;
 if p_price is distinct from quoted or p_quantity is distinct from q or p_available is distinct from a.inventory_available then
  return jsonb_build_object('conditionsChanged',true);
 end if;
 insert into public.sale_reservations(chat_id,articulo_id,buyer_id,seller_id,inventory_cycle,quantity,committed)
 values(c.id,a.id,c.buyer_id,c.seller_id,a.inventory_cycle,q,true) returning * into r;
 update public.articulos set inventory_available=inventory_available-q,inventory_reserved=inventory_reserved+q where id=a.id;
 insert into public.sale_inventory_movements(article_id,cycle,actor_id,kind,quantity) values(a.id,a.inventory_cycle,uid,'reserve',q);
 if a.inventory_available=q then
  update public.sale_inventory_cycles set commitment_closed=true where article_id=a.id and cycle=a.inventory_cycle;
 end if;
 insert into public.sale_contact_permits values(a.id,c.buyer_id,txid_current());
 update public.chats set status='open', updated_at=clock_timestamp(),
  purchase_request=c.purchase_request||jsonb_build_object('outcome','accepted','resolved_at',clock_timestamp())
 where id=c.id returning * into c;
 delete from public.sale_contact_permits where article_id=a.id and buyer_id=c.buyer_id;
 perform public.purchase_notice(c,c.buyer_id,'accepted','Compra aceptada');
 for competing in select * from public.chats where articulo_id=a.id and status='pending'
  and purchase_request is not null and interested_units>a.inventory_available-q order by id for update loop
  if (competing.purchase_request->>'expires_at')::timestamptz<=clock_timestamp() then
   perform public.finish_purchase_request(competing,'expired','Solicitud sin respuesta');
  else
   perform public.finish_purchase_request(competing,'unavailable','Solicitud cerrada por falta de unidades');
  end if;
 end loop;
 return jsonb_build_object('id',c.id,'accepted',true);
end $$;
revoke all on function public.resolve_purchase_request(uuid,text,uuid,numeric,integer,integer) from public,anon;
grant execute on function public.resolve_purchase_request(uuid,text,uuid,numeric,integer,integer) to authenticated;

create function public.expire_purchase_requests() returns void language plpgsql security definer set search_path='' as $$
declare a record; c public.chats;
begin
 for a in select id from public.articulos where exists(select 1 from public.chats
   where articulo_id=articulos.id and status='pending' and purchase_request is not null
   and (purchase_request->>'expires_at')::timestamptz<=now()) order by id limit 100 for update skip locked loop
  for c in select * from public.chats where articulo_id=a.id and status='pending' and purchase_request is not null
    and (purchase_request->>'expires_at')::timestamptz<=now() order by id for update loop
   perform public.finish_purchase_request(c,'expired','Solicitud sin respuesta');
  end loop;
 end loop;
end $$;
revoke all on function public.expire_purchase_requests() from public,anon,authenticated;
do $$begin
 if exists(select 1 from pg_extension where extname='pg_cron') then
  perform cron.alter_job(jobid,command:='select public.expire_sale_inventory_reservations(); select public.expire_purchase_requests();')
  from cron.job where jobname='mercaremate-sale-reservation-expiry';
 end if;
end $$;
create function public.request_sale_purchase(p_article uuid,p_quantity integer,p_price numeric) returns jsonb
language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); a public.articulos%rowtype;c public.chats%rowtype;
begin
 if uid is null or not exists(select 1 from auth.users where id=uid and email_confirmed_at is not null)
   or public.account_publications_paused(uid) then raise exception 'Inicia sesión con una cuenta habilitada.' using errcode='42501';end if;
 perform pg_advisory_xact_lock(hashtextextended('sale-contact:'||uid,0));
 select * into a from public.articulos where id=p_article and mode='venta' for update;
 if not found or a.owner_id=uid or public.account_publications_paused(a.owner_id)
   or seller_transition.offer_paused('venta',a.owner_id)
   or a.status<>'disponible' or a.estado<>'disponible'
   or coalesce(a.publication_expires_at,a.created_at+interval '60 days')<=now()
   or exists(select 1 from jsonb_each_text(to_jsonb(a)) f where f.key in ('review_status','approval_status','moderation_status','revision_status')
      and lower(btrim(coalesce(f.value,''))) not in ('','approved','aprobado','none'))
   or exists(select 1 from public.sale_buyer_blocks where articulo_id=p_article and buyer_id=uid)
   or exists(select 1 from public.sale_dispute_holds where articulo_id=p_article) then
  raise exception 'La publicación no admite nuevos contactos.' using errcode='42501';
 end if;
 if exists(select 1 from public.sale_inventory_cycles where article_id=a.id and cycle=a.inventory_cycle and commitment_closed) then
  raise exception 'Este ciclo comercial finalizó.';
 end if;
 if p_quantity is null or p_quantity<1 or p_quantity>a.inventory_available then raise exception 'Escoge una cantidad disponible.';end if;
 select * into c from public.chats where articulo_id=a.id and buyer_id=uid;
 if c.status='pending' and c.purchase_request is not null then
  if (c.purchase_request->>'expires_at')::timestamptz>clock_timestamp() then
   return jsonb_build_object('id',c.id,'alreadyPending',true);
  end if;
  perform public.finish_purchase_request(c,'expired','Solicitud sin respuesta');
 end if;
 if c.status='open' or (c.status='pending' and c.purchase_request is null) then
  raise exception 'Ya existe una conversación o solicitud para este producto.';
 end if;
 if p_price is distinct from a.price then raise exception 'El precio cambió. Abre nuevamente la publicación.';end if;
 if c.id is null and (select count(*) from public.chats where buyer_id=uid and direct_sale and created_at>now()-interval '1 hour')>=15 then
  raise exception 'Alcanzaste el límite temporal de nuevos contactos.';
 end if;
 insert into public.sale_contact_permits values(a.id,uid,txid_current());
 insert into public.chats(articulo_id,buyer_id,seller_id,owner_id,status,direct_sale,interested_units,purchase_request)
 values(a.id,uid,a.owner_id,a.owner_id,'pending',true,p_quantity,jsonb_build_object('id',gen_random_uuid(),'price',a.price,
  'cycle',a.inventory_cycle,'expires_at',clock_timestamp()+interval '36 hours','outcome','pending'))
 on conflict(articulo_id,buyer_id) do update set status='pending',direct_sale=true,interested_units=excluded.interested_units,purchase_request=excluded.purchase_request,updated_at=now()
 returning * into c;
 delete from public.sale_contact_permits where article_id=a.id and buyer_id=uid;
 perform public.purchase_notice(c,c.seller_id,'pending','Nueva solicitud de compra');
 return jsonb_build_object('id',c.id);
end;
$$;


revoke all on function public.request_sale_purchase(uuid,integer,numeric) from public,anon;
grant execute on function public.request_sale_purchase(uuid,integer,numeric) to authenticated;
revoke execute on function public.contact_sale_seller(uuid,integer) from authenticated;

do $$
declare d text;
begin
 d:=pg_get_functiondef('public.sale_inventory_reservation(uuid,text,integer)'::regprocedure);
 d:=replace(d,' if p_action=''reserve'' then',' if p_action=''reserve'' and c.purchase_request is not null then raise exception ''Gestiona la solicitud de compra primero.''; end if;
 if p_action=''reserve'' then');
 d:=replace(d,'inventory_available=inventory_available+case when p_action=''cancel'' then q else 0 end,','inventory_available=inventory_available+case when p_action=''cancel'' and not r.committed then q else 0 end,
    inventory_withdrawn=inventory_withdrawn+case when p_action=''cancel'' and r.committed then q else 0 end,');
 d:=replace(d,' insert into public.sale_inventory_movements(article_id,cycle,actor_id,kind,quantity)',' if r.committed and p_action in (''cancel'',''deliver'') then
  insert into public.sale_contact_permits values(c.articulo_id,c.buyer_id,txid_current());
  update public.chats set status=''closed'',updated_at=clock_timestamp() where id=c.id;
  delete from public.sale_contact_permits where article_id=c.articulo_id and buyer_id=c.buyer_id;
 end if;
 insert into public.sale_inventory_movements(article_id,cycle,actor_id,kind,quantity)');
 execute d;
 d:=pg_get_functiondef('public.sale_inventory_manage(uuid,text,integer,boolean)'::regprocedure);
 d:=replace(d,'if q>a.inventory_limit-a.inventory_added then','if exists(select 1 from public.sale_inventory_cycles where article_id=a.id and cycle=a.inventory_cycle and commitment_closed) then
   raise exception ''Este ciclo finalizó. Renueva para volver a ofrecer el producto.'';
  end if;
  if q>a.inventory_limit-a.inventory_added then');
 execute d;
 d:=pg_get_functiondef('public.renew_sale_article(uuid,integer,integer,boolean,integer)'::regprocedure);
 execute replace(d,'a.inventory_added<a.inventory_limit','(a.inventory_added<a.inventory_limit and not exists(select 1 from public.sale_inventory_cycles where article_id=a.id and cycle=a.inventory_cycle and commitment_closed))');
 d:=pg_get_functiondef('public.home_article_page(jsonb,integer)'::regprocedure);
 execute replace(d,'a.inventory_available>0)', 'a.inventory_available>0 or a.inventory_reserved>0)');
 d:=pg_get_functiondef('public.profile_chat_history(integer,boolean,text)'::regprocedure);
 d:=replace(d,'c.status as chat_status,c.created_at','c.status as chat_status,c.created_at,c.purchase_request,c.interested_units,a.inventory_available,a.price,(select promedio from public.reputacion_promedio where usuario_id=c.buyer_id) as buyer_rating');
 execute replace(d,'not p_open_only or (c.status=', 'not p_open_only or (c.status=''pending'' and c.purchase_request is not null) or (c.status=');
end $$;
notify pgrst,'reload schema';
commit;
