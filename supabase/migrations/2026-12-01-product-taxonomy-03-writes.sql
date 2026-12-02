begin;

create table if not exists public.market_product_legacy_map(
 old_category text not null,old_subcategory text not null,category_id text not null references public.market_product_categories(id),
 new_subcategory text not null,primary key(old_category,old_subcategory)
);
alter table public.market_product_legacy_map enable row level security;
revoke all on public.market_product_legacy_map from public,anon,authenticated;
insert into public.market_product_legacy_map values
('Hogar & Muebles','Muebles','hogar','Muebles'),
('Hogar & Muebles','Decoración','hogar','Decoración'),
('Hogar & Muebles','Electrodomésticos','electrodomesticos','Pequeños electrodomésticos'),
('Hogar & Muebles','Colchones','hogar','Colchones'),
('Hogar & Muebles','Cocina','hogar','Menaje'),
('Hogar & Muebles','Iluminación','hogar','Iluminación'),
('Hogar & Muebles','Jardín & Plantas','hogar','Jardinería doméstica'),
('Hogar & Muebles','Organización & Limpieza','hogar','Organización'),
('Hogar & Muebles','Ropa de cama & Baño','hogar','Ropa de cama y baño'),
('Hogar & Muebles','Otros','otros','Otros productos físicos'),
('Electrónica & Tecnología','Celulares','telefonia','Celulares'),
('Electrónica & Tecnología','Computadores','computadores','Portátiles'),
('Electrónica & Tecnología','Televisores','electronica','Televisores'),
('Electrónica & Tecnología','Repuestos','electronica','Componentes electrónicos'),
('Electrónica & Tecnología','Chatarra electrónica','reciclaje','Chatarra electrónica'),
('Electrónica & Tecnología','Audio & Sonido','electronica','Equipos de sonido'),
('Electrónica & Tecnología','Videojuegos & Consolas','videojuegos','Consolas'),
('Electrónica & Tecnología','Cámaras & Fotografía','fotografia','Cámaras'),
('Electrónica & Tecnología','Accesorios tecnológicos','computadores','Periféricos'),
('Electrónica & Tecnología','Otros','otros','Otros productos físicos'),
('Construcción & Herramientas','Materiales','construccion','Materiales de obra'),
('Construcción & Herramientas','Herramientas','herramientas','Herramientas manuales'),
('Construcción & Herramientas','Madera','construccion','Madera para obra'),
('Construcción & Herramientas','Metales','construccion','Perfiles y metales'),
('Construcción & Herramientas','Baños & Sanitarios','construccion','Sanitarios y baños'),
('Construcción & Herramientas','Plomería & Grifería','construccion','Plomería y grifería'),
('Construcción & Herramientas','Puertas & Ventanas','construccion','Puertas y ventanas'),
('Construcción & Herramientas','Electricidad','construccion','Material eléctrico'),
('Construcción & Herramientas','Pisos & Revestimientos','construccion','Pisos y revestimientos'),
('Construcción & Herramientas','Pintura & Acabados','construccion','Pinturas y acabados'),
('Construcción & Herramientas','Otros','otros','Otros productos físicos'),
('Ropa & Textiles','Ropa','ropa','Ropa unisex'),
('Ropa & Textiles','Retazos','ropa','Telas y confección'),
('Ropa & Textiles','Telas','ropa','Telas y confección'),
('Ropa & Textiles','Uniformes','ropa','Uniformes'),
('Ropa & Textiles','Calzado','calzado','Zapatos'),
('Ropa & Textiles','Bolsos & Maletas','ropa','Bolsos y maletas'),
('Ropa & Textiles','Accesorios','ropa','Joyería y relojes'),
('Ropa & Textiles','Ropa de trabajo','ropa','Uniformes'),
('Ropa & Textiles','Otros','otros','Otros productos físicos'),
('Reciclaje & Reutilización','Plásticos','reciclaje','Plásticos recuperados'),
('Reciclaje & Reutilización','Vidrio','reciclaje','Vidrio recuperado'),
('Reciclaje & Reutilización','Cartón','reciclaje','Papel y cartón'),
('Reciclaje & Reutilización','Materias primas','reciclaje','Materias primas recuperadas'),
('Reciclaje & Reutilización','Papel','reciclaje','Papel y cartón'),
('Reciclaje & Reutilización','Textiles para reciclar','reciclaje','Textiles recuperados'),
('Reciclaje & Reutilización','Caucho','reciclaje','Caucho recuperado'),
('Reciclaje & Reutilización','Envases & Empaques','reciclaje','Envases reutilizables'),
('Reciclaje & Reutilización','Otros','otros','Otros productos físicos'),
('Infantil & Juguetes','Juguetes','juguetes','Juguetes infantiles'),
('Infantil & Juguetes','Ropa infantil','infantil','Ropa infantil'),
('Infantil & Juguetes','Coches y sillas','infantil','Coches y sillas infantiles'),
('Infantil & Juguetes','Lactancia','infantil','Lactancia y alimentación'),
('Infantil & Juguetes','Escolar','oficina','Útiles escolares'),
('Infantil & Juguetes','Muebles infantiles','infantil','Muebles infantiles'),
('Infantil & Juguetes','Seguridad infantil','infantil','Seguridad infantil'),
('Infantil & Juguetes','Juegos de mesa','juguetes','Juegos de mesa'),
('Infantil & Juguetes','Otros','otros','Otros productos físicos'),
('Deportes & Movilidad','Bicicletas','ciclismo','Bicicletas convencionales'),
('Deportes & Movilidad','Patines','deportes','Patinaje'),
('Deportes & Movilidad','Gimnasio','deportes','Equipos de gimnasio'),
('Deportes & Movilidad','Autopartes','vehiculos','Accesorios para automóviles'),
('Deportes & Movilidad','Camping & Aire libre','deportes','Camping'),
('Deportes & Movilidad','Deportes de equipo','deportes','Deportes de equipo'),
('Deportes & Movilidad','Cascos & Protección','deportes','Protección deportiva'),
('Deportes & Movilidad','Otros','otros','Otros productos físicos'),
('Libros & Educación','Libros','libros','Literatura'),
('Libros & Educación','Cuadernos y útiles','oficina','Útiles escolares'),
('Libros & Educación','Tecnología educativa','libros','Material didáctico físico'),
('Libros & Educación','Instrumentos','musica','Accesorios para instrumentos'),
('Libros & Educación','Material de arte & Manualidades','arte','Materiales de arte'),
('Libros & Educación','Material de oficina','oficina','Papelería'),
('Libros & Educación','Otros','otros','Otros productos físicos'),
('Mascotas','Accesorios','mascotas','Accesorios para mascotas'),
('Mascotas','Alimento','mascotas','Alimento para mascotas'),
('Mascotas','Camas y casas','mascotas','Camas y refugios'),
('Mascotas','Salud','mascotas','Higiene y cuidado animal'),
('Mascotas','Juguetes','mascotas','Juguetes para mascotas'),
('Mascotas','Transportadoras','mascotas','Transportadoras'),
('Mascotas','Higiene & Cuidado','mascotas','Higiene y cuidado animal'),
('Mascotas','Acuarios & Accesorios','mascotas','Acuarios'),
('Mascotas','Otros','otros','Otros productos físicos'),
('Antigüedades & Coleccionables','Monedas','arte','Monedas y billetes'),
('Antigüedades & Coleccionables','Relojes','ropa','Joyería y relojes'),
('Antigüedades & Coleccionables','Arte','arte','Obras de arte'),
('Antigüedades & Coleccionables','Coleccionables','arte','Figuras coleccionables'),
('Antigüedades & Coleccionables','Vintage','arte','Antigüedades'),
('Antigüedades & Coleccionables','Discos & Música','arte','Discos y vinilos'),
('Antigüedades & Coleccionables','Figuras & Miniaturas','arte','Figuras coleccionables'),
('Antigüedades & Coleccionables','Sellos & Postales','arte','Sellos y postales'),
('Antigüedades & Coleccionables','Otros','otros','Otros productos físicos') on conflict do nothing;

