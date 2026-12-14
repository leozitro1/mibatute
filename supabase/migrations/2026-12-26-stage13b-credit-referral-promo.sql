begin;

-- Reuse the profile's existing balance RPC. Only its owner can see this flag.
create or replace function public.account_credit_status()
returns jsonb language plpgsql security definer set search_path='' as $$
declare donations jsonb; purchases jsonb; uid uuid:=auth.uid(); promo boolean;
begin
 donations:=public.donation_application_status();
 purchases:=public.sale_purchase_status();
 select exists(
   select 1 from public.market_commercial_settings c
   cross join lateral public.referral_capacity(uid,statement_timestamp()) u
   where c.referrals_enabled and public.referral_account_active(uid)
    and u.completed<c.referral_invitation_limit
    and u.earned+c.referral_reward<=c.referral_credit_limit
 ) into promo;
 return jsonb_build_object('balance',donations->'balance','donations',donations,'purchases',purchases,
  'showReferralPromo',promo);
end;
$$;

commit;
