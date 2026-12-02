# Etapa 8C en local

## Comparación

Los conteos de flujos son estimaciones por código. El repositorio impide pruebas con navegador local, así que no se capturaron sesiones reales de escritorio o móvil. No se instaló telemetría permanente.

| Flujo | Antes | Después |
|---|---|---|
| Inicio frío | Hasta 4 lecturas principales, incluido el resumen SEO | Misma secuencia y mismos endpoints |
| Ficha directa | Lectura SEO más el artículo incluido de nuevo en el lote React | La ficha usa la proyección inicial. El lote omite ese ID en la primera carga y lo reincorpora al revalidar. Puede ahorrar una fila sin ahorrar una solicitud cuando el lote contiene otros productos |
| Buscar o filtrar | Hasta 3 lecturas principales por caché fría | Mismo algoritmo, filtros, debounce y lote |
| Perfil | 3 llamadas comerciales de resumen, más paneles según uso | Sin cambios de contrato |
| Vendedor y reputación | Posible lectura de perfil ya disponible y transferencia de estrellas individuales | Reutilización del perfil del lote; resumen agregado y caché en memoria de 60 s, con invalidación tras calificar |
| Chat abierto | Lecturas iniciales según el tipo de chat y estado de venta cada 15 s | Lectura inicial, avisos existentes, reconexión, foco y control manual. Un respaldo de 60 s visible cubre movimientos que no llegan al comprador por su canal actual |
| 10 minutos sin interacción, pestaña visible | 20 consultas de favoritos, más 40 de inventario si hay chat abierto | 0 de favoritos, hasta 10 de respaldo de inventario con chat abierto, aparte de la lectura inicial y eventos reales |
| Pestaña oculta, dos procesos optimizados | Favoritos omitía el sondeo oculto. Inventario no lo suspendía, sujeto a throttling del navegador | 0 lecturas periódicas nuevas de ambos; el chat conserva sus canales de mensajes |
| Realtime | Canales actuales por cuenta, catálogo, conversación y acuerdos | Sin nuevos canales. La señal privada de artículo existente incluye cambios de inventario |

Favoritos usa memoria de sesión y señal de almacenamiento local entre pestañas. En otro dispositivo se actualiza al recuperar visibilidad o abrir la sección, con una ventana de 30 s para deduplicar. La caché SEO vive en la respuesta de esa navegación, respeta la proyección pública y no reemplaza los controles del servidor.

## SQL y rendimiento

La RPC de estado no toma bloqueos de escritura ni ejecuta el vencimiento. La entrada vieja delega antes de bloquear. Reserva, cancelación y entrega mantienen el flujo de escritura anterior. Una reserva expirada se identifica en la lectura y se libera mediante el proceso existente o al ejecutar una operación válida.

`EXPLAIN ANALYZE` local mostró 92,6 ms para una ejecución de búsqueda durante la suite concurrente, 0,11 ms para la consulta de historial sobre una muestra sin chat directo y 0,23 ms para el conteo de publicaciones de un propietario, con acceso por `articulos_owner_id_idx`. No hay evidencia suficiente para añadir o eliminar índices. Esas cifras no son una comparación causal antes/después.

El HTML de una ficha de muestra pasó de 6.415 a 7.739 bytes al incluir el resumen reutilizable. El resto de rutas no incorpora esa carga. El módulo principal permanece en torno a 86,7 kB comprimido. ImageKit y Resend conservan su configuración. Para dimensionar el ahorro exterior hacen falta métricas reales de bytes por imagen, invocaciones y estado de la cola.

## Archivos y pendientes

Migraciones `2026-12-09-stage8c-inventory-read.sql` y `2026-12-09-stage8c-seo-projection.sql`. Implementación principal en `MarketplaceApp.jsx`, `ChatSaleInventory.jsx`, `ProductDetail.jsx`, `favoriteRefresh.js`, `sellerReputation.js` y `server/publicSeo.js`. Pruebas en `check-stage8c-local.sql` e `idle-read-dedup.test.js`. También se corrigió lint en módulos activos y se actualizaron el manifiesto y el lockfile de npm.

Quedan nueve errores de lint exclusivamente en `MasterPage.jsx`, un módulo administrativo anterior sin ruta activa identificada. Incluye referencias sin definición a una contraseña y un setter, bloques vacíos y un retorno en finally. Se conservó sin introducir credenciales ni reactivar esa lógica. El registro de npm reportó cero vulnerabilidades tras actualizar React Router a 7.18.5 y la dependencia de desarrollo cross-spawn a 7.1.2.

Medición HTTP final sin pruebas concurrentes, mediana de ocho peticiones tras calentamiento. Inicio 41 → 41 ms, ficha 14 → 12 ms, categoría 33 → 30 ms y ciudad 41 → 36 ms respecto al cierre SEO anterior. La ficha final de Vite pesó 7.755 bytes. Son mediciones de entornos locales en momentos distintos y no atribuyen causalidad a la diferencia. El módulo de catálogo pasó de 59,70 a 60,20 kB comprimidos.

Verificación final. 570 pruebas aprobadas, compilación correcta y pruebas SQL locales de 6A, 6B, 7, 8B y 8C aprobadas. Lint pasó de 48 errores y 10 advertencias a 9 errores y 0 advertencias.
