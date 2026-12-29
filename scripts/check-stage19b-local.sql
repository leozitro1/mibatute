-- Solo PostgreSQL local. Todas las escrituras se revierten.
begin;
do $$
declare a record; id_new uuid:=gen_random_uuid(); id_legacy uuid:=gen_random_uuid(); id_bad uuid:=gen_random_uuid(); ids uuid[]; result jsonb;
 f jsonb:='{"x":25,"y":75,"scale":1.5,"mode":"cover"}';
 g jsonb:='{"x":50,"y":50,"scale":1,"mode":"contain"}';
 payload jsonb; url text;
begin
 select ar.* into a from public.articulos ar
 join auth.users u on u.id=ar.owner_id
 join public.usuarios us on us.id=u.id
 where u.email_confirmed_at is not null and not coalesce(us.is_blocked,false)
  and not coalesce(us.bloqueado,false) and ar.status='disponible'
  and ar.city is not null and ar.category is not null and ar.subcategory is not null
  and ar.locality is not null and ar.image_url ~ '^https?://'
  and not exists(select 1 from public.articulos x where x.owner_id=ar.owner_id and x.mode='donacion' and x.status in ('disponible','pausado','reservado','en_revision'))
 limit 1;
 if not found then raise exception 'Falta una publicación local apta para la prueba.'; end if;
 perform set_config('request.jwt.claim.sub',a.owner_id::text,true);
 url:=a.image_url;
 payload:=jsonb_build_object('mode','donacion','title',a.title,'description',coalesce(a.description,''),
  'city',a.city,'locality',a.locality,'category',a.category,'subcategory',a.subcategory,
  'location_reference',coalesce(a.location_reference,''),'imagenes',jsonb_build_array(url,url||'?fixture=2'),
  'catalog_attributes',coalesce(a.catalog_attributes,'{}'::jsonb),'cover_frame',f);
 begin
  perform public.publish_article_with_credit(payload||'{"cover_frame":{"x":101}}'::jsonb,id_bad,false);
  raise exception 'Se aceptó un encuadre inválido.';
 exception when check_violation then null;
 end;
 if exists(select 1 from public.article_publication_credits where article_id=id_bad) then
  raise exception 'Quedó un registro tras rechazar el encuadre.';
 end if;
 result:=public.publish_article_with_credit(payload,id_new,false);
 if not coalesce((result->>'success')::boolean,false) or
    (select cover_frame from public.articulos where id=id_new) is distinct from f then raise exception 'Falló la creación atómica.'; end if;
 result:=public.publish_article_with_credit(payload||jsonb_build_object('cover_frame',g),id_new,false);
 if not coalesce((result->>'alreadyExists')::boolean,false) or
    (select cover_frame from public.articulos where id=id_new) is distinct from f then raise exception 'Falló la idempotencia.'; end if;
 perform public.owner_set_cover_frame(id_new,g);
 if (select cover_frame from public.articulos where id=id_new) is distinct from g then raise exception 'Falló la edición.'; end if;
 insert into public.articulo_imagenes(articulo_id,owner_id,url,path,position)
 values(id_new,a.owner_id,url,'fixture-1',0),(id_new,a.owner_id,url||'?fixture=2','fixture-2',1);
 select array_agg(id order by position desc) into ids from public.articulo_imagenes where articulo_id=id_new;
 perform public.owner_save_article_photo_order(id_new,ids,null);
 if (select cover_frame from public.articulos where id=id_new) is not null then raise exception 'No se restableció al cambiar portada.'; end if;
 perform public.owner_set_cover_frame(id_new,f);
 if (select cover_frame from public.articulos where id=id_new) is distinct from f then raise exception 'No se guardó la nueva portada.'; end if;
 result:=public.publish_article_with_credit(payload-'cover_frame',id_legacy,false);
 if not coalesce((result->>'success')::boolean,false) or
    (select cover_frame from public.articulos where id=id_legacy) is not null then raise exception 'Falló la compatibilidad anterior.'; end if;
 raise notice 'Creación, reintento, edición y cambio de portada correctos.';
end $$;
rollback;
