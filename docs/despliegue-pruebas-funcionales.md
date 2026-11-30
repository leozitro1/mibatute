# Flujo de desarrollo y despliegue de MiBatute

## Prueba local: búsqueda fija y cabecera plegable en app

- Solo en Inicio de la app instalada y su vista local `?app=1`. El mismo formulario de búsqueda se coloca mediante portal en la cabecera sticky: al bajar se desplaza fuera la fila del logo y la búsqueda queda arriba; al subir vuelve la cabecera completa. Perfil, otras vistas y navegador web conservan su comportamiento.
- Umbrales pequeños de dirección evitan parpadeo; trabajo agrupado en requestAnimationFrame con listener pasivo, sin renderizar React por cada scroll. ResizeObserver mide la fila real y la posición sticky conserva el espacio del documento, sin saltos por colapsar su altura.
- Mantiene el foco al buscar, no responde al scroll del teclado, bloqueo del cuerpo, diálogos abiertos ni zoom por pellizco; limita el rebote de iOS. Abrir notificaciones/configuración/salida muestra la cabecera completa. Limpia listeners, observador y frame al salir de Inicio. Respeta movimiento reducido.
- Pruebas unitarias sin navegador para dirección, umbrales, agrupación, medidas, teclado, modales, zoom, rebote, foco y limpieza. No agrega consultas, suscripciones, migraciones ni temporizadores periódicos. Sin commit ni deploy.

## Prueba local del 27 de noviembre: solicitudes de publicidad

- Envío en dos pasos: Revisar y enviar abre una ventana con imagen y todos los datos; Volver a editar conserva el formulario y solo Confirmar y enviar inicia subida/RPC. Bloquea doble confirmación y conserva imagen/identificador al reintentar un error de red. No marca éxito sin confirmación válida del servidor.
- El envío correcto reemplaza el formulario por `/publicidad?solicitud=UUID`, con resumen privado, estado y siguientes pasos. Recargar recupera el mismo registro; otra cuenta no puede leerlo. Ver mis solicitudes muestra solo el listado, y Crear otro anuncio reinicia el formulario por decisión expresa. La lectura puntual sustituye la recarga anterior del listado, sin sondeos adicionales. Cambiar de cuenta limpia el resumen y la confirmación pendientes.

- Enlace Publicidad al pie y página `/publicidad`, solo en desarrollo. Selector Menú lateral y Lista de productos; banner retirado de nuevas solicitudes, sin borrar campañas ni historial anteriores. Formulario, imagen, vista previa, enlace HTTPS, ubicación, categoría y fechas. Explicación de la ubicación, rotación y segmentación de cada formato. Precio del producto únicamente en la tarjeta de lista, diferenciado del costo de pauta. Usar ejemplo carga la muestra local sin enviar ni aceptar autorizaciones automáticamente.
- Vista previa Web / Móvil-app en escala 1:1: utiliza la tarjeta real del catálogo y la presentación real del carrusel lateral, sin sus consultas ni métricas. Marco local independiente con los estilos y breakpoints del catálogo; recorta el espacio del anuncio sin escalarlo y muestra sus medidas. En móvil emula la variante de app, incluyendo el bloque lateral horizontal. Contenido no interactivo; comunicación validada por origen/ventana y ResizeObserver sin sondeo. HTML del marco sin Google ni autenticación. Compilación independiente, veinte pruebas enfocadas y lint correctos por terminal; sin verificación visual automatizada.
- Ajuste web según las capturas aportadas: referencia de 252 px para menú lateral y 229 px para lista, sin escalar textos ni imagen. La vista web carga además la tipografía real del carrusel (encabezado normal, título 16 px y borde de 16 px) y conserva imagen cuadrada, descripción de dos líneas, marca, precio y botón de la tarjeta de lista. No cambia el catálogo ni la vista móvil, pendiente de sus propias capturas.
- La estructura del marco web conserva un primer bloque de filtros invisible antes del patrocinador, igualando los selectores del catálogo. Evita aplicar al anuncio el relleno, borde y dimensiones exclusivos de los filtros; la foto cuadrada ocupa el ancho real del cuadro. Usa el encabezado y alto de texto vigentes del carrusel, sin duplicar la etiqueta sobre el título. No modifica el modo móvil.
- Solicitudes reales en Supabase local, separadas de las campañas publicadas. Inicio de sesión y correo confirmado, cuenta activa y autorización específica obligatorios; tres pendientes y diez envíos por 24 horas como máximo. Reintentos con el mismo identificador no duplican registros. Imágenes reutilizan la subida con límites existente, sin proveedor nuevo.
- Mis solicitudes muestra cinco por página y la respuesta de revisión. Patrocinadores del Super Admin incorpora Solicitudes de pauta con filtro, paginación y revisión: aprobar, pedir cambios o rechazar con motivo. Solo Super Admin con sesión/MFA vigentes puede revisar; no puede revisar su propia solicitud. No se modifican decisiones anteriores ni se confían estados de aprobación del cliente.
- Esta etapa registra la aprobación, pero NO activa campañas, programa espacios ni cobra. Flujo propuesto: revisión, envío manual de enlace con valor/vigencia acordados, confirmación del pago y programación. La página informa que en la prueba no se envían enlaces ni se procesan pagos; Aprobada se muestra como pendiente de pago. Las solicitudes de cambios se resuelven enviando otra propuesta; edición, envío del enlace y activación pendientes de la siguiente etapa. No se ha cambiado el registro de usuarios, CAPTCHA, SMTP ni pagos.
- Migración `2026-11-27-advertising-requests.sql` aplicada únicamente en local. Si se decide publicar el flujo, requiere revisión, migración y habilitar explícitamente sus rutas/controles; no basta con desplegar esta prueba. Verificación por terminal, sin navegador ni capturas.
- 519 pruebas aprobadas; compilación y lint de módulos modificados correctos. Comprobación real con las cuentas locales: imagen, envío privado, reintento y denegación de aprobación al anunciante; solicitud e imagen temporales eliminadas al finalizar. Página y módulos responden HTTP 200 en el servidor local.

## Prueba local: publicidad dentro del catálogo

- Anuncio ficticio de Taller Vuelta identificado como Publicidad, con precio, ubicación, marca y enlace externo de prueba a Google. Posición pseudoaleatoria estable por visita, filtros y página: posiciones 3 a 10 en escritorio y desde la tercera hasta la penúltima en móvil/app. Solo en desarrollo; sin registros ni métricas de campaña.
- Escritorio reserva un espacio: once publicaciones reales y una publicidad, o doce publicaciones sin publicidad relevante. La migración `2026-11-26-catalog-ad-page-size.sql` modifica únicamente los divisores de conteo y paginación, conserva filtros/RLS y permite reaplicación. Aplicar después de la paginación actual del catálogo; no modifica los tamaños de móvil ni los clientes anteriores.
- No se oculta el duodécimo resultado después de cargar: pasa a la página siguiente. Se mantienen los totales de artículos reales y la misma consulta por página. Sin commit, deploy ni cambios en producción.

## Publicación autorizada del 26 de noviembre: etiqueta directa de Google

- El responsable solicita instalar directamente en el head la etiqueta GTM-53MT4CP9 de su captura, destinada a Analytics, y autoriza commit y deploy en main y el proyecto Vercel habitual.
- Sustituye la integración anterior con consentimiento por el snippet directo, sin cargar ambos. El snippet se carga al abrir la página, también en local, independientemente de la preferencia de métricas propias. No se declara consentimiento aplicado a Google ni aprobación jurídica de este cambio.
- 507 pruebas aprobadas y compilación correcta por terminal. Sin navegador, migraciones, cambios de Supabase, pagos o SMTP. La recepción en Analytics y las etiquetas publicadas en el contenedor requieren comprobación del responsable; no se han verificado desde la cuenta de Google.

## Entrega autorizada: favoritos y nombre del vendedor

- Responsable revisó en local y autoriza commit/deploy de limpieza de favoritos confirmados como vencidos/finalizados y presentación del nombre público completo del vendedor en una línea. Ficha de vendedor con acciones debajo para dar espacio al nombre y las insignias; nombres excepcionalmente largos permiten desplazamiento horizontal sin abreviaturas ni elipsis.
- Favoritos conserva el límite de diez y su almacenamiento por navegador; reservados permanecen guardados. Limpieza usa estados/fechas ya recibidos y no añade consultas de red. Datos de artículos ausentes no se adivinan.
- 507 pruebas aprobadas, compilación correcta y diff sin errores de espacios. Lint sin errores nuevos: MarketplaceApp conserva 12 errores y 5 advertencias, ProductDetail conserva 2 advertencias. Módulos nuevos sin errores. Esta entrega no requiere migraciones ni datos de prueba en producción.

## Propuesta local: limpieza automática de favoritos

- Retira de favoritos los avisos confirmados como entregados/vendidos/finalizados o vencidos, liberando su espacio dentro del máximo de diez. Conserva reservados y filas ausentes de una página del catálogo: la ausencia no acredita finalización. Se impide añadir un favorito ya finalizado desde el detalle.
- Usa los artículos y el detalle ya recibidos y el reloj local existente. Guarda únicamente el estado y las fechas de vigencia/actualización junto al favorito para reconocer su vencimiento aunque cambie de página. Reconoce republicaciones más recientes y evita sustituirlas por caché anterior. Sin consultas, canales ni temporizadores nuevos; favoritos siguen siendo solo de este navegador.
- Favoritos antiguos sin fechas se enriquecen cuando se recibe su artículo; no se hace una consulta adicional para averiguar el estado de avisos que no están cargados. Limpieza y persistencia conservan búsquedas guardadas y datos visuales del favorito.
- Ocho pruebas de favoritos/vencimiento, compilación y lint de módulos nuevos correctos; MarketplaceApp conserva sus errores previos sin errores nuevos. Sin commit ni despliegue.

## Entrega autorizada: reservas aceptadas y avisos de ayuda

- Responsable revisó en local y autoriza commit/deploy: ayuda de insignias/estado/tamaño con cierre automático de tres segundos, avisos de insignias centrados dentro de las tarjetas, texto de verificación manual sin la referencia a Registraduría, reservas aceptadas ocultas del catálogo a las 24 horas y solicitudes resaltadas en verde suave.
- Validación del conjunto: 502 pruebas aprobadas, compilación correcta y diff sin errores de espacios. Lint sin errores nuevos; MarketplaceApp conserva 12 errores y 5 advertencias, ProductDetail conserva 2 advertencias. Otros módulos nuevos/modificados sin errores.
- SQL de `2026-11-25-hide-accepted-after-day.sql` preparado con ocho comprobaciones, todas correctas en local. Aplicación en producción pendiente de confirmación del responsable antes de activar el dominio. No cambia el plazo inicial de 60 días ni la republicación de 30 días.

## Propuesta local del 25 de noviembre: ocultar reservas aceptadas tras 24 horas

- En el catálogo principal, ventas reservadas se ocultan 24 horas después de que el vendedor aprueba el chat/compra; la solicitud inicial del comprador no inicia el plazo. Donaciones se ocultan 24 horas después de elegir al beneficiario. Conserva el acceso desde perfil, rescates y enlaces de la transacción; completar la entrega mantiene las reglas anteriores. Cancelar la reserva limpia el plazo y permite volver al catálogo.
- Fecha límite calculada por triggers del servidor; el cliente no puede ampliarla ni reiniciarla editando el artículo. La aprobación utiliza su escritura actual, sin peticiones adicionales del navegador ni tareas periódicas. El catálogo filtra por fecha antes de contar y paginar y el reloj local existente oculta tarjetas cargadas al llegar al plazo.
- Migración `2026-11-25-hide-accepted-after-day.sql` aplicada solo en Supabase local. Las donaciones antiguas con fecha de reserva conocida usan esa fecha; si carecen de un registro fiable, reciben 24 horas desde la migración. Ventas existentes usan la fecha de aprobación del chat. Requiere migración antes de activar un futuro despliegue.
- Pruebas: límites temporales exactos, catálogo y filtros, compradores pendientes, aprobaciones reales, acceso al historial, cancelación y protección frente a cambios manuales de fecha. 502 pruebas del conjunto y compilación correctas; sin navegador ni cambios de producción.

## Entrega autorizada del 25 de noviembre

- Responsable revisó en local y autoriza commit/deploy: títulos con su escritura original en lista y destacados, sin duplicar Reservado debajo de la foto, diseño de catálogo definitivo sin alternador local, precio/Gratis junto al título tanto en Mis publicaciones como en Mis rescates, republicación de 30 días y avisos vencidos en gris con Republicar verde.
- Validación: 500 pruebas aprobadas, compilación correcta y lint sin errores nuevos. MarketplaceApp conserva 12 errores y 5 advertencias; ProductCard conserva 1 error. Módulos funcionales restantes sin errores. Diff sin errores de espacios; sin navegador.
- SQL `2026-11-25-republish-30-days.sql` preparado con ocho comprobaciones, todas correctas en local. Aplicación en producción pendiente de confirmación del responsable antes de activar el dominio. El aviso vencido de prueba permanece únicamente en local.

