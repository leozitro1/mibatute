begin;
create or replace function public.staff_advertising_requests(p_search text default '',p_page integer default 1,p_status text default '')
returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
  perform public.staff_require('sponsors');
  if not exists(select 1 from public.staff_accounts where user_id=auth.uid() and role='master' and active) then raise exception 'Solo Super Admin.' using errcode='42501';end if;
  if length(coalesce(p_search,''))>100 or coalesce(p_status,'') not in ('','pending','approved','rejected','changes_requested','paid','unpaid','active','paused','scheduled','expired') then raise exception 'Filtro no válido.';end if;
  with requests as materialized (
    select r.*,u.nombre as owner_name,
      case when p.id is null then null else jsonb_build_object('id',p.id,'payment_confirmed_at',p.payment_confirmed_at,
        'starts_at',p.starts_at,'ends_at',p.ends_at,'state',case when p.payment_confirmed_at is null then 'unpaid'
          when not p.activo then 'paused' when p.starts_at>now() then 'scheduled' when p.ends_at<=now() then 'expired' else 'active' end) end as campaign
    from public.advertising_requests r left join public.usuarios u on u.id=r.owner_id
    left join public.patrocinadores p on p.request_id=r.id
    where coalesce(trim(p_search),'')='' or strpos(lower(r.data->>'brand'),lower(trim(p_search)))>0 or strpos(lower(r.data->>'title'),lower(trim(p_search)))>0
  ), filtered as materialized (
    select * from requests r where case coalesce(p_status,'')
      when '' then true when 'paid' then r.status='approved' and r.campaign->>'payment_confirmed_at' is not null
      when 'unpaid' then r.status='approved' and r.campaign->>'payment_confirmed_at' is null
      when 'active' then r.status='approved' and r.campaign->>'state'='active'
      when 'paused' then r.status='approved' and r.campaign->>'state'='paused'
      when 'scheduled' then r.status='approved' and r.campaign->>'state'='scheduled'
      when 'expired' then r.status='approved' and r.campaign->>'state'='expired'
      else r.status=p_status end
  ), totals as (select count(*) as total,greatest(1,ceil(count(*)/10.0)::integer) as pages from filtered),
  paging as (select *,least(greatest(coalesce(p_page,1),1),pages) as page from totals)
  select jsonb_build_object('rows',coalesce((select jsonb_agg(to_jsonb(r) order by r.created_at desc,r.id) from
    (select * from filtered order by created_at desc,id limit 10 offset (select (page-1)*10 from paging)) r),'[]'::jsonb),
    'page',page,'pageCount',pages,'total',total) into result from paging;
  return result;
end;
$$;
revoke all on function public.staff_advertising_requests(text,integer,text) from public,anon;
grant execute on function public.staff_advertising_requests(text,integer,text) to authenticated;
notify pgrst,'reload schema';
commit;
