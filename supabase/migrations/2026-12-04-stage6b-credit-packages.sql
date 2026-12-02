begin;

create table public.credit_packages (
 id uuid primary key default gen_random_uuid(),
 credits integer not null check(credits between 1 and 1000),
 price_cop integer check(price_cop between 1 and 20000000),
 active boolean not null default true,
 recommended boolean not null default false,
 sort_order integer not null default 0 check(sort_order between 0 and 10000),
 revision integer not null default 1,
 check((credits=1)=(price_cop is null))
);
create unique index credit_packages_active_quantity on public.credit_packages(credits) where active;
insert into public.credit_packages(credits,price_cop,sort_order,recommended) values
 (1,null,10,false),(5,11500,20,false),(10,22000,30,false),(20,42000,40,true),(50,100000,50,false),(100,187500,60,false);
alter table public.credit_packages enable row level security;
revoke all on public.credit_packages from public,anon,authenticated;

alter table public.wompi_topups
 drop constraint wompi_topups_credits_check,
 drop constraint wompi_topups_amount_in_cents_check,
 drop constraint wompi_topups_state_check,
 add constraint wompi_topups_credits_check check(credits between 1 and 1000),
 add constraint wompi_topups_amount_in_cents_check check(amount_in_cents>0),
 add constraint wompi_topups_state_check check(state in ('pending','approved','declined','voided','error','reversed')),
 add column package_id uuid references public.credit_packages(id),
 add column package_revision integer,
 add column list_price_cop bigint,
 add column request_id uuid;
create unique index wompi_topups_request on public.wompi_topups(usuario_id,request_id) where request_id is not null;

create table public.wompi_reconciliation_issues (
 id uuid primary key default gen_random_uuid(),
 reference text not null,
 transaction_id text not null,
 reason text not null,
 observed jsonb not null,
 created_at timestamptz not null default now(),
 unique(reference,transaction_id,reason)
);
alter table public.wompi_reconciliation_issues enable row level security;
revoke all on public.wompi_reconciliation_issues from public,anon,authenticated;

create function public.credit_package_quotes(p_include_inactive boolean DEFAULT false) returns setof jsonb
language sql stable security definer set search_path='' as $$
 select to_jsonb(p)||jsonb_build_object('totalCop',x.total,'listCop',x.list,
  'savingCop',x.list-x.total,'discountPct',round((x.list-x.total)*100.0/x.list,2),
  'unitCop',round(x.total::numeric/p.credits,2),'available',p.active and x.total<=x.list)
 from public.credit_packages p cross join public.market_commercial_settings c
 cross join lateral (select coalesce(p.price_cop,c.unit_price_cop) as total,
 (p.credits::bigint*c.unit_price_cop) as list) x
 where p_include_inactive or (p.active and x.total<=x.list)
 order by p.sort_order,p.credits,p.id;
$$;

create function public.wompi_credit_packages() returns setof jsonb
language sql stable security definer set search_path='' as $$
 select public.credit_package_quotes(false);
$$;

create function public.create_wompi_package_topup(p_package uuid,p_request uuid,p_revision integer,p_expected_cop integer,p_expected_list_cop bigint)
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); offer public.credit_packages%rowtype; r public.wompi_topups%rowtype;
 unit_price integer; total integer; list_price bigint;
