# Mercaremate · Etapa 13A · Programa de referidos

**Estado** Implementación y pruebas en el checkout habitual de `main`. La migración deja el programa desactivado. La activación en producción requiere autorización expresa.

## Reglas e interfaz

La configuración inicial permite generar seis invitaciones por cuenta y ganar un crédito por cada registro nuevo elegible que confirme su correo, hasta seis créditos acumulados durante la vida de la cuenta. Los cupos son históricos y se comparten entre registros pendientes y completados. No se reinician por período. Se puede volver a compartir un enlace disponible sin generar otro. El referido conserva sus dos créditos de bienvenida vigentes y recibe los demás beneficios habituales. Participan cuentas con correo confirmado y activas. No se requieren compras, publicaciones, contactos, ventas ni referidos indirectos.

En escritorio, **Mi Mercaremate → Mi cuenta → Invita y gana** muestra cupos, pendientes, registros confirmados, créditos ganados, progreso, historial y condiciones. En móvil la misma sección se encuentra dentro de **Más → Mi cuenta**. El historial solo muestra fecha, estado y la opción de compartir si el enlace está disponible. El botón de compartir utiliza el menú del dispositivo, que puede incluir WhatsApp, Telegram o correo. Se ofrece copia de enlace. El programa no habilita ningún canal de contacto comercial.

El visitante recibe una bienvenida discreta si el servidor confirma que la invitación está disponible. Puede seguir navegando y abrir el registro cuando quiera. El enlace usa un fragmento `/#invitacion=<UUID>`, que se lee, se retira de la barra de direcciones y se conserva en la sesión de esa pestaña. El fragmento no constituye una ruta HTTP indexable. Se conservan las URL canónicas y el SEO de la portada. Un enlace rechazado permite el registro normal. El navegador solo envía el código como dato de entrada del registro.

## Persistencia, consistencia y privilegios

La migración `supabase/migrations/2026-12-23-stage13a-referrals.sql` amplía `market_commercial_settings` y agrega `referral_invitations`. Cada fila contiene un UUID aleatorio, referente, invitado atribuido cuando aplica, posición histórica, identificador de reintento, fechas, abono y estado. La migración incremental `2026-12-24-stage13a-referral-reservation.sql` calcula el vencimiento a partir del inicio de la atribución y conserva la fila y el código originales. La tabla tiene RLS y carece de permisos directos para usuarios de aplicación. La proyección comercial anterior conserva sus campos. Los índices respaldan la búsqueda por enlace, invitado, referente y ordinal, reintentos y unicidad de cada movimiento de abono o reversión.

| Operación | Acceso |
|---|---|
| `referral_link_available` | Anónimo o autenticado. Devuelve solo un booleano para un UUID. |
| `my_referrals` y `create_referral_invitation` | Sesión autenticada. Usan `auth.uid()` y la segunda operación exige cuenta elegible. El cliente no puede elegir el propietario ni el premio. |
| `capture_referral_signup` y `confirm_referral_signup` | Triggers de Auth. Sin permisos de ejecución para los roles de aplicación. |
| `staff_referral_overview` y `staff_set_referral_config` | Super Admin, permiso `team`, sesión vigente y MFA conforme al control existente. |
| `staff_reverse_referral` | Super Admin con MFA reciente y motivo documentado. La operación se reserva a administración y requiere saldo suficiente. |

El trigger de alta corre después de los controles actuales. Comprueba el token y la aceptación persistida del registro y mantiene la primera atribución. El trigger de confirmación lee esa relación guardada, sin usar de nuevo los metadatos que puede editar el usuario. El saldo, el movimiento **Recompensa por referido**, la invitación y el aviso interno se escriben en la misma transacción. La confirmación relee reglas y elegibilidad. El bloqueo por referente serializa premios y generación, mientras la fila bloqueada y sus restricciones evitan atribuciones y abonos duplicados. Si ocurre un error inesperado al abonar, la transacción se revierte y la operación puede reintentarse sin duplicar el crédito.

