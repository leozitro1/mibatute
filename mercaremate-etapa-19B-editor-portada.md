# Etapa 19B · Editor de portada

El [informe de cierre](mercaremate-etapa-19B-cierre.md) contiene la integración transaccional y las mediciones WebP posteriores a este diagnóstico inicial.

## Implementación local

- Las fotos nuevas conservan su proporción, con lado mayor de hasta 1200 px y sin ampliación. Se mantienen cuatro fotos, 8 MiB por selección, WebP a calidad 0,82 y el respaldo de codificación existente.
- El editor permite mover, ampliar, encajar, rellenar y restablecer. La vista previa utiliza ProductCard. El encuadre se guarda como posición, escala y modo, sin generar una segunda imagen.
- Las tarjetas y el carrusel de destacados aplican el encuadre. La ficha conserva la foto completa y el visor solicita la fuente disponible. Las fotos antiguas conservan sus límites originales.
- Al cambiar la portada se restablece su encuadre. Se puede editar desde la gestión de la publicación sin volver a subir la foto.
- Las variantes de ImageKit aceptan transformaciones antiguas simples de ancho y calidad. Las transformaciones complejas y URLs firmadas se conservan. La primera tarjeta prioriza su carga y las demás mantienen carga diferida.
- Se reservó una capa visual para futuros stickers. No se añadió colección ni administración.

## Archivos y migración

- Interfaz en `src/components/CoverFrameEditor.jsx`, `CoverFrameEditor.css`, `coverFrame.js`, `PublishModal.jsx`, `EditArticleModal.jsx`, `ProductCard.jsx`, `FeaturedTicker.jsx` y `ArticlePhotoViewer.jsx`.
- Datos y procesamiento en `src/MarketplaceApp.jsx`, `src/supabase/articleService.js`, `articleQuery.js`, `coverFrame.js`, `src/imagekit/imageDimensions.js` e `imageUrls.js`.
- Pruebas nuevas en `tests/cover-frame.test.js` y `tests/image-dimensions-stage19b.test.js`.

La migración `supabase/migrations/20270204000000_stage19b_cover_frame.sql` agrega el campo opcional, validación, permiso de lectura, escritura autenticada por propietario y restablecimiento al cambiar la foto principal. Se aplicó únicamente al PostgreSQL local. Las publicaciones existentes siguen usando el encuadre centrado.

## Verificaciones

- Suite general, lint, build y git diff --check ejecutados. La suite aprobó 640 pruebas.
- Migración local aplicada y reaplicada. Se verificaron validación, persistencia y rechazo de otro propietario mediante una transacción revertida.
- Pruebas unitarias de proporciones verticales, horizontales, cuadradas, panorámicas, pequeñas y grandes. Las dimensiones orientadas se probaron como entradas del cálculo.
- Vite responde en [localhost](http://127.0.0.1:5174/). Los módulos del editor, creación y edición respondieron HTTP 200.

## Pesos y transferencia

Se midieron codificaciones locales con ImageIO JPEG a calidad 0,82, usando recorte cuadrado centrado de 800 px para el sistema anterior y proporción sin ampliación para el nuevo. Es el formato de respaldo, no una medición del codificador WebP del navegador.

| Entrada | Antes | Después |
| --- | ---: | ---: |
| Foto de mobiliario 640 × 565 | 93.520 B | 60.041 B, 640 × 565 |
| Captura 1200 × 850 | 49.881 B | 61.952 B, 1200 × 850 |
| Captura 390 × 850 | 40.065 B | 47.935 B, 390 × 850 |

Se midieron además tres fotos públicas antiguas mediante ImageKit, solicitando WebP y la transformación del catálogo.

| Ancho | Media |
| --- | ---: |
| 320 px | 17.776 B |
| 480 px | 31.385 B |
| 640 px | 44.424 B |

Doce imágenes a 480 px equivaldrían a unos 368 KiB sin caché. Es una estimación basada en la muestra antigua. El catálogo conserva los anchos responsive, por lo que el aumento de resolución de origen no obliga a descargar 1200 px por tarjeta. La primera carga puede aumentar al solicitar una imagen antes diferida.

## Límites y antes de publicar

- Falta comparar el WebP a 0,82 con fotografías originales de alta resolución en el navegador. ImageIO local solo permitió medir el respaldo JPEG.
- No se abrió el navegador por la restricción de AGENTS.md. Quedan pendientes la revisión visual en escritorio y móvil, el flujo completo autenticado y las pruebas con archivos EXIF reales.
- La creación guarda el encuadre después de crear la publicación. Si falla esa escritura, la interfaz avisa y se puede guardar desde edición.
- Medir la transferencia y el peso con fotos nuevas antes de publicar. Aplicar la migración remota antes de desplegar el código. No se realizaron commit, push ni despliegue.