## Propuesta local del 25 de noviembre: republicar por 30 días

- Mis publicaciones muestra Republicar en avisos vencidos. Pide confirmación, bloquea doble envío y renueva el mismo artículo durante 30 días exactos, conservando fotos, solicitudes y fecha original. No reactiva el destacado ni descuenta créditos automáticamente; conserva las reglas actuales de cupos y autorizaciones de publicación. Reservas, conversaciones activas, revisiones y cuentas bloqueadas impiden la republicación.
- La fecha de vencimiento explícita la establece solo el servidor con un registro privado; el cliente no puede ampliarla ni cambiar la fecha de creación. Un reintento de una republicación ya confirmada no extiende la vigencia. Catálogo, solicitudes, cupos y borrado reconocen la nueva fecha; el plazo original de 12 horas para borrar sin retención no se reinicia.
- Migración `2026-11-25-republish-30-days.sql` aplicada solo en Supabase local. Requerida antes de desplegar un futuro frontend en producción. 500 pruebas del conjunto, compilación y lint de módulos modificados correctos; 28 pruebas de cuotas/vencimiento tras la comprobación adicional de retención. Sin navegador, commit ni deploy.
- Preparado únicamente en local el aviso Libros para donar - PRUEBA, de vendedor@example.com, con vencimiento pasado. Comprobación real bajo rol autenticado y con reversión: renovación exacta de 30 días; al terminar sigue vencido para revisión del responsable.

## Entrega autorizada: insignias y tarjetas del catálogo

- Responsable revisó en local y autoriza commit/deploy: contador del perfil sin avisos del sistema ya vistos, favoritos ocultos en reservados, dos insignias independientes siempre visibles (gris si falta el estado), sin marcos y con explicación al pulsar. En el perfil permanecen centradas; en detalle el escudo va junto al nombre y el registro debajo. Los iconos compactos del catálogo comparten fila también en móvil.
- Tarjetas sin categoría; ubicación verde encima del título, título en mayúsculas de una sola línea con elipsis, estado del artículo como texto bajo el resumen y fuera de la foto. Donaciones con solicitudes en amarillo suave; ventas con descripción de dos líneas en gris de igual altura. Espaciado reducido, acciones alineadas y precio centrado en móvil. Destacados adoptan título/ubicación sin añadir acciones.
- 498 pruebas aprobadas y compilación correcta. Lint sin errores nuevos: MarketplaceApp conserva 12 errores y 5 advertencias; ProductCard conserva 1 error; ProductDetail tiene 2 advertencias. Otros módulos modificados/nuevos sin errores. Sin navegador ni capturas.
- SQL de `2026-11-24-public-user-badges.sql` preparado con ocho comprobaciones, todas correctas en local. Requiere confirmar ejecución en producción antes de activar el dominio. No se copian a producción los seis registros ficticios creados para pruebas locales.

## Propuesta local: insignias de vendedor y cuenta

- Dos estados independientes: tienda discreta para Vendedor registrado (datos completos con consentimiento vigente) y escudo verde para Cuenta verificada (aprobación manual). Ambas insignias explican su alcance al pulsarlas; ninguna garantiza transacciones. En perfil/detalle se muestra texto y en tarjetas de catálogo iconos compactos. Las cuentas bloqueadas no muestran estos estados positivos.
- El catálogo añade solo un booleano al lote existente de usuarios públicos; sin consultas por tarjeta. Perfil/detalle sustituyen la consulta de verificación por una única consulta de ambos estados. Guardar el registro actualiza su insignia en el perfil. No se añaden documento, dirección ni teléfono a respuestas públicas.
- Migración `2026-11-24-public-user-badges.sql` aplicada únicamente en local; conserva la definición vigente de usuarios públicos y la privacidad de fotos. Dieciocho pruebas de insignias/contadores y compilación correctas. Publicación pendiente; incluye además los ajustes locales del contador del buzón y favoritos ocultos al reservar.

## Entrega autorizada: sincronización de notificaciones

- Responsable autoriza commit/deploy de avisos vistos entre dispositivos y caché local. 496 pruebas aprobadas, compilación correcta y lint de módulos nuevos/modificados sin errores nuevos; MarketplaceApp conserva sus 12 errores y 5 advertencias previos. Diff sin errores de espacios.
- SQL completo preparado en `/tmp/mibatute-produccion-notificaciones.sql`, con ocho comprobaciones de tabla, RLS, permisos, feed y acciones, todas correctas en local. Activación del dominio condicionada a confirmar su aplicación en producción; CLI sin sesión autenticada. Sin importar marcas locales antiguas automáticamente ni ejecutar avisos ficticios en producción.

## Propuesta local: avisos vistos entre dispositivos

- Avisos vistos de la campana asociados a la cuenta mediante registros mínimos de identificador/fecha, sin copiar texto ni fotos. El feed existente incorpora las confirmaciones mediante la clave indexada del usuario; refrescar o iniciar sesión no añade peticiones ni escrituras. El historial visible conserva sus diez filas y la caché local conserva hasta mil referencias.
- Marcar todas usa un RPC agrupado de hasta 300 eventos por petición; espera confirmación y no informa éxito si falla. Lecturas y marcas como no leído de avisos individuales reutilizan sus RPC existentes con la confirmación en la misma transacción. Se conservan permisos, reglas de visibilidad y contadores pendientes del buzón. Nuevas respuestas de soporte no heredan el visto de respuestas anteriores.
- Migración `2026-11-24-notification-bell-sync.sql` aplicada únicamente en local; requerida antes de activar un futuro frontend en producción. Reejecución segura, tabla sin acceso directo de clientes, aislamiento por cuenta y validación de lotes/fechas. Las marcas locales de navegadores antiguos no se importan automáticamente al servidor; la sincronización comienza con las acciones confirmadas tras instalar la mejora.
- 52 pruebas de avisos, caché, presentación y sincronización correctas, compilación y lint de módulos nuevos correctos. Sin navegador, commit ni deploy.

## Entrega autorizada del 24 de noviembre

- Responsable revisó en local y autorizó commit/deploy: contador de donaciones junto a publicaciones y postulaciones, tarjeta de identidad con foto de 100 px, aviso privado del registro con referencia al artículo 53, formulario móvil desplazable y X operativa, límite de medio salario mínimo y dos destacados visibles en el carrusel móvil.
- Validación del conjunto: 490 pruebas aprobadas, compilación y lint de módulos modificados correctos, diff sin errores de espacios. Sin pruebas de navegador.
- Migración del límite preparada para producción con ocho comprobaciones, todas confirmadas en local. Se requiere ejecución y confirmación del responsable en Supabase antes de activar el frontend; CLI sin sesión autenticada. Candidato Vercel sin dominio hasta completar ese paso.

## Propuesta local del 24 de noviembre: medio salario mínimo por artículo

- Regla comercial de ventas: 50 % del salario mínimo mensual configurado, sin auxilio de transporte, redondeado hacia abajo a pesos enteros. Para 2026: $1.750.905 / 2 → $875.452 COP. Referencia: Decreto 159 de 2026. Las donaciones, créditos y recargas no cambian.
- Formularios de creación/edición, validación del servicio y Cómo funciona comparten `src/config/salePriceLimit.js`. SQL usa `market_minimum_wages` con escritura revocada a clientes, helper por año colombiano y trigger contra inserciones/ediciones directas. Los RPC vigentes conservan sus otros controles y permisos.
- Cada año se debe verificar y agregar el salario oficial tanto a la configuración del frontend como a la tabla mediante migración; los límites se calculan automáticamente y las vigencias futuras se seleccionan desde el 1 de enero en Colombia. Sin valor nuevo se conserva el último valor confirmado: no se consulta internet ni se inventa el siguiente salario. El texto muestra el año de referencia.
- Migración `2026-11-24-half-minimum-wage-sale-limit.sql` aplicada únicamente en Supabase local. Requiere aplicarla en producción antes de activar un futuro despliegue. Veintiocho pruebas correctas: límites exactos, cambios directos, créditos/donaciones sin cambios, reejecución y cambio de año. Sin publicar.

## Entrega autorizada del 20 de noviembre

- Responsable autoriza commit y despliegue del conjunto revisado en local: confirmación de pausa, bloqueo de edición con interesados, tarjeta desplegable de identidad, icono junto al saldo, rescates compactos, búsqueda sin expansión relacionada, selección de todas las localidades fija sobre la lista desplazable y buzón que abre conversaciones de usuarios.
- Validación: 480 pruebas aprobadas, compilación correcta y lint de módulos modificados correcto salvo los errores previos de MarketplaceApp, comparados con HEAD. Sin pruebas de navegador.
- Antes de activar el frontend se requieren `2026-11-20-lock-article-editing.sql` y `2026-11-20-remove-related-search.sql` en producción. SQL combinado preparado con ocho comprobaciones de funciones, permisos y triggers. La CLI no tiene sesión autenticada; aplicación pendiente en el panel por el responsable. Preparar candidato sin dominio hasta confirmar este paso.

## Propuesta local del 20 de noviembre: retirar búsqueda relacionada

- Se retira el selector Relacionados/Específica y su estado de escritorio/móvil. El buscador utiliza solo los términos escritos, sin ampliación automática por conceptos. Las búsquedas guardadas anteriores ignoran el modo antiguo y se reconocen por sus filtros actuales, sin duplicarlas solo por ese cambio.
- Migración `2026-11-20-remove-related-search.sql` aplicada únicamente en Supabase local: modifica solo la expresión de expansión de la función vigente del catálogo y retira el helper relacionado. Conserva RLS, permisos, paginación y presupuestos de consultas; peticiones antiguas con `searchMode: related` usan términos directos.
- Quince pruebas de búsqueda/filtros móviles y compilación correctas. Cambios pendientes de revisión local, sin commit ni deploy.

## Propuesta local del 20 de noviembre: tarjeta solo para datos personales

- Tarjeta blanca únicamente en la columna de identidad/datos del usuario. El contacto, ubicación, verificación y registro del vendedor se despliegan desde el resumen con la ciudad/localidad guardadas del usuario, también en escritorio, sin línea separadora y con menos espacio bajo las estrellas. Foto, nombre y persiana permanecen dentro de la tarjeta también en la app móvil; la cabecera recupera la marca. Créditos, publicaciones, rescates y buzón conservan su disposición anterior.
- Compilación, lint de UserProfile y diecinueve pruebas de edición/avisos correctos. Conserva la confirmación de pausa y el bloqueo de edición con interesados preparados en local. Sin commit ni deploy.

## Propuesta local del 20 de noviembre: pausa y edición con interesados

- Perfil pide confirmación antes de pausar; cancelar no consulta ni modifica la base. Reactivar conserva el comportamiento anterior. La actualización comprueba propietario y estado anterior para no sobrescribir una reserva llegada mientras se confirmaba.
- Edición deshabilitada con ofertas/solicitudes actuales, comprador/ganador asignado o conversaciones activas. Consulta de propietario al abrir el editor y antes de guardar/subir fotos para cubrir formularios abiertos antes de llegar una solicitud. Si desaparecen todas las solicitudes/conversaciones activas y el estado admite edición, vuelve a permitirse.
- Migración `2026-11-20-lock-article-editing.sql` aplicada solo a Supabase local. Triggers bloquean cambios de contenido, precio, ubicación y fotos del propietario; las solicitudes serializan con las ediciones sobre el artículo. Pausar/reactivar y gestionar solicitudes no cambian contenido y siguen disponibles. Se conservan los controles anteriores de reservas y entregas y las correcciones administrativas de otras cuentas.
- Retirada de una foto mediante RPC propia: comprobación, borrado de referencia, portada y orden en una transacción; después se limpia el archivo externo. Una limpieza externa fallida informa del pendiente y no deja una portada apuntando a la referencia retirada. El borrado completo de publicación mantiene su flujo y sus reglas de cupos.
- Pruebas nuevas: cancelar/confirmar pausa, estado/propietario, bloqueo de textos/precios/fotos, editor desactualizado, aislamiento, retirada atómica de fotos y cascadas. Compilación y lint de los módulos de edición revisados correctos. Sin navegador ni cambios de producción; requiere aplicar la migración antes de un futuro despliegue.

## Entrega autorizada del 19 de noviembre: postulaciones, presencia y fotos

