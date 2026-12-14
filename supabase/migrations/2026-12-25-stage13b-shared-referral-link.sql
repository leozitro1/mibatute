begin;

-- Hold attribution writers while copying the legacy rows. Link tokens stay live
-- as aliases; the first token is the only one returned to its owner.
set local lock_timeout='5s';
lock table auth.users in share row exclusive mode;
lock table public.referral_invitations in exclusive mode;

create table public.referral_registrations (
 id uuid primary key default gen_random_uuid(),
 inviter_id uuid references auth.users(id) on delete set null,
 invitee_id uuid unique references auth.users(id) on delete set null,
 attributed_at timestamptz not null default clock_timestamp(),
 confirmed_at timestamptz,
 blocked_reason text check (blocked_reason in ('paused','account','consent','credit_limit','invitation_limit')),
 awarded integer not null default 0 check (awarded between 0 and 100),
 reversed_at timestamptz,
 check (inviter_id is distinct from invitee_id or invitee_id is null),
 check (awarded=0 or (confirmed_at is not null and blocked_reason is null)),
 check (blocked_reason is null or confirmed_at is not null),
 check (reversed_at is null or awarded>0)
);
alter table public.referral_registrations enable row level security;
revoke all on public.referral_registrations from public,anon,authenticated;
create index referral_registrations_inviter_history
 on public.referral_registrations(inviter_id,attributed_at desc,id);

-- Keep legacy ledger and notification reference IDs, including reversed awards.
insert into public.referral_registrations
 (id,inviter_id,invitee_id,attributed_at,confirmed_at,blocked_reason,awarded,reversed_at)
select token,inviter_id,invitee_id,attributed_at,confirmed_at,blocked_reason,awarded,reversed_at
from public.referral_invitations where attributed_at is not null;

create function public.referral_capacity(p_inviter uuid,p_checked_at timestamptz)
returns table(earned integer, completed integer, pending integer)
language sql stable security definer set search_path='' as $$
 select coalesce(sum(r.awarded),0)::integer,
  count(*) filter(where r.awarded>0)::integer,
  count(*) filter(where r.confirmed_at is null and r.invitee_id is not null
    and public.referral_reservation_deadline(r.attributed_at)>p_checked_at)::integer
 from public.referral_registrations r where r.inviter_id=p_inviter
$$;

create or replace function public.referral_link_available_at(p_token uuid,p_checked_at timestamptz)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(
  select 1 from public.referral_invitations i cross join public.market_commercial_settings c
  cross join lateral public.referral_capacity(i.inviter_id,p_checked_at) u
  where i.token=p_token and c.referrals_enabled and public.referral_account_active(i.inviter_id)
   and u.completed+u.pending<c.referral_invitation_limit
   and u.earned+(u.pending+1)*c.referral_reward<=c.referral_credit_limit
 )
$$;

create or replace function public.my_referrals() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=auth.uid(); cfg public.market_commercial_settings;
 activity jsonb; usage record; eligible boolean; share_token uuid; checked_at timestamptz:=statement_timestamp();
begin
 if uid is null then raise exception 'Inicia sesión.' using errcode='42501'; end if;
 select * into strict cfg from public.market_commercial_settings;
 select * into strict usage from public.referral_capacity(uid,checked_at);
 eligible:=cfg.referrals_enabled and public.referral_account_active(uid);
 if eligible then
  select token into share_token from public.referral_invitations
   where inviter_id=uid order by ordinal limit 1;
 end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',id,'createdAt',attributed_at,'credits',awarded,
  'status',case when reversed_at is not null then 'reversed' when awarded>0 then 'complete'
   when blocked_reason is not null then 'blocked'
   when invitee_id is null or public.referral_reservation_deadline(attributed_at)<=checked_at then 'expired'
   else 'awaiting' end,
  'reservedUntil',case when confirmed_at is null and invitee_id is not null
   and public.referral_reservation_deadline(attributed_at)>checked_at
   then public.referral_reservation_deadline(attributed_at) end
 ) order by attributed_at desc,id),'[]'::jsonb) into activity
 from (select * from public.referral_registrations where inviter_id=uid
       order by attributed_at desc,id limit 100) latest;
 return jsonb_build_object('enabled',cfg.referrals_enabled,'eligible',eligible,'token',share_token,
  'available',case when eligible then greatest(0,least(
    cfg.referral_invitation_limit-usage.completed,(cfg.referral_credit_limit-usage.earned)/cfg.referral_reward
   )-usage.pending) else 0 end,
  'pending',usage.pending,'confirmed',usage.completed,'earned',usage.earned,
  'limit',cfg.referral_credit_limit,'invitationLimit',cfg.referral_invitation_limit,
  'reward',cfg.referral_reward,'history',activity,
  'balance',(select saldo from public.cupos where usuario_id=uid));
