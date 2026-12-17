begin;

create function public.guard_buyer_reservation_cancellation()
returns trigger language plpgsql set search_path='' as $$
begin
  if old.ended_at is null and new.ended_at is not null
    and new.canceled_by = old.buyer_id then
    raise exception 'El comprador no puede cancelar una reserva aceptada.' using errcode='42501';
  end if;
  return new;
end $$;

create trigger guard_buyer_reservation_cancellation
before update of ended_at,canceled_by on public.sale_reservations
for each row execute function public.guard_buyer_reservation_cancellation();

-- Protege también la transición de publicaciones de venta de clientes anteriores.
create function public.guard_buyer_accepted_sale_transition()
returns trigger language plpgsql set search_path='' as $$
begin
  if old.mode='venta' and old.status='reservado' and new.status='disponible'
    and old.buyer_id is not null and auth.uid()=old.buyer_id then
    raise exception 'El comprador no puede cancelar una venta aceptada.' using errcode='42501';
  end if;
  return new;
end $$;

create trigger guard_buyer_accepted_sale_transition
before update of status on public.articulos
for each row execute function public.guard_buyer_accepted_sale_transition();

revoke all on function public.guard_buyer_reservation_cancellation(),
  public.guard_buyer_accepted_sale_transition() from public,anon,authenticated;
notify pgrst,'reload schema';
commit;
