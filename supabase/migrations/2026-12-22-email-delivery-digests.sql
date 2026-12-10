begin;

-- Managed pg_net queues can be read by direct database roles. This release
-- uses the existing Vercel schedule and keeps all transport credentials out of SQL.
alter table public.email_controls
 add column immediate_enabled boolean not null default false check (not immediate_enabled),
 add column messages_at time not null default '19:00',
 add column expiry_at time not null default '09:00',
 add column expiry_days integer not null default 3 check (expiry_days between 1 and 30),
 add column digest_started_at timestamptz not null default now();

-- Keep new event kinds paused while the old worker is still deployed.
-- The approved initial settings are enabled in Super Admin after verification.
update public.email_controls set events=events || '{
 "published":false,"credits_purchase":false,"purchase_accepted":false,
 "donation_selected":false,"donation_delivered":false,"donation_credit":false,
 "unread_digest":false,"expiry_digest":false
}'::jsonb,updated_at=now() where id;
alter table public.email_controls alter column events set default '{
 "published":false,"request":false,"sale":false,"suspension":false,"review":false,"deleted":false,
 "credits_purchase":false,"credits_gift":false,"account_verified":true,"purchase_accepted":false,
 "donation_selected":false,"donation_delivered":false,"donation_credit":false,"unread_digest":false,"expiry_digest":false
}'::jsonb;

alter table public.email_outbox drop constraint email_outbox_kind_check;
alter table public.email_outbox add constraint email_outbox_kind_check check(kind in (
 'published','request','sale','suspension','review','deleted','credits_purchase','credits_gift',
 'account_verified','purchase_accepted','donation_selected','donation_delivered','donation_credit','unread_digest','expiry_digest'
));
update public.email_outbox set state='skipped',finished_at=now()
where state='pending' and kind in ('published','credits_purchase');

create table public.email_digest_preferences (
 user_id uuid primary key references auth.users on delete cascade default auth.uid(),
 unread_digest boolean not null default true,
 expiry_digest boolean not null default true
);
alter table public.email_digest_preferences enable row level security;
revoke all on public.email_digest_preferences from public,anon,authenticated;
grant select,insert,update on public.email_digest_preferences to authenticated;
create policy email_digest_own on public.email_digest_preferences to authenticated
 using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));

create table public.email_digest_scans (
 kind text primary key check(kind in ('unread_digest','expiry_digest')),
 day date not null,
 scanned_at timestamptz not null
);
create table public.email_digest_messages (
 user_id uuid references auth.users on delete cascade,
 message_id uuid references public.chat_messages on delete cascade,
 notified boolean not null default false,
 primary key(user_id,message_id)
);
create table public.email_digest_publications (
 article_id uuid references public.articulos on delete cascade,
 expires_at timestamptz not null,
 cycle integer not null,
 warned boolean not null default false,
 expired boolean not null default false,
 primary key(article_id,expires_at,cycle)
);
alter table public.email_digest_scans enable row level security;
alter table public.email_digest_messages enable row level security;
alter table public.email_digest_publications enable row level security;
revoke all on public.email_digest_scans,public.email_digest_messages,public.email_digest_publications from public,anon,authenticated;

create index if not exists email_digest_messages_created on public.chat_messages(created_at,id);
create index if not exists email_digest_pending_messages on public.email_digest_messages(user_id) where not notified;
create index if not exists email_digest_publication_expiry on public.articulos(publication_expires_at)
 where publication_expires_at is not null and status in ('disponible','reservado','vencido');
create index if not exists email_digest_publication_pending on public.email_digest_publications(article_id,expires_at)
 where not expired;

