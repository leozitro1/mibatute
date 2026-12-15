# Inventario de correos de Mercaremate

**Corte del inventario · 10 de diciembre de 2026.** Rama `main`. Se revisaron las plantillas preparadas, las rutas de aplicación y las migraciones. La columna «Uso» describe lo que puede activar Mercaremate según el repositorio. Los asuntos de Auth son los preparados para el panel, cuyo contenido instalado y ajustes actuales permanecen sin consultar. Los cuerpos reproducidos abajo son los del repositorio y los generados por su código, con variables de ejemplo simbólicas donde corresponde.

## Tabla general

### Autenticación y seguridad · Supabase Auth

Las 13 plantillas existen. Las primeras seis tienen asociación de asunto y archivo en `supabase/config.toml` local. Los siete avisos de seguridad se prepararon para carga manual y dependen de que el aviso individual esté habilitado en el panel alojado y funcione el transporte de Auth. Todas las plantillas ofrecen un enlace al inicio oficial y un enlace de ayuda a `info@mercaremate.com`. Los botones adicionales se indican en la tabla y su texto exacto figura en el HTML. Cero referencias a «MiBatute» en estos 13 HTML o asuntos preparados.

| Grupo / plantilla | Asunto preparado | Evento y destinatario | Uso de Mercaremate y dependencia del panel | Variables y acción adicional |
| --- | --- | --- | --- | --- |
| Auth · Confirm sign up | Confirma tu cuenta en Mercaremate | Alta con confirmación requerida o reenvío de confirmación → correo registrado | Registro y reenvío implementados. Confirmación habilitada localmente. Estado y asuntos alojados por comprobar | `.ConfirmationURL`, botón de confirmación |
| Auth · Reset password | Recupera tu acceso a Mercaremate | Solicitud de recuperación válida → correo de la cuenta | Recuperación de clientes y personal implementada. Depende de SMTP, plantilla y redirecciones permitidas | `.ConfirmationURL`, botón de recuperación |
| Auth · Change email address | Confirma tu nuevo correo de Mercaremate | Cambio de correo iniciado → correo nuevo y, con confirmación doble, también correo anterior | No se halló flujo de cambio de email en el frontend. Depende del modo de confirmación de Auth. Localmente se exige confirmación doble | `.NewEmail`, `.ConfirmationURL`, botón de confirmación |
| Auth · Invite user | Te invitaron a Mercaremate | Invitación desde administración de Auth/API → dirección invitada | Existe la plantilla. Sin uso de invitación por correo localizado en la aplicación. Depende del panel o de una integración de invitaciones | `.ConfirmationURL`, botón para aceptar |
| Auth · Magic link or OTP | Tu enlace de acceso a Mercaremate | Petición de acceso sin contraseña → dirección indicada que Auth autoriza | Existe la plantilla. Sin inicio por OTP/enlace mágico localizado. Depende del flujo habilitado y de si el asunto y HTML alojados usan enlace, OTP o ambos | `.ConfirmationURL`, `.Token`, botón de acceso y código |
| Seguridad Auth · Reauthentication | `{{ .Token }} es tu código de Mercaremate` | Solicitud de reautenticación para una acción sensible → correo de la cuenta | Sin llamada explícita a reautenticación localizada. El ajuste local de cambio seguro de contraseña está habilitado. Depende de políticas de Auth y del flujo que solicita el código | `.Token` en asunto y cuerpo. Sin botón de reautenticación propio |
| Seguridad Auth · Password changed | Se cambió tu contraseña de Mercaremate | Contraseña modificada correctamente → correo de la cuenta | Restablecimiento y cambio de contraseña de personal implementados. Aviso condicionado al interruptor individual de Auth | Sin variables propias |
| Seguridad Auth · Email address changed | Se cambió tu correo de Mercaremate | Cambio completado → dirección anterior de aviso | Sin flujo de cambio de email encontrado en frontend. Depende del interruptor individual | `.OldEmail`, `.Email` |
| Seguridad Auth · Phone number changed | Se cambió tu teléfono de Mercaremate | Cambio del teléfono de Auth confirmado → correo de la cuenta | Editar el teléfono de perfil no equivale a modificar el teléfono de Auth. Sin flujo Auth localizado. Depende del interruptor individual | `.OldPhone`, `.Phone` |
| Seguridad Auth · Sign-in method linked | Se vinculó un método de acceso a Mercaremate | Identidad de acceso enlazada → correo de la cuenta | Sin flujo explícito de enlace de identidades localizado. Depende del interruptor individual | `.Provider`, `.Email` |
| Seguridad Auth · Sign-in method removed | Se retiró un método de acceso a Mercaremate | Identidad de acceso desvinculada → correo de la cuenta | Sin flujo explícito de desvinculación localizado. Depende del interruptor individual | `.Provider`, `.Email` |
| Seguridad Auth · Verification method added | Se añadió un método de verificación en Mercaremate | Alta efectiva de factor MFA → correo de la cuenta | El panel del equipo da de alta TOTP y verifica el factor. El aviso depende del interruptor individual | `.FactorType` |
| Seguridad Auth · Verification method removed | Se retiró un método de verificación en Mercaremate | Retirada de factor MFA elegible para aviso → correo de la cuenta | Se localizó limpieza de TOTP **sin verificar** antes de volver a inscribir. No se comprobó que esa limpieza dispare el aviso ni un flujo de retirada voluntaria de un factor verificado. Depende del interruptor individual | `.FactorType` |

**Evidencia de uso.** El registro y la recuperación se comprobaron en la Etapa 11 contra Auth y Mailpit locales. Esa instancia todavía mostraba asuntos antiguos de MiBatute en su configuración activa, entre ellos el de recuperación. Esto no acredita qué asunto tiene hoy Auth alojado. Se distinguió la actualización de metadatos del avatar de un cambio de correo, teléfono o identidad. La confirmación de cuenta, los enlaces de recuperación solicitados y los avisos de seguridad usan el circuito de Auth y su configuración SMTP, fuera de la cola comercial. [Configuración local](supabase/config.toml) · [Catálogo de plantillas](supabase/email-templates/README.md) · [Registro](src/supabase/authService.js) · [Recuperación y reenvío](src/components/AuthModal.jsx) · [Personal y MFA](src/pages/StaffConsole.jsx)

### Comercio, administración, créditos y Wompi · Resend

**Reglas comunes para todas las filas.** Cada aviso comercial se encola tras el evento y requiere cuenta con correo confirmado, interruptor SQL general y categoría activa tanto al encolar como antes de despachar, además del trabajador habilitado y configurado. El correo se vuelve a consultar al reclamar el trabajo. El usuario final no dispone de una baja por tipo en este circuito. Dirección puede desactivar todos los avisos o categorías completas. La solicitud de compra y donación comparten `request`; los dos lados de la venta comparten `sale`. Cada CTA comercial va a `https://mercaremate.com/`, no a la ficha, al buzón o al historial directamente. Todos llevan también `mailto:info@mercaremate.com` y dirección de respuesta de soporte. Los tiempos, reintentos, estado en producción y deduplicación técnica global se detallan tras la tabla.

| Grupo / aviso y categoría | Asunto exacto · prefijado por «Mercaremate · » | Evento exacto y condiciones adicionales | Destinatario | Aviso interno simultáneo | Clave de evento y variables de contenido |
| --- | --- | --- | --- | --- | --- |
| Comercial · Publicación creada · `published` | Publicación creada | INSERT en `articulos`, venta o donación. No requiere transición posterior ni destaca por separado | Propietario | El INSERT no tiene campana propia en el trigger general de artículos. La UI confirma publicación | Base de artículo + `:published`. Título del artículo |
| Comercial · Solicitud de donación · `request` | Nueva solicitud de donación | INSERT en `postulaciones` con artículo localizable y propietario apto para correo | Donante | La postulación queda en la gestión interna de la donación y las señales de actividad. No confundir con el aviso al elegir beneficiario | Base de postulación. Título |
| Comercial · Solicitud de compra · `request` | Nueva solicitud de compra | INSERT con chat `pending` o transición de otro estado a `pending`, con artículo de venta | Vendedor | Sí, flujo `request_sale_purchase` y `purchase_notice(...,'pending',...)` | Base de chat. Título |
| Comercial · Cierre de venta · `sale` | Venta finalizada | UPDATE de venta a `entregado` desde cualquier estado distinto. No equivale a verificación de pago | Vendedor | La operación y su historial quedan actualizados. El aviso genérico de entrega se dirige a la contraparte, no a ambos por este trigger | Base de artículo + `:sale:seller`. Título |
| Comercial · Cierre de compra · `sale` | Compra finalizada | Misma transición de entrega, con `buyer_id` elegible | Comprador | Sí, aviso interno de entrega a la contraparte aplicable | Base de artículo + `:sale:buyer`. Título |
| Administración · Suspensión temporal · `suspension` | Suspension temporal de tu cuenta | INSERT de recibo privado con ese título exacto, emitido por `staff_action`. No abarca toda sanción ni cualquier actualización de usuario | Usuario sancionado | Sí, mensaje del equipo con motivo y recibo privado | Base de recibo. Fecha opcional de `ban_until` en hora de Bogotá |
| Administración · Revisión de publicación · `review` | Publicacion en revision | INSERT de recibo con ese título exacto. El cambio aislado a `en_revision` puede avisar internamente sin correo | Propietario | Sí, mensaje privado de moderación. El caso «Reporte en revision» usa otro título | Base de recibo. Sin título de artículo o motivo en el cuerpo comercial |
| Administración · Eliminación por moderación · `deleted` | Publicacion eliminada | INSERT de recibo con ese título exacto, al retirar mediante moderación | Propietario | Sí, mensaje privado con el motivo. Borrar una publicación propia no activa este correo por sí solo | Base de recibo. Sin variables de contenido |
| Administración · Cuenta verificada · `account_verified` | Tu cuenta fue verificada | INSERT aprobado o transición a `approved` en `account_verifications`. Actualizar una fila ya aprobada no vuelve a enviar | Titular verificado | Sí, mensaje privado y campana | `account-verified:<usuario>:<revisión>`. Sin variables de contenido |
| Créditos · Regalo o compensación · `credits_gift` | Recibiste créditos sin costo | INSERT positivo en `cupos_historial` con concepto exactamente `compensacion_administrativa`, `regalo` o `bonificacion` | Titular del saldo | Compensación tiene su propio recibo con motivo. Los otros abonos elegibles pueden producir aviso genérico de créditos | `credit-award:<movimiento>`. Cantidad y singular/plural |
| Wompi · Compra aprobada · `credits_purchase` | Compra de créditos confirmada | UPDATE de recarga a `approved` desde otro estado con `environment='prod'` y asiento `recarga_wompi` del mismo usuario, recarga y cantidad | Titular de la recarga | Sí, recibo privado «Recarga confirmada» con la lógica Wompi | `wompi:<recarga>`. Créditos, total, moneda y referencia |
| Wompi · Variante local Sandbox · `credits_purchase` | Compra de créditos confirmada | `record_wompi_inbox` encuentra recarga aprobada de prueba, asiento válido y paquete. Se requiere permitir créditos de prueba y activar expresamente el opt-in SQL de correo de prueba. Solo se encola al insertar por primera vez el recibo | Titular ficticio | Sí, recibo de prueba que identifica el valor simulado | Misma clave `wompi:<recarga>`. Créditos, importe simulado, moneda, saldo y referencia |

La clave «base» es `tabla:id:txid_current()`. Reduce duplicados de un mismo registro dentro de la transacción. Un evento nuevo en otra transacción puede encolarse de nuevo cuando cumple sus condiciones. Los ejemplos del frontend usan acentos en los tres títulos administrativos. Los asuntos efectivos pasan por el título exacto de los recibos SQL, que se reproduce arriba. El ingrediente dinámico se limita al detalle de cada evento; el motivo administrativo se lee dentro del buzón, salvo la fecha de suspensión que también se comunica por correo. [Triggers, controles y cola](supabase/migrations/2026-10-23-email-notifications.sql) · [Acciones de personal](supabase/migrations/2026-10-14-staff-console.sql) · [Verificación](supabase/migrations/2026-11-04-account-verification-notices.sql) · [Recibo Sandbox](supabase/migrations/2026-12-04-stage6b-receipts.sql) · [Cambio de marca](supabase/migrations/2026-12-20-mercaremate-activity-brand.sql)

**Estado verificable de producción.** La publicación del 28 de octubre documentó la configuración de envío de Vercel y la exigencia de autorización en el endpoint. Un diagnóstico de ese día encontró publicación habilitada y un pendiente; la nota posterior confirma el redespliegue, sin confirmar recepción. La publicación del 4 de noviembre documenta la instalación de la verificación con avisos y conservación de los controles previos. La migración de marca de la Etapa 11 actualizó `capture_market_email`, `capture_credit_email` y `staff_action`. El diagnóstico aportado en esa etapa verificó funciones y políticas, no los interruptores actuales, los registros de Resend ni el contenido del panel Auth. Por tanto, **no se puede certificar qué categorías concretas están enviando hoy**. Los defaults de repositorio son global apagado, ocho categorías apagadas y `account_verified` activada por defecto pero subordinada al global. Wompi real se mantuvo deshabilitado y sus cambios de Sandbox quedaron fuera del último despliegue. Su correo existe en código, sin constancia de activación o envío real. [Historial de producción](docs/correos-actividad-produccion.md) · [Publicación de verificación](docs/verificacion-cuenta-local.md) · [Informe de Etapa 11](docs/mercaremate-etapa-11.md)

**Marca histórica.** `notify_account_verification` aún dice «MiBatute» en su detalle de correo y en su aviso interno según el SQL versionado. Quedó fuera de la sustitución de diciembre. La vista previa presenta «Mercaremate». La clave idempotente de Resend mantiene un prefijo interno histórico. Existe además el fallback interno «Aviso de MiBatute» para un recibo sin título. El remitente visible depende de Vercel/Resend y el ejemplo histórico de documentación no demuestra su valor actual. Las filas de cola ya creadas tampoco se reescriben por cambiar la función que las genera.

