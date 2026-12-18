begin;
create function public.support_inbox(p_staff boolean,p_search text,p_page integer,p_status text,p_quick text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 uid uuid:=auth.uid();
 term text:=left(btrim(coalesce(p_search,'')),120);
 quick text:=coalesce(p_quick,'priority');
 total integer;
 page integer;
 rows jsonb;
begin
 if uid is null or p_staff is distinct from true then raise exception 'Acceso exclusivo del equipo.' using errcode='42501'; end if;
 perform public.staff_require('access');
 if coalesce(p_status,'all') not in ('all','open','closed') or quick not in ('priority','unread','unanswered','recent','oldest') then
  raise exception 'Filtro inválido.';
 end if;
 with matching as materialized (
  select t.id,t.subject,t.updated_at,t.created_at,t.last_author,t.user_hidden_at,t.closed_at,
   coalesce(u.nombre,'Usuario') as user_name,
   t.last_user_seq>coalesce(sr.last_seen_seq,0) as unread,
   t.closed_at is null and t.last_author='user' as unanswered
  from public.support_threads t
  left join public.usuarios u on u.id=t.user_id
  left join public.support_staff_reads sr on sr.thread_id=t.id and sr.staff_id=uid
  where (coalesce(p_status,'all')='all' or (p_status='open' and t.closed_at is null) or (p_status='closed' and t.closed_at is not null))
    and (term='' or position(lower(term) in lower(t.subject||' '||coalesce(u.nombre,'')))>0)
    and (quick<>'unread' or t.last_user_seq>coalesce(sr.last_seen_seq,0))
    and (quick<>'unanswered' or (t.closed_at is null and t.last_author='user'))
 ), totals as (select count(*)::integer as count from matching),
 bounds as (select count,least(greatest(coalesce(p_page,1),1),greatest(1,ceil(count/20.0)::integer)) as actual_page from totals),
 ordered as (
  select m.*,row_number() over (order by
   case when quick='priority' then m.unanswered end desc nulls last,
   case when quick='oldest' then m.updated_at end asc nulls last,
   case when quick<>'oldest' then m.updated_at end desc nulls last,m.id) as position
  from matching m
 )
 select b.count,b.actual_page,coalesce((select jsonb_agg(to_jsonb(o)-'position' order by o.position)
  from ordered o where o.position between (b.actual_page-1)*20+1 and b.actual_page*20),'[]'::jsonb)
 into total,page,rows from bounds b;
 return jsonb_build_object('rows',rows,'total',total,'page',page,'pages',greatest(1,ceil(total/20.0)::integer),'next_thread_at',null);
end;
$$;
revoke all on function public.support_inbox(boolean,text,integer,text,text) from public,anon;
grant execute on function public.support_inbox(boolean,text,integer,text,text) to authenticated;
notify pgrst,'reload schema';
commit;
