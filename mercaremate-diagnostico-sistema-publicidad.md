# Diagnóstico del sistema de publicidad comercial de Mercaremate

**Fecha de revisión:** 16 de diciembre de 2026. **Rama:** main. **Commit local:** 3185bb10e73d667aafc2e74d707f05cd9976b454.

## Alcance y evidencia

Revisión de código React, funciones de servidor, migraciones SQL, configuración y pruebas existentes. Se consultaron por GET la página pública de publicidad, sus recursos JavaScript y el RPC público de selección en Supabase. No se registraron eventos publicitarios ni se enviaron solicitudes, pagos o correos de prueba. No se accedió a sesiones de anunciantes o del Super Admin ni al catálogo SQL privado de producción.

Las descripciones de tablas, permisos y funciones corresponden al **esquema reconstruido desde las migraciones locales**, aplicadas en su orden. La presencia de código o migraciones en Git no certifica por sí sola el estado de la base de datos remota. La publicación del commit indicado figura como exitosa en Vercel. En mercaremate.com respondieron la ruta /publicidad y los recursos del frontend con referencias a las funciones de solicitud, historial y pausa. El módulo público desplegado contiene los nombres public_sponsor_slots y record_sponsor_metrics. Un GET al RPC público de selección, con ciudad Bogotá y categoría vacía, respondió 200 con 2 registros de menú lateral y 1 de banner; con categoría «Hogar & Muebles» devolvió las mismas cantidades. No devolvió tarjetas de lista en esos dos contextos. Es una muestra puntual con una semilla fija, no un inventario total ni una medición de tráfico o ingresos. No se comprobó el estado de campañas privadas, pagos, políticas RLS, triggers ni límites configurados en la base remota. El estado de envío real de correo tampoco se pudo verificar.

## 1. Funcionamiento actual

### Solicitud de anunciante

1. La ruta /publicidad exige iniciar sesión para mostrar el formulario. El servidor SQL requiere usuario confirmado, perfil existente y cuenta no bloqueada ni suspendida. El solicitante acepta el uso de datos para gestionar la solicitud.
2. El formulario permite escoger **Menú lateral** o **Lista de productos**. Se ingresan marca, título, descripción, imagen, enlace HTTPS, ciudad, localidad opcional, categoría, duración de 1 a 90 días activos y, para la lista, el precio visible del producto en COP. Ese precio pertenece al producto anunciado. La opción de aparecer también en la página principal está desmarcada por defecto.
3. Hay vista previa web y móvil antes del envío. El cliente sube la imagen y llama a submit_advertising_request con un UUID. La base valida tamaño de campos, enlace, formato, precio cuando corresponde, consentimiento y URL de imagen. Hay un máximo de 3 solicitudes pendientes y 10 envíos o reenvíos en 24 horas por cuenta.
4. El Super Admin revisa, aprueba, rechaza o solicita cambios. Puede cambiar la categoría al aprobar. La solicitud pendiente muestra nombre, correo y teléfono del solicitante al personal autorizado. El solicitante puede editar y reenviar una solicitud con cambios solicitados, conservando el identificador y registrando la revisión anterior. No hay edición libre de una solicitud aprobada desde el formulario del anunciante.
5. La aprobación prepara una campaña inicialmente inactiva y pendiente de pago. Se encola un aviso de aprobación para el anunciante. El equipo coordina el pago por fuera del sistema y el Super Admin confirma su recepción en la edición de campaña. Después puede habilitarla. Aprobar la solicitud no publica el anuncio ni cobra dinero.
6. En Mis anuncios se puede consultar estado, vista previa, datos y rendimiento. Las campañas activas se pueden pausar. El anunciante puede reactivar las que él mismo pausó si conservan tiempo y pago confirmado. Las pausadas por administración no son reactivables por el anunciante mediante ese RPC.

### Gestión y formatos

