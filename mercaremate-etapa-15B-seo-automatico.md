# Mercaremate · Etapa 15B — SEO automático

## Estado

Implementado y validado en local. El operador ejecutó la migración 15B en Supabase. Las nuevas RPC respondieron correctamente en producción. Se conservaron los cambios preexistentes de otras etapas.

## Cambios

- Portada con H1 visible y sección responsive «Explora Mercaremate», con enlaces HTML generados en el servidor. Se muestran hasta 8 ciudades y 12 categorías con contenido disponible.
- Se corrigió la salida de compilación para dejar libre la ruta raíz de Vercel y permitir su resolución por la función SEO. La plantilla interna queda en `dist/seo/shell.html`, con noindex.
- Ciudades, categorías y subcategorías admiten `/pagina/2`, `/pagina/3`, etc. Cada página válida tiene canonical propio, enlaces anterior y siguiente cuando corresponden y 12 fichas como máximo. La primera página conserva su URL. `/pagina/1` redirige con 308 y las páginas fuera de rango responden 404.
- Los parámetros de búsqueda o filtros reciben noindex. Las páginas paginadas no se agregan al sitemap. La navegación de catálogo existente permanece en la primera página y las continuaciones muestran fichas enlazadas y acceso a los filtros.
- Migración local de avance `20270126000000_stage15b_seo_discovery.sql`. Conserva el slug de ciudad al cambiar el nombre y evita colisiones de slugs de ciudades y taxonomías. La normalización utiliza la función SQL existente.
- La proyección SEO incorpora la condición de ocultación temporal del catálogo. El listado y los sitemaps siguen usando la proyección pública de disponibilidad. El HTML paginado recibe solo campos públicos seleccionados. Se eliminó del JSON inicial de producto la tarjeta completa del vendedor y se reutiliza la consulta normal del catálogo para cargarla en la interfaz.
- Se conservaron sitemaps dinámicos en bloques de 5.000 productos, no-store, URLs existentes, redirecciones, robots y metadatos. Sin cambios en publicidad, créditos, Wompi o facturación. LEGAL_READY sigue en false.

## Geografía y privacidad

En una consulta pública de solo lectura a producción se observaron 17 ciudades devueltas por el catálogo geográfico, solo Bogotá activa y cero colisiones de slug entre las ciudades devueltas. Medellín, Cali, Barranquilla, Cartagena y Bucaramanga se probaron con datos sintéticos exclusivamente en una base PGlite en memoria. Una ciudad activa entra al sitemap al recibir contenido disponible y sale al perderlo. No se crearon publicaciones en producción.

Se contrastaron 11 fichas del sitemap público de producción con la función pública de visibilidad del catálogo y las 11 devolvieron visible. Esta muestra no demuestra todas las reglas de privacidad. No se tuvo acceso a las definiciones SQL efectivas ni a la totalidad de filas administrativas de producción. Antes de aplicar la migración queda pendiente verificar esas definiciones, colisiones de todas las taxonomías y cobertura de ciudades no devueltas por la API pública.

Los tests SQL simulan estados privados, vencidos, inactivos y ocultos. La migración reutiliza los filtros existentes de la vista SEO y agrega la condición temporal; la equivalencia completa con el esquema remoto aún requiere una verificación autorizada del esquema efectivo.

## Pruebas

- Suite completa de Node: 617 pruebas aprobadas, 0 fallidas. Lint sin advertencias y compilación de Vite aprobada.
- Pruebas de integración SQL en PGlite en memoria para seis ciudades, contenido vacío, sitemaps, slugs, privacidad simulada y paginación estable por ID.
- Pruebas HTTP del renderizador para H1, enlaces iniciales, canonical, 308, 404, noindex y no-store.
- Se comprobó la plantilla de compilación sin index estático en la raíz y con noindex en la plantilla interna.
- Diseño adaptable revisado mediante CSS y estructura HTML para escritorio y móvil. No se realizó inspección visual en navegador, conforme a AGENTS.md. Queda pendiente la comprobación visual en dispositivos.
- La prueba SQL usa un esquema reducido. Queda pendiente validar la migración sobre una copia local representativa del esquema real antes de autorizar su aplicación remota.

## Consumo estimado

| Solicitud | Antes | Después |
|---|---|---|
| Portada pública | Producción observada estática, sin RPC SEO en la respuesta | Una ejecución SEO de Vercel y una RPC de enlaces por solicitud |
| Portada en el código previo | Una RPC de sitemap con conteo y rutas | Una RPC de enlaces acotados, sin conteo de productos |
| Ciudad o categoría | Una ejecución y una RPC | Una ejecución y una RPC, hasta 13 filas para detectar la siguiente página |
| Página paginada adicional | Sin URL SEO propia | Una ejecución y una RPC por página solicitada |
| Índice y sitemaps | Una RPC por solicitud dinámica | Sin cambios |

La portada agrega hasta 20 enlaces. Su HTML puede crecer aproximadamente 0,5–2 KB sin comprimir. Una página adicional puede transferir varios KB de HTML y JSON, más imágenes solicitadas por el visitante. Son estimaciones, sin mediciones de facturación o CPU. La consulta SQL interna puede realizar varias operaciones por RPC. El cliente evita cargar de nuevo el catálogo en las continuaciones. La sección inicial no requiere JavaScript para descubrir enlaces. Se mantiene no-store.

## Pendientes para una futura autorización

