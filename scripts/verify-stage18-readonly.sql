-- Mercaremate, etapa 18. Solo metadatos de PostgreSQL.
with funcs as (
 select p.oid, p.oid::regprocedure::text as signature, p.proname, pg_get_functiondef(p.oid) as ddl
 from pg_proc p where p.pronamespace='public'::regnamespace and p.prokind='f'
 and p.proname in ('home_article_page','market_private_article','publish_article_with_credit',
 'request_sale_purchase','resolve_purchase_request','email_prepare_digests','email_claim','queue_market_email',
 'my_article_favorites','staff_require','staff_permission','article_context','seo_article','seo_catalog_page',
 'market_catalog_visible','renew_sale_article','sale_inventory_manage','account_publications_paused')
), rel as (
 select oid,relname,relrowsecurity from pg_class where relnamespace='public'::regnamespace
 and relname in ('articulos','market_commercial_settings','email_outbox','email_controls','staff_audit',
 'staff_accounts','seo_public_articles','article_favorites','sale_offers','current_sale_offers','chats')
)
select jsonb_build_object(
 'funciones_firma_definer_anon_authenticated_service_huella',(select jsonb_agg(jsonb_build_array(signature,
 (select prosecdef from pg_proc where oid=f.oid),has_function_privilege('anon',oid,'execute'),
 has_function_privilege('authenticated',oid,'execute'),has_function_privilege('service_role',oid,'execute'),md5(ddl)) order by signature) from funcs f),
 'columnas',(select jsonb_object_agg(relname||'.'||attname,format_type(atttypid,atttypmod)) from rel r
 join pg_catalog.pg_attribute as attrs on attrs.attrelid=r.oid where not attrs.attisdropped and attrs.attnum>0
 and attname in ('id','owner_id','mode','status','estado','price','title','owner_name','is_featured','created_at',
 'publication_expires_at','inventory_cycle','inventory_available','inventory_reserved','offer_options',
 'image','availability','kind','event_key','state','purchase_context','enabled','events','daily_limit','user_id',
 'article_id','role','active','actor_id','action','reason','changes','purchase_request')),
 'contratos',(select jsonb_object_agg(signature,case proname
 when 'home_article_page' then strpos(ddl,'cross join effective_search s')>0 and strpos(ddl,'min_condition = 0')>0 and strpos(ddl,'market_reuse_impact()')>0
 when 'market_private_article' then strpos(ddl,'article_view_totals')>0
 when 'publish_article_with_credit' then strpos(ddl,'returning * '||chr(105)||'nto')>0 or strpos(ddl,'public.publish_article_with_credit(')>0
 when 'request_sale_purchase' then strpos(ddl,'if p_price is distinct from')>0 or strpos(ddl,'public.request_sale_purchase(')>0
 when 'resolve_purchase_request' then strpos(ddl,'if quoted is distinct from')>0
 when 'email_prepare_digests' then strpos(ddl,'foreach job_kind')>0
 when 'email_claim' then strpos(ddl,'select email '||chr(105)||'nto address')>0 and strpos(ddl,'item.purchase_context')>0 and strpos(ddl,'order by (kind in')>0
 when 'my_article_favorites' then strpos(ddl,'lifecycle')>0 and strpos(ddl,'v.allowed')>0
 else true end) from funcs),
 'vistas',(select jsonb_agg(jsonb_build_array(relname,md5(pg_get_viewdef(oid,true)))) from rel where relname in ('seo_public_articles','current_sale_offers')),
 'roles',(select jsonb_agg(jsonb_build_array(relname,rolname,relrowsecurity,has_any_column_privilege(u.oid,r.oid,'select'),
 has_any_column_privilege(u.oid,r.oid,'insert'),has_any_column_privilege(u.oid,r.oid,'update')) order by relname,rolname)
 from rel r cross join pg_roles u where rolname in ('authenticated','anon')),
 'rls',(select jsonb_agg(jsonb_build_array(tablename,policyname,cmd,roles,qual,with_check))
 from pg_policies where schemaname='public' and tablename in ('articulos','article_favorites','sale_offers','market_commercial_settings')),
 'triggers',(select jsonb_agg(jsonb_build_array(tgname,tgenabled,pg_get_triggerdef(t.oid)) order by tgname)
 from pg_trigger t join rel r on r.oid=t.tgrelid where not tgisinternal and tgname ~ '(inventory|publication|price|offer|email|market_article)')
) as etapa18;