- Responsable revisó en local y autorizó commit/deploy del conjunto: lista de interesados con mensaje de ancho completo y controles discretos, solicitudes pendientes primero en el perfil con resaltado persistente y pulsación limitada, presencia privada dentro del chat y nuevas fotos de perfil optimizadas a 500 × 500 píxeles antes de subir.
- Validación del conjunto: 477 pruebas aprobadas, compilación correcta, lint de todos los archivos nuevos/modificados sin errores y diff sin espacios conflictivos. Conserva registro, cuotas y créditos; no activa recargas reales ni cambia CAPTCHA/SMTP.
- La migración `2026-11-19-chat-presence.sql` debe aplicarse y verificarse en el proyecto Supabase habitual antes de activar el nuevo frontend. El despliegue preparado sin dominio permite mantener la versión pública hasta completar ese paso. No se prueban publicaciones, pagos ni mensajes ficticios en producción.

## Propuesta local del 19 de noviembre: presencia en la conversación

- Punto verde/gris en la esquina superior derecha del avatar del interlocutor. Verde significa conversación abierta y visible con presencia confirmada; gris significa presencia no confirmada. No representa conexión global al sitio ni garantiza atención de la persona. Una desconexión abrupta puede tardar en reflejarse por detección de Realtime.
- Reutiliza el canal/socket de mensajes: chats abiertos usan el tema privado `mb:chat:<id>`, con Presence y Postgres Changes en el mismo canal. Solo publica identificador y `active: true` al entrar/volver; retira presencia al ocultar/cerrar. Sin polling, actividad de ratón, fechas de última conexión, escrituras de actividad ni funciones Vercel. Sí genera mensajes de Presence y autorización del canal al entrar/reconectar.
- Migración `2026-11-19-chat-presence.sql` aplicada solo en Supabase local. Solo participantes verificados y no suspendidos de chats abiertos pueden publicar/recibir presencia. Políticas restrictivas por prefijo, sin modificar los canales de avisos/soporte. Debe aplicarse antes de un futuro despliegue del frontend.
- Diecinueve pruebas de presencia/chat y compilación aprobadas; lint de componentes nuevos/modificados correcto. Prueba de integración por terminal con vendedor, comprador y tercera cuenta ficticios: verde mutuo, gris al ocultar/cerrar, retorno a verde, tercero privado rechazado y aislamiento frente al canal público del mismo nombre. Sin enviar mensajes de chat ni modificar datos de usuarios en producción. Sin navegador, commit, push ni deploy.

## Publicación autorizada del 18 de noviembre: favoritos y cupos

- Responsable revisó la propuesta local y autorizó commit y deploy en main y el proyecto Vercel habitual. Favoritos limitados a diez por navegador; bloque de créditos y cupos con persiana, iconos y contadores compactos.
- Migraciones de máximo de tres donaciones y retención de cupos aplicadas juntas, en una transacción, al proyecto Supabase habitual mediante el panel SQL autorizado expresamente. Tres funciones anteriores comparadas por huella antes de aplicar; siete funciones finales coinciden con las probadas. Tabla de metadatos privada con RLS y sin acceso directo de clientes; consulta de borrado autenticada, limitada al propietario. Ambos triggers habilitados.
- Eliminar un aviso activo dentro de doce horas libera el cupo; después se retiene diez días desde el borrado. Controles en servidor para ventas/donaciones, sin devoluciones de créditos por eliminar. Conserva publicaciones históricas y no reconstruye avisos ya borrados. No crea borrados, publicaciones ni cargos ficticios en producción.
- 466 pruebas y compilación aprobadas. Lint de módulos nuevos y componentes de publicación/cupos correcto; el lint general conserva 48 errores anteriores y diez advertencias. Comparación con HEAD de MarketplaceApp y UserProfile sin nuevos errores. Wompi, recargas reales, CAPTCHA y SMTP conservan su configuración.

## Propuesta local del 18 de noviembre: máximo de donaciones

- Migración `2026-11-18-donation-publication-limit.sql` aplicada solo en Supabase local. Máximo de tres donaciones activas por cuenta, incluidas pausadas, en revisión y reservadas; las reservas siguen ocupando espacio después de 60 días. Entregadas y vencidas sin reserva no cuentan. El borrado queda sujeto a la regla de doce horas descrita abajo.
- Control en servidor para inserciones, conversiones y reactivaciones, con bloqueo por propietario compartido con publicaciones/créditos. No permite precios distintos de cero ni ampliar este máximo con créditos. Conserva las publicaciones históricas por encima del máximo y permite editarlas sin añadir otras.
- Formulario, perfil y Cómo funciona explican el límite y la gratuidad obligatoria. No detecta automáticamente cobros ocultos en texto o chat; requieren reportes y moderación. Sin cambios en producción ni aprobación jurídica de borradores.
- Veintidós pruebas de reglas del mercado aprobadas, incluida la nueva cobertura del límite, conservación de historial, precio cero y aislamiento entre usuarios. Compilación y lint de los componentes revisados correctos.

## Propuesta local del 18 de noviembre: cupos tras eliminar avisos

- Migración `2026-11-18-deleted-publication-slots.sql` probada y aplicada solo a Supabase local. Eliminar un aviso activo durante las primeras doce horas libera el cupo; después lo retiene durante diez días desde el borrado, para ventas y donaciones. Entregados o vencidos que ya no ocupan cupo no crean una retención. No devuelve créditos de publicación/destacado.
- Registro privado de metadatos del servidor, sin título, texto, fotos ni teléfonos: autor, identificador, tipo, fecha original y fechas de borrado/liberación. Sin permisos de cliente. Fechas originales de registros existentes tomadas del recibo de publicación o del artículo; las nuevas se registran en servidor. No se reconstruyen borrados anteriores.
- Retenciones contadas en el estado y los guards de ventas/donaciones, con bloqueo común por propietario. La publicación de ventas adicionales mantiene el consentimiento y débito existentes; las donaciones no admiten ampliar el máximo con créditos. La liberación ocurre por comparación de fechas, sin cron.
- Confirmación de borrado con consulta autorizada al servidor, plazo y fecha aproximada de liberación en hora de Colombia; cancelar conserva el aviso en el perfil. Perfil muestra cupos retenidos y próxima liberación. Formulario y Cómo funciona explican ambas ventanas.
- Veintitrés pruebas de mercado y cinco pruebas de confirmación/pasos aprobadas. Incluyen frontera de doce horas, vencimiento de retención, ventas con crédito, escrituras directas, aislamiento, transacciones revertidas y conservación de publicaciones históricas. Compilación y lint de módulos nuevos/revisados correctos. Sin commit, push ni cambios en producción.

## Publicación autorizada del 5 de noviembre: presupuesto de consultas y métricas

- Migraciones catalog-query-budget y global-metric-budgets aplicadas juntas al proyecto Supabase habitual. Cuatro funciones originales comparadas y nueve comprobaciones posteriores positivas: cuerpos exactos, permisos/RLS, reservador privado y tres presupuestos correctos. MFA, créditos y cuota de subidas intactos. Sin visitas, métricas ni operaciones de prueba en producción.
- Catálogo con filtros acotados; métricas con 300 unidades por minuto y 10.000 por día de Colombia para cada tipo, compartidas por toda la web. Tres contadores privados y rechazo inmediato ante contención. Puede omitir estadísticas; no bloquea navegación/publicaciones ni constituye un techo de facturación.
- Plazos de red compartidos para imágenes, listas vacías rechazadas, DELETE omitido para archivos ausentes y Bearer de correo validado antes de consultar. Sin nuevos servicios, RPC de cliente ni cron; la reserva añade trabajo corto dentro de la RPC existente.
- 433 pruebas, compilación y lint aprobados; concurrencia real en base PostgreSQL temporal retirada. Commit y despliegue autorizados en main y el Vercel habitual, sin push ni pruebas de navegador. Editor SQL remoto usado únicamente para administración autorizada. Detalles y huellas en revision-consumo-2026-11-05.md.

Decisión del responsable: trabajar en la rama main y en la carpeta habitual, publicar en el mismo proyecto de Vercel y en https://www.mibatute.com. Publicar el conjunto completo de los cambios autorizados tras probarlos. No crear ramas, checkouts alternativos o entregas parciales que oculten funcionalidades, salvo petición explícita.

## Entrega completa del 19 de octubre de 2026

- Se integraron en el código activo todos los módulos del trabajo legal y operativo: seis páginas del pie, datos del responsable, Gmail temporal, cookies/preferencias, registro de pruebas con elecciones separadas, solicitudes de datos, seguimiento interno y cierre/reapertura de soporte.
- Registro de pruebas habilitado. La nueva elección se registra en el servidor con source=testing y una versión inmutable del borrador. No se inventan elecciones de cuentas anteriores ni se presenta la versión como aprobación jurídica final.
- El trigger estricto capture_registration_consent no se instala automáticamente con la infraestructura. El script de publicación definitiva lo instalará solo tras resolver los pendientes. El trigger no bloqueante capture_testing_registration registra las elecciones válidas de clientes nuevos, sin cerrar el registro de clientes anteriores.
- LEGAL_READY y LEGAL_APPROVED continúan false. El borrador se publica para que el equipo legal pueda revisarlo en el sitio real. Una versión registrada como draft no se puede habilitar como definitiva: se requiere una versión nueva.
- Solicitudes de datos: formulario con radicado para usuarios autenticados, correo para quien no tiene cuenta, panel compartido con MFA, asignación, notas privadas, verificación, respuesta final y registro manual de correo. No envía correos ni borra datos automáticamente.
- Soporte: 500 caracteres, hilos compartidos para admin/superadmin, ocultamiento por el usuario que conserva historial del personal, cierre y reapertura. La simulación de conservación solo consulta, sin borrar.
- Wompi y recargas permanecen deshabilitados con Próximamente. Los saldos existentes y los flujos del mercado conservan sus reglas; no se regalaron créditos ni se ejecutaron pagos.
- Las métricas opcionales respetan la elección del usuario, DNT y GPC; retirar descarta la cola. Todas las rutas legales tienen acceso directo en Vercel.

## Base de datos de producción

Se preparó una sola transacción con legal-foundation, data-rights-workflow, support-closure-preview, testing-registration y la versión de borrador 2026-10-19.2. La comprobación confirmó data_rights_requests existente, trigger estricto ausente, captura de pruebas activa y cero versiones finales habilitadas. Se compara la huella de las 17 funciones contra las definiciones probadas.

El entorno local conserva el trigger estricto de pruebas anteriores. Su desactivación fue autorizada por el responsable, pero la revisión automática no pudo completar esa acción por límite de uso. No se desactivó mediante otra vía ni como efecto de estas migraciones. Ese bloqueo local no existe en producción.

## Conservación del trabajo anterior

El contenido preservado en drafts/legal-review se reintegró en el código activo con ajustes para registro funcional y estado de borrador. La copia inactiva se retira; su versión original sigue recuperable en el commit befb4a6 y en el respaldo git de seguridad. No aplicar automáticamente ese stash antiguo sobre los archivos actuales.

## Validación

227 pruebas pasaron, incluida captura de elecciones de pruebas sin falsas aprobaciones, registro, rutas legales, MFA, aislamiento, solicitudes, cierre de soporte, mensajes de 500 caracteres y checkout deshabilitado. Compilación y lint de los módulos nuevos/modificados sin errores. No se crearon cuentas ajenas, pagos ni solicitudes ficticias en producción.


## Entrega del 20 de octubre: reglas de ventas y donaciones

El responsable autorizó publicar el conjunto probado en local en main y el mismo dominio. Las migraciones `2026-10-20-donation-daily-quota.sql` y `2026-10-20-publication-credits.sql` se aplicaron juntas en una transacción al proyecto de producción existente. La verificación posterior confirmó **8 de 8 funciones idénticas** a las probadas en local, RLS de recibos activo, escrituras de recibos revocadas al cliente, ejecución de publicación revocada al anónimo y trigger de control instalado. Continúan cero versiones legales finales habilitadas.

- Hasta 3 ventas activas gratis; una nueva adicional requiere confirmar 1 crédito. Pausadas/reservadas cuentan; entregadas o vencidas liberan espacio, salvo las reservas pendientes de finalizar. Se conserva el límite general previo de 20 publicaciones activas.
- Dos postulaciones gratuitas por ventana móvil de 24 horas; una adicional requiere 1 crédito, con máximo de 3 pendientes. El historial impide recuperar gratuidades cancelando o recibiendo un rechazo. Se conservan las devoluciones/retenciones de las solicitudes adicionales.
- Destacar requiere otro crédito y tiene protección contra escrituras directas. Los reintentos de publicación/destacado no duplican el débito. Las publicaciones anteriores no reciben cargos retroactivos.
- «Cómo funciona» incluye pasos, costos, seguridad del chat y paquetes propuestos; la cabecera muestra BETA. Las recargas y los botones de compra siguen deshabilitados; no se alteraron los precios del checkout inactivo ni se ejecutaron pagos.
- **241 pruebas**, compilación y lint de los módulos funcionales modificados pasaron. La prueba contra la base local de venta adicional/destacado/reintentos se revirtió completamente. En producción se verificaron definiciones y permisos, sin crear publicaciones ni descontar saldos de usuarios para pruebas.


