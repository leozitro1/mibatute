# Mercaremate · Etapa 13B · Sistema avanzado de reputación

La Etapa 13B reutiliza `public.reputacion`, el resumen `public.reputacion_promedio` y los puntos existentes de calificación. Las migraciones de la etapa se aplicaron en Supabase local. La modalidad avanzada queda inicialmente apagada y entra en vigor para operaciones finalizadas desde la fecha de activación. La revisión visual y la aprobación de los borradores jurídicos quedan pendientes.

## Formulario y reputación pública

| Criterio | Qué evalúa |
| --- | --- |
| Comunicación | Claridad, disponibilidad y respuesta durante la coordinación. |
| Puntualidad | Cumplimiento de los horarios acordados. |
| Transparencia | Honestidad en la información del producto o en la disponibilidad de la contraparte. |
| Cumplimiento | Respeto por el precio y las condiciones acordadas, o por las condiciones de entrega de una donación. |
| Trato y amabilidad | Respeto y amabilidad durante la experiencia. |

«¿Cómo fue tu experiencia?» muestra la miniatura disponible, el artículo, el nombre de la contraparte, el tipo de operación y descripciones adaptadas al rol. Cada grupo ofrece cinco estrellas seleccionables con teclado o tacto y comienza vacío. El formulario muestra el progreso y el promedio, pide confirmación y evita envíos simultáneos. Tras el envío, el autor puede volver a consultar la evaluación. La interfaz no solicita comentarios.

El resumen compacto usa una cifra decimal en español de Colombia y se abre por clic, toque o teclado. La ficha conserva su caché de resumen de 60 segundos. La apertura del detalle hace una lectura nueva y actualiza el resumen de esa vista. El desglose muestra barras, puntuación, cantidad de evaluaciones y empates entre los mejores aspectos. Se presenta en un diálogo en las vistas con resumen compacto. General se selecciona por defecto. El detalle muestra General, Como vendedor y Como comprador según el historial visible. Como vendedor incluye las evaluaciones como donante. Como comprador incluye las evaluaciones como beneficiario. Cuando el total incluye calificaciones históricas, se muestra cuántas respaldan el detalle. Con cero evaluaciones se muestra «Sin calificaciones».

Los distintivos disponibles son Excelente comunicación, Muy puntual, Usuario transparente, Cumple sus acuerdos y Trato excelente. Requieren cinco evaluaciones multidimensionales visibles como mínimo y promedio real por categoría de al menos 4,8. Se muestran hasta dos, priorizadas por puntuación y luego por el orden de criterios de la tabla. Se calculan al consultar el detalle. La verificación de cuenta conserva su indicador independiente.

El resumen y los formularios se integran en ficha de publicación, encabezado del vendedor, información del comprador en la decisión comercial, conversación comercial y perfil. En **Mi perfil → Mi reputación** se muestra directamente el desglose de las calificaciones recibidas junto al botón **Calificaciones pendientes**. Las listas de actividad existentes conservan sus accesos al formulario compartido para ventas y donaciones. En la página del vendedor se consultan por separado las ventas completadas y las calificaciones públicas. Se cuenta una venta por operación interna confirmada, incluidas las ventas históricas con entrega y comprador identificados. Se excluyen donaciones, ventas externas, reservas canceladas y operaciones pendientes. Una venta de varias unidades cuenta como una sola operación.

## Datos, elegibilidad y visibilidad

La tabla original conserva identificador, autor, destinatario, publicación, estrellas, comentario histórico, fecha y reserva de venta. Se agregan cinco enteros pequeños opcionales en conjunto, rol comprobado, fecha límite, publicación bilateral, invalidación y un promedio generado por PostgreSQL. Los registros incompatibles con el resumen se conservan físicamente. Las evaluaciones históricas compatibles cuentan con el mismo peso que las nuevas. Cuando la contraparte y el rol histórico son comprobables, se conserva el rol correspondiente. Las evaluaciones sin rol fiable cuentan solo en General.

