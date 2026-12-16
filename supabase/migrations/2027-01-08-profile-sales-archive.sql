begin;
create table if not exists public.profile_sale_archives (
  seller_id uuid not null references auth.users(id) on delete cascade,
  operation_id uuid not null,
  primary key (seller_id, operation_id)
);
alter table public.profile_sale_archives enable row level security;
revoke all on public.profile_sale_archives from public, anon, authenticated;

do $migration$
declare
  signature regprocedure:='public.profile_seller_sales(text,integer,uuid,uuid,uuid,text,text,text)'::regprocedure;
  definition text:=pg_get_functiondef(signature);
  source text:=(select prosrc from pg_proc where oid=signature);
begin
  if strpos(source, 'profile_sale_archives')>0 then return; end if;
  if strpos(source, '), matching as (')=0 then raise exception 'Revisar consulta de ventas'; end if;
  execute 'create or replace function public.profile_sale_can_archive(p_id uuid)
    returns boolean language sql stable security definer set search_path='''' as $body$'
    ||split_part(source, '), matching as (', 1)
    ||') select exists(select 1 from operations where id=p_id and state in (''finished'',''canceled'')) $body$';

  execute replace(definition,
    $a$select o.* from operations o
  where (case$a$,
    $a$select o.*, archive.operation_id is not null as archived
  from operations o
  left join public.profile_sale_archives archive on archive.seller_id=auth.uid() and archive.operation_id=o.id
  where (p_chat is not null or p_article is not null or
    ((p_status='archived') = (archive.operation_id is not null)))
    and (case$a$);
  definition:=pg_get_functiondef(signature);
  execute replace(definition, $a$else p_status='all' or o.state=p_status$a$,
    $a$else p_status in ('all','archived') or o.state=p_status$a$);
end;
$migration$;
revoke all on function public.profile_sale_can_archive(uuid) from public,anon,authenticated;

create or replace function public.archive_profile_sale(p_id uuid,p_archived boolean)
returns void language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid();
begin
  if uid is null or p_id is null or p_archived is null or exists(
    select 1 from public.usuarios where id=uid and (is_blocked or bloqueado or ban_until>now())
  ) then raise exception 'Acción no disponible.' using errcode='42501'; end if;
  if p_archived then
    if not public.profile_sale_can_archive(p_id) then
      raise exception 'Solo puedes archivar tus ventas cerradas.' using errcode='42501';
    end if;
    insert into public.profile_sale_archives values (uid,p_id) on conflict do nothing;
  else
    delete from public.profile_sale_archives where seller_id=uid and operation_id=p_id;
  end if;
end;
$$;
revoke all on function public.archive_profile_sale(uuid,boolean) from public,anon;
grant execute on function public.archive_profile_sale(uuid,boolean) to authenticated;
notify pgrst,'reload schema';
commit;