## Entrega del 21 de octubre: administración y publicación guiada

El responsable autorizó commit en main y producción en el proyecto Vercel habitual, con todos los cambios preparados en local.

- Administración: campana, contadores y puntos por publicaciones por revisar, reportes pendientes, solicitudes de datos y conversaciones sin leer por administrador. Un único canal privado reutilizado y consultas agrupadas, sin sondeo periódico. Filtro Todos/abiertos/cerrados en el buzón y regreso al listado con estilo de botón.
- Reportes: la vista de publicación reutiliza el detalle público completo en modo de revisión. El nombre del vendedor abre su ficha para quienes tienen permiso de usuarios; desde allí se prepara un mensaje con referencia al artículo, sin enviarlo automáticamente.
- Publicación: elección explícita Venta/Donación, fotos, artículo, ubicación y revisión final; validación por paso y conservación del borrador al retroceder. El precio máximo sigue en $500.000 COP por venta.
- Fotos: ajustar la imagen completa, alejar y conservar proporción con márgenes. Flechas de orden y primera foto como portada al crear/editar. En edición, datos, posiciones y alias de portada se guardan en una sola transacción; mover las fotos del borrador no hace escrituras remotas.
- Destacado opcional al publicar: confirmación del total, saldo suficiente y débito conjunto de 1 crédito para destacar una publicación gratuita, o 2 si también corresponde pagar una venta adicional. Recibos y libro de movimientos existentes, reintentos sin duplicar cargos y reversión completa ante fallos. Wompi y compras de recargas continúan deshabilitados.
- Cómo funciona: mercado de pulgas digital, ventajas frente a otras plataformas, papel de MiBatute como puente de contacto, privacidad y seguridad de pagos/entregas, con conservación de obligaciones legales. Son explicaciones operativas; no se aprobó una versión jurídica definitiva.

Las cinco migraciones aplicadas en una sola transacción de producción fueron `2026-10-20-staff-attention.sql`, `2026-10-20-support-inbox-status-filter.sql`, `2026-10-20-staff-article-preview.sql`, `2026-10-20-publish-with-highlight.sql` y `2026-10-21-article-photo-order.sql`. La verificación posterior confirmó **6 de 6 cuerpos de función idénticos** a los archivos probados (MD5), ejecución anónima revocada, permisos autenticados correctos y 6 triggers de invalidación instalados. Las APIs previas de publicación y buzón conservan sus firmas.

Validación: **271 pruebas** aprobadas, compilación correcta y lint sin errores en los archivos revisados (persisten dos advertencias de dependencias de efectos en ProductDetail). Pruebas de navegador en local para publicación de venta/donación, recorte/ajuste, avance y regreso, selección del destacado, orden y vista de portada, ficha del vendedor y mensajes preparados. No se crearon publicaciones, mensajes ni cobros ficticios en producción para comprobar la entrega.


## Entrega del 21 de octubre: ciudades y localidades

- Nuevo menú «Ciudades y localidades», exclusivo del superadmin. Permite añadir ciudad con primera localidad, agregar localidades, activar y desactivar ciudades. No permite eliminar ni renombrar ubicaciones de publicaciones existentes. La última ciudad activa queda protegida; cambios concurrentes de configuración se serializan y cada modificación queda en auditoría.
- El catálogo de Supabase sustituye las listas fijas en registro, perfil, publicación/edición, buscador, filtros y segmentación/estadísticas del equipo. Las ubicaciones inactivas se conservan en el catálogo histórico del equipo; los selectores públicos usan las activas. Un único catálogo compartido en memoria, con caché de cinco minutos y comprobación al volver a la pestaña, sin sondeo ni otro canal Realtime. Los errores conservan el último catálogo válido.
- Desactivar retira una ciudad de los selectores públicos. La base de datos también rechaza nuevas publicaciones o cambios de ubicación hacia ciudades inactivas o localidades ajenas. Las publicaciones previas y sus datos se conservan y pueden editarse sin cambiar su ubicación original. Registro y funciones existentes siguen habilitados; pagos continúan deshabilitados.
- Migración: `2026-10-21-location-catalog.sql`, aplicada en la base local y producción. Se verificaron cinco de cinco cuerpos de función idénticos, permisos de ejecución, RLS, escrituras directas revocadas y trigger de ubicación habilitado. Producción conserva solamente Bogotá activa, con cuatro ciudades configuradas y 34 localidades; ninguna ciudad se activó en producción como prueba.
- Validación: 283 pruebas aprobadas y compilación correcta. Lint sin nuevos errores; los diagnósticos existentes en MarketplaceApp, Navbar y UserProfile no aumentan. Navegador local: menú/formularios de superadmin, activación y desactivación de Cali (restaurada inactiva), catálogo en el buscador y formularios en una columna sin desbordamiento horizontal a 432 px de ancho real. Medellín conserva el estado local elegido por el responsable.


## Entrega del 21 de octubre: editor de ciudades y localidades

- Cada ciudad tiene «Editar», con formulario para añadir localidades, corregir nombres sin uso y quitar/recuperar localidades existentes. Quitar es reversible: conserva los registros y el historial, retira la localidad de los selectores públicos y bloquea nuevas publicaciones en ella. El equipo mantiene sus opciones históricas para consultar publicaciones previas.
- Los nombres con publicaciones, perfiles, historial administrativo, métricas o campañas no se renombran. Para corregir el nombre de una ciudad sin uso debe desactivarse primero. Una ciudad activa conserva al menos una localidad disponible; una ciudad inactiva sin localidades disponibles no puede reactivarse hasta recuperar o añadir una. Los controles se verifican en servidor con MFA/sesión de superadmin y registro en auditoría.
- Migración `2026-10-21-location-editing.sql` aplicada en local y producción. Verificación: cinco de cinco funciones coinciden con los cuerpos probados, permisos de ejecución correctos y 34 localidades disponibles conservadas en producción. No se alteraron nombres ni se retiraron localidades en producción como prueba. Se mantiene la caché compartida de cinco minutos sin sondeo ni canales nuevos.
- Validación: 287 pruebas aprobadas, compilación correcta y lint limpio en los módulos nuevos de edición. Navegador local: apertura/foco del editor, retirar y recuperar Comuna 22 de Cali (restaurada disponible), confirmación en el editor y sin desbordamiento horizontal a 432 px de ancho real. Se respetaron los estados de ciudades elegidos por el responsable en local.


## Entrega del 21 de octubre: selector de ciudad con diseño propio

- Selector compartido para ciudades en buscador, registro, perfil, publicación/edición y administración. Botón y lista con diseño de MiBatute, selección marcada, opciones deshabilitadas, desplazamiento y capa superior para evitar recortes en ventanas. Conserva el catálogo y los manejadores existentes, sin consultas adicionales ni cambios de base de datos.
- Mantiene la validación y los datos del formulario mediante un control nativo oculto; la interacción visible usa combobox/listbox, flechas, inicio/fin, búsqueda por prefijo, Enter, Escape y Tab. Cierra al cambiar foco, pulsar fuera o desplazar la página.
- Validación: compilación y lint de los módulos funcionales sin errores nuevos. Navegador local con el componente real: obligatoriedad del formulario, selección por teclado y ratón, Escape sin cambiar el valor, clic fuera y selección dentro de un diálogo nativo. En el buscador a 432 px reales, la lista mide 240 px y queda dentro de pantalla; se restauró el tamaño del navegador y se eliminó la página temporal de pruebas.


## Entrega del 22 de octubre: privacidad de los datos del operador

- A petición del titular, se retira el bloque de identificación personal que se repetía en las páginas legales, incluida Privacidad. Se muestra únicamente el canal de correo con asunto para solicitar información del responsable. Nombre, identificación, dirección y teléfono ya no forman parte de la configuración distribuida al navegador; el apoyo administrativo también usa una denominación genérica.
- La identificación del responsable queda expresamente pendiente en LEGAL_REVIEW. LEGAL_READY y LEGAL_APPROVED permanecen false; esta presentación del borrador no se considera cumplimiento de la información exigida por el artículo 2.2.2.25.3.1 del Decreto 1074 de 2015. Solicitar los datos por correo no sustituye ese requisito. Debe resolverse con revisión jurídica y canales de contacto adecuados antes de aprobar los documentos definitivos.
- No se alteran consentimientos ni documentos históricos inmutables de la base de datos; no se activa una nueva versión definitiva ni se modifican registro, pagos o SMTP. La retirada del sitio actual no borra copias históricas ni el historial de Git.
- Validación exclusivamente por terminal: compilación correcta, lint sin errores en los módulos modificados, nueve pruebas de infraestructura legal/registro de pruebas aprobadas y análisis del artefacto dist sin los datos personales retirados. No se abrió el navegador ni se tomaron capturas.


## Entrega del 22 de octubre: canal único de contacto

- El canal vigente es el buzón info del dominio mibatute.com; sustituye los contactos anteriores. Botones de correo construyen la dirección al pulsar, sin mostrarla completa ni incluir mailto en el HTML inicial. Dificulta rastreo básico, sin impedir extracción por un rastreador avanzado. No se comprobó recepción ni se enviaron correos.
- Los avisos históricos conservan su contenido almacenado; la interfaz sustituye los antiguos contactos de MiBatute por el botón vigente. Los avisos nuevos usan una referencia genérica al canal. La migración contact-channel se aplicó en local y producción, preservando permisos, propietario y configuración de las dos funciones administrativas. No modifica sanciones ni crea mensajes de prueba.
- 33 pruebas aprobadas, compilación correcta y lint limpio en los componentes de contacto revisados. El artefacto no contiene las direcciones completas del contacto anterior ni actual, ni los datos del operador retirados. No hubo pruebas de navegador local ni capturas; se usó el editor administrativo de producción para aplicar la migración.
- Wompi sigue deshabilitado, la recepción del nuevo correo y la revisión jurídica continúan pendientes.


## Entrega autorizada del 23 de octubre: precios y correos de actividad

- Precios propuestos unificados en Cómo funciona y Pagos/devoluciones: 1 crédito por $2.500 COP, 3 por $7.000 y 5 por $11.000, con cálculo común de descuentos. Recargas y Wompi permanecen deshabilitados. No se modifican precios del circuito inactivo ni saldos.
- Administración de la página, exclusiva del superadmin con MFA y sesión vigente: interruptor general, ocho tipos, presupuesto de 1–80 intentos por ventana móvil de 24 horas (50 inicial), contadores y procesamiento manual limitado. Autenticación comparte la cuota externa y conserva su propio flujo.
- Cola de eventos transaccional, por destinatario confirmado, sin backfill y sin avisos duplicados por reintento; apagar descarta pendientes y las entregas inciertas no se reenvían automáticamente. Trabajador protegido y desactivado por variable de entorno. Cron de 15 minutos, máximo tres pendientes; apagado no consulta la base ni envía correos.
- Diez ejemplos ficticios del mismo HTML/texto del envío, con seguridad según contexto, sin recursos externos y con vista móvil/escritorio desplegable. La publicación creada ofrece destacado por $2.500 COP; compra y regalo/compensación tienen controles independientes. No se enviaron correos reales ni se habilitaron pagos.
- Migración email-notifications instalada en producción: siete de siete funciones comparadas con las probadas, cinco triggers (sin Wompi aún), tablas con RLS y privilegios directos revocados al cliente. Estado inicial: apagado, tope 50, cero mensajes en la cola. No se crearon compras, sanciones ni eventos ficticios en producción.
- 297 pruebas generales aprobadas y comprobación adicional del procesador inactivo, compilación y lint de los módulos funcionales sin errores. Sin navegador local ni capturas. La revisión jurídica y la configuración de envío/recepción real siguen pendientes.


## Propuesta local del 27 de octubre: conversaciones de usuarios en el buzón

- Tercera subpestaña con ventas y rescates de los que la cuenta es participante. Consulta privada de 12 filas, sin cuerpos de mensajes ni datos de contacto; mantiene chats cerrados mientras existe el artículo. Consulta al abrir/actualizar/cambiar de página y reutiliza señales existentes, sin canales adicionales ni sondeo periódico.
- Apertura por identificador de conversación para no confundir al comprador histórico con una reserva posterior. Consultar un pendiente desde esta lista no aprueba la compra; las reglas existentes mantienen los chats pendientes/cerrados y las entregas en solo lectura. Eliminar el artículo conserva la eliminación en cascada existente y lo retira de la lista.
- Marcar avisos de la campana como leídos oculta los globos del perfil, las subpestañas y los contadores de avisos de artículos, conservando los mensajes y sus recibos. Un evento posterior vuelve a activar su aviso; las confirmaciones se conservan en el historial local disponible.
- Migración profile-chat-history instalada solamente en Supabase local. Producción no modificada. 50 pruebas dirigidas aprobadas y compilación correcta. Comprobación por terminal, sin navegador ni capturas; servidor local en 127.0.0.1:5174. Pendiente revisión del usuario, sin commit ni deploy.


