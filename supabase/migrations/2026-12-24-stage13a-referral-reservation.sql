begin;

-- Derive availability from the existing attribution timestamp. No sweep or new rows.

create function public.referral_reservation_deadline(p_attributed_at timestamptz) returns timestamptz
language sql immutable strict set search_path='' as $$
 select p_attributed_at + interval '72 hours'
$$;

create function public.referral_link_available_at(p_token uuid,p_checked_at timestamptz) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(
  select 1 from public.referral_invitations i cross join public.market_commercial_settings c
  where i.token=p_token and i.confirmed_at is null
   and (i.invitee_id is null or public.referral_reservation_deadline(i.attributed_at)<=p_checked_at)
   and c.referrals_enabled and public.referral_account_active(i.inviter_id)
   and (select coalesce(sum(r.awarded),0) from public.referral_invitations r
     where r.inviter_id=i.inviter_id)+c.referral_reward<=c.referral_credit_limit
   and i.ordinal<=c.referral_invitation_limit
 );
$$;

-- Keep the same public RPC and expose only a boolean.
create or replace function public.referral_link_available(p_token uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select public.referral_link_available_at(p_token,statement_timestamp())
$$;

create or replace function public.my_referrals() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=auth.uid(); cfg public.market_commercial_settings; earned integer; used integer;
 activity jsonb; pending integer; confirmed integer; eligible boolean;
begin
 if uid is null then raise exception 'Inicia sesión.' using errcode='42501'; end if;
 select * into strict cfg from public.market_commercial_settings;
 eligible:=cfg.referrals_enabled and public.referral_account_active(uid);
 select count(*),coalesce(sum(awarded),0),count(*) filter(where confirmed_at is null),
  count(*) filter(where confirmed_at is not null),coalesce(jsonb_agg(jsonb_build_object(
    'createdAt',created_at,'credits',awarded,
    'status',case when reversed_at is not null then 'reversed' when awarded>0 then 'complete'
      when blocked_reason is not null then 'blocked'
      when invitee_id is not null and public.referral_reservation_deadline(attributed_at)>statement_timestamp()
       then 'awaiting' else 'pending' end,
    'reservedUntil',case when confirmed_at is null and invitee_id is not null
      and public.referral_reservation_deadline(attributed_at)>statement_timestamp()
      then public.referral_reservation_deadline(attributed_at) end,
    'token',case when eligible and public.referral_link_available(token) then token end
  ) order by created_at,token),'[]'::jsonb)
 into used,earned,pending,confirmed,activity
 from public.referral_invitations where inviter_id=uid;
 return jsonb_build_object('enabled',cfg.referrals_enabled,'eligible',eligible,
  'available',case when eligible and earned+cfg.referral_reward<=cfg.referral_credit_limit
    then greatest(cfg.referral_invitation_limit-used,0) else 0 end,
  'pending',pending,'confirmed',confirmed,'earned',earned,
  'limit',cfg.referral_credit_limit,'invitationLimit',cfg.referral_invitation_limit,
  'reward',cfg.referral_reward,'history',activity,
  'balance',(select saldo from public.cupos where usuario_id=uid));
end;
$$;

create or replace function public.capture_referral_signup() returns trigger
language plpgsql security definer set search_path='' as $$
declare code text:=new.raw_user_meta_data->>'referral_token'; link uuid;
 acceptance jsonb:=new.raw_user_meta_data->'legal_acceptance';
 cfg public.market_commercial_settings; invitation public.referral_invitations; checked_at timestamptz;
begin
 if code is null or length(code)<>36 or code!~*'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    or new.email_confirmed_at is not null or nullif(btrim(new.email),'') is null
    or coalesce(new.is_anonymous,false) then return new; end if;
 link:=code::uuid;

 select * into strict cfg from public.market_commercial_settings for share;
 if not cfg.referrals_enabled then return new; end if;
 select * into invitation from public.referral_invitations where token=link for update;
 -- Measure after locking, so a transaction that waited sees the current deadline.
 checked_at:=clock_timestamp();
 if invitation.inviter_id is null or invitation.inviter_id=new.id
    or not public.referral_link_available_at(link,checked_at)
    or exists(select 1 from auth.users u where u.id=invitation.inviter_id and lower(btrim(u.email))=lower(btrim(new.email)))
    or not exists(select 1 from public.legal_consents c where c.user_id=new.id and c.source in ('registration','testing')
      and c.adult_confirmed and c.version=acceptance->>'terms_version' and c.version=acceptance->>'privacy_version'
      and acceptance->'terms_accepted'='true'::jsonb and acceptance->'privacy_accepted'='true'::jsonb) then return new; end if;
 update public.referral_invitations set invitee_id=new.id,attributed_at=checked_at where token=link;
 return new;
end;
$$;

create or replace function public.confirm_referral_signup() returns trigger
language plpgsql security definer set search_path='' as $$
declare invitation public.referral_invitations; cfg public.market_commercial_settings;
 reason text; earned integer; reward integer; checked_at timestamptz;
begin
 select * into invitation from public.referral_invitations where invitee_id=new.id and confirmed_at is null;
 if not found then return new; end if;
 select * into strict cfg from public.market_commercial_settings for share;
 -- The inviter lock serializes awards from different invitations and generation.
 if invitation.inviter_id is not null then
  perform pg_advisory_xact_lock(hashtextextended(invitation.inviter_id::text,132013));
 end if;
 select * into invitation from public.referral_invitations
  where invitee_id=new.id and confirmed_at is null for update;
 if not found then return new; end if;
 checked_at:=clock_timestamp();
 -- Leave an expired invitation unused. Only a later signup may replace the reservation.
 if public.referral_reservation_deadline(invitation.attributed_at)<=checked_at then return new; end if;
 select coalesce(sum(awarded),0) into earned from public.referral_invitations where inviter_id=invitation.inviter_id;
 reason:=case
  when not cfg.referrals_enabled then 'paused'
  when not public.referral_account_active(invitation.inviter_id) or not public.referral_account_active(new.id)
    or invitation.inviter_id=new.id then 'account'
  when not exists(select 1 from public.legal_consents c where c.user_id=new.id and c.source in ('registration','testing')
      and c.adult_confirmed) then 'consent'
  when earned+cfg.referral_reward>cfg.referral_credit_limit then 'credit_limit'
  when invitation.ordinal>cfg.referral_invitation_limit then 'invitation_limit'
 end;
 reward:=case when reason is null then cfg.referral_reward else 0 end;
 update public.referral_invitations set confirmed_at=checked_at,blocked_reason=reason,awarded=reward
 where token=invitation.token;

 if reward>0 then
  insert into public.cupos(usuario_id,saldo) values(invitation.inviter_id,reward)
    on conflict(usuario_id) do update set saldo=public.cupos.saldo+excluded.saldo,updated_at=now();
  insert into public.cupos_historial(usuario_id,cantidad,concepto,referencia_id)
    values(invitation.inviter_id,reward,'recompensa_referido',invitation.token);
  perform public.append_activity_notification(invitation.inviter_id,'referral-'||invitation.token,
    'credits_received',case when reward=1 then '¡Ganaste 1 crédito!' else '¡Ganaste '||reward||' créditos!' end,
    p_detail=>'Una persona se registró en Mercaremate utilizando tu invitación.');
 end if;
 return new;
end;
$$;

revoke all on function public.referral_reservation_deadline(timestamptz),
 public.referral_link_available_at(uuid,timestamptz) from public,anon,authenticated;

notify pgrst,'reload schema';
commit;