-- Keep the old labels for review and preserve the existing search and filter columns.
drop trigger if exists zz_product_taxonomy on public.articulos;
alter table public.articulos disable trigger guard_publication_text;
with legacy as (
 select a.id,a.category,a.categoria,a.subcategory,a.subcategoria,
  c.filter_key category_key,s.filter_key subcategory_key,c.id category_id,s.id subcategory_id,
  s.id is null or public.catalog_prohibited(coalesce(a.title,a.titulo)) as review
 from public.articulos a
 left join public.market_product_legacy_map m on lower(trim(m.old_category))=lower(trim(coalesce(nullif(a.category,''),a.categoria,'')))
  and lower(trim(m.old_subcategory))=lower(trim(coalesce(nullif(a.subcategory,''),a.subcategoria,'')))
 left join public.market_product_categories c on c.id=m.category_id
 left join public.market_product_subcategories s on s.category_id=c.id and s.filter_key=m.new_subcategory
 where a.catalog_original is null and a.catalog_category_id is null
)
update public.articulos a set
 catalog_original=jsonb_build_object('category',l.category,'categoria',l.categoria,'subcategory',l.subcategory,'subcategoria',l.subcategoria),
 catalog_review=l.review,
 catalog_category_id=case when not l.review then l.category_id end,
 catalog_subcategory_id=case when not l.review then l.subcategory_id end,
 category=case when not l.review then l.category_key else a.category end,
 categoria=case when not l.review then l.category_key else a.categoria end,
 subcategory=case when not l.review then l.subcategory_key else a.subcategory end,
 subcategoria=case when not l.review then l.subcategory_key else a.subcategoria end
