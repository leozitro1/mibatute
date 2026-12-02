-- Fixtures and mutations roll back. Run only against Supabase local.
begin;
do $$
declare seller uuid; article uuid:=gen_random_uuid(); donor_article uuid:=gen_random_uuid(); draft jsonb; result jsonb;
 cycle integer; initial_photo text; corrected_photo text; deadline timestamptz;
begin
 select id into strict seller from auth.users where email='aspirante1@example.com'
 and raw_app_meta_data->>'local_fixture'='mibatute-applicants';
 update public.articulos set status='pausado',estado='pausado'
 where owner_id=seller and mode='donacion' and status='disponible';
 select min(image_url),max(image_url) into initial_photo,corrected_photo from public.articulos where image_url like 'http://127.0.0.1:54321/storage/%';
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
   result:=public.sale_inventory_manage(article,'renew',5);
   if (result->'article'->>'inventory_cycle')::int is distinct from cycle then raise exception 'No se abrió el ciclo gratuito %',cycle;end if;
  end if;
  perform public.sale_inventory_manage(article,'external_sale',5);
  update public.articulos set description='Control original, caja incluida.',price=51000+cycle where id=article;
  update public.articulos set status='pausado',estado='pausado' where id=article;
  update public.articulos set status='disponible',estado='disponible' where id=article;
  if (public.sale_publication_status()->>'freeRemaining')::int<>3-cycle
    or not exists(select 1 from public.articulos where id=article and inventory_added=5 and inventory_available=0 and inventory_sold=5)
  then raise exception 'El ciclo % recuperó un cupo o reinició inventario',cycle;end if;
 end loop;
 if public.sale_inventory_manage(article,'renew',5)->>'code' is distinct from 'PUBLICATION_CREDIT_REQUIRED'
    or public.sale_inventory_manage(article,'renew',5,true)->>'code' is distinct from 'INSUFFICIENT_CREDITS'
 then raise exception 'El cuarto ciclo no exigió crédito';end if;
 update public.cupos set saldo=1 where usuario_id=seller;
 result:=public.sale_inventory_manage(article,'renew',5,true);
 if (result->'article'->>'inventory_cycle')::int is distinct from 4 or (select saldo from public.cupos where usuario_id=seller)<>0
 then raise exception 'El cuarto ciclo no consumió exactamente un crédito';end if;
 result:=public.publish_article_with_credit(draft||'{"mode":"donacion","price":0}',donor_article,false);
 if not exists(select 1 from public.articulos where id=donor_article and inventory_cycle is null)
    or (public.sale_publication_status()->>'freeLimit')::int<>4 then raise exception 'Bonificación de donación incorrecta';end if;
 if (public.publication_deletion_status(donor_article)->>'holdsSlot')::boolean then raise exception 'Cambió el borrado temprano de una donación';end if;
 perform public.sale_inventory_manage(article,'external_sale',5);
 deadline:=(public.publication_deletion_status(article)->>'releaseAt')::timestamptz;
 delete from public.articulos where id=article;
 if deadline is null or (select held_until from public.publication_slot_history where article_id=article) is distinct from deadline
    or (public.sale_publication_status()->>'occupied')::int<>3 or (public.sale_publication_status()->>'freeLimit')::int<>4
    or (select count(*) from public.sale_inventory_cycles where article_id=article)<>4 then
  raise exception 'El borrado perdió asignaciones, historial o bonificación: %', public.sale_publication_status();
 end if;
 raise notice 'Verificados tres ciclos gratuitos, cuarto con crédito, ediciones, agotamiento, borrado y donación.';
end;
$$;
rollback;
