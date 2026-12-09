begin;
-- These legacy multi-unit cases exercise other rules with the former fixture allowance.
-- The production default and the new billing rules are tested in check-sale-inventory-unlock-local.sql.
update public.market_commercial_settings set free_inventory_units=5;
-- Keep both fixtures inside the limited UUID-ordered SEO sample even with a populated catalogue.
do $$
declare seller uuid; item_id uuid:='00000000-0000-4000-8000-000000000071'; page jsonb; slug text; draft jsonb; second_id uuid:='00000000-0000-4000-8000-000000000072'; category_path text; home jsonb; gift_id uuid:=gen_random_uuid();
begin
 select u.id into strict seller from auth.users u where u.email='aspirante1@example.com'
 and u.raw_app_meta_data->>'local_fixture'='mibatute-applicants';
 insert into public.seller_registrations(user_id,legal_name,document_type,document_number,notification_address,phone,consent_version)
 values(seller,'Vendedor de prueba','CC','PRUEBA-2026','Dirección de prueba','3001234567','seller-2026-11-10.1')
 on conflict(user_id) do nothing;
 insert into public.cupos(usuario_id,saldo) values(seller,5) on conflict(usuario_id) do update set saldo=5;
 perform set_config('request.jwt.claim.sub',seller::text,true);
 draft:=jsonb_build_object('mode','venta','title','Control de Xbox SEO privado en prueba','description','Control físico en buen estado.',
  'city','Bogotá','locality','Chapinero','price',180000,'location_reference','Cerca al parque principal',
  'imagenes',jsonb_build_array('https://example.com/stage7.jpg'),'estado_producto',8,
  'category','Videojuegos y consolas','subcategory','Controles y periféricos de consolas','inventory_added',5,
  'faq','[{"question":"¿Se puede probar?","answer":"Sí, al recoger."}]'::jsonb);
 assert (public.publish_article_with_credit(draft,item_id,true)->>'success')::boolean,'No se creó el caso de prueba';
 page:=public.seo_article(item_id);
 slug:=page->>'seo_slug';
 assert page->'faq'=draft->'faq';
 assert slug='control-de-xbox-seo-privado-en-prueba','Slug incorrecto';
 assert page->>'availability'='disponible' and (page->>'price')::int=180000,'Datos públicos incorrectos';
 assert not (page ?| array['owner_id','buyer_id','ganador_id','location_reference','catalog_attributes']),'Filtración de columnas privadas';
 assert not has_table_privilege('anon','public.seo_public_articles','SELECT'),'Vista privada disponible directamente';
 assert exists(select 1 from public.seo_landings() where path='/ciudad/bogota' and has_content),'Sin página de ciudad';
 assert (public.seo_sitemap(1) ? ('/producto/'||slug||'-'||item_id)),'No entra al sitemap';
 update public.articulos set title=upper(left(title,1))||substr(title,2),description='Control físico en buen estado, listo para probar.' where articulos.id=item_id;
 assert public.seo_article(item_id)->>'seo_slug'=slug,'Editar cambió la URL';
 update public.market_cities set active=true where name='Medellín';
 assert (public.publish_article_with_credit(draft||'{"city":"Medellín","locality":"El Poblado"}',second_id,true)->>'success')::boolean,'No se creó la prueba interurbana';
 category_path:='/categoria/'||(page->>'categoryId');
 assert public.seo_landing(category_path)->'city'='null'::jsonb,'Categoría ligada al inventario de una ciudad';
 assert exists(select 1 from jsonb_array_elements(public.seo_landing(category_path)->'items') a where a->>'id'=second_id::text),'Categoría omitió Medellín';
 home:=public.home_article_page('{"category":"Videojuegos y consolas","city":"Todas las ciudades","search":"Control de Xbox SEO privado en prueba"}',1);
 assert home->'ids' ? item_id::text and home->'ids' ? second_id::text,'React y HTML no comparten alcance nacional';
 assert (public.home_article_page('{"category":"Videojuegos y consolas","city":"Bogotá","search":"Control de Xbox SEO privado en prueba"}',1)->'ids' ? item_id::text),'El filtro de ciudad dejó de funcionar';
 assert not exists(select 1 from jsonb_array_elements(public.seo_landing('/ciudad/medellin')->'items') a where a->>'city'<>'Medellín'),'Ciudad mezcló inventario';
 perform public.sale_inventory_manage(item_id,'external_sale',5);
 assert public.seo_article(item_id)->>'availability'='agotada','Estado de agotamiento no visible';
 assert not (public.seo_sitemap(1) ? ('/producto/'||slug||'-'||item_id)),'Agotada en sitemap';
 assert public.renew_sale_article(item_id,5,1,true,1)->'article'->>'seo_slug'=slug,'Renovar cambió la URL';
 assert public.seo_article(item_id)->'faq'=draft->'faq','Renovar cambió las preguntas frecuentes';
 assert (public.publish_article_with_credit(draft||'{"mode":"donacion","price":0}',gift_id,false)->>'success')::boolean;
 alter table public.articulos disable trigger user;
 update public.articulos set publication_expires_at=now()-interval '1 day' where id=gift_id;
 alter table public.articulos enable trigger user;
 assert not (public.owner_republish_article(gift_id)->'article' ? 'faq');
 assert public.seo_article(gift_id)->'faq'=draft->'faq','Republicar cambió las preguntas frecuentes';
 update public.articulos set status='pausado',estado='pausado',seo_slug='intento-de-ruptura' where articulos.id=item_id;
 assert public.seo_article(item_id) is null,'Pausada visible';
 assert (select a.seo_slug=slug from public.articulos a where a.id=item_id),'El cliente cambió el slug';
 alter table public.articulos disable trigger user;
 update public.articulos set status='en_revision',estado='en_revision' where articulos.id=item_id;
 assert public.seo_article(item_id) is null,'Moderada visible';
 assert not (public.seo_sitemap(1) ? ('/producto/'||slug||'-'||item_id)),'Moderada en sitemap';
 assert public.seo_landing(category_path)->'city'='null'::jsonb,'La ciudad canónica cambió al retirar stock';
 delete from public.articulos where articulos.id=second_id;
 assert public.seo_article(second_id) is null,'Eliminada visible';
 alter table public.articulos enable trigger user;
end;
$$;
rollback;
