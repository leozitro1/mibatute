# Etapa 19A · Diagnóstico de imágenes

## Alcance

Revisión de código en main y muestra de nueve imágenes públicas de fichas incluidas en el sitemap de producción. No se modificaron código, datos ni configuración remota. Las conclusiones sobre producción se limitan a esa muestra y al HTML público consultado.

## 1. Carga

- Hasta 4 fotos por publicación. El selector acepta `image/*` y verifica tamaño; la política de subida admite JPEG, PNG, WebP y GIF. Que el selector muestre otro formato no garantiza que se pueda decodificar o subir.
- Original seleccionado hasta 8 MiB. No se encontró un mínimo explícito de resolución útil en el flujo de publicación. El editor genera 800 × 800 px, incluso si la fuente es pequeña. El servicio general limita el lado mayor a 1600 px cuando recibe una imagen no preparada y conserva la proporción sin ampliar.
- El formulario permite mover, ampliar y ajustar la foto completa en un marco cuadrado. El ajuste puede añadir márgenes de color #f3f4f6. El recorte se rasteriza en el navegador antes de subirlo. Zoom máximo 3 en el recortador. La salida solicitada es WebP con calidad 0,82. El codificador puede recurrir a JPEG si el navegador devuelve PNG.
- El servicio general intenta respetar orientación mediante createImageBitmap con from-image. El comportamiento de respaldo depende del navegador. La salida de canvas no conserva normalmente EXIF; no se verificó cada dispositivo. Las animaciones GIF no se preservan al rasterizar.
- Escritorio y móvil comparten lógica de procesamiento. Varían el selector del sistema, memoria, soporte del formato y orientación. No se midieron dispositivos físicos.
- La autorización del servidor valida sesión, carpeta del propietario, tipo declarado, tamaño y cuota de subida. Firma parámetros para ImageKit. Estas comprobaciones no sustituyen una medición de las dimensiones o del contenido real del archivo en el servidor. Los límites de cantidad también se comprueban en el cliente; no se verificó aquí un límite transaccional de base de datos.

## 2. ImageKit

- El navegador solicita autorización a /api/imagekit-auth y sube directamente a ImageKit. Se guarda referencia de URL, ruta e identificador en articulo_imagenes y un arreglo de URLs en articulos. La repetición de referencias no equivale a duplicar archivos.
- Las URLs de variantes usan transformaciones por ancho, q-auto:eco y f-auto. La tarjeta ofrece 224, 320, 480, 640 y 800 px mediante srcset cuando la URL es transformable. La ficha ofrece 400, 560, 800 y 1120 px. Una fuente de 800 px no gana detalle al solicitar 1120.
- Las variantes se sirven desde el CDN de ImageKit. f-auto negocia el formato según el cliente; WebP o AVIF no están garantizados. No se midieron TTL ni configuración privada del CDN. URLs externas, firmadas o con ciertos parámetros de transformación quedan sin reescritura. En la muestra pública se observaron URLs con transformaciones tanto en ruta como en query; pueden impedir generar srcset mediante el helper actual.
- Al reemplazar se intenta borrar el archivo anterior y revertir la referencia si falla. Al retirar se elimina la referencia y se intenta borrar el archivo. Hay limpieza tras ciertos fallos de subida o publicación. Fallos de red, referencias antiguas sin file_id o interrupciones pueden dejar huérfanos. No se auditó el inventario de ImageKit ni se borró nada.
- No hay evidencia suficiente para cuantificar huérfanos o duplicados físicos. No se consultó el panel privado de ImageKit ni sus métricas de almacenamiento y transferencia.

## 3. Presentación

| Superficie | Marco y ajuste encontrados |
| --- | --- |
| Catálogo y búsqueda | ProductCard usa object-cover. En el diseño activo el marco de tarjeta es 1:1 en escritorio y móvil. Hay reglas anteriores 3:2 y 16:9 que quedan sobrescritas por el selector más específico del diseño activo. |
| Destacadas | Tarjeta compartida en catálogo. El ticker usa imágenes cover y dimensiones de presentación de 240 × 180 en escritorio; el ancho real depende del contenedor. |
| Ficha | Marco cuadrado hasta 560 px, con object-contain en el diseño activo. El visor ampliado permite consultar la imagen disponible. |
| Favoritos | Miniaturas en el menú de 56 × 56 px. Otras listas dependen de sus contenedores. |
| Mis publicaciones | Miniatura cuadrada de 85 px de ancho en la fila, con object-cover. |
| Mis compras y ventas | Listas y detalles reutilizan miniaturas o vistas de publicación según el contexto. No se midieron todos los marcos en un navegador. |
| Vista previa de publicación | Recorte 1:1 y miniaturas de revisión cuadradas con object-cover. |

No se encontró object-position personalizado para la tarjeta principal, por lo que el recorte CSS se centra por defecto. Las fotos nuevas ya son cuadradas al subir y normalmente no requieren recorte adicional en esa tarjeta. El recorte inicial puede eliminar partes importantes de fotos verticales u horizontales. En fuentes antiguas con otra proporción, cover también puede cortar bordes. Contain conserva la imagen disponible y puede dejar espacios vacíos. No se observó una deformación intencional en estos ajustes.