1. Verificar el esquema efectivo y las reglas de privacidad de producción, junto con los índices únicos que exige la migración.
2. Validar la migración en una copia local representativa y revisar las ciudades activas con el administrador.
3. Inspeccionar visualmente escritorio y móvil y verificar la resolución de la raíz en Vercel cuando se autorice un despliegue.
4. Aplicar la migración antes de publicar el código que utiliza las nuevas RPC. No se ejecutó ninguna acción remota en esta etapa.

## Cierre técnico solicitado

**Migración 15B aplicada por el operador.** Las RPC nuevas respondieron en producción. Las huellas de la vista y nueve funciones coincidieron con la referencia. En `offer_paused` se comprobó que la diferencia era solo de espacios. El historial remoto no se modificó. HEAD anterior `837a7001198a9373a119acb2285321c8fe647b7f`. La verificación del despliegue de aplicación se realiza tras el push.

### Cobertura observada

La RPC pública devolvió 17 ciudades, una activa (Bogotá) y 376 localidades registradas en su respuesta. Las localidades no equivalen a municipios. La candidata 14A contiene `market_cities` y `market_localities`, sin una tabla independiente de departamentos o municipios. El número exacto de filas y la existencia de otras tablas en producción quedan pendientes de comprobar con acceso SQL autorizado.

La definición de referencia de `market_location_catalog` devuelve las filas de `market_cities`; por tanto, las 17 observadas son compatibles con un catálogo registrado parcial. La definición efectiva remota aún debe confirmarse. La función de referencia `guard_article_location` exige ciudad y localidad activas al crear o cambiar una publicación. La restricción afecta tanto a la publicación como a la visibilidad del catálogo público. No se activaron ciudades.

Tras la migración, cada ciudad o municipio **registrado como ciudad activa**, con una publicación disponible y visible que coincida exactamente con su nombre, entra automáticamente en el sitemap. Se verificó en datos sintéticos locales para Bogotá, Medellín, Cali, Barranquilla, Cartagena y Bucaramanga.

### Validaciones de cierre

- Se restauró la candidata 14A en una base PostgreSQL temporal del contenedor local existente. Su huella coincidió con la referencia.
- Se aplicaron en esa base las dependencias de referencia de la etapa 14 y luego la migración 15B. Las RPC y permisos de ejecución anónima funcionaron, la vista incluyó la condición de ocultación y el motor financiero y la simulación quedaron deshabilitados. La base temporal se eliminó.
- La API pública devolvió cero colisiones de slug entre las 17 ciudades, 28 categorías activas y sus subcategorías visibles. Falta comprobar las filas no expuestas y las definiciones efectivas.
- La portada pública actual respondió 200 con canonical y sin H1 o enlaces de catálogo en el HTML inicial. Sitemap principal, catálogo y robots respondieron 200. La ruta paginada consultada respondió 404. MiBatute redirigió con 308. Estas respuestas corresponden a la versión anterior.
- No se utilizó navegador por la restricción de AGENTS.md. El diseño responsive se revisó en código y CSS. La inspección visual real continúa pendiente.

### Consulta de preflight para un operador con acceso SQL

Ejecutar en una sesión autorizada de Supabase SQL Editor. Es exclusivamente de lectura y no altera el historial. Permite contrastar el esquema efectivo y las colisiones antes de aplicar la migración ya autorizada de forma condicional. Revisar los resultados en el entorno seguro de administración.

```sql
select jsonb_build_object(
  'cities', (select count(*) from public.market_cities),
  'active_cities', (select count(*) from public.market_cities where active),
  'localities', (select count(*) from public.market_localities),
  'active_localities', (select count(*) from public.market_localities where active),
  'geographic_tables', (
    select coalesce(jsonb_agg(c.relname order by c.relname),'[]'::jsonb)
    from pg_class c join pg_namespace n on n.oid=c.relnamespace
    where n.nspname='public' and c.relkind in ('r','p')
      and c.relname ~* '(depart|municip|city|cities|localit|geogra)'
  ),
  'city_slug_collisions', (
    select count(*) from (
      select public.seo_slug(name) from public.market_cities
      group by 1 having count(*)>1
    ) q
  ),
  'category_slug_collisions', (
    select count(*) from (
      select public.seo_slug(filter_key) from public.market_product_categories
      group by 1 having count(*)>1
    ) q
  ),
  'subcategory_slug_collisions', (
    select count(*) from (
      select category_id,public.seo_slug(filter_key) from public.market_product_subcategories
      group by 1,2 having count(*)>1
    ) q
  ),
  'seo_view', pg_get_viewdef('public.seo_public_articles'::regclass,true),
  'migration_history_present', to_regclass('supabase_migrations.schema_migrations') is not null
);
```

```sql
select n.nspname as schema_name,p.proname,
       pg_get_function_identity_arguments(p.oid) as arguments,
       pg_get_functiondef(p.oid) as definition
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where p.prokind='f' and (
  (n.nspname='public' and p.proname in (
    'market_location_catalog','guard_article_location','seo_slug','seo_landings',
    'seo_sitemap','seo_landing','seo_article','market_catalog_visible',
    'account_publications_paused'
  )) or (n.nspname='seller_transition' and p.proname='offer_paused')
)
order by 1,2,3;
```

Procedimiento de cierre aplicado después de las comprobaciones satisfactorias. Aplicar únicamente `supabase/migrations/20270126000000_stage15b_seo_discovery.sql` mediante el mecanismo autorizado de SQL directo de la etapa 14A, sin `db push` ni reparación del historial. Después corresponde publicar exclusivamente los archivos 15B y verificar la versión desplegada. La migración debe preceder al código que utiliza las nuevas RPC.