## Consumo, despacho y duplicados

- **Programación configurada:** Vercel cron `*/15 * * * *` en `/api/email-dispatch`, 96 invocaciones nominales/día si el cron alojado funciona. Hasta **3 intentos de envío por ejecución** en el endpoint, tanto automático como manual. El valor por defecto de la función genérica es 10, pero el endpoint pasa 3. El tope por ventana móvil de 24 h cuenta intentos, incluso fallidos o inciertos: 50 por defecto, ajustable entre 1 y 80. El volumen real y la ejecución reciente del cron no se verificaron.
- **Latencia estimada:** de 0 a 15 min sin cola, más la llamada al proveedor. Con pendientes, presupuesto alcanzado o interrupciones, se demora más o vence. El modo manual requiere Superadmin, MFA y sesión vigente. «Comprobar configuración» es una acción separada que no reclama pendientes ni contacta Resend. La vista previa usa datos ficticios y el mismo renderizador.
- **Cola:** el trigger participa en la transacción de negocio. El trabajador de servidor reclama FIFO por fecha e ID, bajo bloqueo y `SKIP LOCKED`. Los RPC `email_claim` y `email_finish` están reservados al rol de servicio. Una reclamación reciente impide tomar otro trabajo; una interrumpida tras dos minutos pasa a `uncertain`. Los pendientes de más de 24 h, categorías deshabilitadas o sin destinatario confirmado pasan a `skipped`. Cambiar controles desde Dirección también puede descartar pendientes afectados.
- **Proveedor:** espera hasta 15 s por llamada y aplica 600 ms de separación tras un intento exitoso antes del siguiente. Aceptación con ID registra `sent`, que significa aceptado por el proveedor, no entregado en bandeja. Un 5xx, respuesta exitosa sin ID o excepción queda `uncertain`; otros errores HTTP quedan `failed`. El lote se interrumpe al primer error. Un 401, 403 o 429 desactiva el envío en SQL y descarta pendientes. **No hay reintento automático** ni reclamo de `failed`/ `uncertain`. Un error al finalizar puede dejar el aviso en `processing` hasta su clasificación posterior.
- **Duplicados:** índice único de `event_key`, inserción con conflicto ignorado, reclamo con estado y bloqueos, y clave idempotente estable por ID de cola en Resend. No equivale a una política de un correo por artículo: una solicitud genuinamente nueva, un nuevo movimiento de créditos o un nuevo recibo administrativo pueden encolarse por separado.
- **Consumo más probable:** nuevas publicaciones y solicitudes individuales de compra/donación. Una entrega de venta puede encolar dos correos; una cuenta puede recibir un correo de cambio de contraseña además de la recuperación si ambos tipos de Auth se disparan. Un cambio de email con doble confirmación puede usar ambas direcciones y luego generar el aviso de seguridad. Auth no usa el presupuesto SQL comercial. La cadencia se estimó a partir del cron, no de telemetría alojada.

[Configuración del cron](vercel.json) · [Endpoint](api/email-dispatch.js) · [Trabajador](server/emailNotifications.js) · [Controles de Dirección](src/staff/StaffEmailSettings.jsx) · [Vista previa](src/staff/StaffEmailPreview.jsx)

## Eventos sin correo comercial identificado

| Funcionalidad | Resultado observado en código |
| --- | --- |
| Mensajes ordinarios de chat y respuesta del equipo en soporte | Chat, conteo de no leídos, campana/buzón o señales Realtime según flujo. No hay disparador comercial por cada mensaje ni por contestación de soporte |
| Aceptar, rechazar, cancelar o vencer una solicitud de compra | Avisos internos de la solicitud mediante las proyecciones de compra. El correo comercial de solicitud corresponde a entrada en `pending`, no a cada decisión |
| Elegir o rechazar beneficiario, cancelar una reserva y acordar recogida | Avisos internos a la contraparte cuando el estado cumple las reglas. Sin correo comercial específico. La nueva postulación inicial sí puede enviarlo |
| Entrega de donación y bonificación de donación | Aviso interno de entrega y/o créditos. `bonificacion_donacion` no coincide con el concepto literal `bonificacion` del correo de regalos |
| Calificación, aprobación de publicación, rechazo de recarga pendiente histórica | Avisos internos según sus transiciones y disparadores. La recarga Wompi aprobada tiene su circuito separado |
| Rechazo, retirada o cambios ajenos a la aprobación de verificación de cuenta | El correo `account_verified` se limita a aprobación. Estado e historial administrativo no equivalen a un correo |
| Edición ordinaria, renovación, republicación sobre la misma fila, destacar, favoritos, búsqueda, filtros, consultas de ficha | Sin disparador de envío ni aviso a la contraparte para el cambio ordinario identificado. Hay confirmaciones/estado de interfaz según la acción. Una operación que cree una fila nueva o cambie a un estado expresamente contemplado se trata por el evento real |
| Créditos de bienvenida, débitos por publicar/renovar/desbloquear/destacar, reversión Wompi | Sin correo por ese movimiento. Los abonos positivos pueden tener campana según el concepto. Un recibo o mensaje administrativo separado mantiene sus propias reglas |
| Mensaje administrativo genérico, reporte y revisión de contenido reservado o entregado | Avisos internos según el caso. El correo administrativo exige uno de los tres títulos de recibo exactos, y «Reporte en revision» no es uno de ellos |

[Notificaciones de actividad](supabase/migrations/2026-10-08-activity-notifications.sql) · [Solicitudes y decisiones](supabase/migrations/2026-12-11-stage8f-purchase-requests.sql) · [Bonificación de donación](supabase/migrations/2026-12-03-stage6a-commercial.sql) · [Soporte](supabase/migrations/2026-10-19-support-inbox.sql)

## Contenido completo de las plantillas de Auth

Se reproduce el HTML versionado sin resolver enlaces de confirmación ni códigos. Los marcadores `{{ … }}` son variables de Auth.

### `confirm-signup.html`

```html
<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Confirma tu correo · Mercaremate</title>
  <style>@media screen and (max-width:600px){.email-shell{padding:12px 8px!important}.email-pad{padding:20px!important}}</style>
</head>
<body style="margin:0;padding:0;background:#F7F8FA;color:#20252A;font-family:Arial,Helvetica,sans-serif;-webkit-text-size-adjust:100%;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F7F8FA;">
    <tr><td class="email-shell" align="center" style="padding:28px 14px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border:1px solid #E5E7EB;border-radius:16px;">
        <tr><td class="email-pad" style="padding:22px 32px;border-bottom:1px solid #E5E7EB;">
          <table role="presentation" cellpadding="0" cellspacing="0"><tr>
            <td><img src="https://mercaremate.com/mercaremate-192.png" width="46" height="46" alt="" style="display:block;border:0;"></td>
            <td style="padding-left:12px;font-size:24px;line-height:30px;font-weight:700;color:#176B40;">Mercaremate</td>
          </tr></table>
        </td></tr>
        <tr><td class="email-pad" style="padding:28px 32px;">
          <h1 style="margin:0 0 12px;color:#123D2B;font-size:26px;line-height:32px;">Confirma tu correo</h1>
          <p style="margin:0;color:#374151;font-size:16px;line-height:25px;overflow-wrap:anywhere;">Gracias por registrarte en Mercaremate. Confirma tu dirección de correo para activar tu cuenta. Al confirmar una cuenta nueva se abonan los créditos de bienvenida que correspondan. Consulta el movimiento en Mis créditos.</p>
              <p style="margin:24px 0 0;"><a href="{{ .ConfirmationURL }}" style="display:block;background:#176B40;border:1px solid #176B40;border-radius:10px;padding:14px 18px;text-align:center;color:#ffffff;font-size:16px;line-height:24px;font-weight:700;text-decoration:none;">Confirmar mi cuenta</a></p>
              <p style="margin:14px 0 0;color:#4b5563;font-size:13px;line-height:20px;">Si el botón no funciona, copia este enlace en tu navegador:</p>
              <p style="margin:4px 0 0;color:#176B40;font-size:12px;line-height:19px;overflow-wrap:anywhere;word-break:break-all;">{{ .ConfirmationURL }}</p>
        </td></tr>
        <tr><td class="email-pad" style="padding:20px 32px;border-top:1px solid #E5E7EB;color:#4b5563;font-size:13px;line-height:21px;">
          <p style="margin:0 0 8px;">Si no creaste esta cuenta, puedes ignorar este correo.</p>
          <p style="margin:0;"><a href="https://mercaremate.com/" style="color:#176B40;">mercaremate.com</a> · Soporte: <a href="mailto:info@mercaremate.com" style="color:#176B40;">info@mercaremate.com</a></p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>
```

### `reset-password.html`

```html
<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Restablece tu contraseña · Mercaremate</title>
  <style>@media screen and (max-width:600px){.email-shell{padding:12px 8px!important}.email-pad{padding:20px!important}}</style>
</head>
<body style="margin:0;padding:0;background:#F7F8FA;color:#20252A;font-family:Arial,Helvetica,sans-serif;-webkit-text-size-adjust:100%;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F7F8FA;">
    <tr><td class="email-shell" align="center" style="padding:28px 14px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border:1px solid #E5E7EB;border-radius:16px;">
        <tr><td class="email-pad" style="padding:22px 32px;border-bottom:1px solid #E5E7EB;">
          <table role="presentation" cellpadding="0" cellspacing="0"><tr>
            <td><img src="https://mercaremate.com/mercaremate-192.png" width="46" height="46" alt="" style="display:block;border:0;"></td>
            <td style="padding-left:12px;font-size:24px;line-height:30px;font-weight:700;color:#176B40;">Mercaremate</td>
          </tr></table>
        </td></tr>
        <tr><td class="email-pad" style="padding:28px 32px;">
          <h1 style="margin:0 0 12px;color:#123D2B;font-size:26px;line-height:32px;">Restablece tu contraseña</h1>
          <p style="margin:0;color:#374151;font-size:16px;line-height:25px;overflow-wrap:anywhere;">Recibimos una solicitud para cambiar tu contraseña. Abre el enlace para elegir una nueva.</p>
              <p style="margin:24px 0 0;"><a href="{{ .ConfirmationURL }}" style="display:block;background:#176B40;border:1px solid #176B40;border-radius:10px;padding:14px 18px;text-align:center;color:#ffffff;font-size:16px;line-height:24px;font-weight:700;text-decoration:none;">Restablecer contraseña</a></p>
              <p style="margin:14px 0 0;color:#4b5563;font-size:13px;line-height:20px;">Si el botón no funciona, copia este enlace en tu navegador:</p>
              <p style="margin:4px 0 0;color:#176B40;font-size:12px;line-height:19px;overflow-wrap:anywhere;word-break:break-all;">{{ .ConfirmationURL }}</p>
        </td></tr>
        <tr><td class="email-pad" style="padding:20px 32px;border-top:1px solid #E5E7EB;color:#4b5563;font-size:13px;line-height:21px;">
          <p style="margin:0 0 8px;">Si no solicitaste este cambio, ignora el correo. Tu contraseña seguirá igual.</p>
          <p style="margin:0;"><a href="https://mercaremate.com/" style="color:#176B40;">mercaremate.com</a> · Soporte: <a href="mailto:info@mercaremate.com" style="color:#176B40;">info@mercaremate.com</a></p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>
```

### `change-email.html`

```html
<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Confirma el cambio de correo · Mercaremate</title>
  <style>@media screen and (max-width:600px){.email-shell{padding:12px 8px!important}.email-pad{padding:20px!important}}</style>
</head>
<body style="margin:0;padding:0;background:#F7F8FA;color:#20252A;font-family:Arial,Helvetica,sans-serif;-webkit-text-size-adjust:100%;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F7F8FA;">
    <tr><td class="email-shell" align="center" style="padding:28px 14px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border:1px solid #E5E7EB;border-radius:16px;">
        <tr><td class="email-pad" style="padding:22px 32px;border-bottom:1px solid #E5E7EB;">
          <table role="presentation" cellpadding="0" cellspacing="0"><tr>
            <td><img src="https://mercaremate.com/mercaremate-192.png" width="46" height="46" alt="" style="display:block;border:0;"></td>
            <td style="padding-left:12px;font-size:24px;line-height:30px;font-weight:700;color:#176B40;">Mercaremate</td>
          </tr></table>
        </td></tr>
        <tr><td class="email-pad" style="padding:28px 32px;">
          <h1 style="margin:0 0 12px;color:#123D2B;font-size:26px;line-height:32px;">Confirma el cambio de correo</h1>
          <p style="margin:0;color:#374151;font-size:16px;line-height:25px;overflow-wrap:anywhere;">Se solicitó cambiar el correo de tu cuenta a {{ .NewEmail }}. Confirma el cambio con el enlace correspondiente.</p>
              <p style="margin:24px 0 0;"><a href="{{ .ConfirmationURL }}" style="display:block;background:#176B40;border:1px solid #176B40;border-radius:10px;padding:14px 18px;text-align:center;color:#ffffff;font-size:16px;line-height:24px;font-weight:700;text-decoration:none;">Confirmar cambio de correo</a></p>
              <p style="margin:14px 0 0;color:#4b5563;font-size:13px;line-height:20px;">Si el botón no funciona, copia este enlace en tu navegador:</p>
              <p style="margin:4px 0 0;color:#176B40;font-size:12px;line-height:19px;overflow-wrap:anywhere;word-break:break-all;">{{ .ConfirmationURL }}</p>
        </td></tr>
        <tr><td class="email-pad" style="padding:20px 32px;border-top:1px solid #E5E7EB;color:#4b5563;font-size:13px;line-height:21px;">
          <p style="margin:0 0 8px;">Si no solicitaste el cambio, ignora este correo y contacta a soporte.</p>
          <p style="margin:0;"><a href="https://mercaremate.com/" style="color:#176B40;">mercaremate.com</a> · Soporte: <a href="mailto:info@mercaremate.com" style="color:#176B40;">info@mercaremate.com</a></p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>
```

### `invite-user.html`