create function public.capture_email_delivery_events() returns trigger
language plpgsql security definer set search_path='' as $$
declare winner uuid;
begin
 if tg_table_name='chats' then
   if old.status='pending' and new.status='open' and new.direct_sale
      and new.purchase_request->>'outcome'='accepted' then
     perform public.queue_market_email(new.buyer_id,'purchase_accepted',
       'purchase-accepted:'||coalesce(new.purchase_request->>'id',new.id::text),
       'Aceptaron tu solicitud de compra','El vendedor aceptó tu solicitud. Entra a Mis mensajes para acordar el pago y la entrega.');
   end if;
 elsif tg_table_name='articulos' then
   winner:=coalesce(new.ganador_id,new.winner_id,new.recipient_id);
   if new.mode='donacion' and winner is not null and winner<>new.owner_id
      and exists(select 1 from public.postulaciones p where p.articulo_id=new.id and p.usuario_id=winner) then
     if new.status='reservado' and (old.status is distinct from new.status or
          winner is distinct from coalesce(old.ganador_id,old.winner_id,old.recipient_id)) then
       perform public.queue_market_email(winner,'donation_selected','donation-selected:'||new.id||':'||winner||':'||txid_current(),
        'Te eligieron para una donación','La persona que dona eligió tu postulación. Entra a Mis mensajes para acordar la entrega.');
     elsif new.status='entregado' and old.status is distinct from new.status then
       perform public.queue_market_email(winner,'donation_delivered','donation-delivered:'||new.id||':'||winner,
        'Donación marcada como entregada','La donación se marcó como entregada. Puedes consultar la operación en tu cuenta.');
     end if;
   end if;
 elsif new.concepto='bonificacion_donacion' and new.cantidad>0 then
   perform public.queue_market_email(new.usuario_id,'donation_credit','donation-credit:'||new.id,
     'Ganaste créditos por una donación',format('Recibiste %s %s por confirmar la entrega.',new.cantidad,
       case when new.cantidad=1 then 'crédito' else 'créditos' end));
 end if;
 return new;
end $$;
revoke all on function public.capture_email_delivery_events() from public,anon,authenticated;
create trigger email_purchase_accepted after update of status on public.chats
 for each row execute function public.capture_email_delivery_events();
create trigger email_donation_activity after update of status,ganador_id,winner_id,recipient_id on public.articulos
 for each row execute function public.capture_email_delivery_events();
create trigger email_donation_credit after insert on public.cupos_historial
 for each row execute function public.capture_email_delivery_events();

-- Preserve internal identifiers and replace only visible legacy copy.
do $$
declare signature regprocedure; definition text;
begin
 foreach signature in array array['public.notify_account_verification()'::regprocedure,
   'public.record_activity_notification()'::regprocedure] loop
   definition:=pg_get_functiondef(signature);
   execute replace(definition,'MiBatute','Mercaremate');
 end loop;
end $$;

-- Keep the internal receipt titles used to classify moderation events.
do $$
declare definition text:=pg_get_functiondef('public.capture_market_email()'::regprocedure);
begin
 if strpos(definition,'kind,key,msg.title,')=0 then raise exception 'Cambió el título de moderación.'; end if;
 execute replace(definition,'kind,key,msg.title,',$new$kind,key,
  case kind when 'suspension' then 'Suspensión temporal de tu cuenta'
    when 'review' then 'Publicación en revisión' when 'deleted' then 'Publicación eliminada' end,$new$);
end $$;

-- Resolve only unread, accessible messages. The query never selects message text.
create function public.email_unread_items(p_user uuid default null)
returns table(user_id uuid,message_id uuid,chat_id uuid)
language sql stable set search_path='' as $$
 select d.user_id,d.message_id,c.id
 from public.email_digest_messages d
 join public.chat_messages m on m.id=d.message_id
 join public.chats c on c.id=m.chat_id
 left join public.chat_reads r on r.chat_id=c.id and r.user_id=d.user_id
 left join public.email_digest_preferences p on p.user_id=d.user_id
 where not d.notified and (p_user is null or d.user_id=p_user)
   and coalesce(p.unread_digest,true)
   and d.user_id in (c.buyer_id,c.seller_id,c.owner_id,c.usuario_id)
   and d.user_id is distinct from m.sender_id
   and c.status in ('open','closed')
   and m.created_at>coalesce(r.last_read_at,'-infinity'::timestamptz)
   and not public.account_publications_paused(d.user_id)
$$;

