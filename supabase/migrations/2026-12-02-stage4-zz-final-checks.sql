begin;

-- A deleted sale keeps both its original slot and any free renewal allocations.
create or replace function public.sale_extra_free_usage(p_owner uuid) returns integer
language sql stable security definer set search_path='' as $$
 select count(*)::integer
 from public.sale_inventory_cycles c
 join public.publication_slot_history h on h.article_id=c.article_id
 left join public.articulos a on a.id=c.article_id
 where h.usuario_id=p_owner and c.cycle>1 and c.credit_cost=0
 and case when a.id is not null then coalesce(a.publication_expires_at,a.created_at+interval '60 days')
          else h.held_until end>now()
$$;

create function public.sale_deleted_slot_release(p_expires timestamptz,p_created timestamptz,p_published timestamptz)
returns timestamptz language sql stable set search_path='' as $$
 select greatest(coalesce(p_expires,p_created+interval '60 days'),
   case when now()>p_published+interval '12 hours' then now()+interval '10 days' end)
 where coalesce(p_expires,p_created+interval '60 days')>now()
$$;
revoke all on function public.sale_deleted_slot_release(timestamptz,timestamptz,timestamptz) from public,anon,authenticated;

do $$
declare definition text;
begin
 definition:=pg_get_functiondef('public.record_publication_slot()'::regprocedure);
 execute replace(definition,$a$case when active and now()>published+interval '12 hours' then now()+interval '10 days' end$a$,
 $b$case when active and old.mode='venta' and old.inventory_cycle is not null
   then public.sale_deleted_slot_release(old.publication_expires_at,old.created_at,published)
   when active and now()>published+interval '12 hours' then now()+interval '10 days' end$b$);
 definition:=pg_get_functiondef('public.publication_deletion_status(uuid)'::regprocedure);
 execute replace(definition,$a$ holds:=coalesce(active,false) and now()>published+interval '12 hours';$a$,
 $b$ if active and a.mode='venta' and a.inventory_cycle is not null then
  return jsonb_build_object('holdsSlot',true,'releaseAt',public.sale_deleted_slot_release(a.publication_expires_at,a.created_at,published),
   'active',true,'retainsSaleCycle',true);
 end if;
 holds:=coalesce(active,false) and now()>published+interval '12 hours';$b$);
end;
$$;

-- Preserve identity even before the first reservation. Normal corrections use the existing edit authorization.
create or replace function public.guard_inventory_product_identity() returns trigger
language plpgsql set search_path='' as $$
begin
 if old.inventory_cycle is not null and auth.uid()=old.owner_id and
  (new.title,new.titulo,new.estado_producto,new.category,new.subcategory,new.catalog_attributes)
  is distinct from (old.title,old.titulo,old.estado_producto,old.category,old.subcategory,old.catalog_attributes) then
  raise exception 'Para ofrecer un producto distinto debes crear una nueva publicación.';
 end if;
 return new;
end;
$$;
notify pgrst,'reload schema';
commit;