end;
$$;

-- Preserve the RPC signature for clients already open during deployment.
create or replace function public.create_referral_invitation(p_request uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); cfg public.market_commercial_settings; share_token uuid;
begin
 if uid is null or p_request is null then raise exception 'Solicitud no válida.' using errcode='42501'; end if;
 select * into strict cfg from public.market_commercial_settings for share;
 perform pg_advisory_xact_lock(hashtextextended(uid::text,132013));
 if not cfg.referrals_enabled or not public.referral_account_active(uid) then
  raise exception 'El enlace de referidos no está disponible.' using errcode='42501';
 end if;
 select token into share_token from public.referral_invitations where inviter_id=uid order by ordinal limit 1;
 if not found then
  insert into public.referral_invitations(inviter_id,request_id,ordinal) values(uid,p_request,1)
   returning token into share_token;
 end if;
 return jsonb_build_object('token',share_token,'summary',public.my_referrals());
end;
$$;

create or replace function public.capture_referral_signup() returns trigger
language plpgsql security definer set search_path='' as $$
declare code text:=new.raw_user_meta_data->>'referral_token'; link uuid; inviter uuid;
 acceptance jsonb:=new.raw_user_meta_data->'legal_acceptance';
 cfg public.market_commercial_settings; checked_at timestamptz;
begin
 if code is null or length(code)<>36 or code!~*'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    or new.email_confirmed_at is not null or nullif(btrim(new.email),'') is null
    or coalesce(new.is_anonymous,false) then return new; end if;
 link:=code::uuid;
 select inviter_id into inviter from public.referral_invitations where token=link;
 if inviter is null or inviter=new.id then return new; end if;
 select * into strict cfg from public.market_commercial_settings for share;
 if not cfg.referrals_enabled then return new; end if;
 -- Shared with generation and confirmation. Every signup rechecks capacity after waiting.
 perform pg_advisory_xact_lock(hashtextextended(inviter::text,132013));
 checked_at:=clock_timestamp();
 if not public.referral_link_available_at(link,checked_at)
    or exists(select 1 from auth.users u where u.id=inviter and lower(btrim(u.email))=lower(btrim(new.email)))
    or not exists(select 1 from public.legal_consents c where c.user_id=new.id and c.source in ('registration','testing')
      and c.adult_confirmed and c.version=acceptance->>'terms_version' and c.version=acceptance->>'privacy_version'
      and acceptance->'terms_accepted'='true'::jsonb and acceptance->'privacy_accepted'='true'::jsonb) then return new; end if;
 insert into public.referral_registrations(inviter_id,invitee_id,attributed_at)
  values(inviter,new.id,checked_at) on conflict(invitee_id) do nothing;
 return new;
end;
$$;

create or replace function public.confirm_referral_signup() returns trigger
language plpgsql security definer set search_path='' as $$
declare registration public.referral_registrations; cfg public.market_commercial_settings;
 reason text; usage record; reward integer; checked_at timestamptz;