- **Campañas administradas directamente:** el Super Admin puede crear y editar campañas de banner principal, menú lateral o lista. Puede elegir título, descripción, imágenes, enlace, etiqueta, texto de botón, orden, cobertura y vigencia. La interfaz permite hasta 12 imágenes por campaña y una variante móvil opcional. En banner ofrece destinos internos de cómo funciona o guías, además de enlaces externos. En campañas directas sin request_id no se exige el circuito de solicitud y confirmación de pago. Las fechas de inicio y fin son opcionales en este circuito.
- **Campañas de solicitudes:** quedan vinculadas por request_id, con aprobación, pago confirmado manualmente y duración activa. La interfaz permite editar contenido de campaña; el formato aprobado queda bloqueado. Una pausa conserva el tiempo restante. La activación fija inicio y fin usando el saldo de tiempo. El trigger calcula el remanente al pausar. Los días son períodos de 24 horas de actividad. Al alcanzar ends_at, el selector deja de devolverla aunque el campo activo pueda seguir en true. No se identificó un cron específico que cambie ese campo al vencer.
- **Eliminación:** no se encontró una acción de borrado permanente en la gestión actual de campañas o solicitudes. Se puede pausar o editar. El antiguo componente AdsPanel contiene un botón de borrado y un máximo de cinco anuncios, pero no se encontró una ruta activa hacia él y usa acceso directo a una tabla cuyas escrituras de cliente se revocaron. No debe considerarse una función operativa actual. El borrado por cascada de claves foráneas no es una acción de negocio disponible desde la interfaz.
- **Banner principal:** se monta en el catálogo/inicio cuando se cumplen las condiciones de búsqueda y visualización. El banner comercial rota con otros elegibles. Si no hay campañas utiliza una presentación comunitaria de respaldo. El formato existe para gestión directa, no se ofrece en el formulario normal de solicitudes.
- **Menú lateral:** el identificador SQL histórico es footer. Se muestra como carrusel de patrocinadores junto a los filtros del catálogo, adaptado al ancho disponible. Puede tener imagen móvil y varias creatividades. Si no hay patrocinador, muestra una invitación a anunciarse.
- **Lista de productos:** tarjeta identificada como Publicidad con imagen, ubicación, título, descripción, marca, precio del producto y botón Lo quiero hacia una pestaña externa. No crea una solicitud de compra ni un chat. Se inserta en posiciones deterministas según filtros y página cuando hay al menos cuatro artículos disponibles para la inserción. El código contempla hasta dos anuncios en escritorio y uno en móvil. La búsqueda textual filtra por coincidencia de todas las palabras con título, descripción, marca o ubicación del anuncio. La paginación reserva espacio para patrocinados según el contexto.

### Selección y cobertura

El cliente envía ciudad, localidad, categoría y una semilla UUID a public_sponsor_slots. El SQL filtra activo, ventana temporal y, para campañas ligadas a solicitud, pago confirmado. La cobertura geográfica se representa con pares ciudad/localidad. Una localidad vacía cubre la ciudad; una lista vacía permite cobertura general. Las categorías se guardan como claves de catálogo y existe compatibilidad con categorías antiguas. En campañas de solicitud, show_on_home controla la inclusión cuando no se selecciona categoría; la campaña sigue sujeta a ubicación. La lógica de campañas directas heredadas permite categorías vacías o contexto sin categoría de forma más amplia.

El SQL ordena candidatos por hash de ID y semilla, toma hasta seis por ubicación publicitaria y ordena por posición. Los carruseles de banner y menú rotan cada 6,5 segundos cuando están visibles y no están detenidos por interacción. La semilla se conserva durante la carga de la aplicación; se cachean resultados por contexto durante 60 segundos. En lista hay filtrado y posiciones adicionales en cliente. No hay subasta, ranking por oferta, reparto garantizado ni control de frecuencia por persona.

Hay segmentación por ciudad, localidad y categoría. El Super Admin puede configurar hasta 100 pares geográficos y 20 categorías por campaña directa. La solicitud normal selecciona una ciudad, una localidad opcional y una categoría. No se encontró campo de departamento ni segmentación independiente por edad, intereses, subcategoría o audiencia personalizada. Elegir una ciudad no equivale a segmentar todo su departamento.

## 2. Modelo económico

La interfaz de solicitudes describe una coordinación de valor, duración y enlace de pago fuera del sistema. El Super Admin marca la confirmación, que se refleja en payment_confirmed_at. La campaña aprobada no debe activarse sin esa confirmación. No se encontró un importe de pauta, moneda de cobro, comprobante, identificador de transacción, conciliación automática ni tarifa fija almacenados para esa confirmación. El campo price de una tarjeta es el precio anunciado del producto. Las campañas directas sin solicitud pueden habilitarse por el Super Admin sin ese requisito de pago.

