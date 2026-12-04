begin;

alter table public.market_commercial_settings
 add column welcome_credit_amount integer not null default 2 check(welcome_credit_amount between 0 and 100);
alter table public.sale_welcome_entitlements
 add column pending_welcome_credits integer check(pending_welcome_credits between 0 and 100);

-- Null distinguishes historical accounts and grants already processed.
create or replace function public.snapshot_sale_welcome() returns trigger
language plpgsql security definer set search_path='' as $$
declare reward integer;
begin
 if tg_op='INSERT' then
  insert into public.sale_welcome_entitlements(owner_id,allowance,pending_welcome_credits)
   select new.id,welcome_allowance,welcome_credit_amount from public.market_commercial_settings
   on conflict(owner_id) do nothing;
 end if;
 if new.email_confirmed_at is null or nullif(trim(new.email),'') is null then return new; end if;

 select pending_welcome_credits into reward from public.sale_welcome_entitlements
  where owner_id=new.id for update;
 if reward is null then return new; end if;

 update public.sale_welcome_entitlements set pending_welcome_credits=null where owner_id=new.id;
 if reward>0 then
  insert into public.cupos(usuario_id,saldo) values(new.id,reward)
   on conflict(usuario_id) do update set saldo=public.cupos.saldo+excluded.saldo,updated_at=now();
  insert into public.cupos_historial(usuario_id,cantidad,concepto,referencia_id)
   values(new.id,reward,'creditos_bienvenida',new.id);
 end if;
 return new;
end;
$$;

create trigger snapshot_sale_welcome_confirmed after update of email_confirmed_at on auth.users
 for each row when (old.email_confirmed_at is null and new.email_confirmed_at is not null)
 execute function public.snapshot_sale_welcome();

-- Current cycle cost identifies paid cycles. Some older articles never recorded
-- a debit; keep those free without retroactive charges, including any overage.
create function public.sale_slot_counts(p_owner uuid,p_exclude uuid default null)
returns table(free_used integer,paid_used integer)
language sql stable security definer set search_path='' as $$
 select count(*) filter(where cost=0)::integer,count(*) filter(where cost>0)::integer
 from (
  select coalesce(c.credit_cost,p.cost,0) as cost
  from public.articulos a
  left join public.sale_inventory_cycles c on c.article_id=a.id and c.cycle=a.inventory_cycle
  left join public.article_publication_credits p on p.article_id=a.id
  where a.owner_id=p_owner and a.mode='venta' and a.id is distinct from p_exclude
   and coalesce(nullif(a.estado,''),a.status) not in ('eliminado','deleted','retirado','withdrawn','entregado','delivered','vendido','sold')
   and a.status not in ('eliminado','deleted','retirado','withdrawn','entregado','delivered','vendido','sold')
   and (
    a.inventory_reserved>0
    or (coalesce(a.publication_expires_at,a.created_at+interval '60 days')>now()
     and coalesce(nullif(a.estado,''),a.status) not in ('vencido','expired') and a.status not in ('vencido','expired')
     and (a.inventory_available>0 or
      (a.inventory_added<a.inventory_limit and not coalesce(c.commitment_closed,false))))
   )
 ) occupied
$$;
revoke all on function public.sale_slot_counts(uuid,uuid) from public,anon,authenticated;

-- Preserve the existing trigger guard and its protected call site. Validate the
-- slot with the same per-owner lock used by the publication and renewal RPCs.
create or replace function public.consume_sale_welcome(p_owner uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
 perform pg_advisory_xact_lock(hashtextextended(p_owner::text,1313));
 if (select free_used from public.sale_slot_counts(p_owner)) >=
    (select welcome_allowance from public.market_commercial_settings) then
  raise exception 'No tienes un cupo gratuito disponible.';
 end if;
end;
$$;

do $$
declare original text; updated text;
begin
 original:=pg_get_functiondef('public.sale_publication_status()'::regprocedure);
 updated:=replace(original,
  'entitlement public.sale_welcome_entitlements%rowtype;', 'slots record;');
 updated:=replace(updated,
  'select * into entitlement from public.sale_welcome_entitlements where owner_id=uid;
 remaining:=greatest(0,entitlement.allowance-entitlement.used);
 cfg:=public.market_commercial_config();',
  'cfg:=public.market_commercial_config();
 select * into slots from public.sale_slot_counts(uid);
 remaining:=greatest(0,(cfg->>''welcome_allowance'')::integer-slots.free_used);');
 updated:=replace(updated,
  '''freeLimit'',entitlement.allowance,''freeRemaining'',remaining',
  '''freeLimit'',cfg->''welcome_allowance'',''freeRemaining'',remaining,''freeUsed'',slots.free_used,''paidPublications'',slots.paid_used');
 if updated=original or strpos(updated,'entitlement.')>0 then raise exception 'Unexpected sale status definition'; end if;
 execute updated;

 original:=pg_get_functiondef('public.renew_sale_article(uuid,integer,integer,boolean,integer)'::regprocedure);
 updated:=replace(original,
  'cost:=case when (quote->>''requiresCredit'')::boolean then (quote->>''renewal_cost'')::integer else 0 end;',
  'cost:=case when coalesce((select credit_cost from public.sale_inventory_cycles
    where article_id=a.id and cycle=a.inventory_cycle),
    (select p.cost from public.article_publication_credits p where p.article_id=a.id),0)>0
    then (quote->>''renewal_cost'')::integer else 0 end;
 if cost=0 and (select free_used from public.sale_slot_counts(uid,a.id)) >= (quote->>''welcome_allowance'')::integer then
  return jsonb_build_object(''code'',''FREE_SLOT_UNAVAILABLE'',''quote'',quote);
 end if;');
 updated:=replace(updated,'  perform public.consume_sale_welcome(uid);','');
 if updated=original or strpos(updated,'FREE_SLOT_UNAVAILABLE')=0 or strpos(updated,'consume_sale_welcome')>0 then
  raise exception 'Unexpected renewal definition';
 end if;
 execute updated;

 original:=pg_get_functiondef('public.staff_set_commercial_config(jsonb)'::regprocedure);
 updated:=replace(original,
  'welcome_allowance=(p_config->>''welcome_allowance'')::integer,',
  'welcome_allowance=(p_config->>''welcome_allowance'')::integer,
 welcome_credit_amount=coalesce((p_config->>''welcome_credit_amount'')::integer,welcome_credit_amount),');
 updated:=replace(updated,'''current'',p_config','''current'',public.market_commercial_config()');
 if updated=original or strpos(updated,'welcome_credit_amount=')=0 then raise exception 'Unexpected settings definition'; end if;
 execute updated;
end
$$;

notify pgrst,'reload schema';
commit;
