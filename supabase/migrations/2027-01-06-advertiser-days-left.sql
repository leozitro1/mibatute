begin;

create or replace function public.my_advertising_requests(p_page integer default 1)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=auth.uid(); total integer; page integer;
begin
  if uid is null then raise exception 'Inicia sesión para consultar tus anuncios.' using errcode='42501'; end if;
  select count(*) into total from public.advertising_requests where owner_id=uid;
  page:=least(greatest(coalesce(p_page,1),1),greatest(1,ceil(total/5.0)::integer));
  return jsonb_build_object('rows',coalesce((
    select jsonb_agg((to_jsonb(r)-'reviewed_by')||jsonb_build_object('campaign',
      case when p.id is not null then jsonb_build_object(
        'version',p.updated_at,
        'state',case when p.payment_confirmed_at is null then 'unpaid'
          when p.ad_time_left<=interval '0' or (p.activo and p.ends_at<=now()) then 'expired'
          when not p.activo then 'paused' when p.starts_at>now() then 'scheduled' else 'active' end,
        'seconds_left',case when p.payment_confirmed_at is not null then
          greatest(0,extract(epoch from case
            when p.activo and p.ends_at is not null then p.ends_at-greatest(now(),coalesce(p.starts_at,now()))
            else p.ad_time_left end)
          ) end,
        'can_resume',p.paused_by_advertiser
      ) end) order by r.created_at desc,r.id)
    from (select * from public.advertising_requests where owner_id=uid order by created_at desc,id limit 5 offset (page-1)*5) r
    left join public.patrocinadores p on p.request_id=r.id
  ),'[]'::jsonb),'page',page,'pageCount',greatest(1,ceil(total/5.0)::integer),'total',total);
end;
$$;

notify pgrst,'reload schema';
commit;