```html
<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Acepta tu invitación · Mercaremate</title>
  <style>@media screen and (max-width:600px){.email-shell{padding:12px 8px!important}.email-pad{padding:20px!important}}</style>
</head>
<body style="margin:0;padding:0;background:#F7F8FA;color:#20252A;font-family:Arial,Helvetica,sans-serif;-webkit-text-size-adjust:100%;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F7F8FA;">
    <tr><td class="email-shell" align="center" style="padding:28px 14px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border:1px solid #E5E7EB;border-radius:16px;">
        <tr><td class="email-pad" style="padding:22px 32px;border-bottom:1px solid #E5E7EB;">
          <table role="presentation" cellpadding="0" cellspacing="0"><tr>
            <td><img src="https://mercaremate.com/mercaremate-192.png" width="46" height="46" alt="" style="display:block;border:0;"></td>
            <td style="padding-left:12px;font-size:24px;line-height:30px;font-weight:700;color:#176B40;">Mercaremate</td>
          </tr></table>
        </td></tr>
        <tr><td class="email-pad" style="padding:28px 32px;">
          <h1 style="margin:0 0 12px;color:#123D2B;font-size:26px;line-height:32px;">Acepta tu invitación</h1>
          <p style="margin:0;color:#374151;font-size:16px;line-height:25px;overflow-wrap:anywhere;">Recibiste una invitación para unirte a Mercaremate. Usa el enlace para aceptarla.</p>
              <p style="margin:24px 0 0;"><a href="{{ .ConfirmationURL }}" style="display:block;background:#176B40;border:1px solid #176B40;border-radius:10px;padding:14px 18px;text-align:center;color:#ffffff;font-size:16px;line-height:24px;font-weight:700;text-decoration:none;">Aceptar invitación</a></p>
              <p style="margin:14px 0 0;color:#4b5563;font-size:13px;line-height:20px;">Si el botón no funciona, copia este enlace en tu navegador:</p>
              <p style="margin:4px 0 0;color:#176B40;font-size:12px;line-height:19px;overflow-wrap:anywhere;word-break:break-all;">{{ .ConfirmationURL }}</p>
        </td></tr>
        <tr><td class="email-pad" style="padding:20px 32px;border-top:1px solid #E5E7EB;color:#4b5563;font-size:13px;line-height:21px;">
          <p style="margin:0 0 8px;">Si no esperabas esta invitación, puedes ignorar el correo.</p>
          <p style="margin:0;"><a href="https://mercaremate.com/" style="color:#176B40;">mercaremate.com</a> · Soporte: <a href="mailto:info@mercaremate.com" style="color:#176B40;">info@mercaremate.com</a></p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>
```

### `magic-link.html`

```html
<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Entra a Mercaremate · Mercaremate</title>
  <style>@media screen and (max-width:600px){.email-shell{padding:12px 8px!important}.email-pad{padding:20px!important}}</style>
</head>
<body style="margin:0;padding:0;background:#F7F8FA;color:#20252A;font-family:Arial,Helvetica,sans-serif;-webkit-text-size-adjust:100%;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F7F8FA;">
    <tr><td class="email-shell" align="center" style="padding:28px 14px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border:1px solid #E5E7EB;border-radius:16px;">
        <tr><td class="email-pad" style="padding:22px 32px;border-bottom:1px solid #E5E7EB;">
          <table role="presentation" cellpadding="0" cellspacing="0"><tr>
            <td><img src="https://mercaremate.com/mercaremate-192.png" width="46" height="46" alt="" style="display:block;border:0;"></td>
            <td style="padding-left:12px;font-size:24px;line-height:30px;font-weight:700;color:#176B40;">Mercaremate</td>
          </tr></table>
        </td></tr>
        <tr><td class="email-pad" style="padding:28px 32px;">
          <h1 style="margin:0 0 12px;color:#123D2B;font-size:26px;line-height:32px;">Entra a Mercaremate</h1>
          <p style="margin:0;color:#374151;font-size:16px;line-height:25px;overflow-wrap:anywhere;">Usa el enlace para iniciar sesión o ingresa el código en la pantalla donde lo solicitaste.</p>
              <p style="margin:24px 0 0;"><a href="{{ .ConfirmationURL }}" style="display:block;background:#176B40;border:1px solid #176B40;border-radius:10px;padding:14px 18px;text-align:center;color:#ffffff;font-size:16px;line-height:24px;font-weight:700;text-decoration:none;">Iniciar sesión</a></p>
              <p style="margin:14px 0 0;color:#4b5563;font-size:13px;line-height:20px;">Si el botón no funciona, copia este enlace en tu navegador:</p>
              <p style="margin:4px 0 0;color:#176B40;font-size:12px;line-height:19px;overflow-wrap:anywhere;word-break:break-all;">{{ .ConfirmationURL }}</p>
              <p style="margin:24px 0 0;color:#123D2B;font-size:14px;font-weight:700;text-align:center;">Código de verificación</p>
              <p style="margin:8px 0 0;padding:12px;background:#E8F3EC;border-radius:10px;text-align:center;color:#123D2B;font-size:24px;line-height:32px;font-weight:700;letter-spacing:3px;overflow-wrap:anywhere;">{{ .Token }}</p>
        </td></tr>
        <tr><td class="email-pad" style="padding:20px 32px;border-top:1px solid #E5E7EB;color:#4b5563;font-size:13px;line-height:21px;">
          <p style="margin:0 0 8px;">Si no solicitaste este acceso, puedes ignorar el correo.</p>
          <p style="margin:0;"><a href="https://mercaremate.com/" style="color:#176B40;">mercaremate.com</a> · Soporte: <a href="mailto:info@mercaremate.com" style="color:#176B40;">info@mercaremate.com</a></p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>
```

### `reauthentication.html`

```html
<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Verifica tu identidad · Mercaremate</title>
  <style>@media screen and (max-width:600px){.email-shell{padding:12px 8px!important}.email-pad{padding:20px!important}}</style>
</head>
<body style="margin:0;padding:0;background:#F7F8FA;color:#20252A;font-family:Arial,Helvetica,sans-serif;-webkit-text-size-adjust:100%;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F7F8FA;">
    <tr><td class="email-shell" align="center" style="padding:28px 14px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border:1px solid #E5E7EB;border-radius:16px;">
        <tr><td class="email-pad" style="padding:22px 32px;border-bottom:1px solid #E5E7EB;">
          <table role="presentation" cellpadding="0" cellspacing="0"><tr>
            <td><img src="https://mercaremate.com/mercaremate-192.png" width="46" height="46" alt="" style="display:block;border:0;"></td>
            <td style="padding-left:12px;font-size:24px;line-height:30px;font-weight:700;color:#176B40;">Mercaremate</td>
          </tr></table>
        </td></tr>
        <tr><td class="email-pad" style="padding:28px 32px;">
          <h1 style="margin:0 0 12px;color:#123D2B;font-size:26px;line-height:32px;">Verifica tu identidad</h1>
          <p style="margin:0;color:#374151;font-size:16px;line-height:25px;overflow-wrap:anywhere;">Ingresa este código en la pantalla donde se te solicitó la verificación.</p>
              <p style="margin:24px 0 0;color:#123D2B;font-size:14px;font-weight:700;text-align:center;">Código de verificación</p>
              <p style="margin:8px 0 0;padding:12px;background:#E8F3EC;border-radius:10px;text-align:center;color:#123D2B;font-size:24px;line-height:32px;font-weight:700;letter-spacing:3px;overflow-wrap:anywhere;">{{ .Token }}</p>
        </td></tr>
        <tr><td class="email-pad" style="padding:20px 32px;border-top:1px solid #E5E7EB;color:#4b5563;font-size:13px;line-height:21px;">
          <p style="margin:0 0 8px;">Nunca compartas este código. Si no lo solicitaste, ignora el correo.</p>
          <p style="margin:0;"><a href="https://mercaremate.com/" style="color:#176B40;">mercaremate.com</a> · Soporte: <a href="mailto:info@mercaremate.com" style="color:#176B40;">info@mercaremate.com</a></p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>
```

### `password-changed.html`

```html
<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Se cambió tu contraseña · Mercaremate</title>
  <style>@media screen and (max-width:600px){.email-shell{padding:12px 8px!important}.email-pad{padding:20px!important}}</style>
</head>
<body style="margin:0;padding:0;background:#F7F8FA;color:#20252A;font-family:Arial,Helvetica,sans-serif;-webkit-text-size-adjust:100%;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F7F8FA;">
    <tr><td class="email-shell" align="center" style="padding:28px 14px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border:1px solid #E5E7EB;border-radius:16px;">
        <tr><td class="email-pad" style="padding:22px 32px;border-bottom:1px solid #E5E7EB;">
          <table role="presentation" cellpadding="0" cellspacing="0"><tr>
            <td><img src="https://mercaremate.com/mercaremate-192.png" width="46" height="46" alt="" style="display:block;border:0;"></td>
            <td style="padding-left:12px;font-size:24px;line-height:30px;font-weight:700;color:#176B40;">Mercaremate</td>
          </tr></table>
        </td></tr>
        <tr><td class="email-pad" style="padding:28px 32px;">
          <h1 style="margin:0 0 12px;color:#123D2B;font-size:26px;line-height:32px;">Se cambió tu contraseña</h1>
          <p style="margin:0;color:#374151;font-size:16px;line-height:25px;overflow-wrap:anywhere;">La contraseña de tu cuenta de Mercaremate se cambió recientemente.</p>
        </td></tr>
        <tr><td class="email-pad" style="padding:20px 32px;border-top:1px solid #E5E7EB;color:#4b5563;font-size:13px;line-height:21px;">
          <p style="margin:0 0 8px;">Si no hiciste este cambio, restablece tu contraseña desde Mercaremate y contacta a soporte.</p>
          <p style="margin:0;"><a href="https://mercaremate.com/" style="color:#176B40;">mercaremate.com</a> · Soporte: <a href="mailto:info@mercaremate.com" style="color:#176B40;">info@mercaremate.com</a></p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>
```

### `email-changed.html`

```html
<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Se cambió tu correo · Mercaremate</title>
  <style>@media screen and (max-width:600px){.email-shell{padding:12px 8px!important}.email-pad{padding:20px!important}}</style>
</head>
<body style="margin:0;padding:0;background:#F7F8FA;color:#20252A;font-family:Arial,Helvetica,sans-serif;-webkit-text-size-adjust:100%;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F7F8FA;">
    <tr><td class="email-shell" align="center" style="padding:28px 14px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border:1px solid #E5E7EB;border-radius:16px;">
        <tr><td class="email-pad" style="padding:22px 32px;border-bottom:1px solid #E5E7EB;">
          <table role="presentation" cellpadding="0" cellspacing="0"><tr>
            <td><img src="https://mercaremate.com/mercaremate-192.png" width="46" height="46" alt="" style="display:block;border:0;"></td>
            <td style="padding-left:12px;font-size:24px;line-height:30px;font-weight:700;color:#176B40;">Mercaremate</td>
          </tr></table>
        </td></tr>
        <tr><td class="email-pad" style="padding:28px 32px;">
          <h1 style="margin:0 0 12px;color:#123D2B;font-size:26px;line-height:32px;">Se cambió tu correo</h1>
          <p style="margin:0;color:#374151;font-size:16px;line-height:25px;overflow-wrap:anywhere;">El correo de tu cuenta cambió de {{ .OldEmail }} a {{ .Email }}.</p>
        </td></tr>
        <tr><td class="email-pad" style="padding:20px 32px;border-top:1px solid #E5E7EB;color:#4b5563;font-size:13px;line-height:21px;">
          <p style="margin:0 0 8px;">Si no hiciste este cambio, contacta a soporte.</p>
          <p style="margin:0;"><a href="https://mercaremate.com/" style="color:#176B40;">mercaremate.com</a> · Soporte: <a href="mailto:info@mercaremate.com" style="color:#176B40;">info@mercaremate.com</a></p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>
```

### `phone-changed.html`

```html
<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Se cambió tu teléfono · Mercaremate</title>
  <style>@media screen and (max-width:600px){.email-shell{padding:12px 8px!important}.email-pad{padding:20px!important}}</style>
</head>
<body style="margin:0;padding:0;background:#F7F8FA;color:#20252A;font-family:Arial,Helvetica,sans-serif;-webkit-text-size-adjust:100%;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F7F8FA;">
    <tr><td class="email-shell" align="center" style="padding:28px 14px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border:1px solid #E5E7EB;border-radius:16px;">
        <tr><td class="email-pad" style="padding:22px 32px;border-bottom:1px solid #E5E7EB;">
          <table role="presentation" cellpadding="0" cellspacing="0"><tr>
            <td><img src="https://mercaremate.com/mercaremate-192.png" width="46" height="46" alt="" style="display:block;border:0;"></td>
            <td style="padding-left:12px;font-size:24px;line-height:30px;font-weight:700;color:#176B40;">Mercaremate</td>
          </tr></table>
        </td></tr>
        <tr><td class="email-pad" style="padding:28px 32px;">
          <h1 style="margin:0 0 12px;color:#123D2B;font-size:26px;line-height:32px;">Se cambió tu teléfono</h1>
          <p style="margin:0;color:#374151;font-size:16px;line-height:25px;overflow-wrap:anywhere;">El teléfono de tu cuenta cambió de {{ .OldPhone }} a {{ .Phone }}.</p>
        </td></tr>
        <tr><td class="email-pad" style="padding:20px 32px;border-top:1px solid #E5E7EB;color:#4b5563;font-size:13px;line-height:21px;">
          <p style="margin:0 0 8px;">Si no hiciste este cambio, contacta a soporte.</p>
          <p style="margin:0;"><a href="https://mercaremate.com/" style="color:#176B40;">mercaremate.com</a> · Soporte: <a href="mailto:info@mercaremate.com" style="color:#176B40;">info@mercaremate.com</a></p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>
```

### `identity-linked.html`