## 4. Peso y rendimiento

Medición HTTP pública de nueve fichas del sitemap, con solicitudes de sus imágenes enlazadas. Los valores son bytes de cuerpo descargado, sin cabeceras. Se reconstruyó la URL sin transformaciones para medir el archivo almacenado y con transformación de 480 px para comparar. No son originales del dispositivo.

| Recurso | Muestra | Media | Mínimo | Máximo |
| --- | ---: | ---: | ---: | ---: |
| Archivo almacenado, 800 × 800 | 9 | 99.273 B | 52.639 B | 145.620 B |
| Variante de 480 × 480 | 9 | 43.892 B | 27.444 B | 63.183 B |
| Imagen Open Graph enlazada | 9 | 47.265 B | 29.171 B | 67.761 B |

Las respuestas Open Graph indicaron image/jpeg. El formato de una variante depende de negociación y transformación. No se midió el peso del archivo original antes de procesarlo.

Estimación de una página con 12 tarjetas y una imagen por tarjeta a la media de 480 px: 526.704 B, unos 514 KiB y 12 solicitudes si todas se cargan sin caché. No incluye destacadas, publicidad, avatares, reintentos ni detalle. La carga diferida puede reducir las solicitudes iniciales. No se capturó una traza de red de página completa.

ProductCard usa loading=lazy y decoding=async, srcset y sizes para fuentes compatibles. La ficha usa fetchPriority=high. Los marcos con proporción definida ayudan a reducir cambios de diseño. No se midieron LCP ni CLS reales. Las imágenes principales marcadas lazy pueden retrasar el LCP según el navegador y la red.

## 5. Editor de portada

Es viable guardar posición y zoom acotados junto a la foto y reproducirlos en la tarjeta. Para que sea reversible debe existir una fuente completa de suficiente resolución. El flujo actual guarda el recorte rasterizado, por lo que no permite recuperar las zonas descartadas de fotos ya publicadas.

Propuesta para una etapa posterior

1. Conservar una única fuente normalizada sin recorte para fotos nuevas, con límites de peso y resolución. Reutilizar el recorte existente como fuente en publicaciones antiguas y señalar sus límites.
2. Guardar posición normalizada y zoom de la portada, con valores por defecto y validación del servidor. Evaluar object-position y transform para CSS o transformaciones de ImageKit para encuadre reproducible.
3. Reutilizar la tarjeta real en vista previa y ofrecer restablecer. Definir si la ficha muestra la fuente completa o el encuadre elegido.
4. Mantener inicialmente 1:1, coherente con la tarjeta actual. Comparar 3:2 mediante una prueba de diseño antes de cambiar proporciones globales. El recorte 1:1 tiene menos espacio para productos alargados.

CSS no genera archivos adicionales. Las transformaciones de ImageKit pueden producir variantes en CDN y consumo de transformación o transferencia según el plan. Mantener fuentes completas puede aumentar almacenamiento frente al recorte actual.

## 6. Stickers

Una colección administrada de SVG propios es viable. Guardar identificador, una de cuatro posiciones y uno de dos tamaños por publicación. El servidor debe validar la colección habilitada y la exclusividad de destacados. Usar recursos estáticos controlados, sin SVG ni texto aportado por usuarios.

La tarjeta ya tiene etiquetas en esquinas superiores, destacado y controles de favoritos. Reservar zonas o desplazar el sticker cuando haya colisión. La vista previa debe reproducir el comportamiento móvil y escritorio, incluidos contrastes y tamaños. Super Admin puede editar disponibilidad y exclusividad usando su flujo existente. Incluir los parámetros en la consulta de catálogo para evitar solicitudes por tarjeta.

## 7. Recursos y costos

- Supabase: unos pocos campos por publicación y una colección de stickers cacheable en el cliente. Evitar consultas individuales. La cifra real depende del esquema elegido.
- Vercel: reutilizar endpoints actuales y recursos estáticos. No se requieren funciones, cron, polling ni canales Realtime adicionales para esta propuesta.
- ImageKit: CSS reutiliza la fuente. Conservar fuentes completas y variantes puede aumentar uso de almacenamiento y transferencia. El costo depende del tamaño medio, número de fotos y tarifa del plan, que no se consultó.
- Navegador: una capa SVG pequeña y operaciones de encuadre en CSS. El editor requiere memoria temporal para decodificar la fuente. No se estimó consumo energético ni se midió rendimiento en móviles de gama baja.
- Para presupuestar, multiplicar publicaciones nuevas por fotos medias y bytes adicionales por fuente. Para transferencia, multiplicar vistas de tarjetas por bytes adicionales por variante. No hay una estimación monetaria fiable sin tarifas y métricas de uso.

## 8. Capturas y limitaciones

No se adjuntaron capturas de escritorio y móvil. Las instrucciones del proyecto prohíben abrir páginas en el navegador interno o usar su herramienta para pruebas. La revisión visual se basa en JSX y CSS, no en una inspección de píxeles. Queda pendiente obtener capturas autorizadas del catálogo en ambos tamaños. Tampoco se midieron LCP, CLS, caché fría o cálculos de facturación en producción. No se accedió a inventarios privados.

No se implementaron las recomendaciones ni se ejecutaron migraciones, commits o despliegues.