create function public.email_expiry_items(p_user uuid default null)
returns table(user_id uuid,article_id uuid,expires_at timestamptz,cycle integer,title text,is_expired boolean)
language sql stable set search_path='' as $$
 select a.owner_id,a.id,d.expires_at,d.cycle,coalesce(a.title,a.titulo,'Publicación'),d.expires_at<=now()
 from public.email_digest_publications d
 join public.articulos a on a.id=d.article_id
 left join public.email_digest_preferences p on p.user_id=a.owner_id
 cross join public.email_controls cfg
 where cfg.id and not d.expired and (p_user is null or a.owner_id=p_user) and coalesce(p.expiry_digest,true)
   and d.expires_at=coalesce(a.publication_expires_at,a.created_at+interval '1440 hours')
   and d.cycle=coalesce(a.inventory_cycle,0) and (not d.warned or d.expires_at<=now())
   and (d.expires_at<=now()+make_interval(days=>cfg.expiry_days))
   and a.status in ('disponible','reservado','vencido') and a.estado in ('disponible','reservado','vencido')
   and a.mode in ('venta','donacion') and not a.catalog_review
   and not exists(select 1 from unnest(array[a.review_status,a.approval_status,a.moderation_status,a.revision_status]) flag
     where lower(btrim(coalesce(flag,''))) not in ('','approved','aprobado','none'))
   and exists(select 1 from public.market_cities city where city.name=a.city and city.active)
   and not exists(select 1 from public.sale_dispute_holds h where h.articulo_id=a.id)
   and not public.account_publications_paused(a.owner_id)
   and not seller_transition.offer_paused(a.mode,a.owner_id)
   and not public.has_open_purchase(a.id)
   and (a.mode='donacion' or a.inventory_available>0)
$$;
revoke all on function public.email_unread_items(uuid),public.email_expiry_items(uuid) from public,anon,authenticated;

create function public.email_prepare_digests() returns void
language plpgsql security definer set search_path='' as $$
declare
 cfg public.email_controls%rowtype; job_kind text; due time; last_scan timestamptz; lower_bound timestamptz;
 local_now timestamp:=now() at time zone 'America/Bogota'; owner uuid;
begin
 if not pg_try_advisory_xact_lock(hashtextextended('mercaremate-email-digest',0)) then return; end if;
 select * into cfg from public.email_controls where id;
 if not cfg.enabled then return; end if;
 foreach job_kind in array array['unread_digest','expiry_digest'] loop
   due:=case job_kind when 'unread_digest' then cfg.messages_at else cfg.expiry_at end;
   if cfg.events->>job_kind is distinct from 'true' or local_now::time<due then continue; end if;
   select s.scanned_at into last_scan from public.email_digest_scans s where s.kind=job_kind and s.day<local_now::date;
   insert into public.email_digest_scans as scans(kind,day,scanned_at) values(job_kind,local_now::date,now())
   on conflict on constraint email_digest_scans_pkey do update set day=excluded.day,scanned_at=excluded.scanned_at
   where scans.day<excluded.day;
   if not found then continue; end if;
   -- Small overlap catches late commits. Item constraints prevent duplicate work.
   lower_bound:=greatest(cfg.digest_started_at,coalesce(last_scan-interval '15 minutes',cfg.digest_started_at));
   if job_kind='unread_digest' then
     insert into public.email_digest_messages(user_id,message_id)
     select distinct member.id,m.id from public.chat_messages m
     join public.chats c on c.id=m.chat_id
     cross join lateral unnest(array[c.buyer_id,c.seller_id,c.owner_id,c.usuario_id]) member(id)
     left join public.chat_reads r on r.chat_id=c.id and r.user_id=member.id
     left join public.email_digest_preferences p on p.user_id=member.id
     where m.created_at>=lower_bound and member.id is not null and member.id is distinct from m.sender_id
       and c.status in ('open','closed') and coalesce(p.unread_digest,true)
       and m.created_at>coalesce(r.last_read_at,'-infinity'::timestamptz)
     on conflict do nothing;
     for owner in select distinct u.user_id from public.email_unread_items() u loop
       perform public.queue_market_email(owner,job_kind,job_kind||':'||owner||':'||local_now::date,
         'Tienes mensajes sin leer','Resumen diario de actividad en Mis mensajes.');
     end loop;
   else
     -- Persistent candidates bridge the transition from upcoming to expired.
     -- A bounded overlap accommodates larger anticipation windows and paused offers.
     insert into public.email_digest_publications(article_id,expires_at,cycle)
     select a.id,a.publication_expires_at,coalesce(a.inventory_cycle,0)
     from public.articulos a
     where a.publication_expires_at between greatest(cfg.digest_started_at-interval '3 days',lower_bound-interval '3 days')
       and now()+make_interval(days=>cfg.expiry_days)
       and a.status in ('disponible','reservado','vencido')
     union all
     select a.id,a.created_at+interval '1440 hours',coalesce(a.inventory_cycle,0)
     from public.articulos a where a.publication_expires_at is null
       and a.created_at between greatest(cfg.digest_started_at-interval '3 days',lower_bound-interval '3 days')-interval '1440 hours'
         and now()+make_interval(days=>cfg.expiry_days)-interval '1440 hours'
       and a.status in ('disponible','reservado','vencido')
     on conflict do nothing;
     delete from public.email_digest_publications d using public.articulos a
     where a.id=d.article_id and (d.cycle<>coalesce(a.inventory_cycle,0)
       or d.expires_at is distinct from coalesce(a.publication_expires_at,a.created_at+interval '1440 hours'));
     for owner in select distinct e.user_id from public.email_expiry_items() e loop
       perform public.queue_market_email(owner,job_kind,job_kind||':'||owner||':'||local_now::date,
         'Estado de vencimiento de tus publicaciones','Resumen diario de tus publicaciones.');
     end loop;
   end if;
 end loop;