## Propuesta local del 27 de octubre: checkout Wompi Sandbox

- El usuario configuró las cuatro llaves Sandbox en el archivo local ignorado por Git. Se comprobaron prefijos sin mostrar valores. Se habilitó el checkout únicamente para desarrollo, con Supabase y origen de retorno en loopback; producción conserva PAID_TOPUPS_ENABLED=false y no recibió cambios.
- Paquetes vigentes en servidor y UI: 1/$2.500, 3/$7.000 y 5/$11.000 COP. Nueva migración de precios preserva importes y referencias anteriores; un pendiente antiguo no sustituye una cotización nueva con otro precio. También conserva estados terminales para preparar una referencia nueva tras un rechazo.
- En local el usuario abre el widget oficial de Wompi, sin redirección a localhost para evitar el 403 de CloudFront. Al recibir el identificador del widget se consulta la transacción desde el servidor, contrastando propietario, referencia, moneda, importe y estado; únicamente APPROVED abona mediante la función idempotente. Un aprobado ya registrado se consulta sin volver a llamar al proveedor. No hay sondeo periódico: retorno o comprobación manual. Eventos firmados conservan el circuito de confirmación y registran rechazos sin abonos.
- La base local tiene la opción administrativa de créditos ficticios de Sandbox; se reinició solo PostgREST para cargarla. Esto no se configuró en producción. La prueba SQL de precio, abono y repetición se revirtió en su totalidad; no se crearon pagos de prueba contra Wompi desde las herramientas.
- Se verificaron 302 pruebas generales, compilación y lint de los módulos del checkout sin errores. El artefacto del navegador no contiene las claves privadas configuradas. Servidor local reiniciado en 127.0.0.1:5174; el checkout responde 401 sin sesión, como corresponde. Sin pruebas de navegador ni capturas; pendiente la prueba manual del usuario en el checkout Sandbox. Sin commit ni deploy.


## Avisos persistentes de recargas (local, 27 de octubre)

- Migración `2026-10-27-wompi-inbox-receipts.sql` aplicada solo en Supabase local: una recarga aprobada y efectivamente abonada crea un recibo privado en Avisos del sistema. Incluye créditos, importe y referencia; Sandbox se identifica como simulación. Conserva fechas de recargas anteriores.
- Verificar de nuevo no duplica el aviso ni restaura uno eliminado. La notificación se genera desde el recibo, evitando un segundo aviso genérico por el mismo abono. No requiere consultas periódicas ni depende del envío de correos. Ocho pruebas de Wompi y recibos aprobadas. Sin commit ni deploy.


## Contador de aperturas (local, 27 de octubre)

- Solo se registra al abrir ProductDetail, nunca en tarjetas. Excluye propietario y cuentas admin/master en servidor; la vista de auditoría ni siquiera solicita el registro. Invitados usan un identificador aleatorio de sesión, sin IP ni datos de contacto; usuarios identificados se deduplican entre sesiones durante 24 horas.
- Cache de sesión y memoria evita peticiones repetidas. Un RPC directo a Supabase por apertura elegible; ninguna función Vercel ni sondeo periódico. Totales separados de articulos para evitar triggers de negocio o emisiones realtime. Los totales viajan en la consulta existente mediante relación de PostgREST.
- Solo propietario y staff autorizado leen totales, junto al temporizador en sus publicaciones y en el detalle de auditoría. Valores orientativos desde la instalación, sin reconstruir visitas históricas. Tabla temporal de deduplicación con limpieza ocasional acotada y borrado en cascada al eliminar artículo.
- Migración article-views aplicada únicamente local. Dos pruebas específicas de permisos, exclusiones y deduplicación aprobadas; compilación correcta. Sin navegador, commit ni deploy.


## Publicación autorizada del 27 de octubre de 2026

- El usuario autorizó commit y deploy completos en main y el proyecto Vercel habitual. No se crean ramas, previews ni otro dominio.
- Comprobaciones finales: 307 pruebas aprobadas, compilación y git diff --check correctos; artefactos sin secretos de la configuración local. Los archivos .env locales siguen ignorados y fuera del despliegue.
- Migraciones aplicadas en una única transacción en el proyecto Supabase mibatute (sgxzjggxlswvpedrosck): base de recargas Wompi (ausente previamente), precios vigentes, historial privado de chats, avisos persistentes de recarga y estadísticas de aperturas. Verificación posterior: las cinco comprobaciones de historial, vistas, avisos, guardia legal y ausencia de abonos Sandbox resultaron verdaderas.
- La nueva tabla de recargas conserva la guardia legal existente; no se activa el consentimiento estricto de registro ni se modifica el correo o SMTP. PAID_TOPUPS_ENABLED permanece false. El checkout Sandbox queda exclusivamente local y no se suben sus llaves.
- Incluye todos los ajustes revisados en local: conversaciones del buzón, globos contrastados, correos de recarga, últimas cinco recargas, nuevas recargas, textos e iconos, alineación de controles, disposición móvil de listas y filtros y títulos de destacados por categoría.


## Entrega autorizada del 28 de octubre: controles y publicaciones

- Publicación completa en main y el proyecto habitual, autorizada tras revisión local. Incluye filtro de contactos en título/descripción, avisos en formularios/normas y reglas de palabras/frases administrables únicamente por superadmin con MFA. Sin sanciones automáticas ni OCR de fotos.
- Migraciones account-input-limits y publication-text-rules aplicadas juntas en producción: celular suministrado de 10 dígitos al registrar, compensaciones administrativas de 1–3 créditos con auditoría/idempotencia, tabla privada de reglas y guard de publicación. No modifica datos históricos ni saldos.
- Saldo con animación de 10 segundos al aumentar, respetando movimiento reducido. Estado del producto con seis rangos, guía al crear/editar, colores y explicación en detalle; nota del publicador mediante icono de ayuda.
- Compartir junto a Reportar: opciones nativas o copia/enlace seleccionable. URL limpia sin parámetros de pagos ni datos privados. Apertura del artículo compartido mediante la consulta de catálogo existente, incluso fuera de la primera página, respetando RLS y estado.
- Diagnóstico de configuración de correos restringido al superadmin, sin valores secretos ni envío durante la comprobación. Las cinco variables de producción están presentes; recepción de correo aún pendiente de confirmación. Cron y topes vigentes conservados.
- 317 pruebas aprobadas y compilación correcta. Sin pruebas en navegador local ni capturas. Wompi y recargas reales conservan el bloqueo de producción; la revisión jurídica sigue pendiente.


## Segunda entrega autorizada del 28 de octubre: tamaños, impacto y donaciones

- Tamaño opcional pequeño/mediano/grande en creación, edición, resumen y detalle; también se conserva al reordenar fotos y se muestra en la vista del admin. Sin estimaciones de peso.
- Detalle compacto: estado con ayuda a la izquierda, tamaño con ayuda a la derecha; ubicación junto a vistas privadas y días restantes. No se cambian las reglas de acceso a vistas.
- Contador al pie de Cómo funciona, sin ocupar la página principal. Cuenta cada publicación marcada como entregada una vez desde su activación; total anónimo persistente al eliminar artículos, sin datos históricos añadidos ni entregas ficticias. Aprovecha la consulta del catálogo.
- Tres ventas gratis, o cuatro mientras exista una donación disponible con foto y descripción. Excluye pausadas, reservadas, vencidas/en revisión y la propia donación si se convierte en venta. Sin acumulación por varias donaciones ni cobros retroactivos; los excedentes mantienen el consentimiento de un crédito y el destacado es independiente.
- Migraciones article-size-reuse-impact y donation-sale-bonus instaladas en producción en una única transacción. Verificadas columna, contador inicial cero, helper de cupo y privacidad de tabla/helper. No se modificaron saldos, SMTP ni datos de usuarios existentes.
- 321 pruebas aprobadas, compilación y diff correctos, sin secretos locales en el artefacto del navegador. Publicación autorizada en main y el proyecto habitual; sin navegador local ni capturas. Pagos reales siguen deshabilitados y la revisión jurídica continúa pendiente.


## Entrega autorizada del 29 de octubre: buzón y chats abiertos

- Avisos del sistema con cabecera, remitente, fecha, asunto y cuerpo en párrafos; datos como motivo, saldo y referencia en bloques discretos. Se conservan contactos protegidos, lectura, eliminación confirmada y contenido como texto plano. Cierre por teclado y navegación de foco en el diálogo.
- Conversaciones de usuarios con Solo chats abiertos seleccionado por defecto y alineado a la derecha de la explicación. Desmarcar incluye pendientes y cerrados; cada cambio vuelve a la primera página. Caché y respuestas tardías se distinguen por usuario, página y filtro; sin nuevos canales ni sondeo.
- Migración profile-chat-open-filter instalada en producción: filtra antes de paginar 12 filas, conserva participantes y bloqueo de cuentas y la API anterior de un argumento. Comprobación posterior de compatibilidad, nueva función y permisos: cuatro resultados verdaderos. No se leen ni modifican mensajes privados para esta comprobación.
- 323 pruebas aprobadas, compilación y diff correctos. Sin navegador local ni capturas. Publicación autorizada en main y el proyecto habitual; pagos reales y revisión jurídica conservan su estado anterior.

## Publicación autorizada del 30 de octubre: experiencia de app móvil

- La app instalada y la vista local `?app=1` solicitan 10 renglones por página (hasta 20 artículos normales). Los destacados conservan su fila completa; el navegador móvil y escritorio mantienen sus tamaños anteriores.
- Migración `2026-10-30-mobile-app-page-size.sql` aplicada en Supabase local y, tras autorización, en el proyecto habitual de producción. Conserva búsqueda, filtros, RLS, orden y métricas de reutilización; la ampliación requiere `mobilePageRows=10`. La huella del cuerpo en producción coincide con la migración probada: `507798ef601f8c42f07d100b5d3f8143`.
- Validación previa: 334 pruebas y compilación aprobadas, lint de módulos nuevos sin errores. Verificación anónima local: app 17 artículos, navegador móvil 7 y escritorio 12, sobre 25 resultados.
- Incluye búsqueda y subcategorías horizontales exclusivas de la app, filtros con aplicación explícita, perfil compacto, barra inferior, banner y patrocinadores, mejoras de gestos y cierre de publicaciones, avisos y conversaciones, guía de acceso desde inicio y eliminación del comparador local anterior. La vista `?app=1` se limita al servidor de desarrollo y no se incluye en la compilación publicada.
- Push omitido por instrucción expresa del responsable: sin código, trabajador, dependencia ni migración de push. Seis verificaciones de producción confirmaron función idéntica a la probada, ejecución sin privilegios elevados, permisos anónimos/autenticados conservados y ausencia de tablas de dispositivos y cola push. No se cambiaron SMTP, correos, pagos ni guardias legales.
- Autorizados commit/push en main y despliegue de producción en el proyecto Vercel habitual, sin despliegues de prueba.

## Segunda publicación autorizada del 30 de octubre: avisos y actualización móvil

- Avisos en primer plano para solicitudes, aceptaciones y mensajes; ancho completo con entrada desde arriba y movimiento reducido. Los mensajes muestran el artículo y hasta tres líneas de texto. Preferencias por cuenta/dispositivo y contador opcional del ícono donde exista soporte; no se añade push ni actividad con la app cerrada.
- Migración `2026-10-30-local-message-preview.sql` aplicada en producción tras comprobar la función anterior. Añade una vista previa acotada al mismo evento privado para el destinatario, fuera del historial de la campana; sin consultas o eventos adicionales. Transacción verificada: huella `f5d739e631ef9453c3edc15de9a233ac` idéntica a la migración local y ejecución revocada a clientes anónimos/autenticados. No se leen mensajes ni se generan datos ficticios en producción para verificarla.
- Campo de escritura del chat a 16 px únicamente en móvil para evitar zoom al abrir el teclado del iPhone. Escritorio conserva su tamaño.
- Barra naranja exclusiva de la app móvil con Actualizar ahora. Cada build publica un identificador estático; comprobaciones visibles cada diez minutos y al volver, con mínimo un minuto entre consultas. No recarga automáticamente y no consulta Supabase. La primera versión que incorpora este mecanismo requiere una recarga inicial.
- 343 pruebas, compilación y lint de los módulos nuevos aprobados, diff sin errores. Sin pruebas en navegador local ni capturas. Commit/push en main y publicación autorizados en el proyecto Vercel habitual; pagos, registro, SMTP y revisión jurídica conservan su estado anterior.

## Tercera publicación autorizada del 30 de octubre: chat y recogidas

