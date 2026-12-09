# Mercaremate · Informe final de la Etapa 11

**Fecha** 9 de diciembre de 2026, Colombia. **Entorno** checkout `main`, base `25729c4`, incluido el árbol de trabajo local existente. La muestra de Supabase tenía 18 cuentas, 84 publicaciones, 75 con estado disponible y una ficha con tres preguntas frecuentes. Se preservaron los controles jurídicos, Wompi, el SEO y el código de producción. Los resultados corresponden a esa muestra local.

## Peso, solicitudes y rendimiento por recorrido

Playwright 1.61.1 con Chromium 149, Node 24 y Supabase local. Escritorio 1440×900, móvil 390×844 con DPR 2, y el mismo móvil con 400 ms de latencia, 400 kbit/s de bajada, 160 kbit/s de subida y CPU ×4 más lenta. Todas las navegaciones se lanzaron por terminal. El servidor solo escuchó en loopback y sirvió una compilación minificada conectada a Supabase local, con gzip, caché para recursos estáticos y HTML sin caché. Chromium bloqueó la resolución de hosts externos. Los intentos de cargar Tag Manager o imágenes externas quedaron fuera de los totales.

Cada celda presenta **ms hasta completar la acción / solicitudes observadas / bytes recibidos / llamadas REST y RPC**. Se cuenta una observación por perfil. Las solicitudes incluyen aciertos de caché y preflights CORS. Los bytes proceden de CDP, incluyen cabeceras de respuesta cuando Chrome las registra y valen cero para recursos servidos desde caché. Los preflights pueden contar como solicitudes con cero bytes registrados. La columna REST cuenta accesos HTTP a PostgREST, incluidos RPC, y excluye preflights, Auth, Storage y WS. Una llamada RPC puede ejecutar varias consultas SQL. Las portadas y acciones con cambios de red esperaron quietud de red de Playwright. La captura de cada acción mantuvo una ventana adicional de 0,7 a 1,7 s según el recorrido. Las búsquedas usan una pausa de 500 ms para dar paso al debounce.

| Recorrido | Escritorio | Móvil | Móvil 3G |
| --- | ---: | ---: | ---: |
| Portada fría | 1.470 / 107 / 2.174.083 / 6 | 1.354 / 104 / 2.008.878 / 6 | 32.005 / 105 / 1.198.024 / 6 † |
| Portada caliente | 1.289 / 102 / 138.249 / 6 | 1.230 / 99 / 104.057 / 6 | 14.652 / 102 / 537.154 / 6 |
| Buscar | 563 / 9 / 193.213 / 3 | 549 / 8 / 181.283 / 3 | 702 / 10 / 17.933 / 3 |
| Filtrar | 649 / 4 / 3.638 / 2 | 703 / 4 / 3.637 / 2 | 1.049 / 3 / 3.639 / 2 |
| Abrir ficha | 937 / 29 / 49.615 / 7 | 910 / 25 / 49.614 / 7 | 3.582 / 25 / 49.618 / 7 |
| Desplegar FAQ | 48 / 0 / 0 / 0 | 58 / 0 / 0 / 0 | 162 / 0 / 0 / 0 |
| Portada comprador | 2.097 / 128 / 2.216.832 / 16 | 1.946 / 123 / 1.170.153 / 16 | 30.478 / 128 / 1.304.334 / 18 |
| Portada vendedor | 2.252 / 128 / 2.274.060 / 16 | 1.963 / 124 / 2.039.598 / 16 | 44.107 / 128 / 1.254.262 / 18 † |

La ficha incluye parte de la búsqueda preparatoria del artículo con FAQ en la misma ventana de captura. Su total es un límite superior para abrir la ficha desde un catálogo ya estabilizado. El botón de FAQ se midió aparte, sobre la ficha ya lista. La selección de destacados varía entre navegaciones y cambia los tamaños de Storage, incluso con el mismo viewport. Las filas marcadas † agotaron el plazo de quietud de red y muestran lo capturado hasta el corte.

### Tráfico de Supabase y memoria del navegador

Cada celda presenta **bytes de respuesta de Supabase / MiB de heap JS al final de la ventana / ms de trabajo del hilo principal**. Supabase incluye PostgREST, Auth y Storage. El heap puede bajar cuando se ejecuta el recolector. El trabajo del hilo principal se mide por duración de tareas CDP, separado del tiempo de espera de red.

| Recorrido | Escritorio | Móvil | Móvil 3G |
| --- | ---: | ---: | ---: |
| Portada fría | 1.508.973 / 7,09 / 521 | 1.343.768 / 6,74 / 450 | 532.914 / 5,70 / 3.842 |
| Portada caliente | 136.797 / 12,60 / 317 | 102.605 / 12,81 / 290 | 535.702 / 10,59 / 2.130 |
| Buscar | 193.213 / 12,71 / 154 | 181.283 / 12,83 / 119 | 17.933 / 12,57 / 487 |
| Filtrar | 3.638 / 16,78 / 162 | 3.637 / 13,97 / 193 | 3.639 / 5,80 / 781 |
| Abrir ficha | 23.529 / 10,85 / 227 | 23.528 / 12,65 / 210 | 23.532 / 11,55 / 915 |
| Desplegar FAQ | 0 / 11,52 / 23 | 0 / 9,53 / 53 | 0 / 12,33 / 224 |
| Portada comprador | 1.551.722 / 7,40 / 528 | 505.043 / 7,01 / 443 | 639.224 / 5,92 / 2.799 |
| Portada vendedor | 1.608.950 / 9,01 / 516 | 1.374.488 / 9,15 / 447 | 589.152 / 5,86 / 3.379 |

En portada fría de escritorio, la descarga del **HTML** tardó 1 ms después de 9 ms de TTFB. DCL llegó a 88 ms y FCP a 148 ms. Chromium registró 223 ms de trabajo de script y 118 ms de estilos y layout durante la ventana. En móvil fueron 0 ms de descarga redondeados, 2 ms de TTFB, DCL a 70 ms, FCP a 148 ms, 213 ms de script y 85 ms de estilos y layout. En 3G caliente, el HTML tardó 459 ms tras 2 ms de TTFB y FCP llegó a 1.040 ms. Estos hitos del documento pueden ocurrir antes de que los resultados del catálogo terminen de cargar.