begin
 if uid is null or p_request is null or not exists(select 1 from auth.users where id=uid and email_confirmed_at is not null)
  or exists(select 1 from public.usuarios where id=uid and (is_blocked or bloqueado or ban_until>now())) then
  raise exception 'Verifica tu cuenta antes de recargar.' using errcode='42501';
 end if;
 if current_setting('app.settings.wompi_test_credits',true) is distinct from 'on' then
  raise exception 'Sandbox no habilitado en esta base.' using errcode='42501';
 end if;
 perform pg_advisory_xact_lock(hashtextextended(uid::text,1313));
 select * into r from public.wompi_topups where usuario_id=uid and request_id=p_request;
 if found then
  if r.package_id is distinct from p_package or r.package_revision is distinct from p_revision
    or r.amount_in_cents::bigint is distinct from (p_expected_cop::bigint*100)
    or r.list_price_cop is distinct from p_expected_list_cop then
   raise exception 'La compra ya tiene un paquete confirmado.' using errcode='22023';
  end if;
  return to_jsonb(r);
 end if;
 select unit_price_cop into unit_price from public.market_commercial_settings for share;
 select * into offer from public.credit_packages where id=p_package and active for share;
 if not found then raise exception 'Paquete no disponible.' using errcode='22023'; end if;
 total:=coalesce(offer.price_cop,unit_price);
 list_price:=offer.credits::bigint*unit_price;
 if offer.revision is distinct from p_revision or total is distinct from p_expected_cop
  or list_price is distinct from p_expected_list_cop or total>list_price then
  raise exception 'El paquete cambió. Revisa el precio actualizado.' using errcode='22023';
 end if;
 insert into public.wompi_topups(usuario_id,reference,credits,amount_in_cents,environment,package_id,package_revision,list_price_cop,request_id)
 values(uid,'MB-'||gen_random_uuid(),offer.credits,total*100,'test',offer.id,offer.revision,list_price,p_request)
 returning * into r;
 return to_jsonb(r);
end;
$$;