from legacy l where a.id=l.id;
alter table public.articulos enable trigger guard_publication_text;

create or replace function public.guard_product_taxonomy()
returns trigger language plpgsql security definer set search_path='' as $$
declare c public.market_product_categories%rowtype; s public.market_product_subcategories%rowtype;
 rules jsonb; same_category boolean; changed_title boolean;
begin
 if tg_op='UPDATE' then
  new.catalog_original:=old.catalog_original;
  new.catalog_review:=old.catalog_review;
  new.catalog_category_id:=old.catalog_category_id;
  new.catalog_subcategory_id:=old.catalog_subcategory_id;
  same_category:=(new.category,new.subcategory) is not distinct from (old.category,old.subcategory);
  if same_category then
   new.categoria:=old.categoria;
   new.subcategoria:=old.subcategoria;
  end if;
  changed_title:=(new.title,new.titulo) is distinct from (old.title,old.titulo);
  if changed_title and public.catalog_prohibited(coalesce(nullif(new.title,''),new.titulo)) then
   raise exception 'Solo se admiten productos físicos permitidos en Mercaremate.';
  end if;
  if same_category and (new.catalog_attributes,new.estado_producto) is not distinct from (old.catalog_attributes,old.estado_producto) then
   return new;
  end if;
  if new.catalog_attributes is distinct from old.catalog_attributes and auth.uid()=old.owner_id then
   perform public.assert_article_editable(old.id);
  end if;
  -- Legacy listings can still be edited without being forced into an inaccurate category.
  if same_category and old.catalog_category_id is null and new.catalog_attributes is not distinct from old.catalog_attributes then return new; end if;
 else
  new.catalog_original:=null;
  if public.catalog_prohibited(coalesce(nullif(new.title,''),new.titulo)) then
   raise exception 'Solo se admiten productos físicos permitidos en Mercaremate.';
  end if;
 end if;
 select * into c from public.market_product_categories where filter_key=new.category for share;
 select * into s from public.market_product_subcategories where category_id=c.id and filter_key=new.subcategory for share;
 if c.id is null or s.id is null or not c.active or not s.active then
  raise exception 'Selecciona una categoría y subcategoría activas.';
 end if;
 if c.condition_mode='required' and new.estado_producto is null then raise exception 'Indica la condición del producto entre 1 y 10.'; end if;
 if new.estado_producto is not null and new.estado_producto not between 1 and 10 then raise exception 'La condición debe estar entre 1 y 10.'; end if;
 if tg_op='INSERT' and c.condition_mode='none' then new.estado_producto:=null; end if;
 select coalesce(jsonb_object_agg(f.value->>'id',f.value),'{}') into rules from jsonb_array_elements(c.attributes) f;
 select rules||coalesce(jsonb_object_agg(f.value->>'id',f.value),'{}') into rules from jsonb_array_elements(s.attributes) f;
 if jsonb_typeof(new.catalog_attributes)='object' and exists(select 1 from jsonb_object_keys(new.catalog_attributes) k
  where not rules ? k and (tg_op='INSERT' or not same_category or new.catalog_attributes->k is distinct from old.catalog_attributes->k)) then
  raise exception 'Hay atributos que no pertenecen a esta categoría.';
 end if;
 perform public.catalog_check_attributes(rules,new.catalog_attributes);
 new.catalog_category_id:=c.id;new.catalog_subcategory_id:=s.id;new.catalog_review:=false;
 new.categoria:=c.filter_key;new.subcategoria:=s.filter_key;
 return new;
end;
$$;
revoke all on function public.guard_product_taxonomy() from public,anon,authenticated;
create trigger zz_product_taxonomy before insert or update on public.articulos
 for each row execute function public.guard_product_taxonomy();