Las portadas calientes usaron 92 recursos de caché en escritorio, 89 en móvil y 88 en 3G. En escritorio bajaron los bytes de 2.174.083 a 138.249 (**−93,6 %**). En móvil bajaron de 2.008.878 a 104.057 (**−94,8 %**). Persistieron seis llamadas REST/RPC en cada portada anónima. Las sesiones de comprador y vendedor usaron 16 llamadas cada una en escritorio y móvil. En 3G se observaron 18 y dos GET exactos repetidos por rol, en `articulos` y `usuarios_publicos`. La detección compara método y URL completos para GET. El catálogo de portada realizó `home_article_page`, `articulos` y `usuarios_publicos`, más las lecturas iniciales de taxonomía, ubicaciones y patrocinios. Las llamadas autenticadas agregan lecturas de cuenta, saldo y actividad.

### Registro, publicación, destacado, compra y chat

Se instrumentó el cliente oficial de Supabase contra el mismo entorno. Los bytes corresponden a cuerpos de solicitudes y respuestas sin compresión ni cabeceras. El registro usa el payload de la aplicación. Las otras mediciones usan cuentas existentes marcadas como ficticias y una publicación temporal. Las operaciones son de API y no tienen métricas de DOM, memoria ni perfil de radio móvil. La conversación comprende dos mensajes bidireccionales y dos lecturas verificadas, después de aceptar la solicitud. No representa volumen WebSocket de una conversación de diez minutos.

| Recorrido | Tiempo observado | HTTP | REST/RPC | B enviados | B recibidos | Resultado |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| Registrarse | 171–203 ms | 1 | 0 | 513 | 72 | HTTP 500 en los dos intentos |
| Publicar producto, una foto de 49.549 B | 166–498 ms | 5 | 4 | 50.935 | 3.524 | Publicación e imagen verificadas |
| Destacar publicación | 44–87 ms | 2 | 2 | 116 | 3.565 | Destacado confirmado |
| Enviar solicitud de compra | 71–75 ms | 1 | 1 | 83 | 46 | Solicitud creada y aceptada durante la preparación del chat |
| Mantener una conversación activa | 97–149 ms | 4 | 4 | 330 | 220 | Dos mensajes enviados y leídos por su contraparte |

El registro devolvió HTTP 500 en ambos intentos y Mailpit no recibió confirmación. La base local tenía cero versiones jurídicas activas, carecía de la versión de pruebas `2026-11-11.2` solicitada por el frontend y tenía el disparador que exige una versión activa. No se cambió ese control. La prueba SQL existente de compra, aceptación idempotente, inventario agotado y cierre pasó con rollback. El script verificó las operaciones exitosas y la limpieza de la publicación, movimientos y archivo ficticios. Las lecturas y escrituras de preparación, aceptación y limpieza quedan fuera de la tabla.

### Observación de diez minutos y varias pestañas

Tres pestañas abiertas con la misma sesión de vendedor, durante 600 s simultáneos. La pestaña activa realizó 20 búsquedas y desplazamientos. Se midieron las otras dos sin interacción. El estado de visibilidad y foco se leyó desde el documento al inicio y al fin.

| Pestaña | HTTP / caché | REST/RPC | B recibidos / enviados a Supabase | Tramas WS / B de payload observados | Heap JS inicio → fin | Hilo principal |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Navegación activa | 202 / 34 | 82 | 661.953 / 7.672 | 73 / 33.544 | 7,37 → 8,42 MiB | 2.460 ms |
| Inactiva visible | 0 / 0 | 0 | 0 / 0 | 73 / 33.544 | 9,04 → 6,94 MiB | 1.711 ms |
| Tercera pestaña sin interacción | 0 / 0 | 0 | 0 / 0 | 73 / 33.544 | 8,97 → 9,12 MiB | 1.647 ms |

Las tres pestañas reportaron `visible` y foco durante la prueba. Chromium sin interfaz conservó esos valores en las comprobaciones de segundo plano y ventana minimizada, así que el consumo con `document.hidden=true` queda sin medir. Los eventos WS fueron idénticos en las tres capturas CDP. Se reportan como observaciones por captura y no se suman como conexiones o transferencias independientes. En la pestaña activa se detectaron 68 GET repetidos por método y URL en diez minutos, con repeticiones de búsquedas e imágenes. Las dos pestañas sin interacción registraron cero solicitudes HTTP durante el intervalo.

Una muestra de sistema operativo durante esta sesión observó **577.312 KiB RSS** sumados entre seis procesos descendientes de Chromium y **0,3 % de CPU** instantánea. El RSS puede contar páginas compartidas en más de un proceso. El valor de CPU corresponde al instante observado y no a un promedio de los diez minutos. Parte de la sesión transcurrió mientras se ejecutaban otras comprobaciones locales.

## Composición del peso y carga diferida

| Alcance | Archivos | Sin minificar, sin comprimir | Minificado, sin comprimir | gzip | Brotli |
| --- | ---: | ---: | ---: | ---: | ---: |
| JavaScript de la compilación | 142 | 2.822.198 B | 1.502.795 B | 487.800 B | 422.749 B |
| CSS de la compilación | 29 | 388.048 B | 358.233 B | 72.696 B | 61.384 B |
| JavaScript detectado en portada | 71 | — | 776.448 B | 251.877 B | 215.861 B |
| CSS detectado en portada | 8 | — | 166.433 B | 32.652 B | 27.557 B |

Los tamaños comprimidos son sumas archivo por archivo, medidas localmente con Node zlib. Brotli se calculó para comparación. El servidor de medición entregó gzip. La portada fría registró 269.790 B de JavaScript, 34.618 B de CSS, 352.452 B de fuente y 1.433.241 B de imágenes en escritorio. En móvil registró los mismos valores de código y fuente, con 1.278.948 B de imágenes. Las imágenes representaron el **66 %** y el **64 %** de la transferencia, respectivamente. El paquete incluía 135.438 B en imágenes JPG, PNG y SVG estáticas, y 352.240 B en la fuente Inter variable. Las fotos del catálogo provienen ante todo de Storage local y se miden por separado del inventario de archivos empaquetados.

| Cobertura de portada | JS sin ejecutar | CSS sin usar |
| --- | ---: | ---: |
| Escritorio | 499.637 B de 776.448 B (64,3 %) | 92.656 B de 166.433 B (55,7 %) |
| Móvil | 499.823 B de 776.448 B (64,4 %) | 87.648 B de 166.433 B (52,7 %) |
| Móvil 3G | 499.475 B de 776.448 B (64,3 %) | 87.648 B de 166.433 B (52,7 %) |

