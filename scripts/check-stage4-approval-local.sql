-- Fixtures and mutations roll back. Run only against Supabase local.
begin;
-- These legacy multi-unit cases exercise other rules with the former fixture allowance.
-- The production default and the new billing rules are tested in check-sale-inventory-unlock-local.sql.
update public.market_commercial_settings set free_inventory_units=5;
do $$
declare seller uuid:=gen_random_uuid(); buyer uuid:=gen_random_uuid(); article uuid:=gen_random_uuid(); donor_article uuid:=gen_random_uuid(); draft jsonb; result jsonb;
 cycle integer; initial_photo text; corrected_photo text;
begin
 insert into public.legal_releases(version,enabled,published_at,documents)
 values('stage4a-fixture',true,now(),'{"version":"stage4a-fixture","operator":{"name":"Fixture","entityType":"Fixture","address":"Fixture","phone":"Fixture","email":"fixture@example.com"},"policies":{"/terminos":{},"/privacidad":{},"/pagos":{}}}');
 insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data)
 select id,'stage4a-'||id::text||'@example.com',now(),
  '{"nombre":"Cuenta de prueba","legal_acceptance":{"terms_accepted":true,"privacy_accepted":true,"adult_confirmed":true,"terms_version":"stage4a-fixture","privacy_version":"stage4a-fixture"}}'::jsonb
 from unnest(array[seller,buyer]) id;
 initial_photo:='https://example.com/control-original.jpg';
 corrected_photo:='https://example.com/control-corregido.jpg';
 insert into public.seller_registrations(user_id,legal_name,document_type,document_number,notification_address,phone,consent_version)
 values(seller,'Vendedor de prueba','CC','PRUEBA-2026','Dirección de prueba','3001234567','seller-2026-11-10.1') on conflict(user_id) do nothing;
 insert into public.cupos(usuario_id,saldo) values(seller,0) on conflict(usuario_id) do update set saldo=0;
 perform set_config('request.jwt.claim.sub',seller::text,true);
 result:=public.sale_publication_status();
 if (result->>'freeLimit')::int<>3 or (result->>'freeRemaining')::int<>3 then raise exception 'La cuenta de prueba debe comenzar con tres cupos sin bonificación: %',result;end if;
 draft:=jsonb_build_object('mode','venta','title','Control de Xbox de prueba','description','Control físico para consola.',
  'city','Bogotá','locality','Chapinero','price',50000,'location_reference','Cerca al parque principal','imagenes',jsonb_build_array(initial_photo),
  'estado_producto',8,'category','Videojuegos y consolas','subcategory','Controles y periféricos de consolas','inventory_added',5);
 begin
  perform public.publish_article_with_credit(draft||'{"description":"Mi teléfono es 3105558294"}',gen_random_uuid(),false);
  raise exception 'Se admitió un teléfono público';
 exception when others then if sqlerrm='Se admitió un teléfono público' or sqlerrm !~* 'contact|teléfono' then raise;end if;end;
 result:=public.publish_article_with_credit(draft,article,false);
 if (result->>'cost')::int is distinct from 0 then raise exception 'El ciclo inicial no fue gratuito';end if;
 update public.articulos set price=51000,description='Control original con cable.',image_url=corrected_photo where id=article;
 if not exists(select 1 from public.articulos where id=article and price=51000 and description='Control original con cable.' and image_url=corrected_photo)
 then raise exception 'No se admitió la corrección legítima';end if;
 begin
  update public.articulos set title='Consola Xbox nueva',subcategory='Consolas' where id=article;
  raise exception 'Se pudo sustituir el producto';
 exception when others then if sqlerrm not like 'Para ofrecer un producto distinto%' then raise;end if;end;
 for cycle in 1..3 loop
  if cycle>1 then
   result:=public.renew_sale_article(article,5,cycle-1,true,0);
   if (result->'article'->>'inventory_cycle')::int is distinct from cycle then raise exception 'No se abrió el ciclo gratuito %',cycle;end if;
  end if;
  perform public.sale_inventory_manage(article,'external_sale',5);
  update public.articulos set description='Control original, caja incluida.',price=51000+cycle where id=article;
  update public.articulos set status='pausado',estado='pausado' where id=article;
  update public.articulos set status='disponible',estado='disponible' where id=article;
  if (public.sale_publication_status()->>'freeRemaining')::int<>3
    or not exists(select 1 from public.articulos where id=article and inventory_added=5 and inventory_available=0 and inventory_sold=5)
  then raise exception 'El ciclo % no liberó el cupo o reinició inventario',cycle;end if;
 end loop;
 assert (public.renew_sale_article(article,5,3,false)->>'cost')::int=0,'Cotización gratuita incorrecta';
 result:=public.renew_sale_article(article,5,3,true,0);
 assert (result->'article'->>'inventory_cycle')::int=4 and (select saldo from public.cupos where usuario_id=seller)=0,'No renovó gratis';
 result:=public.publish_article_with_credit(draft||'{"mode":"donacion","price":0}',donor_article,false);
 if not exists(select 1 from public.articulos where id=donor_article and inventory_cycle is null)
    or (public.sale_publication_status()->>'freeLimit')::int<>3
    or (select saldo from public.cupos where usuario_id=seller)<>0 then raise exception 'Publicar una donación alteró los cupos o el saldo';end if;
 if (public.publication_deletion_status(donor_article)->>'holdsSlot')::boolean then raise exception 'Cambió el borrado temprano de una donación';end if;
 perform public.sale_inventory_manage(article,'external_sale',5);
 if (public.publication_deletion_status(article)->>'holdsSlot')::boolean then
  raise exception 'El borrado conserva un bloqueo temporal obsoleto';
 end if;
 delete from public.articulos where id=article;
 if (public.sale_publication_status()->>'freeRemaining')::int<>3
    or (public.sale_publication_status()->>'freeLimit')::int<>3
    or (select count(*) from public.sale_inventory_cycles where article_id=article)<>4 then
  raise exception 'El borrado recuperó cupos o perdió el historial: %', public.sale_publication_status();
 end if;
 perform set_config('request.jwt.claim.sub',buyer::text,true);
 assert (public.apply_for_donation(donor_article,'Me interesa este control para mi consola.',false)->>'success')::boolean;
 perform set_config('request.jwt.claim.sub',seller::text,true);
 update public.articulos set status='reservado',estado='reservado',ganador_id=buyer where id=donor_article;
 update public.articulos set status='entregado',estado='entregado',delivered_at=now() where id=donor_article;
 assert (select saldo from public.cupos where usuario_id=seller)=1,'Bonificación incorrecta por donación completada';
 assert (public.sale_publication_status()->>'freeRemaining')::int=3,'La donación cambió los cupos de venta';
 raise notice 'Verificados cuatro ciclos gratuitos sucesivos, ediciones, agotamiento, borrado y donación.';
end;
$$;
rollback;
