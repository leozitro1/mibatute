# Mercaremate · Instalación por el cron existente

## Decisión de seguridad

La KB de Supabase confirma que `supabase_admin` concede a `PUBLIC` los permisos de `pg_net` y que el rol `postgres` no puede retirarlos. Cualquier rol con conexión SQL puede alcanzar las tablas de transporte bajo esos permisos. Mantener `net` fuera de PostgREST protege a los clientes de la aplicación, pero no aísla esas tablas de las conexiones directas. Un secreto exclusivo para la activación inmediata limitaría el alcance frente a reutilizar `CRON_SECRET`, aunque su cabecera seguiría quedando en la cola. Tampoco basta un enlace con un token que pueda copiarse y reutilizarse mientras está vigente. [Nota oficial de Supabase](https://supabase.com/kb/troubleshooting/revoking-access-to-pg_net-objects-has-no-effect-0bbc16)

**Esta versión funciona por el cron de Vercel cada 15 minutos.** Mantiene las plantillas, preferencias, categorías, resúmenes y el trabajador existente. La migración no crea extensiones, no toca ACL de Supabase, no instala un trigger HTTP y bloquea `immediate_enabled` con una restricción SQL. El endpoint rechaza la ruta anterior `?wake=1`, incluso con la credencial del cron. `CRON_SECRET` permanece en Vercel y solo autoriza el GET programado. El POST manual sigue sujeto a la comprobación de sesión de Super Admin y MFA. No se configuran secretos en Supabase Vault para correos.

## Comprobaciones de seguridad en producción

1. En **Supabase → Settings → Data API**, revisa todos los esquemas expuestos y confirma que `net` y `vault` están fuera. Si ya cuentas con acceso autorizado a la API de administración, su configuración de PostgREST también lo confirma. El campo `esquemas_config_sql` del [diagnóstico](../scripts/diagnostico-despacho-correos-produccion.sql) puede devolver `NULL`; en ese caso, usa el Dashboard. Para una comprobación HTTP sin escrituras, con la clave pública habitual solicita `GET /rest/v1/http_request_queue?select=id&limit=0` con cabecera `Accept-Profile: net`. Debe rechazarse por esquema no expuesto, normalmente **HTTP 406 / PGRST106**. No solicites filas ni cabeceras almacenadas.
2. Ejecuta el diagnóstico en SQL Editor. Confirma que `anon`, `authenticated` y `service_role` no tienen LOGIN. Revisa los roles con LOGIN, sus usuarios autorizados y la distribución de credenciales SQL o del pooler conforme a tu inventario. Los roles de conexión administrados por Supabase se distinguen de las cuentas de servicio propias. El diagnóstico muestra candidatos a RPC de acceso indirecto, por nombre y privilegio. Revisa los candidatos y cualquier wrapper, SQL dinámico o esquema expuesto adicional. Un escaneo textual vacío no prueba la ausencia de cadenas indirectas en código ajeno a este cambio.
3. Comprueba que `activador_http_instalado` y `disparador_http_activo` son `false`. Si aparece alguno, identifica quién aplicó esa versión y detén el despliegue hasta desactivarla de forma explícita. La migración espera un proyecto donde la versión anterior no se aplicó. Los permisos efectivos de las tablas de `pg_net` pueden seguir apareciendo en el diagnóstico y no bloquean el plan por cron. Si alguna credencial de Vercel ya se almacenó en una solicitud SQL previa, revísala como potencialmente expuesta entre los roles SQL y coordina su rotación antes de reusarla.
4. Conserva en Vercel `CRON_SECRET`, el acceso privado del trabajador a Supabase, el remitente y la credencial de Resend. Evita exportar los valores o copiarlos a SQL Editor, Vault o configuraciones públicas. No uses la clave de servicio para comprobar el acceso de clientes.

La exclusión de `net` se comprobó en el PostgREST local. Los esquemas, roles de conexión y RPC del proyecto alojado requieren la comprobación del operador con acceso de lectura.

## Orden de instalación y recuperación

1. Completa las comprobaciones anteriores y guarda los controles actuales. Aplica una vez la [migración SQL definitiva](../supabase/migrations/2026-12-22-email-delivery-digests.sql) cuando se autorice. Es transaccional. Mantiene las categorías nuevas y ambos resúmenes en pausa mientras el endpoint anterior puede seguir atendiendo sus categorías existentes. «Publicación creada» y Wompi quedan apagados.
2. Repite el diagnóstico después del commit. Comprueba `false` en activador y disparador, y los controles con la siguiente consulta de solo lectura:

   ```sql
   select not immediate_enabled as inmediato_apagado,
          not exists (
            select 1 from unnest(array[
              'purchase_accepted','donation_selected','donation_delivered','donation_credit',
              'unread_digest','expiry_digest','published','credits_purchase'
            ]) as category(name)
            where events -> category.name is distinct from 'false'::jsonb
          ) as categorias_de_transicion_apagadas,
          to_regprocedure('public.email_prepare_digests()') is not null as preparador_instalado
   from public.email_controls where id;
   ```

3. Después de que el usuario confirme el SQL, publica juntos el frontend y el endpoint de correos. Verifica la revisión de Vercel, el cron de **15 minutos** y, en **Dirección → Administración de la página → Correos de actividad**, usa **Comprobar configuración de envío**. No pulses **Procesar hasta 3 pendientes** mientras no se autoricen envíos reales.
4. Al autorizar los envíos, habilita las categorías aprobadas y los resúmenes a las **19:00** y **09:00**, hora colombiana, con **3 días** de anticipación y el presupuesto deseado de **50 intentos en 24 h**. Mantén el modo inmediato, «Publicación creada» y Wompi apagados. Los pendientes pueden empezar a procesarse al cambiar los controles. Aplica manualmente los [asuntos y HTML de Auth](../supabase/email-templates/README.md) a los tipos usados o ya habilitados, conservando sus variables y SMTP.
5. Si falla la preparación de resúmenes, deshabilita únicamente sus dos categorías y conserva el cron comercial. Para recuperar el frontend, se puede promover la revisión anterior de Vercel después de apagar las categorías nuevas en SQL o en la interfaz autorizada. Apagar categorías descarta sus pendientes. Los fallidos e inciertos requieren revisión individual. No se reclaman automáticamente.

## Consumo

Se conservan hasta 96 invocaciones programadas al día, una comprobación de resúmenes por invocación, hasta tres intentos de entrega por lote y el presupuesto móvil. En condiciones normales, el primer intento comercial llegará en el próximo intervalo de 15 minutos, con más demora si hay cola o límites. El cambio elimina las invocaciones adicionales por transacción y las solicitudes de pg_net de este circuito. No incorpora infraestructura, dependencias ni sondeos.


## Validación local

- La migración completa, ejecutada como `postgres` en una transacción revertida con los permisos abiertos de pg_net reproducidos, pasó la regresión SQL y las pruebas de horarios. Se comprobó que las categorías nuevas arrancan apagadas e intentar habilitar el modo inmediato infringe la restricción.
- El proveedor simulado confirmó que el cron solo reclama avisos confirmados. Dos peticiones concurrentes no duplicaron envíos. El límite de lote conservó dos pendientes, recuperados en la siguiente ejecución. Un fallo y un resultado incierto quedaron sin reenvío.
- La solicitud anónima de PostgREST local rechazó `net` con HTTP 406 / PGRST106. El diagnóstico local no encontró candidatos RPC públicos en el escaneo dirigido y los roles de cliente estaban sin LOGIN. El endpoint rechazó `?wake=1` incluso con el token correcto del cron.
- Pasaron 16 pruebas automatizadas de correo, lint y compilación. Se usaron exclusivamente datos y transporte de prueba. Producción no se modificó.