La cobertura corresponde al código observado en la portada. Incluye funcionalidades reutilizables que pueden ejecutarse al iniciar sesión o interactuar. Lighthouse estimó unos 84 kB de ahorro transferido para JS en `main` y `MarketplaceApp`. Su auditoría de CSS no marcó ahorro, con su propio umbral y procedimiento.

El empaquetador señala React DOM y Supabase Auth como los módulos de terceros más grandes por tamaño renderizado previo a la minificación final, seguidos por Supabase Storage, PostgREST, React Router, Realtime y Lucide. Son candidatos para investigar la ruta de arranque y el reparto de bundles. `react-easy-crop` corresponde a edición de imágenes. La muestra no establece que alguna dependencia completa pueda retirarse. En código diferido se confirmaron perfil, autenticación, publicación, edición, detalle y chat. Al abrir la ficha llegaron siete JS y tres CSS adicionales, con 20.730 B y 5.356 B de transferencia. Las tarjetas usan `loading="lazy"` y la foto principal de ficha `fetchPriority="high"`. Lighthouse detectó que el carrusel podía descargar una foto de **841.293 B** por adelantado incluso fuera del área visible. La carga diferida por atributo convive con el umbral de proximidad de Chromium.

### Preguntas frecuentes

Desplegar una pregunta tardó **48 ms** en escritorio, **58 ms** en móvil y **162 ms** con red y CPU limitadas. En los tres perfiles se midieron **0 solicitudes HTTP, 0 bytes HTTP y 0 llamadas REST** al desplegar. En 3G coincidieron dos tramas WS de fondo, 99 B de payload. Al abrir la ficha por el cliente, `seo_article` responde una vez con los datos públicos y las FAQ, 2.548 B recibidos en la muestra. En PostgreSQL las tres preguntas añadieron **233 B** al JSON de 2.045 B. La consulta anónima de catálogo de esa publicación no contenía el campo `faq`. Las preguntas se abren con `details/summary` y se conservan en el contenido público de la ficha para SEO. Las rutas directas de producción con HTML de ficha renderizado por servidor quedan fuera de esta medición local.

## Lighthouse y PostgreSQL

| Lighthouse 13.7.0 | Puntuación | FCP | LCP | Speed Index | TBT | CLS | Transferencia |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Escritorio | 61/100 | 0,385 s | 1,692 s | 1,914 s | 1.196 ms | 0 | 2.115.695 B |
| Móvil simulado | 75/100 | 0,756 s | 4,664 s | 1,759 s | 290 ms | 0,088 | 1.841.057 B |

Lighthouse usó su simulación de red y CPU, distinta de la restricción de Playwright, con una sola corrida por perfil. Registra LCP, CLS y TBT de laboratorio. INP representativo requiere una distribución de interacciones o datos de campo y queda sin medir. Los valores de TBT fluctúan con la máquina y no se usan para predecir capacidad de producción.

En PostgreSQL, una ejecución medida de `home_article_page('libros')` tardó **185,2 ms** y registró **1.542** aciertos de buffers compartidos. `seo_article` tardó **4,8 ms** con **56** aciertos. El agregado local de `pg_stat_statements` para invocaciones PostgREST a la portada fue de **782 llamadas**, **313,6 ms** de media y **1.729,2 ms** de máximo acumulado, sin reiniciar contadores. La extensión estaba configurada en `track=top`. La atribución de todas las sentencias internas por rol y recorrido queda sin medir.

| k6 1.4.0, catálogo | Solicitudes | req/s | p50 | p95 | p99 | Errores HTTP | B recibidos / enviados |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 10 VU | 51 | 2,41 | 247 ms | 422 ms | 447 ms | 0 | 48.409 / 27.304 |
| 25 VU | 122 | 5,78 | 273 ms | 822 ms | 1.090 ms | 0 | 116.474 / 65.327 |
| 50 VU, abortado | 90 | 15,02 | 420 ms | 2.023 ms | 2.052 ms | 0 | 87.246 / 51.946 |
| 100, 250 y 500 VU | — | — | — | — | — | — | — |

Perfil de solo lectura, con solicitudes al RPC de catálogo, cinco búsquedas alternadas y pausas de dos a cinco segundos. Los niveles completos tuvieron 16 s de carga más el tiempo de salida. El umbral de p95 inferior a 2 s detuvo el nivel de 50 VU y los niveles superiores quedaron omitidos. Es un límite observado del conjunto local en ese ensayo corto, con k6, Supabase y navegador en la misma máquina. Los bytes de k6 corresponden al RPC y no incluyen la descarga de imágenes del navegador.

## Cuellos de botella y reducciones prioritarias

1. **Imágenes del catálogo.** Lighthouse estimó un ahorro de **1.188 KiB** en escritorio y **1.018 KiB** en móvil para los activos observados. Generar variantes responsivas del tamaño de tarjeta y servirlas con `srcset`/`sizes`. Mantener el original para zoom y SEO. Limitar la descarga anticipada del carrusel a los elementos visibles y próximos.
2. **Costo de catálogo.** Perfilar el SQL interno de `home_article_page` con la muestra ampliada y comparar los planes de ciudad, categoría y búsqueda. Revisar si las tarjetas y datos públicos de sus vendedores pueden resolverse en la misma consulta acotada, preservando filtros, RLS y el contrato de la ficha. Comprobar los GET repetidos al hidratar la sesión en 3G.
3. **JavaScript y fuente iniciales.** Separar consumidores de Auth, Realtime, Storage y edición que no intervienen en la primera vista cuando el ciclo de sesión lo permita. Probar un subconjunto latino de Inter para el primer render, con cobertura de caracteres y validación visual. La fuente inicial supera individualmente al JavaScript transferido.
4. **FAQ.** Mantener el campo fuera de las respuestas de catálogo y conservar el contenido SEO en la ficha. Si aumenta su volumen, medir primero la respuesta de detalle y la tasa de apertura. El despliegue actual de preguntas no añade solicitudes.

## Proyección mensual

