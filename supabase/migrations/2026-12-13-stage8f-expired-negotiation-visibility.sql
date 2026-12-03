begin;

-- Public projection of an accepted negotiation, without participant or chat data.
create function public.has_open_purchase(p_article uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select exists (
  select 1 from public.articulos a
  join public.sale_reservations r on r.articulo_id=a.id and r.inventory_cycle=a.inventory_cycle
  join public.chats c on c.id=r.chat_id
  where a.id=p_article and a.mode='venta' and a.inventory_reserved>0
   and a.status in ('disponible','available','reservado','reserved','vencido')
   and coalesce(nullif(a.estado,''),a.status) in ('disponible','available','reservado','reserved','vencido')
   and not a.catalog_review
   and not exists (
    select 1 from jsonb_each_text(to_jsonb(a)) flag
    where flag.key in ('review_status','approval_status','moderation_status','revision_status')
     and lower(btrim(coalesce(flag.value,''))) not in ('','approved','aprobado','none'))
   and not public.account_publications_paused(a.owner_id)
   and not seller_transition.offer_paused(a.mode,a.owner_id)
   and not exists(select 1 from public.sale_dispute_holds h where h.articulo_id=a.id)
   and exists(select 1 from public.market_cities m where m.name=a.city and m.active)
   and r.committed and r.ended_at is null and c.status='open'
   and c.purchase_request->>'outcome'='accepted'
 )
$$;
revoke all on function public.has_open_purchase(uuid) from public;
grant execute on function public.has_open_purchase(uuid) to anon,authenticated;

do $$
declare
 d text;
 expiry text := 'coalesce(a.publication_expires_at,a.created_at+interval ''1440 hours'')<=now()';
 open_reserved text := '(public.has_open_purchase(a.id) and ('||expiry||' or a.inventory_available=0 or a.status=''vencido'' or a.estado=''vencido''))';
 home_expiry text := 'public.publication_activity_anchor(a.created_at,a.publication_expires_at) > now() - interval ''1440 hours''';
 old_home text;
begin
 d:=pg_get_viewdef('public.seo_public_articles'::regclass);
 -- Inject ahead of the existing reserved branch, which also covers legacy stock.
 if strpos(d,'WHEN ((mode = ''venta''::text) AND (status = ''disponible''::text)')=0 then
  raise exception 'Cambió la proyección de reservas SEO.';
 end if;
 d:=replace(d,'WHEN ((mode = ''venta''::text) AND (status = ''disponible''::text)',
  'WHEN '||open_reserved||' THEN ''reservada''::text WHEN ((mode = ''venta''::text) AND (status = ''disponible''::text)');
 execute 'create or replace view public.seo_public_articles as '||d;

 d:=pg_get_functiondef('public.home_article_page(jsonb,integer)'::regprocedure);
 old_home:='(a.mode<>''venta'' or a.inventory_available>0 or a.inventory_reserved>0) and '||home_expiry;
 if strpos(d,old_home)=0 then raise exception 'Cambió el filtro de vigencia del catálogo.';end if;
 d:=replace(d,old_home,'(('||old_home||') or purchase.reserved)');
 d:=replace(d,'cross join lateral (select public.catalog_search_normalize',
  'cross join lateral (select '||open_reserved||' as reserved) purchase cross join lateral (select public.catalog_search_normalize');
 d:=replace(d,'select a.id, a.created_at, a.is_featured,',
  'select a.id, a.created_at, a.is_featured and not purchase.reserved as is_featured,');
 d:=replace(d,'case lower(trim(coalesce(nullif(a.estado,',
  'case when purchase.reserved then ''disponible'' else case lower(trim(coalesce(nullif(a.estado,');
 d:=replace(d,'end as state,','end end as state,');
 d:=replace(d,$old$'featuredIds', coalesce($old$,$new$'openPurchaseIds', coalesce((
      select jsonb_agg(visible.id) from (select id from page_ids union select id from featured_ids) visible
      where public.has_open_purchase(visible.id)
    ), '[]'::jsonb), 'featuredIds', coalesce($new$);
 execute d;

 d:=pg_get_functiondef('public.my_article_favorites()'::regprocedure);
 d:=replace(d,'when a.mode=''venta'' and a.status=''disponible'' and a.inventory_available=0',
  'when '||open_reserved||' then ''reservado'' when a.mode=''venta'' and a.status=''disponible'' and a.inventory_available=0');
 d:=replace(d,'''updated_at'',a.updated_at))',
  '''updated_at'',a.updated_at,''has_open_purchase'',v.allowed and public.has_open_purchase(a.id)))');
 execute d;

 d:=pg_get_functiondef('public.market_private_article(uuid)'::regprocedure);
 d:=replace(d,'''owner_public'',','''has_open_purchase'',public.has_open_purchase(a.id),''owner_public'',');
 execute d;
end $$;

do $$
declare d text;
 old_filter text := $filter$and coalesce(a.estado,a.status) in ('disponible','available')
   and (a.mode<>'venta' or a.inventory_available>0)
   and coalesce(a.publication_expires_at,a.created_at+interval '60 days')>now()$filter$;
begin
 d:=pg_get_functiondef('public.catalog_search_suggestions(text,text)'::regprocedure);
 if strpos(d,old_filter)=0 then raise exception 'Cambió la vigencia de sugerencias.';end if;
 execute replace(d,old_filter,'and (('||substr(old_filter,5)||') or public.has_open_purchase(a.id))');

 d:=pg_get_functiondef('public.request_sale_purchase(uuid,integer,numeric)'::regprocedure);
 execute replace(d,$old$coalesce(a.publication_expires_at,a.created_at+interval '60 days')<=now()$old$,
  $new$coalesce(a.publication_expires_at,a.created_at+interval '60 days')<=clock_timestamp()$new$);
end $$;

alter table public.sale_welcome_entitlements
 add column purchase_requests_at timestamptz[] not null default '{}'::timestamptz[];

do $$
declare d text;
 old_limit text := $old$ if c.id is null and (select count(*) from public.chats where buyer_id=uid and direct_sale and created_at>now()-interval '1 hour')>=15 then
  raise exception 'Alcanzaste el límite temporal de nuevos contactos.';
 end if;$old$;
begin
 d:=pg_get_functiondef('public.request_sale_purchase(uuid,integer,numeric)'::regprocedure);
 if strpos(d,old_limit)=0 then raise exception 'Cambió el límite de solicitudes.';end if;
 d:=replace(d,'c public.chats%rowtype;', 'c public.chats%rowtype; request_times timestamptz[]; requested_at timestamptz;');
 execute replace(d,old_limit,$new$
 -- The per-buyer advisory lock also serializes new attempts across listings.
 requested_at:=clock_timestamp();
 select purchase_requests_at into strict request_times
 from public.sale_welcome_entitlements where owner_id=uid for update;
 request_times:=array(select t from unnest(request_times) t where t>requested_at-interval '1 hour');
 if cardinality(request_times)>=15 then
  raise exception 'Alcanzaste el límite de 15 solicitudes de compra por hora.';
 end if;
 update public.sale_welcome_entitlements
 set purchase_requests_at=array_append(request_times,requested_at) where owner_id=uid;$new$);
end $$;

-- Unused welcome entitlements and their rolling purchase quota belong to the
-- account and already cascade on deletion. Preserve consumed entitlements.
do $$
declare d text;
begin
 d:=pg_get_functiondef('public.account_erasure_blockers(uuid,uuid)'::regprocedure);
 if strpos(d,'return blockers;')=0 then raise exception 'Cambió la verificación de supresión.';end if;
 execute replace(d,'return blockers;',$new$
  if not exists(select 1 from public.sale_welcome_entitlements where owner_id=p_user and used>0) then
    blockers:=array_remove(blockers,'sale_welcome_entitlements');
  end if;
  return blockers;$new$);
end $$;

notify pgrst,'reload schema';
commit;
