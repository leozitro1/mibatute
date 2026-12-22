begin;

-- Reuse the existing contact detector without extending administrative publication keywords to private requests.
create function public.purchase_message_issue(p_message text) returns text
language plpgsql stable security definer set search_path='' as $$
declare folded text; candidate text; digits text; issue text;
begin
 if char_length(coalesce(p_message,''))>200 then return 'El mensaje debe tener máximo 200 caracteres.';end if;
 if btrim(coalesce(p_message,''))='' then return null;end if;
 folded:=public.publication_text_fold(p_message);
 issue:=public.publication_text_problem(p_message);
 if issue like 'No publiques datos de contacto%' or folded ~ '\m(whatsapp|whats app|wasap|wsp|wpp|telegram|instagram|facebook|tiktok|twitter|discord|linkedin|snapchat)\M'
  or folded ~ '(^|[[:space:](])@[a-z0-9_][a-z0-9_.]*'
  or folded ~ '\m[a-z0-9-]+(\.[a-z0-9-]+)*\.(dev|shop|store|biz|cc|tv|gg|cloud)(\M|/)' then
   return 'No incluyas datos de contacto ni enlaces externos.';
 end if;
 for candidate in select m[1] from regexp_matches(folded,'((?<![a-z0-9])\+?[0-9]([[:space:]().-]*[0-9]){6,14}(?![a-z0-9]))','g') m loop
  digits:=regexp_replace(candidate,'[^0-9]','','g');
  if digits~'^(57)?60[1245678][0-9]{7}$' then return 'No incluyas datos de contacto ni enlaces externos.';end if;
 end loop;
 return null;
end $$;
revoke all on function public.purchase_message_issue(text) from public,anon,authenticated;

-- Keep the current transactional function and give new callers an explicit fourth argument.
-- The three-argument wrapper remains available to old clients without overload ambiguity.
do $$
declare d text:=pg_get_functiondef('public.request_sale_purchase(uuid,integer,numeric)'::regprocedure);
 anchor text:='if p_price is distinct from a.price then raise exception ''El precio cambió. Abre nuevamente la publicación.'';end if;';
