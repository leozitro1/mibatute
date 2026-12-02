begin;

-- Saving requires a visible article; previously saved entries can show a redacted unavailable state.
drop policy article_favorites_owner on public.article_favorites;
create policy article_favorites_read on public.article_favorites for select to authenticated using (user_id=auth.uid());
create policy article_favorites_delete on public.article_favorites for delete to authenticated using (user_id=auth.uid());
create policy article_favorites_insert on public.article_favorites for insert to authenticated with check (
 user_id=auth.uid() and exists(select 1 from public.articulos a where a.id=article_id)
);

create or replace function public.merge_article_favorites(p_articles uuid[]) returns void
language plpgsql security invoker set search_path='' as $$
begin
 if auth.uid() is null then raise exception 'Inicia sesión.' using errcode='42501';end if;
 if cardinality(p_articles)>10 then raise exception 'La lista local supera el límite.';end if;
 insert into public.article_favorites(user_id,article_id)
 select auth.uid(),a.id from public.articulos a where a.id=any(p_articles) on conflict do nothing;
end;
$$;

create or replace function public.my_article_favorites() returns setof jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('id',a.id,
  'title',case when v.allowed then coalesce(a.title,a.titulo) else 'Publicación no disponible' end,
  'image',case when v.allowed then coalesce(a.image_url,a.imagen_url_principal) end,
  'location',case when v.allowed then concat_ws(', ',a.city,a.locality) end,
  'lifecycle',jsonb_build_object(
   'status',case when not v.allowed then 'no-disponible'
    when a.status not in ('entregado','pausado') and a.mode='venta' and a.inventory_available=0 and a.inventory_reserved=0 then 'agotado'
    else coalesce(a.estado,a.status) end,'created_at',a.created_at,'publication_expires_at',a.publication_expires_at,'updated_at',a.updated_at))
 from public.article_favorites f join public.articulos a on a.id=f.article_id
 cross join lateral (select a.owner_id=auth.uid() or (
  not public.account_publications_paused(a.owner_id) and not seller_transition.offer_paused(a.mode,a.owner_id)
  and not exists(select 1 from jsonb_each_text(to_jsonb(a)) flag
   where flag.key in ('review_status','approval_status','moderation_status','revision_status')
    and lower(btrim(coalesce(flag.value,''))) not in ('','approved','aprobado','none'))
 )) v(allowed)
 where f.user_id=auth.uid() order by f.created_at desc
$$;

-- Releasing a legacy hold after moderation must settle the same unit once.
do $$
declare definition text:=pg_get_functiondef('public.record_legacy_inventory_transition()'::regprocedure);
begin
 execute replace(definition,$old$ elsif old.status='reservado' and new.status in ('disponible','entregado') then$old$,
 $new$ elsif old.status in ('reservado','en_revision') and old.buyer_id is not null
    and old.inventory_reserved>0 and new.status in ('disponible','entregado') then$new$);
end;
$$;
-- Report the actual initial allocation, including existing records from earlier stages.
update public.sale_inventory_cycles c set credit_cost=p.cost
from public.article_publication_credits p where c.article_id=p.article_id and c.cycle=1 and c.credit_cost<>p.cost;

create or replace function public.start_sale_inventory_cycle() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.mode='venta' then
  insert into public.sale_inventory_cycles(article_id,cycle,unit_limit,credit_cost)
  values(new.id,1,new.inventory_limit,coalesce((select cost from public.article_publication_credits where article_id=new.id),0));
  insert into public.sale_inventory_movements(article_id,cycle,actor_id,kind,quantity)
  values(new.id,1,auth.uid(),'initial',new.inventory_added);
 end if;
 return new;
end;
$$;

do $$
declare definition text:=pg_get_functiondef('public.sale_inventory_manage(uuid,text,integer,boolean)'::regprocedure);
begin
 execute replace(definition,$old$if a.status not in ('disponible','pausado','reservado') then$old$,
  $new$if a.status not in ('disponible','pausado') then$new$);
end;
$$;

-- An upsert validates both INSERT and UPDATE before the caller removes its transaction permit.
do $$
declare definition text:=pg_get_functiondef('public.guard_sale_chat()'::regprocedure);
begin
 execute replace(definition,$old$   delete from public.sale_contact_permits where article_id=new.articulo_id and buyer_id=new.buyer_id
     and transaction_id=txid_current();
   if not found then$old$,
 $new$   if not exists(select 1 from public.sale_contact_permits where article_id=new.articulo_id
     and buyer_id=new.buyer_id and transaction_id=txid_current()) then$new$);
end;
$$;

notify pgrst,'reload schema';
commit;
