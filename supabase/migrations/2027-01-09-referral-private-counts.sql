begin;

create or replace function public.my_referrals() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=auth.uid(); cfg public.market_commercial_settings;
 used bigint; usage record; eligible boolean; share_token uuid; checked_at timestamptz:=statement_timestamp();
begin
 if uid is null then raise exception 'Inicia sesión.' using errcode='42501'; end if;
 select * into strict cfg from public.market_commercial_settings;
 select * into strict usage from public.referral_capacity(uid,checked_at);
 eligible:=cfg.referrals_enabled and public.referral_account_active(uid);
 if eligible then
  select token into share_token from public.referral_invitations
   where inviter_id=uid order by ordinal limit 1;
 end if;
 select count(*) into used from public.referral_registrations where inviter_id=uid;
 return jsonb_build_object('enabled',cfg.referrals_enabled,'eligible',eligible,'token',share_token,
  'available',case when eligible then greatest(0,least(
    cfg.referral_invitation_limit-usage.completed,(cfg.referral_credit_limit-usage.earned)/cfg.referral_reward
   )-usage.pending) else 0 end,
  'pending',usage.pending,'confirmed',usage.completed,'earned',usage.earned,
  'limit',cfg.referral_credit_limit,'invitationLimit',cfg.referral_invitation_limit,
  'reward',cfg.referral_reward,'used',used,'history','[]'::jsonb,
  'balance',(select saldo from public.cupos where usuario_id=uid));
end;
$$;

notify pgrst,'reload schema';
commit;
