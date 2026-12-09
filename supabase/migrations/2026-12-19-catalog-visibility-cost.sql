begin;

-- The SEO view also supplies the existing RLS visibility check. Its projection,
-- owner and privileges stay in place.
do $$
declare
 definition text := pg_get_viewdef('public.seo_public_articles'::regclass);
 previous_purchase constant text := $old$has_open_purchase(id) AND ((COALESCE(publication_expires_at, (created_at + '1440:00:00'::interval)) <= now()) OR (inventory_available = 0) OR (status = 'vencido'::text) OR (estado = 'vencido'::text))$old$;
 next_purchase constant text := $new$CASE WHEN mode = 'venta' AND inventory_reserved > 0 AND
   (COALESCE(publication_expires_at, created_at + interval '1440 hours') <= now()
    OR inventory_available = 0 OR status = 'vencido' OR estado = 'vencido')
   THEN public.has_open_purchase(id) ELSE false END$new$;
 previous_moderation constant text := $old$SELECT 1
           FROM jsonb_each_text(to_jsonb(a.*)) m(key, value)
          WHERE ((m.key = ANY (ARRAY['review_status'::text, 'approval_status'::text, 'moderation_status'::text, 'revision_status'::text])) AND (lower(btrim(COALESCE(m.value, ''::text))) <> ALL (ARRAY[''::text, 'approved'::text, 'aprobado'::text, 'none'::text])))$old$;
 next_moderation constant text := $new$SELECT 1
   WHERE lower(btrim(coalesce(a.review_status, ''))) NOT IN ('', 'approved', 'aprobado', 'none')
      OR lower(btrim(coalesce(a.approval_status, ''))) NOT IN ('', 'approved', 'aprobado', 'none')
      OR lower(btrim(coalesce(a.moderation_status, ''))) NOT IN ('', 'approved', 'aprobado', 'none')
      OR lower(btrim(coalesce(a.revision_status, ''))) NOT IN ('', 'approved', 'aprobado', 'none')$new$;
begin
 if (select count(*) from pg_proc where prosecdef and oid in (
   to_regprocedure('public.market_catalog_visible(uuid)'),
   to_regprocedure('public.account_publications_paused(uuid)'),
   to_regprocedure('seller_transition.offer_paused(text,uuid)')
 )) <> 3 then raise exception 'Falta una función de visibilidad previa.'; end if;
 if strpos(definition, previous_purchase) = 0 or strpos(definition, previous_moderation) = 0 then
   raise exception 'La vista SEO no coincide con la definición verificada.';
 end if;
 definition := replace(definition, previous_purchase, next_purchase);
 definition := replace(definition, previous_moderation, next_moderation);
 execute 'create or replace view public.seo_public_articles as ' || definition;
end $$;

-- Apply cheap filters before the materialized candidate list. Retain the same
-- normalized labels, including historic data and owner-visible listings.
do $$
declare
 definition text := pg_get_functiondef('public.home_article_page(jsonb,integer)'::regprocedure);
 candidate_anchor constant text := 'and (a.catalog_hide_at is null or a.catalog_hide_at>now())';
 category_filter constant text := $old$
      and (coalesce(p_filters->>'category', 'Todo') = 'Todo' or category = lower(trim(p_filters->>'category')))
      and (coalesce(p_filters->>'subcategory', '') = '' or subcategory = lower(trim(p_filters->>'subcategory')))$old$;
 candidate_filters constant text := $new$
      and (coalesce(p_filters->>'category', 'Todo') = 'Todo'
        or lower(trim(coalesce(a.category, a.categoria, ''))) = lower(trim(p_filters->>'category')))
      and (coalesce(p_filters->>'subcategory', '') = ''
        or lower(trim(coalesce(a.subcategory, a.subcategoria, ''))) = lower(trim(p_filters->>'subcategory')))
      and (coalesce(p_filters->>'kind', 'todo') <> 'destacado' or a.is_featured is true or lower(trim(a.mode)) = 'destacado')$new$;
begin
 if strpos(definition, candidate_anchor) = 0 or strpos(definition, category_filter) = 0 then
   raise exception 'El catálogo no coincide con la definición verificada.';
 end if;
 definition := replace(definition, candidate_anchor, candidate_anchor || candidate_filters);
 execute replace(definition, category_filter, '');
end $$;

-- Keep the existing privilege boundary and predicates. These point lookups
-- reuse their plans even when the catalogue chooses a custom plan per request.
create or replace function public.market_catalog_visible(p_id uuid)
returns boolean language plpgsql stable security definer set search_path='' set plan_cache_mode='force_generic_plan' as $$
begin
 return exists(select 1 from public.seo_public_articles a where a.id=p_id
   and a.availability in ('disponible','agotada','reservada'));
end;
$$;

create or replace function public.account_publications_paused(p_user_id uuid)
returns boolean language plpgsql stable security definer set search_path='' set plan_cache_mode='force_generic_plan' as $$
begin
 return exists(select 1 from public.usuarios u where u.id=p_user_id
    and (coalesce(u.is_blocked,false) or coalesce(u.bloqueado,false) or u.ban_until>now()));
end;
$$;

create or replace function seller_transition.offer_paused(p_mode text, p_owner uuid)
returns boolean language plpgsql stable security definer set search_path='' set plan_cache_mode='force_generic_plan' as $$
begin
 return case when p_mode is distinct from 'venta' then false else
    exists(select 1 from public.seller_registration_settings where enabled and visibility_starts_at<=now())
    and not exists(select 1 from public.seller_registrations where user_id=p_owner and consent_version='seller-2026-11-10.1')
  end;
end;
$$;

notify pgrst,'reload schema';
commit;
