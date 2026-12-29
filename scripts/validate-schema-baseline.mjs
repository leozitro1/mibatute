import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import process from 'node:process';
import { schemaFingerprint } from './schema-fingerprint.mjs';

const input=process.argv[2];
if(!input)throw new Error('Indica el JSON del catálogo estructural.');
const snapshot=JSON.parse(readFileSync(input,'utf8'));
if(snapshot.unsupported.length)throw new Error('El catálogo contiene relaciones no soportadas.');
const container='supabase_db_mibatute';
const database='schema_check_'+randomBytes(8).toString('hex');
const docker=(args,input)=>execFileSync('docker',['exec','-i',container,...args],{
  input,encoding:'utf8',maxBuffer:64*1024*1024,stdio:['pipe','pipe','pipe'],
});
const sql=(source,db=database)=>docker(['psql','-U','supabase_admin','-d',db,'-X','-qAt','-v','ON_ERROR_STOP=1'],source).trim();
const quote=value=>"'"+String(value).replaceAll("'","''")+"'";
const ident=value=>'"'+String(value).replaceAll('"','""')+'"';
const setup=(db,extensionSql,platform)=>{
  sql(extensionSql,db);
  sql(platform.split('\n').filter(line=>!line.startsWith('CREATE TRIGGER ')&&!line.startsWith('CREATE POLICY ')
    &&!line.trimStart().startsWith('SET log_min_messages')).join('\n'),db);
  sql('create publication supabase_realtime;',db);
};
let created=false,candidateCreated=false;
const candidateDb=database+'_candidate';
try {
  sql('create database '+database+' template template0;','postgres');created=true;
  const extensions=snapshot.extensions.filter(([name])=>!['plpgsql','pg_cron'].includes(name));
  const extensionSql=extensions.map(([name,,schema])=>
    'create schema if not exists '+ident(schema)+'; create extension if not exists '+ident(name)+' with schema '+ident(schema)+';'
  ).join('\n');
  const platform=docker(['pg_dump','-U','postgres','-d','postgres','--schema-only','--schema=auth',
    '--schema=storage','--schema=realtime','--no-owner','--no-privileges','--no-comments']);
  setup(database,extensionSql,platform);
  const supplement=readFileSync(new URL('../supabase/baseline/schema-supplement.sql',import.meta.url),'utf8')
    .split('-- AFTER_PUBLIC_SCHEMA');
  sql(supplement[0]);
  const payload=quote(JSON.stringify(snapshot.ddl));
  const result=sql(`
    set check_function_bodies=off;
    set search_path=pg_catalog,public;
    create temp table schema_work(id bigint generated always as identity,phase integer,name text,statement text,
      done boolean default false,error text,applied_order integer);
    insert into schema_work(phase,name,statement)
      select (v->>0)::integer,v->>1,v->>2 from jsonb_array_elements(${payload}::jsonb) v;
    do $restore$
    declare r record; progress integer; applied integer:=0;
    begin
      loop
        progress:=0;
        for r in select id,statement from schema_work where not done order by phase,name loop
          begin
            execute r.statement;
            applied:=applied+1;
            update schema_work set done=true,error=null,applied_order=applied where id=r.id;
            progress:=progress+1;
          exception when others then
            update schema_work set error=sqlstate||': '||sqlerrm where id=r.id;
          end;
        end loop;
        exit when progress=0 or not exists(select 1 from schema_work where not done);
      end loop;
    end $restore$;
    select jsonb_build_object('total',count(*),'failed',count(*) filter(where not done),
      'order',coalesce((select jsonb_agg(id order by applied_order) from schema_work where done),'[]'::jsonb),
      'errors',coalesce((select jsonb_agg(to_jsonb(e)) from
        (select phase,name,error from schema_work where not done order by phase,name limit 20)e),'[]'::jsonb))
    from schema_work;
  `);
  const summary=JSON.parse(result);
  const order=summary.order;
  delete summary.order;
  console.log(JSON.stringify(summary,null,2));
  if(summary.failed)process.exitCode=1;
  else {
    sql(supplement[1]);
    console.log('Complementos de búsqueda e integraciones restaurados.');
    const exportQuery=readFileSync(new URL('./export-public-schema.sql',import.meta.url),'utf8');
    const restored=JSON.parse(sql(exportQuery));
    const entries=rows=>new Map(rows.map(([phase,name,statement])=>[phase+'|'+statement,{phase,name}]));
    const original=entries(snapshot.ddl),copy=entries(restored.ddl);
    const missing=[...original].filter(([key])=>!copy.has(key)).map(([,value])=>value);
    const extra=[...copy].filter(([key])=>!original.has(key)).map(([,value])=>value);
    console.log('Comparación DDL canónica:',JSON.stringify({
      missing:missing.length,extra:extra.length,missingExamples:missing.slice(0,12),extraExamples:extra.slice(0,12)
    }));
    if(process.env.SCHEMA_DDL_DIFF) {
      const {writeFileSync}=await import('node:fs');
      const pairs=missing.map(({phase,name})=>[phase,name,
        snapshot.ddl.find(x=>x[0]===phase&&x[1]===name)?.[2],
        restored.ddl.find(x=>x[0]===phase&&x[1]===name)?.[2]]);
      writeFileSync(process.env.SCHEMA_DDL_DIFF,JSON.stringify(pairs),{mode:0o600});
    }
    if(process.argv[3]) {
      const inventory=readFileSync(new URL('./schema-inventory.sql',import.meta.url),'utf8')
        .replace('select kind,name,md5(definition) as fingerprint from objects order by kind,name;',
          'select jsonb_agg(jsonb_build_array(kind,name,md5(definition)) order by kind,name)::text from objects;');
      const actual=JSON.parse(sql(inventory));
      const expected=JSON.parse(readFileSync(process.argv[3],'utf8'));
      const map=rows=>new Map(rows.map(([kind,name,hash])=>[kind+'|'+name,hash]));
      const a=map(actual),e=map(expected),kinds=new Set([...a.keys(),...e.keys()].map(k=>k.split('|')[0]));
      const differences={};
      for(const kind of kinds){
        const keys=[...new Set([...a.keys(),...e.keys()])].filter(k=>k.startsWith(kind+'|'));
        const diff=keys.filter(k=>a.get(k)!==e.get(k));
        differences[kind]={count:diff.length,examples:diff.slice(0,5)};
      }
      console.log('Comparación de huellas:',JSON.stringify(differences,null,2));
    }
    if(process.env.SCHEMA_WRITE_CANDIDATE==='1'){
      const reviewedPolicies=new Set([
        'chat_messages.Borrar mensajes de chats propios','chat_messages.Enviar mensajes como remitente',
        'chat_messages.Mensajes visibles para participantes del chat','chats.Actualizar chats como participante',
        'chats.Borrar chats como participante','chats.Chats visibles para participantes','chats.Crear chats como participante'
      ]);
      const normalize=value=>value.replace(/[()\s]/g,'');
      const reviewed=missing.every(({phase,name})=>{
        const a=snapshot.ddl.find(x=>x[0]===phase&&x[1]===name)?.[2];
        const b=restored.ddl.find(x=>x[0]===phase&&x[1]===name)?.[2];
        return phase===85&&reviewedPolicies.has(name)&&a&&b&&normalize(a)===normalize(b);
      })&&extra.length===missing.length&&extra.every(x=>x.phase===85&&reviewedPolicies.has(x.name));
      if(!reviewed)throw new Error('El DDL restaurado difiere del catálogo de origen.');
      const {writeFileSync}=await import('node:fs');
      const preflight=`-- Candidata local. No aplicar a una base existente.
begin;
do $guard$ begin
  if exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace
    where n.nspname='public' and c.relkind in ('r','p','v','m')
      and not exists(select 1 from pg_depend d where d.classid='pg_class'::regclass and d.objid=c.oid and d.deptype='e'))
    or to_regnamespace('seller_transition') is not null
    or exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
      where n.nspname='public' and not exists(select 1 from pg_depend d
        where d.classid='pg_proc'::regclass and d.objid=p.oid and d.deptype='e'))
  then raise exception 'La línea base requiere un esquema de aplicación vacío.'; end if;
end $guard$;
set check_function_bodies=off;
set search_path=pg_catalog,public;
`;
      const ordered=order.map(id=>snapshot.ddl[id-1][2]).join('\n\n');
      const candidate=preflight+supplement[0]+'\n'+ordered+'\n'+supplement[1]+'\ncommit;\n';
      if(/-----BEGIN [A-Z ]*PRIVATE KEY-----|\b(?:sk_live_|sb_secret_|whsec_|ghp_|AKIA)[A-Za-z0-9_-]{12,}|\beyJ[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{15,}|[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(candidate))
        throw new Error('Posible secreto o correo literal en la candidata.');
      sql('create database '+candidateDb+' template template0;','postgres');candidateCreated=true;
      setup(candidateDb,extensionSql,platform);
      sql(candidate,candidateDb);
      const reloaded=JSON.parse(sql(exportQuery,candidateDb));
      const reloadedEntries=entries(reloaded.ddl);
      if([...original.keys()].some(k=>!reloadedEntries.has(k)&&
        ![...reviewedPolicies].some(name=>k.startsWith('85|')&&original.get(k)?.name===name))
        ||[...reloadedEntries.keys()].some(k=>!original.has(k)&&
          ![...reviewedPolicies].some(name=>k.startsWith('85|')&&reloadedEntries.get(k)?.name===name)))
        throw new Error('La candidata SQL no reproduce el DDL validado.');
      writeFileSync(new URL('../supabase/baseline/current-schema-candidate.sql',import.meta.url),candidate,{mode:0o600});
      writeFileSync(new URL('../supabase/baseline/requirements.json',import.meta.url),
        JSON.stringify({format:1,extensions:snapshot.extensions,publicDdlSha256:schemaFingerprint(snapshot.ddl)},null,2)+'\n');
      console.log('Candidata SQL restaurada y escrita localmente.');
    }
    if(process.env.SCHEMA_CHECK_STAGE14==='1'){
      for(const path of ['../supabase/migrations/2027-01-23-location-edit-forward.sql',
        '../supabase/migrations/2027-01-22-stage14-advertising-prepaid.sql']){
        sql(readFileSync(new URL(path,import.meta.url),'utf8'));
        console.log('Migración compatible en base vacía:',path);
      }
      const flags=JSON.parse(sql(`select jsonb_build_object('enabled',enabled,'simulation_allowed',simulation_allowed,
        'accounts',(select count(*) from public.advertising_accounts)) from public.advertising_settings;`));
      console.log('Estado financiero local:',JSON.stringify(flags));
      if(flags.enabled||flags.simulation_allowed||flags.accounts!==0)throw new Error('Estado financiero inesperado.');
    }
  }
} finally {
  if(candidateCreated)sql('drop database '+candidateDb+';','postgres');
  if(created)sql('drop database '+database+';','postgres');
}