end $$;
revoke all on function public.email_prepare_digests() from public,anon,authenticated;
grant execute on function public.email_prepare_digests() to service_role;

-- Reconsider eligibility and record deduplication in the same transaction as the claim.
create function public.email_claim_digest(p_kind text,p_user uuid) returns jsonb
language sql volatile set search_path='' as $$
 with unread as materialized (
   select * from public.email_unread_items(p_user) where p_kind='unread_digest'
 ), mark_unread as (
   update public.email_digest_messages d set notified=true from unread u
   where d.user_id=u.user_id and d.message_id=u.message_id returning d.message_id
 ), expires as materialized (
   select * from public.email_expiry_items(p_user) where p_kind='expiry_digest'
 ), mark_expiry as (
   update public.email_digest_publications d set warned=true,expired=e.is_expired
   from expires e where d.article_id=e.article_id and d.expires_at=e.expires_at and d.cycle=e.cycle returning d.article_id
 )
 select case when exists(select 1 from mark_unread) then jsonb_build_object(
   'messages',(select count(*) from unread),'conversations',(select count(distinct chat_id) from unread))
 when exists(select 1 from mark_expiry) then jsonb_build_object(
   'upcoming',(select coalesce(jsonb_agg(jsonb_build_object('title',title,'date',to_char(expires_at at time zone 'America/Bogota','DD/MM/YYYY')) order by expires_at,article_id),'[]') from expires where not is_expired),
   'expired',(select coalesce(jsonb_agg(jsonb_build_object('title',title,'date',to_char(expires_at at time zone 'America/Bogota','DD/MM/YYYY')) order by expires_at,article_id),'[]') from expires where is_expired))
 end
$$;
revoke all on function public.email_claim_digest(text,uuid) from public,anon,authenticated;

do $$
declare d text:=pg_get_functiondef('public.email_claim()'::regprocedure);
begin
 if strpos(d,'order by created_at,id limit 1')=0 or strpos(d,'address text;')=0 then
   raise exception 'Cambió el contrato de la cola de correos.';
 end if;
 d:=replace(d,'address text;','address text; digest jsonb;');
 d:=replace(d,'order by created_at,id limit 1','order by (kind in (''unread_digest'',''expiry_digest'')),created_at,id limit 1');
 d:=replace(d,$old$ update public.email_outbox set state='processing',attempted_at=now() where id=item.id;$old$,
 $new$ if item.kind in ('unread_digest','expiry_digest') then
   -- A delayed row from yesterday must never deliver in addition to today's row.
   if (item.created_at at time zone 'America/Bogota')::date=(now() at time zone 'America/Bogota')::date then
     digest:=public.email_claim_digest(item.kind,item.user_id);
   end if;
   if digest is null then
     update public.email_outbox set state='skipped',finished_at=now() where id=item.id;
     return jsonb_build_object('skipped',true);
   end if;
 end if;
 update public.email_outbox set state='processing',attempted_at=now() where id=item.id;$new$);
 if strpos(d,'digest:=public.email_claim_digest')=0 then raise exception 'Cambió la reclamación de avisos.'; end if;
 d:=replace(d,'''detail'',item.detail)', '''detail'',item.detail,''digest'',digest)');
 execute d;
