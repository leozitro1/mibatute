# Cupos gratuitos permanentes y créditos de bienvenida

Cada cuenta puede ocupar tres cupos gratuitos de venta a la vez. Cada ciclo gratuito incluye una unidad. Desbloquear hasta cinco unidades cuesta un crédito durante ese ciclo y es opcional. Los ciclos pagados incluyen el inventario desbloqueado. Un ciclo gratuito renovado vuelve a incluir una unidad, salvo que se autorice otro desbloqueo. La pausa y una negociación con unidades reservadas mantienen ocupado el cupo. Al finalizar definitivamente el ciclo, retirarse el anuncio o vencer sin reservas abiertas, el cupo vuelve a quedar disponible. Una venta sin inventario inmediato sigue ocupando cupo si todavía admite añadir unidades en ese ciclo. La renovación gratuita requiere un cupo disponible. Un ciclo pagado conserva su costo de renovación aunque haya cupos libres.

Los dos créditos iniciales se registran como **Créditos de bienvenida** en el historial. El servidor guarda el importe vigente al crear una cuenta nueva y lo abona al confirmar su correo, una sola vez. La confirmación vuelve a utilizar las validaciones de Supabase Auth y los bloqueos de registro existentes. Los créditos de bienvenida no vencen, no son transferibles ni canjeables. Las cuentas previas conservan sus saldos y no reciben el abono.

## Transición

El costo registrado en el ciclo vigente determina si fue gratuito o pagado. Se conserva el registro original de consumo y el historial de créditos. Cuando falta evidencia de un cobro histórico, el ciclo se considera gratuito. Si una cuenta tiene más ciclos gratuitos históricos vigentes que el nuevo límite, conserva todos sus anuncios y no recibe un cupo adicional hasta quedar por debajo del límite. Una reducción del límite en Super Admin se trata de la misma manera.

La migración añade un campo a la configuración comercial y otro al registro de bienvenida existente. No crea tablas ni recalcula saldos, inventario o conversaciones. El cupo se calcula usando las publicaciones del propietario y su ciclo. Publicar y renovar conservan el bloqueo transaccional por propietario. El abono usa un bloqueo de fila de la cuenta y escribe saldo e historial en la misma transacción.

## Desbloqueo de inventario

Al publicar, el costo de inventario aparece separado del destacado. Al gestionar un anuncio, el vendedor confirma antes de desbloquear y agregar unidades. Un reintento del desbloqueo para el mismo ciclo no suma unidades ni cobra de nuevo. El desbloqueo conserva fechas y compromisos de unidades. Un ciclo agotado requiere una renovación. Si quedan unidades de un ciclo que vence, se incluyen en la cantidad de renovación. Mantener varias en un ciclo gratuito exige otro desbloqueo.

La migración `2026-12-15-sale-inventory-unlock.sql` conserva el límite y el inventario de los avisos históricos. Declara ese inventario desbloqueado por el resto de su ciclo sin cargos ni movimientos retroactivos. Reutiliza la configuración, movimientos de créditos, ciclos y bloqueo transaccional del vendedor.

## Actualización autorizada de producción

1. Verificar por el RPC de lectura `market_commercial_config` los tres cupos permanentes, dos créditos de bienvenida, una unidad incluida, un crédito de desbloqueo y máximo cinco unidades. Estos cambios corresponden a `2026-12-14-permanent-sale-slots.sql` y, después, `2026-12-15-sale-inventory-unlock.sql`. Si el entorno ya los tiene, omitir ambos scripts. Registrar el despliegue anterior.
2. Publicar desde `main` los archivos de la versión aprobada en el proyecto Vercel actual. Excluir los cambios locales de Wompi y mantener `VITE_PUBLIC_INDEX_ENABLED=false`. El cliente anterior no puede autorizar el desbloqueo, así que conviene coordinar ambos pasos en la misma ventana.
3. Para el correo de confirmación, actualizar el texto en Supabase → Authentication → Email Templates → Confirm sign up cuando se autorice. Conservar el enlace y las variables del panel. Los correos de actividad se actualizan con el código.
4. Verificar una publicación gratuita, una pagada, una renovación y un desbloqueo. Comprobar el historial, la vigencia y que el checkout permanece desactivado. Ante un incidente, una reversión del frontend conserva todos los movimientos emitidos. Cualquier corrección de base debe hacerse mediante otra migración, sin revertir saldos en bloque.
