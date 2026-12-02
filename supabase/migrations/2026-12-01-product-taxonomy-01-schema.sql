begin;

create table if not exists public.market_product_categories (
 id text primary key check(id ~ '^[a-z0-9][a-z0-9-]{0,79}$'),
 filter_key text not null unique,
 name text not null check(length(trim(name)) between 2 and 100),
 icon text not null default 'Package',
 position int not null default 100,
 active boolean not null default true,
 condition_mode text not null default 'required' check(condition_mode in ('required','optional','none')),
 attributes jsonb not null default '[]' check(jsonb_typeof(attributes)='array')
);
create table if not exists public.market_product_subcategories (
 id text primary key check(id ~ '^[a-z0-9][a-z0-9-]{0,79}$'),
 category_id text not null references public.market_product_categories(id),
 filter_key text not null,
 name text not null check(length(trim(name)) between 2 and 100),
 position int not null default 100,
 active boolean not null default true,
 attributes jsonb not null default '[]' check(jsonb_typeof(attributes)='array'),
 unique(category_id,filter_key), unique(category_id,id)
);
alter table public.market_product_subcategories add column if not exists icon text;
create unique index if not exists market_product_category_names on public.market_product_categories(lower(trim(name)));
create unique index if not exists market_product_subcategory_names on public.market_product_subcategories(category_id,lower(trim(name)));

alter table public.articulos
 add column if not exists catalog_category_id text references public.market_product_categories(id),
 add column if not exists catalog_subcategory_id text,
 add column if not exists catalog_attributes jsonb not null default '{}',
 add column if not exists catalog_original jsonb,
 add column if not exists catalog_review boolean not null default false;
do $$ begin
 if not exists(select 1 from pg_constraint where conrelid='public.articulos'::regclass and conname='article_product_taxonomy_fk') then
  alter table public.articulos add constraint article_product_taxonomy_fk
   foreign key(catalog_category_id,catalog_subcategory_id) references public.market_product_subcategories(category_id,id);
 end if;
end $$;
create index if not exists article_product_taxonomy_idx on public.articulos(catalog_category_id,catalog_subcategory_id);
create index if not exists article_product_attributes_idx on public.articulos using gin(catalog_attributes jsonb_path_ops);
create index if not exists article_product_taxonomy_review_idx on public.articulos(id) where catalog_review;

alter table public.market_product_categories enable row level security;
alter table public.market_product_subcategories enable row level security;
revoke all on public.market_product_categories,public.market_product_subcategories from public,anon,authenticated;

create or replace function public.market_product_taxonomy()
returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',c.id,'key',c.filter_key,'label',c.name,'icon',c.icon,
 'condition',c.condition_mode,'attributes',(select coalesce(jsonb_agg(a.value),'[]') from jsonb_array_elements(c.attributes) a where coalesce((a.value->>'active')::boolean,true)),
 'children', (select coalesce(jsonb_agg(jsonb_build_object('id',s.id,'key',s.filter_key,'label',s.name,'icon',s.icon,
 'attributes',(select coalesce(jsonb_agg(a.value),'[]') from jsonb_array_elements(s.attributes) a where coalesce((a.value->>'active')::boolean,true))) order by s.position,s.name),'[]')
 from public.market_product_subcategories s where s.category_id=c.id and s.active))
 order by c.position,c.name),'[]') from public.market_product_categories c where c.active;
$$;

create or replace function public.catalog_prohibited(p_title text)
returns boolean language sql immutable set search_path='' as $$
 select (coalesce(p_title,'') ~* '^ *(se (vende|arrienda|alquila) +)?((venta|arriendo|alquiler|arrendamiento) de +)?(casa|apartamento|apartaestudio|lote|terreno|finca|oficina|local comercial|autom[oó]vil|carro|camioneta|cami[oó]n|motocicleta|moto|veh[ií]culo) +(en |complet[oa]|para (alquilar|arrendar|venta)|usad[oa]|nuev[oa]|modelo|[12][0-9]{3})'
 or coalesce(p_title,'') ~* '^ *(ofrezco servicios|servicios profesionales|servicio(s)? de|arriendo de|alquiler de|arrendamiento de|finca ra[ií]z)([[:space:]]|$)'
 or coalesce(p_title,'') ~* '^ *(vendo|se vende|venta de) +(casa|apartamento|apartaestudio|lote|terreno|finca|oficina|local comercial|autom[oó]vil|carro|camioneta|cami[oó]n|motocicleta|moto|veh[ií]culo)([[:space:]]|$)')
 and coalesce(p_title,'') !~* ' (para (perros?|gatos?|mascotas)|a escala|de juguete)([[:space:]]|$)';
