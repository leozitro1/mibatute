# Mercaremate · Rendimiento del catálogo y preparación de despliegue

Mediciones en Supabase local el 9 de diciembre de 2026. Se reutilizó la cohorte ficticia de la Etapa 11. Los tamaños de los escenarios corresponden a la cohorte. La base conserva otros casos locales. Producción solo se consultó para identificar el despliegue en Vercel.

## Causa y corrección

`auto_explain` situó el costo en el filtro RLS `market_article_readable(id)`. Cada evaluación consultaba `seo_public_articles`. Su cálculo de disponibilidad invocaba `has_open_purchase` incluso para filas sin inventario reservado. La vista también convertía toda la fila a JSON para examinar cuatro campos de moderación. La consulta del catálogo forzaba planes personalizados, lo que penalizaba las búsquedas repetidas de visibilidad y estado del vendedor. En la muestra de tres consultas de catálogo y una de sitemap se observaron 3.732 llamadas a la política y 9.870 a la comprobación de negociación.

La migración [2026-12-19-catalog-visibility-cost.sql](../supabase/migrations/2026-12-19-catalog-visibility-cost.sql) conserva la política y aplica la comprobación de negociación solo a ventas con unidades reservadas que pueden cambiar de disponibilidad. Evalúa los mismos cuatro estados de moderación directamente y permite reutilizar los planes de las búsquedas puntuales existentes. Adelanta los filtros normalizados de categoría y subcategoría y el descarte de candidatos a destacados. Las firmas, propietarios, privilegios y reglas de ordenación permanecen iguales. No añade índices, cachés de datos ni comprobaciones periódicas.

El catálogo ya tenía índices por ciudad, localidad y taxonomía, y GIN de texto completo y trigramas. Los planes observados usaron el índice de ciudad para acotar candidatos, con un recorrido más amplio en el alcance nacional. Los costos de cálculo de relevancia, trigramas y ordenamiento quedaron por debajo del costo de visibilidad. Se conservaron la búsqueda y el orden comercial.

| Consulta aislada | Referencia anterior | Antes → después | Bloques en caché antes → después |
| --- | ---: | ---: | ---: |
| Portada Bogotá | 3.402 ms | 2.451 → 286 ms | 41.492 → 19.315 |
| Bicicleta en Medellín | 1.698 ms | 1.048 → 157 ms | 17.278 → 7.494 |
| Destacados nacionales | 7.892 ms | 3.944 → 362 ms | 71.152 → 28.197 |
| Sitemap raíz, consulta SQL | — | 692 → 238 ms | 57.420 → 39.583 |

La columna antes y después usa el mismo diagnóstico anónimo de `EXPLAIN (ANALYZE, BUFFERS)` y `auto_explain`, con la variante posterior ensayada en una transacción reversible. Las comprobaciones de negociación cayeron de 9.870 a 284. Reutilizar planes sin forzar el plan genérico en las búsquedas puntuales dio 957, 447 y 1.636 ms en las tres consultas del catálogo. Se eligió el plan genérico solo para esas búsquedas puntuales, manteniendo el plan personalizado del catálogo. Tras aplicar la migración local, otra pasada confirmó 454, 232 y 512 ms, y 289 ms para el sitemap.

## Carga progresiva y SSR

| Catálogo y VU | p50 / p95 / p99 HTTP | Solicitudes/s | Errores | p95 cuerpo catálogo / ficha | Pico PG CPU / RAM |
| --- | ---: | ---: | ---: | ---: | ---: |
| 2.000, 10, antes | 1.894 / 3.010 / 3.024 ms | 2,18 | 20,83 % | 1.027 / 1.665 B | 533 % / 480 MiB |
| 2.000, 10, después | 399 / 679 / 751 ms | 3,13 | 0 % | 1.027 / 1.664 B | 412 % / 448 MiB |
| 2.000, 25, después | 438 / 832 / 1.264 ms | 7,71 | 0 % | 1.027 / 1.635 B | 629 % / 463 MiB |
| 2.000, 50, después | 886 / 1.754 / 2.308 ms | 12,91 | 0 % | 1.027 / 1.663 B | 1.172 % / 479 MiB |
| 2.000, 100, después | 3.207 / 5.001 / 5.004 ms | 15,24 | 33,73 % | 1.027 / 1.661 B | 1.091 % / 480 MiB |
| 10.000, 10, después | 2.090 / 3.033 / 3.043 ms | 2,23 | 26,53 % | 1.028 / 1.665 B | 1.119 % / 542 MiB |

Se usó la misma mezcla local de búsquedas, filtros, destacados y fichas, con etapas previstas de 45 s. Los límites fueron p95 inferior a 2 s y errores inferiores al 2 %. La línea base repetida y el escalón de 100 VU se detuvieron a los 22 s. La referencia histórica registraba 54,5 % de errores a 10 VU. A 100 VU tras el cambio, la CPU de PostgreSQL se acercó a los 12 núcleos asignados. Las cifras de CPU y RAM son máximos de las muestras de Docker. Los tamaños son cuerpos HTTP exitosos. Se omitió 250 VU por el resultado del escalón previo. [Escenario de k6](../scripts/measure-stage11-k6.js)