**Estimación de volumen, no medición de producción.** Una visita por visitante al mes. 40 % escritorio, 60 % móvil sin la limitación extrema. 90 % anónimos, 8 % compradores y 2 % vendedores. Entre anónimos, 70 % de portadas frías y 30 % calientes. Las autenticadas se estiman como frías. Por cada cien visitas se proyectan 45 búsquedas, 25 usos de filtro, 35 aperturas de ficha y 15 despliegues de FAQ. Por cada mil visitas, cuatro publicaciones, un destacado, diez solicitudes de compra y cinco intercambios de dos mensajes. Se agrega el cuerpo de las escrituras medido por API. La ficha incluye parte del tráfico preparatorio, por lo que combinarla con las búsquedas da un supuesto conservador. El modelo excluye registros exitosos, tráfico externo, repeticiones no previstas, sesiones largas, fotos adicionales, correo, y tramas WS. El recuento HTTP incluye aciertos de caché y está redondeado.

| Visitantes al mes | Descarga web | De ella, Supabase | Subida de cuerpos a Supabase | Solicitudes HTTP observadas | Llamadas REST/RPC |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1.000 | 1,61 GB | 1,12 GB | 1,24 MB | 119.984 | 11.348 |
| 10.000 | 16,11 GB | 11,16 GB | 12,35 MB | 1.199.840 | 113.480 |
| 50.000 | 80,54 GB | 55,79 GB | 61,77 MB | 5.999.200 | 567.400 |
| 100.000 | 161,08 GB | 111,58 GB | 123,54 MB | 11.998.400 | 1.134.800 |

GB y MB decimales. Cálculo lineal por visita con aproximadamente 1,61 MB de descarga web, 1,12 MB desde Supabase y 11,35 llamadas REST/RPC. El volumen de datos observado por Chromium no equivale a unidades de facturación del proveedor. La distribución de viajes y caché, las imágenes remotas y la concurrencia cambian el resultado.

## Verificación y repetición

`npm test` pasó **583 de 583** pruebas. `npm run lint` y la compilación aislada con generación SEO pasaron. `npm audit --offline` informó cero vulnerabilidades con la información local, sin comprobar si los avisos del registro se habían actualizado. Se ejecutó `scripts/check-stage8f-local.sql` contra el contenedor local con rollback. Los informes JSON temporales se generaron en `/tmp/mercaremate-e11-*`.

Desde el repositorio, con Supabase local activo y Playwright/Chromium, Lighthouse y k6 disponibles localmente:

```sh
VITE_WOMPI_SANDBOX=false npm exec --offline -- vite build --mode development --manifest --outDir /tmp/mercaremate-e11-dist
node --input-type=module -e 'import {buildSeo} from "./scripts/build-seo.mjs"; await buildSeo(new URL("file:///tmp/mercaremate-e11-dist/"))'
node scripts/measure-stage11-local.mjs
STAGE11_PORT=5182 node scripts/measure-stage11-local.mjs --long
npm_config_offline=true node scripts/measure-stage11-writes.mjs
docker exec -i supabase_db_mibatute psql -U postgres -d postgres -X -v ON_ERROR_STOP=1 < scripts/check-stage8f-local.sql
npm test
npm run lint
npm audit --offline
```

Use `STAGE11_PLAYWRIGHT` con la ruta al paquete si Playwright está instalado fuera del repositorio. `STAGE11_FAQ_TITLE` permite elegir una ficha local con preguntas. Para Lighthouse, inicie `STAGE11_PORT=5183 node scripts/measure-stage11-local.mjs --serve` en una terminal y ejecute `node scripts/measure-stage11-lighthouse.mjs` en otra con `CHROME_PATH` y, si corresponde, `STAGE11_TOOLS_DIR`. Para repetir k6 se usa `scripts/measure-stage11-k6.js`. k6 1.4.0 requiere copiarlo a una ruta sin espacios en este equipo. Exporte `K6_NO_USAGE_REPORT=true` y la clave anónima local como `STAGE11_ANON_KEY`, confirme que apunta a `127.0.0.1:54321` y ejecute `k6 run --vus 10 --duration 16s scenario.js`. Aumente a 25 y 50 si el nivel anterior pasa. El programa elimina redirecciones y apunta a loopback.

La muestra no acredita escala con 2.000, 10.000 ni 50.000 publicaciones. El registro completo, la confirmación de correo, los recorridos autenticados de escritura de extremo a extremo en navegador y las estimaciones mensuales con Realtime quedan pendientes. Las cuatro operaciones exitosas se validaron con respuestas locales de API. La campaña de carga se limitó a lecturas. No hubo commits, push, despliegues ni envíos externos.

---

# Continuación · optimizaciones y simulación de usuarios

**Fecha** 9 de diciembre de 2026, Colombia. Este apartado conserva arriba la línea base y añade la comparación tras los cambios en el mismo checkout `main`. El DNS de Chromium se restringió a loopback. El servidor local de pruebas mantuvo Wompi y el envío externo desactivados.

## Comparación de peso, solicitudes y renderizado

Playwright, mismo catálogo local, misma semilla para la selección inicial de destacados, perfiles 1440×900 y 390×844. Las fotos de Storage local se sirvieron con su URL original. Los totales de esta tabla se midieron antes de la última separación de los estilos de perfil.

| Métrica, caché fría | Escritorio antes | Escritorio después | Móvil antes | Móvil después |
| --- | ---: | ---: | ---: | ---: |
| Descarga total | 2.142.682 B | 1.893.131 B | 1.939.716 B | 1.586.879 B |
| Fotos y recursos gráficos | 1.401.693 B | 1.426.474 B | 1.208.724 B | 1.130.907 B |
| Fuente inicial | 352.452 B | 84.011 B | 352.452 B | 84.011 B |
| JavaScript inicial | 269.790 B | 263.553 B | 269.790 B | 263.553 B |
| CSS inicial | 34.618 B | 34.714 B | 34.618 B | 34.714 B |
| Solicitudes HTTP observadas | 107 | 105 | 103 | 98 |
| Portada anónima, REST/RPC | 6 | 6 | 6 | 6 |
| Portada con comprador, REST/RPC | 16 | 15 | 16 | 15 |
| Portada con vendedor, REST/RPC | 16 | 15 | 16 | 15 |
| Descarga con caché caliente | 84.130 B | 84.378 B | 74.133 B | 73.693 B |

La descarga fría bajó **11,6 % en escritorio** y **18,2 % en móvil**. Los GET de tarjetas y vendedores siguen separados. Diferir la primera lectura hasta terminar la hidratación de sesión evitó una llamada REST/RPC por portada autenticada en la comparación. Se añadieron señales de cancelación a las lecturas de tarjetas y vendedores para descartar catálogos obsoletos. Las herramientas de gestión y fotos se cargan al usarlas. El CSS exclusivo del perfil se movió a su ruta diferida y los estilos del carrusel permanecieron compartidos. En el artefacto final, el CSS de MarketplaceApp pasó de 48.398 a 41.068 B sin comprimir y de 8.635 a 7.583 B con gzip. Sin dependencias nuevas de producción.

