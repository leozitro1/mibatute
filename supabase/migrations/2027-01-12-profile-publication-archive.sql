begin;
create table if not exists public.profile_publication_archives (
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  article_id uuid not null references public.articulos(id) on delete cascade,
  archived boolean not null,
  primary key (owner_id,article_id)
);
alter table public.profile_publication_archives enable row level security;
revoke all on public.profile_publication_archives from public,anon,authenticated;
grant select,insert,update on public.profile_publication_archives to authenticated;
drop policy if exists profile_publication_archive_owner on public.profile_publication_archives;
create policy profile_publication_archive_owner on public.profile_publication_archives for all to authenticated
using (owner_id=auth.uid())
with check (owner_id=auth.uid() and exists (
  select 1 from public.articulos a where a.id=article_id and auth.uid() in (a.owner_id,a.usuario_id)
));
notify pgrst,'reload schema';
commit;
