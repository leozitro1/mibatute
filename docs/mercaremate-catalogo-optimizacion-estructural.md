# Mercaremate · Optimización estructural del catálogo

La vista de IDs públicos calcula la visibilidad a partir de la vista SEO vigente, en cada consulta. La política RLS contrasta los IDs como conjunto y mantiene el acceso particular ya autorizado para participantes y personal. La proyección solo expone IDs que la política anterior ya permitía leer. Los conjuntos de vendedores bloqueados y registrados se calculan una vez por ejecución de la vista. La consulta del catálogo usa una comprobación de pertenencia por vendedor y modalidad. En Bogotá, PostgreSQL sustituyó un bucle que recorría 4.980 candidatos 714 veces por un `Hash Semi Join`.

Los planes usan el índice de ciudad existente. El plan nacional sigue comprobando el conjunto público, y la paginación sigue calculando el total exacto y el orden completo. Un índice de destacados traería pocos candidatos, pero la etapa costosa observada era comprobar la visibilidad y cruzar vendedores. La prueba aislada no justificó añadirlo. La proyección es una vista SQL en vivo, sin almacenamiento duplicado ni retraso de invalidación.

## SQL aislado con 10.000 publicaciones

| Consulta | Antes | Después |
| --- | ---: | ---: |
| Bogotá | 2.557 ms | 535 ms |
| Bicicleta en Medellín | 1.592 ms | 599 ms |
| Destacados nacionales | 2.262 ms | 164 ms |
| Sitemap raíz | 1.165 ms | 272 ms |

Tiempos de `EXPLAIN ANALYZE` en Supabase local. La variante que solo agrupaba IDs dio 2.573, 1.134 y 671 ms en las tres consultas del catálogo. El resultado posterior incorpora los conjuntos de vendedores y la eliminación del bucle. Se reutilizaron las 975 cuentas y 10.000 publicaciones existentes.

## Carga, SSR y equivalencia

| Cohorte de 10.000 | Solicitudes/s | p50 / p95 / p99 | Errores |
| --- | ---: | ---: | ---: |
| Antes, 10 usuarios virtuales | 2,23 | 2.090 / 3.033 / 3.043 ms | 26,53 % |
| Después, 10 usuarios virtuales | 3,00 | 448 / 1.552 / 1.738 ms | 0 % |
| Después, 25 usuarios virtuales | 7,15 | 562 / 1.821 / 2.490 ms | 0 % |

k6 completó los dos escalones de 45 s. La portada real respondió HTTP 200 en las seis sondas que llegaron al renderizador durante la carga, de 317 a 726 ms. Cuatro sondas previas a la puesta en marcha del servidor local fallaron por conexión y quedan fuera de los resultados HTTP. PostgreSQL alcanzó 775 % de CPU y 530 MiB en las muestras a 25 usuarios. Con el p95 a 179 ms del límite orientativo y dos consultas aisladas por encima de 500 ms, se conservó la cohorte de 10.000 como límite comprobado.

La matriz conservó 61 resultados JSON y los permisos de la comprobación restante. Solo cambió la huella prevista de la expresión RLS. Comparó respuestas públicas, acceso directo por rol y SEO. Los permisos de lectura de la vista SEO privada se conservaron. Pasaron 584 pruebas automatizadas, lint, compilación, generación SEO y la auditoría con la caché local de dependencias.

## SQL aislado con 2.000 publicaciones

| Consulta | Antes | Después |
| --- | ---: | ---: |
| Bogotá | 442 ms | 187 ms |
| Bicicleta en Medellín | 276 ms | 154 ms |
| Destacados nacionales | 612 ms | 78 ms |

Ambas variantes se midieron sobre las mismas 2.000 publicaciones dentro de una transacción revertida. La cohorte persistida se conservó en 10.000. k6 se ejecutó sobre la cohorte persistida.

Pasaron los 14 comprobantes SQL locales. El rastreo SSR real confirmó portada, ciudad, categoría, ficha, sitemap, redirección canónica y exclusión de una publicación moderada.

## Producción

La migración candidata es [2026-12-21-catalog-set-visibility.sql](../supabase/migrations/2026-12-21-catalog-set-visibility.sql). Se basa en la vista y el catálogo del cierre anterior y comprueba sus definiciones y la política actual antes de aplicar. No se determinó el historial de Supabase alojado. La revisión de Vercel verificada anteriormente es `25729c498fe24fa347b2e4d332085a241165f1a0`.

Ejecutar en Supabase SQL Editor el [diagnóstico de producción](../scripts/diagnostico-catalogo-produccion.sql). Usa una sola consulta de lectura y devuelve versiones migradas, firmas, permisos, políticas y definiciones de catálogo con comprobaciones de compatibilidad. Consulta el esquema, no las filas de negocio. Las huellas permiten cotejar las funciones restantes, incluidos los avisos. El orden de aplicación requiere contrastar el resultado con los archivos del repositorio. La recuperación de este cambio consiste en restaurar la política y las dos definiciones previas y retirar la vista de IDs, en una transacción verificada.

Producción quedó sin cambios.