```html
<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Se vinculó un método de acceso · Mercaremate</title>
  <style>@media screen and (max-width:600px){.email-shell{padding:12px 8px!important}.email-pad{padding:20px!important}}</style>
</head>
<body style="margin:0;padding:0;background:#F7F8FA;color:#20252A;font-family:Arial,Helvetica,sans-serif;-webkit-text-size-adjust:100%;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F7F8FA;">
    <tr><td class="email-shell" align="center" style="padding:28px 14px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border:1px solid #E5E7EB;border-radius:16px;">
        <tr><td class="email-pad" style="padding:22px 32px;border-bottom:1px solid #E5E7EB;">
          <table role="presentation" cellpadding="0" cellspacing="0"><tr>
            <td><img src="https://mercaremate.com/mercaremate-192.png" width="46" height="46" alt="" style="display:block;border:0;"></td>
            <td style="padding-left:12px;font-size:24px;line-height:30px;font-weight:700;color:#176B40;">Mercaremate</td>
          </tr></table>
        </td></tr>
        <tr><td class="email-pad" style="padding:28px 32px;">
          <h1 style="margin:0 0 12px;color:#123D2B;font-size:26px;line-height:32px;">Se vinculó un método de acceso</h1>
          <p style="margin:0;color:#374151;font-size:16px;line-height:25px;overflow-wrap:anywhere;">Se vinculó {{ .Provider }} como método de acceso para la cuenta {{ .Email }}.</p>
        </td></tr>
        <tr><td class="email-pad" style="padding:20px 32px;border-top:1px solid #E5E7EB;color:#4b5563;font-size:13px;line-height:21px;">
          <p style="margin:0 0 8px;">Si no hiciste este cambio, contacta a soporte.</p>
          <p style="margin:0;"><a href="https://mercaremate.com/" style="color:#176B40;">mercaremate.com</a> · Soporte: <a href="mailto:info@mercaremate.com" style="color:#176B40;">info@mercaremate.com</a></p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>
```

### `identity-unlinked.html`

```html
<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Se retiró un método de acceso · Mercaremate</title>
  <style>@media screen and (max-width:600px){.email-shell{padding:12px 8px!important}.email-pad{padding:20px!important}}</style>
</head>
<body style="margin:0;padding:0;background:#F7F8FA;color:#20252A;font-family:Arial,Helvetica,sans-serif;-webkit-text-size-adjust:100%;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F7F8FA;">
    <tr><td class="email-shell" align="center" style="padding:28px 14px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border:1px solid #E5E7EB;border-radius:16px;">
        <tr><td class="email-pad" style="padding:22px 32px;border-bottom:1px solid #E5E7EB;">
          <table role="presentation" cellpadding="0" cellspacing="0"><tr>
            <td><img src="https://mercaremate.com/mercaremate-192.png" width="46" height="46" alt="" style="display:block;border:0;"></td>
            <td style="padding-left:12px;font-size:24px;line-height:30px;font-weight:700;color:#176B40;">Mercaremate</td>
          </tr></table>
        </td></tr>
        <tr><td class="email-pad" style="padding:28px 32px;">
          <h1 style="margin:0 0 12px;color:#123D2B;font-size:26px;line-height:32px;">Se retiró un método de acceso</h1>
          <p style="margin:0;color:#374151;font-size:16px;line-height:25px;overflow-wrap:anywhere;">Se retiró {{ .Provider }} como método de acceso para la cuenta {{ .Email }}.</p>
        </td></tr>
        <tr><td class="email-pad" style="padding:20px 32px;border-top:1px solid #E5E7EB;color:#4b5563;font-size:13px;line-height:21px;">
          <p style="margin:0 0 8px;">Si no hiciste este cambio, contacta a soporte.</p>
          <p style="margin:0;"><a href="https://mercaremate.com/" style="color:#176B40;">mercaremate.com</a> · Soporte: <a href="mailto:info@mercaremate.com" style="color:#176B40;">info@mercaremate.com</a></p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>
```

### `factor-enrolled.html`

```html
<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Se añadió un método de verificación · Mercaremate</title>
  <style>@media screen and (max-width:600px){.email-shell{padding:12px 8px!important}.email-pad{padding:20px!important}}</style>
</head>
<body style="margin:0;padding:0;background:#F7F8FA;color:#20252A;font-family:Arial,Helvetica,sans-serif;-webkit-text-size-adjust:100%;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F7F8FA;">
    <tr><td class="email-shell" align="center" style="padding:28px 14px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border:1px solid #E5E7EB;border-radius:16px;">
        <tr><td class="email-pad" style="padding:22px 32px;border-bottom:1px solid #E5E7EB;">
          <table role="presentation" cellpadding="0" cellspacing="0"><tr>
            <td><img src="https://mercaremate.com/mercaremate-192.png" width="46" height="46" alt="" style="display:block;border:0;"></td>
            <td style="padding-left:12px;font-size:24px;line-height:30px;font-weight:700;color:#176B40;">Mercaremate</td>
          </tr></table>
        </td></tr>
        <tr><td class="email-pad" style="padding:28px 32px;">
          <h1 style="margin:0 0 12px;color:#123D2B;font-size:26px;line-height:32px;">Se añadió un método de verificación</h1>
          <p style="margin:0;color:#374151;font-size:16px;line-height:25px;overflow-wrap:anywhere;">Se añadió el método de verificación {{ .FactorType }} a tu cuenta.</p>
        </td></tr>
        <tr><td class="email-pad" style="padding:20px 32px;border-top:1px solid #E5E7EB;color:#4b5563;font-size:13px;line-height:21px;">
          <p style="margin:0 0 8px;">Si no hiciste este cambio, contacta a soporte.</p>
          <p style="margin:0;"><a href="https://mercaremate.com/" style="color:#176B40;">mercaremate.com</a> · Soporte: <a href="mailto:info@mercaremate.com" style="color:#176B40;">info@mercaremate.com</a></p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>
```

### `factor-unenrolled.html`

```html
<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Se retiró un método de verificación · Mercaremate</title>
  <style>@media screen and (max-width:600px){.email-shell{padding:12px 8px!important}.email-pad{padding:20px!important}}</style>
</head>
<body style="margin:0;padding:0;background:#F7F8FA;color:#20252A;font-family:Arial,Helvetica,sans-serif;-webkit-text-size-adjust:100%;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F7F8FA;">
    <tr><td class="email-shell" align="center" style="padding:28px 14px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border:1px solid #E5E7EB;border-radius:16px;">
        <tr><td class="email-pad" style="padding:22px 32px;border-bottom:1px solid #E5E7EB;">
          <table role="presentation" cellpadding="0" cellspacing="0"><tr>
            <td><img src="https://mercaremate.com/mercaremate-192.png" width="46" height="46" alt="" style="display:block;border:0;"></td>
            <td style="padding-left:12px;font-size:24px;line-height:30px;font-weight:700;color:#176B40;">Mercaremate</td>
          </tr></table>
        </td></tr>
        <tr><td class="email-pad" style="padding:28px 32px;">
          <h1 style="margin:0 0 12px;color:#123D2B;font-size:26px;line-height:32px;">Se retiró un método de verificación</h1>
          <p style="margin:0;color:#374151;font-size:16px;line-height:25px;overflow-wrap:anywhere;">Se retiró el método de verificación {{ .FactorType }} de tu cuenta.</p>
        </td></tr>
        <tr><td class="email-pad" style="padding:20px 32px;border-top:1px solid #E5E7EB;color:#4b5563;font-size:13px;line-height:21px;">
          <p style="margin:0 0 8px;">Si no hiciste este cambio, contacta a soporte.</p>
          <p style="margin:0;"><a href="https://mercaremate.com/" style="color:#176B40;">mercaremate.com</a> · Soporte: <a href="mailto:info@mercaremate.com" style="color:#176B40;">info@mercaremate.com</a></p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>
```

## Contenido completo de los correos Resend

Ambas versiones se obtuvieron del renderizador del repositorio, sin transporte ni base de datos. Los marcadores dobles representan datos dinámicos, no valores reales. La fecha opcional se sustituye por ` hasta DD/MM/YYYY HH24:MI (hora de Colombia)`, con espacio inicial, o por una cadena vacía. El importe se produce a partir de centavos con dos decimales. En Sandbox, el cuerpo inicial distingue la prueba, pero el resto del diseño conserva el texto compartido de recarga comercial.

### Comercial · Publicación creada

**Asunto** `Mercaremate · Publicación creada`

**Texto completo**

```text
Publicación creada

Tu publicación «{{ título del artículo }}» se creó en Mercaremate. Consulta su estado en tu cuenta.

Revisa que las fotos, el estado del artículo y la ubicación sean correctos. Las personas interesadas podrán enviarte solicitudes desde Mercaremate. Revisa el inventario y el costo de cualquier cambio en Gestionar.

Consulta en Mercaremate el costo vigente en créditos para destacar este anuncio hasta su vencimiento. Destacar es opcional y no garantiza una venta ni solicitudes.

Ver mi publicación en Mercaremate: https://mercaremate.com/
Accede con tu cuenta y abre el apartado correspondiente.

Tu seguridad primero
Conversa por el chat interno. Comparte teléfono o dirección solo si lo decides y cuando sea necesario para acordar la entrega.

Mercaremate no comparte automáticamente tus datos de contacto con la contraparte. Tú decides qué compartir por el chat.

Aviso automático de actividad de Mercaremate. Si necesitas ayuda, responde a este correo o escribe a info@mercaremate.com.
```

<details>
<summary>HTML completo</summary>

```html
<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light"><title>Mercaremate · Publicación creada</title>
<style>@media screen and (max-width:600px){.email-pad{padding:24px 20px!important}.email-title{font-size:25px!important}.email-shell{padding:12px 8px!important}.email-cta{display:block!important;text-align:center!important}}</style></head>
<body style="margin:0;padding:0;background:#F7F8FA;color:#20252A;font-family:Arial,Helvetica,sans-serif;-webkit-text-size-adjust:100%">
<div style="display:none;font-size:1px;color:#F7F8FA;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all">Tu publicación «{{ título del artículo }}» se creó en Mercaremate. Consulta su estado en tu cuenta.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F7F8FA"><tr><td class="email-shell" align="center" style="padding:32px 16px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#ffffff;border:1px solid #E5E7EB;border-radius:20px;border-spacing:0">
<tr><td class="email-pad" style="padding:24px 36px;border-bottom:1px solid #E5E7EB">
<table role="presentation" cellpadding="0" cellspacing="0"><tr>
<td><img src="https://mercaremate.com/mercaremate-192.png" width="46" height="46" alt="" style="display:block;border:0"></td>
<td style="padding-left:12px;font-size:24px;line-height:30px;font-weight:700;color:#176B40">Mercaremate</td>
</tr></table></td></tr>
<tr><td class="email-pad" style="padding:32px 36px">
<p style="margin:0 0 12px;font-size:12px;line-height:18px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#176B40">Tu publicación</p>
<h1 class="email-title" style="margin:0 0 20px;font-size:30px;line-height:1.2;font-weight:700;color:#20252A">Publicación creada</h1>
<p style="margin:0 0 18px;font-size:16px;line-height:1.7;overflow-wrap:anywhere;word-break:break-word">Tu publicación «{{ título del artículo }}» se creó en Mercaremate. Consulta su estado en tu cuenta.</p>
<p style="margin:0 0 26px;font-size:15px;line-height:1.7;color:#4b5947">Revisa que las fotos, el estado del artículo y la ubicación sean correctos. Las personas interesadas podrán enviarte solicitudes desde Mercaremate. Revisa el inventario y el costo de cualquier cambio en Gestionar.</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f0f5ec;border:1px solid #dce7d3;border-radius:12px;margin-bottom:24px"><tr><td style="padding:18px 20px"><p style="margin:0 0 8px;font-size:15px;font-weight:700;color:#176B40">Dale más visibilidad a tu publicación</p><p style="margin:0;font-size:14px;line-height:1.7;color:#3e5237">Consulta en Mercaremate el costo vigente en créditos para destacar este anuncio hasta su vencimiento. Destacar es opcional y no garantiza una venta ni solicitudes.</p></td></tr></table>
<table role="presentation" cellpadding="0" cellspacing="0" width="100%"><tr><td><a class="email-cta" href="https://mercaremate.com/" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:15px 22px;background:#176B40;border:1px solid #176B40;border-radius:10px;color:#ffffff;font-size:15px;line-height:22px;font-weight:700;text-decoration:none">Ver mi publicación en Mercaremate</a></td></tr></table>
<p style="margin:12px 0 26px;font-size:12px;line-height:18px;color:#596653">Accede con tu cuenta y abre el apartado correspondiente.</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fff6ec;border:1px solid #eed9bd;border-radius:12px"><tr><td style="padding:18px 20px"><p style="margin:0 0 8px;font-size:14px;line-height:20px;font-weight:700;color:#744517">Tu seguridad primero</p><p style="margin:0;font-size:14px;line-height:1.7;color:#654c32">Conversa por el chat interno. Comparte teléfono o dirección solo si lo decides y cuando sea necesario para acordar la entrega.</p></td></tr></table>
<p style="margin:22px 0 0;font-size:13px;line-height:1.7;color:#596653">Mercaremate no comparte automáticamente tus datos de contacto con la contraparte. Tú decides qué compartir por el chat.</p>
</td></tr><tr><td class="email-pad" style="padding:22px 36px;border-top:1px solid #e5eadf;background:#fafbf8;border-radius:0 0 20px 20px"><p style="margin:0;font-size:12px;line-height:1.8;color:#596653">Aviso automático de actividad de Mercaremate. Si necesitas ayuda, responde a este correo o escribe a <a href="mailto:info@mercaremate.com" style="color:#176B40">info@mercaremate.com</a>.</p></td></tr>
</table></td></tr></table></body></html>
```

</details>

### Comercial · Nueva solicitud de donación

**Asunto** `Mercaremate · Nueva solicitud de donación`

**Texto completo**