El subconjunto de Inter pesa **83.800 B** en disco. Se comprobaron tildes, ñ, diéresis, signos de apertura, puntuación, dólar, libra, euro y yen en el mapa de caracteres. Conserva los ejes y el hinting de la fuente variable original. El WOFF2 completo queda disponible para caracteres fuera del subconjunto, desde el mismo origen.

Las tarjetas, los destacados, los favoritos, la galería y los carruseles de patrocinadores usan tamaños acordes al área de presentación donde ImageKit puede transformar de forma segura la URL. Las fotos firmadas, locales, de otros orígenes y las transformaciones personalizadas conservan su URL. El visor recupera el original de las imágenes gestionadas. Los destacados observan el área visible y próxima antes de crear sus imágenes. Las URL y metadatos de SEO y redes sociales conservan su lógica existente.

### Variantes de imagen, medición local de codificación

Se recodificaron en memoria las mismas fotos locales observadas con Pillow WebP, calidad 80 y anchos de los candidatos. Los bytes de la derecha corresponden a archivos codificados localmente. ImageKit elige calidad y formato propios en función del navegador y la cuenta.

| Selección de fotos | Originales | Variantes WebP locales |
| --- | ---: | ---: |
| Escritorio, 13 fotos disponibles de 14 | 1.389.811 B | 92.418 B |
| Móvil, 7 fotos | 1.121.371 B | 98.128 B |

Una referencia temporal ya se había eliminado antes de la recodificación en escritorio. Los objetivos de **1 MB en escritorio** y **800 kB en móvil** no se alcanzaron en el tráfico HTTP local. Las variantes indican el ahorro potencial cuando las fotos pasen por ImageKit. La localización del tráfico de imágenes y su tamaño del CDN requieren validación tras un despliegue autorizado.

### Lighthouse de laboratorio

| Indicador | Escritorio antes → después | Móvil antes → después |
| --- | ---: | ---: |
| Performance | 61 → 88 | 75 → 84 |
| LCP | 1,692 → 1,012 s | 4,664 → 4,058 s |
| CLS | 0 → 0,206 | 0,088 → 0,088 |
| Transferencia | 2.115.695 → 1.786.509 B | 1.841.057 → 1.551.895 B |

Una corrida por condición, con fotos de Storage local y selección automática de destacados. Las comprobaciones paralelas en la máquina afectan las puntuaciones. El nuevo CLS de escritorio apareció en el bloque de resultados y filtros durante el arranque y necesita confirmación con repeticiones comparables. La fuente cumplió su objetivo y Lighthouse quedó por debajo de las metas 90 y 85. El LCP móvil quedó por encima de 2,5 s.

## PostgreSQL, catálogo y carga

`auto_explain` con planes internos mostró que el coste se concentra en la lectura de artículos con RLS por fila, la visibilidad de vendedores y las comprobaciones de compra abierta repetidas en la selección y las filas devueltas. En la muestra inicial, la portada de Bogotá registró **235,9 ms** en una ejecución instrumentada. La lectura interna de artículos tocó **2.027** buffers compartidos para 71 filas candidatas. Las búsquedas de libros y el filtro de bicicleta/Suba registraron **215,3 ms** y **42,6 ms**, respectivamente, en esa captura instrumentada. Los índices GIN de búsqueda y trigramas ya existen. PostgreSQL prefirió escanear la tabla pequeña para estas combinaciones.

La migración `2026-12-18-stage11-catalog-cost.sql` limita la comprobación cara de reservas a filas que podrían cumplirla y evita crear prefijos de búsqueda cuando faltan términos. Mantiene la ejecución con permisos de invocador, las políticas RLS y el orden del catálogo. En la primera comparación transaccional, la mediana anónima de portada bajó **177,4 → 139,0 ms**, libros **179,6 → 182,7 ms** y bicicleta/Suba **33,6 → 33,3 ms**. Los resultados JSON coincidieron para cinco combinaciones y dos roles. La variante final conserva también el comportamiento SQL de campos nulos. Pasó la misma matriz y las comprobaciones de compra y visibilidad. Los tiempos de la segunda matriz se tomaron con carga concurrente variable y se usaron solo para comprobar igualdad. La migración se aplicó a Supabase local. La proyección de tarjetas y perfiles en una sola respuesta queda sin implementar. Los datos disponibles no demuestran una ganancia que justifique modificar esa superficie de permisos.

### k6 de solo lectura

Hasta 50 s por nivel, arranque escalonado, catálogo, cinco términos y filtros de ciudad, localidad, categoría y destacados. Umbrales de p95 menor a 2 s y error inferior al 2 %. Docker informó 12 CPU y 7,75 GiB de memoria. CPU de PostgreSQL observada con `docker stats`, donde 100 % equivale a aproximadamente un núcleo. Memoria del contenedor en una muestra por nivel.

| VU | HTTP | req/s | p50 | p95 | p99 | Errores | CPU PostgreSQL | Memoria PostgreSQL |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 10 | 148 | 2,78 | 203 ms | 547 ms | 677 ms | 0 | 6,1 % | 369,3 MiB |
| 25 | 384 | 7,17 | 136 ms | 170 ms | 273 ms | 0 | 82,1 % | 452,0 MiB |
| 50 | 762 | 13,91 | 138 ms | 180 ms | 214 ms | 0 | 108,6 % | 449,9 MiB |
| 100 | 1.513 | 27,48 | 166 ms | 246 ms | 318 ms | 0 | 383,2 % | 473,8 MiB |
| 250, abortado | 849 | 38,60 | 2.394 ms | 5.001 ms | 5.002 ms | 200 (23,56 %) | 1.492,5 % | 526,0 MiB |
| 500 | — | — | — | — | — | — | — | — |

Los errores de 250 VU coincidieron con el límite de espera HTTP de 5 s y una muestra de CPU de PostgreSQL muy elevada. La memoria observada seguía lejos del techo. El nivel de 500 se omitió por el corte. Los 100 VU completados mejoran el límite observado en la prueba anterior, que abortó a 50 VU. El arranque, la mezcla de filtros y la duración también cambiaron, por lo que el salto completo no puede atribuirse al SQL. La prueba no mide capacidad de infraestructura de producción.

### Escrituras concurrentes

