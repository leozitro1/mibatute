# Cupos gratuitos permanentes y créditos de bienvenida

Cada cuenta puede ocupar tres cupos gratuitos de venta a la vez. La pausa y una negociación con unidades reservadas mantienen ocupado el cupo. Al finalizar definitivamente el ciclo, retirarse el anuncio o vencer sin reservas abiertas, el cupo vuelve a quedar disponible. Una venta sin inventario inmediato sigue ocupando cupo si todavía admite añadir unidades en ese ciclo. La renovación gratuita requiere un cupo disponible. Un ciclo pagado conserva su costo de renovación aunque haya cupos libres.

Los dos créditos iniciales se registran como **Créditos de bienvenida** en el historial. El servidor guarda el importe vigente al crear una cuenta nueva y lo abona al confirmar su correo, una sola vez. La confirmación vuelve a utilizar las validaciones de Supabase Auth y los bloqueos de registro existentes. Los créditos de bienvenida no vencen, no son transferibles ni canjeables. Las cuentas previas conservan sus saldos y no reciben el abono.

## Transición

El costo registrado en el ciclo vigente determina si fue gratuito o pagado. Se conserva el registro original de consumo y el historial de créditos. Cuando falta evidencia de un cobro histórico, el ciclo se considera gratuito. Si una cuenta tiene más ciclos gratuitos históricos vigentes que el nuevo límite, conserva todos sus anuncios y no recibe un cupo adicional hasta quedar por debajo del límite. Una reducción del límite en Super Admin se trata de la misma manera.

La migración añade un campo a la configuración comercial y otro al registro de bienvenida existente. No crea tablas ni recalcula saldos, inventario o conversaciones. El cupo se calcula usando las publicaciones del propietario y su ciclo. Publicar y renovar conservan el bloqueo transaccional por propietario. El abono usa un bloqueo de fila de la cuenta y escribe saldo e historial en la misma transacción.

## Actualización autorizada de producción

1. Confirmar mediante lectura que producción tiene la base comercial 6A–6B y las tres migraciones de 8F. Registrar la versión desplegada y disponer de un respaldo verificado.
2. Aplicar únicamente `2026-12-14-permanent-sale-slots.sql` y verificar el estado comercial con una cuenta de prueba controlada. Verificar primero que Auth exige confirmar correo. Desde la aplicación de la migración, las cuentas nuevas quedan bajo el nuevo modelo.
3. Publicar desde `main` la interfaz del nuevo modelo en el proyecto Vercel actual. Excluir los cambios locales de Wompi y mantener `VITE_PUBLIC_INDEX_ENABLED=false`. Coordinar la aplicación y el despliegue en una ventana corta, ya que el cliente anterior usa el mismo RPC pero muestra los textos del modelo anterior.
4. Confirmar la asignación de tres cupos, el movimiento de bienvenida tras confirmar correo y la conservación de cuentas antiguas. Verificar renovaciones, compras gratuitas, donaciones y que el checkout sigue desactivado. Si falla la interfaz, se puede restaurar el despliegue anterior conservando el esquema y los saldos. Revertir la lógica comercial requiere una migración de avance que preserve los movimientos ya emitidos.