Se conserva `cupos` como fuente del saldo y `cupos_historial` como historial. El perfil actualiza su saldo con la proyección de referidos cuando entra a la sección. El aviso usa el sistema de actividad existente con el texto de recompensa, sin correo ni aviso genérico duplicado. El trigger de bienvenida y las categorías, plantillas y cron de Resend siguen vigentes.

## Administración y prevención de abusos

**Super Admin → Configuración → Configuración comercial → Programa de referidos** permite habilitar o pausar el programa, ajustar invitaciones por cuenta, créditos por registro y máximo acumulado. Se validan enteros positivos, límites técnicos y que el premio quepa en el máximo. Los cambios quedan en `staff_audit`. Al abrir la sección se cargan invitaciones generadas, pendientes y completadas, registros atribuidos, créditos emitidos y revertidos, usuarios participantes, quienes alcanzaron el máximo, conversión y recompensas bloqueadas. La conversión divide invitaciones recompensadas entre generadas. Los agregados históricos de invitaciones conservan el estado tras supresión. El recuento de participantes usa referentes que aún tienen cuenta.

- **Reserva de 72 horas.** La primera alta elegible reserva ese enlace durante 72 horas exactas desde la atribución. Al llegar al vencimiento, el historial vuelve a mostrar **Volver a compartir** al entrar a la sección o pulsar **Actualizar invitaciones**. Otra alta elegible puede tomar la reserva del mismo enlace desde ese momento. La atribución vencida conserva el registro y los créditos habituales de bienvenida. Una cuenta preexistente queda fuera de la atribución. La confirmación y el reemplazo se resuelven bajo bloqueo de la fila, con el reloj del servidor después de adquirir el bloqueo. Si una confirmación llega al límite o después, deja el enlace disponible. Si la nueva alta ya reemplazó la reserva, la confirmación anterior no encuentra una atribución propia. Solo una confirmación vigente puede generar el abono.
- **Cambios de reglas.** Se aplican los límites vigentes al confirmar. Si se reduce el máximo de invitaciones, se respeta el orden en el que se crearon. Reducir los créditos puede impedir nuevos abonos. El saldo y el acumulado previo se conservan.
- **Pausa y suspensión.** La pausa detiene generación, atribuciones y premios. Una confirmación ocurrida durante la pausa o con una cuenta suspendida queda bloqueada. Las atribuciones todavía sin confirmar pueden seguir por el flujo habitual al reactivar el programa durante su plazo original de 72 horas, según elegibilidad. No hay abonos retroactivos.
- **Supresión.** La referencia de la cuenta eliminada se desvincula. Si el invitado se elimina antes de confirmar, su enlace vuelve a estar disponible según las reglas vigentes. Un enlace ya recompensado sigue consumido. Eliminar al referente invalida sus invitaciones y el eventual premio.
- **Fraude.** Se aplican los controles existentes de Auth, Turnstile y sanciones de correo. Se comprueba que el invitado sea distinto del referente. Compartir red o dispositivo no bloquea la participación. Una cuenta eliminada sin sanción vigente puede volver a registrarse sin que el sistema pueda vincularla de forma fiable. El programa no agrega huellas de dispositivo ni conserva correos para rastrear supresiones.
- **Reversión.** Una reversión autorizada requiere prueba y motivo. Deja un débito único y una entrada de auditoría, preserva el registro original y no libera el cupo histórico. Si falta saldo, queda para revisión manual. Los créditos legítimos se conservan.

## Consumo y privacidad

Se consulta la disponibilidad solamente tras recibir un enlace. El usuario carga su historial al entrar a la sección y la administración carga sus agregados al abrirlos o actualizarlos. El resto del flujo se ejecuta en Supabase durante el registro o la confirmación, con una búsqueda indexada cuando la cuenta no trae atribución. La vigencia se comprueba al leer disponibilidad, al atribuir y al confirmar. La lectura del historial deriva el estado sin escribir ni programar tareas. El programa usa la infraestructura y los avisos existentes. La medición de costos de la Etapa 12 conserva su alcance.

## Condiciones jurídicas pendientes

