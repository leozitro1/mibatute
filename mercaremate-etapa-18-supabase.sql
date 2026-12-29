begin;
set local lock_timeout='5s';
do $verify$
declare r record;
begin
 for r in select * from (values
 ('public.account_publications_paused(uuid)','a11b7c8392581745a816f47e64f9b158'),
 ('public.article_context(uuid)','e5bd71cc6aec0c4ee72192b7036e456c'),
 ('public.email_claim()','c2ca73b7e32f56b16d2402be8aeb5490'),
 ('public.email_prepare_digests()','e187b0dc4cad1d271450a4753187d6f4'),
 ('public.home_article_page(jsonb,integer)','854afe3ee286da358fdece26f57052fc'),
 ('public.market_catalog_visible(uuid)','dc12c783eabeafc9245317b62d2ba01b'),
 ('public.market_private_article(uuid)','e7bdd545e546d1a60dd8655e7f246fc6'),
 ('public.my_article_favorites()','b3c3699d3ea4833b18e0d26e60179440'),
 ('public.publish_article_with_credit(jsonb,uuid,boolean,boolean)','235ea9716fd847a9434e2b61471e9437'),
 ('public.publish_article_with_credit(jsonb,uuid,boolean)','864cf356c039e68bcb836aaefbb86f1b'),
 ('public.queue_market_email(uuid,text,text,text,text)','a70cb3e79688a209c67d549850ef1c4c'),
 ('public.renew_sale_article(uuid,integer,integer,boolean,integer,boolean)','e459b24abbdbac5343c7021500e9b528'),
 ('public.renew_sale_article(uuid,integer,integer,boolean,integer)','3b7bb438f180c9cf6327f9d411135431'),
 ('public.request_sale_purchase(uuid,integer,numeric,text)','21913f884600ea0cee288442c013a1b6'),
 ('public.request_sale_purchase(uuid,integer,numeric)','bbb6131b2c74ba3197f5c20c8afee814'),
 ('public.resolve_purchase_request(uuid,text,uuid,numeric,integer,integer)','4315abc1ab9c950b720ee421a165b893'),
 ('public.sale_inventory_manage(uuid,text,integer,boolean,integer,integer)','e99a05d656eeb2a87ea88dff9b7dbc25'),
 ('public.sale_inventory_manage(uuid,text,integer,boolean)','bae97df8ee5708d1f79a5344dc20238e'),
 ('public.seo_article(uuid)','0482c3b3025ef63a0b176054c252b78b'),
 ('public.seo_catalog_page(text,integer)','8c1db7c113a001db80a79c0e58d75f2f'),
 ('public.staff_permission(text)','e167647a66578fc8505a0b49d75bac14'),
 ('public.staff_require(text)','005b50ecc25d2c0fbfb958a7c533dfca')
 ) as expected(signature,checksum) loop
  if md5(pg_get_functiondef(to_regprocedure(r.signature))) is distinct from r.checksum then
   raise exception 'Cambió la función %',r.signature;
  end if;
 end loop;
 if md5(pg_get_viewdef('public.seo_public_articles'::regclass,true)) is distinct from '97e43fa50f5f32adff3083d1c889d2cb' then
  raise exception 'Cambió la vista SEO';
 end if;
end $verify$;

-- 20270203000000_stage18_offers.sql

alter table public.market_commercial_settings add column offer_options jsonb not null default '{"enabled":true,"filter":true,"email":true,"days":[7,14,30],"rates":[5,10,15,20]}';
create table public.sale_offers(
 article uuid primary key references public.articulos(id) on delete cascade,
 cycle integer not null, original numeric not null, rate integer not null check(rate in (5,10,15,20)),
 days integer not null check(days in (7,14,30)), started timestamptz not null, due timestamptz not null,
 amount numeric generated always as (round(original*(100-rate)/100)) stored,
 retired boolean not null default false, notified boolean not null default false,
 check(original=trunc(original) and original>0 and amount>0 and amount<original)
);
alter table public.sale_offers enable row level security;
revoke all on public.sale_offers from public,anon,authenticated;
create index sale_offers_activation on public.sale_offers(due) where not retired;
create index sale_offers_due on public.sale_offers(due) where not retired and not notified;