No existe saldo publicitario independiente, presupuesto total o diario, tarifa CPC/CPM, puja, factura ni débito por evento. Los créditos de publicaciones y las recargas son otro circuito. El tiempo activo se consume por reloj, aunque no se registren impresiones o clics. Al pausar se congela el tiempo restante, y al reactivar se calcula una nueva fecha de fin. No se cobran unidades monetarias por ese tiempo desde el código inspeccionado. No hay saldo publicitario insuficiente que bloquee eventos ni pausa por agotamiento de presupuesto. Cuando termina el tiempo deja de ser elegible para el selector.

Wompi dispone de funciones y rutas de recargas de créditos, con controles de entorno y configuración propios. No se encontró integración entre solicitudes de publicidad y órdenes o webhooks de Wompi. El código de disponibilidad tiene recargas pagadas deshabilitadas. No se inspeccionaron variables privadas de producción ni se realizó ningún pago.

## 3. Estadísticas y prevención de manipulación

| Dato | Comportamiento del código |
| --- | --- |
| Impresiones | Se observa al menos 50 % del anuncio durante 1 segundo con la pestaña visible. Un clic también marca seen. El conteo es orientativo y requiere consentimiento de métricas opcionales. |
| Clics | Se registra la interacción con el destino del anuncio, incluidos clics auxiliares en los componentes que los manejan. No se confirma que la página externa cargue o que haya una compra. |
| CTR | Clics divididos por impresiones, mostrado como porcentaje. No implica facturación. |
| Visitantes únicos | No hay contador de personas únicas. Un UUID aleatorio por carga de página sirve para deduplicación; recargar o usar otro dispositivo genera otra identidad. |
| Inversión y consumos | No se registran gasto, costo por clic, presupuesto o movimientos monetarios de pauta. Existen auditorías administrativas de acciones y agregados de eventos. |
| Repeticiones | El cliente mantiene conjuntos de vistos y clicados por campaña y ubicación durante la carga. SQL usa la clave visita/campaña/día/ubicación y solo incrementa los valores nuevos. |
| Clic del anunciante | No se encontró exclusión del propietario de la campaña. El envío de métricas usa la clave pública anónima incluso si el visitante tiene sesión. |
| Bots o actividad sospechosa | No se encontró clasificación de bots, validación de identidad del visitante, reputación de IP, firma de exposición ni detección específica de patrones fraudulentos. |

El consentimiento de métricas es independiente y está desactivado por defecto. Las señales DNT/GPC lo deshabilitan. Bloqueadores, rechazo del consentimiento, cierres de pestaña o fallos de red reducen los eventos observados. Los envíos se agrupan hasta 20 eventos, normalmente tras 15 segundos o antes ante un clic o lote lleno; se intenta enviar al ocultar/cerrar la página. Hay hasta tres fallos consecutivos antes de dejar de reintentar. El cliente limita su conjunto a 200 claves.

En SQL record_sponsor_metrics valida el lote, tamaño máximo de 24 000 bytes, ubicación, tipos, campaña activa y vigencia. Usa bloqueo asesor por UUID de visita, filas de visita con FOR UPDATE, clave única y sumas mediante upsert de agregados. El orden de IDs reduce conflictos de concurrencia. Una repetición con el mismo identificador no vuelve a sumar el mismo evento ese día. El presupuesto global de escritura para sponsors tiene valores iniciales de 300 unidades/minuto y 10 000/día, configurables en tabla por privilegios de base de datos. Usa bloqueo NOWAIT y descarta lotes si hay contención o se superan límites. El presupuesto se reserva antes de deduplicar; no representa gasto ni un límite de exposición. No hay garantía de registrar todos los eventos cuando se agota.

Estas defensas limitan duplicaciones accidentales y escritura excesiva. Un cliente puede crear UUID nuevos y llamar al RPC público; la verificación SQL no prueba una exposición humana real ni la segmentación recibida por ese visitante. Los contadores no son adecuados por sí solos como evidencia de cobro por clic válido.

## 4. Administración y configuración