end $$;

-- One staff RPC manages the complete form. The previous signature continues to
-- work until the frontend deployment finishes.
create function public.staff_email_save(p_enabled boolean,p_limit integer,p_events jsonb,p_version timestamptz,
 p_immediate boolean,p_messages_at time,p_expiry_at time,p_expiry_days integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare previous public.email_controls%rowtype; item text;
 items constant text[]:=array['published','request','sale','suspension','review','deleted','credits_purchase','credits_gift',
   'account_verified','purchase_accepted','donation_selected','donation_delivered','donation_credit','unread_digest','expiry_digest'];
begin
 perform public.staff_require('team');
 if p_enabled is null or p_immediate is distinct from false or p_limit is null or p_limit not between 1 and 80
    or p_messages_at is null or p_expiry_at is null or p_messages_at='24:00' or p_expiry_at='24:00'
    or p_expiry_days is null or p_expiry_days not between 1 and 30 or jsonb_typeof(p_events) is distinct from 'object'
    or (select count(*) from jsonb_object_keys(p_events))<>cardinality(items) then
   raise exception 'Configuración no válida.';
 end if;
 foreach item in array items loop
   if jsonb_typeof(p_events->item) is distinct from 'boolean' then raise exception 'Configuración no válida.'; end if;
 end loop;
 p_events:=p_events||'{"credits_purchase":false}'::jsonb;
 select * into previous from public.email_controls where id for update;
 if previous.updated_at is distinct from p_version then raise exception 'La configuración cambió. Actualiza antes de guardar.'; end if;
 update public.email_controls set enabled=p_enabled,daily_limit=p_limit,events=p_events,
   immediate_enabled=false,messages_at=p_messages_at,expiry_at=p_expiry_at,
   expiry_days=p_expiry_days,updated_at=clock_timestamp() where id;
 update public.email_outbox set state='skipped',finished_at=now() where state='pending'
   and (not p_enabled or p_events->>kind is distinct from 'true');
 insert into public.staff_audit(actor_id,action,reason,changes)
 values(auth.uid(),'settings.email','Configuración de correos transaccionales',
   jsonb_build_object('before',to_jsonb(previous),'after',(select to_jsonb(c) from public.email_controls c where id)));
 return public.staff_email_settings();
end $$;
revoke all on function public.staff_email_save(boolean,integer,jsonb,timestamptz,boolean,time,time,integer) from public,anon,authenticated;
grant execute on function public.staff_email_save(boolean,integer,jsonb,timestamptz,boolean,time,time,integer) to authenticated;

create or replace function public.staff_email_save(p_enabled boolean,p_limit integer,p_events jsonb,p_version timestamptz)
returns jsonb language sql security definer set search_path='' as $$
 select public.staff_email_save(p_enabled,p_limit,c.events||p_events,p_version,
   c.immediate_enabled,c.messages_at,c.expiry_at,c.expiry_days)
 from public.email_controls c where c.id
$$;

do $$
declare definition text:=pg_get_functiondef('public.staff_email_settings()'::regprocedure);
begin
 definition:=replace(definition,'''failed24h'',', $new$
  'uncertain24h',(select count(*) from public.email_outbox where state='uncertain' and attempted_at>now()-interval '24 hours'),
  'rejected24h',(select count(*) from public.email_outbox where state='failed' and attempted_at>now()-interval '24 hours'),
  'failed24h',$new$);
 execute definition;
end $$;

notify pgrst,'reload schema';
commit;
