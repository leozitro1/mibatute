-- Exercise the catalog at volume with existing marked test sellers, entirely in rollback.
begin;
do $$
begin
 if inet_server_addr() is not null or current_setting('stage11.local_fixture', true) is distinct from 'mibatute-docker-socket' then
   raise exception 'Usa el script de Docker local de la Etapa 11. Se rechaza toda conexión TCP.';
 end if;
end $$;
set local statement_timeout='160s';
select set_config('stage11.fixture_size', :'fixture_size', true);
do $$
declare
 target integer := current_setting('stage11.fixture_size')::integer;
 owners uuid[];
 uid uuid; article_id uuid; model jsonb; result jsonb;
 category text; subcategory text;
begin
 if target not in (2000,10000,50000) then raise exception 'Escala inválida'; end if;
 select array_agg(u.id order by u.email) into owners
 from auth.users u join public.seller_registrations s on s.user_id=u.id
 where u.raw_app_meta_data->>'local_fixture'='mibatute' and u.email in
  ('vendedor@example.com','comprador@example.com','cliente1@example.com','cliente2@example.com','cliente3@example.com','cliente4@example.com');
 if cardinality(owners)<2 or owners is null then raise exception 'Se requieren vendedores locales marcados'; end if;
 if exists(select 1 from public.articulos a where a.id in
  (select md5('mercaremate-stage11-rollback:'||n)::uuid from generate_series(1,target) n))
 then raise exception 'Hay una publicación con identificador reservado para la prueba'; end if;
 select c->>'key',sub->>'key' into category,subcategory
 from jsonb_array_elements(public.market_product_taxonomy()) c,
      jsonb_array_elements(c->'children') sub
 where c->>'key'='Hogar, muebles y decoración' and sub->>'key'='Muebles';
 if category is null then raise exception 'No se encontró la categoría de prueba';end if;
 update public.cupos set saldo=saldo+target where usuario_id=any(owners);
 for n in 1..target loop
   article_id := md5('mercaremate-stage11-rollback:'||n)::uuid;
   uid := owners[1+(n-1)%cardinality(owners)];
   perform set_config('request.jwt.claim.sub',uid::text,true);
   model := jsonb_build_object('title',case n%2 when 0 then 'Silla de oficina' else 'Mesa de madera' end||' Etapa once '||n,
      'description','Publicación sintética para el ensayo de catálogo con rollback.',
      'category',category,'subcategory',subcategory,
      'city',case n%4 when 2 then 'Medellín' when 3 then 'Barranquilla' else 'Bogotá' end,
      'locality',case n%4 when 2 then 'Laureles' when 3 then 'Riomar' when 1 then 'Suba' else 'Chapinero' end,
      'location_reference','Cerca del parque', 'size_class','mediano','estado_producto',5+n%6,
      'mode','venta','price',12000+n*100%560000,'inventory_added',1,'max_credit_cost',100,
      'imagenes',jsonb_build_array('http://127.0.0.1:5174/demo-furniture-sponsor.jpg'));
   result := public.publish_article_with_credit(model,article_id,true,n<=100);
   if result->>'success' is distinct from 'true' then raise exception 'Publicación %: %',n,result; end if;
 end loop;
 perform set_config('request.jwt.claim.sub','',true);
end $$;
select count(*) as total_catalogo,count(*) filter(where description=
 'Publicación sintética para el ensayo de catálogo con rollback.') as nuevas
 from public.articulos;
set local role anon;
create or replace function pg_temp.measure_catalog(filters jsonb) returns numeric language plpgsql as $$
declare measurements numeric[] := '{}'; started timestamptz; result jsonb;
begin
 for n in 1..5 loop
   started:=clock_timestamp();
   result:=public.home_article_page(filters,1);
   measurements:=array_append(measurements,1000*extract(epoch from clock_timestamp()-started));
 end loop;
 return (select round(percentile_cont(.5) within group (order by m)::numeric,2) from unnest(measurements) m);
end $$;
select pg_temp.measure_catalog('{"city":"Bogotá","featuredSeed":"etapa11"}') as bogota_ms,
 pg_temp.measure_catalog('{"city":"Todas las ciudades","search":"silla","featuredSeed":"etapa11"}') as silla_ms,
 pg_temp.measure_catalog('{"city":"Bogotá","locality":"Suba","category":"Hogar, muebles y decoración","kind":"destacado","featuredSeed":"etapa11"}') as filtro_ms;
rollback;
