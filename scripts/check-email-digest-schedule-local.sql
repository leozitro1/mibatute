begin;
do $test$
declare
 definition text; seller uuid; ids uuid[]; idx integer; deadline timestamptz;
 result jsonb; blocked_ids uuid[]; today date:=(now() at time zone 'America/Bogota')::date;
begin
 assert inet_server_addr() is null and exists(select 1 from public.legal_releases
   where enabled and documents->>'fixture'='mercaremate-stage11-local');
 assert (select messages_at='19:00' and expiry_at='09:00' from public.email_controls where id);
 -- Replace only the wall-clock input in this rollback transaction.
 definition:=pg_get_functiondef('public.email_prepare_digests()'::regprocedure);
 assert strpos(definition,'local_now timestamp:=now() at time zone ''America/Bogota''')>0;
 execute replace(definition,'local_now timestamp:=now() at time zone ''America/Bogota''',
   'local_now timestamp:=(now() at time zone ''America/Bogota'')::date + current_setting(''mercaremate.test_clock'')::time');
 update public.email_controls set enabled=true,immediate_enabled=false,
   digest_started_at=now()-interval '1 day',
   events=events||'{"unread_digest":true,"expiry_digest":true}' where id;
 select a.owner_id,array_agg(a.id order by a.id) into strict seller,ids
 from public.articulos a join auth.users u on u.id=a.owner_id
 where u.raw_app_meta_data->>'local_fixture'='mercaremate-stage11-local'
   and a.mode='venta' and a.status='disponible' and a.estado='disponible'
   and a.inventory_available>0 and not a.catalog_review and not public.has_open_purchase(a.id)
 group by a.owner_id having count(*)>=4 order by a.owner_id limit 1;
 for idx in 1..4 loop
   deadline:=case when idx=1 then now()-interval '1 hour' else now()+interval '1 day' end;
   insert into public.publication_republications(article_id,owner_id,republished_at,expires_at)
    values(ids[idx],seller,now(),deadline)
    on conflict(article_id) do update set expires_at=excluded.expires_at;
   update public.articulos set publication_expires_at=deadline where id=ids[idx];
 end loop;
 perform set_config('mercaremate.test_clock','08:59',true);
 perform public.email_prepare_digests();
 assert not exists(select 1 from public.email_digest_scans where day=today),'programación anticipada';
 perform set_config('mercaremate.test_clock','09:00',true);
 perform public.email_prepare_digests();
 perform public.email_prepare_digests();
 assert (select count(*) from public.email_outbox where user_id=seller and
   event_key='expiry_digest:'||seller||':'||today)=1,'resumen de vencimientos duplicado o ausente';
 assert not exists(select 1 from public.email_digest_scans where kind='unread_digest' and day=today);
 -- Renew one candidate and withdraw another between preparation and claim.
 deadline:=now()+interval '60 days';
 update public.publication_republications set expires_at=deadline where article_id=ids[3];
 update public.articulos set publication_expires_at=deadline where id=ids[3];
 update public.articulos set status='pausado',estado='pausado' where id=ids[4];
 result:=public.email_claim();
 assert result->>'kind'='expiry_digest','falta el resumen de vencimientos';
 assert jsonb_array_length(result->'digest'->'expired')=1 and jsonb_array_length(result->'digest'->'upcoming')=1;
 assert (select count(*) from public.email_digest_publications where article_id=any(ids[1:2]) and warned)=2;
 assert not exists(select 1 from public.email_digest_publications where article_id=any(ids[3:4]) and warned);
 perform public.email_finish((result->>'id')::uuid,'sent');
 assert public.email_claim_digest('expiry_digest',seller) is null,'repitió un ciclo ya informado';
 -- Existing sold and moderated articles remain ineligible even if their
 -- candidate is in the date window and matches their inventory cycle.
 select array[(
   select a.id from public.articulos a where a.status='entregado' and a.mode='venta'
     and a.owner_id is not null order by a.id limit 1
 ),(
   select a.id from public.articulos a where a.status='en_revision'
     and a.owner_id is not null order by a.id limit 1
 )] into blocked_ids;
 assert array_position(blocked_ids,null) is null,'faltan casos locales de venta y moderación';
 for idx in 1..2 loop
   deadline:=now()-interval '1 hour';
   insert into public.publication_republications(article_id,owner_id,republished_at,expires_at)
     select id,owner_id,now(),deadline from public.articulos where id=blocked_ids[idx]
     on conflict(article_id) do update set expires_at=excluded.expires_at;
   update public.articulos set publication_expires_at=deadline where id=blocked_ids[idx];
   insert into public.email_digest_publications(article_id,expires_at,cycle)
     select id,deadline,coalesce(inventory_cycle,0) from public.articulos where id=blocked_ids[idx];
 end loop;
 assert not exists(select 1 from public.email_expiry_items() where article_id=any(blocked_ids)),
   'publicación vendida o moderada en resumen';

 perform set_config('mercaremate.test_clock','18:59',true);
 perform public.email_prepare_digests();
 assert not exists(select 1 from public.email_digest_scans where kind='unread_digest' and day=today);
 perform set_config('mercaremate.test_clock','19:00',true);
 perform public.email_prepare_digests();
 assert exists(select 1 from public.email_digest_scans where kind='unread_digest' and day=today);
end
$test$;
rollback;
