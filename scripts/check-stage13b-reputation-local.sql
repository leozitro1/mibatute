-- The accompanying script always connects through the named Docker socket.
do $$ begin
 if inet_server_addr() is not null or current_setting('stage13b.local',true) is distinct from 'docker-mibatute'
 then raise exception 'El verificador solo admite Supabase local.'; end if;
end $$;

create function pg_temp.reputation_fixture_user(p_id uuid) returns void
language plpgsql as $$
declare version_name text;
begin
 select version into strict version_name from public.legal_releases where enabled
 order by published_at desc nulls last,version desc limit 1;
 insert into auth.users(id,instance_id,aud,role,email,email_confirmed_at,created_at,updated_at,
  confirmation_token,recovery_token,email_change,email_change_token_new,email_change_token_current,raw_app_meta_data,raw_user_meta_data)
 values(p_id,'00000000-0000-0000-0000-000000000000','authenticated','authenticated',p_id::text||'@example.test',
  now(),now(),now(),'','','','','',jsonb_build_object('provider','email','local_fixture','stage13b-reputation'),
  jsonb_build_object('nombre','Prueba reputación','movil','3000000000','ciudad','Bogotá','localidad','Suba',
   'legal_acceptance',jsonb_build_object('adult_confirmed',true,'terms_accepted',true,'privacy_accepted',true,
    'terms_version',version_name,'privacy_version',version_name)));
 insert into public.seller_registrations(user_id,legal_name,document_type,document_number,notification_address,phone,consent_version)
 values(p_id,'Persona de prueba','CC','E13B-'||upper(substr(p_id::text,1,8)),'Dirección ficticia','3000000000','seller-2026-11-10.1');
end $$;

create function pg_temp.reputation_fixture_operation(p_article uuid,p_sale uuid,p_owner uuid,p_guest uuid,
 p_completed timestamptz,p_kind text) returns void language plpgsql as $$
begin
 insert into public.articulos(id,owner_id,title,titulo,description,mode,category,categoria,city,locality,price,
  status,estado,buyer_id,ganador_id,delivered_at,seo_slug,location_reference,subcategory,estado_producto)
 values(p_article,p_owner,'Control Etapa 13B','Control Etapa 13B','Artículo de prueba con la descripción completa.',
  case when p_kind='donation' then 'donacion' else 'venta' end,'Videojuegos y consolas','Videojuegos y consolas',
  'Bogotá','Suba',case when p_kind='donation' then 0 else 10000 end,
  case when p_kind='external' then 'disponible' else 'entregado' end,
  case when p_kind='external' then 'disponible' else 'entregado' end,
  case when p_kind='legacy' then p_guest end,case when p_kind='donation' then p_guest end,
  p_completed,'prueba-reputacion-'||p_article::text,'Cerca al parque','Controles y periféricos de consolas',8);
 if p_kind in ('sale','canceled') then
  insert into public.sale_reservations(id,chat_id,articulo_id,buyer_id,seller_id,fulfilled_at,ended_at,canceled_by,cancel_reason)
  values(p_sale,gen_random_uuid(),p_article,p_guest,p_owner,
   case when p_kind='sale' then p_completed end,p_completed,
   case when p_kind='canceled' then p_guest end,case when p_kind='canceled' then 'Cancelación de prueba' end);
 end if;
end $$;
