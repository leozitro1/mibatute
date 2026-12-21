begin;
create table public.indexnow_dirty (
 article_id uuid primary key, due_at timestamptz not null
);
create index indexnow_dirty_due on public.indexnow_dirty(due_at);
create table public.indexnow_public_state (
 article_id uuid primary key, paths text[] not null, fingerprint text not null
);
create table public.indexnow_outbox (
 path text primary key, revision uuid not null default gen_random_uuid(),
 due_at timestamptz not null default now(), attempts integer not null default 0
);
create index indexnow_outbox_due on public.indexnow_outbox(due_at);
alter table public.indexnow_dirty enable row level security;
alter table public.indexnow_public_state enable row level security;
alter table public.indexnow_outbox enable row level security;
revoke all on public.indexnow_dirty,public.indexnow_public_state,public.indexnow_outbox from public,anon,authenticated;

-- Only indexable article projections can introduce a new URL. Historical public
-- paths remain available for one removal notification when the projection disappears.
create function public.indexnow_projection(p_ids uuid[])
returns table(article_id uuid,paths text[],fingerprint text)
language sql stable set search_path='' as $$
 select a.id,array_remove(array[
 '/producto/'||a.seo_slug||'-'||a.id,
 case when city.active then '/ciudad/'||city.seo_slug end,
 case when c.active then '/categoria/'||public.seo_slug(c.filter_key) end,
 case when c.active and s.active then '/categoria/'||public.seo_slug(c.filter_key)||'/'||public.seo_slug(s.filter_key) end
 ],null),
 md5((to_jsonb(a)||jsonb_build_object('expires',r.publication_expires_at,'faq',r.faq,
 'images',r.imagenes,'gallery',(select jsonb_agg(jsonb_build_array(i.url,i.position) order by i.position,i.id) from public.articulo_imagenes i where i.articulo_id=a.id),'inventory',r.inventory_available,'featured',r.is_featured,'cityLabel',city.name,'categoryLabel',c.name,'subcategoryLabel',s.name,
 'categoryActive',c.active,'subcategoryActive',s.active))::text)
 from public.seo_public_articles a join public.articulos r on r.id=a.id
 left join public.market_cities city on city.name=a.city
 left join public.market_product_categories c on c.id=a.catalog_category_id
 left join public.market_product_subcategories s on s.id=a.catalog_subcategory_id and s.category_id=c.id
 where a.availability='disponible' and (p_ids is null or a.id=any(p_ids))
$$;

create function public.indexnow_mark(p_id uuid,p_due timestamptz default now()) returns void
language sql security definer set search_path='' as $$
 insert into public.indexnow_dirty(article_id,due_at) values(p_id,p_due)
 on conflict(article_id) do update set due_at=excluded.due_at where excluded.due_at<public.indexnow_dirty.due_at
$$;

-- Events are collected transactionally; a failed enqueue does not reject a user operation.
create function public.indexnow_event() returns trigger
language plpgsql security definer set search_path='' as $$
declare before_row jsonb:=case when tg_op='INSERT' then '{}'::jsonb else to_jsonb(old) end;
 after_row jsonb:=case when tg_op='DELETE' then '{}'::jsonb else to_jsonb(new) end;
begin
 if tg_table_name='articulos' then
   if tg_op='UPDATE' and (before_row - array['updated_at','interested_count','applicants','owner_name','owner_photo']) =
     (after_row - array['updated_at','interested_count','applicants','owner_name','owner_photo']) then return new; end if;
   perform public.indexnow_mark(coalesce((after_row->>'id')::uuid,(before_row->>'id')::uuid));
 elsif tg_table_name in ('articulo_imagenes','sale_dispute_holds','chats') then
   if tg_table_name='chats' and tg_op='UPDATE' and before_row->'status' is not distinct from after_row->'status' then return new; end if;
   perform public.indexnow_mark((coalesce(after_row->>'articulo_id',before_row->>'articulo_id'))::uuid);
 elsif tg_table_name in ('usuarios','seller_registrations') then
   if tg_table_name='usuarios' and tg_op='UPDATE' and before_row->'is_blocked' is not distinct from after_row->'is_blocked'
     and before_row->'bloqueado' is not distinct from after_row->'bloqueado'
     and before_row->'ban_until' is not distinct from after_row->'ban_until' then return new; end if;
   insert into public.indexnow_dirty
   select id,now() from public.articulos where owner_id=(coalesce(after_row->>'user_id',before_row->>'user_id',after_row->>'id',before_row->>'id'))::uuid
   on conflict(article_id) do update set due_at=excluded.due_at where excluded.due_at<public.indexnow_dirty.due_at;
 else
   insert into public.indexnow_dirty
   select id,now() from public.articulos a where
    (tg_table_name='market_cities' and a.city in (before_row->>'name',after_row->>'name'))
    or (tg_table_name='market_product_categories' and a.catalog_category_id in (before_row->>'id',after_row->>'id'))
    or (tg_table_name='market_product_subcategories' and a.catalog_subcategory_id in (before_row->>'id',after_row->>'id'))
    or (tg_table_name='seller_registration_settings' and a.mode='venta')
   on conflict(article_id) do update set due_at=excluded.due_at where excluded.due_at<public.indexnow_dirty.due_at;
 end if;
 return case when tg_op='DELETE' then old else new end;
