-- Ejecutar en SQL Editor. Compartir solo estas salidas de esquema.
-- Una sola consulta devuelve un único resultado, sin las sentencias migradas.
with historial as (
select coalesce(array_agg((xpath('/row/version/text()',r))[1]::text order by r::text),'{}') as versiones
from unnest(xpath('/table/row',case
 when to_regclass('supabase_migrations.schema_migrations') is not null
 then query_to_xml('select version from supabase_migrations.schema_migrations',false,false,'')
 else '<table/>'::xml end)) r
), wanted(signature) as (values
 ('public.home_article_page(jsonb,integer)'), ('public.market_article_readable(uuid)'),
 ('public.market_catalog_visible(uuid)'), ('public.account_publications_paused(uuid)'),
 ('seller_transition.offer_paused(text,uuid)'), ('public.has_open_purchase(uuid)'),
 ('public.seo_article(uuid)'), ('public.seo_landing(text)'), ('public.seo_landings()'),
 ('public.seo_sitemap(integer)'), ('public.request_sale_purchase(uuid,integer,numeric)'),
 ('public.sale_slot_counts(uuid,uuid)'), ('public.sale_inventory_manage(uuid,text,integer,boolean,integer,integer)'),
 ('public.canonical_article_faq(jsonb)'), ('public.capture_market_email()'),
 ('public.capture_credit_email()'), ('public.staff_action(text,uuid,text,text,jsonb)')
), funciones as (
select signature,p.oid is not null as existe,pg_get_function_result(p.oid) as resultado,
 p.prosecdef as definer,p.provolatile as volatilidad,
 has_function_privilege('anon',p.oid,'execute') as anon,
 has_function_privilege('authenticated',p.oid,'execute') as authenticated,
 md5(pg_get_functiondef(p.oid)) as huella,
 case when signature in ('public.home_article_page(jsonb,integer)','public.market_article_readable(uuid)',
   'public.market_catalog_visible(uuid)','public.has_open_purchase(uuid)',
   'public.account_publications_paused(uuid)','seller_transition.offer_paused(text,uuid)',
   'public.seo_article(uuid)','public.seo_landing(text)','public.seo_landings()','public.seo_sitemap(integer)') and
   pg_get_functiondef(p.oid) !~* '(https?://|password|secret|token|apikey|authorization|@)'
 then pg_get_functiondef(p.oid) end as definicion_catalogo
from wanted left join pg_proc p on p.oid=to_regprocedure(signature)
), vistas as (
select c.relname,c.reloptions,has_table_privilege('anon',c.oid,'select') as anon,
 has_table_privilege('authenticated',c.oid,'select') as authenticated,
 md5(pg_get_viewdef(c.oid)) as huella,
 case when pg_get_viewdef(c.oid) !~* '(https?://|password|secret|token|apikey|authorization|@)'
 then pg_get_viewdef(c.oid) end as definicion
from pg_class c where c.oid in (to_regclass('public.seo_public_articles'),to_regclass('public.catalog_public_ids'))
), politicas as (
select policyname,permissive,roles,cmd,qual,with_check
from pg_policies where schemaname='public' and tablename='articulos'
and coalesce(qual,'')||coalesce(with_check,'') !~* '(https?://|password|secret|token|apikey|authorization|@)'
), estado_cambios as (
 select
   strpos(h.body,'when anchors[1] is not null then public.catalog_search_prefix')>0 as catalogo_18,
   strpos(h.body,'or a.is_featured is true or lower(trim(a.mode))')>0 as catalogo_19,
   strpos(v.body,'jsonb_each_text(to_jsonb(a.*))')>0 as vista_moderacion_anterior,
   exists (select 1 from pg_proc p where p.oid in (
     to_regprocedure('public.capture_market_email()'),to_regprocedure('public.capture_credit_email()'),
     to_regprocedure('public.staff_action(text,uuid,text,text,jsonb)')
   ) and pg_get_functiondef(p.oid) ~ 'MiBatute|hola@mibatute[.]com') as avisos_marca_anterior
 from (select coalesce(pg_get_functiondef(to_regprocedure('public.home_article_page(jsonb,integer)')),'') body) h,
      (select coalesce(pg_get_viewdef(to_regclass('public.seo_public_articles')),'') body) v
), compatibilidad as (
select strpos(coalesce(pg_get_viewdef(to_regclass('public.seo_public_articles')),''),'NOT account_publications_paused(owner_id)')>0 as ancla_vista_previa,
 to_regclass('public.catalog_public_ids') is not null as proyeccion_instalada,
 strpos(coalesce(pg_get_functiondef(to_regprocedure('public.home_article_page(jsonb,integer)')),''),
   'join visible_sellers v using(seller,mode)')>0 as ancla_catalogo_previa,
 not exists(select 1 from pg_policies where schemaname='public' and tablename='articulos'
   and cmd in ('SELECT','ALL') and permissive='RESTRICTIVE') as sin_politicas_restrictivas_select,
 exists(select 1 from pg_policies where schemaname='public' and tablename='articulos' and policyname='Articulos visibles'
   and qual='market_article_readable(id)') as politica_previa
)
select jsonb_build_object(
 'historial_disponible',to_regclass('supabase_migrations.schema_migrations') is not null,
 'versiones',(select versiones from historial),
 'funciones',(select coalesce(jsonb_agg(f order by signature),'[]'::jsonb) from funciones f),
 'vistas',(select coalesce(jsonb_agg(v order by relname),'[]'::jsonb) from vistas v),
 'politicas',(select coalesce(jsonb_agg(p order by policyname),'[]'::jsonb) from politicas p),
 'compatibilidad',(select to_jsonb(c) from compatibilidad c),
 'estado_cambios',(select to_jsonb(e) from estado_cambios e)
) as diagnostico;

-- Para un resultado corto, sustituye el SELECT final por: SELECT * FROM estado_cambios;
