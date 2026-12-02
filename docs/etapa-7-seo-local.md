# SEO de Mercaremate en local

## Antes y después

La SPA entregaba un contenedor React vacío para publicaciones y rutas de catálogo. El build agregaba metadatos generales y un sitemap estático con inicio. Los enlaces de compartir usaban `?articulo=UUID`.

La función de servidor y el middleware local entregan HTML inicial con los datos públicos, sin depender de JavaScript ni del agente de usuario. La SPA reutiliza la ficha interactiva y el catálogo con sus filtros actuales. El shell compilado se lee una vez por instancia. Los datos públicos se consultan con clave anónima mediante RPC acotadas y las respuestas HTML no se almacenan en caché para evitar retener contenido retirado. No se agregaron dependencias al cliente.

## Rutas y estados

- `/producto/{slug}-{uuid}` conserva el slug inicial aunque se edite el título o se renueve el ciclo. Los enlaces públicos antiguos vigentes redirigen con 308. El acceso autorizado continúa desde las superficies existentes.
- `/categoria/{categoria}[/{subcategoria}]` y `/ciudad/{ciudad}` reutilizan taxonomía y ciudades activas. Las categorías cubren todas las ciudades habilitadas. Elegir una ciudad acota el catálogo en pantalla y conserva la URL canónica de la categoría. Las páginas vacías se excluyen del índice.
- Disponible devuelve 200 y puede entrar al sitemap. Agotada, reservada, finalizada y vencida devuelven 200 con su estado real y `noindex`. Pausada, suspendida, eliminada o desconocida devuelve 404 en la ruta pública. Una caída de la consulta devuelve 503.
- El sitemap es un índice dinámico con un archivo de catálogo y bloques de hasta 5.000 publicaciones. Excluye rutas privadas y filtros. `robots.txt` solo anuncia el sitemap cuando se habilita la indexación. El servidor controla permisos independientemente de robots.
- Se generan Open Graph, Twitter Card y JSON-LD de WebSite, Organization, BreadcrumbList, ItemList y, para ventas disponibles o agotadas, Product y Offer en COP. La condición 1–10 se conserva en `additionalProperty`. No hay una equivalencia fiable a nuevo/usado y se omite `itemCondition`.

El HTML inicial incorpora el título en `h1`, descripción, foto, precio, ubicación, categoría y estado. Por ejemplo, en el entorno local se verificó la ficha [Bicicleta urbana](http://127.0.0.1:5174/producto/bicicleta-urbana-prueba-08f0876d-96bb-4741-a2e7-2af28e776a1f). Las fotos de ImageKit usan tamaños adecuados y formato automático sin modificar originales.

## Mediciones locales

Mediana de seis solicitudes HTTP tras un calentamiento, sobre datos locales. Inicio 70 ms, ficha 10 ms, ciudad 29 ms, categoría 22 ms, índice de sitemap 28 ms. La ficha respondió con 6,4 KB de HTML inicial. La versión anterior no entregaba una ficha equivalente sin JavaScript, por lo que no hay una comparación directa de tiempo. La revisión en dispositivos y Core Web Vitals queda pendiente.

## Etapa 9

1. Preparar un preview de pruebas y verificar empaquetado de `dist/index.html`, rewrites de Vercel y respuestas HTTP con datos de pruebas. Mantener `noindex`.
2. Tras la aprobación legal y comercial, configurar `VITE_PUBLIC_SITE_URL` con el dominio definitivo y revisar canonical, OG, enlaces y sitemap. La indexación exige aprobación legal y `VITE_PUBLIC_INDEX_ENABLED=true`.
3. Cuando se autoricen cambios externos, verificar la propiedad de dominio por DNS en Search Console, enviar el sitemap e inspeccionar inicio, ficha, categoría y ciudad. Controlar exclusiones, 404 esperados y datos estructurados durante el seguimiento.

Referencias oficiales de [metadatos Product](https://developers.google.com/search/docs/appearance/structured-data/product-snippet), [sitemaps](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap) y [configuración de Vercel](https://vercel.com/docs/project-configuration/vercel-json).

## Archivos de la etapa

- Renderizado y rutas HTTP en `server/publicSeo.js`, `api/public-seo.js`, `scripts/local-seo.mjs`, `scripts/build-seo.mjs`, `vite.config.js`, `vercel.json` e `index.html`.
- Configuración, carga de la ficha e imágenes en `src/seo/`, `src/main.jsx`, `src/MarketplaceApp.jsx`, `src/components/ProductDetail.jsx`, `src/components/ArticleShareButton.jsx` y `src/components/articleShare.js`.
- Migración `supabase/migrations/2026-12-06-stage7-public-seo.sql` y comprobaciones en `scripts/check-stage7-local.sql`, `tests/seo.test.js` y `tests/deployment-routing.test.js`.

## Cierre local

La migración `2026-12-07-stage7-stable-geography.sql` eliminó la elección automática de una ciudad para las categorías. La prueba SQL habilita Medellín de forma temporal, publica en ambas ciudades y comprueba que HTML y catálogo nacional incluyen los resultados apropiados. También comprueba que editar o renovar conserva el slug y que pausar, moderar o eliminar retira la ficha del alcance público. Todos los datos de esa prueba se revierten.

En HTTP se comprobó un solo canonical, un solo título, un juego de metadatos y JSON-LD legible. La ficha de muestra entregó 6.415 bytes de HTML y su JPEG local pesó 54.455 bytes. El módulo principal del build pesó 302,11 kB, 86,69 kB comprimido. Se auditaron los textos públicos del inventario local con el control de datos de contacto existente y no se detectaron coincidencias.

El entorno se validó por terminal. Quedan pendientes la revisión visual de escritorio, Android e iPhone, la interacción con el historial del navegador, los errores de consola del navegador y LCP, CLS y TBT. Las vistas externas de enlaces sociales, Search Console y la validación de hosting requieren un entorno público autorizado.

Medición de cierre sin la suite concurrente, mediana de ocho solicitudes tras un calentamiento. Inicio 41 ms, ficha 14 ms, categoría Ciclismo 33 ms y ciudad Bogotá 41 ms hasta recibir encabezados. Son muestras locales y no representan métricas de usuarios.
