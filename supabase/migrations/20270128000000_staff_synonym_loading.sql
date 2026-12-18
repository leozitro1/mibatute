begin;
-- staff_require updates last_seen_at. PostgREST must allow a read-write transaction.
alter function public.staff_catalog_search_synonyms() volatile;
select pg_advisory_xact_lock(hashtextextended('catalog-search-synonyms',0));

-- Only consolidate known variants when the original group still exists.
do $$
declare
  original text[];
  combined text[];
  keep_id uuid;
  merged_terms text[];
begin
  for original, combined in
    select * from (values
      (array['celular','teléfono móvil'],array['celular','teléfono móvil','movil','celu','iphone','nokia']),
      (array['tenis','zapatillas'],array['tenis','zapatillas','sneakers','jordan'])
    ) as pairs(base, merged)
  loop
    select id into keep_id from public.catalog_search_synonyms
      where active and terms = original order by id limit 1 for update;
    if keep_id is null then continue; end if;
    with retired as (
      update public.catalog_search_synonyms
      set active=false
      where active and id<>keep_id and (
        (original[1]='celular' and terms in (
          array['movil','celular','celu'],array['Celular','movil','celu','iphone'],
          array['Celular','movil','celu','iphone','nokia']))
        or (original[1]='tenis' and terms=array['Tenis','sneakers','jordan','zapatillas'])
      ) returning terms
    )
    select array_agg(term order by ord) into merged_terms
    from unnest(combined) with ordinality as names(term,ord)
    where term=any(original) or exists (
      select from retired r, unnest(r.terms) t where lower(t)=term
    );
    if merged_terms is distinct from original then
      update public.catalog_search_synonyms set terms=merged_terms where id=keep_id;
    end if;
  end loop;
end $$;
create or replace function public.staff_save_catalog_search_synonym(p_id uuid,p_terms text[],p_active boolean) returns uuid
language plpgsql security definer set search_path='' as $$
declare group_id uuid; prior jsonb;
begin
 perform public.staff_require('team');
 if cardinality(p_terms) is null or cardinality(p_terms) not between 2 and 8 or p_active is null
 or exists(select 1 from unnest(p_terms) t where t is null or length(t)>70 or public.catalog_search_normalize(t)='')
 or (select count(distinct public.catalog_search_normalize(t)) from unnest(p_terms) t)<>cardinality(p_terms)
 then raise exception 'Escribe de dos a ocho términos distintos por grupo.' using errcode='22023';end if;
 perform pg_advisory_xact_lock(hashtextextended('catalog-search-synonyms',0));
 if p_active and exists (
   select 1 from public.catalog_search_synonyms g
   where g.active and g.id is distinct from p_id and (
     public.catalog_search_normalize(g.terms[1]) = public.catalog_search_normalize(p_terms[1])
     or array(select public.catalog_search_normalize(t) from unnest(g.terms) t order by 1)
      = array(select public.catalog_search_normalize(t) from unnest(p_terms) t order by 1)
   )
 ) then
   raise exception 'Ya existe un grupo activo con ese título o esos mismos términos. Edita el grupo existente.';
 end if;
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
notify pgrst, 'reload schema';
commit;
select count(*) filter(where active) as activos, count(*) as total from public.catalog_search_synonyms;
