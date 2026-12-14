begin;

alter table public.market_commercial_settings
 add column referrals_enabled boolean not null default false,
 add column referral_invitation_limit integer not null default 6 check (referral_invitation_limit between 1 and 100),
 add column referral_reward integer not null default 1,
 add column referral_credit_limit integer not null default 6 check (referral_credit_limit between 1 and 100),
 add constraint referral_reward_fits_limit check (referral_reward between 1 and referral_credit_limit);

-- Preserve the projection used by existing clients.
create or replace function public.market_commercial_config() returns jsonb
language sql stable security definer set search_path='' as $$
 select (to_jsonb(c)-array['singleton','referrals_enabled','referral_invitation_limit','referral_reward','referral_credit_limit'])
  || jsonb_build_object('units_limit',i.units_limit)
 from public.market_commercial_settings c cross join public.sale_inventory_settings i
$$;

create table public.referral_invitations (
 token uuid primary key default gen_random_uuid(),
 inviter_id uuid references auth.users(id) on delete set null,
 invitee_id uuid unique references auth.users(id) on delete set null,
 request_id uuid not null,
 ordinal integer not null check (ordinal between 1 and 100),
 created_at timestamptz not null default now(),
 attributed_at timestamptz,
 confirmed_at timestamptz,
 blocked_reason text check (blocked_reason in ('paused','account','consent','credit_limit','invitation_limit')),
 awarded integer not null default 0 check (awarded between 0 and 100),
 reversed_at timestamptz,
 unique (inviter_id,request_id),
 unique (inviter_id,ordinal),
 check (inviter_id is distinct from invitee_id or invitee_id is null),
 check (invitee_id is null or attributed_at is not null),
 check (confirmed_at is null or attributed_at is not null),
 check (awarded = 0 or (confirmed_at is not null and blocked_reason is null)),
 check (blocked_reason is null or confirmed_at is not null),
 check (reversed_at is null or awarded > 0)
);
alter table public.referral_invitations enable row level security;
revoke all on public.referral_invitations from public,anon,authenticated;
create unique index referral_credit_movements_unique on public.cupos_historial(referencia_id,concepto)
 where concepto in ('recompensa_referido','reversion_referido');

