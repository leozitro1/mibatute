-- Solo metadatos. No lee Vault ni la cola de solicitudes.
with client_access as (
 select roles.rolname,relations.relname
 from pg_roles roles
 cross join pg_class relations
 join pg_namespace schemas on schemas.oid=relations.relnamespace
 where roles.rolname in ('anon','authenticated') and schemas.nspname='net'
   and relations.relname in ('http_request_queue','_http_response')
   and has_schema_privilege(roles.oid,schemas.oid,'USAGE')
   and (has_table_privilege(roles.oid,relations.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE')
     or has_any_column_privilege(roles.oid,relations.oid,'SELECT,INSERT,UPDATE'))
)
select
 (select installed_version from pg_available_extensions where name='pg_net') as pg_net_instalado,
 (select default_version from pg_available_extensions where name='pg_net') as pg_net_disponible,
 (select installed_version from pg_available_extensions where name='supabase_vault') as vault_instalado,
 has_table_privilege(current_user,to_regclass('vault.decrypted_secrets'),'SELECT') as propietario_puede_leer_vault,
 to_regprocedure('net.http_post(text,jsonb,jsonb,jsonb,integer)') is not null as firma_http_utilizada,
 (select count(*) from pg_stat_activity where backend_type ilike '%pg_net%') as trabajadores_pg_net_visibles,
 (select coalesce(jsonb_agg(to_jsonb(a)),'[]'::jsonb) from client_access a) as permisos_clientes_pg_net;

-- Complemento de solo lectura para el plan por cron. El Dashboard de Data API
-- es la fuente para los esquemas expuestos; un ajuste SQL nulo no los certifica.
select current_setting('pgrst.db_schemas',true) as esquemas_config_sql,
 to_regprocedure('public.email_wake_worker()') is not null as activador_http_instalado,
 exists(select 1 from pg_trigger where tgrelid=to_regclass('public.email_outbox')
   and tgname='email_wake_worker' and tgenabled<>'D') as disparador_http_activo;

select rolname,rolcanlogin
from pg_roles
where rolcanlogin or rolname in ('anon','authenticated','service_role','authenticator')
order by rolname;

-- Inventario de candidatos para revisión, limitado a rutinas RPC invocables
-- desde public. Muestra nombres y permisos, nunca cuerpos ni valores.
select p.oid::regprocedure as rpc,p.prosecdef as ejecuta_como_propietario,
 has_function_privilege('anon',p.oid,'EXECUTE') as anon,
 has_function_privilege('authenticated',p.oid,'EXECUTE') as authenticated
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname='public' and p.prokind='f'
 and p.prorettype not in ('trigger'::regtype,'event_trigger'::regtype)
 and (has_function_privilege('anon',p.oid,'EXECUTE') or has_function_privilege('authenticated',p.oid,'EXECUTE'))
 and p.prosrc ~* '(net[[:space:]]*\.|vault[[:space:]]*\.|http_request_queue|_http_response|email_wake_worker)'
order by p.oid::regprocedure::text;
