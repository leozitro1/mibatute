begin;
do $$
begin
 if inet_server_addr() is not null or current_setting('stage11.local_fixture', true) is distinct from 'mibatute-docker-socket' then
   raise exception 'Usa el script de Docker local de la Etapa 11. Se rechaza toda conexión TCP.';
 end if;
end $$;
select set_config('stage11.fixture_size', :'fixture_size', true);
do $$
declare
 target integer := current_setting('stage11.fixture_size')::integer;
 sellers integer := greatest(150,ceil(target/16.0)::integer);
 fixture constant text := 'mercaremate-stage11-local';
 legal_version constant text := '2026-11-11.2';
 house_photo constant text := 'http://127.0.0.1:5174/demo-furniture-sponsor.jpg';
 password_hash text := extensions.crypt('Mercaremate-stage11-local-2026',extensions.gen_salt('bf'));
 categories text[] := array['Hogar, muebles y decoración','Libros y educación','Ciclismo','Videojuegos y consolas'];
 subcategories text[] := array['Muebles','Literatura','Bicicletas convencionales','Controles y periféricos de consolas'];
 titles text[] := array['Silla de oficina','Libros de historia','Bicicleta urbana','Control de Xbox'];
 cities text[] := array['Bogotá','Bogotá','Medellín','Barranquilla'];
 areas text[] := array['Chapinero','Suba','Laureles','Riomar'];
 uid uuid; article_id uuid; fixture_buyer uuid; chat_id uuid; request_id uuid;
 reservation_id uuid; category_index integer; city_index integer;
 mode text; result jsonb; model jsonb; price integer;
