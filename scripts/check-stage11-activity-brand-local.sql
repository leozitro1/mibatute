begin;
do $$
declare
 fixture constant text := 'mercaremate-stage11-local';
 seller constant uuid := md5(fixture||':seller:1')::uuid;
 article uuid := gen_random_uuid();
 result jsonb;
 body_count integer;
 signature regprocedure;
begin
 if inet_server_addr() is not null or not exists(select 1 from auth.users where id=seller
   and raw_app_meta_data->>'local_fixture'=fixture) then
   raise exception 'Se requieren cuentas ficticias de Supabase local.';
 end if;
 foreach signature in array array['public.capture_market_email()'::regprocedure,
   'public.capture_credit_email()'::regprocedure,'public.staff_action(text,uuid,text,text,jsonb)'::regprocedure]
 loop
   assert pg_get_functiondef(signature) not like '%MiBatute%', 'Marca antigua en '||signature;
 end loop;
 assert pg_get_functiondef('public.staff_action(text,uuid,text,text,jsonb)'::regprocedure)
   not like '%hola@mibatute.com%' and pg_get_functiondef('public.staff_action(text,uuid,text,text,jsonb)'::regprocedure)
   like '%mibatute.staff_action%', 'Quedó el correo anterior o cambió el identificador interno.';
 update public.email_controls set enabled=true,
   events=events||'{"published":true,"credits_gift":true}'::jsonb where id;
 perform set_config('request.jwt.claim.sub',seller::text,true);
 result:=public.publish_article_with_credit(jsonb_build_object(
   'title','Donación ficticia de marca','mode','donacion','price',0,
   'description','Prueba local de correo de actividad con rollback.','city','Bogotá','locality','Chapinero',
   'category','Hogar, muebles y decoración','subcategory','Muebles','estado_producto',8,
   'location_reference','Junto al parque','imagenes',jsonb_build_array('http://127.0.0.1:5174/demo-furniture-sponsor.jpg')
 ),article,false);
 assert result->>'success'='true', result::text;
 insert into public.cupos_historial(usuario_id,cantidad,concepto,referencia_id)
 values(seller,1,'regalo',article);
 select count(*) into body_count from public.email_outbox e
 where e.user_id=seller and e.created_at>=transaction_timestamp()
   and e.kind in ('published','credits_gift') and e.detail like '%Mercaremate%' and e.detail not like '%MiBatute%';
 assert body_count=2, 'No se capturaron los dos mensajes de marca esperados.';
end $$;
rollback;
