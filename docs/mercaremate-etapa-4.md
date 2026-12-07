# Etapa 4 de Mercaremate

> Registro histórico. Las reglas de publicación, compra y renovación descritas en esta etapa fueron sustituidas. El modelo vigente está en [Cupos gratuitos permanentes](cupos-gratuitos-permanentes.md).

## Contacto e inventario

Las fichas de venta muestran precio por unidad, existencias y total orientativo. Una persona puede ver la ficha sin una cuenta. Contactar requiere iniciar sesión y abre un chat gratuito, privado y único por publicación y comprador. La cantidad de interés no aparta unidades. El vendedor reserva dentro del chat y la cantidad se valida con un bloqueo de fila en PostgreSQL. Una reserva puede cancelarse, vencer a las 72 horas o completarse. El vencimiento y la cancelación devuelven unidades al disponible. La confirmación las pasa a vendidas. Se conserva el acuerdo de recogida y la revisión administrativa de cancelaciones.

Cada ciclo registra su límite, unidades incorporadas, disponibles, reservadas, vendidas y retiradas. El valor inicial es cinco y se fija al empezar el ciclo. Una publicación utiliza un cupo aun cuando arranque con cinco unidades. Para agregar, el servidor compara el acumulado del ciclo con su límite. Vender, retirar, cancelar, pausar o editar no libera capacidad acumulada. Las ventas externas reducen existencias y no generan reputación.

La renovación por agotamiento abre un ciclo cuando quedan cero disponibles, cero reservadas y no hay capacidad para incorporar más. Usa otro cupo gratuito si queda alguno o un crédito de publicación confirmado por el vendedor. Un bloqueo por vendedor y por publicación impide consumir el cupo dos veces en solicitudes simultáneas. Se conserva el historial de ambos ciclos. Renovar por vigencia conserva el inventario y extiende 30 días. Renovar por agotamiento respeta el vencimiento existente.

Super Admin puede cambiar el máximo para futuras publicaciones o ciclos y consultar movimientos por ID de anuncio. Cada cambio queda en auditoría. Los favoritos de cuenta se sincronizan al iniciar sesión, al volver a la pestaña y periódicamente, y admiten favoritos locales sin duplicar. Los estados de venta se conservan en favoritos. La base de datos solo acepta calificaciones entre participantes de una operación completada y aplica unicidad por operación. La antigüedad pública muestra mes y año.

## Archivos

| Área | Archivos |
| --- | --- |
| Catálogo, ficha y publicación | `src/MarketplaceApp.jsx`, `src/components/ProductCard.jsx`, `src/components/ProductDetail.jsx`, `src/components/PublishModal.jsx`, `src/supabase/articleService.js`, `src/supabase/articleEditing.js` |
| Perfil, inventario y chat | `src/components/UserProfile.jsx`, `src/components/UserProfile.css`, `src/components/EditArticleModal.jsx`, `src/components/ManageArticleModal.jsx`, `src/components/SaleInventory.jsx`, `src/components/ChatMessenger.jsx`, `src/components/ChatSaleInventory.jsx` |
| Favoritos y administración | `src/components/catalogFavorites.js`, `src/pages/StaffConsole.jsx`, `src/staff/StaffSaleInventory.jsx` |
| Pruebas | `scripts/check-stage4-local.sql`, `tests/manage-article-preview.test.js` |

Todas las migraciones están en `supabase/migrations` con el prefijo `2026-12-02-stage4-`.

| Migración | Contenido |
| --- | --- |
| `inventory.sql` | Inventario, ciclos, movimientos, límite e integración con publicación y créditos |
| `negotiation.sql` | Contacto, reservas por cantidad y compatibilidad con reservas anteriores |
| `operations.sql` | Favoritos, elegibilidad de calificaciones, vencimientos y catálogo |
| `workflows-00-core.sql` | Consumo de cupos, vigencia, recogidas y límites transaccionales |
| `workflows-z-integrity.sql` | Identidad del producto, cancelaciones, historial y antigüedad |
| `workflows-zz-privacy.sql` | Privacidad de favoritos, cupos históricos y repetición de contacto |
| `workflows-zzz-cancellations.sql` | Motivos de cancelación y revisión en el panel existente |

## Verificación local

- La prueba SQL transaccional cubre límites, una unidad, dos más tres, stock, recogida, cierre, vencimiento, historial, créditos, donaciones, calificaciones, favoritos y permisos administrativos. Los datos de prueba se revierten.
- La prueba HTTP ejecutó dos reservas simultáneas de tres unidades sobre cinco disponibles. Solo una prosperó. También comprobó la edición directa rechazada y favoritos visibles en dos sesiones de la misma cuenta, aislados de otra cuenta.
- Se revisaron ficha, acceso, chat, inventario, publicación y edición en escritorio y en emulaciones de iPhone y Android. La vista de Super Admin utilizó datos de prueba. Sus permisos, auditoría y resolución de incidencias se probaron por separado en Supabase local.
- La compilación pasó y las 560 pruebas automatizadas se aprobaron. Lint conserva los 48 errores y 10 advertencias de la línea base, con cero diagnósticos nuevos.
- Producción, el dominio y los cobros reales quedaron intactos. La Etapa 5 queda pendiente de aprobación.

## Comprobaciones de aprobación

- El agotamiento y la pausa conservan la asignación. Borrar una venta vigente mantiene el cupo original y los cupos gratuitos de renovación hasta el vencimiento o el final de la retención aplicable, lo que ocurra después. Las donaciones conservan su política previa.
- PostgreSQL conserva el título, la clasificación, la condición y los atributos como identidad del producto. Se permiten correcciones de precio, descripción y fotos sujetas a las reglas de edición cuando hay una reserva. Los cambios en contenido libre que mantengan la misma identidad declarada pueden requerir revisión humana.
- Se registraron ejecuciones exitosas del programador de vencimientos cada cinco minutos y se verificó que la misma tarea devuelve existencias sin un usuario autenticado.
- La migración adicional es `2026-12-02-stage4-zz-final-checks.sql`. La prueba reversible es `scripts/check-stage4-approval-local.sql`.
