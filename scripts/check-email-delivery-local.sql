-- Run after the candidate migration in the same local transaction, then roll back.
do $test$
declare
 buyer uuid; seller uuid; outsider uuid; conversation uuid; article uuid; m1 uuid:=gen_random_uuid(); m2 uuid:=gen_random_uuid();
 row jsonb; control_version timestamptz; claims integer:=0; pending_before integer;
begin
 if inet_server_addr() is not null or not exists(select 1 from public.legal_releases
   where enabled and documents->>'fixture'='mercaremate-stage11-local') then
   raise exception 'Solo se permite ejecutar esta prueba en el contenedor con datos ficticios locales.';
 end if;
 select c.buyer_id,c.seller_id,c.id,c.articulo_id into strict buyer,seller,conversation,article
 from public.chats c join auth.users u on u.id=c.buyer_id join auth.users s on s.id=c.seller_id
 where c.status='open' and u.raw_app_meta_data->>'local_fixture'='mercaremate-stage11-local'
   and s.email_confirmed_at is not null order by c.id limit 1;
 assert not has_function_privilege('anon','public.email_prepare_digests()','EXECUTE');
 assert not has_function_privilege('authenticated','public.email_claim_digest(text,uuid)','EXECUTE');
 assert not has_table_privilege('authenticated','public.email_digest_messages','SELECT');

 update public.email_outbox set state='skipped' where state in ('pending','processing');
 update public.email_controls set enabled=true,immediate_enabled=false,daily_limit=80,
   messages_at='00:00',expiry_at='00:00',digest_started_at=now()-interval '15 minutes',
   events=events||'{"request":true,"unread_digest":true,"expiry_digest":false}'::jsonb where id;
 insert into public.chat_messages(id,chat_id,sender_id,body,created_at) values
   (m1,conversation,seller,'Texto privado ficticio',now()-interval '10 minutes'),
   (m2,conversation,seller,'Texto que no se envía',now()-interval '1 minute');
 delete from public.chat_reads where chat_id=conversation and user_id=buyer;
 perform public.email_prepare_digests();
 perform public.email_prepare_digests();
 assert (select count(*) from public.email_outbox where user_id=buyer and kind='unread_digest'
   and created_at=now())=1, 'duplicado de resumen';
 insert into public.chat_reads(chat_id,user_id,last_read_at) values(conversation,buyer,now()-interval '5 minutes');

 perform public.queue_market_email(buyer,'request','test-email-priority','Solicitud prioritaria','Detalle');
 perform public.queue_market_email(buyer,'request','test-email-priority','Solicitud prioritaria','Detalle');
 assert (select count(*) from public.email_outbox where event_key='test-email-priority')=1;
 row:=public.email_claim();
 assert row->>'kind'='request','prioridad incorrecta';
 assert public.email_claim() is null,'reclamación simultánea';
 perform public.email_finish((row->>'id')::uuid,'uncertain',null,'fixture');
 loop
   row:=public.email_claim();
   exit when row is null;
   if coalesce((row->>'skipped')::boolean,false) then continue; end if;
   if row->>'kind'='unread_digest' and exists(select 1 from public.email_outbox
      where id=(row->>'id')::uuid and user_id=buyer) then
     assert (row->'digest'->>'messages')::int>=1;
     assert not exists(select 1 from public.email_digest_messages where message_id=m1 and notified),'se incluyó un leído';
     assert exists(select 1 from public.email_digest_messages where message_id=m2 and notified),'faltó un mensaje nuevo';
     assert row::text not like '%Texto privado%','contenido privado';
     claims:=claims+1;
   end if;
   perform public.email_finish((row->>'id')::uuid,'sent');
 end loop;
 assert claims=1,'resultado duplicado o faltante';
 assert not exists(select 1 from public.email_unread_items(buyer) u where u.message_id=m2),'se repitió un mensaje';
 select u.id into strict outsider from auth.users u join public.chats c on c.id=conversation
 where u.raw_app_meta_data->>'local_fixture'='mercaremate-stage11-local'
   and not exists(select 1 from unnest(array[c.buyer_id,c.seller_id,c.owner_id,c.usuario_id]) member where member=u.id)
 order by u.id limit 1;
 insert into public.email_digest_messages(user_id,message_id) values(outsider,m2);
 assert not exists(select 1 from public.email_unread_items(outsider) u where u.message_id=m2),'conversación inaccesible';
 update public.email_digest_messages set notified=false where message_id=m2;
 insert into public.email_digest_preferences(user_id,unread_digest,expiry_digest) values(buyer,false,false)
 on conflict(user_id) do update set unread_digest=false,expiry_digest=false;
 assert not exists(select 1 from public.email_unread_items(buyer)),'no se respetó la preferencia';

 -- Publish candidates can be read only for matching expiration and inventory cycle.
 insert into public.email_digest_publications(article_id,expires_at,cycle)
 select id,publication_expires_at,coalesce(inventory_cycle,0) from public.articulos where id=article
 on conflict do nothing;
 assert not exists(select 1 from public.email_expiry_items(seller) e where e.article_id=article),'aviso de publicación con negociación abierta';
 update public.email_digest_publications set expires_at=expires_at-interval '2 days' where article_id=article;
 assert not exists(select 1 from public.email_expiry_items(seller) e where e.article_id=article),'aviso para ciclo anterior';
 select updated_at into control_version from public.email_controls where id;
 begin
   perform public.staff_email_save(true,50,'{}',control_version,true,'19:00','09:00',3);
   raise exception 'staff sin sesión';
 exception when insufficient_privilege then null; end;
 update public.email_controls set daily_limit=1 where id;
 perform public.queue_market_email(buyer,'request','test-email-budget','Presupuesto','Detalle');
 assert public.email_claim() is null,'excedió el presupuesto';
 select count(*) into pending_before from public.email_outbox where event_key='test-email-budget' and state='pending';
 assert pending_before=1;

 assert to_regprocedure('public.email_wake_worker()') is null,'quedó disponible el activador HTTP';
 assert not exists(select 1 from pg_trigger where tgrelid='public.email_outbox'::regclass and tgname='email_wake_worker');
 begin
   update public.email_controls set immediate_enabled=true where id;
   raise exception 'se habilitó el transporte inmediato';
 exception when check_violation then null; end;
end
$test$;