Separadas de k6. Seis llamadas simultáneas por operación sobre un producto y dos cuentas ficticias. Confirmaron una publicación para un mismo identificador, un destacado debitado, una única solicitud por comprador y una sola unidad reservada tras aceptar concurrentemente. El historial mostró un débito de publicación y uno de destacado. Publicación, solicitud y aceptación mantuvieron la idempotencia y la limpieza reportó cero errores. La concurrencia de desbloqueo de inventario se verificó solo mediante la comprobación SQL existente. No hubo carga masiva de escrituras.

## Playwright, experiencia de uso y correo

Se abrieron sesiones independientes de comprador y vendedor y se autenticaron **desde la interfaz**. Los tiempos incluyen espera de interfaz y red en Vite local. El número de clics no incluye el texto escrito ni el selector de archivos del sistema. Los recorridos de venta siguieron la misma ficha temporal hasta la entrega.

| Recorrido aprobado | Escritorio | Móvil |
| --- | ---: | ---: |
| Inicio de sesión vendedor | 2.867 ms / 2 clics | 2.208 ms / 2 clics |
| Inicio de sesión comprador | 2.780 ms / 2 clics | 2.826 ms / 2 clics |
| Publicar una foto, preguntas sugerida y personalizada, y destacar | 4.059 ms / 13 clics | 2.986 ms / 13 clics |
| Buscar, filtrar, guardar y retirar favorito, abrir ficha y FAQ | 3.396 ms / 6 clics | 3.125 ms / 7 clics |
| Enviar solicitud de compra | 260 ms / 2 clics | 196 ms / 2 clics |
| Aceptar y abrir chat | 3.986 ms / 4 clics | 4.028 ms / 4 clics |
| Intercambiar dos mensajes y confirmar entrega | 4.292 ms / 6 clics | 4.329 ms / 6 clics |

En ambos perfiles el despliegue de FAQ desde la ficha ya posicionada y estable generó **cero solicitudes**. Una ejecución anterior que desplazó la página al hacer clic pudo coincidir con la carga diferida del avatar. La interfaz impidió confirmar una donación con tres donaciones activas frente al límite vigente de dos. El aviso de cupo se mostró en el último paso, después de agregar foto y completar el formulario. Ese retraso es una fricción observable. Hay capturas y trazas de este caso en el directorio temporal indicado abajo.

La recuperación desde la interfaz produjo **un correo** local con el destinatario esperado. Se verificaron el asunto «Recupera tu acceso a MiBatute», el enlace de verificación en loopback y la llegada a `/reset-password`. La corrida adicional cambió la contraseña, inició sesión con la nueva y restauró la credencial de la cuenta ficticia al terminar. Fueron **6 clics** y 29 s en esa ejecución. Con Resend simulado se recibieron **cinco mensajes comerciales en Mailpit** de publicación, solicitudes de compra/donación y cierre de venta/compra. Se compararon destinatario, asunto, texto, HTML y enlace. El segundo despacho produjo cero mensajes. Esta prueba usó la plantilla y el trabajador reales con cola simulada. La prueba no verifica entrega a proveedores públicos.

En el editor se confirmó el cambio de una FAQ y la eliminación de otra en escritorio y móvil, con 5 y 6 clics. Se registró una calificación de cinco estrellas desde el chat móvil después de confirmar la entrega. En una repetición con la máquina bajo carga, un mensaje de chat tardó más que la espera del arnés. La corrida anterior había completado el intercambio y la entrega en ambas pantallas.

## Escala y registro local

El generador está preparado para **500 cuentas, 2.000 publicaciones, 100 destacadas, 100 donaciones, 300 conversaciones, 5.000 mensajes, 2.000 favoritos, 500 calificaciones y 3.000 preguntas**. Usa identificadores deterministas, un marcador exclusivo, cupos y funciones comerciales reales. Los escenarios de 10.000 y 50.000 incorporan vendedores ficticios adicionales para respetar el máximo de 20 publicaciones activas por cuenta. El comando de verificación confirmó **cero registros persistidos de ese generador**.

Supabase local continúa sin una versión jurídica activa y el disparador de registro permanece habilitado. La revisión automática rechazó activar la versión ficticia local porque interpretó que alteraba la configuración jurídica. El archivo de preparación lleva una marca de prueba y conserva el disparador y `LEGAL_READY`, pero quedó sin aplicar. El registro completo, el correo de bienvenida y el conjunto de 500 cuentas dependen de resolver ese bloqueo.

La variante de escala en rollback con las seis cuentas existentes fue insuficiente. La primera corrida encontró una ciudad inactiva. Tras corregirla, la segunda se detuvo por el máximo de 20 publicaciones activas por vendedor. Las dos transacciones se revirtieron y no se ampliaron límites. El rendimiento de 2.000, 10.000 y 50.000 publicaciones y el tráfico con esos tamaños quedan sin medir.

## Estimación por proveedor

### Separación observada en la portada local optimizada

| Portada fría anónima | Archivos equivalentes a Vercel | REST/RPC Supabase | Auth Supabase | Payload Realtime | Fotos de artículos en Storage local |
| --- | ---: | ---: | ---: | ---: | ---: |
| Escritorio | 390.524 B | 82.931 B | 0 B | 302 B | 1.419.676 B |
| Móvil | 390.524 B | 72.246 B | 0 B | 758 B | 1.124.109 B |

### Proyección mensual

Una visita por persona. 40 % escritorio y 60 % móvil. 90 % de sesiones anónimas con 70 % de caché fría entre ellas, 8 % de comprador y 2 % de vendedor, ambos fríos. Por cada 100 visitas se estiman 45 búsquedas, 25 filtros, 35 fichas y 15 despliegues de FAQ. Por cada 1.000 visitas se proyectan 4 publicaciones, 1 destacado, 10 solicitudes y 5 conversaciones cortas. Se combinaron portada y búsqueda actuales con ficha y filtros de la línea base. Para ImageKit, las fotos de artículos de Storage local se reasignaron al CDN y se ajustaron usando la proporción de los WebP generados localmente. Los avatares de las cuentas de prueba se asignaron al tráfico web. Supabase Auth refleja la hidratación observada y no incluye altas ni sus correos. Realtime usa payload observado, sin TLS ni sesiones largas. Resend supone un correo por publicación, solicitud y cierre comercial y se proyecta únicamente para una futura configuración habilitada.

