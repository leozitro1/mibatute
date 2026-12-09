-- Run with psql against the local fixtures. Emit a deterministic snapshot.
begin;
create function pg_temp.catalog_snapshot() returns setof jsonb language plpgsql as $$
declare
 fixture constant text := 'mercaremate-stage11-local';
 actor text;
 uid uuid;
 item record;
 result jsonb;
 owned constant uuid := md5(fixture||':seller:1')::uuid;
 probe constant uuid := md5(fixture||':article:201')::uuid;
begin
 if inet_server_addr() is not null or not exists (
   select 1 from public.legal_releases where enabled and documents->>'fixture'=fixture
 ) then raise exception 'Se requieren los datos ficticios de Supabase local.'; end if;

 foreach actor in array array['anon','seller','buyer','other'] loop
   uid := case actor when 'seller' then owned when 'buyer' then md5(fixture||':buyer:1')::uuid
     when 'other' then md5(fixture||':buyer:350')::uuid end;
   perform set_config('request.jwt.claim.sub',coalesce(uid::text,''),true);
   perform set_config('role',case when actor='anon' then 'anon' else 'authenticated' end,true);

   for item in select * from (values
     ('bogota','{"city":"Bogotá","featuredSeed":"comparacion"}'::jsonb,1),
     ('featured','{"city":"Todas las ciudades","kind":"destacado"}',1),
     ('bicycle','{"city":"Medellín","category":"Ciclismo","search":"bicicleta"}',1),
     ('typo','{"city":"Todas las ciudades","search":"bisicleta"}',1),
     ('category','{"city":"Todas las ciudades","category":"Libros y educación","subcategory":"Literatura","minCondition":7}',1),
     ('locality','{"city":"Bogotá","locality":"Suba","kind":"venta","sort":"price-asc","minPrice":10000,"maxPrice":100000}',2),
     ('price','{"city":"Bogotá","sort":"price-desc","desktopPageSize":18}',3),
     ('mobile','{"city":"Barranquilla","layout":"mobile","mobilePageRows":10,"mobileUniformGrid":true,"sort":"newest"}',2),
     ('reserved','{"city":"Todas las ciudades","onlyActive":false,"sort":"oldest","desktopPageSize":18}',1),
     ('verified','{"city":"Todas las ciudades","onlyVerified":true,"hideOwn":true}',1),
     ('donation','{"city":"Todas las ciudades","kind":"donacion"}',1),
     ('empty','{"city":"Medellín","search":"resultadoimposiblexyz"}',999),
     ('owner',jsonb_build_object('sellerId',owned,'hideOwn',true),1)
   ) cases(label,filters,page) loop
     result:=public.home_article_page(item.filters,item.page);
     if result - array['reuseImpact','sellerId','total','page','pageCount','ids','openPurchaseIds','featuredIds']
       <> '{}'::jsonb then raise exception 'La proyección masiva cambió.'; end if;
     return next jsonb_build_object('actor',actor,'case',item.label,'result',result);
   end loop;

   return next jsonb_build_object('actor',actor,'case','RLS','result',
     (select jsonb_agg(id order by id) from public.articulos));
   return next jsonb_build_object('actor',actor,'case','direct','result',public.seo_article(probe));
   perform set_config('role','none',true);
 end loop;
 perform set_config('request.jwt.claim.sub','',true);
 return next jsonb_build_object('case','SEO','result',jsonb_build_array(public.seo_sitemap(0),
   public.seo_sitemap(1), public.seo_landing('/ciudad/bogota'), public.seo_landing('/categoria/ciclismo')));
 return next jsonb_build_object('case','privileges','result',jsonb_build_array(
   has_table_privilege('anon','public.seo_public_articles','select'),
   has_table_privilege('authenticated','public.seo_public_articles','select'),
   has_function_privilege('anon','public.home_article_page(jsonb,integer)','execute'),
   (select prosecdef from pg_proc where oid='public.home_article_page(jsonb,integer)'::regprocedure),
   (select md5(string_agg(polname || coalesce(pg_get_expr(polqual,polrelid),''), ',' order by polname))
     from pg_policy where polrelid='public.articulos'::regclass)));
end;
$$;
select * from pg_temp.catalog_snapshot();
rollback;