- **Evaluación individual.** Suma de las cinco puntuaciones dividida entre cinco. Las estrellas históricas se usan directamente en evaluaciones de criterio único. El envío avanzado no admite una nota global indicada por el cliente.
- **Promedio general y por rol.** Suma de las notas individuales visibles y válidas dividida entre su número. General agrupa evaluaciones individuales. Cada desglose usa únicamente sus evaluaciones multidimensionales. Los dos grupos públicos suman evaluaciones de venta y donación según el lado de la operación. Cada evaluación conserva el rol original. Se usa aritmética numérica y el redondeo a una cifra se aplica para presentación.
- **Elegibilidad.** Los permisos se derivan de reservas internas entregadas y de publicaciones entregadas compatibles con su comprador o beneficiario seleccionado. La persona autenticada debe ser participante y la otra parte se calcula en PostgreSQL. Las reservas canceladas y operaciones externas, rechazadas o incompletas quedan fuera. Se reutilizan los índices únicos de autor por reserva o publicación histórica.
- **Publicación.** La operación toma la revisión de reglas vigente al completarse. Con publicación bilateral, la primera calificación permanece privada. Cuando ambas son válidas, se publican en la misma transacción. Ante un único envío, la siguiente lectura desde la fecha límite lo incluye. El límite inicial es de 360 horas desde la confirmación de entrega, con hora oficial del servidor y visualización en hora de Bogotá. En la frontera se admite la lectura pública y se bloquea un nuevo envío. No hace falta una escritura para renovar el agregado.
- **Compatibilidad.** Las pendientes de operaciones anteriores a la activación siguen bajo las reglas previas, con una sola puntuación general y sin el nuevo plazo. Las operaciones históricas sin fecha verificable conservan el flujo anterior. Cambiar la modalidad o el plazo aplica a operaciones futuras; cambiar los distintivos se refleja en las próximas lecturas.
- **Idempotencia.** El envío repetido devuelve el estado de la evaluación propia ya existente. El bloqueo transaccional por operación serializa ambos envíos y la moderación. PostgreSQL controla la escala, la elegibilidad, la fecha y los índices de unicidad.
- **Avisos internos.** Se reutilizan los avisos comerciales de entrega. La publicación con ambas partes, o la inmediata si se desactiva la modalidad bilateral, puede generar un aviso interno sin estrellas ni identidad del autor. Las claves de aviso son deduplicables y no exponen el identificador de la fila. El vencimiento sin contraparte publica mediante lectura y no envía un aviso.
- **Privacidad.** Las tablas crudas y la vista privada carecen de acceso anónimo. El RLS permite leer evaluaciones individuales al autor y la publicación Realtime no entrega filas de reputación. El RPC público devuelve solo agregados por rol y el propio identificador de búsqueda pertenece al perfil público. El flujo conserva las referencias y el tratamiento de supresión de cuenta existente. La reputación se vincula al identificador de la cuenta y un registro posterior no hereda puntuaciones de otra cuenta. La revisión de supresión conserva sus bloqueos previos por registros vinculados. Cuando una cuenta se elimina, las claves foráneas existentes eliminan sus evaluaciones relacionadas del resumen.

## Administración y moderación

Super Admin entra en **Administración de la página → Configuración comercial → Reputación y calificaciones → Consultar reglas de reputación**. Los valores iniciales son modalidad avanzada desactivada, 15 días, publicación bilateral activada, distintivos activados, cinco evaluaciones mínimas, promedio 4,8 y máximo dos distintivos. Se validan en la base de datos. Editar requiere permiso de equipo y MFA reciente. El historial de configuración registra el responsable, la fecha y ambas revisiones.

En el editor de una publicación, **Revisar calificaciones de la publicación** muestra hasta 100 evaluaciones y las decisiones previas. El personal con permiso de moderación y MFA reciente puede invalidar o restaurar con motivo obligatorio de 10 a 500 caracteres. La bitácora registra responsable, evaluación, fecha, acción y motivo. Invalidar excluye la fila de todos los cálculos; restaurar vuelve a aplicar las condiciones originales. Si la restauración completa una pareja válida dentro del plazo, ambas quedan públicas. No se ofrece alterar estrellas ni borrar físicamente evaluaciones como parte de la moderación.

Las operaciones reales, la separación temporal, las restricciones de identidad y la auditoría limitan el abuso. Varias cuentas coordinadas todavía pueden simular una experiencia comercial aparente; corresponde al equipo revisar los casos y las reclamaciones con la evidencia disponible.

## Migraciones, accesos y archivos

| Orden | Migración | Contenido |
| --- | --- | --- |
| 1 | `2026-12-27-stage13b-reputation.sql` | Extensión de filas, promedios, RLS, embargo, RPC, moderación y auditoría. |
| 2 | `2026-12-28-stage13b-reputation-bridges.sql` | Resumen y contador del comprador en la consulta existente del historial comercial. |
| 3 | `2026-12-29-stage13b-reputation-personal-sales.sql` | Historial propio de hasta 30 reservas elegibles o ya calificadas y sus índices parciales. |
| 4 | `2026-12-30-stage13b-public-seller-sales.sql` | Resumen público de la ficha del vendedor con ventas internas completadas, promedio y cantidad de calificaciones. |