El texto de la interfaz explica participación, cupos, requisitos, fraude, créditos promocionales sin valor en efectivo, pendientes, pausa y modificaciones. Antes de publicar, revisar la incorporación del programa y la reversión por fraude a los **Términos**, y el uso del token, las referencias internas, la finalidad, el plazo de retención y el tratamiento de la supresión en la **Política de privacidad**. Confirmar también si hace falta una aceptación específica del programa, cómo comunicar cambios y el procedimiento de reclamación. La revisión jurídica profesional queda pendiente. Las aceptaciones, publicaciones jurídicas vigentes y políticas de registro se preservan.

## Validación local

**Resultado del seguimiento** Pasaron las dos pruebas de enlaces, el verificador SQL concurrente, el registro referido y tradicional mediante GoTrue y Mailpit locales, lint y compilación. La reserva se probó adelantando su vencimiento solo en datos temporales y comprobando la frontera exacta de 72 horas. La confirmación tardía conservó los dos créditos de bienvenida y no produjo premio. Dos altas simultáneas disputaron la reserva vencida y solo una recibió la atribución. Al confirmar, cada enlace reutilizado generó un movimiento y un aviso. Las 592 pruebas de la primera implementación se conservan como antecedente.

- `node --test tests/referral-link.test.js` comprueba el fragmento, la portada canónica y que los fragmentos de Auth se preserven.
- `node scripts/check-stage13a-referrals-local.mjs` ejecuta `scripts/check-stage13a-referrals-local.sql` y abre conexiones PostgreSQL concurrentes en el contenedor local. Usa cuentas temporales, restaura la configuración al cerrar y valida la generación de seis enlaces, el séptimo intento, reintentos, dos registros para un enlace, confirmaciones simultáneas, máximo reducido, bienvenida, historial, privacidad, permisos, supresión, suspensión, pausa y auditoría. Comprueba la frontera exacta de 72 horas, el mismo código y cupo tras el vencimiento, los créditos de bienvenida de la cuenta tardía y el resultado de una confirmación antigua mientras dos nuevas altas disputan el enlace.
- Con `node --env-file=.env.development.local scripts/check-stage13a-referrals-local.mjs --auth`, el verificador también ejerce el alta HTTP y el enlace de confirmación del SMTP local. Limpia sus cuentas y mensajes temporales.
- Se revisa la superficie defensiva del cambio con permisos SQL, restricción de roles, ausencia de un RPC público de abono, uso de la aceptación existente y serialización de escrituras. El alcance es exclusivamente referidos.
- El layout usa los componentes y reglas adaptables del perfil. La verificación de escritorio y móvil se limita a estructura, CSS y compilación, conforme a la instrucción de validar por terminal.

## Archivos

- Migraciones `supabase/migrations/2026-12-23-stage13a-referrals.sql` y `supabase/migrations/2026-12-24-stage13a-referral-reservation.sql`.
- Llegada y registro en `src/main.jsx`, `src/MarketplaceApp.jsx`, `src/components/AuthModal.jsx`, `src/supabase/authService.js`, `src/supabase/referralLink.js` y `src/supabase/useReferralArrival.js`.
- Perfil y créditos en `src/components/UserProfile.jsx`, `src/components/ProfileReferrals.jsx` y `src/components/ProfileUsage.jsx`.
- Super Admin en `src/staff/StaffSaleInventory.jsx` y `src/staff/StaffReferrals.jsx`.
- Pruebas en `tests/referral-link.test.js`, `scripts/check-stage13a-referrals-local.mjs` y `scripts/check-stage13a-referrals-local.sql`.

## Borradores jurídicos para aprobación

Estos textos quedan en el informe para revisión. La incorporación a las versiones vigentes requiere aprobación jurídica y autorización de publicación.

### Texto para Términos y Condiciones

**Programa Invita y gana.** Las personas con una cuenta activa y correo confirmado en Mercaremate pueden generar invitaciones individuales y compartirlas voluntariamente. Las condiciones iniciales permiten hasta seis invitaciones por cuenta, con un crédito por registro elegible y un máximo acumulado de seis créditos durante la vida de la cuenta. Los límites vigentes se muestran en el programa. Los cupos son acumulados y permanecen al cambiar de mes o año.