```text
Nueva solicitud de donación

Hay una nueva postulación para «{{ título del artículo }}». Revísala en Mercaremate.

Revisa la solicitud en Mercaremate. Si es de compra, tienes hasta 36 horas para responder. El chat se abre cuando aceptas. Si es una postulación a una donación, sigue el proceso de selección de beneficiario.

Revisar la solicitud: https://mercaremate.com/
Accede con tu cuenta y abre el apartado correspondiente.

Tu seguridad primero
No pagues por liberar una solicitud. Desconfía de enlaces externos y de capturas de transferencias: verifica el dinero directamente en tu banco.

Mercaremate no comparte automáticamente tus datos de contacto con la contraparte. Tú decides qué compartir por el chat.

Aviso automático de actividad de Mercaremate. Si necesitas ayuda, responde a este correo o escribe a info@mercaremate.com.
```

<details>
<summary>HTML completo</summary>

```html
<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light"><title>Mercaremate · Nueva solicitud de donación</title>
<style>@media screen and (max-width:600px){.email-pad{padding:24px 20px!important}.email-title{font-size:25px!important}.email-shell{padding:12px 8px!important}.email-cta{display:block!important;text-align:center!important}}</style></head>
<body style="margin:0;padding:0;background:#F7F8FA;color:#20252A;font-family:Arial,Helvetica,sans-serif;-webkit-text-size-adjust:100%">
<div style="display:none;font-size:1px;color:#F7F8FA;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all">Hay una nueva postulación para «{{ título del artículo }}». Revísala en Mercaremate.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F7F8FA"><tr><td class="email-shell" align="center" style="padding:32px 16px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#ffffff;border:1px solid #E5E7EB;border-radius:20px;border-spacing:0">
<tr><td class="email-pad" style="padding:24px 36px;border-bottom:1px solid #E5E7EB">
<table role="presentation" cellpadding="0" cellspacing="0"><tr>
<td><img src="https://mercaremate.com/mercaremate-192.png" width="46" height="46" alt="" style="display:block;border:0"></td>
<td style="padding-left:12px;font-size:24px;line-height:30px;font-weight:700;color:#176B40">Mercaremate</td>
</tr></table></td></tr>
<tr><td class="email-pad" style="padding:32px 36px">
<p style="margin:0 0 12px;font-size:12px;line-height:18px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#176B40">Alguien está interesado</p>
<h1 class="email-title" style="margin:0 0 20px;font-size:30px;line-height:1.2;font-weight:700;color:#20252A">Nueva solicitud de donación</h1>
<p style="margin:0 0 18px;font-size:16px;line-height:1.7;overflow-wrap:anywhere;word-break:break-word">Hay una nueva postulación para «{{ título del artículo }}». Revísala en Mercaremate.</p>
<p style="margin:0 0 26px;font-size:15px;line-height:1.7;color:#4b5947">Revisa la solicitud en Mercaremate. Si es de compra, tienes hasta 36 horas para responder. El chat se abre cuando aceptas. Si es una postulación a una donación, sigue el proceso de selección de beneficiario.</p>

<table role="presentation" cellpadding="0" cellspacing="0" width="100%"><tr><td><a class="email-cta" href="https://mercaremate.com/" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:15px 22px;background:#176B40;border:1px solid #176B40;border-radius:10px;color:#ffffff;font-size:15px;line-height:22px;font-weight:700;text-decoration:none">Revisar la solicitud</a></td></tr></table>
<p style="margin:12px 0 26px;font-size:12px;line-height:18px;color:#596653">Accede con tu cuenta y abre el apartado correspondiente.</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fff6ec;border:1px solid #eed9bd;border-radius:12px"><tr><td style="padding:18px 20px"><p style="margin:0 0 8px;font-size:14px;line-height:20px;font-weight:700;color:#744517">Tu seguridad primero</p><p style="margin:0;font-size:14px;line-height:1.7;color:#654c32">No pagues por liberar una solicitud. Desconfía de enlaces externos y de capturas de transferencias: verifica el dinero directamente en tu banco.</p></td></tr></table>
<p style="margin:22px 0 0;font-size:13px;line-height:1.7;color:#596653">Mercaremate no comparte automáticamente tus datos de contacto con la contraparte. Tú decides qué compartir por el chat.</p>
</td></tr><tr><td class="email-pad" style="padding:22px 36px;border-top:1px solid #e5eadf;background:#fafbf8;border-radius:0 0 20px 20px"><p style="margin:0;font-size:12px;line-height:1.8;color:#596653">Aviso automático de actividad de Mercaremate. Si necesitas ayuda, responde a este correo o escribe a <a href="mailto:info@mercaremate.com" style="color:#176B40">info@mercaremate.com</a>.</p></td></tr>
</table></td></tr></table></body></html>
```

</details>

### Comercial · Nueva solicitud de compra

**Asunto** `Mercaremate · Nueva solicitud de compra`

**Texto completo**

```text
Nueva solicitud de compra

Hay una nueva solicitud para «{{ título del artículo }}». Revísala en Mercaremate.

Revisa la solicitud en Mercaremate. Si es de compra, tienes hasta 36 horas para responder. El chat se abre cuando aceptas. Si es una postulación a una donación, sigue el proceso de selección de beneficiario.

Revisar la solicitud: https://mercaremate.com/
Accede con tu cuenta y abre el apartado correspondiente.

Tu seguridad primero
No pagues por liberar una solicitud. Desconfía de enlaces externos y de capturas de transferencias: verifica el dinero directamente en tu banco.

Mercaremate no comparte automáticamente tus datos de contacto con la contraparte. Tú decides qué compartir por el chat.

Aviso automático de actividad de Mercaremate. Si necesitas ayuda, responde a este correo o escribe a info@mercaremate.com.
```

<details>
<summary>HTML completo</summary>

```html
<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light"><title>Mercaremate · Nueva solicitud de compra</title>
<style>@media screen and (max-width:600px){.email-pad{padding:24px 20px!important}.email-title{font-size:25px!important}.email-shell{padding:12px 8px!important}.email-cta{display:block!important;text-align:center!important}}</style></head>
<body style="margin:0;padding:0;background:#F7F8FA;color:#20252A;font-family:Arial,Helvetica,sans-serif;-webkit-text-size-adjust:100%">
<div style="display:none;font-size:1px;color:#F7F8FA;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all">Hay una nueva solicitud para «{{ título del artículo }}». Revísala en Mercaremate.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F7F8FA"><tr><td class="email-shell" align="center" style="padding:32px 16px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#ffffff;border:1px solid #E5E7EB;border-radius:20px;border-spacing:0">
<tr><td class="email-pad" style="padding:24px 36px;border-bottom:1px solid #E5E7EB">
<table role="presentation" cellpadding="0" cellspacing="0"><tr>
<td><img src="https://mercaremate.com/mercaremate-192.png" width="46" height="46" alt="" style="display:block;border:0"></td>
<td style="padding-left:12px;font-size:24px;line-height:30px;font-weight:700;color:#176B40">Mercaremate</td>
</tr></table></td></tr>
<tr><td class="email-pad" style="padding:32px 36px">
<p style="margin:0 0 12px;font-size:12px;line-height:18px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#176B40">Alguien está interesado</p>
<h1 class="email-title" style="margin:0 0 20px;font-size:30px;line-height:1.2;font-weight:700;color:#20252A">Nueva solicitud de compra</h1>
<p style="margin:0 0 18px;font-size:16px;line-height:1.7;overflow-wrap:anywhere;word-break:break-word">Hay una nueva solicitud para «{{ título del artículo }}». Revísala en Mercaremate.</p>
<p style="margin:0 0 26px;font-size:15px;line-height:1.7;color:#4b5947">Revisa la solicitud en Mercaremate. Si es de compra, tienes hasta 36 horas para responder. El chat se abre cuando aceptas. Si es una postulación a una donación, sigue el proceso de selección de beneficiario.</p>

<table role="presentation" cellpadding="0" cellspacing="0" width="100%"><tr><td><a class="email-cta" href="https://mercaremate.com/" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:15px 22px;background:#176B40;border:1px solid #176B40;border-radius:10px;color:#ffffff;font-size:15px;line-height:22px;font-weight:700;text-decoration:none">Revisar la solicitud</a></td></tr></table>
<p style="margin:12px 0 26px;font-size:12px;line-height:18px;color:#596653">Accede con tu cuenta y abre el apartado correspondiente.</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fff6ec;border:1px solid #eed9bd;border-radius:12px"><tr><td style="padding:18px 20px"><p style="margin:0 0 8px;font-size:14px;line-height:20px;font-weight:700;color:#744517">Tu seguridad primero</p><p style="margin:0;font-size:14px;line-height:1.7;color:#654c32">No pagues por liberar una solicitud. Desconfía de enlaces externos y de capturas de transferencias: verifica el dinero directamente en tu banco.</p></td></tr></table>
<p style="margin:22px 0 0;font-size:13px;line-height:1.7;color:#596653">Mercaremate no comparte automáticamente tus datos de contacto con la contraparte. Tú decides qué compartir por el chat.</p>
</td></tr><tr><td class="email-pad" style="padding:22px 36px;border-top:1px solid #e5eadf;background:#fafbf8;border-radius:0 0 20px 20px"><p style="margin:0;font-size:12px;line-height:1.8;color:#596653">Aviso automático de actividad de Mercaremate. Si necesitas ayuda, responde a este correo o escribe a <a href="mailto:info@mercaremate.com" style="color:#176B40">info@mercaremate.com</a>.</p></td></tr>
</table></td></tr></table></body></html>
```

</details>

### Comercial · Venta finalizada

**Asunto** `Mercaremate · Venta finalizada`

**Texto completo**

```text
Venta finalizada

La venta de «{{ título del artículo }}» se marcó como entregada. Este aviso no acredita un pago ni una entrega verificada por Mercaremate.

La operación se marcó como entregada en la plataforma. Mercaremate sirve de puente de comunicación; este aviso no certifica el pago, el estado del artículo ni la entrega.

Revisar mi operación: https://mercaremate.com/
Accede con tu cuenta y abre el apartado correspondiente.

Tu seguridad primero
Acuerden la entrega en un lugar seguro. Verifica el artículo y el pago por tus propios medios; no envíes anticipos si no tienes certeza de la operación.

Mercaremate no comparte automáticamente tus datos de contacto con la contraparte. Tú decides qué compartir por el chat.

Aviso automático de actividad de Mercaremate. Si necesitas ayuda, responde a este correo o escribe a info@mercaremate.com.
```

<details>
<summary>HTML completo</summary>

```html
<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light"><title>Mercaremate · Venta finalizada</title>
<style>@media screen and (max-width:600px){.email-pad{padding:24px 20px!important}.email-title{font-size:25px!important}.email-shell{padding:12px 8px!important}.email-cta{display:block!important;text-align:center!important}}</style></head>
<body style="margin:0;padding:0;background:#F7F8FA;color:#20252A;font-family:Arial,Helvetica,sans-serif;-webkit-text-size-adjust:100%">
<div style="display:none;font-size:1px;color:#F7F8FA;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all">La venta de «{{ título del artículo }}» se marcó como entregada. Este aviso no acredita un pago ni una entrega verificada por Mercaremate.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F7F8FA"><tr><td class="email-shell" align="center" style="padding:32px 16px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#ffffff;border:1px solid #E5E7EB;border-radius:20px;border-spacing:0">
<tr><td class="email-pad" style="padding:24px 36px;border-bottom:1px solid #E5E7EB">
<table role="presentation" cellpadding="0" cellspacing="0"><tr>
<td><img src="https://mercaremate.com/mercaremate-192.png" width="46" height="46" alt="" style="display:block;border:0"></td>
<td style="padding-left:12px;font-size:24px;line-height:30px;font-weight:700;color:#176B40">Mercaremate</td>
</tr></table></td></tr>
<tr><td class="email-pad" style="padding:32px 36px">
<p style="margin:0 0 12px;font-size:12px;line-height:18px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#176B40">Estado de tu operación</p>
<h1 class="email-title" style="margin:0 0 20px;font-size:30px;line-height:1.2;font-weight:700;color:#20252A">Venta finalizada</h1>
<p style="margin:0 0 18px;font-size:16px;line-height:1.7;overflow-wrap:anywhere;word-break:break-word">La venta de «{{ título del artículo }}» se marcó como entregada. Este aviso no acredita un pago ni una entrega verificada por Mercaremate.</p>
<p style="margin:0 0 26px;font-size:15px;line-height:1.7;color:#4b5947">La operación se marcó como entregada en la plataforma. Mercaremate sirve de puente de comunicación; este aviso no certifica el pago, el estado del artículo ni la entrega.</p>

<table role="presentation" cellpadding="0" cellspacing="0" width="100%"><tr><td><a class="email-cta" href="https://mercaremate.com/" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:15px 22px;background:#176B40;border:1px solid #176B40;border-radius:10px;color:#ffffff;font-size:15px;line-height:22px;font-weight:700;text-decoration:none">Revisar mi operación</a></td></tr></table>
<p style="margin:12px 0 26px;font-size:12px;line-height:18px;color:#596653">Accede con tu cuenta y abre el apartado correspondiente.</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fff6ec;border:1px solid #eed9bd;border-radius:12px"><tr><td style="padding:18px 20px"><p style="margin:0 0 8px;font-size:14px;line-height:20px;font-weight:700;color:#744517">Tu seguridad primero</p><p style="margin:0;font-size:14px;line-height:1.7;color:#654c32">Acuerden la entrega en un lugar seguro. Verifica el artículo y el pago por tus propios medios; no envíes anticipos si no tienes certeza de la operación.</p></td></tr></table>
<p style="margin:22px 0 0;font-size:13px;line-height:1.7;color:#596653">Mercaremate no comparte automáticamente tus datos de contacto con la contraparte. Tú decides qué compartir por el chat.</p>
</td></tr><tr><td class="email-pad" style="padding:22px 36px;border-top:1px solid #e5eadf;background:#fafbf8;border-radius:0 0 20px 20px"><p style="margin:0;font-size:12px;line-height:1.8;color:#596653">Aviso automático de actividad de Mercaremate. Si necesitas ayuda, responde a este correo o escribe a <a href="mailto:info@mercaremate.com" style="color:#176B40">info@mercaremate.com</a>.</p></td></tr>
</table></td></tr></table></body></html>
```

