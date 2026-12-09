begin;
do $$
begin
 if inet_server_addr() is not null or current_setting('stage11.local_fixture', true) is distinct from 'mibatute-docker-socket' then
   raise exception 'Usa el script de Docker local de la Etapa 11. Se rechaza toda conexión TCP.';
 end if;
end $$;
do $$
declare fixture_version constant text := '2026-11-11.2';
declare fixture jsonb := jsonb_build_object('version',fixture_version,'fixture','mercaremate-stage11-local',
  'reviewStatus','fixture','operator',jsonb_build_object('name','Operador ficticio · solo prueba local','entityType','fixture',
   'nit','0-0','address','Dirección ficticia de laboratorio','phone','0000000000','email','legal@example.test','dataEmail','datos@example.test'),
  'policies',jsonb_build_object('/terminos',jsonb_build_object('title','Términos ficticios de prueba'),
   '/privacidad',jsonb_build_object('title','Privacidad ficticia de prueba'),
   '/pagos',jsonb_build_object('title','Pagos ficticios de prueba')));
begin
 if exists(select 1 from public.legal_releases where enabled and (version<>fixture_version or documents<>fixture))
 or exists(select 1 from public.legal_releases where version=fixture_version and documents<>fixture) then
   raise exception 'Hay una versión jurídica ajena a la prueba. Se conserva sin cambios.';
 end if;
 if not exists(select 1 from pg_trigger where tgrelid='auth.users'::regclass
    and tgname='capture_registration_consent' and tgenabled in ('O','A')) then
   raise exception 'Falta el control de consentimiento que esta prueba debe conservar.';
 end if;
 insert into public.legal_releases(version,documents,enabled) values(fixture_version,fixture,true) on conflict(version) do nothing;
end $$;
commit;
