begin;
create extension if not exists pg_trgm with schema public;

create function public.catalog_search_normalize(p_value text) returns text
language sql immutable parallel safe set search_path=public,extensions as $$
 select btrim(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(
  lower(unaccent('public.article_unaccent',coalesce(p_value,''))),
  '[^[:alnum:]]+',' ','g'), '\m(?:play *station|ps) *([1-5])\M','playstation \1','g'),
  '\mseries *([xs])\M','series \1','g'),'\miphone *([0-9]+)\M','iphone \1','g'),
  '\m([[:alpha:]]{3,}[lnr])es\M|\m([[:alpha:]]{3,}[aeiou])s\M','\1\2','g'))
$$;

create function public.catalog_search_attributes(p_attributes jsonb) returns text
language sql immutable parallel safe set search_path='' as $$
 select coalesce(string_agg(value,' ' order by key),'') from jsonb_each_text(
   case when jsonb_typeof(p_attributes)='object' then p_attributes else '{}'::jsonb end
 ) where value is not null
$$;

create function public.catalog_search_prefix(p_value text) returns tsquery
language sql immutable parallel safe set search_path='' as $$
 select coalesce((select string_agg(array_to_tsvector(array[word])::text||case when length(word)=1 or word ~ '^[0-9]+$' then '' else ':*' end,' & ' order by word)::tsquery
 from unnest(tsvector_to_array(to_tsvector('simple',p_value))) word),''::tsquery)
$$;

alter table public.articulos
 add column catalog_search_identity text generated always as (
   public.catalog_search_normalize(coalesce(nullif(title,''),titulo,'')||' '||coalesce(catalog_attributes->>'marca','')||' '||
    coalesce(catalog_attributes->>'modelo',''))
 ) stored,
 add column catalog_search_rank_document tsvector generated always as (
  setweight(to_tsvector('simple',public.catalog_search_normalize(coalesce(nullif(title,''),titulo,''))),'A') ||
  setweight(to_tsvector('simple',public.catalog_search_normalize(coalesce(catalog_attributes->>'marca','')||' '||coalesce(catalog_attributes->>'modelo',''))),'B') ||
  setweight(to_tsvector('simple',public.catalog_search_normalize(coalesce(category,categoria,'')||' '||coalesce(subcategory,subcategoria,'')||' '||
   public.catalog_search_attributes(catalog_attributes))),'C') ||
  setweight(to_tsvector('simple',public.catalog_search_normalize(left(coalesce(description,''),4000))),'D')
 ) stored;
create index articulos_catalog_search_rank_gin on public.articulos using gin(catalog_search_rank_document);
set local search_path to public,extensions;
create index articulos_catalog_search_identity_trgm on public.articulos using gin(catalog_search_identity gin_trgm_ops);

create table public.catalog_search_synonyms (
 id uuid primary key default gen_random_uuid(), terms text[] not null check(cardinality(terms) between 2 and 8),
 active boolean not null default true
);
alter table public.catalog_search_synonyms enable row level security;
revoke all on public.catalog_search_synonyms from public,anon,authenticated;
grant select on public.catalog_search_synonyms to anon,authenticated;
create policy catalog_search_read_active on public.catalog_search_synonyms for select to anon,authenticated using(active);
insert into public.catalog_search_synonyms(terms) values
 (array['computador','ordenador','PC']),(array['portátil','laptop']),(array['nevera','refrigerador']),
 (array['celular','teléfono móvil']),(array['tenis','zapatillas']),(array['parlante','altavoz']),
 (array['control','mando']),(array['televisor','TV']),(array['memoria USB','pendrive']),(array['camiseta','playera']);

create function public.staff_catalog_search_synonyms() returns setof public.catalog_search_synonyms
language plpgsql stable security definer set search_path='' as $$
begin
 perform public.staff_require('team');
 return query select * from public.catalog_search_synonyms order by terms[1],id;
