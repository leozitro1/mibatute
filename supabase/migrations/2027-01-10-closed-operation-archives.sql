begin;

alter table public.profile_sale_archives add column if not exists archived boolean not null default true;

do $migration$
declare
  signature regprocedure:='public.profile_seller_sales(text,integer,uuid,uuid,uuid,text,text,text)'::regprocedure;
  definition text:=pg_get_functiondef(signature);
  old_state text:='archive.operation_id is not null';
  new_state text:=$a$coalesce(archive.archived, o.state in ('finished','canceled') and coalesce(o.activity_at <= statement_timestamp()-interval '30 days',false))$a$;
begin
  if strpos(definition,'archive.archived')>0 then return; end if;
  if strpos(definition,old_state)=0 then raise exception 'Falta la migración de archivo de ventas'; end if;
  execute replace(definition,old_state,new_state);
end;
$migration$;

create or replace function public.archive_profile_sale(p_id uuid,p_archived boolean)
returns void language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid();
begin
  if uid is null or p_id is null or p_archived is null or exists(
    select 1 from public.usuarios where id=uid and (is_blocked or bloqueado or ban_until>now())
  ) then raise exception 'Acción no disponible.' using errcode='42501'; end if;
  if not public.profile_sale_can_archive(p_id) then
    raise exception 'Solo puedes archivar o desarchivar tus ventas cerradas.' using errcode='42501';
  end if;
  insert into public.profile_sale_archives(seller_id,operation_id,archived) values (uid,p_id,p_archived)
  on conflict (seller_id,operation_id) do update set archived=excluded.archived;
end;
$$;

create table if not exists public.profile_purchase_archive_preferences (
  buyer_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  operation_key text not null check(length(operation_key) between 1 and 80),
  archived boolean not null,
  primary key (buyer_id,operation_key)
);
alter table public.profile_purchase_archive_preferences enable row level security;
revoke all on public.profile_purchase_archive_preferences from public,anon,authenticated;
grant select,insert,update on public.profile_purchase_archive_preferences to authenticated;
drop policy if exists purchase_archive_owner on public.profile_purchase_archive_preferences;
create policy purchase_archive_owner on public.profile_purchase_archive_preferences
  for all to authenticated using (buyer_id=auth.uid()) with check (buyer_id=auth.uid());
notify pgrst,'reload schema';
commit;
