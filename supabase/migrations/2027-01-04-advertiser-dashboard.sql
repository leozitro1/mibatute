begin;

create or replace function public.my_advertising_request(p_id uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  if auth.uid() is null then
    raise exception 'Inicia sesión para consultar tu anuncio.' using errcode='42501';
  end if;
  return (
    select (to_jsonb(r)-'reviewed_by') || jsonb_build_object('campaign',
      case when p.id is not null then jsonb_build_object(
        'title',p.texto,'description',p.descripcion,'brand',p.brand,'image',p.imagen_url,
        'mobile_image',p.mobile_image_url,'link',p.enlace,'price',p.price,
        'city',p.ad_city,'locality',p.ad_locality,
        'state',case when p.payment_confirmed_at is null then 'unpaid'
          when p.ad_time_left<=interval '0' or (p.activo and p.ends_at<=now()) then 'expired'
          when not p.activo then 'paused' when p.starts_at>now() then 'scheduled' else 'active' end,
        'impressions',p.impresiones,'clicks',p.clics,'trend',stats.trend
      ) end)
    from public.advertising_requests r
    left join public.patrocinadores p on p.request_id=r.id
    left join lateral (
      select jsonb_agg(jsonb_build_object('day',days.day,'impressions',coalesce(m.views,0),
        'clicks',coalesce(m.clicks,0)) order by days.day) as trend
      from generate_series(13,0,-1) offsets(days_ago)
      cross join lateral (select (now() at time zone 'America/Bogota')::date-offsets.days_ago as day) days
      left join lateral (
        select sum(impressions) as views,sum(clicks) as clicks
        from public.sponsor_daily_metrics
        where sponsor_id=p.id and day=days.day
      ) m on true
    ) stats on p.id is not null
    where r.id=p_id and r.owner_id=auth.uid()
  );
end;
$$;

notify pgrst,'reload schema';
commit;