`reputation_detail` y `reputacion_promedio` son interfaces públicas agregadas. `reputation_rating_context`, `submit_reputation` y `my_reputation_sales` requieren sesión y comprueban la participación. `staff_reputation_settings`, `staff_reputation_review` y `staff_reputation_moderate` comprueban permisos de personal. Las funciones auxiliares de elegibilidad, reglas y duplicados son privadas. Las funciones que reemplazan proyecciones anteriores preservan sus firmas y detienen la migración si no encuentran el patrón esperado.

- **Componentes nuevos.** `src/components/{RatingExperience,ReputationDialog,ReputationSummary}.jsx`, `Reputation.css` y `reputationModel.js`.
- **Integraciones.** `src/components/{ChatSaleInventory,ProductDetail,SellerCatalogHeader,UserConversationInbox,UserProfile}.jsx`.
- **Administración.** `src/staff/{StaffArticleEditor,StaffSaleInventory,StaffReputationReview,StaffReputationSettings}.jsx`.
- **Verificación.** `tests/reputation-model.test.js` y `scripts/check-stage13b-reputation-local.{mjs,sql}`.

## Pruebas automatizadas y mediciones

- `npm test` aprobó 595 pruebas. `npm run lint`, `npm run build` y `git diff --check` aprobaron.
- `node scripts/check-stage13b-reputation-local.mjs` usó conexiones concurrentes reales en PostgreSQL local. Verificó notas máximas y mixtas, criterios inválidos, promedio, roles, legado, exclusión de terceros, autocalificaciones y nota global enviada desde el cliente, operaciones canceladas y externas, plazo con fechas controladas, venta y donación, confidencialidad de la primera evaluación, reintentos, publicación bilateral, distintivos, empate, umbral exacto de 4,8, RLS, auditoría, restauración, preservación de reglas, eliminación de referencias al suprimir una cuenta ficticia y ausencia de transferencia a una cuenta nueva. La prueba inspeccionó la publicación de Realtime en PostgreSQL sin conectar un cliente WebSocket.
- PostgREST local permitió el detalle agregado a un anónimo y denegó acceso a la tabla de origen y a la vista privada. La prueba SQL con dos cuentas comprobó que la primera evaluación solo se podía leer como autor.
- La verificación local de referidos aprobó enlace único, alias, expiración, concurrencia, premios, RLS y reversión. La suite general cubre catálogo, chat y créditos con sus pruebas existentes.
- Se revisó el uso de diálogos nativos, controles con etiqueta, foco y diseño adaptable en código. La revisión visual en escritorio, móvil y lector de pantalla queda pendiente. Las pruebas automatizadas no sustituyen esta revisión.

| Medición | Referencia previa | Incorporación Etapa 13B |
| --- | --- | --- |
| Solicitudes de resumen de reputación | Consulta individual indexada donde ya existía o proyección en el historial | El perfil reemplaza la solicitud de resumen por una de detalle al entrar en Mi reputación. En las demás superficies no se solicita detalle por tarjeta y se realiza una lectura al abrir el diálogo. Cambiar de rol reutiliza la respuesta. |
| Respuesta SQL en la muestra local | 0,080 ms y 3 bloques compartidos en el agregado histórico reconstruido | 0,082 ms y 3 bloques para el resumen. 6,112 ms para la primera llamada de detalle. El resumen filtró por índice de destinatario. El historial de chat correlaciona el resumen con el comprador de la fila para evitar un agregado general de toda la tabla. |
| Cuerpo JSON del resumen | Misma forma con `promedio` y `total` | 30 B para el resumen y 365 B adicionales al abrir el detalle de un perfil histórico con tres evaluaciones. |
| Bundle del perfil, comprimido | 44,77 kB | 44,70 kB más los módulos compartidos que use esa ruta. |
| Bundle principal de ficha, comprimido | 16,32 kB | 15,58 kB más módulos compartidos. |
| Bundle de Super Admin, comprimido | 24,75 kB | 25,37 kB. |
| Módulos compartidos de formulario y diálogo | Formulario distribuido entre las superficies | `RatingExperience` 1,85 kB JS, `ReputationDialog` 0,80 kB JS y 0,91 kB CSS comprimidos. |
| Tamaño de fila local | 119,81 B como proyección de campos históricos en una muestra de 506 filas | 140,33 B en las mismas filas históricas migradas y 165,80 B en las filas multidimensionales de prueba. |

