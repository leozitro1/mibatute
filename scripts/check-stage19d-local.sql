-- Ejecutar solo en PostgreSQL local. La transacción se revierte.
begin;
do $$
declare a record; s jsonb; cfg jsonb; p text; z text; k text; denied boolean;
begin
 select ar.* into a from public.articulos ar join auth.users u on u.id=ar.owner_id
 where ar.mode='venta' and ar.status='disponible' and not coalesce(ar.is_featured,false)
  and ar.estado_producto in (9,10) and u.email_confirmed_at is not null limit 1;
 if not found then raise exception 'Falta una venta local elegible.'; end if;
 perform set_config('request.jwt.claim.sub',a.owner_id::text,true);
 foreach k in array array['como-nuevo','listo-para-entregar','negociable','precio-fijo','venta-rapida'] loop
  foreach p in array array['top-left','top-right','bottom-left','bottom-right'] loop
   foreach z in array array['small','medium'] loop
    s:=jsonb_build_object('id',k,'position',p,'size',z);
    perform public.owner_set_cover_sticker(a.id,s);
    if (select cover_sticker from public.articulos where id=a.id) is distinct from s then raise exception 'No persistió el sticker.'; end if;
   end loop;
  end loop;
 end loop;
 -- A separate temporary table exercises condition changes without bypassing
 -- the existing inventory identity guard on real articles.
 create temp table sticker_fixture(owner_id uuid,mode text,estado_producto integer,is_featured boolean,cover_sticker jsonb) on commit drop;
 create trigger sticker_fixture_guard before insert or update on sticker_fixture
 for each row execute function public.guard_cover_sticker();
 s:='{"id":"como-nuevo","position":"bottom-left","size":"small"}';
 insert into sticker_fixture values(a.owner_id,'venta',9,false,s);
 update sticker_fixture set estado_producto=8;
 if exists(select 1 from sticker_fixture where cover_sticker is not null) then raise exception 'No se retiró Como nuevo.'; end if;
 denied:=false;
 begin update sticker_fixture set cover_sticker=s; exception when invalid_parameter_value then denied:=true; end;
 if not denied then raise exception 'Se aceptó una condición inválida.'; end if;
 perform public.owner_set_cover_sticker(a.id,'{"id":"negociable","position":"top-right","size":"medium"}');
 select settings into cfg from public.publication_sticker_settings where id;
 update public.publication_sticker_settings set settings=jsonb_set(cfg,'{items,precio-fijo,featuredOnly}','true') where id;
 denied:=false;
 begin
  perform public.owner_set_cover_sticker(a.id,'{"id":"precio-fijo","position":"bottom-left","size":"small"}');
  set constraints check_featured_cover_sticker immediate;
 exception when invalid_parameter_value then denied:=true; end;
 if not denied then raise exception 'Se aceptó un sticker exclusivo sin destacado.'; end if;
 set constraints check_featured_cover_sticker deferred;
 update public.publication_sticker_settings set settings=jsonb_set(cfg,'{sizes,small}','false') where id;
 denied:=false;
 begin perform public.owner_set_cover_sticker(a.id,'{"id":"negociable","position":"bottom-left","size":"small"}');
 exception when invalid_parameter_value then denied:=true; end;
 if not denied then raise exception 'Se aceptó un tamaño deshabilitado.'; end if;
 perform set_config('request.jwt.claim.sub',gen_random_uuid()::text,true);
 denied:=false;
 begin perform public.owner_set_cover_sticker(a.id,null); exception when insufficient_privilege then denied:=true; end;
 if not denied then raise exception 'Otro usuario pudo modificar el sticker.'; end if;
 if has_table_privilege('authenticated','public.publication_sticker_settings','update')
  or has_function_privilege('anon','public.staff_save_publication_stickers(jsonb)','execute') then
  raise exception 'Permisos administrativos incorrectos.'; end if;
 update public.publication_sticker_settings set settings=cfg where id;
 update public.articulos set cover_sticker=null where id=a.id;
 raise notice 'Colección, posiciones, tamaños, persistencia, condición y permisos correctos.';
end $$;
do $$
declare a record; quote jsonb; payload jsonb; result jsonb; candidate boolean:=false; id_new uuid:=gen_random_uuid(); cfg jsonb;
begin
 select ar.* into a from public.articulos ar join auth.users u on u.id=ar.owner_id
 where ar.mode='venta' and ar.status='disponible' and ar.estado_producto in (9,10)
  and ar.price between 1 and 500000 and u.email_confirmed_at is not null
  and exists(select 1 from public.cupos c where c.usuario_id=ar.owner_id)
  and (not exists(select 1 from public.seller_registration_settings where enabled and visibility_starts_at<=now())
   or exists(select 1 from public.seller_registrations where user_id=ar.owner_id and consent_version='seller-2026-11-10.1'))
 limit 1;
 if not found then raise exception 'Falta una cuenta local con saldo y registro para la prueba.'; end if;
 perform set_config('request.jwt.claim.sub',a.owner_id::text,true);
 -- Saldo de prueba dentro de la transacción que se revierte al final.
 update public.cupos set saldo=greatest(coalesce(saldo,0),1000) where usuario_id=a.owner_id;
 select settings into cfg from public.publication_sticker_settings where id;
 update public.publication_sticker_settings set settings=jsonb_set(cfg,'{items,negociable,featuredOnly}','true') where id;
 payload:=jsonb_build_object('mode','venta','title',a.title,'description',coalesce(a.description,''),
  'price',a.price,'city',a.city,'locality',a.locality,'category',a.category,'subcategory',a.subcategory,
  'location_reference',coalesce(a.location_reference,''),'imagenes',jsonb_build_array(a.image_url),
  'estado_producto',a.estado_producto,'inventory_added',1,'max_credit_cost',999,
  'catalog_attributes',coalesce(a.catalog_attributes,'{}'::jsonb),
  'cover_sticker',jsonb_build_object('id','negociable','position','bottom-left','size','small'));
 result:=public.publish_article_with_credit(payload,id_new,true,true);
 if not coalesce((result->>'success')::boolean,false) then raise exception 'No se pudo crear la venta destacada local: %',result->>'code'; end if;
 set constraints check_featured_cover_sticker immediate;
 if not exists(select 1 from public.articulos where id=id_new and is_featured and cover_sticker->>'id'='negociable') then
  raise exception 'Falló la creación atómica con destacado.'; end if;
 raise notice 'Creación atómica y exclusividad de destacado correctas.';
end $$;
rollback;
