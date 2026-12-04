begin;

alter table public.market_commercial_settings
 add column free_inventory_units integer not null default 1 check(free_inventory_units between 1 and 5),
 add column inventory_unlock_cost integer not null default 1 check(inventory_unlock_cost between 1 and 100);
alter table public.sale_inventory_settings
 add constraint sale_inventory_settings_max_five check(units_limit<=5);
-- Existing cycles retain their original limits and counters.
alter table public.articulos add column inventory_unlocked boolean not null default true;
alter table public.article_publication_credits add column inventory_unlocked boolean not null default false;

create function public.sale_inventory_manage(p_article uuid,p_action text,p_quantity integer,p_use_credit boolean,
 p_expected_cycle integer,p_max_cost integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); a public.articulos%rowtype; cfg jsonb; cap integer; cost integer; balance integer;
begin
 if uid is null or public.account_publications_paused(uid)
    or seller_transition.offer_paused('venta',uid)
    or not exists(select 1 from auth.users where id=uid and email_confirmed_at is not null) then
  raise exception 'Cuenta de vendedor no habilitada.' using errcode='42501';
 end if;
 if p_action is distinct from 'unlock' or p_quantity is null or p_quantity<1 then
  raise exception 'Movimiento de inventario inválido.';
 end if;
 perform pg_advisory_xact_lock(hashtextextended(uid::text,1313));
 select * into a from public.articulos where id=p_article and owner_id=uid and mode='venta' for update;
 if not found then raise exception 'Publicación ajena o inexistente.' using errcode='42501';end if;
 if p_expected_cycle is distinct from a.inventory_cycle then
  return jsonb_build_object('code','INVENTORY_CYCLE_CHANGED','article',to_jsonb(a));
 end if;
 if a.inventory_unlocked then
  return jsonb_build_object('article',to_jsonb(a),'alreadyUnlocked',true);
 end if;
 if a.status not in ('disponible','pausado')
    or a.estado not in ('disponible','pausado')
    or coalesce(a.publication_expires_at,a.created_at+interval '60 days')<=now()
    or (a.inventory_available=0 and a.inventory_added>=a.inventory_limit)
    or exists(select 1 from public.sale_inventory_cycles c
      where c.article_id=a.id and c.cycle=a.inventory_cycle and c.commitment_closed)
    or exists(select 1 from public.sale_dispute_holds h where h.articulo_id=a.id) then
  raise exception 'Este ciclo no admite un desbloqueo. Renueva si ha finalizado.';
 end if;
 perform 1 from public.market_commercial_settings for share;
 perform 1 from public.sale_inventory_settings for share;
 cfg:=public.market_commercial_config();
 cap:=(cfg->>'units_limit')::integer;
 cost:=(cfg->>'inventory_unlock_cost')::integer;
 if p_quantity>cap-a.inventory_added then raise exception 'La cantidad supera el máximo acumulado del ciclo.';end if;
 select coalesce((select saldo from public.cupos where usuario_id=uid),0) into balance;
 if not coalesce(p_use_credit,false) or p_max_cost is null or cost>p_max_cost then
  return jsonb_build_object('code','CONFIRM_INVENTORY_UNLOCK','cost',cost,'balance',balance,'unitsLimit',cap);
 end if;
 update public.cupos set saldo=saldo-cost,updated_at=now() where usuario_id=uid and saldo>=cost returning saldo into balance;
 if not found then return jsonb_build_object('code','INSUFFICIENT_CREDITS');end if;
 insert into public.cupos_historial(usuario_id,cantidad,concepto,referencia_id)
 values(uid,-cost,'desbloqueo_inventario',a.id);
 update public.articulos set inventory_limit=cap,inventory_unlocked=true where id=a.id;
 update public.sale_inventory_cycles set unit_limit=cap where article_id=a.id and cycle=a.inventory_cycle;
 return public.sale_inventory_manage(a.id,'add',p_quantity,false)
    ||jsonb_build_object('cost',cost,'balance',balance);
end;
$$;
revoke all on function public.sale_inventory_manage(uuid,text,integer,boolean,integer,integer) from public,anon,authenticated;
grant execute on function public.sale_inventory_manage(uuid,text,integer,boolean,integer,integer) to authenticated;

