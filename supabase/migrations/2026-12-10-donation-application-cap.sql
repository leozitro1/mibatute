begin;

create or replace function public.guard_donation_application()
returns trigger language plpgsql security definer set search_path = '' as $$
declare a public.articulos%rowtype;
begin
  select * into a from public.articulos where id = new.articulo_id for update;
  if a.mode <> 'donacion' then return new; end if;
  if exists (select 1 from public.postulaciones_rechazadas where articulo_id = new.articulo_id
    and usuario_id = new.usuario_id and created_at > now() - interval '24 hours') then
    raise exception 'Tu solicitud fue rechazada. Debes esperar 24 horas antes de volver a postularte a esta publicacion.' using errcode = '42501';
  end if;
  if a.owner_id = new.usuario_id or a.status <> 'disponible' or a.estado <> 'disponible'
    or coalesce(a.ganador_id,a.winner_id,a.recipient_id) is not null then
    raise exception 'Esta donacion no acepta postulaciones.' using errcode = '42501';
  end if;
  if tg_op = 'INSERT' and (select count(*) from public.postulaciones where articulo_id = new.articulo_id) >= 5 then
    raise exception 'Esta donación ya alcanzó el máximo de 5 postulaciones.';
  end if;
  return new;
end;
$$;

commit;