| Visitantes | Vercel descarga | Supabase REST/RPC descarga | Supabase Auth descarga | Supabase Realtime payload | ImageKit descarga | Resend mensajes |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1.000 | 294,60 MB | 98,87 MB | 0,22 MB | 1,44 MB | 79,32 MB | 19 |
| 10.000 | 2,95 GB | 988,67 MB | 2,20 MB | 14,40 MB | 793,15 MB | 190 |
| 50.000 | 14,73 GB | 4,94 GB | 11,00 MB | 71,98 MB | 3,97 GB | 950 |
| 100.000 | 29,46 GB | 9,89 GB | 22,01 MB | 143,95 MB | 7,93 GB | 1.900 |

Asimismo se estiman **11.248 llamadas REST/RPC por cada 1.000 visitantes**, cerca de **1,00 MB de cuerpos enviados a Supabase** y **0,20 MB de subida a ImageKit**. MB y GB decimales. Estas cantidades sirven para comparar escenarios. Los formatos reales, la calidad de fotos aportadas por usuarios, caché, deduplicación y duración de sesiones pueden modificar los resultados.

## Validación y repetición de la continuación

- Lint, **584 de 584 pruebas automatizadas** y compilación con generación SEO aislada pasaron. `npm audit --offline` informó cero vulnerabilidades según los datos locales; no consultó avisos actuales.
- **14 de 14 comprobaciones SQL** de `scripts/check-*-local.sql` pasaron contra Supabase local, cada una con rollback.
- Para recorridos de navegador en loopback, `npm_config_offline=true node scripts/check-stage11-browser-local.mjs`. Para correo simulado, `node scripts/check-stage11-mail-local.mjs`. Para la ráfaga de escrituras, `npm_config_offline=true node scripts/measure-stage11-writes.mjs --skip-signup --race`.
- Para repetir la comparación en dos builds ya preparados, `STAGE11_DIST=/tmp/mercaremate-e11-after node scripts/measure-stage11-local.mjs --compare --roles`. Para recodificar las fotos de esa salida JSONL, `python3 scripts/measure-stage11-media-local.py archivo.jsonl` con Pillow local.
- Para la secuencia k6, active `STAGE11_EXTENDED=true` junto a los parámetros de la línea base y use `--duration 50s`. Los JSON y muestras de recursos se guardaron en `/tmp/stage11-k6-extended-*` y `/tmp/stage11-k6-resources-*`.
- Para verificar el alcance de los datos ficticios, `node scripts/stage11-db-local.mjs verify`. `seed 2000` rechaza la operación cuando falta la versión ficticia local además de comprobar el socket de Docker y el grupo de datos. `scale 2000` usa las cuentas ya marcadas dentro de una transacción que se revierte y conserva el límite por vendedor.
- Evidencia de las dos pantallas y de la restricción de donaciones en `/var/folders/jw/sdrp3ccx0r9fllbvqjbztwtc0000gn/T/mercaremate-stage11-ui-nZYRxt`. Las trazas contienen exclusivamente las sesiones ficticias de la prueba.

Pendientes de recorrido completo que quedan por validar desde la interfaz: desbloqueo de inventario, renovación, rechazo, donación exitosa y moderación. Se conservan los resultados SQL existentes para reglas de inventario, rechazos y donaciones. Sin despliegues, commits, migraciones en producción ni envíos reales.

# Cierre de pendientes de la Etapa 11

Pruebas locales en `main` el 9 de diciembre de 2026. Este cierre actualiza los pendientes de la continuación.

## Datos, registro y correo

- Supabase local contiene **500 cuentas y 2.000 publicaciones** del generador, incluidas 100 destacadas y 100 donaciones. Se verificaron también 3.000 FAQ, 300 conversaciones, 5.000 mensajes, 2.000 favoritos y 500 calificaciones. Máximo observado por vendedor de prueba de 14 publicaciones activas y una donación activa. Cero inventarios incoherentes, saldos negativos o ventas de esta cohorte sin recibo.
- El registro en Playwright pasó en **1440 px (10,3 s)** y **390 px (12,4 s)**. Cada cuenta aceptó los tres controles jurídicos, recibió un correo en Mailpit, confirmó el enlace e inició sesión desde un contexto nuevo. Se acreditaron dos créditos una sola vez, con un único asiento y cero correos nuevos al reabrir el enlace.
- GoTrue local seguía enviando «Confirma tu cuenta de MiBatute» y conservaba asuntos antiguos de recuperación y enlace mágico en su proceso activo. La configuración a aplicar está en [config.toml](../supabase/config.toml) y las plantillas en [email-templates](../supabase/email-templates/README.md). El asunto de recuperación para Supabase alojado es **Recupera tu acceso a Mercaremate**. Se revisaron las 13 plantillas de Supabase y el correo comercial del repositorio. Los generadores SQL activos todavía contienen el nombre anterior en el cuerpo de seis avisos de actividad (`capture_market_email`), dos avisos de crédito (`capture_credit_email`) y seis fragmentos de mensajes internos de moderación (`staff_action`). Quedan identificados para su actualización. Cero envíos reales.
- La versión jurídica ficticia quedó activada exclusivamente en la base local. El procedimiento exige el contenedor y socket Unix local, con marca de prueba en SQL. Los disparadores jurídicos y `LEGAL_READY` conservaron su configuración.

## Experiencia y estabilidad visual

El primer paso de publicación muestra el aviso si ya existen dos donaciones activas e impide elegir Donación antes de pedir fotos. Reutiliza `sale_publication_status` y conserva la validación definitiva en el servidor.

En escritorio, el bloque de resultados y el filtro de localidad figuraban entre las fuentes del CLS histórico de 0,206. La carga inicial reserva el espacio del catálogo y presenta un solo estado de carga. En Lighthouse a 1.350 × 940, las tres mediciones de cada versión dieron **CLS 0,000**. La mediana de LCP fue **1.136 → 868 ms**. Tres repeticiones por versión con 1,6 s adicionales en el RPC también dieron CLS cero. La regresión histórica quedó sin reproducir en estas condiciones, por lo que la reducción de CLS queda sin demostrar.

## Recorridos de interfaz