-- Extend the two established business RPCs without changing their signatures or credit paths.
do $$
declare signature regprocedure; original text; patched text;
begin
 signature:='public.publish_article_with_credit(jsonb,uuid,boolean)'::regprocedure;
 original:=pg_get_functiondef(signature);
 if strpos(original,'catalog_attributes')=0 then
  patched:=replace(original,'imagen_url_principal,is_featured)', 'imagen_url_principal,is_featured,catalog_attributes)');
  patched:=replace(patched, 'urls[1],false) returning', 'urls[1],false,coalesce(p_article->''catalog_attributes'',''{}''::jsonb)) returning');
  patched:=replace(patched,'greatest(1,least(10,coalesce((p_article->>''estado_producto'')::integer,8)))',
   'case when p_article ? ''estado_producto'' then (p_article->>''estado_producto'')::integer else 8 end');
  if patched=original or strpos(patched,'coalesce(p_article->''catalog_attributes''')=0 then raise exception 'No se pudo extender el RPC de publicación.'; end if;
  execute patched;
 end if;
 signature:='public.owner_save_article_photo_order(uuid,uuid[],jsonb)'::regprocedure;
 original:=pg_get_functiondef(signature);
 if strpos(original,'catalog_attributes')=0 then
  patched:=replace(original,'estado_producto=case when p_fields is null then a.estado_producto else coalesce((p_fields->>''estado_producto'')::integer,a.estado_producto) end',
   'catalog_attributes=case when p_fields ? ''catalog_attributes'' then p_fields->''catalog_attributes'' else a.catalog_attributes end,
    estado_producto=case when p_fields ? ''estado_producto'' then (p_fields->>''estado_producto'')::integer else a.estado_producto end');
  if patched=original then raise exception 'No se pudo extender el RPC de edición.'; end if;
  execute patched;
 end if;
end $$;

create or replace function public.staff_reassign_product_category(p_article uuid,p_subcategory text,p_attributes jsonb default '{}')
returns jsonb language plpgsql security definer set search_path='' as $$
declare a public.articulos%rowtype; c public.market_product_categories%rowtype; s public.market_product_subcategories%rowtype;
begin
 perform public.staff_require('team');
 select * into a from public.articulos where id=p_article for update;
 if not found then raise exception 'Publicación inexistente.'; end if;
 if public.catalog_prohibited(coalesce(nullif(a.title,''),a.titulo)) then
  raise exception 'El contenido requiere revisión de moderación antes de reasignarlo.';
 end if;
 select * into s from public.market_product_subcategories where id=p_subcategory and active;
 select * into c from public.market_product_categories where id=s.category_id and active;
 if c.id is null or s.id is null then raise exception 'Selecciona una categoría y subcategoría activas.'; end if;
 update public.articulos set category=c.filter_key,subcategory=s.filter_key,catalog_attributes=p_attributes
 where id=p_article;
 insert into public.staff_audit(actor_id,action,target_id,reason,changes) values(auth.uid(),'catalog.reassign',p_article,
  'Reasignación de categoría',jsonb_build_object('previousCategory',a.category,'previousSubcategory',a.subcategory,'previousAttributes',a.catalog_attributes,'subcategory',s.id));
 return public.staff_product_taxonomy();
end;
$$;
revoke all on function public.staff_reassign_product_category(uuid,text,jsonb) from public,anon;
grant execute on function public.staff_reassign_product_category(uuid,text,jsonb) to authenticated;
-- A campaign targeted to a legacy category also matches the categories split from it.
create or replace function public.catalog_campaign_category_matches(p_targets jsonb,p_category text)
returns boolean language sql stable security definer set search_path='' as $$
 select p_targets ? left(p_category,100) or exists(
   select 1 from public.market_product_legacy_map m join public.market_product_categories c on c.id=m.category_id
   where c.id<>'otros' and c.filter_key=p_category and p_targets ? m.old_category
 );
$$;
revoke all on function public.catalog_campaign_category_matches(jsonb,text) from public,anon,authenticated;
do $$
declare signature regprocedure; original text; patched text;
begin
 for signature in select oid::regprocedure from pg_proc where pronamespace='public'::regnamespace
 and proname in ('public_sponsor_slots','sponsor_slots_for_catalog') loop
  original:=pg_get_functiondef(signature);
  patched:=replace(original,'p.target_categories ? left(p_category,100)','public.catalog_campaign_category_matches(p.target_categories,p_category)');
  patched:=replace(patched,'target_categories ? left(p_category,100)','public.catalog_campaign_category_matches(target_categories,p_category)');
  if patched<>original then execute patched; end if;
 end loop;
end $$;
notify pgrst,'reload schema';
commit;
