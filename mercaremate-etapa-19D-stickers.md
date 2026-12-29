# Etapa 19D — Stickers de publicaciones

## Resultado

Implementación local integrada con el editor de encuadre de 19B. Los stickers son gratuitos, opcionales y exclusivos de ventas. No modifican fotografías, créditos, vigencia, solicitudes ni correos. «Como nuevo» exige condición 9 o 10. No se hicieron cambios remotos, commits ni despliegues.

## Funcionamiento y seguridad

- El editor ofrece Encuadre y Stickers, con selección única, cuatro posiciones, dos tamaños y «Sin sticker». La vista previa usa la tarjeta real. El encuadre y la capa son independientes.
- Las tarjetas del catálogo y destacados reciben los parámetros en la consulta existente. La ficha y el visor conservan la fotografía sin sticker. Las capas reservan espacio para controles y etiquetas.
- PostgreSQL guarda solo `id`, `position` y `size`. La creación utiliza la transacción existente. Los disparadores validan propietario, valores, condición y configuración. Un control diferido valida la exclusividad para destacados al finalizar la transacción. Al perder la condición requerida se retira «Como nuevo».
- Super Admin dispone de «Stickers de publicaciones» para habilitar la colección, cada diseño y tamaños, ordenar y restringir a destacados. Los cambios se auditan mediante `staff_audit`. No se admiten SVG subidos por usuarios o administradores.
- La configuración se lee una vez por sesión de la aplicación. Recargar la página aplica cambios administrativos ya guardados. Ante un fallo de lectura no se muestran stickers.

## Archivos

- `public/stickers/` contiene los cinco SVG estáticos.
- `src/components/` incorpora `publicationStickers.js`, `StickerLayer.jsx`, `StickerLayer.css`, `StickerPicker.jsx`, `StickerSettings.jsx` y `stickerSettingsContext.js`. Se integran con `CoverFrameEditor.jsx`, `CoverFrameEditor.css`, `ProductCard.jsx`, `FeaturedTicker.jsx`, `PublishModal.jsx` y `EditArticleModal.jsx`.
- `src/App.jsx`, `src/MarketplaceApp.jsx`, `src/supabase/articleQuery.js`, `src/supabase/articleService.js` y `src/supabase/coverSticker.js` conectan configuración, catálogo y persistencia.
- `src/staff/StaffPublicationStickers.jsx` y `src/pages/StaffConsole.jsx` integran la administración.
- Pruebas nuevas en `tests/publication-stickers.test.js`, `tests/publication-sticker-render.test.js` y `scripts/check-stage19d-local.sql`.

## Migración

`supabase/migrations/20270204020000_stage19d_publication_stickers.sql` depende de las migraciones 19B de encuadre y persistencia atómica y de la infraestructura existente de personal. Se aplicó únicamente a PostgreSQL local. Antes de publicar debe verificarse el esquema y aplicarse en orden en producción. Las publicaciones anteriores mantienen `NULL` sin migración de fotografías.

## SVG

| Archivo | Original, bytes | Optimizado, bytes |
|---|---:|---:|
| como-nuevo.svg | 50.541 | 50.018 |
| listo-para-entregar.svg | 40.960 | 40.552 |
| negociable.svg | 27.509 | 26.916 |
| precio-fijo.svg | 25.591 | 24.959 |
| venta_rapida.svg | 36.095 | 35.787 |
| Total | 180.696 | 178.232 |

Todos conservan `viewBox="0 0 595.28 841.89"`, transparencia de fondo y colores originales. Se redujeron espacios e identificadores innecesarios. La prueba verifica etiquetas permitidas, estilos de relleno y ausencia de scripts, eventos, referencias externas y entidades. No se suben a ImageKit.

## Verificaciones

- Suite general con 644 pruebas aprobadas, lint, build y `git diff --check` satisfactorios. Las 5 pruebas finales específicas pasaron después del ajuste de nombre del SVG. El renderizado SSR verifica tarjeta y editor sin navegador.
- PostgreSQL local verificó las 40 combinaciones de diseño, posición y tamaño, persistencia, condición, permisos, tamaños deshabilitados y exclusividad. También verificó creación atómica destacada. Las transacciones de prueba se revirtieron.
- Las pruebas de renderizado usan referencias sintéticas a imágenes verticales, horizontales y cuadradas, con encuadre y reservas de espacio. No constituyen una inspección visual de píxeles ni una prueba interactiva de escritorio y móvil. La persistencia se comprobó en PostgreSQL, sin una sesión interactiva de creación y edición.
- `http://127.0.0.1:5174/` y el recurso SVG respondieron HTTP 200.

## Consumo y pendientes

Una lectura de configuración por carga de aplicación, sin consultas por tarjeta. El catálogo añade una columna a su consulta existente. Cada diseño se sirve como recurso estático reutilizable por la caché del navegador. No se generan imágenes, solicitudes a ImageKit, funciones Vercel, cron ni suscripciones nuevas. Los 178.232 bytes corresponden al conjunto SVG sin compresión, no a una descarga obligatoria por tarjeta. No hay mediciones de tráfico en producción.

Por las restricciones de AGENTS.md no se abrió un navegador para inspección visual. Para revisar manualmente, abrir localhost en escritorio y móvil, crear o editar una venta, probar las posiciones con favoritos y destacados, recargar y comprobar que se conserva la selección. Revisar también los controles de Super Admin. La aplicación local queda disponible para esa revisión.
