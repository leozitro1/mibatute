-- Runs inside the project container; no database connection string is accepted.
do $$begin
 if inet_server_addr() is not null or current_setting('stage13a.local',true) is distinct from 'docker-mibatute' then
  raise exception 'Usa el verificador sobre el socket de Supabase local.';
 end if;
end$$;

create function pg_temp.referral_assert(p_ok boolean,p_message text) returns void language plpgsql as $$
begin
 if p_ok is distinct from true then raise exception '%',p_message; end if;
end$$;

create function pg_temp.referral_test_user(p_id uuid,p_email text,p_token text default null,p_confirmed boolean default false)
returns void language plpgsql as $$
declare release text; details jsonb;
begin
 select version into strict release from public.legal_releases where enabled order by published_at desc nulls last,version desc limit 1;
 details:=jsonb_build_object('nombre','Prueba Referidos','movil','3000000000','ciudad','Bogotá','localidad','Suba',
  'legal_acceptance',jsonb_build_object('adult_confirmed',true,'terms_accepted',true,'privacy_accepted',true,
    'terms_version',release,'privacy_version',release));
 if p_token is not null then details:=details||jsonb_build_object('referral_token',p_token); end if;
 insert into auth.users(id,instance_id,aud,role,email,email_confirmed_at,created_at,updated_at,
   confirmation_token,recovery_token,email_change,email_change_token_new,email_change_token_current,raw_app_meta_data,raw_user_meta_data)
 values(p_id,'00000000-0000-0000-0000-000000000000','authenticated','authenticated',p_email,
   case when p_confirmed then now() end,now(),now(),'','','','','',jsonb_build_object('provider','email','local_fixture','stage13a-referrals'),details);
end$$;

do $$begin
 perform pg_temp.referral_assert((select relrowsecurity from pg_class where oid='public.referral_invitations'::regclass),'Falta RLS');
 perform pg_temp.referral_assert(not has_table_privilege('authenticated','public.referral_invitations','select'),'Acceso directo a invitaciones');
 perform pg_temp.referral_assert((select relrowsecurity from pg_class where oid='public.referral_registrations'::regclass),'Falta RLS de registros');
 perform pg_temp.referral_assert(not has_table_privilege('authenticated','public.referral_registrations','select'),'Acceso directo a atribuciones');
 perform pg_temp.referral_assert(not has_function_privilege('anon','public.create_referral_invitation(uuid)','execute'),'Creación anónima');
 perform pg_temp.referral_assert(not has_function_privilege('authenticated','public.confirm_referral_signup()','execute'),'Trigger invocable');
 perform pg_temp.referral_assert(has_function_privilege('anon','public.referral_link_available(uuid)','execute'),'Falta validación pública');
 perform pg_temp.referral_assert(not has_function_privilege('authenticated','public.referral_link_available_at(uuid,timestamptz)','execute'),'La proyección interna acepta una fecha del cliente');
 perform pg_temp.referral_assert(public.referral_reservation_deadline('2026-12-14 10:00:00-05')='2026-12-17 10:00:00-05','La reserva debe durar exactamente 72 horas');
end$$;