| Actor | Capacidades |
| --- | --- |
| Usuario normal | Ver anuncios elegibles y abrir destinos. Puede solicitar una campaña si cumple los requisitos de cuenta. |
| Anunciante | Crear solicitudes, ver su historial y detalle, corregir cuando se solicita, consultar métricas y pausar/reactivar según estado. No modifica tarifas, confirma pagos ni aprueba. |
| Personal de operaciones | No se encontró un rol específico de operaciones publicitarias. Los permisos ordinarios de administrador no incluyen sponsors. |
| Administrador | La sección de patrocinadores está reservada al Super Admin en el cliente y mediante permisos SQL. No se encontró facultad ordinaria de aprobación o edición. |
| Super Admin | Con sesión administrativa válida y segundo factor puede revisar solicitudes, cambiar categoría al aprobar, preparar/editar campañas, confirmar manualmente el pago, activar o pausar, configurar segmentación, imágenes y fechas cuando aplican, y consultar estadísticas. |

Sin cambiar código se pueden modificar creatividades, textos, enlaces, ubicación, orden, cobertura, categorías, fechas de campañas directas y estado. Las estadísticas de administración admiten períodos de 7, 30 y 90 días. No se identificó un panel para tarifas publicitarias, presupuesto, saldo o CPC/CPM. Los paquetes de créditos configurables no son tarifas de publicidad.

## 5. Arquitectura técnica

### Datos y permisos

El esquema base de patrocinadores se amplía mediante migraciones. Las siguientes estructuras son las definidas localmente.

| Tabla | Columnas y relaciones relevantes |
| --- | --- |
| public.patrocinadores | ID UUID, texto, descripción, URL de imagen y enlace, activo, impresiones/clics acumulados, timestamps, placement, position, badge, button_text, destination, starts_at/ends_at, target_locations/target_categories, creative_assets, mobile_image_url. Las ampliaciones agregan request_id único, brand, price del producto, ad_city/ad_locality, payment_confirmed_at, ad_time_left y paused_by_advertiser. |
| advertising_requests | ID UUID, owner_id a auth.users, data JSONB, image_url, status, motivo, revisor, fechas y request_revision. La campaña referencia la solicitud mediante request_id. |
| advertising_request_resubmissions | request_id y reviewed_at como clave compuesta, motivo y revisor anteriores y fecha de reenvío. |
| sponsor_daily_metrics | sponsor_id, día, placement, impresiones y clics. Clave primaria compuesta por campaña/día/ubicación. |
| sponsor_visit_metrics | visit_id, sponsor_id, día, placement, seen y clicked. Clave primaria compuesta para deduplicar. FK a patrocinadores con borrado en cascada. |
| metric_write_budgets | Una fila por tipo de métrica, con ventanas, contadores y límites de minuto/día. El tipo sponsors comparte tabla con otras métricas, con contador separado. |
| staff_audit y email_outbox | Auditoría de cambios administrativos y cola de notificaciones, compartidas con otras funciones de la plataforma. |

Índices definidos incluyen sponsor_campaign_order_idx sobre placement/activo/position/id, sponsor_daily_day_idx sobre día/campaña, sponsor_visit_day_idx sobre día, índices de solicitudes por propietario o estado y fecha, además de claves primarias y unicidad de request_id. Las claves de métricas y solicitudes permiten relaciones y consultas acotadas. No se midieron planes de ejecución ni tamaño real de índices.

RLS se habilita para solicitudes, reenvíos, métricas y presupuestos. Se revoca acceso directo a tablas privadas a anon/authenticated. El acceso se realiza por funciones SECURITY DEFINER con comprobación de auth.uid o staff_require según operación. El permiso de patrocinadores se reserva al rol master, con sesión administrativa vigente y AAL2. El selector público y el registro de métricas tienen permisos explícitos para clientes públicos. La tabla patrocinadores pierde lectura/escritura directa de cliente en las migraciones posteriores; la función pública entrega solo campos seleccionados. La política del bucket sponsor-media limita operaciones autenticadas al permiso de patrocinadores.

### Funciones y flujo

