# Etapa 14 — Publicidad prepago

## Estado

Implementación local en `main`. El sistema financiero permanece deshabilitado por defecto. No se ejecutaron migraciones remotas, pagos reales, commit, push ni despliegue. LEGAL_READY continúa en false. Wompi y los créditos de publicaciones no se modificaron.

## Funcionalidades

- Menú lateral y lista de productos son las únicas ubicaciones comerciales. El banner principal conserva contenido institucional. Los registros históricos de banner permanecen almacenados y aparecen en la sección administrativa de banners anteriores.
- Solicitudes nuevas con presupuesto diario obligatorio, total opcional, tarifas versionadas, aceptación de condiciones de prueba y alcance orientativo. Se conservan imágenes, segmentación, vista previa y moderación.
- Una revisión de una campaña prepago aprobada crea una solicitud de moderación. La creatividad anterior continúa visible hasta aprobar la revisión. Se controla la versión para evitar sobrescrituras concurrentes.
- Cuenta independiente en COP enteros y libro inmutable. Los consumos, devoluciones y ajustes usan referencias únicas. Las correcciones son movimientos compensatorios con motivo y actor. Las devoluciones no superan el consumo original.
- Tarifas iniciales en menú lateral de $1 por impresión y $100 por clic. En lista, $2 y $150. Recarga simulada mínima de $20.000. No se convierte saldo de créditos ni se crean vencimientos del saldo.
- El motor serializa por cuenta y campaña, valida tarifa aceptada, estado, duplicados, saldo y presupuestos. El consumo diario usa America/Bogota. La elegibilidad se recalcula al cambiar el día o el saldo, sin cron. Pausas manuales, finalizaciones y bloqueos de moderación permanecen excluidos.
- Las campañas anteriores conservan su modelo por días, confirmación y estadísticas. No se convierten en prepago. Los cambios sustanciales directos de campañas históricas vinculadas a solicitudes quedan bloqueados. Se puede crear una nueva solicitud prepago.
- Mis anuncios muestra saldo, estado, métricas orientativas, facturables y consumos. Los movimientos se consultan al abrir su sección. Super Admin incorpora configuración, versiones de tarifas, saldos, movimientos, correcciones, estados, estadísticas, eventos sospechosos y auditoría bajo permisos existentes y segundo factor.

## Migración y componentes

La migración local es `supabase/migrations/2027-01-22-stage14-advertising-prepaid.sql`. Crea cuentas, libro, versiones, configuración, agregados diarios, exposiciones, recibos de eventos, límites y auditoría. Las tablas privadas tienen RLS y acceso directo revocado a clientes. Los RPC autorizados exponen vistas limitadas.

El selector público existente filtra campañas y conserva segmentación. `api/advertising-slots.js` emite capacidades de exposición mediante el RPC reservado al rol de servicio. Verifica la sesión cuando existe y aplica límites de red con HMAC diario. El cliente envía lotes pequeños al RPC de eventos. El RPC orientativo anterior sigue separado del motor financiero.

La configuración `simulation_allowed` comienza en false. Solo un operador SQL del entorno local puede habilitarla y ejecutar `local_simulate_advertising_topup`. La función no tiene permisos para usuarios, administradores de la aplicación ni llamadas públicas. Super Admin puede habilitar el sistema después de esa habilitación local. No hay integración de recargas reales. Para la prueba local se requiere la configuración existente de Supabase y su clave de servicio en el servidor. No se debe ejecutar la habilitación de simulación en producción.

## Privacidad y antifraude

La medición publicitaria requiere consentimiento opcional específico, además de métricas permitidas. DNT y GPC deshabilitan el seguimiento. Sin consentimiento, el anuncio puede abrirse normalmente y no genera cobro. La interfaz exige 50 % visible durante un segundo continuo con pestaña visible y verifica interacción de confianza en el navegador.

La emisión de exposición usa tokens aleatorios de diez minutos, vinculados a la sesión verificada cuando existe. Se excluyen el propietario autenticado y personal administrativo. Se deduplican eventos por token y por campaña, tipo, visitante o red protegida. Las ventanas iniciales son 30 minutos para impresiones y 24 horas para clics. Hay límites globales, por red y por lotes, detección básica de agentes automatizados y muestreo de rechazos sospechosos.

