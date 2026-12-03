-- Synthetic catalogue in a transaction. No rows or configuration changes persist.
\set ON_ERROR_STOP on
begin;
set local client_min_messages=warning;
alter table public.articulos disable trigger user;
insert into public.market_cities(name,active) values('Mercaremate pruebas de búsqueda',true),('Mercaremate rendimiento',true);
create temporary table search_fixture_owner as
 select id from public.usuarios where not public.account_publications_paused(id)
 and not seller_transition.offer_paused('venta',id)
 order by public.account_is_verified(id) desc,id limit 1;
insert into public.articulos(id,owner_id,title,seo_slug,category,subcategory,mode,price,city,locality,estado_producto,status,estado,
 description,catalog_attributes,is_featured,inventory_cycle,inventory_limit,inventory_added,inventory_available,inventory_reserved,inventory_sold,inventory_withdrawn)
select ('50000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,o.id,title,public.seo_slug(title),category,subcategory,mode,price,
 'Mercaremate pruebas de búsqueda',locality,condition,state,state,description,attrs::jsonb,featured,
 case when mode='venta' then 1 end,case when mode='venta' then 5 end,case when mode='venta' then 1 end,
 case when mode='venta' then available end,case when mode='venta' then 0 end,case when mode='venta' then 1-available end,case when mode='venta' then 0 end
from search_fixture_owner o cross join (values
 (1,'iPhone 15 Pro Max','Celulares y telefonía','Celulares','venta',3000000,'Centro',10,'disponible','Teléfono original.','{"marca":"Apple","modelo":"iPhone 15 Pro Max"}',false,1),
 (2,'Funda iPhone 15 Pro Max','Celulares y telefonía','Accesorios de telefonía','venta',30000,'Centro',9,'disponible','Funda protectora.','{}',false,1),
 (3,'Xbox Series S','Videojuegos y consolas','Consolas','venta',900000,'Centro',8,'disponible','Consola.','{}',false,1),
 (4,'Control Xbox Series S','Videojuegos y consolas','Controles y periféricos de consolas','venta',100000,'Centro',7,'disponible','Control inalámbrico.','{}',true,1),
 (5,'Impresora Epson','Computadores y accesorios','Impresoras y escáneres','venta',500000,'Centro',8,'disponible','Impresora.','{}',false,1),
 (6,'Tinta Epson para impresora','Oficina y papelería','Insumos de impresión','venta',50000,'Norte',10,'disponible','Tinta original.','{}',false,1),
 (7,'Taladro Bosch económico','Herramientas','Herramientas eléctricas','venta',95000,'Centro',7,'disponible','Taladro.','{}',false,1),
 (8,'Taladro Bosch profesional','Herramientas','Herramientas eléctricas','venta',300000,'Centro',10,'disponible','Taladro.','{}',true,1),
 (9,'Nevera pequeña','Electrodomésticos','Neveras y congeladores','venta',800000,'Centro',7,'disponible','Nevera.','{}',true,1),
 (10,'Audífonos Samsung','Electrónica, audio y video','Audífonos','venta',65000,'Centro',8,'disponible','Con cable.','{"marca":"Samsung","modelo":"Galaxy"}',false,1),
 (11,'PlayStation 5','Videojuegos y consolas','Consolas','venta',1800000,'Centro',9,'disponible','Consola.','{}',false,1),
 (12,'Xbox Series X','Videojuegos y consolas','Consolas','venta',1600000,'Norte',9,'disponible','Consola.','{}',false,1),
 (13,'Taladro Bosch para donar','Herramientas','Herramientas eléctricas','donacion',0,'Centro',8,'disponible','Taladro.','{}',false,0),
 (14,'Taladro Bosch agotado','Herramientas','Herramientas eléctricas','venta',120000,'Centro',9,'disponible','Taladro.','{}',true,0),
 (15,'Taladro Bosch pausado','Herramientas','Herramientas eléctricas','venta',120000,'Centro',9,'pausado','Taladro.','{}',true,1),
 (16,'Refrigerador pequeño','Electrodomésticos','Neveras y congeladores','venta',700000,'Centro',7,'disponible','Equipo doméstico.','{}',false,1),
 (17,'Laptop delgada','Computadores y accesorios','Portátiles','venta',1500000,'Centro',9,'disponible','Equipo ligero.','{}',false,1)
) f(n,title,category,subcategory,mode,price,locality,condition,state,description,attrs,featured,available);

do $$
declare item record; result jsonb; base jsonb:='{"city":"Mercaremate pruebas de búsqueda"}'; verified boolean;
begin
 for item in select * from (values
  ('iPhone 15 Pro Max',1),('Funda iPhone 15',2),('Xbox Series S',3),
  ('Control Xbox',4),('Impresora Epson',5),('Tinta Epson',6),('Taladro Bosch',8),
  ('audifonos',10),('audífono Samsung',10),('Samsumg',10),('audifonos Samsumg',10),
  ('PS5',11),('Playstation5',11),('XBOX  SeriesX!',12),('portátil',17)
 ) q(term,expected) loop
  result:=public.home_article_page(base||jsonb_build_object('search',item.term),1);
  if result->'ids'->>0 is distinct from ('50000000-0000-4000-8000-'||lpad(item.expected::text,12,'0')) then
   raise exception 'Resultado imprevisto para %: %',item.term,result->'ids';
  end if;
  raise notice '% → %',item.term,result->'ids'->>0;
 end loop;
 result:=public.home_article_page(base||'{"search":"Taladro Bosch","minPrice":"90000","maxPrice":"350000","sort":"price-asc"}',1);
 if result->>'total'<>'3' or result->'ids'->>0 not like '%000008' or result->'ids'->>1 not like '%000007'
   or jsonb_array_length(result->'featuredIds')<>1 then raise exception 'Filtros de precio, donación, orden o destacados: %',result;end if;
 result:=public.home_article_page(base||'{"sort":"price-asc","kind":"venta"}',1);
 if result->'ids'->>0 not like '%000004' or result->'ids'->>1 not like '%000008' or result->'ids'->>3 not like '%000002' then
  raise exception 'Menor precio no respetó los grupos destacados y normales';
 end if;
 result:=public.home_article_page(base||'{"sort":"price-desc","kind":"venta"}',1);
 if result->'ids'->>0 not like '%000009' or result->'ids'->>1 not like '%000008' or result->'ids'->>3 not like '%000001' then
  raise exception 'Mayor precio no respetó los grupos destacados y normales';
 end if;
 result:=public.home_article_page(base||'{"search":"Taladro Bosch","kind":"venta","category":"Herramientas","subcategory":"Herramientas eléctricas","locality":"Centro","minCondition":8,"sort":"price-desc"}',1);
 if result->>'total'<>'1' or result->'ids'->>0 not like '%000008' then raise exception 'Fallaron los filtros combinados';end if;
 result:=public.home_article_page(base||'{"search":"Taladro Bosch","kind":"donacion","minPrice":"9000000"}',1);
 if result->>'total'<>'1' then raise exception 'El precio filtró la donación';end if;
 select public.account_is_verified(id) into verified from search_fixture_owner;
 result:=public.home_article_page(base||'{"onlyVerified":true}',1);
 if (result->>'total')::int<> (case when verified then 15 else 0 end) then raise exception 'Falló vendedor verificado: %',result;end if;
 result:=public.home_article_page(base||'{"search":"xilofono marciano"}',1);
 if result->>'total'<>'0' then raise exception 'Coincidencias irrelevantes';end if;
 if not exists(select 1 from public.catalog_search_suggestions('iPh','Mercaremate pruebas de búsqueda') s where s='iPhone 15 Pro Max')
 or not exists(select 1 from public.catalog_search_suggestions('impres','Mercaremate pruebas de búsqueda') s where s='Impresoras y escáneres')
 then raise exception 'Falló el autocompletado'; end if;
 begin
  perform public.home_article_page(base||'{"minPrice":"-1"}',1);
  raise exception 'Se admitió precio inválido';
 exception when invalid_parameter_value then null;end;
 if (public.home_article_page(base||'{"desktopPageSize":9}',1)->'ids') @> (public.home_article_page(base||'{"desktopPageSize":9}',2)->'ids') then
  raise exception 'La segunda página repitió los resultados';end if;
end
$$;

set local role anon;
do $$
declare result jsonb;
begin
 result:=public.home_article_page('{"city":"Mercaremate pruebas de búsqueda","search":"PS5","layout":"mobile","mobileUniformGrid":true}',1);
 if result->>'total'<>'1' then raise exception 'La búsqueda pública móvil no respetó los resultados: %',result;end if;
 if has_function_privilege('anon','public.staff_save_catalog_search_synonym(uuid,text[],boolean)','EXECUTE') then
  raise exception 'Permiso público de escritura de sinónimos';
 end if;
end
$$;
reset role;

do $$
declare master uuid; session_id uuid:=gen_random_uuid(); group_id uuid;
 filters jsonb:='{"city":"Mercaremate pruebas de búsqueda","search":"Perforadora Bosch"}';
begin
 select u.id into strict master from auth.users u join public.staff_accounts a on a.user_id=u.id
 where a.role='master' and a.active and u.raw_app_meta_data->>'local_fixture'='mibatute-master';
 insert into auth.sessions(id,user_id) values(session_id,master);
 insert into auth.mfa_factors(id,user_id,factor_type,status,secret,created_at,updated_at)
 values(gen_random_uuid(),master,'totp','verified','local-fixture',now(),now());
 insert into public.staff_sessions(session_id,user_id) values(session_id,master);
 perform set_config('request.jwt.claim.sub',master::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',master,'aal','aal2','session_id',session_id)::text,true);
 group_id:=public.staff_save_catalog_search_synonym(null,array['Taladro','Perforadora'],true);
 if (public.home_article_page(filters,1)->>'total')::int<>3 then raise exception 'El sinónimo nuevo no aplicó';end if;
 perform public.staff_save_catalog_search_synonym(group_id,array['Taladro','Broquero'],true);
 if (public.home_article_page(filters,1)->>'total')::int<>0 then raise exception 'Se aplicó un sinónimo reemplazado';end if;
 perform public.staff_save_catalog_search_synonym(group_id,array['Taladro','Broquero'],false);
 if (public.home_article_page(filters||'{"search":"Broquero Bosch"}',1)->>'total')::int<>0 then
  raise exception 'Se aplicó un sinónimo inactivo';
 end if;
 if not exists(select 1 from public.staff_audit where actor_id=master and action='catalog.search_synonyms') then
  raise exception 'No quedó auditoría de sinónimos';end if;
 perform set_config('request.jwt.claim.sub','',true);
 perform set_config('request.jwt.claims','{}',true);
end
$$;

create temporary table benchmark_results (catalogue_size int, scenario text, average_ms numeric);
do $$
declare previous int:=0; n int; term text; started timestamptz; query jsonb;
begin
 for n in select unnest(array[1000,10000]) loop
  insert into public.articulos(owner_id,title,seo_slug,category,subcategory,mode,price,city,locality,estado_producto,status,estado,
   inventory_cycle,inventory_limit,inventory_added,inventory_available,inventory_reserved,inventory_sold,inventory_withdrawn)
  select o.id,fixture.title,public.seo_slug(fixture.title),
   'Herramientas','Herramientas eléctricas','venta',10000+i*10,'Mercaremate rendimiento','Centro',8,'disponible','disponible',
   1,5,1,1,0,0,0
  from generate_series(previous+1,n) i cross join search_fixture_owner o
  cross join lateral (select (case when i%20=0 then 'Taladro Bosch serie ' else 'Caja organizadora serie ' end)||i as title) fixture;
  previous:=n;
  analyze public.articulos;
  foreach term in array array['','Taladro Bosch','Taladro Boshc'] loop
   query:=jsonb_build_object('city','Mercaremate rendimiento','search',term,'desktopPageSize',18);
   perform public.home_article_page(query,1);
   started:=clock_timestamp();
   for i in 1..5 loop perform public.home_article_page(query,1);end loop;
   insert into benchmark_results values(n,coalesce(nullif(term,''),'Catálogo sin término'),round((extract(epoch from clock_timestamp()-started)*200)::numeric,2));
  end loop;
 end loop;
end
$$;
select * from benchmark_results order by catalogue_size,scenario;
rollback;