- submit_advertising_request, resubmit_advertising_request y write_advertising_request validan y guardan solicitudes. Un bloqueo asesor por usuario protege los límites de envíos. Las revisiones y reenvíos usan versión y bloqueo de fila.
- my_advertising_requests y my_advertising_request devuelven solicitudes del propietario, estados de campaña y estadísticas del detalle.
- staff_advertising_requests, staff_review_advertising_revision, staff_approve_advertising_category y staff_prepare_advertising_campaign gestionan revisión y preparación. La aprobación invoca preparación del borrador y un trigger encola advertising_approved.
- staff_save_sponsor crea/edita campañas y valida datos, permisos, URL y versión updated_at. staff_toggle_advertising_campaign y my_toggle_advertising_campaign controlan estado. El trigger track_advertising_active_time conserva el remanente. Las actualizaciones con versión evitan sobrescribir cambios simultáneos.
- public_sponsor_slots entrega muestras elegibles. record_sponsor_metrics agrega eventos y reserve_metric_budget limita escritura. staff_sponsor_dashboard y staff_sponsor_report agregan estadísticas y tendencias; el informe individual del anunciante presenta 14 días.
- Triggers adicionales clear_advertiser_pause y queue_advertising_approval_email mantienen el origen de la pausa y la cola de correo. Los registros de auditoría no constituyen facturación.

La ruta /publicidad se monta en App.jsx. AdvertisingPage, AdvertisingPreview, AdvertisingPreviewFrame, AdvertisingSubmission y AdvertisingPerformance implementan formulario, vista previa, detalle y gráficos. MarketplaceApp integra HeroBanner, SponsorCarousel y ListingSponsoredCampaign/LocalSponsoredCard. publicSponsors.js carga, cachea y mide; metricsQueue.js agrupa. StaffConsole abre StaffSponsors, StaffAdvertisingRequests, StaffAdvertisingRequestDetail, StaffSponsorEditor, StaffSponsorTargeting y SponsorPerformance.

Los RPC se invocan mediante Supabase/PostgREST. No se encontró un endpoint Vercel dedicado a cobrar publicidad. /api/imagekit-auth autoriza subidas de imágenes de artículos y /api/email-dispatch procesa notificaciones compartidas. El formulario de anunciante reutiliza uploadArticleImage y sube a ImageKit en la carpeta de artículos del usuario; la URL devuelta se guarda en la solicitud. Las imágenes de edición directa del Super Admin se convierten a WebP y se guardan en el bucket público sponsor-media de Supabase Storage, con URLs públicas. También se admiten URLs HTTPS externas. La limpieza de archivos recién subidos y no guardados existe en el editor; no se identificó una limpieza integral de imágenes de solicitudes abandonadas en ese flujo.

El cron declarado en vercel.json llama /api/email-dispatch cada 15 minutos. El servidor sale sin enviar si el correo está deshabilitado y exige secreto para el cron habilitado. No se encontró cron publicitario de cobro, renovación o vencimiento. No se encontró canal Realtime dedicado a campañas o métricas; la actualización de selección usa consultas periódicas del cliente. El panel usa recargas explícitas y cambios de filtros. Los contadores de visita anteriores a 30 días se eliminan en lotes de hasta 5 000 al consultar el panel de estadísticas; los agregados diarios se conservan.

### Pruebas existentes

Los archivos tests/advertising-campaign-management.test.js y tests/advertising-requests.test.js cubren solicitudes, permisos, aprobación, estados, categoría, tiempo activo, pausa y métricas mediante SQL de prueba. tests/advertising-submission.test.js cubre reintentos y subida; tests/advertising-preview.test.js y tests/local-sponsored-preview.test.js cubren vistas previas e inserción. tests/sponsor-model.test.js cubre modelos y selección en cliente. tests/global-metric-budgets.test.js cubre límites y concurrencia de presupuesto. scripts/check-advertising-local.mjs, check-sponsors-local.mjs y check-metric-budgets-local.mjs son verificaciones locales adicionales. Esta revisión no ejecutó pruebas que escriban en bases de datos.

## 6. Recursos y escalabilidad

No se dispuso de telemetría operativa de Supabase, Vercel o ImageKit. No se midieron CPU, facturación de proveedores, transferencia, visitantes reales ni latencias de producción. La consulta GET descrita al inicio solo verifica una respuesta pública puntual.

**Lecturas.** Cada contexto ciudad/localidad/categoría usa una entrada de caché en memoria por carga de aplicación. Los componentes comparten la promesa y una respuesta de hasta seis campañas por ubicación. Los componentes montados refrescan cada 60 segundos con pestaña visible y también al recuperar foco si la caché expiró. Cambiar filtros genera nuevos contextos. La selección usa filtrado, hash y funciones de ventana sobre candidatos; muchas campañas elegibles pueden aumentar CPU y tiempo aunque el resultado sea pequeño. El catálogo normal realiza sus propias consultas. Ver anuncios no requiere invocar una función Vercel por impresión.