- Chat móvil adaptado al espacio visible al abrir el teclado, sin bloquear el zoom manual. Se corrige la prioridad de la fuente de 16 px; el campo y Enviar permanecen juntos y con más margen inferior. El desplazamiento de mensajes actúa únicamente sobre su lista.
- Solo el vendedor/donante puede crear o reemplazar una propuesta de recogida. Lugar libre obligatorio, de hasta 200 caracteres, visible en el acuerdo y su historial. El comprador ve el bloque después de existir una propuesta; conserva confirmación, rechazo y cancelación.
- Formulario de recogida con más altura al abrirse, acciones fijas sobre el cuadro del chat y campos Desde/Hasta en filas separadas en teléfonos. Escritorio conserva los horarios en dos columnas.
- Los artículos reservados se excluyen de la fila principal de destacados, sin retirar su condición de destacado ni cambiar la lista general.
- Migración `2026-10-30-pickup-seller-place.sql` aplicada en producción. Se conservan los acuerdos anteriores sin lugar y sus confirmaciones. La firma anterior pasa por las mismas validaciones, sin permitir eludirlas. Huellas verificadas: nueva función `23709af01138676f23c124a316cafc8b`, firma anterior `2477f99c073c143b324e3399228c8401`. Verificadas columna, acceso anónimo bloqueado y escrituras directas revocadas; no se crean acuerdos de prueba en producción.
- 348 pruebas y compilación aprobadas; lint de módulos de recogida/viewport sin errores y diff correcto. Sin navegador local ni capturas. Publicación autorizada en main y el proyecto Vercel habitual, sin push ni cambios a pagos, registro o SMTP.

## Publicación autorizada del 3 de noviembre: navegación, perfil y chats

- App móvil con accesos inferiores a créditos y configuración. Saldo disponible reutilizado desde la cabecera, historial de recargas y sincronización con los eventos existentes. Configuración local de tamaño de texto y avisos, sin push ni canales adicionales.
- Gesto de volver desde el borde izquierdo únicamente en app móvil, con protección de campos, formularios y borradores; no captura gestos de galerías. Campos del perfil y búsquedas de publicaciones/rescates a 16 px en móvil, conservando la ampliación manual y la preferencia de tamaño.
- Recogida desplegable bajo el nombre en móvil y sin historial visual. Buzón móvil prioriza chats de usuarios y reúne los dos bloques del sistema. Escritorio prioriza conversaciones de usuarios y conserva los bloques separados.
- Detalle del artículo desde su título en el chat, con fotos, estado, descripción y localidad ya cargados. Roles del interlocutor corregidos. Filtros Todos/Compras/Ventas/Donaciones en móvil y web, aplicados antes de paginar y restringidos al participante.
- Seguridad de la venta en ventana independiente accesible desde gestión, publicaciones/compras e historial de chats; conserva reglas y permisos de cancelaciones revisadas.
- Migración profile-chat-type-filter aplicada en producción y verificada: seis resultados verdaderos, nueva huella `4aebd78e588834449c8708db0b1e9f99`, funciones anteriores intactas, acceso anónimo denegado y API autenticada disponible. Sin leer mensajes privados ni crear transacciones de prueba.
- 369 pruebas, compilación, lint de módulos nuevos y diff correctos por terminal. Dos pruebas de filtros fijan su fecha para que sus datos de ejemplo no venzan con el calendario. Sin navegador local ni capturas. Pagos reales, registro, SMTP y pendientes jurídicos conservan su configuración.

## Segunda publicación autorizada del 3 de noviembre: cancelación simple y referencia de ubicación

- Reservas: cancelación con confirmación y motivo opcional de hasta 500 caracteres. Se eliminan las declaraciones de pago y nuevas revisiones tanto del cliente como del servidor. Una declaración anterior no abre disputas al cancelar. Conserva el cierre del chat, los avisos, las reglas vigentes de créditos y los casos históricos sin borrarlos ni resolverlos automáticamente.
- Ubicación: campo opcional de una línea «Barrio o cerca de:» al crear/editar, máximo 100 caracteres y validación de contacto en cliente/servidor. En el anuncio y sus detalles se muestra solo la referencia escrita. También se conserva al reordenar fotos y aparece en la revisión de publicación y vista administrativa. Búsqueda principal y del perfil incluyen referencia, ciudad y localidad; reutiliza las consultas y el índice existentes, sin mapas ni geocodificación.
- Migraciones simple-sale-cancellation y article-location-reference aplicadas juntas en una transacción al proyecto habitual de producción, tras confirmar PostgreSQL 17.6 y las seis funciones originales. Nueve verificaciones positivas: seis cuerpos idénticos a los probados, permisos conservados, funciones protegidas, campo/validación, documento e índice de búsqueda y RLS activo. Sin crear reservas, cancelaciones ni anuncios de prueba en producción.
- 374 pruebas aprobadas, compilación y diff correctos. Sin nuevos diagnósticos de lint en los módulos revisados; la expresión preexistente de articleValidation.js:7 conserva su diagnóstico anterior. Sin navegador local ni capturas. Pagos reales y revisión jurídica mantienen su configuración; sin push ni cambios de SMTP.

## Tercera publicación autorizada del 3 de noviembre: fichas de perfil y rescates

- Referencia de ubicación obligatoria al crear/editar en móvil y web, incluyendo rechazo de espacios y validación de servidor. Los anuncios antiguos vacíos siguen pudiendo reservarse, moderarse, cancelarse y entregarse; deben completarla al editar su contenido. Se conserva el límite de 100 caracteres y la validación de contacto.
- Filtros de la app sin tipo de publicación duplicado, orden ni modo de búsqueda en el menú. Se conserva el selector principal y el comportamiento actual de consulta.
- Mis publicaciones abre la ficha del mercado con fotos, precio, estado, descripción y ubicación, más las acciones existentes de reserva/postulación. Diseño de gestión de escritorio actualizado y donaciones con botones compactos en la parte inferior. En móvil, acciones de gestión al mismo ancho y Rechazar/Elegir repartidos a partes iguales.
- Mis rescates abre el artículo desde la fila o su título por teclado, sin icono de ojo. Avisos específicos para donaciones y compras pendientes, aceptadas/reservadas, rechazadas/canceladas y completadas, con sus acciones existentes. No ofrece volver a solicitar/comprar desde esa ficha. Las proyecciones actuales incluyen detalles públicos sin una lectura adicional para esos campos.
- Migraciones required-location-reference y rescate-article-details aplicadas juntas en producción tras comparar las versiones anteriores. Siete comprobaciones positivas: cuerpos idénticos a los probados (guardia `be215db64a314a6583469139a12e471d`, rescates `ecdb5b2dca89d7d1f9927623f6679530`), permisos, lectura sin privilegios elevados, RLS de artículos/postulaciones y guardia activa. No se crearon anuncios, postulaciones ni transacciones de prueba en producción.
- 378 pruebas aprobadas y compilación correcta. Se actualizó el dato de una prueba de localidades para incluir la referencia ahora obligatoria. Lint de módulos nuevos y controles modificados sin errores, sin nuevos diagnósticos en el perfil; diagnósticos anteriores de otros módulos conservados. Validación por terminal, sin navegador local ni capturas. Sin push, cambios de SMTP, pagos reales ni aprobación jurídica.


## Publicación autorizada del 4 de noviembre: verificación manual y catálogo móvil

- Registro independiente de la verificación opcional: nombre completo, cédula y fecha de expedición privados, autorización separada y revisión de un administrador con permiso Usuarios y MFA. Sin insignias automáticas, consulta a Registraduría ni biometría. Permite corregir solicitudes rechazadas; impide autorrevisión y aprobar dos cuentas con la misma cédula.
- Dirección y Operaciones comparten pendientes, aprobadas, rechazadas e historial por cuenta y global. Usuarios añade filtro de verificación y retirada con confirmación, motivo y control de revisión concurrente. Se conserva la aprobación histórica al retirar una insignia.
- Aprobar crea un aviso privado para campana/buzón y, conforme a los controles de correo existentes, un correo en cola sin datos del documento. La vista previa incluye el nuevo correo. Se conservan el interruptor general y las opciones previas; no se producen envíos retroactivos al instalar.
- Estado de verificación antes de las estrellas, con estrellas en una segunda fila, en web y móvil. Icono amarillo suave sin círculo exterior en tarjetas. La ficha móvil separa usuario y Compartir/Reportar en dos filas. Filtro Solo cuentas verificadas sustituye Solo activas; se aplica antes de contar/paginar y al conjunto de destacados.
- Catálogo móvil de dos columnas, incluidos los destacados, con imagen cuadrada y tarjetas uniformes. Paginación de diez filas/veinte tarjetas en la app, conservando el orden y sin duplicados; mantiene la API para clientes anteriores.
- Seis migraciones `2026-11-04`: account-verification, account-verification-notices, account-verification-history, staff-user-verification-filter, home-verified-accounts y mobile-uniform-grid. Aplicadas en una transacción al proyecto de producción habitual, tras confirmar PostgreSQL 17.6 y ambas huellas originales. Verificación de diez funciones idénticas a local, RLS, acceso directo privado revocado, historial protegido y APIs de filtros disponibles. Sin importar fixtures ni modificar usuarios, anuncios, pagos o credenciales reales para pruebas.
- 389 pruebas aprobadas, compilación correcta y lint de módulos nuevos/modificados sin errores nuevos. Validación por terminal, sin pruebas de navegador local ni capturas. El registro, SMTP, pagos reales deshabilitados y estado de revisión jurídica conservan sus reglas. Publicación autorizada en main y el proyecto Vercel habitual, sin push.

## Publicación del borrador legal autorizada el 4 de noviembre

- Responsable provisional indicado por el usuario: Edgar Ortiz D, persona natural, RUT informado 795715624, Transversal 96B 20D 70, teléfono 6015727978. Bloque compartido en documentos y footer con info@mibatute.com para contacto y protección de datos. Faltan ciudad, confirmación de nombre completo y NIT con dígito de verificación; no se certifica la identificación como completa.
- Términos, Privacidad, Pagos, Cookies y Normas actualizados para revisión, versión 2026-11-04.1. Incluye lista visible de pendientes, matriz propuesta de conservación, denuncias/retiro, menores, transferencias/transmisiones y devoluciones. LEGAL_APPROVED y LEGAL_READY permanecen false; conservación y contratos no se dan por validados.
- Migración explicit-legal-choices y snapshot exacto aplicados en una transacción desde el editor SQL del proyecto de producción habitual, usando la sesión web autorizada. Se compararon las seis funciones anteriores antes de sustituirlas. Ocho comprobaciones posteriores verdaderas: nuevas funciones idénticas a las probadas, snapshot exacto registrado, cero versiones definitivas habilitadas, ausencia de bloqueo estricto de registro, captura de pruebas activa, cuatro campos nuevos de evidencia, RLS y escrituras directas de consentimientos denegadas.
- Sin atribuir consentimientos históricos ni crear usuarios, pagos o solicitudes ficticias en producción. No se activan borrados, pagos reales ni cambios de SMTP.
- Validación por terminal: 391 pruebas aprobadas, compilación, lint de módulos revisados y diff correctos. Frontend publicado en el proyecto Vercel habitual: despliegue dpl_8R6u5CgQx1XAtu5GkETSvW8EJ7xC, READY y alias https://www.mibatute.com. Seis rutas legales con HTTP 200; versión, identificación, us-east-1 y lista de pendientes confirmadas en recursos publicados. Endpoint de checkout con configured=false. Sin navegador local ni capturas locales.

## Publicación autorizada del 4 de noviembre: conservación de chats

- Chats cerrados, cancelados y de operaciones entregadas con fecha de eliminación a treinta días del cierre registrado. Conserva fechas históricas de cancelación, fin de reserva o entrega; actualización del cierre como respaldo histórico. Una marca protegida en servidor impide que cambios posteriores reinicien el plazo. Reabrir una operación activa retira su contador.
- Fecha compacta «Se elimina el 01 Dic 2026», en horario de Colombia. Lista móvil con títulos truncados, estado junto a la actividad y vencimiento compartiendo fila con Ver chat; escritorio mantiene el vencimiento a la derecha. Colores discretos del diseño existente.
- Limpieza PostgreSQL cada quince minutos, por lotes, solo mediante rol de servicio. Reportes/casos abiertos aplazan el borrado; controles ausentes o desactivados impiden ejecutarlo. Conserva publicaciones, operaciones, créditos y calificaciones; auditoría agregada sin contenido privado.
- Cuatro migraciones chat-retention, chat-retention-preview, chat-retention-closure-dates y chat-retention-scheduler instaladas en una sola transacción en el proyecto de producción habitual. Se verificó la definición previa de la API; nueve comprobaciones posteriores positivas: ocho funciones idénticas a local, RLS, permisos privados, API de participantes, ejecutor restringido, calendario y controles. La instalación no ejecutó la limpieza ni activó borrados: chat_retention_settings.enabled=false en producción. Activación pendiente de instrucción expresa separada.
- Borrador legal 2026-11-04.3 registrado sin sobrescribir versiones anteriores, sin habilitar revisión jurídica ni atribuir consentimientos históricos. Pagos reales, registro y SMTP conservan su configuración.
- 399 pruebas, compilación y lint de módulos nuevos/modificados sin errores nuevos. Validación por terminal y administración SQL remota; sin navegador local ni capturas. Commit y despliegue autorizados en main y el proyecto Vercel habitual, sin push.