begin
 if strpos(d,anchor)=0 or strpos(d,'p_price numeric)')=0 or strpos(d,'''outcome'',''pending''))')=0 then
  raise exception 'Cambió el contrato de solicitudes de compra. Revisa la migración.';
 end if;
 d:=replace(d,'p_price numeric)','p_price numeric, p_message text)');
 d:=replace(d,'requested_at timestamptz;','requested_at timestamptz; pending_units bigint; message_issue text;');
 d:=replace(d,anchor,anchor||$body$
 message_issue:=public.purchase_message_issue(p_message);
 if message_issue is not null then raise exception '%',message_issue;end if;
 -- The article is already locked FOR UPDATE. Ignore expired, resolved and previous-cycle requests.
 select coalesce(sum(interested_units),0) into pending_units from public.chats
 where articulo_id=a.id and status='pending' and purchase_request->>'outcome'='pending'
   and purchase_request->>'cycle'=a.inventory_cycle::text
   and (purchase_request->>'expires_at')::timestamptz>clock_timestamp();
 if pending_units+p_quantity>3::bigint*a.inventory_available then
  raise exception 'Esta publicación tiene el máximo de solicitudes pendientes. Inténtalo más tarde.';
 end if;
 $body$);
 d:=replace(d,'''outcome'',''pending''))','''outcome'',''pending'',''message'',nullif(btrim(coalesce(p_message,'''')),'''')))');
 execute d;
end $$;
revoke all on function public.request_sale_purchase(uuid,integer,numeric,text) from public,anon,authenticated;
grant execute on function public.request_sale_purchase(uuid,integer,numeric,text) to authenticated;
create or replace function public.request_sale_purchase(p_article uuid,p_quantity integer,p_price numeric) returns jsonb
language sql security definer set search_path='' as $$
 select public.request_sale_purchase(p_article,p_quantity,p_price,null::text)
$$;

-- An explicit opt-in overload lets the new UI page by publication group while legacy clients keep 12 operations per page.
do $$
declare d text:=pg_get_functiondef('public.profile_seller_sales(text,integer,uuid,uuid,uuid,text,text,text)'::regprocedure);
 old_page text; new_page text;
begin
 if strpos(d,'profile_seller_sales(p_status text')=0 or strpos(d,'a.price as publication_price,rep.promedio as buyer_rating')=0
   or strpos(d,'filtered.count > pagination.page_offset + 12')=0 then raise exception 'Cambió el contrato de Mis ventas.';end if;
 d:=replace(d,'profile_seller_sales(p_status text','profile_seller_sales(p_group_pending boolean, p_status text');
 d:=replace(d,'when p_chat is not null then o.chat_id=p_chat',
 $x$when p_chat is not null then o.chat_id=p_chat or (p_group_pending and o.state='pending' and o.purchase_request is not null
    and exists(select 1 from operations target where target.chat_id=p_chat and target.state='pending' and target.purchase_request is not null and target.article_id=o.article_id))$x$);
 old_page:=substring(d from ' \), page as \([\s\S]*? \), projected as \(');
 if old_page is null then raise exception 'No se encontró la paginación de Mis ventas.';end if;
 new_page:=$page$ ), ranked as (
  select o.*,
   case when o.state not in ('pending','negotiating') then 2
        when o.state='pending' or p_sort in ('oldest','newest') then 0 else 1 end as sort_priority,
   case when p_sort='oldest' then o.activity_at end as sort_oldest,
   case when p_sort is distinct from 'oldest' then o.activity_at end as sort_newest,
   case when p_group_pending and o.state='pending' and o.purchase_request is not null
     then 'pending:'||o.article_id else 'operation:'||o.id end as group_key
  from matching o
 ), group_page as (
  select group_key from (
   select distinct on (group_key) group_key,sort_priority,sort_oldest,sort_newest,id
   from ranked order by group_key,sort_priority,sort_oldest asc nulls last,sort_newest desc nulls last,id desc
  ) groups
  order by sort_priority,sort_oldest asc nulls last,sort_newest desc nulls last,id desc
  limit 12 offset (select page_offset from pagination)
 ), page as (
  select r.* from ranked r join group_page g using(group_key)
 ), projected as ($page$;
 d:=replace(d,old_page,new_page);
 d:=replace(d,'a.price as publication_price,rep.promedio as buyer_rating','a.price as publication_price,case when p.state=''pending'' then u.foto_url end as buyer_photo,case when p.state=''pending'' then coalesce(u.account_verified,false) end as buyer_verified,rep.promedio as buyer_rating');
 d:=replace(d,'''sort_priority''-''sort_oldest''-''sort_newest''','''sort_priority''-''sort_oldest''-''sort_newest''-''group_key''');
 d:=replace(d,'filtered.count > pagination.page_offset + 12','(select count(distinct group_key) from ranked) > pagination.page_offset + 12');
 execute d;
end $$;
revoke all on function public.profile_seller_sales(boolean,text,integer,uuid,uuid,uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.profile_seller_sales(boolean,text,integer,uuid,uuid,uuid,text,text,text) to authenticated;

-- The same outbox, preferences, processor and idempotency keys deliver the richer purchase notices.
alter table public.email_outbox add column purchase_context jsonb;
do $$
declare d text:=pg_get_functiondef('public.capture_market_email()'::regprocedure);
 anchor text:='if new.status=''pending'' and (tg_op=''INSERT'' or old.status is distinct from ''pending'') then';
begin
 if strpos(d,anchor)=0 then raise exception 'Cambió el disparador de correo de solicitudes.';end if;
 execute replace(d,anchor,'if new.purchase_request is null and new.status=''pending'' and (tg_op=''INSERT'' or old.status is distinct from ''pending'') then');
end $$;
-- Purchase acceptance is queued centrally with the same stable key; donation triggers remain intact.
drop trigger if exists email_purchase_accepted on public.chats;

create or replace function public.purchase_notice(c public.chats, recipient uuid, event text, label text)
returns void language plpgsql security definer set search_path='' as $$
declare a public.articulos%rowtype; buyer_name text; kind text; key text; title text; detail text;
begin
 insert into public.activity_notifications(id,recipient_id,type,articulo_id,chat_id,buyer_id,title,subtitle)
 values('purchase-'||(c.purchase_request->>'id')||'-'||event,recipient,'purchase_request',
  c.articulo_id,c.id,c.buyer_id,label,concat(c.interested_units,' unidad(es) · ',c.purchase_request->>'price',' COP por unidad · Ciclo ',c.purchase_request->>'cycle'))
 on conflict do nothing;
 if event not in ('pending','accepted','rejected','expired','unavailable') then return;end if;
 kind:=case when event='pending' then 'request' else 'purchase_accepted' end;
 if not exists(select 1 from public.email_controls where id and enabled and events->>kind='true') then return;end if;
 begin
  select * into a from public.articulos where id=c.articulo_id;
  select nombre into buyer_name from public.usuarios_publicos where id=c.buyer_id;
  title:=case event when 'pending' then '¡Tienes una nueva solicitud de compra!'
   when 'accepted' then 'Aceptaron tu solicitud de compra' when 'rejected' then 'Tu solicitud de compra fue rechazada'
   when 'expired' then 'Tu solicitud de compra venció' else 'Tu solicitud de compra se cerró por falta de unidades' end;
  detail:=case event when 'pending' then 'Tienes 36 horas para responder. Consulta la solicitud y el mensaje privado en Mercaremate.'
   when 'accepted' then 'El vendedor aceptó tu solicitud. Entra a Mis mensajes para acordar el pago y la entrega.'
   when 'rejected' then 'El vendedor rechazó tu solicitud de compra.'
   when 'expired' then 'Pasaron 36 horas sin respuesta del vendedor.'
   else 'Ya no quedan unidades suficientes para atender tu solicitud.' end;
  key:='purchase-'||event||':'||(c.purchase_request->>'id');
  perform public.queue_market_email(recipient,kind,key,title,detail);
  update public.email_outbox set purchase_context=jsonb_build_object('outcome',event,'chatId',c.id,
   'product',a.title,'image',coalesce(nullif(a.image_url,''),nullif(a.imagen_url_principal,''),a.imagenes[1]),
   'buyer',case when event='pending' then coalesce(buyer_name,'Comprador') end,
   'quantity',c.interested_units,'total',(c.purchase_request->>'price')::numeric*c.interested_units)
  where event_key=key and user_id=recipient and state='pending' and purchase_context is null;
 exception when others then
  -- Email failures must not interrupt the purchase or its notification.
  raise warning 'No se pudo preparar el correo de solicitud de compra: %',sqlstate;
 end;
end $$;

do $$
declare d text:=pg_get_functiondef('public.email_claim()'::regprocedure);
 anchor text:='''detail'',item.detail,''digest'',digest';
begin
 if strpos(d,anchor)=0 then raise exception 'Cambió la proyección de la cola de correos.';end if;
 execute replace(d,anchor,anchor||',''purchase'',item.purchase_context');
end $$;
notify pgrst,'reload schema';
commit;
