-- Solo lectura. Las definiciones se devuelven como huellas, sin filas ni cuerpos SQL.
with objects(kind,name,definition) as (
  select 'relation',c.relname,concat_ws('|',c.relkind,c.relrowsecurity,c.relforcerowsecurity,
    c.relpersistence,c.reloptions::text,coalesce(c.relacl::text,''))
  from pg_class c join pg_namespace n on n.oid=c.relnamespace
  where n.nspname='public' and c.relkind in ('r','p','v','m','S')
  union all
  select 'column',c.relname||'.'||a.attname,concat_ws('|',a.attnum,format_type(a.atttypid,a.atttypmod),
    a.attnotnull,a.attidentity,a.attgenerated,pg_get_expr(d.adbin,d.adrelid))
  from pg_attribute a join pg_class c on c.oid=a.attrelid join pg_namespace n on n.oid=c.relnamespace
  left join pg_attrdef d on d.adrelid=a.attrelid and d.adnum=a.attnum
  where n.nspname='public' and c.relkind in ('r','p','v','m') and a.attnum>0 and not a.attisdropped
  union all
  select 'constraint',c.relname||'.'||k.conname,pg_get_constraintdef(k.oid,true)
  from pg_constraint k join pg_class c on c.oid=k.conrelid join pg_namespace n on n.oid=c.relnamespace
  where n.nspname='public'
  union all
  select 'index',c.relname,pg_get_indexdef(c.oid)
  from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind in ('i','I')
  union all
  select 'trigger',c.relname||'.'||t.tgname,pg_get_triggerdef(t.oid,true)||'|'||t.tgenabled::text
  from pg_trigger t join pg_class c on c.oid=t.tgrelid join pg_namespace n on n.oid=c.relnamespace
  where n.nspname='public' and not t.tgisinternal
  union all
  select 'policy',c.relname||'.'||p.polname,concat_ws('|',p.polcmd,p.polpermissive,
    (select string_agg(case when r=0 then 'public' else pg_get_userbyid(r) end,',' order by r)
      from unnest(p.polroles) r),pg_get_expr(p.polqual,p.polrelid),pg_get_expr(p.polwithcheck,p.polrelid))
  from pg_policy p join pg_class c on c.oid=p.polrelid join pg_namespace n on n.oid=c.relnamespace
  where n.nspname='public'
  union all
  select 'function',p.proname||'('||pg_get_function_identity_arguments(p.oid)||')',
    pg_get_functiondef(p.oid)||'|'||coalesce(p.proacl::text,'')||'|'||pg_get_userbyid(p.proowner)
  from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='public' and p.prokind in ('f','p')
  union all
  select 'view',c.relname,pg_get_viewdef(c.oid,true)
  from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind in ('v','m')
  union all
  select 'extension',extname,extversion||'|'||extnamespace::regnamespace::text from pg_extension
)
select kind,name,md5(definition) as fingerprint from objects order by kind,name;