Los tiempos son una observación puntual con `EXPLAIN (ANALYZE, BUFFERS)`, sin tráfico externo. Los bytes de JSON excluyen encabezados y compresión. La estimación de solicitudes se verificó en las rutas de código y el SQL del historial. Las cifras de bundle comparan compilaciones locales de la etapa anterior y la actual y separan los módulos compartidos que no se deben sumar varias veces en una misma sesión. El tamaño de fila anterior es una aproximación sin el comentario histórico y sin índices. No se estiman percentiles de producción a partir de esta muestra. El almacenamiento adicional corresponde a las columnas nuevas y los índices por artículo e historial de ventas. No se agregan servidores, cron, polling, dependencias de producción ni costos fijos.

## Revisión visual local

1. Abrir `http://127.0.0.1:5174` desde un navegador del usuario. Si el servidor está detenido, ejecutar `npm run dev -- --host 127.0.0.1 --port 5174` con Supabase local activo.
2. En una ficha con historial, seleccionar la nota del vendedor y revisar el detalle y los roles. En el flujo comercial, seleccionar la nota del comprador. En **Mi perfil → Mi reputación**, comprobar que el detalle aparece al entrar y que se puede cambiar de rol.
3. En un ancho móvil de 360–390 px, abrir la calificación y comprobar que el panel se desplaza dentro de la pantalla. Revisar selección táctil, Tab, flechas en estrellas, Escape y retorno del foco.
4. En `/gestion/direccion` del entorno local, activar temporalmente **Activar para operaciones futuras** desde la configuración comercial, con MFA local. Terminar después una operación interna de prueba entre dos cuentas locales y abrir **Calificar** desde la conversación o el perfil. Enviar primero una sola calificación y verificar desde la otra cuenta el embargo. Enviar la segunda y verificar ambos resúmenes.
5. Para donaciones, completar la entrega y repetir desde cada lado. Para moderación, abrir el editor de esa publicación como personal autorizado, invalidar con motivo y restaurar. Desactivar el interruptor cuando termine la revisión local.

## Publicación controlada y recuperación

1. Con autorización, confirmar rama `main` y comparar `git status --short`, `git diff --cached` y `git log --oneline origin/main..HEAD`. Si existen cambios ya preparados ajenos, resolver primero el alcance del índice. Verificar con lecturas en producción las dependencias y el registro de migraciones.

```sql
select to_regclass('supabase_migrations.schema_migrations') as historial,
       to_regclass('public.reputacion') as calificaciones,
       to_regclass('public.reputacion_promedio') as resumen,
       to_regclass('public.sale_reservations') as reservas,
       to_regclass('public.staff_audit') as auditoria,
       to_regclass('public.activity_notifications') as avisos,
       to_regclass('public.reputation_rules') as etapa_13b;
select p, to_regprocedure(p) as dependencia
from unnest(array['public.guard_stage4_rating()','public.staff_record_rating()',
  'public.staff_user_stats(uuid)','public.staff_article_preview(uuid)',
  'public.profile_chat_history(integer,boolean,text)','public.staff_require(text)',
  'public.staff_require_recent_mfa()',
  'public.append_activity_notification(uuid,text,text,text,uuid,uuid,uuid,timestamptz,text)']) as p;
select indexname from pg_indexes where schemaname='public' and tablename='reputacion';
```

   Si el registro existe, consultar `select version from supabase_migrations.schema_migrations order by version desc limit 30;` y cotejar con el historial de operación de Mercaremate. Comprobar que estén los dos índices de unicidad de Etapa 4 y que Etapa 13B no se haya aplicado previamente. Una instalación base o un historial diferente requiere resolver la discrepancia antes de continuar.

