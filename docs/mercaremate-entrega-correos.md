# Mercaremate · Entrega del sistema de correos

> Registro histórico del candidato inmediato. Para instalar, sigue el [procedimiento vigente por cron](mercaremate-publicacion-correos.md). Esta versión ya no utiliza el activador HTTP ni secretos en Vault.

Cambios preparados en `main`. La migración está pendiente de publicación y de su regresión SQL local completa. Este documento describe el comportamiento del candidato y distingue las pruebas ejecutadas de las pendientes.

## Inventario y tiempos

Los asuntos de actividad llevan el prefijo **Mercaremate ·**. Los botones abren una sección del perfil después de iniciar sesión. Cada enlace contiene únicamente una opción fija de navegación. Los correos de compraventa reflejan el estado de la operación en la plataforma. El pago y la entrega se acuerdan y verifican directamente entre las partes.

| Asunto de actividad | Destinatario y evento | Despacho | Sección |
| --- | --- | --- | --- |
| Nueva solicitud de compra | Vendedor cuando la solicitud entra en pendiente | Activación tras confirmar la transacción | Mis mensajes |
| Aceptaron tu solicitud de compra | Comprador cuando el vendedor acepta y abre el chat de compra | Inmediato | Mis mensajes |
| Nueva solicitud de donación | Donante cuando se agrega una postulación | Inmediato | Mis mensajes |
| Te eligieron para una donación | Beneficiario seleccionado de la postulación | Inmediato | Mis mensajes |
| Venta finalizada | Vendedor al registrar la entrega | Inmediato | Mis mensajes |
| Compra finalizada | Comprador al registrar la entrega de venta | Inmediato | Mis mensajes |
| Donación marcada como entregada | Beneficiario cuando se registra la entrega | Inmediato | Mis mensajes |
| Ganaste créditos por una donación | Donante cuando el asiento positivo de bonificación existe | Inmediato | Mis créditos |
| Tu cuenta fue verificada | Titular tras la aprobación manual | Inmediato | Datos personales |
| Suspensión temporal de tu cuenta | Usuario que recibe el aviso de suspensión temporal | Inmediato | Buzón |
| Publicación en revisión | Propietario al recibir el aviso administrativo pertinente | Inmediato | Buzón |
| Publicación eliminada | Propietario al recibir el aviso de retirada por moderación | Inmediato | Buzón |
| Recibiste créditos sin costo | Titular tras recibir regalo, compensación o bonificación genérica elegible | Inmediato | Mis créditos |
| Tienes mensajes sin leer | Participante con mensajes nuevos aún no leídos y preferencias activas | Diario desde las 19:00, Colombia | Mis mensajes |
| Estado de vencimiento de tus publicaciones | Propietario con ciclos elegibles. Distingue próximos vencimientos de publicaciones vencidas | Diario desde las 09:00, Colombia. Anticipación inicial de tres días | Mis publicaciones |
| Publicación creada | Propietario en publicación nueva | Apagado al migrar. Si Super Admin lo habilita, se procesa por el cron | Mis publicaciones |
| Compra de créditos confirmada | Titular de la recarga de Wompi | Desactivado en esta entrega | Mis créditos |

Conservaron su circuito interno las decisiones de rechazo, cancelación o vencimiento, así como las notificaciones de chat y créditos de bienvenida. Ediciones, renovaciones, destacados, favoritos, calificaciones, desbloqueos, débitos y mensajes individuales carecen de un nuevo disparador de correo. Los identificadores internos de marca conservan su nombre. Se actualizan la copia visible de verificación y el texto alternativo de avisos, además de la ortografía de tres asuntos administrativos. [Renderizador y vistas previas completas](../src/email/templates.js) · [Preferencias](../src/components/EmailDigestPreferences.jsx)

## Arquitectura y consumo

PostgreSQL deja cada aviso en la cola existente. Para categorías inmediatas, `pg_net` encola como máximo una llamada por transacción y la libera tras el commit. La función del servidor autentica esa llamada y reclama hasta tres correos mediante el trabajador habitual. Un error al pedir el despertar queda aislado de la operación comercial. El cron ya existente consulta la cola cada 15 minutos. Si coincide con trabajo activo o hay una acumulación de avisos, parte del envío pasa al cron. La entrega del proveedor no tiene un plazo garantizado.

El cron ejecuta una consulta adicional ligera para decidir si corresponde preparar resúmenes, hasta **96 RPC de comprobación al día** si está habilitado. Cada tipo se prepara como máximo una vez por fecha colombiana y solo después de su hora. Las búsquedas iniciales usan índices por creación de mensajes y por vencimiento de artículos, con una ventana incremental y un margen de 15 minutos para mensajes confirmados tarde. La primera búsqueda toma mensajes desde el inicio de esta configuración y vencimientos recientes o próximos. La siguiente ejecución del cron puede enviar un lote pendiente, sujeto al límite de ese día. El envío inmediato agrega hasta una invocación de Vercel por transacción que encole trabajo elegible. No se añadieron servicios, un cron adicional, dependencias de aplicación ni sondeo del navegador. Los volúmenes se estimaron a partir del código, sin medición de producción.