**Límites importantes.** El servidor verifica que emitió la exposición, la sesión y el tiempo mínimo transcurrido. No puede demostrar que los píxeles estuvieron visibles o que una persona hizo el clic. Un navegador manipulado puede falsificar señales. No hay detector externo de fraude. La identidad anónima en otro dispositivo no se puede vincular con certeza al anunciante. La deduplicación por red puede subcontar visitantes detrás de una misma conexión. Las cabeceras de red dependen de la confianza en el proxy. Ante fallos de validación o de infraestructura se omite el cobro.

Los identificadores de visitante son aleatorios y caducan a los siete días. No se almacenan IP en claro ni huellas de dispositivo. Las exposiciones vencidas se depuran después de un día y los recibos técnicos después de ocho días. Los eventos sospechosos se depuran después de 30 días y los límites de red después de 24 horas. La limpieza es acotada y oportunista, por lo que puede demorarse sin tráfico. El libro financiero y la auditoría se conservan.

## Verificación de cierre

- La suite anterior registró 611 pruebas aprobadas. Tras añadir el bloqueo de contratación, pasaron 24 pruebas focalizadas, lint de los archivos modificados y compilación.
- PostgreSQL 17 local: ocho PID distintos para duplicados y hasta doce conexiones simultáneas para saldo compartido. Con $30 disponibles se registraron 30 débitos de $1, saldo $0 y coincidencia entre libro, cuenta y agregados. Tras recarga local se respetaron los límites diarios y totales, con saldo $996 y consumo acumulado $34.
- La consulta de producción de solo lectura devolvió NULL para `supabase_migrations.schema_migrations` y para `advertising_settings`. La función `staff_location_edit` ya existe. No se pudo determinar una versión aplicada desde un historial inexistente. No se alteró el historial remoto.
- La corrección hacia adelante reemplaza la función sin modificar la taxonomía durante la migración. La migración histórica se conserva intacta. La prueba completa desde cero encontró incompatibilidades adicionales en migraciones históricas ajenas, incluida la comprobación de definición de `2026-12-17-article-faq.sql`. El arranque completo no quedó validado.
- La interfaz oculta la contratación cuando el motor está deshabilitado o no se pueden consultar sus ajustes. El RPC también rechaza nuevas solicitudes prepago en ese estado. Las campañas históricas de menú y lista siguen contempladas por el selector. El banner principal es institucional.
- La inspección visual autenticada y la validación efectiva del proxy siguen pendientes antes de habilitar cobros reales.

## Consumo estimado

Las mediciones anteriores son locales. No hay mediciones de tráfico, costos ni capacidad de producción.

Cada contexto de catálogo usa la caché existente de 60 segundos. Con una campaña prepago elegible y consentimiento se añade una petición al endpoint Vercel para obtener evidencia, una consulta de selección de servicio y, con sesión, una verificación de usuario. Sin evidencia, la presentación sigue disponible sin cobro. Los eventos se agrupan en lotes de hasta 20. Cada cobro válido escribe un movimiento, un recibo y un agregado diario, y actualiza cuenta y campaña. La emisión escribe límites y, cuando corresponde, exposiciones reutilizables.

Como ejemplo aritmético, 10.000 impresiones y 1.000 clics válidos sumarían $110.000 en menú lateral o $170.000 en lista. El cálculo supone saldo, aceptación y presupuestos suficientes. No es una previsión de alcance.

Como escenario ilustrativo, 1.000 visitantes distintos con consentimiento, un contexto elegible cada uno y 50 clics pueden generar unas 1.000 llamadas al endpoint, 2.000 consultas de selección y entre 1.000 y 1.050 envíos de eventos según la agrupación. Con 1.000 impresiones y 50 clics válidos, el consumo sería $6.000 en menú o $9.500 en lista. Se excluyen consultas generales del catálogo, imágenes y tráfico sin consentimiento. La deduplicación de red puede reducir esas cifras.

En tráfico alto, los límites globales, las cuentas con muchas campañas y las escrituras de exposición pueden generar contención. La deduplicación y los límites pueden descartar eventos. ImageKit sigue sirviendo las imágenes mediante el flujo existente. No se añadieron proveedores, cron, Realtime ni servidores.

## Estado del despliegue

Despliegue detenido por incompatibilidad de la reproducción histórica completa. No se aplicaron migraciones remotas, no se hizo push y no se desplegó. La migración de etapa 14 crea `enabled=false` y `simulation_allowed=false` por defecto. No se crearon saldos en producción. LEGAL_READY permanece en false. Wompi y créditos permanecen sin cambios.
