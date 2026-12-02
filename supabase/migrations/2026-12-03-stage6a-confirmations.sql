begin;

-- Use the quoted cost as a ceiling. A change in configuration or eligibility
-- while the confirmation is open must never increase the authorized charge.
create function public.renew_sale_article(p_article uuid,p_quantity integer,p_expected_cycle integer,p_confirm boolean,p_max_cost integer default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); a public.articulos%rowtype; quote jsonb; cap integer; cost integer;
 deadline timestamptz; balance integer; carried integer;
begin
 if uid is null or public.account_publications_paused(uid)
    or not exists(select 1 from auth.users where id=uid and email_confirmed_at is not null)
    or seller_transition.offer_paused('venta',uid) then
  raise exception 'Cuenta de vendedor no habilitada.' using errcode='42501';
 end if;
 perform pg_advisory_xact_lock(hashtextextended(uid::text,1313));
 select * into a from public.articulos where id=p_article and owner_id=uid and mode='venta' for update;
 if not found then raise exception 'Publicación ajena o inexistente.' using errcode='42501'; end if;
 if p_expected_cycle<a.inventory_cycle then
  return jsonb_build_object('article',to_jsonb(a),'alreadyRenewed',true);
 end if;
 if p_expected_cycle is distinct from a.inventory_cycle
    or a.status not in ('disponible','pausado','vencido')
    or a.inventory_reserved<>0 or a.buyer_id is not null
    or exists(select 1 from public.sale_dispute_holds where articulo_id=a.id)
    or exists(select 1 from public.chats where articulo_id=a.id and not direct_sale and status in ('pending','open')) then
  raise exception 'Resuelve la reserva o revisión antes de renovar.';
 end if;
 perform 1 from public.market_commercial_settings for share;
 perform 1 from public.sale_inventory_settings for share;
 if coalesce(a.publication_expires_at,a.created_at+interval '1440 hours')>now()
    and (a.inventory_available<>0 or a.inventory_added<a.inventory_limit) then
  raise exception 'Solo puedes renovar una publicación vencida o con el ciclo agotado.';
 end if;
 quote:=public.sale_publication_status();
 cap:=(quote->>'units_limit')::integer;
 carried:=a.inventory_available;
 if p_quantity is null or p_quantity not between greatest(1,carried) and cap then
  raise exception 'La cantidad debe incluir las % unidades disponibles y respetar el máximo de %.',carried,cap;
 end if;
 cost:=case when (quote->>'requiresCredit')::boolean then (quote->>'renewal_cost')::integer else 0 end;
 deadline:=(quote->>'featureUntil')::timestamptz;
 if not coalesce(p_confirm,false) or p_max_cost is null or cost>p_max_cost then
  return jsonb_build_object('code','CONFIRM_RENEWAL','cost',cost,'expiresAt',deadline,'carried',carried,'quote',quote);
 end if;
 if cost>0 then
  update public.cupos set saldo=saldo-cost,updated_at=now() where usuario_id=uid and saldo>=cost returning saldo into balance;
  if not found then return jsonb_build_object('code','INSUFFICIENT_CREDITS','quote',quote);end if;
  insert into public.cupos_historial(usuario_id,cantidad,concepto,referencia_id) values(uid,-cost,'renovacion_venta',a.id);
 else
  perform public.consume_sale_welcome(uid);
  balance:=(quote->>'balance')::integer;
 end if;
 insert into public.publication_republications(article_id,owner_id,republished_at,expires_at) values(a.id,uid,now(),deadline)
 on conflict(article_id) do update set republished_at=excluded.republished_at,expires_at=excluded.expires_at;
 update public.sale_inventory_cycles set ended_at=now() where article_id=a.id and cycle=a.inventory_cycle;
 insert into public.sale_inventory_cycles(article_id,cycle,unit_limit,credit_cost,expires_at)
 values(a.id,a.inventory_cycle+1,cap,cost,deadline);
 if carried>0 then
  insert into public.sale_inventory_movements(article_id,cycle,actor_id,kind,quantity)
  values(a.id,a.inventory_cycle,uid,'carry_out',carried),(a.id,a.inventory_cycle+1,uid,'carry_in',carried);
 end if;
 if p_quantity>carried then
  insert into public.sale_inventory_movements(article_id,cycle,actor_id,kind,quantity)
  values(a.id,a.inventory_cycle+1,uid,'renew',p_quantity-carried);
 end if;
 update public.articulos set inventory_cycle=inventory_cycle+1,inventory_limit=cap,inventory_added=p_quantity,
  inventory_available=p_quantity,inventory_reserved=0,inventory_sold=0,inventory_withdrawn=0,
  status='disponible',estado='disponible',is_featured=false,publication_expires_at=deadline,updated_at=now()
 where id=a.id returning * into a;
 return jsonb_build_object('article',to_jsonb(a),'cost',cost,'balance',balance,'carried',carried);
end;
$$;

revoke all on function public.renew_sale_article(uuid,integer,integer,boolean,integer) from public,anon,authenticated;
grant execute on function public.renew_sale_article(uuid,integer,integer,boolean,integer) to authenticated;

create function public.confirm_article_feature(p_article uuid,p_max_cost integer,p_expected_expiry timestamptz)
returns jsonb language plpgsql security definer set search_path='' as $$
declare a public.articulos%rowtype; cost integer;
begin
 perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,1313));
 select * into a from public.articulos where id=p_article and owner_id=auth.uid() for update;
 if not found then raise exception 'Solo puedes destacar tus publicaciones.' using errcode='42501'; end if;
 select feature_cost into cost from public.market_commercial_settings for share;
 if not a.is_featured and (p_max_cost is null or cost>p_max_cost
    or p_expected_expiry is distinct from date_trunc('milliseconds',coalesce(a.publication_expires_at,a.created_at+interval '1440 hours'))) then
  raise exception 'Cambió el precio o la vigencia. Revisa y vuelve a confirmar.';
 end if;
 return public.feature_article(p_article);
end;
$$;
revoke all on function public.confirm_article_feature(uuid,integer,timestamptz) from public,anon,authenticated;
grant execute on function public.confirm_article_feature(uuid,integer,timestamptz) to authenticated;
-- The combined publication RPC and confirmed feature RPC remain authorized.
revoke execute on function public.feature_article(uuid) from public,anon,authenticated;

create or replace function public.publication_deletion_status(p_article_id uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare a public.articulos%rowtype;
begin
 select * into a from public.articulos where id=p_article_id and owner_id=auth.uid();
 if not found then raise exception 'Solo puedes eliminar tus publicaciones.' using errcode='42501';end if;
 return jsonb_build_object('holdsSlot',false,'mode',a.mode,'permanentCreditUse',true);
end;
$$;

notify pgrst,'reload schema';
commit;