$$;

create or replace function public.catalog_attribute_schema(p_fields jsonb)
returns void language plpgsql immutable set search_path='' as $$
declare f jsonb; identifiers text[]:='{}'; k text;
begin
 if jsonb_typeof(p_fields) is distinct from 'array' or jsonb_array_length(p_fields)>18 then raise exception 'Configura hasta 18 atributos por nivel.'; end if;
 for f in select value from jsonb_array_elements(p_fields) loop
  k:=f->>'id';
  if k is null or k !~ '^[a-z0-9][a-z0-9-]{0,79}$' or k=any(identifiers)
     or length(coalesce(trim(f->>'name'),'')) not between 2 and 80
     or coalesce(f->>'type','') not in ('text','number','select','multiple','boolean')
     or length(coalesce(f->>'unit',''))>24
     or coalesce(jsonb_typeof(f->'required'),'boolean')<>'boolean'
     or coalesce(jsonb_typeof(f->'active'),'boolean')<>'boolean'
     or coalesce(f->>'position','0') !~ '^[0-9]{1,5}$' then raise exception 'La definición de un atributo no es válida.'; end if;
  if f->>'type' in ('select','multiple') then
   if jsonb_typeof(f->'options') is distinct from 'array' or jsonb_array_length(f->'options') not between 1 and 40 then raise exception 'Agrega entre 1 y 40 opciones.'; end if;
   if exists(select 1 from jsonb_array_elements(f->'options') j where jsonb_typeof(j)<>'string' or length(trim(j#>>'{}')) not between 1 and 80)
    or (select count(distinct lower(trim(j))) from jsonb_array_elements_text(f->'options') j)<>jsonb_array_length(f->'options') then raise exception 'Las opciones deben tener texto y ser únicas.'; end if;
  end if;
  identifiers:=array_append(identifiers,k);
 end loop;
end;
$$;

create or replace function public.catalog_check_attributes(p_schema jsonb,p_values jsonb)
returns void language plpgsql stable set search_path='' as $$
declare f record; v jsonb; string_value text;
begin
 if jsonb_typeof(p_values) is distinct from 'object' or octet_length(p_values::text)>12000 then raise exception 'Los atributos de la publicación no son válidos.'; end if;
 for f in select entry.key,entry.value from jsonb_each(p_schema) entry
   where coalesce((entry.value->>'active')::boolean,true) loop
  v:=p_values->f.key;
  if v is null or v='null' or v='""' or v='[]' then
   if coalesce((f.value->>'required')::boolean,false) then raise exception 'Completa el atributo %.',f.value->>'name'; end if;
   continue;
  end if;
  string_value:=v#>>'{}';
  if not (case f.value->>'type'
    when 'text' then jsonb_typeof(v)='string' and length(trim(string_value)) between 1 and 250 and public.publication_text_problem(string_value) is null
    when 'number' then jsonb_typeof(v)='number'
    when 'boolean' then jsonb_typeof(v)='boolean'
    when 'select' then jsonb_typeof(v)='string' and (f.value->'options') ? string_value
    when 'multiple' then jsonb_typeof(v)='array' and (f.value->'options') @> v
    else false end) then raise exception 'Revisa el valor de %.',f.value->>'name'; end if;
 end loop;
end;
$$;

create or replace function public.staff_product_taxonomy()
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 perform public.staff_require('team');
 return jsonb_build_object('categories',(select coalesce(jsonb_agg(to_jsonb(c)||jsonb_build_object(
 'total',(select count(*) from public.articulos a where a.catalog_category_id=c.id),
 'children',(select coalesce(jsonb_agg(to_jsonb(s)||jsonb_build_object('total',(select count(*) from public.articulos a where a.catalog_subcategory_id=s.id)) order by s.position,s.name),'[]')
 from public.market_product_subcategories s where s.category_id=c.id)) order by c.position,c.name),'[]') from public.market_product_categories c),
 'reviewCount',(select count(*) from public.articulos where catalog_review),
 'review',(select coalesce(jsonb_agg(to_jsonb(r)),'[]') from (select id,title,category,subcategory from public.articulos where catalog_review order by id limit 100) r));
end;
$$;

create or replace function public.staff_save_product_taxonomy(p_kind text,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_id text:=nullif(p_data->>'id',''); v_name text:=trim(p_data->>'name'); v_parent text:=p_data->>'category_id';
 v_attributes jsonb:=coalesce(p_data->'attributes','[]'); v_active boolean:=coalesce((p_data->>'active')::boolean,true);
 v_order int:=coalesce((p_data->>'position')::int,100);
begin
 perform public.staff_require('team');
 if p_kind not in ('category','subcategory') or p_kind is null or length(coalesce(v_name,'')) not between 2 and 100 or v_name ~ '[[:cntrl:]]'
 or v_name ~* '^ *(servicios([[:space:]]|$)|finca ra[ií]z|arrendamientos|inmuebles|autom[oó]viles$|motocicletas$|camiones$|veh[ií]culos( completos)?$)'
 or v_name ~* '^(casas?|apartamentos?|apartaestudios?|lotes?|terrenos?|oficinas?|locales comerciales|carros?|camionetas?|motos?|autom[oó]vil(es)?|motocicletas?|cami[oó]n(es)?|veh[ií]culos? motorizados?)$'
 or public.catalog_prohibited(v_name) then raise exception 'Usa un nombre válido para una categoría de productos físicos.'; end if;
 if coalesce(nullif(p_data->>'icon',''),'Package') not in
 ('Smartphone','Monitor','Headphones','Refrigerator','Sofa','Shirt','Footprints','Sparkles','Cog','Wrench','BrickWall','Hammer','Factory','Store','Dumbbell','Bike','Guitar','Gamepad2','Baby','Puzzle','PawPrint','BookOpen','Palette','Camera','Sprout','ClipboardList','Recycle','Package') then
  raise exception 'Selecciona un icono del catálogo.';
 end if;
 perform public.catalog_attribute_schema(v_attributes);
 if p_kind='category' then
  if v_id is null then
   insert into public.market_product_categories(id,filter_key,name,position,active,icon,condition_mode,attributes)
   values(gen_random_uuid()::text,v_name,v_name,v_order,v_active,coalesce(p_data->>'icon','Package'),coalesce(p_data->>'condition_mode','required'),v_attributes);
  else
   update public.market_product_categories set name=v_name,position=v_order,active=v_active,icon=p_data->>'icon',
     condition_mode=p_data->>'condition_mode',attributes=v_attributes where id=v_id;
   if not found then raise exception 'Categoría inexistente.'; end if;
  end if;
 else
  if v_id is null then
   insert into public.market_product_subcategories(id,category_id,filter_key,name,position,active,attributes,icon)
   values(gen_random_uuid()::text,v_parent,v_name,v_name,v_order,v_active,v_attributes,nullif(p_data->>'icon',''));
  else
   update public.market_product_subcategories set name=v_name,position=v_order,active=v_active,attributes=v_attributes,icon=nullif(p_data->>'icon','')
    where id=v_id and category_id=v_parent;
   if not found then raise exception 'Subcategoría inexistente.'; end if;
  end if;
 end if;
 insert into public.staff_audit(actor_id,action,target_id,reason,changes)
 values(auth.uid(),'catalog.taxonomy',null,'Edición de taxonomía',jsonb_build_object('kind',p_kind,'id',v_id,'name',v_name));
 return public.staff_product_taxonomy();
end;
$$;

revoke all on function public.catalog_prohibited(text),public.catalog_attribute_schema(jsonb),public.catalog_check_attributes(jsonb,jsonb),
 public.staff_product_taxonomy(),public.staff_save_product_taxonomy(text,jsonb),public.market_product_taxonomy() from public,anon,authenticated;
grant execute on function public.market_product_taxonomy() to anon,authenticated;
grant execute on function public.staff_product_taxonomy(),public.staff_save_product_taxonomy(text,jsonb) to authenticated;
commit;
