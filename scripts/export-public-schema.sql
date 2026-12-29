-- Solo catálogo. Ejecutar sobre una sesión con acceso al catálogo de Supabase.
-- No consulta filas de las tablas de la aplicación.
set search_path=pg_catalog;
with
rels as (
  select c.* from pg_class c join pg_namespace n on n.oid=c.relnamespace
  where n.nspname='public' and not exists (
    select 1 from pg_depend d where d.classid='pg_class'::regclass and d.objid=c.oid and d.deptype='e')
),
funcs as (
  select p.* from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='public' and p.prokind in ('f','p')
    and not exists (select 1 from pg_depend d where d.classid='pg_proc'::regclass and d.objid=p.oid and d.deptype='e')
),
cols as (
  select a.*,pg_get_expr(d.adbin,d.adrelid) as expr
  from pg_attribute a left join pg_attrdef d on d.adrelid=a.attrelid and d.adnum=a.attnum
  where a.attnum>0 and not a.attisdropped
),
seqs as (
  select c.*,s.seqtypid,s.seqstart,s.seqincrement,s.seqmax,s.seqmin,s.seqcache,s.seqcycle
  from rels c join pg_sequence s on s.seqrelid=c.oid
),
ddl(phase,name,statement) as (
  select 10,t.typname,format('create type public.%I as enum (%s);',t.typname,
    (select string_agg(quote_literal(e.enumlabel),',' order by e.enumsortorder) from pg_enum e where e.enumtypid=t.oid))
  from pg_type t join pg_namespace n on n.oid=t.typnamespace
  where n.nspname='public' and t.typtype='e'
  union all
  select 15,t.typname,format('create domain public.%I as %s%s%s;',t.typname,format_type(t.typbasetype,t.typtypmod),
    case when t.typnotnull then ' not null' else '' end,
    case when t.typdefault is not null then ' default '||t.typdefault else '' end)
  from pg_type t join pg_namespace n on n.oid=t.typnamespace where n.nspname='public' and t.typtype='d'
  union all
  select 20,s.relname,format('create sequence public.%I as %s increment by %s minvalue %s maxvalue %s start with %s cache %s %s;',
    s.relname,format_type(s.seqtypid,null),s.seqincrement,s.seqmin,s.seqmax,s.seqstart,s.seqcache,case when s.seqcycle then 'cycle' else 'no cycle' end)
  from seqs s where not exists(select 1 from pg_depend d where d.classid='pg_class'::regclass and d.objid=s.oid and d.deptype='i')
  union all
  select 30,c.relname,format('create table public.%I (%s);',c.relname,coalesce((
    select string_agg(format('%I %s%s%s',a.attname,format_type(a.atttypid,a.atttypmod),
      case when a.attidentity<>'' then format(' generated %s as identity (sequence name %s)',
        case a.attidentity when 'a' then 'always' else 'by default' end,
        pg_get_serial_sequence(format('public.%I',c.relname),a.attname))
        when a.attgenerated<>'' then ' generated always as ('||a.expr||') stored' else '' end,
      case when a.attnotnull then ' not null' else '' end),',' order by a.attnum)
    from cols a where a.attrelid=c.oid),'')) from rels c where c.relkind='r' and not c.relispartition
  union all
  select 40,p.proname||'('||pg_get_function_identity_arguments(p.oid)||')',pg_get_functiondef(p.oid)||';'
  from funcs p
  union all
  select 50,c.relname||'.'||a.attname,format('alter table public.%I alter column %I set default %s;',c.relname,a.attname,a.expr)
  from rels c join cols a on a.attrelid=c.oid
  where c.relkind='r' and a.expr is not null and a.attidentity='' and a.attgenerated=''
  union all
  select 51,s.relname,format('alter sequence public.%I owned by public.%I.%I;',s.relname,c.relname,a.attname)
  from seqs s join pg_depend d on d.classid='pg_class'::regclass and d.objid=s.oid and d.deptype='a'
  join rels c on c.oid=d.refobjid join cols a on a.attrelid=c.oid and a.attnum=d.refobjsubid
  union all
  select 60,c.relname||'.'||k.conname,format('alter table public.%I add constraint %I %s;',c.relname,k.conname,pg_get_constraintdef(k.oid,true))
  from pg_constraint k join rels c on c.oid=k.conrelid where k.contype<>'f'
  union all
  select 65,c.relname,pg_get_indexdef(c.oid)||';' from rels c where c.relkind='i'
    and not exists(select 1 from pg_constraint k where k.conindid=c.oid)
  union all
  select 70,c.relname||'.'||k.conname,format('alter table public.%I add constraint %I %s;',c.relname,k.conname,pg_get_constraintdef(k.oid,true))
  from pg_constraint k join rels c on c.oid=k.conrelid where k.contype='f'
  union all
  select 75,c.relname,format('create %sview public.%I%s as %s%s;',case when c.relkind='m' then 'materialized ' else '' end,
    c.relname,case when c.reloptions is not null then ' with ('||array_to_string(c.reloptions,',')||')' else '' end,
    pg_get_viewdef(c.oid,true),case when c.relkind='m' then ' with no data' else '' end)
  from rels c where c.relkind in ('v','m')
  union all
  select 80,c.relname||'.'||t.tgname,pg_get_triggerdef(t.oid,true)||';'
  from pg_trigger t join rels c on c.oid=t.tgrelid where not t.tgisinternal
  union all
  select 85,c.relname||'.'||p.polname,format('create policy %I on public.%I as %s for %s to %s%s%s;',
    p.polname,c.relname,case when p.polpermissive then 'permissive' else 'restrictive' end,
    case p.polcmd when '*' then 'all' when 'r' then 'select' when 'a' then 'insert' when 'w' then 'update' when 'd' then 'delete' end,
    (select string_agg(case when r=0 then 'public' else quote_ident(pg_get_userbyid(r)) end,',') from unnest(p.polroles) r),
    case when p.polqual is not null then ' using ('||pg_get_expr(p.polqual,p.polrelid)||')' else '' end,
    case when p.polwithcheck is not null then ' with check ('||pg_get_expr(p.polwithcheck,p.polrelid)||')' else '' end)
  from pg_policy p join rels c on c.oid=p.polrelid
  union all
  select 90,c.relname,format('alter table public.%I %s row level security;%s',c.relname,
    case when c.relrowsecurity then 'enable' else 'disable' end,
    case when c.relforcerowsecurity then format(' alter table public.%I force row level security;',c.relname) else '' end)
  from rels c where c.relkind in ('r','p') and c.relrowsecurity
  union all
  select 91,c.relname,format('alter %s public.%I owner to %I;',case when c.relkind='S' then 'sequence'
    when c.relkind='m' then 'materialized view' when c.relkind='v' then 'view' else 'table' end,c.relname,pg_get_userbyid(c.relowner))
  from rels c where c.relkind in ('r','p','v','m','S')
  union all
  select 92,p.proname||'('||pg_get_function_identity_arguments(p.oid)||')',format('alter %s public.%I(%s) owner to %I;',
    case when p.prokind='p' then 'procedure' else 'function' end,p.proname,pg_get_function_identity_arguments(p.oid),pg_get_userbyid(p.proowner))
  from funcs p
  union all
  select 93,c.relname,format('revoke all on %s public.%I from public,anon,authenticated,service_role;',
    case when c.relkind='S' then 'sequence' else 'table' end,c.relname)
  from rels c where c.relkind in ('r','p','v','m','S')
  union all
  select 94,c.relname||'.'||x.privilege_type||'.'||x.grantee,format('grant %s on %s public.%I to %s%s;',
    x.privilege_type,case when c.relkind='S' then 'sequence' else 'table' end,c.relname,
    case when x.grantee=0 then 'public' else quote_ident(pg_get_userbyid(x.grantee)) end,
    case when x.is_grantable then ' with grant option' else '' end)
  from rels c cross join lateral aclexplode(coalesce(c.relacl,acldefault(case when c.relkind='S' then 'S'::"char" else 'r'::"char" end,c.relowner))) x
  where c.relkind in ('r','p','v','m','S')
  union all
  select 95,p.proname||'('||pg_get_function_identity_arguments(p.oid)||')',format('revoke all on %s public.%I(%s) from public,anon,authenticated,service_role;',
    case when p.prokind='p' then 'procedure' else 'function' end,p.proname,pg_get_function_identity_arguments(p.oid))
  from funcs p
  union all
  select 96,p.proname||'('||pg_get_function_identity_arguments(p.oid)||').'||x.privilege_type||'.'||x.grantee,
    format('grant %s on %s public.%I(%s) to %s%s;',x.privilege_type,case when p.prokind='p' then 'procedure' else 'function' end,
      p.proname,pg_get_function_identity_arguments(p.oid),case when x.grantee=0 then 'public' else quote_ident(pg_get_userbyid(x.grantee)) end,
      case when x.is_grantable then ' with grant option' else '' end)
  from funcs p cross join lateral aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) x
)
select jsonb_build_object(
  'unsupported',coalesce((select jsonb_agg(relname) from rels where relispartition or relkind in ('p','f')), '[]'::jsonb),
  'extensions', (select jsonb_agg(jsonb_build_array(extname,extversion,extnamespace::regnamespace::text) order by extname) from pg_extension),
  'ddl',coalesce((select jsonb_agg(jsonb_build_array(phase,name,statement) order by phase,name) from ddl),'[]'::jsonb)
)::text as schema_export;