create function public.staff_save_credit_package(p_id uuid,p_credits integer,p_price integer,p_discount numeric,p_active boolean,p_recommended boolean,p_sort integer,p_revision integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare previous public.credit_packages%rowtype; saved public.credit_packages%rowtype; base bigint;
begin
 perform public.staff_require('team');
 select unit_price_cop::bigint*p_credits into base from public.market_commercial_settings for share;
 if p_id is not null then
  select * into previous from public.credit_packages where id=p_id for update;
  if not found or previous.revision is distinct from p_revision then raise exception 'El paquete cambió. Actualiza el listado.';end if;
 end if;
 if p_credits=1 and (coalesce(p_discount,0)<>0 or p_price is not null) then
  raise exception 'El crédito individual usa el precio de la etapa 6A.';
 end if;
 if p_credits<>1 then
  if p_discount is not null then
   if p_discount<0 or p_discount>=100 or p_price is not null then raise exception 'Indica un precio o un descuento válido.';end if;
   p_price:=round(base*(100-p_discount)/100);
  end if;
  if p_price is null or p_price<=0 or p_price>base then raise exception 'El precio debe ser positivo y no superar el precio sin descuento.';end if;
 end if;
 if p_id is null then
  insert into public.credit_packages(credits,price_cop,active,recommended,sort_order)
  values(p_credits,p_price,p_active,p_recommended,p_sort) returning * into saved;
 else
  update public.credit_packages set credits=p_credits,price_cop=p_price,active=p_active,recommended=p_recommended,
   sort_order=p_sort,revision=revision+1 where id=p_id returning * into saved;
 end if;
 insert into public.staff_audit(actor_id,action,reason,changes)
 values(auth.uid(),'settings.credit_package','Configuración de paquete',jsonb_build_object('previous',to_jsonb(previous),'current',to_jsonb(saved)));
 return to_jsonb(saved);
end;
$$;

create function public.staff_credit_package_payments(p_state text default null,p_offset integer default 0)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 perform public.staff_require('team');
 return jsonb_build_object(
 'packages',(select coalesce(jsonb_agg(q),'[]') from public.credit_package_quotes(true) q),
 'orders',(select coalesce(jsonb_agg(to_jsonb(r) order by r.created_at desc,r.id desc),'[]') from
   (select id,reference,credits,package_id,amount_in_cents,environment,state,transaction_id,created_at,credited_at
    from public.wompi_topups where p_state is null or state=p_state order by created_at desc,id desc
    limit 25 offset greatest(p_offset,0)) r),
 'counts',(select coalesce(jsonb_object_agg(r.state,r.n),'{}') from
   (select state,count(*) n from public.wompi_topups group by state) r),
 'statistics',(select coalesce(jsonb_agg(to_jsonb(r)),'[]') from
   (select o.package_id,o.credits,o.environment,count(*) filter(where o.state='approved') purchases,
    coalesce(sum(o.amount_in_cents) filter(where o.state='approved'),0) revenue_cents,
    coalesce(sum(h.cantidad),0) credited
    from public.wompi_topups o
    left join lateral (select sum(cantidad) cantidad from public.cupos_historial
      where usuario_id=o.usuario_id and concepto='recarga_wompi' and referencia_id=o.id) h on true
    group by o.package_id,o.credits,o.environment) r),
 'issues',(select coalesce(jsonb_agg(to_jsonb(r) order by r.created_at desc),'[]') from
   (select * from public.wompi_reconciliation_issues order by created_at desc limit 50) r));
end;
$$;

create function public.reconcile_wompi_sandbox(p_order_reference text,p_provider_reference text,p_tx text,p_amount bigint,p_currency text,p_status text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r public.wompi_topups%rowtype; issue text; result jsonb;
begin
 if current_setting('app.settings.wompi_test_credits',true) is distinct from 'on' then
  raise exception 'Sandbox no habilitado en esta base.' using errcode='42501';
 end if;
 if p_tx is null or p_tx !~ '^[a-zA-Z0-9_-]{1,100}$' then raise exception 'Transacción inválida.';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_tx,616));
 select * into r from public.wompi_topups where reference=p_order_reference and environment='test';
 if found then
  perform pg_advisory_xact_lock(hashtextextended(r.usuario_id::text,1313));
  select * into r from public.wompi_topups where id=r.id for update;
 end if;
 issue:=case
  when r.id is null then 'unknown_reference'
  when p_order_reference is distinct from p_provider_reference then 'reference_mismatch'
  when r.amount_in_cents is distinct from p_amount then 'amount_mismatch'
  when r.currency is distinct from p_currency then 'currency_mismatch'
  when (r.transaction_id is not null and r.transaction_id<>p_tx)
    or exists(select 1 from public.wompi_topups where transaction_id=p_tx and id<>r.id) then 'transaction_conflict'
  when p_status is null or p_status not in ('PENDING','APPROVED','DECLINED','VOIDED','ERROR','REVERSED','REFUNDED') then 'unknown_status'
  when r.state='approved' and p_status in ('VOIDED','REVERSED','REFUNDED') then 'reversal_review'
  when r.state in ('declined','voided','error','reversed') and p_status='APPROVED' then 'status_conflict'
 end;
 if issue is not null then
  insert into public.wompi_reconciliation_issues(reference,transaction_id,reason,observed)
  values(coalesce(p_order_reference,''),p_tx,issue,jsonb_build_object('providerReference',p_provider_reference,
   'expectedAmount',r.amount_in_cents,'receivedAmount',p_amount,'currency',p_currency,'status',p_status))
  on conflict do nothing;
  if issue='reversal_review' then update public.wompi_topups set state='reversed' where id=r.id; end if;
  return jsonb_build_object('accepted',issue='reversal_review','issue',issue);
 end if;
 if p_status='APPROVED' then
  result:=public.credit_wompi_topup(r.reference,p_tx,p_amount::integer,p_currency,'test');
 elsif r.state='pending' then
  update public.wompi_topups set transaction_id=p_tx,state=case when p_status in ('REFUNDED','REVERSED') then 'reversed'
   else lower(p_status) end where id=r.id;
 end if;
 return coalesce(result,'{}')||jsonb_build_object('accepted',true);
end;
$$;

revoke all on function public.credit_package_quotes(boolean),public.wompi_credit_packages(),public.create_wompi_package_topup(uuid,uuid,integer,integer,bigint),
 public.staff_save_credit_package(uuid,integer,integer,numeric,boolean,boolean,integer,integer),public.staff_credit_package_payments(text,integer),
 public.reconcile_wompi_sandbox(text,text,text,bigint,text,text) from public,anon,authenticated;
grant execute on function public.wompi_credit_packages() to anon,authenticated;
grant execute on function public.create_wompi_package_topup(uuid,uuid,integer,integer,bigint),public.staff_save_credit_package(uuid,integer,integer,numeric,boolean,boolean,integer,integer),
 public.staff_credit_package_payments(text,integer) to authenticated;
grant execute on function public.reconcile_wompi_sandbox(text,text,text,bigint,text,text) to service_role;
revoke execute on function public.create_wompi_topup(integer,text) from authenticated;

notify pgrst,'reload schema';
commit;
