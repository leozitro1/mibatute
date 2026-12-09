begin;

-- Use the same seller predicates as set-based anti-joins in the live view.
do $$
declare
 definition text := pg_get_viewdef('public.seo_public_articles'::regclass);
 previous_pause constant text := 'NOT account_publications_paused(owner_id)';
 previous_offer constant text := 'NOT seller_transition.offer_paused(mode, owner_id)';
begin
 if strpos(definition, previous_pause)=0 or strpos(definition, previous_offer)=0 then
   raise exception 'Cambió la definición previa de visibilidad.';
 end if;
 definition := replace(definition, previous_pause, $sql$NOT COALESCE(a.owner_id IN (
   SELECT id FROM blocked_sellers
 ),false)$sql$);
 definition := replace(definition, previous_offer, $sql$(a.mode IS DISTINCT FROM 'venta'
   OR NOT EXISTS (SELECT 1 FROM public.seller_registration_settings WHERE enabled AND visibility_starts_at<=now())
   OR COALESCE(a.owner_id IN (SELECT user_id FROM registered_sellers),false))$sql$);
 definition := $sql$WITH blocked_sellers AS MATERIALIZED (
   SELECT id FROM public.usuarios WHERE COALESCE(is_blocked,false) OR COALESCE(bloqueado,false) OR ban_until>now()
 ), registered_sellers AS MATERIALIZED (
   SELECT user_id FROM public.seller_registrations WHERE consent_version='seller-2026-11-10.1'
 ) $sql$ || definition;
 execute 'create or replace view public.seo_public_articles as ' || definition;
end $$;

-- Live projection of IDs already public through market_catalog_visible.
create view public.catalog_public_ids as
select id from public.seo_public_articles
where availability in ('disponible','agotada','reservada');

revoke all on public.catalog_public_ids from public, anon, authenticated;
grant select on public.catalog_public_ids to anon, authenticated;

do $$
begin
 if not exists (select 1 from pg_policy where polrelid='public.articulos'::regclass
   and polname='Articulos visibles' and pg_get_expr(polqual,polrelid)='market_article_readable(id)')
 or exists (select 1 from pg_policy where polrelid='public.articulos'::regclass
   and polcmd in ('r','*') and not polpermissive) then
   raise exception 'La política actual no coincide con la revisada.';
 end if;
end $$;

alter policy "Articulos visibles" on public.articulos using (
  id in (select id from public.catalog_public_ids)
  or (auth.uid() is not null and public.market_article_readable(id))
);

-- A membership test avoids rescanning the full normalized list for each seller.
do $$
declare
 definition text := pg_get_functiondef('public.home_article_page(jsonb,integer)'::regprocedure);
 previous constant text := 'select n.* from normalized n join visible_sellers v using(seller,mode)'||E'\n    where';
begin
 if strpos(definition,previous)=0 then raise exception 'Cambió la unión de vendedores.'; end if;
 execute replace(definition, previous, 'select n.* from normalized n
    where (n.seller,n.mode) in (select seller,mode from visible_sellers) and');
end $$;

notify pgrst,'reload schema';
commit;