begin
 if target not in (2000,10000,50000) then raise exception 'Escala inválida'; end if;
 perform pg_advisory_xact_lock(hashtextextended(fixture,0));
 if not exists(select 1 from public.legal_releases r where r.version=legal_version and r.enabled and r.documents->>'fixture'=fixture)
 then raise exception 'Se requiere la versión ficticia de Etapa 11 en Supabase local'; end if;
 create temporary table stage11_people(id uuid primary key, email text unique, n integer, seller boolean) on commit drop;
 insert into stage11_people
 select md5(fixture||':seller:'||n)::uuid,'stage11-seller-'||n||'@example.test',n,true from generate_series(1,sellers) n
 union all
 select md5(fixture||':buyer:'||n)::uuid,'stage11-buyer-'||n||'@example.test',n,false from generate_series(1,350) n;
 if exists(select 1 from auth.users u join stage11_people p on u.id=p.id or u.email=p.email
    where u.raw_app_meta_data->>'local_fixture' is distinct from fixture or u.id<>p.id or u.email<>p.email)
 then raise exception 'Colisión con una cuenta ajena a la prueba'; end if;
 if exists(select 1 from public.articulos a left join auth.users u on u.id=a.owner_id
    where a.id in (select md5(fixture||':article:'||n)::uuid from generate_series(1,target) n)
    and u.raw_app_meta_data->>'local_fixture' is distinct from fixture)
 then raise exception 'Colisión con una publicación ajena a la prueba'; end if;

 insert into auth.users(id,instance_id,aud,role,email,encrypted_password,email_confirmed_at,created_at,updated_at,
    confirmation_token,recovery_token,email_change,email_change_token_new,email_change_token_current,
    raw_app_meta_data,raw_user_meta_data)
 select person.id,'00000000-0000-0000-0000-000000000000','authenticated','authenticated',
    person.email,password_hash,now(),now(),now(),'','','','','',
    jsonb_build_object('provider','email','providers',jsonb_build_array('email'),'local_fixture',fixture),
    jsonb_build_object('nombre','Etapa 11 Persona '||person.n,'ciudad','Bogotá','localidad','Chapinero',
      'movil',lpad((person.n+case when person.seller then 0 else 10000 end)::text,10,'0'),'legal_acceptance',jsonb_build_object('adult_confirmed',true,
      'terms_accepted',true,'privacy_accepted',true,'terms_version',legal_version,'privacy_version',legal_version))
 from stage11_people person on conflict(id) do nothing;
 insert into auth.identities(id,user_id,provider_id,provider,identity_data,created_at,updated_at)
 select gen_random_uuid(),u.id,u.id::text,'email',jsonb_build_object('sub',u.id,'email',u.email,'email_verified',true),now(),now()
 from auth.users u where u.raw_app_meta_data->>'local_fixture'=fixture on conflict(provider_id,provider) do nothing;
 insert into public.seller_registrations(user_id,legal_name,document_type,document_number,notification_address,phone,consent_version)
 select id,'Vendedor ficticio Etapa 11 '||n,'CC','E11-'||n,
    'Dirección ficticia de laboratorio',lpad(n::text,10,'0'),'seller-2026-11-10.1'
 from stage11_people where seller on conflict(user_id) do nothing;

 -- Supply synthetic test credit only for accounts created for this dataset.
 insert into public.cupos(usuario_id,saldo)
 select id,100 from stage11_people where seller
 on conflict(usuario_id) do update set saldo=greatest(public.cupos.saldo,excluded.saldo)
   where not exists(select 1 from public.articulos a where a.owner_id=excluded.usuario_id);

 for n in 1..target loop
   article_id := md5(fixture||':article:'||n)::uuid;
   if exists(select 1 from public.articulos where id=article_id) then continue; end if;
   uid := md5(fixture||':seller:'||(1+(n-1)%sellers))::uuid;
   if (select count(*) from public.articulos a where a.owner_id=uid) >= 18 then
     select p.id into strict uid from stage11_people p where p.seller
      and (select count(*) from public.articulos a where a.owner_id=p.id)<18
      order by p.n limit 1;
   end if;
   category_index := 1+(n-1)%4;
   city_index := 1+((n-1)/4)%4;
   mode := case when n<=100 then 'donacion' else 'venta' end;
   price := case when mode='donacion' then 0 else 12000+n*100%560000 end;
   perform set_config('request.jwt.claim.sub',uid::text,true);
   model := jsonb_build_object('title',titles[category_index]||' · Prueba etapa once '||n,
      'description','Artículo ficticio de catálogo para pruebas locales de rendimiento.',
      'category',categories[category_index],'subcategory',subcategories[category_index],
      'city',cities[city_index],'locality',areas[city_index],'location_reference','Cerca del parque principal',
      'size_class','mediano','estado_producto',5+n%6,'mode',mode,'price',price,
      'inventory_added',1,'max_credit_cost',100,'imagenes',jsonb_build_array(house_photo));
   if n<=1500 then
     model := model||jsonb_build_object('faq',jsonb_build_array(
       jsonb_build_object('question','¿En qué estado está?','answer','Está en buen estado y listo para usar.'),
       jsonb_build_object('question','¿Está disponible?','answer','Todavía está disponible en el catálogo.')));
   end if;
   result := public.publish_article_with_credit(model,article_id,true,n between 101 and 200);
   if result->>'success' is distinct from 'true' then raise exception 'Falló publicación %: %',n,result; end if;
 end loop;

 -- Spread saves across the buyers, within the existing favorites limit.
 for n in 1..350 loop
   fixture_buyer := md5(fixture||':buyer:'||n)::uuid;
   perform set_config('request.jwt.claim.sub',fixture_buyer::text,true);
   perform public.merge_article_favorites(array(select md5(fixture||':article:'||(100+((n-1)*6+k)%1900))::uuid
       from generate_series(1,case when n<=250 then 6 else 5 end) k));
 end loop;

 -- Purchased listings have one accepted reservation; closed examples are rated by both sides.
 for n in 1..300 loop
   article_id := md5(fixture||':article:'||(200+n))::uuid;
   select a.owner_id,a.price into strict uid,price from public.articulos a where a.id=article_id;
   fixture_buyer := md5(fixture||':buyer:'||n)::uuid;
   if exists(select 1 from public.chats c where c.articulo_id=article_id and c.buyer_id=fixture_buyer) then continue; end if;
   perform set_config('request.jwt.claim.sub',fixture_buyer::text,true);
   result := public.request_sale_purchase(article_id,1,price);
   chat_id := (result->>'id')::uuid;
   select (c.purchase_request->>'id')::uuid into strict request_id from public.chats c where c.id=chat_id;
   perform set_config('request.jwt.claim.sub',uid::text,true);
   result := public.resolve_purchase_request(chat_id,'accept',request_id,price,1,1);
   assert (result->>'accepted')::boolean, 'Solicitud ficticia no aceptada';
   for m in 1..case when n<=200 then 17 else 16 end loop
     perform set_config('request.jwt.claim.sub',(case when m%2=0 then uid else fixture_buyer end)::text,true);
     insert into public.chat_messages(chat_id,sender_id,body)
       values(chat_id,case when m%2=0 then uid else fixture_buyer end,'Mensaje ficticio de coordinación '||m);
   end loop;
   if n<=250 then
     perform set_config('request.jwt.claim.sub',uid::text,true);
     result := public.sale_inventory_reservation(chat_id,'deliver');
     reservation_id := (result->'reservation'->>'id')::uuid;
     insert into public.reputacion(articulo_id,reviewer_id,reviewed_id,estrellas,sale_reservation_id)
       values(article_id,uid,fixture_buyer,5,reservation_id);
     perform set_config('request.jwt.claim.sub',fixture_buyer::text,true);
     insert into public.reputacion(articulo_id,reviewer_id,reviewed_id,estrellas,sale_reservation_id)
       values(article_id,fixture_buyer,uid,4+n%2,reservation_id);
   end if;
 end loop;
end $$;
commit;