**Registro elegible y reserva del enlace.** La persona invitada debe crear por primera vez una cuenta elegible desde un enlace disponible y completar los requisitos de registro. La primera atribución elegible reserva el enlace durante 72 horas desde el alta. Para generar una recompensa, la persona invitada debe confirmar su correo antes del vencimiento y las dos cuentas deben cumplir las reglas vigentes. Al vencer la reserva, el mismo enlace queda disponible y conserva su cupo original. Si otra persona obtiene una nueva reserva, solo esta atribución puede generar la recompensa. La confirmación tardía sigue siendo válida para el registro ordinario y conserva los beneficios habituales de bienvenida, según sus propias condiciones.

**Créditos promocionales.** El premio se abona al saldo existente de la cuenta que invitó. Los créditos promocionales se usan dentro de Mercaremate según las reglas generales de créditos. Carecen de valor en efectivo y no son canjeables por dinero. La persona invitada recibe los beneficios ordinarios del registro. No se exige comprar, vender, publicar ni compartir una agenda de contactos. Se excluyen los referidos indirectos, los registros preexistentes y los premios retroactivos.

**Uso indebido y revisión.** Se prohíben los autorreferidos, las cuentas ficticias o duplicadas creadas para obtener premios y la manipulación de enlaces o confirmaciones. Mercaremate puede bloquear un premio cuando existan inconsistencias en la elegibilidad o un indicio de fraude que requiera revisión. Una recompensa abonada puede revertirse por fraude comprobado mediante un movimiento trazable en el historial y un registro de auditoría. Si el saldo disponible es insuficiente, el caso queda en revisión y no se crea un saldo negativo mediante esta reversión. Las personas podrán solicitar revisión por el canal de soporte.

**Cambios, pausa y finalización.** Mercaremate puede cambiar los límites, pausar o finalizar el programa y comunicar las condiciones vigentes en la sección correspondiente. Los cambios aplican a las recompensas pendientes, conforme a las condiciones vigentes al confirmar. Durante la pausa se suspenden nuevas invitaciones, atribuciones y recompensas. Una confirmación recibida durante la pausa permite terminar el registro ordinario; esa atribución queda sin premio. Reactivar el programa no reinicia la reserva de 72 horas. Los créditos legítimos ya abonados se conservan. El saldo y la participación no se reinician al cambiar la configuración.

### Texto para Política de Privacidad

**Tratamiento de datos en Invita y gana.** Para administrar el programa, Mercaremate trata el identificador interno de la cuenta que invita, un código aleatorio por enlace, la referencia interna de la cuenta atribuida si corresponde, y las fechas y estados de generación, reserva, confirmación y recompensa. Los movimientos de créditos, las decisiones de revisión y los cambios administrativos se registran en el historial y la auditoría correspondientes. Usamos estos datos para validar la elegibilidad, aplicar la reserva de 72 horas y los límites, evitar abonos duplicados y atender revisiones por fraude, consultas y reclamaciones.

**Distribución y visibilidad.** La persona usuaria decide por qué canal compartir el enlace. El código del enlace no contiene nombres, correos, documentos ni identificadores de cuenta. Mercaremate no solicita la agenda de contactos ni recopila datos de terceros para distribuir invitaciones. El historial visible al referente muestra fechas y estados, sin identificar a la persona invitada. Los medios elegidos para compartir se rigen por sus propias políticas. El equipo autorizado puede consultar métricas agregadas y, cuando corresponda, registros internos para resolver una incidencia.

**Verificación y conservación.** La vinculación se verifica con los controles de registro y autenticación existentes, incluidos la confirmación de correo y los controles aplicables de seguridad. El programa no añade huellas de dispositivo ni excluye automáticamente a quienes compartan una red o dirección IP. Tras una supresión, la referencia a la cuenta eliminada se desvincula conforme al proceso de privacidad vigente. El historial mínimo de la invitación y de los movimientos puede conservarse para evitar duplicados, respaldar la integridad del saldo y atender obligaciones o reclamaciones conforme a los plazos de conservación aprobados. Las solicitudes sobre datos personales se atienden mediante los canales previstos en esta política.

