-- Only in supabase_db_mibatute, after the 17B migration.
begin;
set local plpgsql.check_asserts=on;
set local client_min_messages=warning;
do $test$
declare seller uuid;buyer uuid;admin uuid;sid uuid:=gen_random_uuid();sale uuid:=gen_random_uuid();gift uuid:=gen_random_uuid();
 draft jsonb;ctx jsonb;before_counts jsonb; bad text:='Escríbeme al 311#123#4567'; picked uuid:=gen_random_uuid();
begin
 select id into strict seller from auth.users where email='aspirante1@example.com' and raw_app_meta_data->>'local_fixture'='mibatute-applicants';
 select id into strict buyer from auth.users where email='cliente2@example.com' and raw_app_meta_data->>'local_fixture'='mibatute';
 select id into strict admin from auth.users where email='cliente4@example.com' and raw_app_meta_data->>'local_fixture'='mibatute';
 insert into public.seller_registrations(user_id,legal_name,document_type,document_number,notification_address,phone,consent_version)
 values(seller,'Vendedor de prueba','CC','PRUEBA-17B','Dirección de prueba','3001234567','seller-2026-11-10.1') on conflict(user_id) do nothing;
 insert into public.cupos(usuario_id,saldo) values(seller,5) on conflict(usuario_id) do update set saldo=5;
 perform set_config('request.jwt.claim.sub',seller::text,true);
 draft:=jsonb_build_object('mode','venta','title','Control de Xbox prueba','description','Control en buen estado.',
 'city','Bogotá','locality','Chapinero','price',50000,'location_reference','Cerca al parque',
 'imagenes',jsonb_build_array('https://example.com/control.jpg'),'estado_producto',8,
 'category','Videojuegos y consolas','subcategory','Controles y periféricos de consolas','inventory_added',1);
 assert (public.publish_article_with_credit(draft,sale,false)->>'success')::boolean;
 assert (public.publish_article_with_credit(draft||'{"mode":"donacion","price":0}',gift,false)->>'success')::boolean;
 create temp view counters_17b as select jsonb_build_array(
  (select sum(saldo) from public.cupos),(select count(*) from public.articulos),(select count(*) from public.chats),
  (select count(*) from public.postulaciones),(select count(*) from public.activity_notifications),
  (select count(*) from public.email_outbox),(select count(*) from public.donation_application_credits),
  (select count(*) from public.purchase_request_limits),(select sum(inventory_reserved) from public.articulos)) as amounts;
 -- An active rule introduced later must not prevent an unrelated change.
 update public.articulos set faq='[{"question":"¿Incluye manual impreso?","answer":"Sí."}]' where id=sale;
 insert into public.publication_text_rules(term,term_key) values('manual impreso',public.publication_match_key('manual impreso'));
 update public.articulos set faq='[{"question":"¿Incluye manual impreso?","answer":"Sí, en español."}]' where id=sale;
 assert (select faq->0->>'answer' from public.articulos where id=sale)='Sí, en español.';
 begin update public.articulos set description='Este manual impreso es nuevo' where id=sale;
 raise exception 'Regla omitida';exception when check_violation then assert sqlerrm like '%palabra%';end;
 select amounts into before_counts from counters_17b;
 execute 'set local role authenticated';
 begin perform public.publish_article_with_credit(draft||jsonb_build_object('description',bad),picked,true);
 raise exception 'Publicación aceptada';exception when check_violation then assert sqlerrm like '%contacto%';end;
 begin update public.articulos set titulo=bad where id=sale;
 raise exception 'Alias aceptado';exception when check_violation then assert sqlerrm like '%contacto%';end;
 begin update public.articulos set description='Cel 31112',faq='[{"question":"34567 disponible?","answer":"Sí."}]' where id=sale;
 raise exception 'Fragmentos aceptados';exception when check_violation then assert sqlerrm like '%entre campos%';end;
 begin update public.articulos set faq='[{"question":"¿Entrega?","answer":"ana arroba gmail punto com"}]' where id=sale;
 raise exception 'FAQ aceptada';exception when check_violation then assert sqlerrm like '%contacto%';end;
 perform set_config('request.jwt.claim.sub',buyer::text,true);
 begin perform public.apply_for_donation(gift,'Hablamos por otro medio',false);
 raise exception 'Duda aceptada';exception when check_violation then assert sqlerrm like '%verificar%';end;
 begin perform public.apply_for_donation(gift,bad,false);
 raise exception 'Postulación aceptada';exception when check_violation then assert sqlerrm like '%contacto%';end;
 begin perform public.request_sale_purchase(sale,1,50000,bad);
 raise exception 'Compra aceptada';exception when raise_exception then if sqlerrm not like '%contacto%' then raise;end if;end;
 begin insert into public.postulaciones(articulo_id,usuario_id,justificacion) values(gift,buyer,bad);
 raise exception 'INSERT directo';exception when insufficient_privilege then null;end;
 execute 'reset role';
 begin insert into public.postulaciones(articulo_id,usuario_id,justificacion) values(gift,buyer,bad);
 raise exception 'INSERT privilegiado';exception when check_violation then assert sqlerrm like '%contacto%';end;
 begin insert into public.chats(articulo_id,buyer_id,seller_id,purchase_request) values(sale,buyer,seller,jsonb_build_object('message',bad));
 raise exception 'JSON directo';exception when check_violation then assert sqlerrm like '%contacto%';end;
 assert before_counts=(select amounts from counters_17b),'Efectos comerciales';
 insert into public.staff_accounts(user_id,role,permissions) values(admin,'admin',array['moderation'])
 on conflict(user_id) do update set role='admin',permissions=array['moderation'];
 perform set_config('request.jwt.claim.sub',admin::text,true);
 insert into auth.sessions(id,user_id) values(sid,admin);
 insert into auth.mfa_factors(id,user_id,factor_type,status,secret,created_at,updated_at)
 values(gen_random_uuid(),admin,'totp','verified','local-fixture',now(),now());
 insert into public.staff_sessions(session_id,user_id) values(sid,admin);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',admin,'aal','aal2','session_id',sid)::text,true);
 ctx:=public.staff_article_detail(sale);
 begin perform public.staff_edit_article(sale,ctx->>'title',bad,ctx->'imagenes',ctx->>'content_version','Corrección de prueba','','[]');
 raise exception 'Edición administrativa aceptada';exception when check_violation then assert sqlerrm like '%contacto%';end;
 begin perform public.staff_edit_article(sale,ctx->>'title',bad,ctx->'imagenes',ctx->>'content_version','Corrección de prueba','');
 raise exception 'Edición administrativa antigua aceptada';exception when check_violation then assert sqlerrm like '%contacto%';end;
 assert (select description from public.articulos where id=sale)=draft->>'description';
 assert before_counts=(select amounts from counters_17b);
 assert (public.staff_edit_article(sale,ctx->>'title','Compatible con WhatsApp',ctx->'imagenes',ctx->>'content_version','Corrección de prueba','',ctx->'faq')->>'success')::boolean;
 perform set_config('request.jwt.claims','{}',true);
 perform set_config('request.jwt.claim.sub',buyer::text,true);
 assert (public.apply_for_donation(gift,'Lo necesito para un amigo.',false)->>'success')::boolean;
 begin update public.postulaciones set justificacion=bad where articulo_id=gift;
 raise exception 'Edición postulación';exception when check_violation then assert sqlerrm like '%contacto%';end;
 assert public.request_sale_purchase(sale,1,50000)->>'id' is not null;
end $test$;
select 'OK 17B';

rollback;