## Activación posterior: limpieza diaria de chats

- Por instrucción expresa del responsable, limpieza de chats activada en producción. El calendario de quince minutos se sustituyó por una ejecución diaria a las 23:59 Colombia (`59 4 * * *` UTC). Un único trabajo activo, sin consultas periódicas desde la página ni dependencia de usuarios conectados.
- Verificados los cuerpos de borrado y aplazamiento antes del cambio; comprobación posterior: control habilitado, un único trabajo, calendario diario correcto y trabajo activo. Activación registrada en auditoría; no se ejecutó borrado manual. Reportes y casos abiertos conservan su protección. No requiere otro despliegue de frontend.

## Entrega de seguridad del 4 de noviembre de 2026

- Autorizados commit y despliegue en main y en el proyecto Vercel habitual. Cabeceras globales contra incrustación y confusión de contenido, política de referencia y CSP básica; firmas ImageKit sin caché, rechazo temprano de peticiones inválidas y esperas acotadas en borrado. No añade proveedores, consultas periódicas ni funciones de pago.
- Aplicada en producción únicamente `2026-11-04-revoke-client-truncate.sql`. Verificación: cero tablas con TRUNCATE de cliente, defaults de postgres sin ese permiso, 61 tablas con RLS, edición de perfil y acceso de servidor conservados, MFA y abono Wompi sin cambios. Sin vaciar tablas ni probar escrituras de usuarios.
- Se incluyen los ajustes pendientes del pie legal: enlace al responsable dentro de Privacidad y datos en un bloque desplegable. Se conserva el calendario diario ya documentado sin ejecutarlo de nuevo. Registro habilitado y recargas reales deshabilitadas.
- 402 pruebas aprobadas, compilación correcta y lint de archivos funcionales modificados sin errores. Los límites de subida de ImageKit y los defaults gestionados por supabase_admin siguen documentados como pendientes; esta entrega no los da por resueltos.

## Entrega de subidas y dependencias del 5 de noviembre de 2026

- Autorizado continuar con un despliegue protegido de prueba y, si funcionaba, hacer commit y publicar. Se validó Upload V2 de ImageKit con una imagen sintética de 69 bytes: aceptación válida y rechazo de token reutilizado, carpeta o controles manipulados, contenido falso y tamaño superior al máximo firmado. La carpeta de prueba se eliminó con respuesta 204.
- La prueba mantuvo las claves dentro de Vercel, sin ampliar sus entornos ni trasladar archivos de usuarios. Despliegue aislado sin dominio público ni tareas programadas; endpoint y despliegue temporales retirados antes de la entrega normal.
- Firmas de cinco minutos vinculadas a carpeta propia, nombre único, prohibición de sobrescritura y comprobaciones de MIME/tamaño. POST sustituye al firmador GET anterior; las pestañas antiguas deben recargarse. Subida directa conservada, sin consultas SQL ni tareas periódicas adicionales. No implementa una cuota diaria de firmas.
- Correcciones compatibles de dependencias con `npm audit fix --ignore-scripts`, sin `--force` y sin cambiar los rangos de package.json: de 14 dependencias con avisos a cero vulnerabilidades conocidas en el análisis del árbol resultante.
- Validación: 404 pruebas, compilación correcta y lint de APIs, firmador, transporte y pruebas modificados sin errores. ImageKit V2 sigue identificado como beta por su proveedor. Wompi real, registro y SMTP conservan su configuración.


## Publicación autorizada del 5 de noviembre: cuota de imágenes

- Máximo por cuenta de 20 autorizaciones de imagen en diez minutos y 120 en veinticuatro horas; fotos nuevas de perfil con máximo de cuatro en veinticuatro horas, compartiendo la cuota general. Ventanas móviles, bloqueo de cuentas suspendidas y reserva atómica entre instancias antes de firmar. No altera precios ni créditos.
- Migración image-upload-limits aplicada primero al proyecto Supabase habitual. Metadatos confirmados: cuerpo exacto `44a9c3080cb917a9b449936dfb44cc8e`, permisos directos de cliente revocados, RPC solo autenticada, RLS, arrays acotados y eliminación por cascada. Ahora 62 tablas públicas con RLS; cero permisos de TRUNCATE de cliente. MFA y abono de créditos conservan sus huellas anteriores. Sin crear reservas de prueba en producción.
- API deniega sin firma con HTTP 429 y fecha de reintento; falla cerrada ante errores de cuota. Una RPC adicional por solicitud válida de carpeta propia y un registro acotado por cuenta, sin nuevos servicios ni tareas periódicas. Los intentos aceptados cuentan aunque no se complete la subida; los denegados no prolongan espera.
- 411 pruebas y compilación aprobadas; lint de módulos modificados y diff correctos. Tres pruebas adicionales de concurrencia real PostgreSQL pasaron en base temporal retirada. Publicación autorizada en main y el proyecto Vercel habitual, sin push, pruebas de navegador local ni cambios en pagos reales, SMTP o registro.


## Publicación autorizada del 5 de noviembre: formularios de Auth y Turnstile

- Esperas locales compartidas entre cliente público y administrativo para evitar repetición de correos e intentos de contraseña, sin consultas adicionales al servidor. Persistencia limitada a fechas y contador sin credenciales. Renovación de sesión, PKCE, MFA y consultas de aplicación conservan su transporte. El cliente no sustituye el control de abuso de Supabase.
- Widget MiBatute Auth creado en Cloudflare, modo Managed, hostname mibatute.com y pre-clearance apagado. Sitekey pública configurada solo en Vercel Production; secreto no guardado en repositorio ni Vercel. Transferencia automática del secreto no completada: conexión final de CAPTCHA en Supabase pendiente de entrada directa, sin pedir claves por chat.
- Integración preparada para registro, acceso, recuperación y reenvío públicos y acceso/confirmación/recuperación del equipo. Carga del script únicamente en formularios con sitekey configurada, tokens de un uso, caducidad, retirada del widget y reintento manual. No crea proxies de Auth, tablas, RPC, cron ni servicios de pago.
- Privacidad/Cookies informan del tratamiento de señales por Cloudflare. Migración auth-security-notice aplicada a producción: borrador 2026-11-05.1 exacto (MD5 dd1d02eb2d4fa4b1b99eebec3d05c242), sin habilitar versiones definitivas, atribuir consentimientos anteriores ni bloquear registro. Cuatro verificaciones positivas en metadatos.
- 424 pruebas, compilación con sitekey real y lint de módulos funcionales sin errores. Prueba adicional de snapshot/reaplicación en PGlite. Publicación autorizada en main y proyecto Vercel habitual, sin push, pruebas de navegador local, envíos de correo o cuentas reales de prueba. Sin cambios de SMTP, pagos reales, limpieza ni límites nativos de Auth.

- Resultado: commit funcional 5bab290 desplegado, dpl_FYV1tNpf97LnuiE1mmiiL6Rh4oyh READY y alias www.mibatute.com. HTTP 200 en catálogo y rutas legales. CAPTCHA de Supabase aún no guardado: formulario Turnstile preparado para que el responsable pegue directamente el secreto y compruebe el widget. Verificación automática del archivo separado de CAPTCHA incompleta por nombres de compilación distintos; no se declara prueba real del desafío ni protección activa de la API.

- Activación final: el responsable confirmó el widget y guardó directamente el secreto. Supabase conserva Turnstile activo tras recarga, sin cambios pendientes. Una sola petición de acceso con email ficticio y sin CAPTCHA obtuvo HTTP 400/captcha_failed por ausencia de token. Sin correos, cuentas de prueba ni escrituras de usuarios. El paso manual anterior está completado; no se declara prueba positiva de inicio de sesión real. No requiere otro despliegue.

## Publicación autorizada del 5 de noviembre: perfil y gestión móvil

- Textos de reserva y mensajes de rescates con tipografía del perfil, a todo el ancho de la tarjeta y sin recortes; nombre del comprador con mayor contraste.
- Filtros del buzón ajustados al ancho móvil, con dos columnas en teléfonos pequeños. Ver chat permanece arriba y al extremo derecho, con borde y fondo verde suave, solo en móvil.
- Campo de solicitud de donación a 16 px en móvil para evitar ampliación automática al enfocar, sin desactivar el zoom manual. Gestión de donación seleccionada con el diseño actual también en móvil: chat arriba y entregar/cancelar juntos debajo.
- Compilación y catorce pruebas existentes de filtros, paginación y avisos de rescates aprobadas por terminal; diff sin errores. Sin navegador local ni capturas. No requiere migraciones ni cambios de datos en producción. Las diez solicitudes ficticias preparadas para revisar el diseño permanecen exclusivamente en local.
- Commit y deploy autorizados en main y el proyecto Vercel habitual. Sin push. Registro, CAPTCHA, SMTP, pagos y calendario de conservación conservan su configuración.


## Publicación autorizada del 6 de noviembre: notificaciones

- Campana con filtros Todas/Sin leer, estado bellRead coherente con contador y filas, secciones por fecha, foto e icono por evento y filas completas pulsables. Máximo 30 avisos por filtro en bloques de diez; conserva el estado interno y el almacenamiento previo. Mostrar anteriores no consulta Supabase.
- Fecha junto al título, separadores verdes suaves, sin etiquetas de categoría redundantes; ajustes de avisos separados de la lista y botones espaciados en móvil. Avisos flotantes compactos con apertura al pulsar la tarjeta y temporizador pausado con cursor/foco. Sin dependencias, consultas periódicas, migraciones ni cambios de configuración de producción.
- 437 pruebas aprobadas, compilación correcta y ESLint de archivos funcionales modificados sin errores. Validación exclusivamente por terminal, sin navegador local ni capturas. Commit y deploy autorizados en main y proyecto Vercel habitual; revisión funcional real a cargo del responsable.


## Publicación autorizada del 6 de noviembre: pendientes del perfil y suspensión

- Marcar la campana como leída no elimina pendientes del perfil. Los globos se basan en mensajes sin leer, solicitudes nuevas, ventas pendientes y recibos del buzón; las novedades históricas permanecen en la campana sin contar como mensajes. Lecturas exitosas reconcilian fuentes eliminadas conservando el historial, los límites de las consultas y los eventos concurrentes. Abrir solicitudes desde el perfil las marca como vistas.
- La sincronización consulta chat_reads en un lote para recuperar lecturas de otros dispositivos; al entrar al perfil reutiliza la caché existente. Sin consultas periódicas nuevas.
- Suspensión: corregida la consulta inicial a usuarios que incluía la columna inexistente blocked, confirmada mediante consulta pública de cero filas. Se recuperan is_blocked, bloqueado y ban_until. Publicar queda deshabilitado si no se verifica la cuenta y se vuelve a comprobar el estado antes de subir fotos. Una suspensión recibida con el formulario abierto lo cierra. Pruebas PostgreSQL locales confirman rechazo de inserciones y ediciones durante la suspensión.
- Etiqueta Reservado con verde suave, borde e icono de reloj, sin desenfoque de la foto. Probar aviso mantiene Configuración abierta y dibuja la vista previa dentro del diálogo móvil.
- 443 pruebas y compilación aprobadas. ESLint correcto en helpers/componentes limpios; sin avisos nuevos respecto a HEAD en MarketplaceApp, UserProfile y PublishModal, que conservan incidencias anteriores. Sin navegador local ni capturas.
- Commit y deploy de todos los pendientes autorizados en main y el proyecto Vercel habitual. Sin migraciones, cambios de datos, pruebas de publicación reales, cambios de credenciales o configuración de pagos.


## Preparado en local el 6 de noviembre: pausa por sanción y chats de lectura

- Migraciones sanction-publication-pause y suspended-chat-readonly aplicadas juntas en una transacción únicamente al contenedor supabase_db_mibatute. Siete verificaciones locales positivas: filtro del catálogo, RLS restrictivo, tres guardias, cuatro consultas privadas de chat, protección de escritura, función de trigger no invocable y señal del catálogo. Sin cambios de usuarios, mensajes o estados de publicaciones en esa aplicación.
- Pausa efectiva por is_blocked/bloqueado/ban_until: excluye antes de búsqueda, destacados, totales y paginación; solicitudes y compras nuevas se rechazan en servidor. Se conservan estados manuales, reservas, entregas, vencimientos y créditos; la disponibilidad anterior vuelve al expirar o retirar la suspensión, sin cron ni escrituras masivas. Señales del catálogo agrupan una recarga autorizada por los datos del servidor. Perfil identifica publicaciones disponibles como Pausada por sanción.
- La suspensión temporal permite listar y leer chats propios; conserva la prohibición de cuentas bloqueadas permanentemente y la privacidad entre participantes. Envío, edición y acciones de entrega permanecen deshabilitados durante la suspensión. Al terminar, solo los chats abiertos de transacciones reservadas recuperan escritura; no se reabren chats cerrados ni se cambia la conservación.
- 450 pruebas aprobadas, compilación correcta, helpers/componentes revisados sin errores de lint y sin avisos nuevos en los archivos grandes con incidencias previas. Sin navegador local ni capturas; no se aplicó nada a producción y no hay commit ni deploy de este conjunto.