El renderizador SSR real devolvió **200** para portada (394 ms / 5.151 B), ciudad, categoría, ficha y sitemaps. Se verificaron canónicas, metadatos, directiva de indexación, redirección 308 a la ficha canónica, 404 y exclusión de la publicación moderada del sitemap. El HTML conserva el identificador público del vendedor y los atributos públicos del producto. Excluye identificadores del comprador y datos privados de contacto o entrega. [Comprobación SSR](../scripts/check-stage11-ssr-local.mjs)

En las sondas simultáneas de la portada a 10, 25 y 50 VU, las 15 respuestas fueron **HTTP 200**, con máximos de 424 ms, 493 ms y 4.081 ms respectivamente. El 503 histórico no reapareció a 10 VU, incluso en la repetición de la línea base de esta sesión. A 100 VU se registraron dos respuestas 503 tras cinco segundos. La mejora resuelve el nivel de carga original y deja un límite reproducible bajo saturación. Ninguna validación SSR usó la vista previa estática.

Con **10.000 publicaciones de 975 cuentas ficticias**, las consultas aisladas de Bogotá, bicicletas en Medellín y destacados nacionales tardaron **2.557, 1.592 y 2.262 ms**, con 72.326, 35.099 y 125.533 bloques en caché. El sitemap tardó 1.165 ms con 186.146 bloques en caché y uso de archivos temporales. La portada devolvió HTTP 200 en las tres sondas. k6 se detuvo a los 22 s con 26,53 % de errores. Ese resultado y el pico de CPU impidieron ampliar la carga o preparar un catálogo de 50.000.

## Equivalencia, marca y verificaciones

Coincidieron **62 resultados JSON** antes y después. La matriz cruzó 13 combinaciones de catálogo con anónimo, vendedor, comprador de una negociación y comprador ajeno. Incluyó visibilidad RLS por identificador, ficha, SEO y permisos. Se compararon el orden de resultados y destacados, el inventario visible, el filtrado y la paginación. El catálogo masivo conserva sus campos y excluye FAQ y datos privados. [Matriz SQL](../scripts/check-stage11-catalog-equivalence-local.sql)

Pasaron **584 pruebas automatizadas**, los **14 comprobantes SQL** anteriores, la comprobación nueva de marca, lint, compilación y generación SEO. La auditoría en caché local devolvió cero avisos. Los disparadores generaron en rollback un correo de publicación y uno de crédito con Mercaremate. El trabajador entregó cinco avisos al Mailpit local con Resend simulado y cero duplicados. Los asuntos alojados quedan por aplicar manualmente.

[2026-12-20-mercaremate-activity-brand.sql](../supabase/migrations/2026-12-20-mercaremate-activity-brand.sql) actualiza los textos de `capture_market_email`, `capture_credit_email` y `staff_action`. Preserva identificadores internos y el historial. Las 13 plantillas y asuntos de Auth están listos para el panel alojado. El asunto de recuperación es «Recupera tu acceso a Mercaremate». Se conservan variables, enlaces de verificación y configuración SMTP. [Asuntos y plantillas de Supabase](../supabase/email-templates/README.md)

## Producción y recuperación

Vercel confirmó el despliegue de producción en estado `READY` y la revisión `25729c498fe24fa347b2e4d332085a241165f1a0` de `main`. El código de esa revisión consume las mismas firmas y campos del catálogo y de las rutas SEO. Su renderizador es el mismo que se verificó localmente. La CLI de Supabase alojado devolvió `Access token not provided`. Sin acceso autorizado al historial y las definiciones, queda pendiente certificar los archivos realmente ausentes y la compatibilidad con el esquema desplegado. Los nombres de los archivos nuevos solo acreditan lo preparado en este checkout.

1. Con acceso de lectura, exportar el historial o registro de migraciones vigente y cotejar `pg_get_functiondef`, `pg_get_viewdef`, `pg_policies` y permisos contra los archivos. Si una migración se aplicó manualmente, verificar su definición efectiva. Formar la lista únicamente con archivos ausentes y respetar sus dependencias verificadas. Las dos nuevas migraciones están preparadas en este orden local, `2026-12-19` y `2026-12-20`.
2. Antes de una ejecución autorizada, conservar un punto de recuperación y exportar las definiciones vigentes de `seo_public_articles`, `home_article_page`, `market_catalog_visible`, `account_publications_paused`, `seller_transition.offer_paused` y las tres funciones de marca, además de sus permisos y la configuración de Auth. Validar esas definiciones y el frontend desplegado con el conjunto local de regresiones. Aplicar solo los archivos verificados, de manera transaccional por archivo. Mantener Wompi desactivado y comprobar portada, SEO público y exclusión de contenido moderado antes de promover el frontend. Reservar la comprobación de ImageKit real para un despliegue autorizado.
3. Ante errores de SQL, abortar esa transacción. Si el cambio ya se confirmó, restaurar las definiciones guardadas en una transacción y recargar el esquema de PostgREST. Si se promovió frontend, restituir el despliegue identificado. Si se aplicaron asuntos o HTML de Auth, restaurar sus copias. Verificar de nuevo portada, ficha pública, acceso privado y configuración de recargas.

Sin cambios, migraciones ni correos en producción. Sin commits, push ni despliegue.
