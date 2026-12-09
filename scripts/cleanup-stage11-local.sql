begin;
select set_config('stage11.fixture_id', :'fixture_id', true);
do $$
declare
 fixture uuid := current_setting('stage11.fixture_id')::uuid;
 owner_id uuid;
 chat public.chats%rowtype;
 request_time timestamptz;
begin
 select a.owner_id into owner_id
 from public.articulos a join auth.users u on u.id=a.owner_id
 where a.id=fixture and (
   (a.title='Control de Xbox medición local' and a.description='Control físico para una medición local.')
   or (a.title ~ '^Etapa once local (venta|donación) [0-9]+$'
     and a.description='Fotografía y descripción ficticias para comprobar el flujo completo de Mercaremate.'))
   and u.email='vendedor@example.com' and u.raw_app_meta_data->>'local_fixture'='mibatute'
 for update of a;
 if not found then return; end if;
 select * into chat from public.chats where articulo_id=fixture;
 if found then
   assert (select count(*)=1 from public.chats where articulo_id=fixture);
   assert exists(select 1 from auth.users where id=chat.buyer_id and email='comprador@example.com'
     and raw_app_meta_data->>'local_fixture'='mibatute');
   if exists(select 1 from public.sale_reservations where chat_id=chat.id and ended_at is null) then
     perform set_config('request.jwt.claim.sub',owner_id::text,true);
     perform public.sale_inventory_reservation(chat.id,'cancel');
   end if;
   if exists(select 1 from information_schema.columns where table_schema='public'
      and table_name='sale_welcome_entitlements' and column_name='purchase_requests_at') then
     select t into request_time from public.sale_welcome_entitlements e, unnest(e.purchase_requests_at) t
     where e.owner_id=chat.buyer_id and abs(extract(epoch from (t-chat.created_at)))<1
     order by abs(extract(epoch from (t-chat.created_at))) limit 1;
     if found then
       update public.sale_welcome_entitlements e set purchase_requests_at=array_remove(e.purchase_requests_at,request_time)
       where e.owner_id=chat.buyer_id;
     end if;
   end if;
 end if;
 delete from public.activity_notifications where articulo_id=fixture or chat_id=chat.id;
 delete from public.sale_buyer_blocks where articulo_id=fixture;
 delete from public.reputacion where articulo_id=fixture;
 delete from public.sale_reservations where articulo_id=fixture;
 delete from public.staff_rating_history where article_id=fixture;
 delete from public.staff_publication_history where article_id=fixture;
 if exists(select 1 from public.articulos where id=fixture and impact_counted_at is not null) then
   update public.market_impact_totals set reused_articles=reused_articles-1 where singleton and reused_articles>0;
 end if;
 delete from public.articulos where id=fixture;
 -- The delete may have recorded publication history through an AFTER trigger.
 delete from public.staff_publication_history where article_id=fixture;
 delete from public.sale_inventory_movements where article_id=fixture;
 delete from public.sale_inventory_cycles where article_id=fixture;
 delete from public.article_publication_credits where article_id=fixture;
 assert not exists(select 1 from public.articulos where id=fixture);
end $$;
commit;