create function public.offer_settings(options jsonb default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare previous jsonb;
begin
 if options is not null then
  perform public.staff_require('team');
  if not exists(select from public.staff_accounts where user_id=auth.uid() and role='master' and active) then
   raise exception 'Solo Super Admin puede configurar las ofertas.' using errcode='42501';
  end if;
  if jsonb_typeof(options)<>'object' or not options ?& array['enabled','filter','email','rates','days']
    or options-array['enabled','filter','email','rates','days']<>'{}'
    or jsonb_typeof(options->'enabled')<>'boolean' or jsonb_typeof(options->'filter')<>'boolean'
    or jsonb_typeof(options->'email')<>'boolean' or jsonb_array_length(options->'days')=0
    or jsonb_array_length(options->'rates')=0 or not (options->'days' <@ '[7,14,30]' and options->'rates' <@ '[5,10,15,20]') then
   raise exception 'Opciones de oferta inválidas';end if;
  previous := (select offer_options from public.market_commercial_settings for update);
  update public.market_commercial_settings set offer_options=options where true;
  insert into public.staff_audit(actor_id,action,reason,changes) values(auth.uid(),'settings.offers','Descuentos programados',jsonb_build_object('before',previous,'after',options));
 end if;
 return (select offer_options from public.market_commercial_settings);
end $$;

create function public.schedule_offer(article_id uuid,expected numeric,delay_days integer,percentage integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare a public.articulos; prior public.sale_offers; cfg jsonb; t timestamptz;
begin
 a := (select row_data from public.articulos row_data where id=article_id for update);
 if auth.uid() is null or a.owner_id is distinct from auth.uid() or a.mode<>'venta' or a.price is distinct from expected then
  raise exception 'Verifica el propietario y el precio actual.';end if;
 prior := (select row_data from public.sale_offers row_data where article=a.id);
 t:=clock_timestamp();
 if prior.due<=t or prior.retired then raise exception 'Este ciclo ya utilizó su descuento.';end if;
 if delay_days is null and percentage is null then
  delete from public.sale_offers where article=a.id;return null;
 end if;
 cfg:=public.offer_settings();
 if not (cfg->>'enabled')::boolean or delay_days is null or percentage is null
  or not (cfg->'days' @> to_jsonb(delay_days) and cfg->'rates' @> to_jsonb(percentage))
  or a.price<>trunc(a.price) or round(a.price*(100-percentage)/100) not between 1 and a.price-1
  or a.status not in ('disponible','pausado') or a.inventory_available<=0 then
  raise exception 'Revisa el precio, el plazo y el porcentaje del descuento.';end if;
 t:=t+make_interval(hours=>delay_days*24);
 if t>=coalesce(a.publication_expires_at,a.created_at+interval '1440 hours') then raise exception 'El descuento debe empezar antes del vencimiento.';end if;
 insert into public.sale_offers(article,cycle,original,rate,days,started,due)
 values(a.id,a.inventory_cycle,a.price,percentage,delay_days,t-make_interval(hours=>delay_days*24),t)
 on conflict(article) do update set rate=excluded.rate,days=excluded.days,started=excluded.started,due=excluded.due;
 return jsonb_build_object('days',delay_days,'rate',percentage,'due',t,'original',expected,'amount',round(expected*(100-percentage)/100));
end $$;
revoke all on function public.schedule_offer(uuid,numeric,integer,integer) from public,anon;
grant execute on function public.schedule_offer(uuid,numeric,integer,integer) to authenticated;

create function public.offer_lifecycle() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.inventory_cycle is distinct from old.inventory_cycle then
  delete from public.sale_offers where article=new.id;
 elsif new.price is distinct from old.price or new.mode<>'venta' or new.inventory_available=0 and new.inventory_reserved=0 then
  delete from public.sale_offers where article=new.id and due>clock_timestamp();
  update public.sale_offers set retired=true where article=new.id;
 end if;
 return new;
end $$;
create trigger sale_offer_cycle after update on public.articulos for each row
 when ((new.inventory_cycle,new.price,new.inventory_available,new.inventory_reserved,new.mode) is distinct from
 (old.inventory_cycle,old.price,old.inventory_available,old.inventory_reserved,old.mode))
 execute function public.offer_lifecycle();

create function public.sale_offer(row_data public.articulos) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('amount',o.amount,'original',o.original,'rate',o.rate)
 ||case when auth.uid()=a.owner_id then jsonb_build_object('due',o.due,'days',o.days,'retired',o.retired,'active',o.due<=statement_timestamp()) else '{}'::jsonb end
 from public.sale_offers o join public.articulos a on a.id=o.article
 where o.article=row_data.id and (auth.uid()=a.owner_id or
 (not o.retired and o.due<=statement_timestamp() and a.inventory_available>0 and exists(
 select from public.seo_public_articles v where v.id=o.article and v.availability='disponible')))
$$;

-- Join only one row per article. The same statement timestamp applies to sorting, bounds and display.
do $patch$
declare d text; cols text;
begin
 d:=pg_get_functiondef('public.home_article_page(jsonb,integer)'::regprocedure);
 d:=replace(d,'a.price','coalesce(offer.amount,a.price)');
 d:=replace(d,'coalesce(offer.amount,a.price), a.mode','coalesce(offer.amount,a.price) as price, a.mode');
 d:=replace(d,'from public.articulos a cross join effective_search s',
 'from public.articulos a left join public.sale_offers offer on offer.article=a.id and not offer.retired and offer.due<=statement_timestamp() and a.inventory_available>0 cross join effective_search s');
 d:=replace(d,'and (s.min_condition = 0',$q$and (p_filters->>'offers' is distinct from 'true' or
 ((public.offer_settings()->>'filter')::boolean and offer.article is not null and a.status='disponible' and a.estado='disponible'))
 and (s.min_condition = 0$q$);
 d:=replace(d,'''reuseImpact'', public.market_reuse_impact()', '''reuseSafe'',not exists(select from public.sale_offers where not retired and due>statement_timestamp() and due<=statement_timestamp()+interval ''70 seconds''),''offerOptions'',public.offer_settings(),''reuseImpact'', public.market_reuse_impact()');
 if strpos(d,'offer.article is not null')=0 or strpos(d,'as price, a.mode')=0 then raise exception 'Catálogo incompatible';end if;
 execute d;
 cols := (select string_agg(case when attname='price' then 'coalesce(o.amount,q.price) as price' else 'q.'||quote_ident(attname) end,',' order by attnum)
 from pg_attribute where attrelid='public.seo_public_articles'::regclass and attnum>0 and not attisdropped);
 execute 'create or replace view public.seo_public_articles as select '||cols||' from ('||
 rtrim(pg_get_viewdef('public.seo_public_articles'::regclass,true),E'; \n')||') q left join public.sale_offers o on o.article=q.id and not o.retired and o.due<=statement_timestamp() and q.availability=''disponible''';
 d:=pg_get_functiondef('public.market_private_article(uuid)'::regprocedure);
 d:=replace(d,'''article_view_totals'',case','''sale_offer'',public.sale_offer(a),''price'',coalesce((select amount from public.sale_offers where article=a.id and not retired and due<=statement_timestamp() and a.inventory_available>0),a.price),''article_view_totals'',case');
 execute d;
 d:=pg_get_functiondef('public.publish_article_with_credit(jsonb,uuid,boolean)'::regprocedure);
 if strpos(d,'returning * into a;')=0 then raise exception 'Alta incompatible';end if;
 execute replace(d,'returning * into a;',$p$returning * into a;
 if jsonb_typeof(p_article->'offer') is distinct from 'null' and p_article ? 'offer' then
  perform public.schedule_offer(a.id,a.price,(p_article#>>'{offer,days}')::integer,(p_article#>>'{offer,rate}')::integer);
 end if;$p$);
 d:=pg_get_functiondef('public.request_sale_purchase(uuid,integer,numeric,text)'::regprocedure);
 execute replace(d,'if p_price is distinct from a.price then',$p$
 a.price:=coalesce((select amount from public.sale_offers where article=a.id and not retired and due<=clock_timestamp()),a.price);
 if p_price is distinct from a.price then$p$);
 d:=pg_get_functiondef('public.resolve_purchase_request(uuid,text,uuid,numeric,integer,integer)'::regprocedure);
 execute replace(d,'if quoted is distinct from a.price then',$p$if quoted is distinct from a.price and not exists(select from public.sale_offers where article=a.id and not retired and amount=quoted and due<=clock_timestamp()) then$p$);
end $patch$;

create function public.prepare_offer_mail() returns void language plpgsql security definer set search_path='' as $$
declare item record;
begin
 if not (public.offer_settings()->>'email')::boolean then return;end if;
 update public.sale_offers set notified=true where article in (
  select o.article from public.sale_offers o join public.articulos a on a.id=o.article
  where not o.retired and not o.notified and o.due<=statement_timestamp()
   and a.publication_expires_at<=statement_timestamp() order by o.due limit 30);
 for item in select o.article,o.cycle,a.owner_id from public.sale_offers o
 join public.articulos a on a.id=o.article
 where not o.retired and not o.notified and o.due<=statement_timestamp()
 and exists(select from public.seo_public_articles s where s.id=o.article and s.availability='disponible')
 order by o.due limit 30 for update of o skip locked loop
  perform public.queue_market_email(item.owner_id,'published','sale-offer:'||item.article||':'||item.cycle,
    '¡Tu producto ahora está en oferta!','Tu descuento programado está activo.');
  update public.sale_offers set notified=true where article=item.article;
 end loop;
end $$;
revoke all on function public.prepare_offer_mail() from public,anon,authenticated;
do $mail$
declare d text;
begin
 d:=pg_get_functiondef('public.email_prepare_digests()'::regprocedure);
 if strpos(d,'foreach job_kind')=0 then raise exception 'Preparación incompatible';end if;
 execute replace(d,'foreach job_kind','perform public.prepare_offer_mail(); foreach job_kind');
 d:=pg_get_functiondef('public.email_claim()'::regprocedure);
 if strpos(d,'select email '||'in'||'to address from auth.users where id=item.user_id and email_confirmed_at is not null;')=0 or strpos(d,'''purchase'',item.purchase_context')=0 then raise exception 'Cola incompatible';end if;
 d:=replace(d,'declare controls','declare offer_data jsonb; controls');
 d:=replace(d,'where state=''pending'' order by',$pending$where state='pending' and
  (o.event_key not like 'sale-offer:%' or not exists(select from public.articulos a
    where a.id=case when o.event_key like 'sale-offer:%' then split_part(o.event_key,':',2)::uuid end and a.status='pausado')) order by$pending$);
 d:=replace(d,'select email '||'in'||'to address from auth.users where id=item.user_id and email_confirmed_at is not null;',$claim$
 if item.event_key like 'sale-offer:%' then
  offer_data := (select jsonb_build_object('id',a.id,'name',a.owner_name,'product',a.title,'image',s.image,
   'original',o.original,'rate',o.rate,'amount',o.amount,'featured',a.is_featured)
  from public.sale_offers o join public.articulos a on a.id=o.article
  join public.seo_public_articles s on s.id=a.id and s.availability='disponible'
  where o.article=split_part(item.event_key,':',2)::uuid and not o.retired and o.cycle::text=split_part(item.event_key,':',3)
   and a.owner_id=item.user_id and (public.offer_settings()->>'email')::boolean);
  if offer_data is null then
   update public.email_outbox set state='skipped',finished_at=now() where id=item.id;
   return jsonb_build_object('skipped',true);
  end if;
 end if;
 address := (select email from auth.users where id=item.user_id and email_confirmed_at is not null);$claim$);
 execute replace(d,'''purchase'',item.purchase_context','''offer'',offer_data,''purchase'',item.purchase_context');
end $mail$;


-- 20270203010000_stage18_catalog_access.sql

-- The catalogue runs as its caller. Expose only live price fields through the existing article relationship.
grant select(article,original,amount,rate) on public.sale_offers to anon,authenticated;
create policy visible_offers on public.sale_offers for select to anon,authenticated
using (not retired and due<=statement_timestamp() and exists(
 select from public.articulos a where a.id=article and a.status='disponible' and a.estado='disponible'
 and a.inventory_available>0 and a.publication_expires_at>statement_timestamp()
));
create function public.offer_cache_safe() returns boolean language sql stable security definer set search_path='' as $$
 select not exists(select from public.sale_offers where not retired and due>statement_timestamp() and due<=statement_timestamp()+interval '70 seconds')
$$;
grant execute on function public.offer_cache_safe(),public.offer_settings(jsonb) to anon,authenticated;
revoke all on function public.sale_offer(public.articulos) from public,anon,authenticated;
create view public.current_sale_offers with (security_barrier=true) as
 select article,amount from public.sale_offers o where not retired and due<=statement_timestamp()
 and exists(select from public.seo_public_articles s where s.id=o.article and s.availability='disponible');
revoke all on public.current_sale_offers from public,anon,authenticated;
grant select on public.current_sale_offers to anon,authenticated;
do $patch$
declare d text:=pg_get_functiondef('public.home_article_page(jsonb,integer)'::regprocedure);
begin
 d:=replace(d,$old$not exists(select from public.sale_offers where not retired and due>statement_timestamp() and due<=statement_timestamp()+interval '70 seconds')$old$,'public.offer_cache_safe()');
 -- Privileged calls bypass RLS, so use an explicit time-limited projection for all callers.
 execute replace(d,'public.sale_offers offer on offer.article=a.id and not offer.retired and offer.due<=statement_timestamp()', 'public.current_sale_offers offer on offer.article=a.id');
end $patch$;


-- 20270203020000_stage18_immediate_offer.sql

alter table public.sale_offers drop constraint sale_offers_days_check,
 add constraint sale_offers_days_check check(days in (0,7,14,30));

-- Preserve existing administrative choices and add the new option once.
update public.market_commercial_settings
set offer_options=jsonb_set(offer_options,'{days}','[0]'::jsonb || (offer_options->'days'))
where not (offer_options->'days' @> '[0]');

create or replace function public.offer_settings(options jsonb default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare previous jsonb;
begin
 if options is not null then
  perform public.staff_require('team');
  if not exists(select from public.staff_accounts where user_id=auth.uid() and role='master' and active) then
   raise exception 'Solo Super Admin puede configurar las ofertas.' using errcode='42501';
  end if;
  if jsonb_typeof(options)<>'object' or not options ?& array['enabled','filter','email','rates','days']
    or options-array['enabled','filter','email','rates','days']<>'{}'
    or jsonb_typeof(options->'enabled')<>'boolean' or jsonb_typeof(options->'filter')<>'boolean'
    or jsonb_typeof(options->'email')<>'boolean' or jsonb_array_length(options->'days')=0
    or jsonb_array_length(options->'rates')=0 or not (options->'days' <@ '[0,7,14,30]' and options->'rates' <@ '[5,10,15,20]') then
   raise exception 'Opciones de oferta inválidas';end if;
  previous := (select offer_options from public.market_commercial_settings for update);
  update public.market_commercial_settings set offer_options=options where true;
  insert into public.staff_audit(actor_id,action,reason,changes) values(auth.uid(),'settings.offers','Descuentos programados',jsonb_build_object('before',previous,'after',options));
 end if;
 return (select offer_options from public.market_commercial_settings);
end $$;

create or replace function public.schedule_offer(article_id uuid,expected numeric,delay_days integer,percentage integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare a public.articulos; prior public.sale_offers; cfg jsonb; t timestamptz;
begin
 a := (select row_data from public.articulos row_data where id=article_id for update);
 if auth.uid() is null or a.owner_id is distinct from auth.uid() or a.mode<>'venta' or a.price is distinct from expected then
  raise exception 'Verifica el propietario y el precio actual.';end if;
 prior := (select row_data from public.sale_offers row_data where article=a.id);
 t:=clock_timestamp();
 if prior.due<=t or prior.retired then raise exception 'Este ciclo ya utilizó su descuento.';end if;
 if delay_days is null and percentage is null then
  delete from public.sale_offers where article=a.id;return null;
 end if;
 cfg:=public.offer_settings();
 if not (cfg->>'enabled')::boolean or delay_days is null or percentage is null
  or not (cfg->'days' @> to_jsonb(delay_days) and cfg->'rates' @> to_jsonb(percentage))
  or a.price<>trunc(a.price) or round(a.price*(100-percentage)/100) not between 1 and a.price-1
  or a.status not in ('disponible','pausado') or a.inventory_available<=0 then
  raise exception 'Revisa el precio, el plazo y el porcentaje del descuento.';end if;
 t:=t+make_interval(hours=>delay_days*24);
 if t>=coalesce(a.publication_expires_at,a.created_at+interval '1440 hours') then raise exception 'El descuento debe empezar antes del vencimiento.';end if;
 insert into public.sale_offers(article,cycle,original,rate,days,started,due)
 values(a.id,a.inventory_cycle,a.price,percentage,delay_days,t-make_interval(hours=>delay_days*24),t)
 on conflict(article) do update set rate=excluded.rate,days=excluded.days,started=excluded.started,due=excluded.due;
 return jsonb_build_object('active',delay_days=0,'days',delay_days,'rate',percentage,'due',t,'original',expected,'amount',round(expected*(100-percentage)/100));
end $$;


-- 20270203030000_stage18_visible_offer_prices.sql

-- Use the catalogue's effective availability, including legacy articles with an implicit expiry.
alter policy visible_offers on public.sale_offers
using (
  not retired and due <= statement_timestamp()
  and exists (select from public.current_sale_offers visible where visible.article = sale_offers.article)
  and exists (select from public.articulos a where a.id = sale_offers.article)
);

-- 20270203040000_stage18_favorite_prices.sql

-- Keep the existing visibility checks and return only prices already visible in the public catalogue.
do $patch$
declare
 definition text:=pg_get_functiondef('public.my_article_favorites()'::regprocedure);
 anchor text:=$key$'lifecycle',jsonb_build_object($key$;
begin
 if strpos(definition,anchor)=0 or strpos(definition,'v.allowed')=0 or strpos(definition,'f.user_id=auth.uid()')=0 then
  raise exception 'Revisar el contrato de favoritos';
 end if;
 execute replace(definition,anchor,$fields$
  'price',case when v.allowed then (
    select p.price from public.seo_public_articles p where p.id=a.id and p.availability='disponible'
  ) end,
  'lifecycle',jsonb_build_object($fields$);
end $patch$;


-- 20270203050000_stage18_offer_visibility.sql

-- Evaluate catalogue visibility once even when the planner estimates very few offers.
create or replace view public.current_sale_offers with (security_barrier=true) as
with candidates as materialized (
 select article,amount from public.sale_offers where not retired and due<=statement_timestamp()
), visible as materialized (
 select id from public.seo_public_articles where availability='disponible'
)
select c.article,c.amount from candidates c join visible v on v.id=c.article;

do $check$
declare cfg jsonb;
begin
 cfg:=public.home_article_page('{"offers":true,"sort":"price-asc"}',1)->'offerOptions';
 if cfg->'days' is distinct from '[0,7,14,30]'::jsonb or cfg->'rates' is distinct from '[5,10,15,20]'::jsonb
 or has_column_privilege('anon','public.sale_offers','due','select')
 or has_column_privilege('authenticated','public.sale_offers','due','select')
 or has_any_column_privilege('authenticated','public.sale_offers','update')
 or has_any_column_privilege('authenticated','public.sale_offers','insert')
 or has_function_privilege('anon','public.schedule_offer(uuid,numeric,integer,integer)','execute')
 or not has_function_privilege('authenticated','public.schedule_offer(uuid,numeric,integer,integer)','execute')
 or not exists(select from pg_trigger where tgrelid='public.articulos'::regclass and tgname='sale_offer_cycle' and tgenabled='O')
 then raise exception 'Verificar permisos y configuración de ofertas';end if;
end $check$;
notify pgrst,'reload schema';
commit;
select public.offer_settings() as ofertas,
 (select count(*) from pg_trigger where tgrelid='public.articulos'::regclass and tgname='sale_offer_cycle' and tgenabled='O') as disparadores,
 (select relrowsecurity from pg_class where oid='public.sale_offers'::regclass) as rls;