</details>

### Comercial · Compra finalizada

**Asunto** `Mercaremate · Compra finalizada`

**Texto completo**

```text
Compra finalizada

La compra de «{{ título del artículo }}» se marcó como entregada. Consulta el detalle en tu cuenta.

La operación se marcó como entregada en la plataforma. Mercaremate sirve de puente de comunicación; este aviso no certifica el pago, el estado del artículo ni la entrega.

Revisar mi operación: https://mercaremate.com/
Accede con tu cuenta y abre el apartado correspondiente.

Tu seguridad primero
Acuerden la entrega en un lugar seguro. Verifica el artículo y el pago por tus propios medios; no envíes anticipos si no tienes certeza de la operación.

Mercaremate no comparte automáticamente tus datos de contacto con la contraparte. Tú decides qué compartir por el chat.

Aviso automático de actividad de Mercaremate. Si necesitas ayuda, responde a este correo o escribe a info@mercaremate.com.
```

<details>
<summary>HTML completo</summary>

```html
<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light"><title>Mercaremate · Compra finalizada</title>
<style>@media screen and (max-width:600px){.email-pad{padding:24px 20px!important}.email-title{font-size:25px!important}.email-shell{padding:12px 8px!important}.email-cta{display:block!important;text-align:center!important}}</style></head>
<body style="margin:0;padding:0;background:#F7F8FA;color:#20252A;font-family:Arial,Helvetica,sans-serif;-webkit-text-size-adjust:100%">
<div style="display:none;font-size:1px;color:#F7F8FA;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all">La compra de «{{ título del artículo }}» se marcó como entregada. Consulta el detalle en tu cuenta.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F7F8FA"><tr><td class="email-shell" align="center" style="padding:32px 16px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#ffffff;border:1px solid #E5E7EB;border-radius:20px;border-spacing:0">
<tr><td class="email-pad" style="padding:24px 36px;border-bottom:1px solid #E5E7EB">
<table role="presentation" cellpadding="0" cellspacing="0"><tr>
<td><img src="https://mercaremate.com/mercaremate-192.png" width="46" height="46" alt="" style="display:block;border:0"></td>
<td style="padding-left:12px;font-size:24px;line-height:30px;font-weight:700;color:#176B40">Mercaremate</td>
</tr></table></td></tr>
<tr><td class="email-pad" style="padding:32px 36px">
<p style="margin:0 0 12px;font-size:12px;line-height:18px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#176B40">Estado de tu operación</p>
<h1 class="email-title" style="margin:0 0 20px;font-size:30px;line-height:1.2;font-weight:700;color:#20252A">Compra finalizada</h1>
<p style="margin:0 0 18px;font-size:16px;line-height:1.7;overflow-wrap:anywhere;word-break:break-word">La compra de «{{ título del artículo }}» se marcó como entregada. Consulta el detalle en tu cuenta.</p>
<p style="margin:0 0 26px;font-size:15px;line-height:1.7;color:#4b5947">La operación se marcó como entregada en la plataforma. Mercaremate sirve de puente de comunicación; este aviso no certifica el pago, el estado del artículo ni la entrega.</p>

<table role="presentation" cellpadding="0" cellspacing="0" width="100%"><tr><td><a class="email-cta" href="https://mercaremate.com/" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:15px 22px;background:#176B40;border:1px solid #176B40;border-radius:10px;color:#ffffff;font-size:15px;line-height:22px;font-weight:700;text-decoration:none">Revisar mi operación</a></td></tr></table>
<p style="margin:12px 0 26px;font-size:12px;line-height:18px;color:#596653">Accede con tu cuenta y abre el apartado correspondiente.</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fff6ec;border:1px solid #eed9bd;border-radius:12px"><tr><td style="padding:18px 20px"><p style="margin:0 0 8px;font-size:14px;line-height:20px;font-weight:700;color:#744517">Tu seguridad primero</p><p style="margin:0;font-size:14px;line-height:1.7;color:#654c32">Acuerden la entrega en un lugar seguro. Verifica el artículo y el pago por tus propios medios; no envíes anticipos si no tienes certeza de la operación.</p></td></tr></table>
<p style="margin:22px 0 0;font-size:13px;line-height:1.7;color:#596653">Mercaremate no comparte automáticamente tus datos de contacto con la contraparte. Tú decides qué compartir por el chat.</p>
</td></tr><tr><td class="email-pad" style="padding:22px 36px;border-top:1px solid #e5eadf;background:#fafbf8;border-radius:0 0 20px 20px"><p style="margin:0;font-size:12px;line-height:1.8;color:#596653">Aviso automático de actividad de Mercaremate. Si necesitas ayuda, responde a este correo o escribe a <a href="mailto:info@mercaremate.com" style="color:#176B40">info@mercaremate.com</a>.</p></td></tr>
</table></td></tr></table></body></html>
```

</details>

### Administración · Suspension temporal de tu cuenta

**Asunto** `Mercaremate · Suspension temporal de tu cuenta`

**Texto completo**

```text
Suspension temporal de tu cuenta

Tu cuenta tiene una suspensión temporal{{ fecha opcional }}. Consulta el motivo y las opciones de revisión en tu buzón de Mercaremate.

En tu buzón encontrarás el motivo, la duración y cómo solicitar una revisión si consideras que hay un error. No necesitas pagar para pedir esa revisión.

Consultar mi buzón: https://mercaremate.com/
Accede con tu cuenta y abre el apartado correspondiente.

Tu seguridad primero
Nadie necesita tu contraseña, códigos de verificación o dinero para revisar una sanción. Accede desde el sitio oficial de Mercaremate.

Mercaremate no comparte automáticamente tus datos de contacto con la contraparte. Tú decides qué compartir por el chat.

Aviso automático de actividad de Mercaremate. Si necesitas ayuda, responde a este correo o escribe a info@mercaremate.com.
```

<details>
<summary>HTML completo</summary>

```html
<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light"><title>Mercaremate · Suspension temporal de tu cuenta</title>
<style>@media screen and (max-width:600px){.email-pad{padding:24px 20px!important}.email-title{font-size:25px!important}.email-shell{padding:12px 8px!important}.email-cta{display:block!important;text-align:center!important}}</style></head>
<body style="margin:0;padding:0;background:#F7F8FA;color:#20252A;font-family:Arial,Helvetica,sans-serif;-webkit-text-size-adjust:100%">
<div style="display:none;font-size:1px;color:#F7F8FA;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all">Tu cuenta tiene una suspensión temporal{{ fecha opcional }}. Consulta el motivo y las opciones de revisión en tu buzón de Mercaremate.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F7F8FA"><tr><td class="email-shell" align="center" style="padding:32px 16px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#ffffff;border:1px solid #E5E7EB;border-radius:20px;border-spacing:0">
<tr><td class="email-pad" style="padding:24px 36px;border-bottom:1px solid #E5E7EB">
<table role="presentation" cellpadding="0" cellspacing="0"><tr>
<td><img src="https://mercaremate.com/mercaremate-192.png" width="46" height="46" alt="" style="display:block;border:0"></td>
<td style="padding-left:12px;font-size:24px;line-height:30px;font-weight:700;color:#176B40">Mercaremate</td>
</tr></table></td></tr>
<tr><td class="email-pad" style="padding:32px 36px">
<p style="margin:0 0 12px;font-size:12px;line-height:18px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#8a5428">Información sobre tu cuenta</p>
<h1 class="email-title" style="margin:0 0 20px;font-size:30px;line-height:1.2;font-weight:700;color:#20252A">Suspension temporal de tu cuenta</h1>
<p style="margin:0 0 18px;font-size:16px;line-height:1.7;overflow-wrap:anywhere;word-break:break-word">Tu cuenta tiene una suspensión temporal{{ fecha opcional }}. Consulta el motivo y las opciones de revisión en tu buzón de Mercaremate.</p>
<p style="margin:0 0 26px;font-size:15px;line-height:1.7;color:#4b5947">En tu buzón encontrarás el motivo, la duración y cómo solicitar una revisión si consideras que hay un error. No necesitas pagar para pedir esa revisión.</p>

<table role="presentation" cellpadding="0" cellspacing="0" width="100%"><tr><td><a class="email-cta" href="https://mercaremate.com/" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:15px 22px;background:#176B40;border:1px solid #176B40;border-radius:10px;color:#ffffff;font-size:15px;line-height:22px;font-weight:700;text-decoration:none">Consultar mi buzón</a></td></tr></table>
<p style="margin:12px 0 26px;font-size:12px;line-height:18px;color:#596653">Accede con tu cuenta y abre el apartado correspondiente.</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fff6ec;border:1px solid #eed9bd;border-radius:12px"><tr><td style="padding:18px 20px"><p style="margin:0 0 8px;font-size:14px;line-height:20px;font-weight:700;color:#744517">Tu seguridad primero</p><p style="margin:0;font-size:14px;line-height:1.7;color:#654c32">Nadie necesita tu contraseña, códigos de verificación o dinero para revisar una sanción. Accede desde el sitio oficial de Mercaremate.</p></td></tr></table>
<p style="margin:22px 0 0;font-size:13px;line-height:1.7;color:#596653">Mercaremate no comparte automáticamente tus datos de contacto con la contraparte. Tú decides qué compartir por el chat.</p>
</td></tr><tr><td class="email-pad" style="padding:22px 36px;border-top:1px solid #e5eadf;background:#fafbf8;border-radius:0 0 20px 20px"><p style="margin:0;font-size:12px;line-height:1.8;color:#596653">Aviso automático de actividad de Mercaremate. Si necesitas ayuda, responde a este correo o escribe a <a href="mailto:info@mercaremate.com" style="color:#176B40">info@mercaremate.com</a>.</p></td></tr>
</table></td></tr></table></body></html>
```

</details>

### Administración · Publicacion en revision

**Asunto** `Mercaremate · Publicacion en revision`

**Texto completo**

```text
Publicacion en revision

El equipo actualizó el estado de tu publicación. Consulta el motivo y el detalle en tu buzón de Mercaremate.

El aviso del equipo explica el motivo y los pasos a seguir. Estar en revisión no confirma un incumplimiento. Mientras se revisa, la publicación no recibe nuevas compras ni postulaciones.

Consultar el aviso en mi buzón: https://mercaremate.com/
Accede con tu cuenta y abre el apartado correspondiente.

Tu seguridad primero
Realiza cualquier aclaración desde Mercaremate. No envíes documentos, claves ni pagos a personas que prometan reactivar tu publicación por fuera de la plataforma.

Mercaremate no comparte automáticamente tus datos de contacto con la contraparte. Tú decides qué compartir por el chat.

Aviso automático de actividad de Mercaremate. Si necesitas ayuda, responde a este correo o escribe a info@mercaremate.com.
```

<details>
<summary>HTML completo</summary>

```html
<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light"><title>Mercaremate · Publicacion en revision</title>
<style>@media screen and (max-width:600px){.email-pad{padding:24px 20px!important}.email-title{font-size:25px!important}.email-shell{padding:12px 8px!important}.email-cta{display:block!important;text-align:center!important}}</style></head>
<body style="margin:0;padding:0;background:#F7F8FA;color:#20252A;font-family:Arial,Helvetica,sans-serif;-webkit-text-size-adjust:100%">
<div style="display:none;font-size:1px;color:#F7F8FA;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all">El equipo actualizó el estado de tu publicación. Consulta el motivo y el detalle en tu buzón de Mercaremate.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F7F8FA"><tr><td class="email-shell" align="center" style="padding:32px 16px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#ffffff;border:1px solid #E5E7EB;border-radius:20px;border-spacing:0">
<tr><td class="email-pad" style="padding:24px 36px;border-bottom:1px solid #E5E7EB">
<table role="presentation" cellpadding="0" cellspacing="0"><tr>
<td><img src="https://mercaremate.com/mercaremate-192.png" width="46" height="46" alt="" style="display:block;border:0"></td>
<td style="padding-left:12px;font-size:24px;line-height:30px;font-weight:700;color:#176B40">Mercaremate</td>
</tr></table></td></tr>
<tr><td class="email-pad" style="padding:32px 36px">
<p style="margin:0 0 12px;font-size:12px;line-height:18px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#8a5428">Revisión de tu publicación</p>
<h1 class="email-title" style="margin:0 0 20px;font-size:30px;line-height:1.2;font-weight:700;color:#20252A">Publicacion en revision</h1>
<p style="margin:0 0 18px;font-size:16px;line-height:1.7;overflow-wrap:anywhere;word-break:break-word">El equipo actualizó el estado de tu publicación. Consulta el motivo y el detalle en tu buzón de Mercaremate.</p>
<p style="margin:0 0 26px;font-size:15px;line-height:1.7;color:#4b5947">El aviso del equipo explica el motivo y los pasos a seguir. Estar en revisión no confirma un incumplimiento. Mientras se revisa, la publicación no recibe nuevas compras ni postulaciones.</p>

<table role="presentation" cellpadding="0" cellspacing="0" width="100%"><tr><td><a class="email-cta" href="https://mercaremate.com/" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:15px 22px;background:#176B40;border:1px solid #176B40;border-radius:10px;color:#ffffff;font-size:15px;line-height:22px;font-weight:700;text-decoration:none">Consultar el aviso en mi buzón</a></td></tr></table>
<p style="margin:12px 0 26px;font-size:12px;line-height:18px;color:#596653">Accede con tu cuenta y abre el apartado correspondiente.</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fff6ec;border:1px solid #eed9bd;border-radius:12px"><tr><td style="padding:18px 20px"><p style="margin:0 0 8px;font-size:14px;line-height:20px;font-weight:700;color:#744517">Tu seguridad primero</p><p style="margin:0;font-size:14px;line-height:1.7;color:#654c32">Realiza cualquier aclaración desde Mercaremate. No envíes documentos, claves ni pagos a personas que prometan reactivar tu publicación por fuera de la plataforma.</p></td></tr></table>
<p style="margin:22px 0 0;font-size:13px;line-height:1.7;color:#596653">Mercaremate no comparte automáticamente tus datos de contacto con la contraparte. Tú decides qué compartir por el chat.</p>
</td></tr><tr><td class="email-pad" style="padding:22px 36px;border-top:1px solid #e5eadf;background:#fafbf8;border-radius:0 0 20px 20px"><p style="margin:0;font-size:12px;line-height:1.8;color:#596653">Aviso automático de actividad de Mercaremate. Si necesitas ayuda, responde a este correo o escribe a <a href="mailto:info@mercaremate.com" style="color:#176B40">info@mercaremate.com</a>.</p></td></tr>
</table></td></tr></table></body></html>
```