do $$
declare d text; original text;
begin
 original:=pg_get_functiondef('public.sale_inventory_manage(uuid,text,integer,boolean)'::regprocedure);
 d:=replace(original,$old$if a.status not in ('disponible','pausado') then$old$,
  $new$if a.status not in ('disponible','pausado')
   and not (p_action='withdraw' and a.status='vencido') then$new$);
 if d=original then raise exception 'Cambió la gestión de inventario';end if;
 execute d;

 original:=pg_get_functiondef('public.guard_sale_inventory_columns()'::regprocedure);
 d:=replace(original,'(new.inventory_cycle,new.inventory_limit,','(new.inventory_unlocked,new.inventory_cycle,new.inventory_limit,');
 d:=replace(d,'(old.inventory_cycle,old.inventory_limit,','(old.inventory_unlocked,old.inventory_cycle,old.inventory_limit,');
 d:=replace(d,'  new.inventory_limit:=public.sale_inventory_limit();',$new$
  new.inventory_unlocked:=coalesce((select p.inventory_unlocked from public.article_publication_credits p
    where p.article_id=new.id and p.usuario_id=new.owner_id),true);
  new.inventory_limit:=public.sale_inventory_limit();
  if not new.inventory_unlocked then
   new.inventory_limit:=least(new.inventory_limit,(select free_inventory_units from public.market_commercial_settings));
  end if;$new$);
 d:=replace(d,'  new.inventory_cycle:=null;', '  new.inventory_unlocked:=false;new.inventory_cycle:=null;');
 if d=original or strpos(d,'p.inventory_unlocked')=0 then raise exception 'Cambió la protección de inventario';end if;
 execute d;

 original:=pg_get_functiondef('public.staff_set_commercial_config(jsonb)'::regprocedure);
 d:=replace(original,' publication_days=(p_config->>''publication_days'')::integer,',$new$
 free_inventory_units=coalesce((p_config->>'free_inventory_units')::integer,free_inventory_units),
 inventory_unlock_cost=coalesce((p_config->>'inventory_unlock_cost')::integer,inventory_unlock_cost),
 publication_days=(p_config->>'publication_days')::integer,$new$);
 if d=original then raise exception 'Cambió la configuración comercial';end if;
 execute d;

 original:=pg_get_functiondef('public.publish_article_with_credit(jsonb,uuid,boolean)'::regprocedure);
 d:=replace(original,'charge integer:=0;', 'charge integer:=0; unlock_cost integer:=0;');
 d:=replace(d,'  select nombre into display_name from public.usuarios where id=uid;',$new$
  if p_article->>'mode'='venta' and charge=0
     and (p_article->>'inventory_added')::integer > least((s->>'free_inventory_units')::integer,(s->>'units_limit')::integer)
     and (p_article->>'inventory_added')::integer <= (s->>'units_limit')::integer then
   unlock_cost:=(s->>'inventory_unlock_cost')::integer;
   if coalesce((p_article->>'max_inventory_unlock_cost')::integer,-1)<unlock_cost then
    return s||jsonb_build_object('success',false,'code','INVENTORY_UNLOCK_REQUIRED','error','Confirma el desbloqueo de inventario.');
   end if;
   update public.cupos set saldo=saldo-unlock_cost,updated_at=now()
    where usuario_id=uid and saldo>=unlock_cost returning saldo into balance;
   if not found then
    return s||jsonb_build_object('success',false,'code','INSUFFICIENT_CREDITS','error','No tienes créditos suficientes para desbloquear el inventario.');
   end if;
   insert into public.cupos_historial(usuario_id,cantidad,concepto,referencia_id)
    values(uid,-unlock_cost,'desbloqueo_inventario',p_request_id);
  end if;
  select nombre into display_name from public.usuarios where id=uid;$new$);
 d:=replace(d,'(article_id,usuario_id,cost,publication_ready) values(p_request_id,uid,charge,true)',
  '(article_id,usuario_id,cost,publication_ready,inventory_unlocked) values(p_request_id,uid,charge,true,charge>0 or unlock_cost>0)');
 d:=replace(d,'''alreadyExists'',false,''cost'',charge,''balance''','''alreadyExists'',false,''cost'',charge+unlock_cost,''unlockCost'',unlock_cost,''balance''');
 if d=original or strpos(d,'charge>0 or unlock_cost>0')=0 then raise exception 'Cambió el RPC de publicación';end if;
 execute d;

 original:=pg_get_functiondef('public.publish_article_with_credit(jsonb,uuid,boolean,boolean)'::regprocedure);
 d:=replace(original,'  if (p_article->>''max_credit_cost'')::integer < publication_cost+feature_cost then',$new$
  if p_article->>'mode'='venta' and publication_cost=0
     and (p_article->>'inventory_added')::integer > least((quote->>'free_inventory_units')::integer,(quote->>'units_limit')::integer)
     and (p_article->>'inventory_added')::integer <= (quote->>'units_limit')::integer then
   inventory_cost:=(quote->>'inventory_unlock_cost')::integer;
   if coalesce((p_article->>'max_inventory_unlock_cost')::integer,-1)<inventory_cost then
    return quote||jsonb_build_object('success',false,'code','INVENTORY_UNLOCK_REQUIRED','error','Confirma el desbloqueo de inventario.');
   end if;
  end if;
  if (p_article->>'max_credit_cost')::integer < publication_cost+feature_cost+inventory_cost then$new$);
 d:=replace(d,'publication_cost integer:=0;', 'publication_cost integer:=0; inventory_cost integer:=0;');
 d:=replace(d,'balance<publication_cost+feature_cost','balance<publication_cost+feature_cost+inventory_cost');
 d:=replace(d,'''cost'',publication_cost+feature_cost','''cost'',publication_cost+feature_cost+inventory_cost');
 if d=original or strpos(d,'inventory_cost:=(quote')=0 then raise exception 'Cambió la publicación con destacado';end if;
 execute d;

 original:=pg_get_functiondef('public.renew_sale_article(uuid,integer,integer,boolean,integer)'::regprocedure);
 d:=replace(original,'p_max_cost integer DEFAULT NULL::integer)', 'p_max_cost integer, p_unlock boolean)');
 d:=replace(d,'cost integer;', 'cost integer; unlock_cost integer:=0; included integer;');
 d:=replace(d,' deadline:=(quote->>''featureUntil'')::timestamptz;',$new$
 included:=least(cap,(quote->>'free_inventory_units')::integer);
 if cost=0 and p_quantity>included then
  unlock_cost:=(quote->>'inventory_unlock_cost')::integer;
  if not coalesce(p_unlock,false) then
   return jsonb_build_object('code','CONFIRM_INVENTORY_UNLOCK','cost',unlock_cost,'balance',quote->'balance',
    'unitsLimit',cap,'carried',carried,'expiresAt',quote->'featureUntil');
  end if;
 elsif cost=0 then
  cap:=included;
 end if;
 deadline:=(quote->>'featureUntil')::timestamptz;$new$);
 d:=replace(d,'or cost>p_max_cost','or cost+unlock_cost>p_max_cost');
 d:=replace(d,'''CONFIRM_RENEWAL'',''cost'',cost,','''CONFIRM_RENEWAL'',''cost'',cost+unlock_cost,''unlockCost'',unlock_cost,');
 d:=replace(d,' if cost>0 then
  update public.cupos set saldo=saldo-cost,',$new$ if cost+unlock_cost>0 then
  update public.cupos set saldo=saldo-cost-unlock_cost,$new$);
 d:=replace(d,'saldo>=cost returning saldo','saldo>=cost+unlock_cost returning saldo');
 d:=replace(d,'  insert into public.cupos_historial(usuario_id,cantidad,concepto,referencia_id) values(uid,-cost,''renovacion_venta'',a.id);',$new$
  insert into public.cupos_historial(usuario_id,cantidad,concepto,referencia_id)
   values(uid,-(cost+unlock_cost),case when cost>0 then 'renovacion_venta' else 'desbloqueo_inventario' end,a.id);$new$);
 d:=replace(d,'inventory_limit=cap,inventory_added=p_quantity,','inventory_limit=cap,inventory_unlocked=(cost>0 or unlock_cost>0),inventory_added=p_quantity,');
 d:=replace(d,'''cost'',cost,''balance'',balance','''cost'',cost+unlock_cost,''unlockCost'',unlock_cost,''balance'',balance');
 if d=original or strpos(d,'p_unlock boolean')=0 or strpos(d,'saldo=saldo-cost-unlock_cost')=0 then raise exception 'Cambió el RPC de renovación';end if;
 execute d;
end
$$;

revoke all on function public.renew_sale_article(uuid,integer,integer,boolean,integer,boolean) from public,anon,authenticated;
grant execute on function public.renew_sale_article(uuid,integer,integer,boolean,integer,boolean) to authenticated;

create or replace function public.renew_sale_article(p_article uuid,p_quantity integer,p_expected_cycle integer,
 p_confirm boolean,p_max_cost integer default null)
returns jsonb language sql security definer set search_path='' as $$
 select public.renew_sale_article(p_article,p_quantity,p_expected_cycle,p_confirm,p_max_cost,false)
$$;

notify pgrst,'reload schema';
commit;
