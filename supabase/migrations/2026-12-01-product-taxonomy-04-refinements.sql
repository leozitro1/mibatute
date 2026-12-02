begin;

-- Move specifications to the subcategories where they describe the product.
create temporary table scoped_product_fields (
 category_id text, field_id text, subcategories text[], primary key(category_id,field_id)
) on commit drop;
insert into scoped_product_fields values
 ('telefonia','almacenamiento',array['telefonia-celulares','telefonia-relojes-inteligentes']),
 ('telefonia','memoria-ram',array['telefonia-celulares']),
 ('computadores','procesador',array['computadores-portatiles','computadores-computadores-de-escritorio']),
 ('computadores','memoria-ram',array['computadores-portatiles','computadores-computadores-de-escritorio']),
 ('computadores','almacenamiento',array['computadores-portatiles','computadores-computadores-de-escritorio']),
 ('computadores','tarjeta-grafica',array['computadores-portatiles','computadores-computadores-de-escritorio']),
 ('electrodomesticos','capacidad',array['electrodomesticos-neveras-y-congeladores','electrodomesticos-lavadoras-y-secadoras','electrodomesticos-climatizacion-domestica']),
 ('ropa','talla',array['ropa-ropa-de-mujer','ropa-ropa-de-hombre','ropa-ropa-unisex','ropa-uniformes']),
 ('ropa','genero',array['ropa-ropa-de-mujer','ropa-ropa-de-hombre','ropa-ropa-unisex','ropa-uniformes']),
 ('herramientas','potencia',array['herramientas-herramientas-electricas']),
 ('herramientas','voltaje',array['herramientas-herramientas-electricas']),
 ('industria','horas-de-uso',array['industria-maquinaria-industrial','industria-bombas-y-motores-industriales','industria-compresores','industria-equipos-de-soldadura']),
 ('deportes','talla',array['deportes-natacion','deportes-patinaje','deportes-proteccion-deportiva']),
 ('ciclismo','marco',array['ciclismo-bicicletas-convencionales']),
 ('ciclismo','tamano-del-rin',array['ciclismo-bicicletas-convencionales','ciclismo-repuestos-de-bicicleta']),
 ('videojuegos','formato',array['videojuegos-juegos-de-video']),
 ('videojuegos','modelo',array['videojuegos-consolas','videojuegos-controles-y-perifericos-de-consolas','videojuegos-repuestos-de-consolas']),
 ('fotografia','montura',array['fotografia-camaras','fotografia-lentes']);

create temporary table product_selector_options (
 category_id text, field_id text, options jsonb, primary key(category_id,field_id)
) on commit drop;
insert into product_selector_options values
 ('telefonia','marca','["Apple","Samsung","Xiaomi","Motorola","Honor","Huawei","Oppo","Realme","Nokia","Sin marca","Otra"]'),
 ('computadores','marca','["Acer","Apple","ASUS","Dell","HP","Lenovo","LG","MSI","Samsung","Sin marca","Otra"]'),
 ('electronica','marca','["Sony","Samsung","LG","JBL","Bose","Philips","Panasonic","Sennheiser","Sin marca","Otra"]'),
 ('electrodomesticos','marca','["Haceb","Challenger","Whirlpool","Samsung","LG","Electrolux","Mabe","Sin marca","Otra"]'),
 ('ropa','marca','["Adidas","Nike","Puma","Levi’s","Zara","Gef","Totto","Sin marca","Otra"]'),
 ('calzado','marca','["Adidas","Nike","Puma","Reebok","Converse","Vans","Skechers","Bata","Sin marca","Otra"]'),
 ('videojuegos','marca','["Sony","Microsoft","Nintendo","Logitech","Razer","Sin marca","Otra"]'),
 ('ropa','talla','["XS","S","M","L","XL","XXL","XXXL","Única","Otra"]'),
 ('deportes','talla','["XS","S","M","L","XL","XXL","Única","Otra"]'),
 ('calzado','talla','["28","29","30","31","32","33","34","35","36","37","38","39","40","41","42","43","44","45","46","47","48","Otra"]'),
 ('telefonia','almacenamiento','["4","8","16","32","64","128","256","512","1024","Otra"]'),
 ('computadores','almacenamiento','["64","128","256","500","512","1000","1024","2000","2048","4000","4096","Otra"]'),
 ('videojuegos','plataforma','["PlayStation 5","PlayStation 4","PlayStation 3","Xbox Series X|S","Xbox One","Xbox 360","Nintendo Switch 2","Nintendo Switch","Nintendo 3DS","Nintendo Wii","PC","Otra"]');