La prioridad de cola favorece los avisos comerciales sobre los resúmenes. Se conservan el bloqueo de reclamación, el límite móvil de intentos, la clave de idempotencia del proveedor y los estados fallido e incierto sin reenvío automático. La preparación compara fechas, ciclos y preferencias. La reclamación vuelve a comprobar que el destinatario pueda acceder, que su mensaje siga sin leer y que su ciclo no haya cambiado. Registra los ítems considerados en la reclamación, también cuando después el proveedor queda incierto. Los resúmenes de mensajes contienen solo cantidades. Los de vencimiento incluyen títulos y fechas de publicaciones del titular, separados por estado. Se omiten ventas sin unidades disponibles y negociaciones abiertas detectadas por las reglas existentes, publicaciones retiradas, moderadas o de vendedores suspendidos. [Migración y políticas](../supabase/migrations/2026-12-22-email-delivery-digests.sql) · [Despacho](../api/email-dispatch.js) · [Trabajador](../server/emailNotifications.js)

## Configuración

En **Dirección → Administración de la página → Correos de actividad**, Super Admin puede gestionar el interruptor general, el envío inmediato, las categorías, las horas de Colombia, los días de anticipación y el presupuesto. La vista previa y los contadores distinguen pendientes, aceptados, fallidos e inciertos. La migración habilita por defecto el modo inmediato, las nuevas categorías y los resúmenes, sujeto al interruptor global del entorno y los controles SQL. Conserva el presupuesto y las categorías anteriores configuradas, salvo publicación creada y Wompi, que quedan apagadas. El presupuesto recomendado sigue siendo 50 intentos en 24 h. El usuario puede cambiar ambos resúmenes en **Mi Mercaremate → Datos personales → Preferencias de correo**.

Vercel mostró la presencia por nombre de las cinco variables necesarias para el trabajador. El valor de los interruptores, la configuración de Supabase alojado y los envíos efectivos quedaron sin verificar. Para comprobarlos, un Super Admin puede abrir la sección anterior y pulsar **Comprobar configuración de envío**. Esa acción comprueba disponibilidad desde el servidor y no despacha ni consume cuota. El botón **Procesar hasta 3 pendientes** sí despacha y no se usó en producción.

### Auth · Asuntos y HTML definitivos

En **Supabase Dashboard → Authentication → Email Templates**, abrir cada plantilla habilitada y copiar el asunto y el HTML del archivo indicado. Los [13 asuntos exactos y sus archivos completos](../supabase/email-templates/README.md) son los definitivos, incluido **Recupera tu acceso a Mercaremate**. El HTML conserva el logo oficial, el soporte y las variables originales de Auth. Para los siete avisos de seguridad, editar únicamente los que ya estén activos en el proyecto. Comparar las variables y la acción actual antes de sustituir el HTML, en particular si el panel usa `TokenHash` o un flujo OTP propio. Conservar el SMTP, las redirecciones, las variables de confirmación y los controles de seguridad. El cron y el presupuesto comercial no intervienen en Auth.

## Validación y despliegue

- Suite de aplicación **586/586**, incluidas 16 pruebas de correo, lint, compilación y generación SEO. Las pruebas de correo cubrieron enlaces, privacidad del HTML, autenticación de la llamada inmediata, respaldo desde el cron y errores simulados de Resend.
- Mailpit recibió **15 correos ficticios con Resend simulado** y el segundo despacho produjo **cero duplicados**. La prueba usó una cola simulada. El envío real y el despertar de PostgreSQL posterior al commit quedaron sin comprobar.
- La primera prueba de instalación SQL con rollback pasó con el trabajador desactivado. La comprobación SQL con resúmenes activos falló al resolver una variable de PL/pgSQL. El siguiente intento falló antes de aplicar su corrección y volvió a ejecutar la versión anterior. Se cambió la variable por un nombre inequívoco. La revisión automática rechazó repetir la regresión por el límite de dos intentos consecutivos. Quedan pendientes confirmar el camino activo de SQL, el commit y rollback reales del despertar y la concurrencia entre conexiones. La migración no está lista para aplicarse en producción.

**Antes de publicar**, completar la regresión local de la migración, de la cola y del despertar posterior al commit. El archivo [check-email-delivery-local.sql](../scripts/check-email-delivery-local.sql) se ejecuta después de la migración dentro de la misma transacción de prueba que termina con rollback. Verificar que el transporte simulado reciba el despertar solo tras commit y que un rollback nunca lo ejecute. Comprobar además el procesamiento concurrente con conexiones independientes y la captura de resúmenes a distintos horarios y con renovación antes del reclamo.

Tras autorización, guardar ajustes y definiciones vigentes, aplicar la migración, desplegar el frontend y el endpoint existentes y comprobar la preparación desde Super Admin. En Supabase Vault, configurar `mercaremate_email_worker_url` con `https://mercaremate.com/api/email-dispatch?wake=1` y `mercaremate_email_worker_token` con el mismo valor privado que usa el cron en Vercel. Configurar los secretos fuera del repositorio. Hasta entonces el cron conserva el procesamiento de la cola. Revisar la configuración de categorías y mantener Wompi apagado. Aplicar las plantillas Auth manualmente cuando se autorice. Si el despertar causa problemas, apagar el modo inmediato y conservar el cron. Mantener Auth independiente.

Producción, Git remoto y el transporte real quedaron intactos.