## Publicación autorizada del 6 de noviembre: pausa por sanción y chats de lectura

- El responsable autorizó commit y deploy en main y el proyecto Vercel habitual. Ambas migraciones aplicadas juntas en una transacción al Supabase habitual mediante su editor SQL, tras consultar las cinco funciones instaladas; sin escrituras de prueba ni cambios de estados de usuarios, publicaciones o mensajes.
- Verificados RLS restrictivo, tres guardias de solicitudes, protección de escritura de mensajes, señal del catálogo y permisos privados de triggers. Las siete funciones de chat y protección coinciden exactamente con las validadas localmente. El catálogo conserva su definición instalada completa salvo el filtro previsto: al retirar únicamente ese fragmento recupera su MD5 anterior 243d9b9d8c0aaf8cb7cff7216cf5fc76; nueva huella a6962d24bb19a68e8348ea4a90570fcb.
- Se mantienen las 450 pruebas aprobadas, compilación correcta y diff sin errores. Sin navegador local, capturas, push ni cambios de pagos, registro, CAPTCHA o SMTP. Revisión funcional real a cargo del responsable.
## Preparado en local el 26 de noviembre: publicaciones por vendedor

- Pulsar el nombre del vendedor en el detalle público cierra la ficha y abre el catálogo filtrado por ese vendedor. Reinicia búsqueda y filtros anteriores, muestra el nombre en el encabezado y permite volver a todos los vendedores. La ficha administrativa conserva su acción anterior.
- Migración `2026-11-26-seller-catalog.sql` aplicada únicamente en Supabase local. Amplía la función instalada `home_article_page` sin sustituir sus restricciones: filtro por propietario antes de totales, destacados y paginación, entre ciudades. Conserva RLS y reglas de visibilidad del catálogo. Cambiar ciudad abandona la selección del vendedor.
- Usa la consulta paginada existente; no añade consultas periódicas ni carga todos los avisos para filtrarlos en el navegador. Si el servidor aún no soporta el filtro, la interfaz falla sin mostrar avisos de otros vendedores.
- Prueba SQL aislada aprobada: propietarios distintos, ciudad, RLS, avisos pausados, destacados, conteos, paginación, UUID inválido e idempotencia. Consulta de lectura local confirmó identidad de vendedor y exclusividad de sus resultados. Batería completa: 514 pruebas aprobadas y compilación correcta. ESLint conserva los 12 errores previos en MarketplaceApp y las advertencias previas de los archivos grandes.
- Pendiente revisión visual del responsable y aplicación de la migración en producción cuando autorice commit y deploy. Sin navegador, commit ni despliegue en esta tarea.

## Preparación de publicación autorizada del 27 de noviembre: catálogo y vendedor

- Encabezado de vendedor con foto protegida, nombre, insignias, estrellas y ubicación pública, reutilizando datos cargados. Botón Volver y destacados superiores ocultos al filtrar por vendedor. Nombres clicables sin subrayado y próximos al registro. Título del catálogo Publicaciones con categoría, subcategoría y localidad seleccionadas.
- Incluye la tarjeta publicitaria ficticia preparada exclusivamente para desarrollo: el componente permanece condicionado a import.meta.env.DEV. La migración de once casillas amplía las opciones sin modificar el catálogo de producción, que conserva doce publicaciones.
- 514 pruebas y compilación aprobadas. ESLint de componentes/helpers nuevos sin errores; permanecen incidencias anteriores de los archivos grandes. SQL unificado de ambas migraciones comprobado en Supabase local con ocho resultados verdaderos, incluyendo permisos y reglas de visibilidad.
- Commit y despliegue solicitados por el responsable. La CLI de Supabase carece de sesión; pendiente aplicar el SQL preparado en producción antes de promover la versión al dominio público. No cambia registro, pagos, SMTP ni datos de usuarios.

## Preparado en local el 27 de noviembre: gestión y rendimiento de pautas

- Las solicitudes aprobadas se conectan con el panel existente de Campañas mediante un borrador deshabilitado, sin pago confirmado. La migración prepara una sola vez los borradores de aprobaciones anteriores; las nuevas aprobaciones lo hacen en la misma transacción. «Gestionar campaña» abre su edición sin duplicarla. Aprobar no publica ni cobra.
- El Super Admin puede confirmar manualmente el pago recibido, programar, habilitar, pausar y modificar el anuncio. El servidor exige pago confirmado para activar pautas de solicitudes, conserva esa confirmación, bloquea cambios del formato aprobado y mantiene MFA, versión de edición y auditoría. En local el responsable puede marcar el pago para probar; no se envían enlaces ni se integran cobros.
- Campañas muestra impresiones, clics salientes, CTR, evolución diaria y estados con colores discretos. El detalle de cada anuncio permite consultar 7, 30 y 90 días y desplegar las cifras diarias. Un estado vacío explica la falta de actividad. Los datos son por carga de página, no personas únicas, compras ni navegación dentro del sitio externo.
- La tarjeta ficticia del catálogo se sustituye en desarrollo por campañas activas elegibles. Menú lateral y lista comparten la consulta pública y su caché de 60 segundos; categoría y localidad sin filtro admiten anuncios segmentados. La búsqueda de texto filtra el pequeño lote de anuncios, sin cargar campañas completas. Se conserva una publicidad como máximo y la casilla de once artículos en escritorio.
- La medición de la lista reutiliza el observador, la cola agrupada y la RPC existentes: mitad visible durante un segundo, página activa, preferencia de medición, un registro por anuncio/carga y clic deduplicado. Se conservan los presupuestos globales si ya estaban instalados. No hay consultas periódicas, nuevas dependencias ni funciones de Vercel; informe solo al abrir/filtrar/actualizar. La caché puede tardar hasta su renovación al recuperar foco en retirar una creatividad pausada; el servidor deja de registrar actividad de campañas pausadas o vencidas inmediatamente.
- Migración `2026-11-27-advertising-campaign-management.sql` aplicada solo al contenedor local. Los dos anuncios aprobados existentes quedaron como borradores, sin activar ni confirmar pagos. Verificación PostgreSQL real de deduplicación y pausa dentro de una transacción revertida: sin campañas o visitas ficticias persistentes. Pruebas SQL aisladas cubren permisos, MFA, publicación, pago, fechas, segmentación, edición concurrente, agregados, intervalos, presupuestos e idempotencia; compilación general y de los módulos locales correctas. Sin navegador, capturas, commit ni deploy.

- Lista de solicitudes: «Todos» por defecto, con revisión, pago y publicación separados en etiquetas; filtros de pagadas/no pagadas/publicadas/pausadas/programadas/vencidas antes de totales y paginación. Migración `2026-11-27-advertising-request-status.sql` aplicada solo en local: incorpora los datos mínimos de la campaña mediante la consulta privada existente, sin llamadas por fila ni cambios de pagos o estados. Detalle del ojo reorganizado en imagen y datos, ubicación/categoría/fechas, enlace y revisión/gestión, adaptable a móvil y con bloqueo del desplazamiento del fondo. Catorce pruebas específicas, ESLint y compilaciones general y del módulo local correctas; sin navegador, commit ni deploy.

## Publicación autorizada del 27 de noviembre: publicidad y filtros móviles

- El responsable autorizó commit y deploy en `main` y una excepción de navegador únicamente para el editor SQL de Supabase. Solicitudes, gestión de campañas, publicidad en catálogo, enlaces del pie y edición de formatos se habilitan también en producción. Las cuentas, contraseñas, pagos simulados y anuncios locales no se transfieren.
- Vista previa incluida como segunda entrada de la compilación, aislada sin Analytics ni sesión; permite iframe únicamente del mismo origen en su HTML. Las demás rutas conservan la protección contra marcos. Ruta `/publicidad` con HTML inicial propio y noindex. Corregida la ejecución directa de generación SEO en carpetas con espacios. «Usar ejemplo» y los avisos de prueba siguen exclusivos del entorno local; el pago de publicidad se coordina y confirma manualmente, sin cobro automático.
- Transacción preparada con `scripts/prepare-advertising-release.mjs`: paginación de once más una publicidad y tres migraciones de solicitudes, gestión y estados. Aplicada en el Supabase habitual `sgxzjggxlswvpedrosck`. Antes del cambio, las dos funciones administrativas coincidían exactamente con los cuerpos revisados; después, confirmados RLS de solicitudes y auditoría, revocación de lectura directa, informe privado, presupuesto global de métricas conservado y aprobación conectada. Cero solicitudes en producción al terminar; sin pruebas de escritura de anuncios, usuarios o cobros reales.
- Incluye búsqueda fija al desplazar la app, iconos de notificaciones/créditos, restablecer filtros solo cuando están activos, selección de filtros junto al botón en móvil, publicidad primero en el pie con marco verde y etiquetas de publicidad enlazadas. Sin consultas periódicas nuevas ni cambios de SMTP, recargas reales o registro.
- 550 pruebas completas aprobadas; compilación y módulos de publicidad en producción verificados, ESLint de archivos funcionales nuevos/modificados sin errores (MarketplaceApp conserva incidencias anteriores). Verificación de Supabase por su editor autorizado; sin pruebas de navegador local ni capturas. Despliegue mediante compilación remota con las variables existentes de Vercel, sin descargarlas ni publicar configuración local. Sin push.

## Preparado en local el 30 de noviembre: invitación para agregar al inicio

- Sustituye la franja pequeña por una tarjeta inferior con fondo atenuado, título «Lleva MiBatute contigo», botón «Agregar a mi inicio», cierre y «Ahora no». La flecha hacia el teléfono se anima tres veces; respeta movimiento reducido. El botón abre la guía, sin afirmar ni simular una instalación automática.
- Guías de tres pasos con ilustraciones SVG propias y enlaces oficiales de Safari/iPhone y Chrome/Android. Detalla compartir/menú, agregar al inicio y confirmación, y recomienda abrir el navegador si el enlace llegó dentro de otra app. Las imágenes son orientativas y los nombres pueden variar según la versión.
- Aparece después de 4,5 segundos solo en móviles compatibles y fuera del modo app instalado. Espera si hay otro diálogo, pestaña oculta, fondo bloqueado o un campo en edición. Se cierra también con Escape, mantiene accesibles los controles y deja pasar tres días entre sesiones después del cierre; conserva el bloqueo de la sesión anterior y tolera almacenamiento bloqueado. Un único temporizador y observación temporal del DOM, sin consultas periódicas, datos de Supabase, servicios nuevos ni solicitudes de permisos.
- Prueba explícita solo en desarrollo: `/?instalar=ios` y `/?instalar=android`, también en escritorio, sin guardar el cierre ni ignorar el modo app instalado. No usar `?app=1` para esta prueba, pues representa una app ya agregada. Seis pruebas de comportamiento y ESLint correctos; compilación verificada. Servidor local activo. Sin navegador, capturas, commit ni deploy.

- La invitación inicial explica que la app está en desarrollo y ofrece usar la versión web agregada al inicio. El recordatorio de avisos se presenta solo al final de los pasos, con la ruta real Configuración → Notificaciones y el alcance actual de los avisos mientras la app está abierta. Barra inferior fija «Usa nuestra versión app», persistente tras cerrar o recargar, que permite reabrir manualmente la guía sin anular la pausa del aviso automático. Reserva espacio al final del documento para no cubrir los enlaces; se oculta en modo app y en escritorio sin vista previa. Siete pruebas específicas, sin cambios de permisos ni servicios externos.

## Publicación autorizada del 30 de noviembre: invitación y barra de la app

- Commit y deploy autorizados por el responsable en `main` y el proyecto Vercel habitual, sin push. Incluye la tarjeta inferior animada, guías ilustradas, texto sobre la app en desarrollo y recordatorio de avisos únicamente en los pasos. Cerrar la tarjeta conserva la barra inferior; recargar no elimina la barra. Dentro de la app instalada no se muestran ni tarjeta ni barra.
- 554 pruebas completas, ESLint de los componentes/helpers/pruebas modificados y compilación aprobados. Artefacto de producción comprobado con los textos nuevos y sin el acceso explícito a vistas de prueba. Verificación por terminal; sin navegador local ni capturas. Compilación remota con las variables existentes de Vercel, sin descargarlas. Sin migraciones, consultas adicionales a Supabase, nuevos servicios, permisos automáticos de notificaciones ni cambios de registro, SMTP o pagos.