end
$$;
create function public.staff_save_catalog_search_synonym(p_id uuid,p_terms text[],p_active boolean) returns uuid
language plpgsql security definer set search_path='' as $$
declare group_id uuid; prior jsonb;
begin
 perform public.staff_require('team');
 if cardinality(p_terms) is null or cardinality(p_terms) not between 2 and 8 or p_active is null
 or exists(select 1 from unnest(p_terms) t where t is null or length(t)>70 or public.catalog_search_normalize(t)='')
 or (select count(distinct public.catalog_search_normalize(t)) from unnest(p_terms) t)<>cardinality(p_terms)
 then raise exception 'Escribe de dos a ocho términos distintos por grupo.' using errcode='22023';end if;
 perform pg_advisory_xact_lock(hashtextextended('catalog-search-synonyms',0));
 if p_id is null then
  if (select count(*) from public.catalog_search_synonyms)>=200 then raise exception 'Se alcanzó el máximo de grupos.';end if;
  insert into public.catalog_search_synonyms(terms,active) values(p_terms,p_active) returning id into group_id;
 else
  select to_jsonb(s) into prior from public.catalog_search_synonyms s where s.id=p_id;
  update public.catalog_search_synonyms set terms=p_terms,active=p_active where id=p_id returning id into group_id;
  if not found then raise exception 'El grupo no existe.';end if;
 end if;
 insert into public.staff_audit(actor_id,action,reason,changes)
 values(auth.uid(),'catalog.search_synonyms','Edición de sinónimos',jsonb_build_object('id',group_id,'before',prior,'terms',p_terms,'active',p_active));
 return group_id;
end
$$;
revoke all on function public.staff_catalog_search_synonyms(),public.staff_save_catalog_search_synonym(uuid,text[],boolean) from public,anon;
grant execute on function public.staff_catalog_search_synonyms(),public.staff_save_catalog_search_synonym(uuid,text[],boolean) to authenticated;

create function public.catalog_search_expansions(p_term text) returns tsquery[]
language sql stable set search_path='' as $$
 select coalesce(array_agg(public.catalog_search_prefix(variant)),'{}')
 from (
  select distinct trim(replace(' '||p_term||' ',' '||original||' ',' '||replacement||' ')) variant
  from public.catalog_search_synonyms g
  cross join lateral (select array_agg(public.catalog_search_normalize(t)) terms from unnest(g.terms) t) n
  cross join unnest(n.terms) original cross join unnest(n.terms) replacement
  where g.active and original<>replacement and strpos(' '||p_term||' ',' '||original||' ')>0
  order by variant limit 24
 ) choices
$$;

create function public.catalog_search_near_word(p_query text,p_word text) returns boolean
language plpgsql immutable parallel safe set search_path='' as $$
declare mismatches integer[]; first_diff integer; short_word text; long_word text;
begin
 if least(length(p_query),length(p_word))<5 or abs(length(p_query)-length(p_word))>1 then return false;end if;
 if length(p_query)=length(p_word) then
  select array_agg(position order by position) into mismatches
  from generate_series(1,length(p_query)) position
  where substr(p_query,position,1)<>substr(p_word,position,1);
  return cardinality(mismatches)=1 or (cardinality(mismatches)=2 and mismatches[2]=mismatches[1]+1
   and substr(p_query,mismatches[1],1)=substr(p_word,mismatches[2],1)
   and substr(p_query,mismatches[2],1)=substr(p_word,mismatches[1],1));
 end if;
 short_word:=case when length(p_query)<length(p_word) then p_query else p_word end;
 long_word:=case when length(p_query)<length(p_word) then p_word else p_query end;
 select min(position) into first_diff from generate_series(1,length(short_word)) position
 where substr(short_word,position,1)<>substr(long_word,position,1);
 return first_diff is null or substr(short_word,first_diff)=substr(long_word,first_diff+1);
end
$$;

-- A fuzzy result must match every token, with no more than one typo in a longer word.
create function public.catalog_search_typo(p_term text,p_identity text) returns boolean
language sql stable parallel safe set search_path=public,extensions as $$
 select count(*) filter(where not exact)=1 and bool_and(exact or typo)
 from (
 select q.word, bool_or(left(a.word,length(q.word))=q.word) exact,
 bool_or(public.catalog_search_near_word(q.word,a.word)) typo
 from unnest(string_to_array(p_term,' ')) q(word)
 cross join unnest(string_to_array(left(p_identity,400),' ')) a(word)
 group by q.word
 ) matches
