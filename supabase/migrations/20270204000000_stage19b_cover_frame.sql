begin;
alter table public.articulos add column if not exists cover_frame jsonb;
grant select (cover_frame) on public.articulos to anon,authenticated;
create or replace function public.valid_cover_frame(f jsonb) returns boolean
language sql immutable set search_path='' as $$
 select f is null or coalesce(
  jsonb_typeof(f)='object' and f ?& array['x','y','scale','mode']
  and (f - array['x','y','scale','mode'])='{}'::jsonb
  and jsonb_typeof(f->'x')='number' and jsonb_typeof(f->'y')='number'
  and jsonb_typeof(f->'scale')='number' and f->>'mode' in ('cover','contain')
  and case when jsonb_typeof(f->'x')='number' then (f->>'x')::numeric between 0 and 100 else false end
  and case when jsonb_typeof(f->'y')='number' then (f->>'y')::numeric between 0 and 100 else false end
  and case when jsonb_typeof(f->'scale')='number' then (f->>'scale')::numeric between 1 and 3 else false end,false)
$$;
do $$ begin
 if not exists(select 1 from pg_constraint where conrelid='public.articulos'::regclass and conname='articulos_cover_frame_valid') then
  alter table public.articulos add constraint articulos_cover_frame_valid check (public.valid_cover_frame(cover_frame));
 end if;
end $$;
create or replace function public.reset_cover_frame_on_photo_change() returns trigger
language plpgsql set search_path='' as $$
begin
 if new.image_url is distinct from old.image_url then new.cover_frame:=null; end if;
 return new;
end $$;
drop trigger if exists reset_cover_frame_on_photo_change on public.articulos;
create trigger reset_cover_frame_on_photo_change before update of image_url on public.articulos
for each row execute function public.reset_cover_frame_on_photo_change();
create or replace function public.owner_set_cover_frame(p_article uuid,p_frame jsonb) returns void
language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or not public.valid_cover_frame(p_frame) then
  raise exception 'Encuadre no válido.' using errcode='22023';
 end if;
 update public.articulos set cover_frame=p_frame
 where id=p_article and owner_id=auth.uid() and status in ('disponible','pausado');
 if not found then raise exception 'Publicación no disponible.' using errcode='42501'; end if;
end $$;
revoke all on function public.owner_set_cover_frame(uuid,jsonb) from public,anon;
grant execute on function public.owner_set_cover_frame(uuid,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