exception when others then
 raise warning 'IndexNow enqueue failed: %',sqlstate;
 return case when tg_op='DELETE' then old else new end;
end $$;

do $$
declare tab text;
begin
 foreach tab in array array['articulos','articulo_imagenes','sale_dispute_holds','chats','usuarios','seller_registrations',
 'seller_registration_settings','market_cities','market_product_categories','market_product_subcategories']
 loop
 execute format('create trigger indexnow_event after insert or update or delete on public.%I for each row execute function public.indexnow_event()',tab);
 end loop;
end $$;

-- Initial snapshot records previously public URLs without resubmitting the entire catalog.
insert into public.indexnow_public_state select * from public.indexnow_projection(null);
-- Existing expiration and account visibility deadlines are registered once.
insert into public.indexnow_dirty(article_id,due_at)
select a.id,d.due from public.articulos a left join public.usuarios u on u.id=a.owner_id
cross join lateral (select min(t) due from unnest(array[coalesce(a.publication_expires_at,a.created_at+interval '60 days'),
 a.catalog_hide_at,u.ban_until,(select visibility_starts_at from public.seller_registration_settings where enabled and a.mode='venta' limit 1)]) t where t>now()) d
where d.due is not null;

create function public.indexnow_claim(p_limit integer default 200) returns jsonb
language plpgsql security definer set search_path='' as $$
declare ids uuid[]; r record; old_paths text[]; old_hash text; next_due timestamptz; result jsonb;
begin
 if not pg_try_advisory_xact_lock(20270131,1) then return '[]'::jsonb; end if;
 select array_agg(article_id) into ids from (select article_id from public.indexnow_dirty
 where due_at<=now() order by due_at limit 250 for update skip locked) q;
 if ids is not null then
   for r in select x.id,p.paths,p.fingerprint from unnest(ids) x(id)
     left join public.indexnow_projection(ids) p on p.article_id=x.id loop
     select paths,fingerprint into old_paths,old_hash from public.indexnow_public_state where article_id=r.id;
     if old_hash is distinct from r.fingerprint or old_paths is distinct from r.paths then
       insert into public.indexnow_outbox(path)
       select distinct p from unnest(coalesce(old_paths,'{}')||coalesce(r.paths,'{}')) p
       on conflict(path) do update set revision=gen_random_uuid(),due_at=least(public.indexnow_outbox.due_at,now()),attempts=0;
       if r.paths is null then delete from public.indexnow_public_state where article_id=r.id;
       else insert into public.indexnow_public_state values(r.id,r.paths,r.fingerprint)
        on conflict(article_id) do update set paths=excluded.paths,fingerprint=excluded.fingerprint; end if;
     end if;
     delete from public.indexnow_dirty where article_id=r.id;
     select min(t) into next_due from public.articulos a left join public.usuarios u on u.id=a.owner_id
       cross join lateral unnest(array[coalesce(a.publication_expires_at,a.created_at+interval '60 days'),
       a.catalog_hide_at,u.ban_until,(select visibility_starts_at from public.seller_registration_settings where enabled and a.mode='venta' limit 1)]) t
       where a.id=r.id and t>now();
     if next_due is not null then perform public.indexnow_mark(r.id,next_due);end if;
   end loop;
 end if;
 with picked as (select path from public.indexnow_outbox where due_at<=now() order by due_at,path
   limit least(greatest(p_limit,1),1000) for update skip locked),
 leased as (update public.indexnow_outbox o set due_at=now()+interval '15 minutes',attempts=attempts+1
   from picked where o.path=picked.path returning o.path,o.revision)
 select coalesce(jsonb_agg(to_jsonb(leased)),'[]'::jsonb) into result from leased;
 return result;
end $$;

create function public.indexnow_finish(p_rows jsonb,p_accepted boolean,p_status integer) returns void
language plpgsql security definer set search_path='' as $$
begin
 if p_accepted and p_status in (200,202) then
   delete from public.indexnow_outbox o using jsonb_to_recordset(p_rows) as r(path text,revision uuid)
   where o.path=r.path and o.revision=r.revision;
 else
   update public.indexnow_outbox o set due_at=now()+make_interval(mins=>least(1440,15*(2^least(o.attempts,6))::integer))
   from jsonb_to_recordset(p_rows) as r(path text,revision uuid) where o.path=r.path and o.revision=r.revision;
 end if;
end $$;
revoke all on function public.indexnow_projection(uuid[]),public.indexnow_mark(uuid,timestamptz),
 public.indexnow_event(),public.indexnow_claim(integer),public.indexnow_finish(jsonb,boolean,integer) from public,anon,authenticated;
grant execute on function public.indexnow_claim(integer),public.indexnow_finish(jsonb,boolean,integer) to service_role;
notify pgrst,'reload schema';
commit;