update public.market_product_categories c
set attributes=(select jsonb_agg(
  case when o.options is null or f.value->>'type' in ('select','multiple') then f.value
  else f.value || jsonb_build_object('type','select','options',o.options) end order by f.ord)
  from jsonb_array_elements(c.attributes) with ordinality f(value,ord)
  left join product_selector_options o on o.category_id=c.id and o.field_id=f.value->>'id')
where exists(select 1 from product_selector_options o where o.category_id=c.id);

with moved as (
 select s.id, jsonb_agg(f.value order by f.ord) as fields
 from scoped_product_fields spec
 join public.market_product_categories c on c.id=spec.category_id
 join public.market_product_subcategories s on s.category_id=c.id and s.id=any(spec.subcategories)
 cross join lateral jsonb_array_elements(c.attributes) with ordinality f(value,ord)
 where f.value->>'id'=spec.field_id
 and not exists(select 1 from jsonb_array_elements(s.attributes) existing where existing->>'id'=spec.field_id)
 group by s.id
)
update public.market_product_subcategories s set attributes=s.attributes||moved.fields
from moved where moved.id=s.id;

update public.market_product_categories c
set attributes=(select coalesce(jsonb_agg(f.value order by f.ord),'[]')
  from jsonb_array_elements(c.attributes) with ordinality f(value,ord)
  where not exists(select 1 from scoped_product_fields spec where spec.category_id=c.id and spec.field_id=f.value->>'id'))
where exists(select 1 from scoped_product_fields spec where spec.category_id=c.id);

update public.market_product_subcategories set attributes=attributes ||
 '[{"id":"diagonal","name":"Tamaño de pantalla","type":"number","unit":"pulgadas","position":20},
   {"id":"resolucion","name":"Resolución","type":"select","options":["HD","Full HD","QHD","4K","Otra"],"position":30}]'
where id='computadores-monitores' and not attributes @> '[{"id":"diagonal"}]';

-- Selectors with «Otra» accept a custom value; historic numeric storage remains valid.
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
    when 'select' then case jsonb_typeof(v)
      when 'number' then f.key='almacenamiento' and
        ((f.value->'options') ? string_value or ((f.value->'options') ? 'Otra' and (v::text)::numeric>0))
      when 'string' then (f.value->'options') ? string_value
        or ((f.value->'options') ? 'Otra' and length(trim(string_value)) between 1 and 250
            and public.publication_text_problem(string_value) is null)
      else false end
    when 'multiple' then jsonb_typeof(v)='array' and (f.value->'options') @> v
    else false end) then raise exception 'Revisa el valor de %.',f.value->>'name'; end if;
 end loop;
end;
$$;