| Recorrido | Escritorio | Móvil |
| --- | --- | --- |
| Desbloquear inventario | Aprobado, costo de 1 crédito | Aprobado, costo de 1 crédito |
| Renovación gratuita y pagada | Aprobadas, 0 y 1 crédito | Aprobadas, 0 y 1 crédito |
| Rechazar solicitud de compra | Aprobado | Aprobado |
| Publicar, solicitar y entregar una donación | Aprobado, bonificación de 1 crédito | Aprobado, bonificación de 1 crédito |
| Cambiar de cuenta y proteger datos privados | Aprobado | Aprobado |
| Límite de donaciones antes de cargar fotos | Aprobado | Aprobado |
| Reportar y moderar una publicación | Aprobado, reporte en revisión | Aprobado, reporte en revisión |

Se usaron contextos independientes por cuenta. Para aislar el HTTP 503 de la portada SSR, parte de los recorridos se ejecutó en una vista previa estática del frontend compilado. Las acciones se realizaron desde la interfaz y se comprobaron en Supabase local. [Arnés de Playwright](../scripts/check-stage11-closing-local.mjs)

## Catálogo ampliado

k6 mezcló búsquedas, filtros, categorías, ciudades, destacados y fichas contra loopback. Con 2.000 publicaciones, el primer nivel se detuvo a los **22 s con 10 VU**, con 44 solicitudes, 24 errores (54,5 %), 2,00 solicitudes/s y p50/p95/p99 de **3.006/3.013/3.034 ms**. El p95 de ficha fue **19,68 ms**.

| Consulta PostgreSQL aislada | Tiempo | Bloques en caché |
| --- | ---: | ---: |
| Portada Bogotá | 3.402 ms | 39.185 |
| Bicicleta en Medellín | 1.698 ms | 16.774 |
| Destacados en todas las ciudades | 7.892 ms | 67.907 |

El rol anónimo de PostgREST tiene un límite de 3 s y el autenticado uno de 8 s. El exceso quedó reproducido también en consultas aisladas. La portada con SEO del entorno local devolvió **HTTP 503**. En la muestra de carga, PostgreSQL usó aproximadamente **5,67 núcleos y 471 MiB**, con 12 núcleos y 7,75 GiB asignados a Docker. La muestra permite identificar el tiempo de consulta como cuello de botella. La capacidad sostenida del equipo queda sin determinar. Los perfiles por encima de 10 VU y los catálogos de 10.000 y 50.000 quedan sin cifras medidas. [Escenario de k6](../scripts/measure-stage11-k6.js)

## Preparación de despliegue

Vercel devolvió estado `READY` para el dominio de producción. La consulta disponible no identificó la revisión desplegada ni el historial SQL de Supabase alojado. Esta lista es el **orden exacto de los archivos candidatos desde la base de Etapa 8F**. Confirmar la base, el historial real y las firmas con acceso autorizado de lectura antes de declarar qué archivos faltan.

| Orden | Archivo verificable en `supabase/migrations` | Indicador a cotejar |
| ---: | --- | --- |
| 1 | `2026-12-11-stage8f-purchase-requests.sql` | `request_sale_purchase(uuid,integer,numeric)` |
| 2 | `2026-12-12-stage8f-purchase-projections.sql` | Campo `purchase_cycle_closed` en `market_private_article(uuid)` |
| 3 | `2026-12-13-stage8f-expired-negotiation-visibility.sql` | `has_open_purchase(uuid)` |
| 4 | `2026-12-14-permanent-sale-slots.sql` | `sale_slot_counts(uuid,uuid)` y configuración comercial |
| 5 | `2026-12-15-sale-inventory-unlock.sql` | Sobrecarga de seis argumentos de `sale_inventory_manage` |
| 6 | `2026-12-16-sale-quantity.sql` | `least(a.inventory_limit,5)` en la sobrecarga de cuatro argumentos |
| 7 | `2026-12-17-article-faq.sql` | Columna `articulos.faq` y `canonical_article_faq(jsonb)` |
| 8 | `2026-12-18-stage11-catalog-cost.sql` | `a.mode='venta' and a.inventory_reserved>0` en `home_article_page(jsonb,integer)` |

El examen del código confirma que la migración FAQ conserva la firma de edición de siete argumentos y añade `faq` a la ficha pública. Las dos sobrecargas de inventario mantienen sus firmas y la migración 16 modifica su comportamiento. El catálogo conserva firma y permisos. Estos contratos se revisaron en el repositorio. La compatibilidad con el frontend exacto servido en producción sigue pendiente de identificar su revisión y reproducir sus solicitudes en local.

1. Antes de publicar, reproducir y resolver el 503 de la portada con 2.000 artículos. Repetir carga gradual y comprobar categoría, ciudad, ficha, sitemap y canónicas. Mantener Wompi desactivado y la configuración jurídica vigente.
2. Identificar el artefacto actualmente servido. Cotejar el historial de la base alojada, `to_regprocedure`, `pg_get_functiondef` y el preflight de [cupos permanentes](cupos-gratuitos-permanentes.md). Ensayar en local el contrato del frontend anterior y del candidato con el esquema previsto, incluidos publicación, edición, cantidad, compra y FAQ. Si se requieren cambios de comportamiento, coordinar la aplicación del SQL y el cambio de frontend en una ventana controlada. Con autorización, aplicar exclusivamente los archivos ausentes en el orden anterior, guardar el punto de recuperación y verificar esquema y frontend antes de cerrar la ventana. Aplicar los asuntos y plantillas de Auth aprobados sin realizar envíos reales en esta tarea.
3. Tras un despliegue autorizado, usar Lighthouse y Playwright localmente contra una muestra pequeña de URL públicas. Fijar las mismas fotos, ficha, viewport (1440 y 390 px), DPR y red. Con caché fría, registrar `currentSrc`, dimensiones, estado HTTP, formato, bytes codificados/transferidos y LCP de portada y ficha. Hacer tres pasadas por perfil. Comparar con la línea base y con la foto original, revisar visualmente recorte, texto, detalle y visor ampliado, y comprobar `og:image`, la canónica y los originales. La transformación en el CDN real de ImageKit queda sin medir.

## Comprobaciones locales

**584 pruebas automatizadas aprobadas**, **14 comprobantes SQL aprobados**, lint, compilación de producción con backend local, generación SEO y `git diff --check` correctos. Se ajustó el fixture del comprobante SEO para que el orden y la paginación del catálogo ampliado no ocultaran los artículos de prueba. La auditoría de dependencias en caché local devolvió cero avisos. No se consultó una fuente remota para actualizar esa caché.

La publicación sigue pendiente por el 503 reproducible y la verificación de la revisión y el esquema desplegados. Este cierre no ejecutó migraciones, envíos ni despliegues en producción, ni realizó commits o push.
