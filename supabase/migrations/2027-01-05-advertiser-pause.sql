begin;

alter table public.patrocinadores add column if not exists paused_by_advertiser boolean not null default false;

create or replace function public.clear_advertiser_pause()
returns trigger language plpgsql set search_path='' as $$
begin
  if new.activo then new.paused_by_advertiser:=false; end if;
  return new;
end;
$$;
drop trigger if exists clear_advertiser_pause on public.patrocinadores;
create trigger clear_advertiser_pause before update of activo on public.patrocinadores
for each row execute function public.clear_advertiser_pause();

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
        'can_resume',p.paused_by_advertiser
      ) end) order by r.created_at desc,r.id)
    from (select * from public.advertising_requests where owner_id=uid order by created_at desc,id limit 5 offset (page-1)*5) r
    left join public.patrocinadores p on p.request_id=r.id
  ),'[]'::jsonb),'page',page,'pageCount',greatest(1,ceil(total/5.0)::integer),'total',total);
end;
$$;

create or replace function public.my_toggle_advertising_campaign(p_id uuid,p_active boolean,p_version timestamptz)
returns void language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); campaign_id uuid;
begin
  if uid is null or not exists(select 1 from auth.users where id=uid and email_confirmed_at is not null)
    or exists(select 1 from public.usuarios where id=uid and (is_blocked or bloqueado or ban_until>now())) then
    raise exception 'Se requiere una cuenta confirmada y activa.' using errcode='42501';
  end if;
  update public.patrocinadores p
    set activo=p_active,paused_by_advertiser=not p_active,updated_at=clock_timestamp()
    from public.advertising_requests r
    where r.id=p_id and r.status='approved' and r.owner_id=uid and p.request_id=r.id
      and p.payment_confirmed_at is not null and p.updated_at=p_version
      and ((p_active and not p.activo and p.paused_by_advertiser and p.ad_time_left>interval '0')
        or (not p_active and p.activo and coalesce(p.starts_at,now())<=now() and p.ends_at>now()))
    returning p.id into campaign_id;
  if not found then raise exception 'El anuncio no está disponible para esta acción. Actualiza la lista.'; end if;
  insert into public.staff_audit(actor_id,action,target_id,reason,changes)
    values(uid,'sponsor.save',campaign_id,case when p_active then 'Reactivación por el anunciante' else 'Pausa por el anunciante' end,
      jsonb_build_object('activo',p_active));
end;
$$;
revoke all on function public.clear_advertiser_pause() from public,anon,authenticated;
revoke all on function public.my_toggle_advertising_campaign(uuid,boolean,timestamptz) from public,anon;
grant execute on function public.my_toggle_advertising_campaign(uuid,boolean,timestamptz) to authenticated;

notify pgrst,'reload schema';
commit;