$$;

create function public.catalog_search_price(p_value text) returns numeric
language plpgsql immutable set search_path='' as $$
begin
 if p_value is null or p_value='' then return null;end if;
 if length(p_value)>40 or p_value !~ '^[0-9]+(\.[0-9]+)?$' then
  raise exception 'Ingresa un precio unitario válido.' using errcode='22023';
 end if;
 return p_value::numeric;
end
$$;

create or replace function public.home_article_page(p_filters jsonb default '{}',p_page integer default 1)
returns jsonb language plpgsql stable security invoker set search_path=public,extensions
set jit=off set plan_cache_mode=force_custom_plan as $$
declare field text;
begin
 p_filters:=coalesce(p_filters,'{}'::jsonb);
 if jsonb_typeof(p_filters)<>'object' or octet_length(p_filters::text)>4096 then
  raise exception 'Filtros inválidos o demasiado grandes.' using errcode='22023';
 end if;
 foreach field in array array['search','featuredSeed','city','locality','category','subcategory','sellerId','sort','kind'] loop
  if jsonb_typeof(p_filters->field) not in ('string','null') or length(p_filters->>field)> (case field when 'search' then 160 when 'featuredSeed' then 80 else 100 end) then
   raise exception 'Revisa los filtros de texto.' using errcode='22023';
  end if;
 end loop;
 if cardinality(string_to_array(public.catalog_search_normalize(p_filters->>'search'),' '))>12
   or coalesce(p_filters->>'sort','random') not in ('random','oldest','newest','price-asc','price-desc')
   or coalesce(p_filters->>'kind','todo') not in ('todo','venta','donacion','destacado')
   or (p_filters ? 'minCondition' and p_filters->>'minCondition' is not null and p_filters->>'minCondition' !~ '^([0-9]|10)$')
   or (p_filters->>'sellerId' is not null and nullif(p_filters->>'sellerId','') is not null
     and p_filters->>'sellerId' !~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$')
   or exists(select 1 from unnest(array['onlyActive','onlyVerified','hideOwn','mobileUniformGrid']) flag
     where jsonb_typeof(p_filters->flag) not in ('boolean','null'))
   or coalesce(p_filters->>'layout','desktop') not in ('desktop','mobile')
   or public.catalog_search_price(p_filters->>'minPrice')>public.catalog_search_price(p_filters->>'maxPrice') then
   raise exception 'Revisa el orden, el estado o el rango de precios.' using errcode='22023';
 end if;
 return (
with search_input as (
    select public.catalog_search_normalize(p_filters->>'search') as term,
      coalesce((p_filters->>'minCondition')::integer,0) as min_condition,
      public.catalog_search_price(p_filters->>'minPrice') as min_price,
      public.catalog_search_price(p_filters->>'maxPrice') as max_price,
      coalesce(p_filters->>'sort','random') as sorting
  ), search_terms as (
    select *,array(select word from unnest(string_to_array(term,' ')) word where length(word)>=5 limit 2) as anchors
    from search_input
  ), effective_search as materialized (
    select *,public.catalog_search_prefix(term) as query,public.catalog_search_expansions(term) as synonyms,
      substring(term from '^(funda|control|tinta|cartucho|impresora|taladro|consola)( |$)') as product_word,
      (term ~ '^(iphone |xbox serie |playstation )' and term !~ '(^| )(funda|control|mando|carcasa|protector|repuesto|cargador)( |$)') as model_only,
      public.catalog_search_prefix(left(anchors[1],3)) as typo_prefix_first,
      public.catalog_search_prefix(left(anchors[2],3)) as typo_prefix_second
    from search_terms
  ), normalized as materialized (
    select a.id, a.created_at, a.is_featured,
      a.price, a.mode, s.sorting, s.term,
      case when s.term='' then 0 when a.catalog_search_rank_document @@ s.query then 2
        when a.catalog_search_rank_document @@ any(s.synonyms) then 1 else 0 end as match_priority,
      case when s.term='' then 0 else
        (case when title_key.value=s.term then 100
          when strpos(' '||title_key.value||' ',' '||s.term||' ')>0 then 45 else 0 end)
        + case when to_tsvector('simple',title_key.value) @@ s.query then 20 else 0 end
        + 12*ts_rank_cd(a.catalog_search_rank_document,s.query)
      end as relevance,
      coalesce(a.usuario_id,a.owner_id) as seller,
      coalesce(a.usuario_id, a.owner_id) = auth.uid() as own,
      case lower(trim(coalesce(nullif(a.estado, ''), a.status, 'disponible')))
        when 'available' then 'disponible' when 'reserved' then 'reservado'
        when 'delivered' then 'entregado'
        else lower(trim(coalesce(nullif(a.estado, ''), a.status, 'disponible'))) end as state,
      case when lower(a.mode) like '%don%' or lower(a.mode) like '%regal%' then 'donacion'
        when lower(a.mode) like '%venta%' then 'venta' else lower(trim(a.mode)) end as kind,
      lower(trim(coalesce(a.category, a.categoria, ''))) as category,
      lower(trim(coalesce(a.subcategory, a.subcategoria, ''))) as subcategory
    from public.articulos a cross join effective_search s
    cross join lateral (select public.catalog_search_normalize(coalesce(nullif(a.title,''),a.titulo,'')) value) title_key
    where (a.mode<>'venta' or a.inventory_available>0) and public.publication_activity_anchor(a.created_at,a.publication_expires_at) > now() - interval '1440 hours'
      and (s.min_condition = 0 or a.estado_producto >= s.min_condition)
      and (a.catalog_hide_at is null or a.catalog_hide_at>now())
      and
 ( -- seller_catalog_v1
   (nullif(p_filters->>'sellerId','') is null and a.city = coalesce(p_filters->>'city', 'Bogotá'))
   or (nullif(p_filters->>'sellerId','') is not null
     and coalesce(a.usuario_id,a.owner_id) = (p_filters->>'sellerId')::uuid)
 )
      and (coalesce(p_filters->>'locality', 'Todas') = 'Todas' or a.locality = p_filters->>'locality')
      and (a.mode<>'venta' or ((s.min_price is null or a.price>=s.min_price) and (s.max_price is null or a.price<=s.max_price)))
      and (s.product_word is null or
        (title_key.value||' '||public.catalog_search_normalize(coalesce(a.subcategory,a.subcategoria,''))) ~
          ('(^| )'||case s.product_word when 'control' then '(control|mando)' else s.product_word end||'( |$)'))
      and (s.product_word='impresora' and title_key.value ~ '^(tinta|cartucho|toner)( |$)') is not true
      and not (s.model_only and title_key.value ~ '^(funda|control|mando|carcasa|protector|repuesto|cargador)( |$)')
      and (btrim(coalesce(p_filters->>'search',''))='' or (s.term<>'' and (a.catalog_search_rank_document @@ s.query or a.catalog_search_rank_document @@ any(s.synonyms)
        or ((s.anchors[1] <% a.catalog_search_identity or s.anchors[2] <% a.catalog_search_identity
          or a.catalog_search_rank_document @@ s.typo_prefix_first
          or a.catalog_search_rank_document @@ s.typo_prefix_second)
          and public.catalog_search_typo(s.term,a.catalog_search_identity)))))
  ), seller_candidates as materialized (
    select distinct seller,mode from normalized
  ), visible_sellers as materialized (
    select seller,mode from seller_candidates
    where not seller_transition.offer_paused(mode,seller) and not public.account_publications_paused(seller)
      and (not coalesce((p_filters->>'onlyVerified')::boolean,false) or public.account_is_verified(seller))
  ), filtered as materialized (
    select n.* from normalized n join visible_sellers v using(seller,mode)
    where not (coalesce((p_filters->>'hideOwn')::boolean, false) and coalesce(own, false))
      and state in ('disponible','available','reservado')
      and (not coalesce((p_filters->>'onlyActive')::boolean, true) or state <> 'reservado')
      and (coalesce(p_filters->>'kind', 'todo') = 'todo'
        or (p_filters->>'kind' = 'destacado' and is_featured)
        or kind = p_filters->>'kind')
      and (coalesce(p_filters->>'category', 'Todo') = 'Todo' or category = lower(trim(p_filters->>'category')))
      and (coalesce(p_filters->>'subcategory', '') = '' or subcategory = lower(trim(p_filters->>'subcategory')))
  ), ranked as (
    select id, is_featured, row_number() over (
      order by
        case when sorting in ('price-asc','price-desc') then case when mode='venta' then 0 else 1 end end,
        case when sorting='price-asc' and mode='venta' then price end asc nulls last,
        case when sorting='price-desc' and mode='venta' then price end desc nulls last,
        case when term<>'' and sorting='random' then match_priority end desc,
        case when term<>'' and sorting='random' then relevance end desc,
        case when sorting='random'
          then md5(id::text || coalesce(p_filters->>'featuredSeed', '')) end,
        case when p_filters->>'sort' = 'oldest' then created_at end asc,
        case when p_filters->>'sort' = 'newest' then created_at end desc,
        id
    ) as base_position
    from filtered
  ), grouped as (
    select id, coalesce(is_featured, false) as is_featured,
      row_number() over (partition by coalesce(is_featured, false) order by base_position) as group_position
    from ranked
  ), ordered as (
    select id, row_number() over (order by is_featured desc,group_position,id) as position,
      dense_rank() over (order by is_featured desc,case when is_featured then group_position else (group_position+1)/2 end) as block_position
    from grouped
  ), layout_ordered as (
    select id,position,case when coalesce((p_filters->>'mobileUniformGrid')::boolean,false)
      then (position+1)/2 else block_position end as block_position from ordered
  ), counts as (
    select count(*) as total,
      greatest(1, case when p_filters->>'layout' = 'mobile'
        then ceil(coalesce(max(block_position), 0) / (case when p_filters->>'mobilePageRows' = '10' then 10.0 else 4.0 end))::integer
        else ceil(count(*) / (case when p_filters->>'desktopPageSize' = '16' then 16.0 when p_filters->>'desktopPageSize' = '17' then 17.0 when p_filters->>'desktopPageSize' = '18' then 18.0 when p_filters->>'desktopPageSize' = '14' then 14.0 when p_filters->>'desktopPageSize' = '15' then 15.0 when p_filters->>'desktopPageSize' = '11' then 11.0 when p_filters->>'desktopPageSize' = '12' then 12.0 else 9.0 end))::integer end) as page_count
    from layout_ordered
  ), totals as (
    select total, page_count,
      least(greatest(coalesce(p_page, 1), 1), page_count) as page from counts
  ), page_ids as (
    select id, position from layout_ordered
    where case when p_filters->>'layout' = 'mobile' then (block_position - 1) / (case when p_filters->>'mobilePageRows' = '10' then 10 else 4 end) + 1
      else (position - 1) / (case when p_filters->>'desktopPageSize' = '16' then 16 when p_filters->>'desktopPageSize' = '17' then 17 when p_filters->>'desktopPageSize' = '18' then 18 when p_filters->>'desktopPageSize' = '14' then 14 when p_filters->>'desktopPageSize' = '15' then 15 when p_filters->>'desktopPageSize' = '11' then 11 when p_filters->>'desktopPageSize' = '12' then 12 else 9 end) + 1 end = (select page from totals)
    order by position
  ), featured_ids as (
    select id,base_position from ranked where is_featured order by base_position limit 12
  )
  select jsonb_build_object('reuseImpact', public.market_reuse_impact(), 'sellerId', nullif(p_filters->>'sellerId',''), 'total', total, 'page', page, 'pageCount', page_count,
    'ids', coalesce((select jsonb_agg(id order by position) from page_ids), '[]'::jsonb),
    'featuredIds', coalesce((select jsonb_agg(id order by base_position) from featured_ids), '[]'::jsonb)) from totals
 );
end
$$;
notify pgrst,'reload schema';
commit;