**Pendiente de aprobación** Definir el plazo aplicable a los registros de atribución y auditoría, revisar la comunicación de cambios y confirmar el procedimiento de reclamación. Los párrafos son borradores para incorporar a los documentos y no alteran aceptaciones registradas.

## Revisión visual en local

| Vista | Cómo abrirla |
|---|---|
| Escritorio | Abre [Mercaremate local](http://127.0.0.1:5174/) con un navegador externo. Ingresa con una cuenta local confirmada. Abre **Mi Mercaremate → Mi cuenta → Invita y gana**. |
| Móvil | En las herramientas del navegador activa el modo de dispositivo y selecciona un ancho de 390 px. Abre **Mi Mercaremate → Más → Mi cuenta → Invita y gana**. En un dispositivo Android conectado por USB, con depuración y ADB ya disponibles, puedes usar `adb reverse tcp:5174 tcp:5174` y `adb reverse tcp:54321 tcp:54321` y abrir `http://127.0.0.1:5174/` en el dispositivo. |
| Perfil y créditos | Genera un enlace con **Invitar a un amigo**. Revisa progreso, historial y condiciones. Mientras haya una reserva, el historial muestra hasta cuándo. Tras vencer, reabre la sección o pulsa **Actualizar invitaciones** y usa **Volver a compartir**. El movimiento de un registro elegible confirmado se ve en **Mis créditos → Movimientos**. |
| Super Admin | Abre [Gestión local](http://127.0.0.1:5174/gestion/direccion). Ingresa con tu cuenta Master local y TOTP. Ve a **Configuración → Configuración comercial → Programa de referidos**. Habilita el programa solo para esta revisión local, guarda y carga las estadísticas. La guía de acceso está en `LOCAL.md`. |
| Llegada pública | Copia un enlace disponible. Ábrelo en una ventana privada o en otro perfil sin sesión. Comprueba el saludo en Inicio y la navegación sin registro obligatorio. |
| Registro por invitación | En esa ventana abre **Ingresar → Regístrate aquí**. Usa una cuenta de prueba nueva, completa los controles y abre su mensaje en [Mailpit local](http://127.0.0.1:54324/). Antes de confirmar, revisa **En espera de confirmación** en la primera sesión. Después, revisa el crédito, el movimiento y el aviso interno del referente. Para simular el paso de 72 horas sin esperar, usa el verificador automatizado de esta etapa. |

Cuando termines la revisión, puedes volver a pausar el programa desde el mismo panel local. La vista adaptable reutiliza el perfil y los componentes existentes.

## Procedimiento de publicación tras autorización

### 1. Verificar destino y dependencias

Confirmar que se usa el proyecto Supabase y el proyecto Vercel de Mercaremate. En **SQL Editor** del proyecto de destino, ejecutar esta consulta de solo lectura antes de aplicar migraciones. Todos los recursos deben existir. Las funciones y los triggers deben coincidir con los que usa el registro, créditos, avisos y administración vigentes.

```sql
select
  to_regclass('public.market_commercial_settings') as configuracion,
  to_regclass('public.cupos') as saldo,
  to_regclass('public.cupos_historial') as movimientos,
  to_regclass('public.legal_consents') as aceptaciones,
  to_regclass('public.email_sanctions') as sanciones,
  to_regclass('public.staff_audit') as auditoria,
  to_regprocedure('public.sanction_email_digest(text)') as consulta_sancion,
  to_regprocedure('public.staff_require(text)') as permiso_administrativo,
  to_regprocedure('public.staff_require_recent_mfa()') as segundo_factor,
  to_regprocedure('public.snapshot_sale_welcome()') as bienvenida,
  to_regprocedure('public.record_activity_notification()') as aviso_creditos,
  to_regprocedure('public.append_activity_notification(uuid,text,text,text,uuid,uuid,uuid,timestamptz,text)') as aviso_interno;

select version, enabled from public.legal_releases where enabled;
select tgrelid::regclass as relacion, tgname, tgenabled
from pg_trigger
where (tgrelid='auth.users'::regclass and tgname in
  ('create_profile_for_new_user','snapshot_sale_welcome','snapshot_sale_welcome_confirmed',
   'capture_registration_consent','validate_registration_mobile'))
or (tgrelid='public.cupos_historial'::regclass and tgname='notify_credits')
order by relacion, tgname;
```

Verificar además en la configuración administrativa que los créditos de bienvenida sigan en dos y que el registro use las condiciones vigentes. Si falta una dependencia, resolverla antes de aplicar referidos. Revisar el historial de migraciones del destino para evitar reaplicar la inicial.

### 2. Aplicar las migraciones y verificar la pausa

En SQL Editor, ejecutar íntegramente `supabase/migrations/2026-12-23-stage13a-referrals.sql` si todavía no figura instalada. Luego ejecutar íntegramente `supabase/migrations/2026-12-24-stage13a-referral-reservation.sql`. Registrar ambas aplicaciones en el historial de migraciones por el procedimiento habitual del proyecto. Evitar una orden que aplique en lote otras migraciones pendientes. Si la inicial ya está instalada, confirmar el esquema y aplicar únicamente la incremental. Antes de publicar el frontend, verificar la pausa con esta consulta:

```sql
select referrals_enabled, referral_invitation_limit, referral_reward, referral_credit_limit
from public.market_commercial_settings;
select to_regprocedure('public.referral_reservation_deadline(timestamptz)') as vigencia_instalada;
```

Para la instalación inicial se espera `false, 6, 1, 6`. La publicación del frontend parte con el interruptor desactivado.

### 3. Publicar solo los cambios de referidos

El árbol actual contiene cambios ajenos y `src/MarketplaceApp.jsx` ya tenía cambios locales antes de esta etapa. Preparar el commit futuro desde este mismo `main`, usando selección por fragmentos para ese archivo y comprobando el índice:

```sh
git branch --show-current
git diff --cached --name-only
git add -p -- src/MarketplaceApp.jsx
git add -- src/main.jsx src/components/AuthModal.jsx src/components/ProfileReferrals.jsx src/components/ProfileUsage.jsx src/components/UserProfile.jsx
git add -- src/staff/StaffReferrals.jsx src/staff/StaffSaleInventory.jsx src/supabase/authService.js src/supabase/referralLink.js src/supabase/useReferralArrival.js
git add -- supabase/migrations/2026-12-23-stage13a-referrals.sql supabase/migrations/2026-12-24-stage13a-referral-reservation.sql
git add -- mercaremate-etapa-13A-programa-referidos.md scripts/check-stage13a-referrals-local.mjs scripts/check-stage13a-referrals-local.sql tests/referral-link.test.js
git diff --cached --check
git diff --cached --name-only
git diff --cached -- src/MarketplaceApp.jsx
```

Seleccionar en `MarketplaceApp.jsx` los cambios de `useReferralArrival`, el saludo y el parámetro de registro. Si un fragmento incluye cambios ajenos, dividirlo o editarlo en la selección del índice. Revisar todos los archivos preparados. Con autorización expresa, crear el commit en `main`, verificar el conjunto a enviar con `git diff --name-only origin/main...HEAD` y `git log --oneline origin/main..HEAD`, y hacer `git push origin main` solo si todo el rango pertenece a esta entrega. Usar el despliegue de Vercel que se construye a partir del SHA publicado, y cotejarlo en el panel. Desplegar directamente el árbol local podría incluir los cambios sin preparar.

### 4. Comprobar el registro habitual y activar

Con el programa pausado, abrir el sitio publicado en una sesión privada. Usar una cuenta de control autorizada con un correo controlado por el operador. Completar los pasos habituales, confirmar el correo y verificar acceso, el movimiento de bienvenida de dos créditos y la ausencia de recompensa de referido. Registrar el resultado sin guardar credenciales ni enlaces de confirmación. Con la autorización posterior para activar, ingresar a **Super Admin → Configuración → Configuración comercial → Programa de referidos**, revisar 6 invitaciones, 1 crédito y máximo acumulado 6, activar y guardar. Confirmar el nuevo estado y la entrada de auditoría.

### 5. Verificar un único registro referido controlado

1. En una cuenta referente activa y confirmada, anotar su saldo inicial y generar un enlace.
2. Abrir el enlace en una sesión privada con otro correo de prueba autorizado. Comprobar la bienvenida, completar el registro y revisar que se muestre la reserva sin crédito abonado al referente.
3. Confirmar el correo dentro de las 72 horas. En la cuenta invitada verificar los dos créditos de bienvenida. En la cuenta referente verificar el aumento de un crédito, exactamente un movimiento **Recompensa por referido** en **Mis créditos → Movimientos** y el aviso interno **¡Ganaste 1 crédito!**. Revisar el estado y los agregados en Super Admin.
4. Volver a abrir el enlace de invitación consumido en otra ventana privada y verificar que permite acceder al registro habitual. Una confirmación repetida debe conservar los saldos y los historiales. Ante una discrepancia, pausar desde Super Admin y conservar las filas y movimientos para revisión. Para recuperar el servicio, validar la corrección en local antes de reactivar.

## Publicación autorizada y migraciones aplicadas

La autorización técnica permite publicar la etapa con el interruptor apagado, después de verificar el esquema y aplicar sus dos migraciones. La activación comercial y la incorporación de los borradores jurídicos requieren autorización posterior.

| Evidencia de preparación | Resultado |
|---|---|
| `main` local y `origin/main` consultado directamente | `a828fee5ecd18cd687821834e0f40cbef7257aaa`, sin commits locales pendientes |
| Alcance de `MarketplaceApp.jsx` | Cuatro fragmentos de referidos separados de los cambios de Wompi. Los fragmentos pasaron `git apply --cached --check`; el índice quedó vacío. |
| Portada y catálogo anónimo de producción antes de la publicación | HTTP 200 en ambas lecturas |
| Configuración comercial pública actual | Dos créditos de bienvenida |
| RPC público de referidos con un UUID de prueba | HTTP 404 / PGRST202. La ruta RPC todavía no está expuesta. |
| Preflight de Supabase | El SQL Editor del proyecto de producción confirmó las tablas y funciones requeridas, los disparadores de bienvenida y una configuración previa de dos créditos. Producción usa el disparador de aceptación de borradores jurídicos `capture_testing_registration`; no hay versiones jurídicas activas. El disparador existente es compatible con la atribución y se conservó íntegro. |
| Vercel | La API devolvió HTTP 403 para la consulta del despliegue y del proyecto enlazado. Verificar el SHA del despliegue desde una sesión autorizada en el panel tras el push. |
| Historial de migraciones | No existe `supabase_migrations.schema_migrations` en destino. Antes de ejecutar, se verificó que faltaban la tabla, los RPC y la función de vencimiento de referidos. El resultado de cada ejecución quedó registrado en SQL Editor. |
| Migraciones de producción | Aplicadas en SQL Editor y en orden, `2026-12-23-stage13a-referrals.sql` y `2026-12-24-stage13a-referral-reservation.sql`. Ambas devolvieron éxito. |
| Verificación posterior a las migraciones | `false, 6, 1, 6, 2`, reserva de 3 días, enlace de prueba indisponible y cero invitaciones. |

### Procedimiento manual de referencia

1. Abrir **Supabase → proyecto `sgxzjggxlswvpedrosck` → SQL Editor**. Ejecutar los dos bloques de lectura de **Verificar destino y dependencias**. Ejecutar además este bloque de historial y presencia de objetos. Si alguna dependencia falta, si hay discrepancias entre historial y esquema o si los indicadores de una migración son parciales, detenerse y compartir el resultado agregado.

```sql
select to_regclass('supabase_migrations.schema_migrations') as tabla_historial,
       case when to_regclass('supabase_migrations.schema_migrations') is not null
       then query_to_xml(
         'select version from supabase_migrations.schema_migrations order by version desc limit 30',
         false, false, ''
       ) end as versiones_recientes,
       to_regclass('public.referral_invitations') as tabla_referidos,
       to_regprocedure('public.staff_referral_overview()') as configuracion_referidos,
       to_regprocedure('public.referral_reservation_deadline(timestamptz)') as vigencia_72_horas;
```

Si el proyecto ejecutó SQL manual fuera del registro de migraciones, contrastar con el historial operativo y los objetos instalados. La ausencia de una fila en el historial por sí sola no autoriza reaplicar una migración.

2. Si el preflight confirma que ambas migraciones faltan y sus dependencias existen, abrir **New query**, pegar íntegramente `2026-12-23-stage13a-referrals.sql` y ejecutar **Run**. Esperar que termine. En una segunda consulta, pegar íntegramente `2026-12-24-stage13a-referral-reservation.sql` y ejecutar **Run**. Si la inicial ya está verificada, ejecutar únicamente la incremental pendiente. Registrar fecha, archivo y resultado en el historial operativo del proyecto. El SQL Editor no debe recibir otras migraciones de esta rama.
3. En una consulta nueva, comprobar esta salida. Compartir las filas y el resultado del preflight, sin secretos ni datos de cuentas, para continuar con el commit, push y verificación del SHA desplegado.

```sql
select referrals_enabled, referral_invitation_limit, referral_reward,
       referral_credit_limit, welcome_credit_amount
from public.market_commercial_settings;

select public.referral_reservation_deadline('2026-12-14 10:00:00-05'::timestamptz)
       - '2026-12-14 10:00:00-05'::timestamptz as vigencia,
       public.referral_link_available('00000000-0000-0000-0000-000000000000'::uuid) as enlace_disponible;
```

Salida esperada: `false, 6, 1, 6, 2`, vigencia de tres días exactos y enlace de prueba `false`. Con una instalación previa y una configuración distinta, mantener la pausa y compartir la discrepancia antes de publicar.

### Comprobaciones después del despliegue

La verificación del primer registro nuevo, el abono de bienvenida y la confirmación del correo requieren que el operador realice el alta o autorice expresamente la creación de una cuenta en producción. Inicio de sesión, perfil y el acceso administrativo se pueden verificar con sesiones existentes de los roles correspondientes. El control para activar posteriormente está en **Super Admin → Configuración → Configuración comercial → Programa de referidos → Programa activo → Guardar referidos**.

Wompi permanece desactivado. Google, Facebook y Apple siguen pospuestos.

## Ajuste posterior · Un enlace por cuenta

Se conserva el primer enlace de cada cuenta y se muestra como su único enlace para compartir. Los enlaces anteriores que ya circularon apuntan a la misma cuenta y quedan sujetos al mismo cupo. Generar o copiar un enlace no consume una invitación. Cada registro atribuible reserva un cupo propio durante 72 horas. Las reservas vigentes ocupan cupo y pueden coexistir. Una reserva vencida lo libera sin cambiar el enlace. La confirmación tardía conserva el registro y la bienvenida.

El límite inicial sigue siendo de seis registros premiados durante la vida de la cuenta, con un crédito por registro y un tope histórico de seis créditos. La migración `supabase/migrations/2026-12-25-stage13b-shared-referral-link.sql` conserva los códigos anteriores y copia las atribuciones existentes a `referral_registrations`, con sus identificadores de historial, premios, fechas y reversiones. El servidor serializa altas y premios por referente. El historial del perfil muestra hasta los 100 registros más recientes, con métricas calculadas sobre todo el historial.

La revisión legal posterior debe adaptar cualquier borrador que describa seis enlaces separados. El cambio de producto se prepara en `main` y no requiere cambiar los créditos de bienvenida, los envíos de correo ni el interruptor del programa. Para desplegar tras autorización, aplicar solo esta migración incremental antes de publicar el frontend.

En el menú de perfil, **Mis créditos** muestra el subtítulo naranja **Invita y gana** mientras el programa esté activo y la cuenta pueda obtener más recompensas. Se oculta al alcanzar los seis registros premiados con la configuración inicial. El estado llega en la consulta existente de saldo y se actualiza con el aviso interno de recompensa. Para incluir este ajuste en un despliegue posterior, aplicar `2026-12-26-stage13b-credit-referral-promo.sql` después de la migración del enlace único. Las pruebas locales verificaron que el subtítulo esté visible antes de los premios y oculto tras el sexto.

Las migraciones del 25 y 26 se aplicaron en Supabase de producción. La comprobación posterior confirmó el programa activo, los seis enlaces anteriores conservados, los límites 6/1/6, las 72 horas y los dos créditos de bienvenida.