begin
 select * into registration from public.referral_registrations where invitee_id=new.id and confirmed_at is null;
 if not found then return new; end if;
 select * into strict cfg from public.market_commercial_settings for share;
 if registration.inviter_id is not null then
  perform pg_advisory_xact_lock(hashtextextended(registration.inviter_id::text,132013));
 end if;
 select * into registration from public.referral_registrations
  where invitee_id=new.id and confirmed_at is null for update;
 if not found then return new; end if;
 checked_at:=clock_timestamp();
 if public.referral_reservation_deadline(registration.attributed_at)<=checked_at then return new; end if;
 select * into strict usage from public.referral_capacity(registration.inviter_id,checked_at);
 reason:=case
  when not cfg.referrals_enabled then 'paused'
  when not public.referral_account_active(registration.inviter_id) or not public.referral_account_active(new.id)
    or registration.inviter_id=new.id then 'account'
  when not exists(select 1 from public.legal_consents c where c.user_id=new.id and c.source in ('registration','testing')
      and c.adult_confirmed) then 'consent'
  when usage.earned+cfg.referral_reward>cfg.referral_credit_limit then 'credit_limit'
  when usage.completed>=cfg.referral_invitation_limit then 'invitation_limit'
 end;
 reward:=case when reason is null then cfg.referral_reward else 0 end;
 update public.referral_registrations set confirmed_at=checked_at,blocked_reason=reason,awarded=reward
 where id=registration.id;
 if reward>0 then
  insert into public.cupos(usuario_id,saldo) values(registration.inviter_id,reward)
    on conflict(usuario_id) do update set saldo=public.cupos.saldo+excluded.saldo,updated_at=now();
  insert into public.cupos_historial(usuario_id,cantidad,concepto,referencia_id)
    values(registration.inviter_id,reward,'recompensa_referido',registration.id);
  perform public.append_activity_notification(registration.inviter_id,'referral-'||registration.id,
    'credits_received',case when reward=1 then '¡Ganaste 1 crédito!' else '¡Ganaste '||reward||' créditos!' end,
    p_detail=>'Una persona se registró en Mercaremate utilizando tu invitación.');
 end if;
 return new;
end;
$$;

create or replace function public.staff_referral_overview() returns jsonb
language plpgsql security definer set search_path='' as $$
declare cfg public.market_commercial_settings;
begin
 perform public.staff_require('team');
 select * into strict cfg from public.market_commercial_settings;
 return (select jsonb_build_object(
  'enabled',cfg.referrals_enabled,'invitationLimit',cfg.referral_invitation_limit,
  'reward',cfg.referral_reward,'creditLimit',cfg.referral_credit_limit,
  'generated',(select count(distinct inviter_id) from public.referral_invitations),
  'participants',(select count(distinct inviter_id) from public.referral_invitations),
  'pending',count(*) filter(where r.confirmed_at is null and r.inviter_id is not null
    and r.invitee_id is not null and public.referral_reservation_deadline(r.attributed_at)>statement_timestamp()),
  'completed',count(*) filter(where r.awarded>0),'attributed',count(*),
  'awarded',coalesce(sum(r.awarded),0),'reversed',coalesce(sum(r.awarded) filter(where r.reversed_at is not null),0),
  'atLimit',(select count(*) from (select inviter_id from public.referral_registrations where inviter_id is not null
    group by inviter_id having sum(awarded)>=cfg.referral_credit_limit or count(*) filter(where awarded>0)>=cfg.referral_invitation_limit) owners),
  'blocked',count(*) filter(where r.blocked_reason is not null),
  'conversion',coalesce(round(100.0*count(*) filter(where r.awarded>0)/nullif(count(*),0),2),0)
 ) from public.referral_registrations r);
end;
$$;

create or replace function public.staff_reverse_referral(p_token uuid,p_reason text) returns boolean
language plpgsql security definer set search_path='' as $$
declare registration public.referral_registrations;
begin
 perform public.staff_require('team');
 perform public.staff_require_recent_mfa();
 if p_reason is null or length(btrim(p_reason)) not between 10 and 500 then
  raise exception 'Indica el motivo documentado de la reversión.';
 end if;
 select * into registration from public.referral_registrations where id=p_token for update;
 if registration.awarded is null or registration.awarded=0 or registration.inviter_id is null then
  raise exception 'Recompensa no disponible.';
 end if;
 if registration.reversed_at is not null then return false; end if;
 update public.cupos set saldo=saldo-registration.awarded,updated_at=now()
 where usuario_id=registration.inviter_id and saldo>=registration.awarded;
 if not found then raise exception 'El saldo no alcanza. La reversión requiere revisión.'; end if;
 insert into public.cupos_historial(usuario_id,cantidad,concepto,referencia_id)
 values(registration.inviter_id,-registration.awarded,'reversion_referido',registration.id);
 update public.referral_registrations set reversed_at=now() where id=registration.id;
 insert into public.staff_audit(actor_id,action,reason,changes)
 values(auth.uid(),'referrals.reversal',btrim(p_reason),jsonb_build_object('invitation',p_token,'credits',registration.awarded));
 return true;
end;
$$;

revoke all on function public.referral_capacity(uuid,timestamptz) from public,anon,authenticated;
notify pgrst,'reload schema';
commit;
