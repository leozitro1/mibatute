import {readFile,writeFile} from 'node:fs/promises';

const names=['2026-11-26-catalog-ad-page-size.sql','2026-11-27-advertising-requests.sql','2026-11-27-advertising-campaign-management.sql','2026-11-27-advertising-request-status.sql'];
const parts=[];
for(const name of names) {
  const sql=(await readFile(new URL(`../supabase/migrations/${name}`,import.meta.url),'utf8')).trim();
  if(!sql.startsWith('begin;')||!sql.endsWith('commit;'))throw new Error(`Revisar la transacción de ${name}`);
  parts.push(`-- ${name}\n${sql.slice(6,-7)}`);
}
const verify=`do $$begin
  if not exists(select 1 from pg_class where oid='public.advertising_requests'::regclass and relrowsecurity)
    or has_table_privilege('anon','public.advertising_requests','select')
    or has_table_privilege('authenticated','public.advertising_requests','select')
    or has_function_privilege('anon','public.staff_advertising_requests(text,integer,text)','execute')
    or has_function_privilege('anon','public.staff_prepare_advertising_campaign(uuid)','execute')
    or has_function_privilege('anon','public.staff_sponsor_report(uuid,integer)','execute') then
    raise exception 'Revisar los permisos privados de publicidad.';
  end if;
end;$$;`;
await writeFile(process.argv[2]||'/tmp/mibatute-advertising-production.sql',`begin;\n${parts.join('\n')}\n${verify}\ncommit;\n`,{flag:'wx',mode:0o600});
console.log('Transacción de publicidad preparada; no se modificó ninguna base de datos.');