**Escrituras.** Un envío crea solicitud y referencia de imagen; aprobación crea campaña y puede encolar correo. Edición y pausa escriben campaña y auditoría. Cada lote de métricas puede actualizar el presupuesto global, insertar/bloquear filas de visita, actualizar agregados diarios y contadores de campaña. El límite global y la fila compartida pueden descartar eventos bajo presión. La limpieza de visitas antiguas ocurre durante consultas administrativas y añade escrituras en ese momento.

**Transferencia y almacenamiento.** Los recursos visuales viajan desde ImageKit, Supabase Storage o el proveedor de la URL externa. Hay imágenes adaptadas y carga diferida en varios componentes. Las URLs y creatividades agregan bytes al RPC; el navegador no descarga necesariamente todas las imágenes devueltas. Las solicitudes de ImageKit pasan por /api/imagekit-auth para autorización y cuota; la subida se hace al proveedor. La edición directa sube a Storage. El volumen depende de tamaño de archivo, caché, variantes y rotación. No hay cifras de CDN o almacenamiento real disponibles.

**Ejemplos estimativos, sin mediciones de tráfico.** Con 1 000 cargas de página y un contexto por carga, el orden de magnitud inicial es 1 000 consultas de selección si los componentes comparten caché. Si cada pestaña permanece visible 10 minutos con esos componentes montados, podrían ser unas 10 000 consultas en total, antes de cambios de filtros o foco. La cifra real depende de caché, pestañas ocultas y componentes montados. Con tres campañas distintas vistas por carga y sin clics serían hasta 3 000 eventos de impresión candidatos; solo se envían los consentidos y aceptados por los límites. Si 1 000 visitantes solicitan una imagen de 200 KB sin caché compartida, serían aproximadamente 200 MB de transferencia de imágenes. No es una previsión de costo ni un cálculo de visitas únicas.

Para miles de visitantes, los puntos sensibles son refrescos por pestaña, cambios de filtro, selección con ordenación por hash, contención del presupuesto global, crecimiento de filas por visita y tamaño de imágenes. Una cuota diaria de 10 000 eventos aceptables por defecto puede sesgar estadísticas antes de que se alcance el volumen de tráfico esperado. El rechazo silencioso de lotes protege recursos y reduce cobertura de medición. Las funciones de correo y firma de imágenes tienen su propio consumo de Vercel; no existe un servicio de pujas o cobro por evento.

## 7. Posibilidades de evolución para evaluación

| Posibilidad | Componentes reutilizables y trabajo que faltaría evaluar |
| --- | --- |
| Saldo publicitario en COP | Identidad de solicitante/campaña, historial de auditoría y patrones transaccionales existentes. Harían falta cuenta y libro de movimientos exclusivos de publicidad, conciliación y reglas comerciales aprobadas. No reutilizar el precio del producto como saldo. |
| Cobro por clic válido | Identificadores de campaña, eventos, deduplicación y bloqueos existentes. Harían falta definición de clic válido, prueba de exposición, controles contra suplantación, idempotencia duradera, cargo atómico y política de disputas. |
| Presupuesto diario | Campañas y controles de versión como base. Harían falta presupuesto autorizado, consumo monetario, límites diarios y transacciones concurrentes que impidan sobregiro. |
| Segmentación | Reutilizar target_locations, target_categories, catálogo y selector. Departamento requiere una fuente y relación geográfica explícita; podrían evaluarse subcategorías y compatibilidad con campañas antiguas. |
| Estadísticas | Reutilizar agregados diarios, gráficos y RPC del propietario. Definir alcance de visitantes únicos, privacidad, ventanas, retrasos y diferencia entre medición orientativa y facturable. |
| Prevención de fraude | Conservar deduplicación y límites globales. Evaluar señales verificables de servidor, exclusión de propietario, patrones repetidos, falsos positivos y retención proporcional. |
| Pausa por presupuesto | Reutilizar estados, control de versión y filtrado de elegibilidad. Haría falta decidir el momento del bloqueo y aplicar reserva/cargo de forma atómica, además de reanudación y reconciliación. |
| Tarifas administrables | Reutilizar el panel y permisos del Super Admin. Harían falta tarifas versionadas, moneda, vigencia, auditoría y aceptación del anunciante antes de cobrar. |

