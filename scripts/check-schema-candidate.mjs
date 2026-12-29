import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { schemaFingerprint } from './schema-fingerprint.mjs';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const manifest = JSON.parse(read('../supabase/baseline/requirements.json'));
const container = 'supabase_db_mibatute';
const db = 'schema_check_' + randomBytes(8).toString('hex');
const docker = (args, input) => execFileSync('docker', ['exec', '-i', container, ...args], {
  input, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['pipe', 'pipe', 'pipe'],
});
const sql = (source, database = db) => docker(
  ['psql', '-U', 'supabase_admin', '-d', database, '-X', '-qAt', '-v', 'ON_ERROR_STOP=1'], source
).trim();
const ident = value => '"' + value.replaceAll('"', '""') + '"';
let created = false;
try {
  sql('create database ' + db + ' template template0;', 'postgres');
  created = true;
  const extensions = manifest.extensions.filter(([name]) => !['plpgsql', 'pg_cron'].includes(name));
  sql(extensions.map(([name, , schema]) =>
    'create schema if not exists ' + ident(schema) + '; create extension if not exists ' + ident(name)
    + ' with schema ' + ident(schema) + ';'
  ).join('\n'));
  const platform = docker(['pg_dump', '-U', 'postgres', '-d', 'postgres', '--schema-only',
    '--schema=auth', '--schema=storage', '--schema=realtime', '--no-owner', '--no-privileges', '--no-comments']);
  sql(platform.split('\n').filter(line => !line.startsWith('CREATE TRIGGER ') && !line.startsWith('CREATE POLICY ')
    && !line.trimStart().startsWith('SET log_min_messages')).join('\n'));
  sql('create publication supabase_realtime;');
  sql(read('../supabase/baseline/current-schema-candidate.sql'));
  const snapshot = JSON.parse(sql(read('./export-public-schema.sql')));
  const expectedExtensions = manifest.extensions.filter(([name]) => name !== 'pg_cron');
  if (JSON.stringify(snapshot.extensions) !== JSON.stringify(expectedExtensions))
    throw new Error('Las versiones o esquemas de extensiones locales difieren de la referencia: '
      + JSON.stringify(snapshot.extensions));
  if (schemaFingerprint(snapshot.ddl) !== manifest.publicDdlSha256)
    throw new Error('El esquema restaurado no coincide con la huella aprobada de referencia.');
  console.log('Esquema público verificado:', snapshot.ddl.length, 'objetos DDL.');
  const supplementary = JSON.parse(sql(`select jsonb_build_object(
    'column_grants',(select count(*) from pg_attribute a join pg_class c on c.oid=a.attrelid
      join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and a.attacl is not null),
    'auth_triggers',(select count(*) from pg_trigger t join pg_class c on c.oid=t.tgrelid
      join pg_namespace n on n.oid=c.relnamespace where n.nspname='auth' and not t.tgisinternal),
    'integration_policies',(select count(*) from pg_policy p join pg_class c on c.oid=p.polrelid
      join pg_namespace n on n.oid=c.relnamespace where n.nspname in ('storage','realtime')),
    'private_functions',(select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace
      where n.nspname='seller_transition'),
    'publication_tables',(select count(*) from pg_publication_tables where pubname='supabase_realtime')
  );`));
  console.log('Integraciones restauradas:', supplementary);
  const expected = { column_grants: 44, auth_triggers: 8, integration_policies: 12, private_functions: 2, publication_tables: 4 };
  if (Object.keys(expected).some(key => supplementary[key] !== expected[key]))
    throw new Error('Las integraciones difieren de la referencia.');
  if (process.argv.includes('--stage14')) {
    for (const path of ['../supabase/migrations/2027-01-23-location-edit-forward.sql',
      '../supabase/migrations/2027-01-22-stage14-advertising-prepaid.sql']) sql(read(path));
    const flags = JSON.parse(sql(`select jsonb_build_object('enabled',enabled,'simulation_allowed',simulation_allowed,
      'accounts',(select count(*) from public.advertising_accounts)) from public.advertising_settings;`));
    if (flags.enabled || flags.simulation_allowed || flags.accounts !== 0) throw new Error('Estado financiero inesperado.');
    console.log('Etapa 14 compatible:', flags);
  }
} finally {
  if (created) sql('drop database ' + db + ';', 'postgres');
}