2. En Supabase de producción, **SQL Editor → New query**, pegar el contenido completo de la primera migración y ejecutar. Confirmar que terminó en `COMMIT`. Repetir en consultas separadas para las migraciones siguientes, en el orden de la tabla. Registrar qué archivo y revisión se aplicó. Si se usa SQL Editor, anotar la aplicación manual en el historial del proyecto y no marcar como ejecutado un archivo que haya fallado. El procedimiento evita aplicar otras migraciones pendientes.
3. Comprobar la fila inicial con `select advanced,days,bilateral,badges,badge_min_count,badge_min_score,badge_max from public.reputation_rules order by effective_at desc limit 1;`. Esperar `false, 15, true, true, 5, 4.8, 2`. Verificar también que `reputacion` no figure en `pg_publication_tables` para `supabase_realtime`.
4. Preparar el commit con rutas explícitas del apartado de archivos, las migraciones de la etapa y este informe. Revisar `git diff --cached --name-status` y `git diff --cached`. Confirmar con `git log --oneline origin/main..HEAD` y `git diff --name-status origin/main..HEAD` que el envío contiene solo Etapa 13B. Enviar el commit a `origin/main` y usar el despliegue Git de Vercel. Comprobar SHA y estado Ready en el despliegue de producción.
5. Con el sistema avanzado desactivado, verificar portada, catálogo, ficha, acceso al perfil, chat, resumen existente y calificación histórica en una operación autorizada. Revisar la configuración como Super Admin. Posponer la prueba con una operación nueva hasta la activación autorizada.
6. Tras aprobar condiciones y recibir autorización de activación, abrir `/gestion/direccion` → **Administración de la página → Configuración comercial → Reputación y calificaciones → Consultar reglas de reputación**. Marcar **Activar para operaciones futuras** y pulsar **Guardar reputación** con MFA reciente. Comprobar la nueva revisión y completar una operación controlada posterior a su fecha. Repetir las comprobaciones de embargo, doble publicación, contador y aviso interno.
7. Para desactivar, desmarcar el mismo control y guardar. Las operaciones que ya eran elegibles conservan sus condiciones. Para recuperar una incidencia, conservar el esquema y los datos y corregir desde el commit publicado. Si ya hubo operaciones avanzadas, un despliegue anterior al formulario avanzado perdería su vía de envío. Si el problema ocurre antes de la activación, se puede volver al despliegue anterior manteniendo el esquema y el modo previo. Las decisiones de moderación se revierten desde el editor con motivo y auditoría.

## Borradores jurídicos para aprobación

### Términos y Condiciones · Reputación y calificaciones

Las personas que hayan participado directamente en una compraventa interna o en una donación calificada como entregada en Mercaremate pueden evaluar una vez a su contraparte. La calificación avanzada utiliza cinco criterios con igual peso y una escala de una a cinco estrellas. El usuario confirma el envío antes de registrarlo y puede consultar posteriormente su evaluación. Una vez registrada, no puede editarla por su cuenta.

El plazo inicial es de quince días naturales desde la finalización de la operación. Mientras rija la publicación bilateral, las calificaciones se mantienen reservadas para evitar represalias y se hacen visibles de forma agregada cuando ambas personas han enviado evaluaciones válidas o cuando termina el plazo. Si solo hay un envío válido, se incluye al vencer el plazo. Las operaciones anteriores mantienen sus condiciones aplicables. Los cambios de plazo y modalidad rigen para operaciones futuras.

La reputación general promedia evaluaciones válidas publicadas, incluidas las históricas compatibles. Los promedios por criterio se basan únicamente en evaluaciones con ese desglose. El usuario se compromete a calificar de buena fe y a abstenerse de autocalificarse, utilizar cuentas coordinadas, inventar operaciones, coaccionar a su contraparte o manipular resultados. Mercaremate puede investigar una incidencia e invalidar o restaurar una evaluación con un motivo documentado. El usuario puede solicitar revisión a través del canal de soporte indicado en los Términos vigentes, identificando la operación y explicando el motivo.

Los distintivos positivos son referencias informativas que pueden variar con las evaluaciones y la moderación. No constituyen verificación de cuenta, certificación de calidad, garantía de seguridad ni aval de una transacción.

### Política de Privacidad · Datos de reputación

Para operar la reputación, gestionar reclamaciones y prevenir fraude, Mercaremate trata la referencia de la cuenta y la operación, el rol, las puntuaciones, las fechas de envío y publicación y los datos de las decisiones de moderación. El tratamiento permite comprobar la elegibilidad, mantener la confidencialidad temporal, calcular los agregados y conservar un historial de decisiones justificadas. El personal autorizado puede acceder a la información necesaria para investigar una incidencia y atender una reclamación.

La presentación pública contiene promedios, recuentos y, cuando corresponde, roles agregados y distintivos. Las evaluaciones individuales, la identidad del autor, los datos de contacto, documentos, conversaciones, ubicaciones específicas y detalles privados de la operación no forman parte del panel público. El autor puede consultar su propia evaluación mientras se aplica el embargo. Las condiciones de conservación, supresión de cuentas y solicitud de derechos se rigen por la Política de Privacidad vigente. Crear una cuenta nueva no transfiere la reputación de una cuenta anterior.

Estos textos se entregan para aprobación. La revisión jurídica profesional queda pendiente. Los avisos legales publicados y las aceptaciones registradas conservan sus versiones actuales.