create or replace function public.catalog_prohibited(p_title text)
returns boolean language sql immutable set search_path='' as $$
 with input as (
  select trim(lower(regexp_replace(coalesce(p_title,''),'[[:space:]]+',' ','g'))) as title
 ), terms as (
  select '(casa|apartamento|apartaestudio|lote|terreno|finca|oficina|local comercial|autom[oó]vil|carro|camioneta|cami[oó]n|motocicleta|moto|veh[ií]culo)' as restricted,
    '(perros?|perrit[oa]s?|cachorr[oa]s?|gat[oa]s?|gatit[oa]s?|conej[oa]s?|h[aá]msters?|aves?|loros?|canarios?|gallinas?|pollitos?|peces|pez|tortugas?|caballos?|animales? vivos?|mascotas?)' as animal
 )
 select (title !~ ' (de peluche|de juguete|a escala)( |$)' and (title ~ ('^(?:(?:vendo|vendemos|se vende|venta de|ofrezco|se dona|doy en adopci[oó]n) (?:un[ao]? )?)?'||animal
   ||'(?:$| (?:en venta|en adopci[oó]n|vivos?|vivas?|de raza|macho|hembra|beb[eé]|adult[oa]s?|pug|husky|labrador|bulldog|siam[eé]s|persa|golden|pastor alem[aá]n|betta|guppy|de [0-9]+)(?: |$))')
  or title ~ ('^(?:vendo|vendemos|se vende|venta de|ofrezco|se dona|doy en adopci[oó]n) (?:un[ao]? )?'||animal||'(?: |$)')))
  or (
   title !~ ' (a escala|de juguete)( |$)'
   and title !~ '^(casa|cama|refugio) para (perros?|gatos?|mascotas)( |$)'
   and (
    title ~ ('^(?:(?:vendo|vendemos|se vende|se arrienda|se alquila|venta de|arriendo de|alquiler de|arrendamiento de) (?:un[ao]? )?)?'||restricted||'$')
    or title ~ ('^(?:vendo|vendemos|se vende|venta de) (?:un[ao]? )?'||restricted||'( |$)')
    or title ~ ('^'||restricted||' (en |complet[oa]|para (alquilar|arrendar|venta)|usad[oa]|nuev[oa]|amoblad[oa]|modelo|[12][0-9]{3})')
    or title ~ '^(ofrezco servicios|servicios profesionales|servicios? de|clases particulares|finca ra[ií]z)( |$)'
    or title ~ '^(?:se (?:arrienda|alquila)|arriendo|alquilo|alquiler|arrendamiento)( |$)'
   )
  )
 from input cross join terms;
$$;

do $$
declare definition text:=pg_get_functiondef('public.guard_product_taxonomy()'::regprocedure);
 old_check text:=$old$public.catalog_prohibited(coalesce(nullif(new.title,''),new.titulo))$old$;
 new_check text:=$new$(public.catalog_prohibited(coalesce(nullif(new.title,''),new.titulo))
     or exists(select 1
       from regexp_split_to_table(coalesce(new.description,''), '[.!?\n]+') line
       where trim(line) ~* '^(vendo|vendemos|se vende|venta de|se dona|doy en adopci[oó]n|ofrezco servicios|servicios? de|se arrienda|se alquila|arriendo|alquilo|alquiler|arrendamiento)([[:space:]]|$)'
         and public.catalog_prohibited(line)))$new$;
begin
 if strpos(definition,'regexp_split_to_table')>0 then return; end if;
 if strpos(definition,old_check)=0 then raise exception 'No se encontró la protección de publicaciones esperada.'; end if;
 definition:=replace(definition,old_check,new_check);
 definition:=replace(definition,
  '(new.title,new.titulo) is distinct from (old.title,old.titulo)',
  '(new.title,new.titulo,new.description) is distinct from (old.title,old.titulo,old.description)');
 execute definition;
end;
$$;

-- Keep subcategory overrides until inheritance is resolved by the form.
do $$
declare definition text:=pg_get_functiondef('public.market_product_taxonomy()'::regprocedure);
 anchor text:=$old$from jsonb_array_elements(s.attributes) a where coalesce((a.value->>'active')::boolean,true)$old$;
begin
 if strpos(definition,anchor)>0 then
  execute replace(definition,anchor,'from jsonb_array_elements(s.attributes) a');
 end if;
end;
$$;

commit;