Son opciones técnicas para discutir. No se han aprobado precios, modelos de cobro, reglas antifraude ni nuevas funcionalidades.

## 8. Clasificación y límites

La clasificación indica el estado observado en código. «Funcional» significa que hay recorrido implementado y soporte SQL local; la confirmación de producción se limita a la evidencia pública indicada al inicio.

| Funcionalidad | Clasificación |
| --- | --- |
| Solicitudes, vista previa, revisión y reenvío | Implementada y funcional en código; rutas y referencias públicas desplegadas verificadas. Flujo autenticado remoto sin probar. |
| Banner, menú lateral y tarjetas patrocinadas | Implementada y funcional en código. Selector público verificado en producción para banner y menú; tarjeta sin muestra elegible en las consultas realizadas. |
| Ciudad, localidad, categoría y opción de inicio | Implementada y funcional en código. Segmentación de departamento no implementada. Reglas privadas y cobertura remota completa sin verificar. |
| Pausa, reactivación y duración activa | Implementada y funcional en código y SQL versionado. Sin prueba autenticada en producción. El tiempo no es un saldo monetario. |
| Confirmación de pago | Implementada parcialmente. Marca manual y timestamp; no conciliación, importe ni comprobante estructurado. |
| Impresiones, clics y CTR | Implementada y funcional como medición orientativa con consentimiento, límites y deduplicación por carga/visita. Sin verificación de escritura en producción. |
| Estadísticas del anunciante | Implementada y funcional en código con totales y barras de 14 días; Super Admin dispone de períodos de 7/30/90 días. |
| Prevención de fraude comercial | Implementada parcialmente mediante validación, deduplicación y límites. No acredita clics válidos facturables. |
| Visitantes únicos e inversión | No implementada. El UUID temporal y las cifras de clics no sustituyen estas métricas. |
| Saldo de publicidad, CPC/CPM, presupuestos y pausa por saldo | No implementada. |
| Tarifas de pauta desde Super Admin | No implementada. La pantalla de coordinación de pago es informativa y el precio visible de producto no configura una tarifa. |
| Wompi para publicidad | No implementada. Las rutas de recargas de créditos son independientes. |
| Borrado desde la gestión vigente | No implementada. El botón del antiguo AdsPanel es interfaz heredada sin ruta activa identificada. |
| Ejemplos y previsualizaciones | Implementada únicamente en interfaz para ejemplos de diseño. No generan campañas por sí solos; el envío confirmado utiliza el RPC real. |

## Referencias principales

- src/pages/AdvertisingPage.jsx, src/sponsors/advertisingRequests.js, advertisingSubmission.js, publicSponsors.js y metricsQueue.js.
- src/MarketplaceApp.jsx, src/components/HeroBanner.jsx, SponsorCarousel.jsx, ListingSponsoredCampaign.jsx y LocalSponsoredCard.jsx.
- src/staff/StaffSponsors.jsx, StaffAdvertisingRequests.jsx, StaffAdvertisingRequestDetail.jsx, StaffSponsorEditor.jsx y StaffSponsorTargeting.jsx.
- supabase/migrations/2026-10-15-sponsor-campaigns.sql y 2026-10-15-sponsor-storage.sql.
- supabase/migrations/2026-11-05-global-metric-budgets.sql, 2026-11-27-advertising-requests.sql y 2026-11-27-advertising-campaign-management.sql.
- supabase/migrations/2026-12-31-advertising-request-resubmission.sql, 2027-01-02-advertising-category.sql, 2027-01-03-advertising-active-days.sql, 2027-01-04-advertiser-dashboard.sql, 2027-01-05-advertiser-pause.sql y 2027-01-06-advertiser-days-left.sql.
- supabase/migrations/2026-12-01-product-taxonomy-03-writes.sql y 2026-10-14-staff-console.sql para compatibilidad de categoría y permisos.
- vercel.json, api/imagekit-auth.js, api/email-dispatch.js, api/wompi-checkout.js y server/wompi.js.

No se modificaron código, datos, migraciones ni configuración. No se ejecutaron despliegues, commits o instalaciones durante el diagnóstico.