</details>

### Administración · Publicacion eliminada

**Asunto** `Mercaremate · Publicacion eliminada`

**Texto completo**

```text
Publicacion eliminada

El equipo actualizó el estado de tu publicación. Consulta el motivo y el detalle en tu buzón de Mercaremate.

Consulta el motivo y el detalle en tu buzón. Si consideras que hubo un error, contacta al equipo desde Mercaremate para solicitar una revisión.

Consultar el motivo en mi buzón: https://mercaremate.com/
Accede con tu cuenta y abre el apartado correspondiente.

Tu seguridad primero
No pagues a terceros que prometan recuperar tu publicación. Mercaremate no te pedirá contraseñas ni códigos de verificación por correo.

Mercaremate no comparte automáticamente tus datos de contacto con la contraparte. Tú decides qué compartir por el chat.

Aviso automático de actividad de Mercaremate. Si necesitas ayuda, responde a este correo o escribe a info@mercaremate.com.
```

<details>
<summary>HTML completo</summary>

```html
<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light"><title>Mercaremate · Publicacion eliminada</title>
<style>@media screen and (max-width:600px){.email-pad{padding:24px 20px!important}.email-title{font-size:25px!important}.email-shell{padding:12px 8px!important}.email-cta{display:block!important;text-align:center!important}}</style></head>
<body style="margin:0;padding:0;background:#F7F8FA;color:#20252A;font-family:Arial,Helvetica,sans-serif;-webkit-text-size-adjust:100%">
<div style="display:none;font-size:1px;color:#F7F8FA;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all">El equipo actualizó el estado de tu publicación. Consulta el motivo y el detalle en tu buzón de Mercaremate.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F7F8FA"><tr><td class="email-shell" align="center" style="padding:32px 16px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#ffffff;border:1px solid #E5E7EB;border-radius:20px;border-spacing:0">
<tr><td class="email-pad" style="padding:24px 36px;border-bottom:1px solid #E5E7EB">
<table role="presentation" cellpadding="0" cellspacing="0"><tr>
<td><img src="https://mercaremate.com/mercaremate-192.png" width="46" height="46" alt="" style="display:block;border:0"></td>
<td style="padding-left:12px;font-size:24px;line-height:30px;font-weight:700;color:#176B40">Mercaremate</td>
</tr></table></td></tr>
<tr><td class="email-pad" style="padding:32px 36px">
<p style="margin:0 0 12px;font-size:12px;line-height:18px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#8a5428">Actualización de tu publicación</p>
<h1 class="email-title" style="margin:0 0 20px;font-size:30px;line-height:1.2;font-weight:700;color:#20252A">Publicacion eliminada</h1>
<p style="margin:0 0 18px;font-size:16px;line-height:1.7;overflow-wrap:anywhere;word-break:break-word">El equipo actualizó el estado de tu publicación. Consulta el motivo y el detalle en tu buzón de Mercaremate.</p>
<p style="margin:0 0 26px;font-size:15px;line-height:1.7;color:#4b5947">Consulta el motivo y el detalle en tu buzón. Si consideras que hubo un error, contacta al equipo desde Mercaremate para solicitar una revisión.</p>

<table role="presentation" cellpadding="0" cellspacing="0" width="100%"><tr><td><a class="email-cta" href="https://mercaremate.com/" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:15px 22px;background:#176B40;border:1px solid #176B40;border-radius:10px;color:#ffffff;font-size:15px;line-height:22px;font-weight:700;text-decoration:none">Consultar el motivo en mi buzón</a></td></tr></table>
<p style="margin:12px 0 26px;font-size:12px;line-height:18px;color:#596653">Accede con tu cuenta y abre el apartado correspondiente.</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fff6ec;border:1px solid #eed9bd;border-radius:12px"><tr><td style="padding:18px 20px"><p style="margin:0 0 8px;font-size:14px;line-height:20px;font-weight:700;color:#744517">Tu seguridad primero</p><p style="margin:0;font-size:14px;line-height:1.7;color:#654c32">No pagues a terceros que prometan recuperar tu publicación. Mercaremate no te pedirá contraseñas ni códigos de verificación por correo.</p></td></tr></table>
<p style="margin:22px 0 0;font-size:13px;line-height:1.7;color:#596653">Mercaremate no comparte automáticamente tus datos de contacto con la contraparte. Tú decides qué compartir por el chat.</p>
</td></tr><tr><td class="email-pad" style="padding:22px 36px;border-top:1px solid #e5eadf;background:#fafbf8;border-radius:0 0 20px 20px"><p style="margin:0;font-size:12px;line-height:1.8;color:#596653">Aviso automático de actividad de Mercaremate. Si necesitas ayuda, responde a este correo o escribe a <a href="mailto:info@mercaremate.com" style="color:#176B40">info@mercaremate.com</a>.</p></td></tr>
</table></td></tr></table></body></html>
```

</details>

### Administración · Tu cuenta fue verificada

**Asunto** `Mercaremate · Tu cuenta fue verificada`

**Texto completo**

```text
Tu cuenta fue verificada

El equipo de MiBatute aprobó la revisión manual de tu cuenta. Tu perfil y tus artículos ya pueden mostrar la insignia de cuenta verificada.

Ya puedes ver la insignia de cuenta verificada en tu perfil y junto a tus artículos. También encontrarás este aviso en las notificaciones y en tu buzón. La aprobación corresponde a una revisión manual de Mercaremate y no garantiza las operaciones entre usuarios.

Ver mi cuenta en Mercaremate: https://mercaremate.com/
Accede con tu cuenta y abre el apartado correspondiente.

Tu seguridad primero
Mercaremate no te pedirá contraseñas, códigos del autenticador ni pagos para conservar esta insignia. No compartas tu cédula por el chat.

Mercaremate no comparte automáticamente tus datos de contacto con la contraparte. Tú decides qué compartir por el chat.

Aviso automático de actividad de Mercaremate. Si necesitas ayuda, responde a este correo o escribe a info@mercaremate.com.
```

<details>
<summary>HTML completo</summary>

```html
<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light"><title>Mercaremate · Tu cuenta fue verificada</title>
<style>@media screen and (max-width:600px){.email-pad{padding:24px 20px!important}.email-title{font-size:25px!important}.email-shell{padding:12px 8px!important}.email-cta{display:block!important;text-align:center!important}}</style></head>
<body style="margin:0;padding:0;background:#F7F8FA;color:#20252A;font-family:Arial,Helvetica,sans-serif;-webkit-text-size-adjust:100%">
<div style="display:none;font-size:1px;color:#F7F8FA;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all">El equipo de MiBatute aprobó la revisión manual de tu cuenta. Tu perfil y tus artículos ya pueden mostrar la insignia de cuenta verificada.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F7F8FA"><tr><td class="email-shell" align="center" style="padding:32px 16px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#ffffff;border:1px solid #E5E7EB;border-radius:20px;border-spacing:0">
<tr><td class="email-pad" style="padding:24px 36px;border-bottom:1px solid #E5E7EB">
<table role="presentation" cellpadding="0" cellspacing="0"><tr>
<td><img src="https://mercaremate.com/mercaremate-192.png" width="46" height="46" alt="" style="display:block;border:0"></td>
<td style="padding-left:12px;font-size:24px;line-height:30px;font-weight:700;color:#176B40">Mercaremate</td>
</tr></table></td></tr>
<tr><td class="email-pad" style="padding:32px 36px">
<p style="margin:0 0 12px;font-size:12px;line-height:18px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#176B40">Verificación de tu cuenta</p>
<h1 class="email-title" style="margin:0 0 20px;font-size:30px;line-height:1.2;font-weight:700;color:#20252A">Tu cuenta fue verificada</h1>
<p style="margin:0 0 18px;font-size:16px;line-height:1.7;overflow-wrap:anywhere;word-break:break-word">El equipo de MiBatute aprobó la revisión manual de tu cuenta. Tu perfil y tus artículos ya pueden mostrar la insignia de cuenta verificada.</p>
<p style="margin:0 0 26px;font-size:15px;line-height:1.7;color:#4b5947">Ya puedes ver la insignia de cuenta verificada en tu perfil y junto a tus artículos. También encontrarás este aviso en las notificaciones y en tu buzón. La aprobación corresponde a una revisión manual de Mercaremate y no garantiza las operaciones entre usuarios.</p>

<table role="presentation" cellpadding="0" cellspacing="0" width="100%"><tr><td><a class="email-cta" href="https://mercaremate.com/" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:15px 22px;background:#176B40;border:1px solid #176B40;border-radius:10px;color:#ffffff;font-size:15px;line-height:22px;font-weight:700;text-decoration:none">Ver mi cuenta en Mercaremate</a></td></tr></table>
<p style="margin:12px 0 26px;font-size:12px;line-height:18px;color:#596653">Accede con tu cuenta y abre el apartado correspondiente.</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fff6ec;border:1px solid #eed9bd;border-radius:12px"><tr><td style="padding:18px 20px"><p style="margin:0 0 8px;font-size:14px;line-height:20px;font-weight:700;color:#744517">Tu seguridad primero</p><p style="margin:0;font-size:14px;line-height:1.7;color:#654c32">Mercaremate no te pedirá contraseñas, códigos del autenticador ni pagos para conservar esta insignia. No compartas tu cédula por el chat.</p></td></tr></table>
<p style="margin:22px 0 0;font-size:13px;line-height:1.7;color:#596653">Mercaremate no comparte automáticamente tus datos de contacto con la contraparte. Tú decides qué compartir por el chat.</p>
</td></tr><tr><td class="email-pad" style="padding:22px 36px;border-top:1px solid #e5eadf;background:#fafbf8;border-radius:0 0 20px 20px"><p style="margin:0;font-size:12px;line-height:1.8;color:#596653">Aviso automático de actividad de Mercaremate. Si necesitas ayuda, responde a este correo o escribe a <a href="mailto:info@mercaremate.com" style="color:#176B40">info@mercaremate.com</a>.</p></td></tr>
</table></td></tr></table></body></html>
```

</details>

### Créditos · Recibiste créditos sin costo

**Asunto** `Mercaremate · Recibiste créditos sin costo`

**Texto completo**

```text
Recibiste créditos sin costo

Mercaremate te otorgó {{ cantidad }} {{ crédito o créditos }} de regalo o compensación, sin costo para ti. Consulta el movimiento y el motivo en tu cuenta.

Puedes usarlos para publicar ventas adicionales, renovar ciclos pagados, desbloquear inventario o destacar una publicación, según las reglas de cada función. Consulta el movimiento y su motivo en tu cuenta. No es una compra ni genera un cobro.

Ver mis créditos: https://mercaremate.com/
Accede con tu cuenta y abre el apartado correspondiente.

Tu seguridad primero
No debes pagar, transferir dinero ni compartir claves para recibir estos créditos. Comprueba siempre tu saldo entrando directamente a Mercaremate.

Mercaremate no comparte automáticamente tus datos de contacto con la contraparte. Tú decides qué compartir por el chat.

Aviso automático de actividad de Mercaremate. Si necesitas ayuda, responde a este correo o escribe a info@mercaremate.com.
```

<details>
<summary>HTML completo</summary>

```html
<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light"><title>Mercaremate · Recibiste créditos sin costo</title>
<style>@media screen and (max-width:600px){.email-pad{padding:24px 20px!important}.email-title{font-size:25px!important}.email-shell{padding:12px 8px!important}.email-cta{display:block!important;text-align:center!important}}</style></head>
<body style="margin:0;padding:0;background:#F7F8FA;color:#20252A;font-family:Arial,Helvetica,sans-serif;-webkit-text-size-adjust:100%">
<div style="display:none;font-size:1px;color:#F7F8FA;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all">Mercaremate te otorgó {{ cantidad }} {{ crédito o créditos }} de regalo o compensación, sin costo para ti. Consulta el movimiento y el motivo en tu cuenta.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F7F8FA"><tr><td class="email-shell" align="center" style="padding:32px 16px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#ffffff;border:1px solid #E5E7EB;border-radius:20px;border-spacing:0">
<tr><td class="email-pad" style="padding:24px 36px;border-bottom:1px solid #E5E7EB">
<table role="presentation" cellpadding="0" cellspacing="0"><tr>
<td><img src="https://mercaremate.com/mercaremate-192.png" width="46" height="46" alt="" style="display:block;border:0"></td>
<td style="padding-left:12px;font-size:24px;line-height:30px;font-weight:700;color:#176B40">Mercaremate</td>
</tr></table></td></tr>
<tr><td class="email-pad" style="padding:32px 36px">
<p style="margin:0 0 12px;font-size:12px;line-height:18px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#176B40">Créditos sin costo para ti</p>
<h1 class="email-title" style="margin:0 0 20px;font-size:30px;line-height:1.2;font-weight:700;color:#20252A">Recibiste créditos sin costo</h1>
<p style="margin:0 0 18px;font-size:16px;line-height:1.7;overflow-wrap:anywhere;word-break:break-word">Mercaremate te otorgó {{ cantidad }} {{ crédito o créditos }} de regalo o compensación, sin costo para ti. Consulta el movimiento y el motivo en tu cuenta.</p>
<p style="margin:0 0 26px;font-size:15px;line-height:1.7;color:#4b5947">Puedes usarlos para publicar ventas adicionales, renovar ciclos pagados, desbloquear inventario o destacar una publicación, según las reglas de cada función. Consulta el movimiento y su motivo en tu cuenta. No es una compra ni genera un cobro.</p>

<table role="presentation" cellpadding="0" cellspacing="0" width="100%"><tr><td><a class="email-cta" href="https://mercaremate.com/" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:15px 22px;background:#176B40;border:1px solid #176B40;border-radius:10px;color:#ffffff;font-size:15px;line-height:22px;font-weight:700;text-decoration:none">Ver mis créditos</a></td></tr></table>
<p style="margin:12px 0 26px;font-size:12px;line-height:18px;color:#596653">Accede con tu cuenta y abre el apartado correspondiente.</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fff6ec;border:1px solid #eed9bd;border-radius:12px"><tr><td style="padding:18px 20px"><p style="margin:0 0 8px;font-size:14px;line-height:20px;font-weight:700;color:#744517">Tu seguridad primero</p><p style="margin:0;font-size:14px;line-height:1.7;color:#654c32">No debes pagar, transferir dinero ni compartir claves para recibir estos créditos. Comprueba siempre tu saldo entrando directamente a Mercaremate.</p></td></tr></table>
<p style="margin:22px 0 0;font-size:13px;line-height:1.7;color:#596653">Mercaremate no comparte automáticamente tus datos de contacto con la contraparte. Tú decides qué compartir por el chat.</p>
</td></tr><tr><td class="email-pad" style="padding:22px 36px;border-top:1px solid #e5eadf;background:#fafbf8;border-radius:0 0 20px 20px"><p style="margin:0;font-size:12px;line-height:1.8;color:#596653">Aviso automático de actividad de Mercaremate. Si necesitas ayuda, responde a este correo o escribe a <a href="mailto:info@mercaremate.com" style="color:#176B40">info@mercaremate.com</a>.</p></td></tr>
</table></td></tr></table></body></html>
```