create function public.referral_account_active(p_user uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(
  select 1 from auth.users u join public.usuarios p on p.id=u.id
  where u.id=p_user and u.email_confirmed_at is not null and nullif(btrim(u.email),'') is not null
   and not coalesce(u.is_anonymous,false)
   and (u.banned_until is null or u.banned_until<=now())
   and (p.ban_until is null or p.ban_until<=now())
   and not coalesce(p.is_blocked,false) and not coalesce(p.bloqueado,false)
   and not exists(select 1 from public.email_sanctions s
      where s.email_digest=public.sanction_email_digest(u.email)
        and s.revoked_at is null and s.expires_at>now())
 );
$$;

-- This projection exposes only whether an opaque invitation can be used.
create function public.referral_link_available(p_token uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(
  select 1 from public.referral_invitations i cross join public.market_commercial_settings c
  where i.token=p_token and i.invitee_id is null and i.confirmed_at is null
   and c.referrals_enabled and public.referral_account_active(i.inviter_id)
   and (select coalesce(sum(r.awarded),0) from public.referral_invitations r
     where r.inviter_id=i.inviter_id)+c.referral_reward<=c.referral_credit_limit
   and i.ordinal<=c.referral_invitation_limit
 );
$$;

create function public.my_referrals() returns jsonb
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
      when blocked_reason is not null then 'blocked' when invitee_id is not null then 'awaiting' else 'pending' end,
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

create function public.create_referral_invitation(p_request uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); cfg public.market_commercial_settings; link uuid; used integer; earned integer;
begin
 if uid is null or p_request is null then raise exception 'Solicitud no válida.' using errcode='42501'; end if;
 select * into strict cfg from public.market_commercial_settings for share;
 perform pg_advisory_xact_lock(hashtextextended(uid::text,132013));
 if not cfg.referrals_enabled or not public.referral_account_active(uid) then
  raise exception 'Las invitaciones no están disponibles.' using errcode='42501';
 end if;
 select token into link from public.referral_invitations where inviter_id=uid and request_id=p_request;
 if not found then
  select count(*),coalesce(sum(awarded),0) into used,earned from public.referral_invitations where inviter_id=uid;
  if used>=cfg.referral_invitation_limit or earned+cfg.referral_reward>cfg.referral_credit_limit then
   raise exception 'Has alcanzado el límite de invitaciones o créditos.';
  end if;
  insert into public.referral_invitations(inviter_id,request_id,ordinal) values(uid,p_request,used+1) returning token into link;
 end if;
 return jsonb_build_object('token',case when public.referral_link_available(link) then link end,'summary',public.my_referrals());
end;
$$;

-- Only INSERT of an Auth user may establish attribution. Metadata is an untrusted
-- token carrier and is never consulted again at confirmation.
create function public.capture_referral_signup() returns trigger
language plpgsql security definer set search_path='' as $$
declare code text:=new.raw_user_meta_data->>'referral_token'; link uuid;
 acceptance jsonb:=new.raw_user_meta_data->'legal_acceptance';
 cfg public.market_commercial_settings; invitation public.referral_invitations;
begin
 if code is null or length(code)<>36 or code!~*'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    or new.email_confirmed_at is not null or nullif(btrim(new.email),'') is null
    or coalesce(new.is_anonymous,false) then return new; end if;
 link:=code::uuid;
 if not public.referral_link_available(link) then return new; end if;
 select * into strict cfg from public.market_commercial_settings for share;
 if not cfg.referrals_enabled then return new; end if;
 select * into invitation from public.referral_invitations where token=link for update;
 if invitation.inviter_id is null or invitation.inviter_id=new.id or invitation.invitee_id is not null
    or not public.referral_link_available(link)
    or exists(select 1 from auth.users u where u.id=invitation.inviter_id and lower(btrim(u.email))=lower(btrim(new.email)))
    or not exists(select 1 from public.legal_consents c where c.user_id=new.id and c.source in ('registration','testing')
      and c.adult_confirmed and c.version=acceptance->>'terms_version' and c.version=acceptance->>'privacy_version'
      and acceptance->'terms_accepted'='true'::jsonb and acceptance->'privacy_accepted'='true'::jsonb) then return new; end if;
 update public.referral_invitations set invitee_id=new.id,attributed_at=now() where token=link;
 return new;
end;
$$;

create function public.confirm_referral_signup() returns trigger
language plpgsql security definer set search_path='' as $$
declare invitation public.referral_invitations; cfg public.market_commercial_settings;
 reason text; earned integer; reward integer;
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
 update public.referral_invitations set confirmed_at=now(),blocked_reason=reason,awarded=reward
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

-- Run after existing profile, consent and welcome triggers.
create trigger zz_capture_referral_signup after insert on auth.users
 for each row when (new.raw_user_meta_data ? 'referral_token') execute function public.capture_referral_signup();
create trigger zz_confirm_referral_signup after update of email_confirmed_at on auth.users
 for each row when (old.email_confirmed_at is null and new.email_confirmed_at is not null)
 execute function public.confirm_referral_signup();

-- The normal credit trigger remains the same for all other movements.
drop trigger notify_credits on public.cupos_historial;
create trigger notify_credits after insert on public.cupos_historial for each row
 when (new.concepto is distinct from 'recarga_wompi' and new.concepto is distinct from 'recompensa_referido')
 execute function public.record_activity_notification();

create function public.staff_referral_overview() returns jsonb
language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
 perform public.staff_require('team');
 select jsonb_build_object('enabled',c.referrals_enabled,'invitationLimit',c.referral_invitation_limit,
  'reward',c.referral_reward,'creditLimit',c.referral_credit_limit) into strict result
 from public.market_commercial_settings c;
 return result||(
  select jsonb_build_object('generated',count(*),'pending',count(*) filter(where confirmed_at is null and inviter_id is not null),
   'completed',count(*) filter(where awarded>0),'attributed',count(*) filter(where attributed_at is not null),
   'awarded',coalesce(sum(awarded),0),'reversed',coalesce(sum(awarded) filter(where reversed_at is not null),0),
   'participants',count(distinct inviter_id),
   'atLimit',(select count(*) from (select inviter_id from public.referral_invitations where inviter_id is not null
     group by inviter_id having sum(awarded)>=(result->>'creditLimit')::integer) eligible),
   'blocked',count(*) filter(where blocked_reason is not null),
   'conversion',coalesce(round(100.0*count(*) filter(where awarded>0)/nullif(count(*),0),2),0))
  from public.referral_invitations
 );
end;
$$;

create function public.staff_set_referral_config(p_enabled boolean,p_invitations integer,p_reward integer,p_limit integer)
returns void language plpgsql security definer set search_path='' as $$
declare previous jsonb;
begin
 perform public.staff_require('team');
 if p_enabled is null or p_invitations is null or p_reward is null or p_limit is null
    or p_invitations not between 1 and 100 or p_limit not between 1 and 100 or p_reward not between 1 and p_limit then
  raise exception 'Los créditos por referido deben caber en el máximo acumulado.';
 end if;
 select jsonb_build_object('enabled',referrals_enabled,'invitationLimit',referral_invitation_limit,
  'reward',referral_reward,'creditLimit',referral_credit_limit)
 into strict previous from public.market_commercial_settings for update;
 update public.market_commercial_settings set referrals_enabled=p_enabled,referral_invitation_limit=p_invitations,
  referral_reward=p_reward,referral_credit_limit=p_limit;
 insert into public.staff_audit(actor_id,action,reason,changes)
 values(auth.uid(),'settings.referrals','Configuración de referidos',jsonb_build_object('previous',previous,
  'current',jsonb_build_object('enabled',p_enabled,'invitationLimit',p_invitations,'reward',p_reward,'creditLimit',p_limit)));
end;
$$;

create function public.staff_reverse_referral(p_token uuid,p_reason text) returns boolean
language plpgsql security definer set search_path='' as $$
declare invitation public.referral_invitations;
begin
 perform public.staff_require('team');
 perform public.staff_require_recent_mfa();
 if p_reason is null or length(btrim(p_reason)) not between 10 and 500 then
  raise exception 'Indica el motivo documentado de la reversión.';
 end if;
 select * into invitation from public.referral_invitations where token=p_token for update;
 if invitation.awarded is null or invitation.awarded=0 or invitation.inviter_id is null then
  raise exception 'Recompensa no disponible.';
 end if;
 if invitation.reversed_at is not null then return false; end if;
 update public.cupos set saldo=saldo-invitation.awarded,updated_at=now()
 where usuario_id=invitation.inviter_id and saldo>=invitation.awarded;
 if not found then raise exception 'El saldo no alcanza. La reversión requiere revisión.'; end if;
 insert into public.cupos_historial(usuario_id,cantidad,concepto,referencia_id)
 values(invitation.inviter_id,-invitation.awarded,'reversion_referido',invitation.token);
 update public.referral_invitations set reversed_at=now() where token=p_token;
 insert into public.staff_audit(actor_id,action,reason,changes)
 values(auth.uid(),'referrals.reversal',btrim(p_reason),jsonb_build_object('invitation',p_token,'credits',invitation.awarded));
 return true;
end;
$$;

revoke all on function public.referral_account_active(uuid),public.referral_link_available(uuid),
 public.my_referrals(),public.create_referral_invitation(uuid),public.capture_referral_signup(),
 public.confirm_referral_signup(),public.staff_referral_overview(),
 public.staff_set_referral_config(boolean,integer,integer,integer),public.staff_reverse_referral(uuid,text)
 from public,anon,authenticated;
grant execute on function public.referral_link_available(uuid) to anon,authenticated;
grant execute on function public.my_referrals(),public.create_referral_invitation(uuid),public.staff_referral_overview(),
 public.staff_set_referral_config(boolean,integer,integer,integer),public.staff_reverse_referral(uuid,text) to authenticated;

notify pgrst,'reload schema';
commit;