</details>

### Wompi real desactivado · Compra de créditos confirmada

**Asunto** `Mercaremate · Compra de créditos confirmada`

**Texto completo**

```text
Compra de créditos confirmada

Se abonaron {{ cantidad }} {{ crédito o créditos }} a tu cuenta. Total pagado: {{ importe }} {{ moneda }}. Referencia: {{ referencia }}. Revisa tu saldo y el movimiento en Mercaremate.

Gracias por recargar y ayudarnos a mantener Mercaremate funcionando. Los créditos de esta compra ya fueron abonados. Puedes utilizarlos para publicar ventas adicionales, renovar ciclos pagados, desbloquear inventario, destacar o realizar postulaciones adicionales, según las reglas de cada función. Los créditos comprados no vencen. Consulta el detalle en tu perfil → Recargar créditos → Últimas 5 recargas. Al pagar mediante Wompi, el comercio puede aparecer como MITRIAPP. Este pago corresponde a tu recarga de créditos de Mercaremate.

Consultar mis créditos: https://mercaremate.com/
Accede con tu cuenta y abre el apartado correspondiente.

Tu seguridad primero
No vuelvas a pagar para intentar corregir un saldo. Si notas una diferencia, conserva la referencia y consulta al equipo desde tu cuenta; nunca compartas datos de tarjeta ni códigos de verificación.

Mercaremate no comparte automáticamente tus datos de contacto con la contraparte. Tú decides qué compartir por el chat.

Aviso automático de actividad de Mercaremate. Si necesitas ayuda, responde a este correo o escribe a info@mercaremate.com.
```

<details>
<summary>HTML completo</summary>

```html
<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light"><title>Mercaremate · Compra de créditos confirmada</title>
<style>@media screen and (max-width:600px){.email-pad{padding:24px 20px!important}.email-title{font-size:25px!important}.email-shell{padding:12px 8px!important}.email-cta{display:block!important;text-align:center!important}}</style></head>
<body style="margin:0;padding:0;background:#F7F8FA;color:#20252A;font-family:Arial,Helvetica,sans-serif;-webkit-text-size-adjust:100%">
<div style="display:none;font-size:1px;color:#F7F8FA;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all">Se abonaron {{ cantidad }} {{ crédito o créditos }} a tu cuenta. Total pagado: {{ importe }} {{ moneda }}. Referencia: {{ referencia }}. Revisa tu saldo y el movimiento en Mercaremate.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F7F8FA"><tr><td class="email-shell" align="center" style="padding:32px 16px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#ffffff;border:1px solid #E5E7EB;border-radius:20px;border-spacing:0">
<tr><td class="email-pad" style="padding:24px 36px;border-bottom:1px solid #E5E7EB">
<table role="presentation" cellpadding="0" cellspacing="0"><tr>
<td><img src="https://mercaremate.com/mercaremate-192.png" width="46" height="46" alt="" style="display:block;border:0"></td>
<td style="padding-left:12px;font-size:24px;line-height:30px;font-weight:700;color:#176B40">Mercaremate</td>
</tr></table></td></tr>
<tr><td class="email-pad" style="padding:32px 36px">
<p style="margin:0 0 12px;font-size:12px;line-height:18px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#176B40">Recarga confirmada</p>
<h1 class="email-title" style="margin:0 0 20px;font-size:30px;line-height:1.2;font-weight:700;color:#20252A">Compra de créditos confirmada</h1>
<p style="margin:0 0 18px;font-size:16px;line-height:1.7;overflow-wrap:anywhere;word-break:break-word">Se abonaron {{ cantidad }} {{ crédito o créditos }} a tu cuenta. Total pagado: {{ importe }} {{ moneda }}. Referencia: {{ referencia }}. Revisa tu saldo y el movimiento en Mercaremate.</p>
<p style="margin:0 0 26px;font-size:15px;line-height:1.7;color:#4b5947">Gracias por recargar y ayudarnos a mantener Mercaremate funcionando. Los créditos de esta compra ya fueron abonados. Puedes utilizarlos para publicar ventas adicionales, renovar ciclos pagados, desbloquear inventario, destacar o realizar postulaciones adicionales, según las reglas de cada función. Los créditos comprados no vencen. Consulta el detalle en tu perfil → Recargar créditos → Últimas 5 recargas. Al pagar mediante Wompi, el comercio puede aparecer como MITRIAPP. Este pago corresponde a tu recarga de créditos de Mercaremate.</p>

<table role="presentation" cellpadding="0" cellspacing="0" width="100%"><tr><td><a class="email-cta" href="https://mercaremate.com/" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:15px 22px;background:#176B40;border:1px solid #176B40;border-radius:10px;color:#ffffff;font-size:15px;line-height:22px;font-weight:700;text-decoration:none">Consultar mis créditos</a></td></tr></table>
<p style="margin:12px 0 26px;font-size:12px;line-height:18px;color:#596653">Accede con tu cuenta y abre el apartado correspondiente.</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fff6ec;border:1px solid #eed9bd;border-radius:12px"><tr><td style="padding:18px 20px"><p style="margin:0 0 8px;font-size:14px;line-height:20px;font-weight:700;color:#744517">Tu seguridad primero</p><p style="margin:0;font-size:14px;line-height:1.7;color:#654c32">No vuelvas a pagar para intentar corregir un saldo. Si notas una diferencia, conserva la referencia y consulta al equipo desde tu cuenta; nunca compartas datos de tarjeta ni códigos de verificación.</p></td></tr></table>
<p style="margin:22px 0 0;font-size:13px;line-height:1.7;color:#596653">Mercaremate no comparte automáticamente tus datos de contacto con la contraparte. Tú decides qué compartir por el chat.</p>
</td></tr><tr><td class="email-pad" style="padding:22px 36px;border-top:1px solid #e5eadf;background:#fafbf8;border-radius:0 0 20px 20px"><p style="margin:0;font-size:12px;line-height:1.8;color:#596653">Aviso automático de actividad de Mercaremate. Si necesitas ayuda, responde a este correo o escribe a <a href="mailto:info@mercaremate.com" style="color:#176B40">info@mercaremate.com</a>.</p></td></tr>
</table></td></tr></table></body></html>
```

</details>

### Wompi Sandbox local · Compra de créditos confirmada

**Asunto** `Mercaremate · Compra de créditos confirmada`

**Texto completo**

```text
Compra de créditos confirmada

Prueba Sandbox, sin dinero real. Se abonaron {{ cantidad }} {{ crédito o créditos }} a tu cuenta. Valor simulado: {{ importe }} {{ moneda }}. Nuevo saldo: {{ saldo }} créditos. Referencia: {{ referencia }}. Consulta el historial en tu perfil.

Gracias por recargar y ayudarnos a mantener Mercaremate funcionando. Los créditos de esta compra ya fueron abonados. Puedes utilizarlos para publicar ventas adicionales, renovar ciclos pagados, desbloquear inventario, destacar o realizar postulaciones adicionales, según las reglas de cada función. Los créditos comprados no vencen. Consulta el detalle en tu perfil → Recargar créditos → Últimas 5 recargas. Al pagar mediante Wompi, el comercio puede aparecer como MITRIAPP. Este pago corresponde a tu recarga de créditos de Mercaremate.

Consultar mis créditos: https://mercaremate.com/
Accede con tu cuenta y abre el apartado correspondiente.

Tu seguridad primero
No vuelvas a pagar para intentar corregir un saldo. Si notas una diferencia, conserva la referencia y consulta al equipo desde tu cuenta; nunca compartas datos de tarjeta ni códigos de verificación.

Mercaremate no comparte automáticamente tus datos de contacto con la contraparte. Tú decides qué compartir por el chat.

Aviso automático de actividad de Mercaremate. Si necesitas ayuda, responde a este correo o escribe a info@mercaremate.com.
```

<details>
<summary>HTML completo</summary>

```html
<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light"><title>Mercaremate · Compra de créditos confirmada</title>
<style>@media screen and (max-width:600px){.email-pad{padding:24px 20px!important}.email-title{font-size:25px!important}.email-shell{padding:12px 8px!important}.email-cta{display:block!important;text-align:center!important}}</style></head>
<body style="margin:0;padding:0;background:#F7F8FA;color:#20252A;font-family:Arial,Helvetica,sans-serif;-webkit-text-size-adjust:100%">
<div style="display:none;font-size:1px;color:#F7F8FA;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all">Prueba Sandbox, sin dinero real. Se abonaron {{ cantidad }} {{ crédito o créditos }} a tu cuenta. Valor simulado: {{ importe }} {{ moneda }}. Nuevo saldo: {{ saldo }} créditos. Referencia: {{ referencia }}. Consulta el historial en tu perfil.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F7F8FA"><tr><td class="email-shell" align="center" style="padding:32px 16px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#ffffff;border:1px solid #E5E7EB;border-radius:20px;border-spacing:0">
<tr><td class="email-pad" style="padding:24px 36px;border-bottom:1px solid #E5E7EB">
<table role="presentation" cellpadding="0" cellspacing="0"><tr>
<td><img src="https://mercaremate.com/mercaremate-192.png" width="46" height="46" alt="" style="display:block;border:0"></td>
<td style="padding-left:12px;font-size:24px;line-height:30px;font-weight:700;color:#176B40">Mercaremate</td>
</tr></table></td></tr>
<tr><td class="email-pad" style="padding:32px 36px">
<p style="margin:0 0 12px;font-size:12px;line-height:18px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#176B40">Recarga confirmada</p>
<h1 class="email-title" style="margin:0 0 20px;font-size:30px;line-height:1.2;font-weight:700;color:#20252A">Compra de créditos confirmada</h1>
<p style="margin:0 0 18px;font-size:16px;line-height:1.7;overflow-wrap:anywhere;word-break:break-word">Prueba Sandbox, sin dinero real. Se abonaron {{ cantidad }} {{ crédito o créditos }} a tu cuenta. Valor simulado: {{ importe }} {{ moneda }}. Nuevo saldo: {{ saldo }} créditos. Referencia: {{ referencia }}. Consulta el historial en tu perfil.</p>
<p style="margin:0 0 26px;font-size:15px;line-height:1.7;color:#4b5947">Gracias por recargar y ayudarnos a mantener Mercaremate funcionando. Los créditos de esta compra ya fueron abonados. Puedes utilizarlos para publicar ventas adicionales, renovar ciclos pagados, desbloquear inventario, destacar o realizar postulaciones adicionales, según las reglas de cada función. Los créditos comprados no vencen. Consulta el detalle en tu perfil → Recargar créditos → Últimas 5 recargas. Al pagar mediante Wompi, el comercio puede aparecer como MITRIAPP. Este pago corresponde a tu recarga de créditos de Mercaremate.</p>

<table role="presentation" cellpadding="0" cellspacing="0" width="100%"><tr><td><a class="email-cta" href="https://mercaremate.com/" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:15px 22px;background:#176B40;border:1px solid #176B40;border-radius:10px;color:#ffffff;font-size:15px;line-height:22px;font-weight:700;text-decoration:none">Consultar mis créditos</a></td></tr></table>
<p style="margin:12px 0 26px;font-size:12px;line-height:18px;color:#596653">Accede con tu cuenta y abre el apartado correspondiente.</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fff6ec;border:1px solid #eed9bd;border-radius:12px"><tr><td style="padding:18px 20px"><p style="margin:0 0 8px;font-size:14px;line-height:20px;font-weight:700;color:#744517">Tu seguridad primero</p><p style="margin:0;font-size:14px;line-height:1.7;color:#654c32">No vuelvas a pagar para intentar corregir un saldo. Si notas una diferencia, conserva la referencia y consulta al equipo desde tu cuenta; nunca compartas datos de tarjeta ni códigos de verificación.</p></td></tr></table>
<p style="margin:22px 0 0;font-size:13px;line-height:1.7;color:#596653">Mercaremate no comparte automáticamente tus datos de contacto con la contraparte. Tú decides qué compartir por el chat.</p>
</td></tr><tr><td class="email-pad" style="padding:22px 36px;border-top:1px solid #e5eadf;background:#fafbf8;border-radius:0 0 20px 20px"><p style="margin:0;font-size:12px;line-height:1.8;color:#596653">Aviso automático de actividad de Mercaremate. Si necesitas ayuda, responde a este correo o escribe a <a href="mailto:info@mercaremate.com" style="color:#176B40">info@mercaremate.com</a>.</p></td></tr>
</table></td></tr></table></body></html>
```

</details>
