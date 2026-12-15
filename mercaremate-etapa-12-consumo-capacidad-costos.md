# Mercaremate · Etapa 12 · Consumo, capacidad y costos

**Corte del informe** 11 de diciembre de 2026, hora de Colombia. **Alcance** Revisión manual de proveedores al 11 de diciembre de 2026, mediciones previas de producción y pruebas locales de referencia en `main`. Vercel reportó la revisión de producción `a828fee`, que coincide con el HEAD del checkout. El historial de migraciones alojadas sigue sin verificar. La medición no modificó infraestructura, publicaciones, correo ni pagos.

## 1. Resumen ejecutivo

- **Costo mensual base estimado de USD 45.** Supabase Pro Micro aporta USD 25 y Vercel Pro USD 20 de referencia. ImageKit Forever Free y Resend Free aportan USD 0. Para Turnstile se estima USD 0, pendiente de confirmación administrativa. Los USD 9,98 de otro proyecto de Supabase se excluyen de Mercaremate.
- **ImageKit.** Entre el 1 y el 11 de diciembre consumió 31,28 MB de los 20 GB mensuales. El almacenamiento es de 14,55 MB sobre 3 GB. El uso actual cabe en Forever Free. En la muestra anterior de cuatro fotos públicas, la miniatura de 320 px pesó 82,4% menos que la entrega sin transformación explícita.
- **Resend.** El plan Free registró 39 correos en el mes sobre una cuota de 3.000. Es prioritario vigilar el consumo cuando aumente la actividad comercial. Una futura ampliación debe evaluar también el presupuesto interno de despacho y el cron.
- **Supabase.** Las 55 consultas lentas reportadas y las estadísticas revisadas no justifican nuevas optimizaciones al tráfico actual. Sigue pendiente determinar la causa de las advertencias de Auth y los errores internos de base de datos.
- **Capacidad técnica.** Las pruebas anteriores muestran sensibilidad del catálogo al número de anuncios y la concurrencia, incluso cuando queda cuota contratada. La evidencia local con 10.000 anuncios llega a 25 usuarios virtuales durante 45 s en la variante estructural. El techo real de producción queda abierto.
- **Ingresos.** Los paquetes se leyeron de producción. La conversión actual vía checkout es cero mientras Wompi esté deshabilitado. Los cálculos comerciales son una referencia futura de ingresos brutos.

## 2. Inventario y capacidad contratada

| Servicio y uso | Contrato y capacidad disponible | Tarifas, límites y condición de cambio |
|---|---|---|
| **Supabase** PostgreSQL, Auth, REST/RPC y Realtime | **Pro, instancia Micro, Spend Cap activado. USD 25/mes atribuidos a Mercaremate.** | Pro incluye 8 GB de disco por proyecto, 250 GB de egress y 250 GB de egress cacheado, 100 GB de archivos, 100.000 MAU, 500 conexiones Realtime pico y 5 M de mensajes Realtime. Micro incluye 1 GB de RAM y 60 conexiones directas o 200 por pooler. Las proyecciones de excedentes usan la tarifa pública y dependen de los límites y reglas de Spend Cap de cada recurso. |
| **Vercel** frontend, CDN, rutas SEO y funciones | **Pro confirmado, USD 20/mes de referencia para Mercaremate.** El período analizado registró USD 0 de uso adicional atribuido al proyecto. En el equipo se observan ~74.352 solicitudes CDN y 2,442 GB en 22 días. Frente a 1 M/1 TB serían 925.648 solicitudes y ~997,56 GB disponibles al corte, **si** está en el tramo base Flat Rate CDN. El tramo y la capacidad del resto del ciclo deben verificarse. | USD 20/mes de referencia y USD 20 de crédito de uso de cómputo elegible por equipo Pro. Pro admite la actividad comercial. Hobby se limita al uso personal no comercial y su cron de baja frecuencia no cubre este horario. Flat Rate tiene tramos 1 M/1 TB incluido, 10 M/50 TB +USD 20, 50 M/50 TB +USD 100 y 150 M/50 TB +USD 300. Vercel cambia de tramo al ciclo siguiente según uso. Para modalidad bajo demanda o consumo de origen, invocaciones, CPU, memoria, builds y demás, confirmar tarifas y región de la factura. |
| **ImageKit** archivos de catálogo, entrega y variantes | **Forever Free confirmado, USD 0/mes.** Al corte quedan aproximadamente 19,97 GB de transferencia del mes y 2,985 GB de almacenamiento. | Free USD 0, 20 GB/mes de transferencia y 3 GB de DAM. Free detiene entrega o subidas al agotar el límite correspondiente. Lite USD 9, 40 GB entrega y 10 GB DAM, exceso USD 0,50 y 0,10/GB. Pro USD 89, 225 GB de cada recurso, exceso USD 0,45 y 0,09/GB. Transformaciones de imagen incluidas dentro de límites de entrega y procesamiento del producto. Revisar archivos máximos y condiciones de cuenta. No se identificó una prohibición general de comercio en la tarifa pública. |
| **Resend** despacho de actividad; SMTP Auth documentado | **Free confirmado, USD 0/mes.** Al corte quedan 2.961 correos de la cuota mensual y los 100 cupos diarios estaban disponibles en la captura. Falta el desglose por tipo de envío y confirmar el uso compartido con Auth. | Free USD 0, 100 correos/día y 3.000/mes; Pro USD 20, 50.000/mes sin tope diario de Free y exceso USD 0,90/1.000 si se habilita cobro por uso. API de referencia 10 solicitudes/s por equipo, confirmar límite específico. Dominios, retención y política antiabuso también aplican. Ampliar si se agota la cuota del proveedor, previa verificación de cupo interno y del SMTP compartido. |
| **Cloudflare Turnstile** control de bots | Widget **Mercaremate Auth** con estadísticas verificadas de 24 horas. Plan Free y USD 0/mes como referencia, pendientes de confirmación administrativa. | Free USD 0, desafíos ilimitados, 20 widgets/cuenta y 10 hostnames/widget. Enterprise cotizado si se necesitan más hostnames, widgets o funciones de empresa. No se identificó restricción de uso comercial en el plan público. |
| **GTM y dominio** | El HTML público referencia Google Tag Manager y el proyecto sirve mercaremate.com. No se verificaron etiquetas, costos ni renovación del dominio/buzón. | Sin cargo imputado en el modelo. Añadir los recurrentes de la factura si corresponden. No se imputaron pagos, otros servicios de Google ni Wompi. |

Las cuotas de la tabla corresponden a los planes confirmados, salvo Turnstile, cuyo plan sigue pendiente, y el tramo de CDN de Vercel, que se usa como supuesto de proyección.

## 3. Mediciones reales

### Supabase

**Revisión manual al 11 de diciembre de 2026.** Pro con instancia Micro y Spend Cap activado. Ciclo del **2 de diciembre de 2026 al 2 de enero de 2027**. La factura proyectada de **USD 34,98** se distribuye en **USD 25 para Mercaremate** y **USD 9,98 para otro proyecto independiente**.

| Métrica | Valor observado al corte | Cuota o referencia |
|---|---:|---|
| Cómputo | 232 h | Instancia Micro |
| Egress | 0,107 GB | 250 GB |
| Cached Egress | 0,013 GB | 250 GB |
| Storage | 0,007 GB | 100 GB |
| Realtime Peak Connections | 5 | 500 incluidas |
| Realtime Messages | 218 | 5.000.000 |
| Monthly Active Users | 3 | 100.000 |
| Log Ingestion | 0,034 GB | Consumo al corte |
| Edge Functions | 0 | Consumo al corte |
| Storage Image Transformations | 0 | Consumo al corte |
| CPU | 2% | Instancia Micro |
| Memoria | 38% | Instancia Micro |
| Disco | 16% | Porcentaje reportado por el panel |
| Conexiones máximas | 18 de 60 (30%) | 60 conexiones directas |
| Disk IO Balance | 99% | Saldo reportado por el panel |
| Slow Queries | 55 | Conteo reportado por el panel |

Las estadísticas de consultas revisadas no justifican nuevas optimizaciones con el tráfico actual. Se observaron advertencias de Auth y errores internos de base de datos. La causa exacta de ambos sigue sin confirmarse y quedan como observaciones abiertas.

La medición pública previa obtuvo HTTP 200 en los RPC de catálogo de créditos y configuración comercial, y 14 filas en una página de anuncios accesible a anónimos, limitada a 25. Las 14 filas describen la visibilidad pública en esa consulta. El desglose de tamaño y crecimiento por relación, las métricas agregadas de RPC y las ejecuciones de cron quedan fuera del corte revisado.

### Vercel

**Facturación del 18 nov. 03:00 al 10 dic. 03:00**, hora Colombia, API de cargos. Abarca todos los entornos con etiqueta del proyecto. Son unidades exportadas que pueden quedar fraccionadas por atribución. Los cargos sin etiqueta se conservan a nivel de equipo.

| Recurso | Proyecto Mercaremate | Equipo |
|---|---:|---:|
| Solicitudes CDN | ~47.455 | 74.352 |
| Fast Data Transfer | 0,260 GB | 2,442 GB |
| Fast Origin Transfer | 0,00277 GB | 3,708 GB |
| Function Invocations | ~2.801 | 20.664 |
| Fluid Active CPU | 0,0380 h | 0,2985 h |
| Fluid Provisioned Memory | 0,3159 GB-h | 5,0358 GB-h |
| Build CPU Minutes | 156 min | 172 min |
| Observability Events | ~52.696 | 114.669 |
| Importe de uso facturado al corte | USD 0 | USD 0 |
| Suscripción Pro observada al corte | Común al equipo | USD 14,67 |

**Observabilidad de producción del 10 al 11 dic., aproximadamente 11:18 a 11:18.** Las dos consultas quedaron separadas por cuatro segundos. Las cifras de CPU y duración son sumas de invocaciones y no representan el tiempo de respuesta que sintió una persona.

| Recurso | Solicitudes o invocaciones | Consumo |
|---|---:|---:|
| Todo HTTP | 3.931 | 26.059.910 B en ambas direcciones |
| Archivos estáticos | 3.295 | 25.047.019 B, ~96% del total |
| Rutas de función | 141 | 274.262 B |
| Rutas no encontradas | 304 | 463.593 B |
| Tipo sin clasificar | 191 | 275.036 B |
| SEO `/api/public-seo` | 34 HTTP 200 | 2.473 ms duración / 1.100 ms CPU; medias 73 / 32 ms |
| Despacho `/api/email-dispatch` | 106 HTTP 200 y 1 HTTP 401 | 32.560 ms duración / 4.380 ms CPU; medias 304 / 41 ms |
| `/api/imagekit-auth`, `/api/imagekit-delete` y `/api/profile-photo-upload` | Sin fila en esta ventana | Sin volumen detectado por función en la ventana |

El cron configura hasta 96 ejecuciones programadas por día. Las 107 invocaciones observadas del endpoint pueden incluir llamadas manuales, adicionales o rechazadas. Una respuesta 200 también es posible sin entregas. SEO agrupa portada, ficha, categoría, ciudad y sitemaps; no hay atribución por página del frontend que se sirvió desde caché. La portada pública medida devolvió HTTP 200, `x-vercel-cache: HIT` y HTML de **3.542 B**. Los cinco JS y un CSS referenciados inicialmente sumaron **558.579 B** de contenido decodificado y **161.096 B** si se recomprimen con gzip local. Se sirvieron con Brotli; el gzip local sirve como comparación. El módulo diferido principal de catálogo sumó **196.828 B** decodificado. Esto excluye otros imports, imágenes, tipografías y etiquetas. La referencia de navegación completa local fría de la Etapa 11 fue **390.524 B** de archivos equivalentes a Vercel.

### ImageKit

**Panel Forever Free, del 1 al 11 de diciembre de 2026.**

| Métrica | Valor observado | Cuota contratada |
|---|---:|---:|
| Transferencia | 31,28 MB (~0,16%) | 20 GB/mes |
| Solicitudes | ~1.320 | — |
| Transferencia media por solicitud | ~23,7 kB | — |
| Almacenamiento actual | 14,55 MB (~0,49%) | 3 GB |
| Procesamiento de video | 0 | — |
| Unidades de extensión | 0 | — |
| Caché de originales | 0 | — |

La capacidad actual cubre el consumo observado. Lite sigue disponible por USD 9/mes con 40 GB de transferencia y 10 GB de almacenamiento.

**Prueba previa de entrega.** Muestra de conveniencia, **4 fotos distintas entre 22 referencias de imagen normalizadas**, una solicitud por foto y variante. Envié `Accept` con AVIF y WebP para las variantes; todas devolvieron HTTP 200 y WebP. Las URL sin transformación explícita respondieron JPEG con el `Accept` genérico. El tamaño entregado sin variante aproxima el peso del original en la muestra. El almacenamiento de la cuenta se tomó del panel.

| Entrega | Media kB | Rango kB | Uso |
|---|---:|---:|---|
| Sin transformación explícita | 95,5 | 20,6–154,4 | Aproximación muestral de peso original |
| 128 px | 4,8 | 1,3–7,8 | Miniatura de galería |
| 320 px | 16,8 | 3,0–29,1 | Tarjeta, escritorio DPR 1 |
| 480 px | 27,6 | 4,3–48,1 | Tarjeta, móvil 390 px DPR 2 en el tamaño nominal |
| 560 px | 32,9 | 4,9–57,9 | Principal, escritorio de 1.440 px DPR 1 |
| 800 px | 53,1 | 7,0–93,0 | Principal, móvil 390 px DPR 2 en el tamaño nominal |

En una foto cuadrada de 800 × 800, la inspección del binario confirmó 128 × 128, 320 × 320, 480 × 480, 560 × 560 y 800 × 800 en las variantes respectivas. El módulo público de la ficha también contiene las anchuras y carga diferida indicadas. Los anchos se eligen según la imagen y el algoritmo del cliente. El bundle desplegado define tarjetas de 224/320/480/640/800 con `sizes` y `loading=lazy`, y construye variantes del endpoint público con `q-auto:eco,f-auto`. En la ficha, las opciones publicadas son 400/560/800/1120 para la principal y 64/128/192 para las miniaturas diferidas. Los tamaños efectivos varían con el ancho renderizado y el DPR. En un dispositivo real, `sizes=auto` puede cambiar la elección frente a los tamaños nominales.

**Verificación y clasificación.** Se verificaron el código servido de tarjetas y la respuesta transformada del CDN. Falta medir `currentSrc` y dimensiones efectivas en escritorio/móvil, solicitudes fuera de pantalla al inicio, duplicadas, fallback, visor y caché de sesión. El navegador puede empezar a descargar imágenes cerca de la zona visible aunque usen carga diferida. Las pruebas anteriores con Storage local no miden el CDN. Variantes URL ajenas a la cuenta o ya firmadas pueden conservar su URL; separar fotos heredadas y publicidad antes de estimar sobredimensionamiento. La muestra no aporta un conteo de transformaciones de cuenta.

| Unidad de planificación | Estimación decimal basada en la muestra |
|---|---|
| 1.000 publicaciones, 2/3/4 fotos | 0,191/0,286/0,382 GB en peso original aproximado, sin históricos, huérfanas, avatares ni archivos promocionales |
| 1.000 visitas de catálogo | Con 8/16/26 tarjetas de 22 kB de media ponderada, 0,176/0,352/0,572 GB |
| 1.000 visitas de ficha | Una principal más 1/2/3 miniaturas, aproximadamente 0,048/0,053/0,057 GB; abrir el visor puede añadir ~0,096 GB por cada 1.000 originales descargados |

### Resend y Turnstile

#### Resend Free

El panel del 11 de diciembre reportó **39 correos en el mes sobre 3.000 (1,30%)**, **0 en el día al momento de la captura sobre 100** y **0 contactos de marketing**. Costo mensual de USD 0. El total del panel no desglosa Auth, actividad comercial ni otros tipos de correo.

El cron invoca el trabajador cada 15 minutos, con hasta tres intentos por lote y un techo bruto de 288 intentos diarios. El presupuesto móvil de 24 horas está entre 1 y 80 y la referencia documentada es de 50 intentos. Las ventanas documentadas son las 09:00 para vencimientos y las 19:00 para mensajes, hora de Bogotá. Los controles vigentes de envío comercial se mantienen como base operativa.

Si Auth usa el mismo equipo de Resend, el volumen comercial queda limitado por el presupuesto interno, los turnos del cron y el saldo de las cuotas de Resend tras descontar los demás envíos. Cuando crezca la actividad comercial, Resend será prioritario en la revisión de consumo. Evaluar el límite diario, el mensual y el despacho interno antes de presupuestar cualquier ampliación.

#### Cloudflare Turnstile

Widget **Mercaremate Auth**, últimas 24 horas al corte del 11 de diciembre de 2026.

| Métrica | Valor observado |
|---|---:|
| Desafíos emitidos | 39 |
| Desafíos resueltos | 29 |
| Tasa de resolución | 74,36% |
| Validación exitosa de tokens | 100% |
| Verificaciones interactivas resueltas | 4 |
| Verificaciones no interactivas resueltas | 25 |
| Pre-clearance | 0 |

La tasa de resolución usa los desafíos emitidos como denominador y la validación exitosa usa los tokens sometidos a validación. La revisión respalda la configuración actual. El plan gratuito y USD 0 son referencias pendientes de confirmación administrativa.

## 4. Consumo por actividad

Valores de HTTP o cuerpos cuando hubo medición local. El costo marginal facturado puede ser cero dentro de la cuota. Para valorar cada GB adicional, usar como sensibilidad **ImageKit Lite USD 0,50**, **egreso Supabase Pro USD 0,09** y **Fast Data Transfer bajo demanda USD 0,15/GB como referencia regional**, cada uno solo en su recurso. Por ejemplo, 1.000 catálogos medios son 0,352 GB de ImageKit, equivalentes a USD 0,18 marginales si se agotó la bolsa Lite. CPU y fan-out Realtime se valorizan por separado. La siguiente matriz identifica los componentes que se deben atribuir a cada recorrido.

| Acción | Servicios y unidad de consumo |
|---|---|
| Inicio | Vercel HTML/JS/CSS y SSR si corresponde; Supabase 6 REST/RPC en portada anónima y 16 en portada autenticada local; ImageKit ~0,18–0,57 MB de catálogo según recorrido. |
| Categoría | Vercel SEO si hay navegación de documento; filtro local 2 REST/RPC y ~3,6 kB, más fotos nuevas de ImageKit. |
| Búsqueda | Supabase 3 REST/RPC por búsqueda en la captura local; bytes variables. ImageKit si cambian las tarjetas; el debounce evita equiparar pulsaciones con búsquedas. |
| Abrir publicación | Vercel SEO con entrada directa; hasta 7 REST/RPC y ~23,5 kB recibidos de Supabase en captura local que incluyó preparación; ImageKit ~0,048–0,057 MB de galería. |
| Registrar | Turnstile, Supabase Auth y SMTP de confirmación si se envía. La prueba inicial con error midió 1 HTTP; no sirve para calcular entregas. El registro funcional se validó posteriormente en local. |
| Iniciar sesión | Supabase Auth, hidratación de cuenta y Realtime al iniciar sesión; Turnstile si se exige; una cuenta única activa en el mes a efectos de Auth, no una por login. Correo solo cuando el flujo lo solicita. |
| Crear publicación | Supabase escribe anuncio, relaciones e inventario/créditos si hay cargo. Etapa 11 local con una foto: 5 HTTP, 4 REST/RPC y 3,5 kB de respuesta; la subida local usó otro transporte. |
| Cargar fotos | Vercel firma/autoriza, Supabase valida o registra cuota y referencias, subida de artículos directa a ImageKit. Estimación original ~95,5 kB por foto; hasta cuatro fotos por publicación; posible foto ya cargada si falla el formulario. |
| Renovar | Supabase valida cupo, vigencia e inventario, escribe historial y posible débito. Reutilizar fotos existentes evita subida nueva; no se midieron bytes independientes. |
| Favorito | Supabase inserta o elimina y revalida; sin sondeo periódico del flujo según Etapa 8C. No se midió costo unitario aislado. |
| Solicitud de compra | 1 REST/RPC, 83 B de cuerpo enviado y 46 B recibidos en prueba local. Supabase genera solicitud y avisos; eventual correo de actividad sujeto a categoría. |
| Aceptar solicitud | RPC Supabase, posibles reserva, chat, avisos, Realtime y correo. El trabajo SQL incluye más que la llamada HTTP. |
| Mensajes | Supabase persiste y entrega vía Realtime; 4 REST/RPC y 550 B de cuerpos combinados para dos mensajes y dos lecturas locales. El email puede agruparse en resumen. |
| Cerrar venta | Supabase finaliza inventario, recibo e historial; Realtime y correo según eventos habilitados. |
| Donación | Supabase para solicitud, selección, entrega y, si se cumple la regla, abono de 1 crédito; ImageKit para fotos; avisos por canal y correo según categoría. |
| Perfil | Etapa 8C estima 3 llamadas principales de resumen comercial más pestañas opcionales; Auth y avatar al cargar si aplican. |
| Notificaciones | Supabase para lecturas, estados y eventos Realtime; para correo, cron Vercel, RPC de cola y Resend. El número de destinatarios y pestañas define el fan-out. |

## 5. Proyección de demanda

**Niveles B/M/A** equivalen a bajo, medio y alto. El denominador es MAU autenticado. Visitantes anónimos y bots se añaden al tráfico sin incrementar ese denominador. Los multiplicadores son supuestos para planificación, con rango amplio por falta de analítica de sesiones. La mezcla foto móvil/escritorio usa 60/40 de la Etapa 11. Las acciones por MAU son medias de cohorte e incluyen usuarios que no venden ni conversan.

| Supuesto mensual por MAU, salvo donde se indique | B | M | A |
|---|---:|---:|---:|
| Sesiones de cuentas | 2 | 5 | 10 |
| Sesiones de visitantes sin cuenta | 1 | 3 | 8 |
| Peticiones de buscadores por MAU, sin JS | 0,2 | 1 | 4 |
| Catálogos por sesión humana | 0,8 | 1 | 1,3 |
| Búsquedas o filtros por sesión humana | 0,3 | 0,8 | 1,8 |
| Fichas por sesión humana | 0,4 | 1 | 2 |
| Publicaciones activas por MAU | 0,15 | 0,35 | 0,75 |
| Publicaciones nuevas al mes por MAU | 0,10 | 0,25 | 0,55 |
| Fotos por publicación | 2 | 3 | 4 |
| Tarjetas descargadas por vista de catálogo | 8 | 16 | 26 |
| Conversaciones por MAU | 0,1 | 0,35 | 0,9 |
| Mensajes por conversación | 3 | 8 | 15 |
| Solicitudes comerciales por MAU | 0,10 | 0,40 | 1,20 |
| Favoritos nuevos por MAU | 0,3 | 1 | 3 |
| Correos de Auth/seguridad por MAU | 0,04 | 0,12 | 0,30 |
| Correos comerciales y resúmenes por MAU | 0,06 | 0,30 | 1,20 |
| Pico de sockets por MAU | 0,3% | 1% | 3% |
| Respuestas Vercel por sesión humana | 22 | 40 | 70 |
| MB Vercel por sesión humana | 0,12 | 0,22 | 0,38 |
| MB Supabase por sesión humana | 0,08 | 0,16 | 0,35 |

Para correo comercial el supuesto combina transacciones, vencimientos y resúmenes agrupados por destinatario. A mayor uso aumenta la fracción con avisos. Las categorías apagadas reducen entregas reales. Los picos de sockets aproximan concurrencia autenticada, incluyendo pestañas; la simultaneidad HTTP, conexiones PostgreSQL y usuarios virtuales de k6 son métricas distintas.

**Fórmulas.** S = MAU × (sesiones con cuenta + anónimas). Tráfico ImageKit = S × (catálogos/sesión × bytes por catálogo + fichas/sesión × bytes por ficha). DAM = activas × fotos × 95,5 kB; cada mes nuevo genera adicionalmente altas × fotos × 95,5 kB antes de bajas. Vercel = S × peticiones por sesión + bots + 2.880 cron, y transferencia por sesión más 10 kB por bot. Supabase egreso = S × MB por sesión + 10 kB por bot. Se proyectan llamadas REST/RPC de cliente con 16 por sesión autenticada, 6 por anónima, 3 por búsqueda, 7 por ficha, 4 por publicación, 2 por mensaje, 2 por solicitud incluyendo la aceptación media y 1 por favorito. Es un orden de magnitud y puede sumar lecturas de preparación. Agregar 2.880–14.400 RPC/mes del trabajador si se ejecuta habilitado (preparación, reclamos, finalizaciones; los saltos de cola pueden elevarlo). Los bots y las funciones SEO pueden agregar más lecturas según caché. BD crece con altas, imágenes de referencia, solicitudes, mensajes, favoritos, notificaciones e historial. Para ordenar el riesgo se modelan **8 kB por alta con referencias**, **2 kB por solicitud**, **1 kB por mensaje o favorito**, **1 kB por aviso** (un aviso por solicitud y por mensaje en la aproximación) y **1 kB por alta para movimientos de créditos**. Estos coeficientes incluyen índices a modo de reserva orientativa. El almacenamiento real, bloat, WAL, retención y base inicial se verifican por separado. Realtime se aproxima con 4 entregas por mensaje de chat y 4 por solicitud para varios receptores; quedan fuera otros eventos y reconexiones.

### Demanda mensual estimada

GB decimales. El crecimiento de BD es bruto, antes de retención. El pico de sockets se redondea hacia arriba. Las columnas de uso pueden crecer por tráfico de los otros proyectos del equipo.

| MAU/nivel | Sesiones | Activas | Fotos nuevas | GB ImageKit / DAM | CDN / GB Vercel | GB Supa. / REST miles | BD MB nuevas | Chat mensajes / pico WS | Correo Auth / actividad |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 100 B | 300 | 15 | 20 | 0,05 / 0,00 | 9.500 / 0,04 | 0,02 / 5,06 | 0,21 | 30 / 1 | 4 / 6 |
| 100 M | 800 | 35 | 75 | 0,32 / 0,01 | 34.980 / 0,18 | 0,13 / 18,16 | 1,00 | 280 / 1 | 12 / 30 |
| 100 A | 1.800 | 75 | 220 | 1,54 / 0,03 | 129.280 / 0,69 | 0,63 / 59,18 | 3,85 | 1.350 / 3 | 30 / 120 |
| 500 B | 1.500 | 75 | 100 | 0,24 / 0,01 | 35.980 / 0,18 | 0,12 / 25,30 | 1,05 | 150 / 2 | 20 / 30 |
| 500 M | 4.000 | 175 | 375 | 1,62 / 0,05 | 163.380 / 0,89 | 0,65 / 90,80 | 5,03 | 1.400 / 5 | 60 / 150 |
| 500 A | 9.000 | 375 | 1.100 | 7,72 / 0,14 | 634.880 / 3,44 | 3,17 / 295,90 | 19,27 | 6.750 / 15 | 150 / 600 |
| 1.000 B | 3.000 | 150 | 200 | 0,48 / 0,03 | 69.080 / 0,36 | 0,24 / 50,60 | 2,10 | 300 / 3 | 40 / 60 |
| 1.000 M | 8.000 | 350 | 750 | 3,24 / 0,10 | 323.880 / 1,77 | 1,29 / 181,60 | 10,05 | 2.800 / 10 | 120 / 300 |
| 1.000 A | 18.000 | 750 | 2.200 | 15,44 / 0,29 | 1.266.880 / 6,88 | 6,34 / 591,80 | 38,55 | 13.500 / 30 | 300 / 1.200 |
| 5.000 B | 15.000 | 750 | 1.000 | 2,40 / 0,14 | 333.880 / 1,81 | 1,21 / 253,00 | 10,50 | 1.500 / 15 | 200 / 300 |
| 5.000 M | 40.000 | 1.750 | 3.750 | 16,20 / 0,50 | 1.607.880 / 8,85 | 6,45 / 908,00 | 50,25 | 14.000 / 50 | 600 / 1.500 |
| 5.000 A | 90.000 | 3.750 | 11.000 | 77,18 / 1,43 | 6.322.880 / 34,40 | 31,70 / 2.959,00 | 192,75 | 67.500 / 150 | 1.500 / 6.000 |
| 10.000 B | 30.000 | 1.500 | 2.000 | 4,80 / 0,29 | 664.880 / 3,62 | 2,42 / 506,00 | 21,00 | 3.000 / 30 | 400 / 600 |
| 10.000 M | 80.000 | 3.500 | 7.500 | 32,40 / 1,00 | 3.212.880 / 17,70 | 12,90 / 1.816,00 | 100,50 | 28.000 / 100 | 1.200 / 3.000 |
| 10.000 A | 180.000 | 7.500 | 22.000 | 154,37 / 2,87 | 12.642.880 / 68,80 | 63,40 / 5.918,00 | 385,50 | 135.000 / 300 | 3.000 / 12.000 |
| 25.000 B | 75.000 | 3.750 | 5.000 | 12,00 / 0,72 | 1.657.880 / 9,05 | 6,05 / 1.265,00 | 52,50 | 7.500 / 75 | 1.000 / 1.500 |
| 25.000 M | 200.000 | 8.750 | 18.750 | 81,00 / 2,51 | 8.027.880 / 44,25 | 32,25 / 4.540,00 | 251,25 | 70.000 / 250 | 3.000 / 7.500 |
| 25.000 A | 450.000 | 18.750 | 55.000 | 385,92 / 7,16 | 31.602.880 / 172,00 | 158,50 / 14.795,00 | 963,75 | 337.500 / 750 | 7.500 / 30.000 |
| 50.000 B | 150.000 | 7.500 | 10.000 | 24,00 / 1,43 | 3.312.880 / 18,10 | 12,10 / 2.530,00 | 105,00 | 15.000 / 150 | 2.000 / 3.000 |
| 50.000 M | 400.000 | 17.500 | 37.500 | 162,00 / 5,01 | 16.052.880 / 88,50 | 64,50 / 9.080,00 | 502,50 | 140.000 / 500 | 6.000 / 15.000 |
| 50.000 A | 900.000 | 37.500 | 110.000 | 771,84 / 14,32 | 63.202.880 / 344,00 | 317,00 / 29.590,00 | 1.927,50 | 675.000 / 1.500 | 15.000 / 60.000 |
| 100.000 B | 300.000 | 15.000 | 20.000 | 48,00 / 2,87 | 6.622.880 / 36,20 | 24,20 / 5.060,00 | 210,00 | 30.000 / 300 | 4.000 / 6.000 |
| 100.000 M | 800.000 | 35.000 | 75.000 | 324,00 / 10,03 | 32.102.880 / 177,00 | 129,00 / 18.160,00 | 1.005,00 | 280.000 / 1.000 | 12.000 / 30.000 |
| 100.000 A | 1.800.000 | 75.000 | 220.000 | 1.543,68 / 28,65 | 126.402.880 / 688,00 | 634,00 / 59.180,00 | 3.855,00 | 1.350.000 / 3.000 | 30.000 / 120.000 |

## 6. Proyección económica

| Servicio | Base mensual atribuida | Evidencia |
|---|---:|---|
| Supabase Pro Micro | USD 25 | Confirmado para Mercaremate. La proyección de USD 34,98 incluye USD 9,98 de otro proyecto. |
| Vercel Pro | USD 20 | Referencia mensual. USD 0 de cargos adicionales de uso atribuidos en el período analizado. |
| ImageKit Forever Free | USD 0 | Confirmado. |
| Resend Free | USD 0 | Confirmado. |
| Cloudflare Turnstile | USD 0 | Referencia de plan gratuito pendiente de confirmación administrativa. |
| **Total base estimado** | **USD 45** | **Aprox. COP 158.892** a la TRM del informe. |

Valores en **USD/mes**, salvo columnas expresadas en COP. **TRM COP 3.530,93/USD del 11 dic. 2026**. Todos los escenarios excluyen impuestos y conversión bancaria. Imputé USD 20 de Vercel a Mercaremate, con la base Flat Rate CDN para un proyecto aislado. El equipo comparte cuotas y crédito. El crédito Pro se presume suficiente para el cómputo modelado, con la escala observada (0,038 h CPU, 0,316 GB-h y ~2.801 ejecuciones por proyecto en 22 días). Como prueba de sensibilidad, con una invocación SEO por sesión humana más una por petición de buscador, el escenario de 100.000 MAU alto tendría hasta 2,2 M invocaciones SEO modeladas, unas 20 h de CPU y 45 h de duración de funciones usando las medias del día observado. A 2 GB provisionados serían unas 90 GB-h. Esta aproximación no mide SSR por ruta, builds ni los demás proyectos. Si la duración sube por saturación, revisar el crédito en la factura. No supuse plazas adicionales, cambios de instancia ni otra tarifa regional. Supabase parte de Pro Micro con Spend Cap activado y USD 25 atribuidos a Mercaremate. Los excedentes proyectados de Realtime y egress son escenarios de costo si se admite consumo adicional. Con el tope activo, los límites del proveedor pueden restringir el servicio al agotar determinadas cuotas. La capacidad sostenida del Micro y el efecto de la retención sobre los 8 GB incluidos quedan por determinar. El modelo conserva fuera de la tabla el posible exceso de disco de USD 0,125/GB.

ImageKit parte de Forever Free y proyecta la opción pública menos costosa que cubre la demanda y el almacenamiento activo. Resend parte de Free y se cotiza por **demanda** bajo el supuesto de Auth compartido, 30 días uniformes y sin otros proyectos. Donde la tabla muestra «Cola», el límite actual de referencia impide materializar parte de ese volumen; el valor Resend indica el presupuesto si se atendiera esa demanda. Para Turnstile se mantiene USD 0 como referencia pendiente de confirmación administrativa y otros recurrentes USD 0 presupuestados por falta de factura. No se incluyen tarifas bancarias, extra de dominios, dominios ni buzón. Las cifras no constituyen una factura ni un compromiso de plan.

**Impuestos.** La tarifa general colombiana de IVA es 19%. La exclusión para computación en la nube depende de la naturaleza del servicio y de que se cumplan los requisitos del art. 476 del Estatuto Tributario. Verificar al proveedor, factura, moneda, IVA aplicado, retenciones y tratamiento contable antes de ajustar el modelo. Como reserva máxima simple del modelo, aplicar ×1,19 a la porción gravada. Sobre USD 45 serían USD 53,55 o COP 189.081 si se gravara todo. El cargo de tarjeta puede diferir de la TRM por tasa, fecha de liquidación y comisiones.

**Alertas en tabla.** Img = se supera Free, Cola = más de 50 intentos/día promedio, Mail = sobre 3.000/mes de Resend Free, DB/RT = se supera egreso o una bolsa Realtime Pro, CDN = se supera 1 M de solicitudes en Flat Rate. Son umbrales de referencia y las cuotas compartidas pueden adelantarlos. ImageKit Free alcanzaría 20 GB de transferencia a **~41.670 MAU B, ~6.170 MAU M y ~1.295 MAU A**. Con el **tramo base de CDN supuesto en el modelo**, Vercel cruza ~15.060 B, ~3.106 M o ~789 A si se mantienen esos volúmenes por sesión. En consecuencia la CDN cruza antes que ImageKit en el conjunto de cuotas de referencia. El catálogo o las ráfagas de correo pueden ser anteriores a ambos. Los umbrales de MAU son disparadores, sin fecha estimable mientras no exista ritmo de crecimiento medido.

| MAU/nivel | Supabase | Vercel | ImageKit | Resend | Total USD | Total COP | USD/MAU | USD/1.000 MAU | COP/MAU | COP/1.000 MAU | Umbrales superados |
| --- | --- | --- | --- | --- | --- | --- | ---: | ---: | --- | --- | --- |
| 100 B | 25,00 | 20,00 | 0,00 | 0,00 | 45,00 | 158.892 | 0,4500 | 450,00 | 1.588,92 | 1.588.918 | — |
| 100 M | 25,00 | 20,00 | 0,00 | 0,00 | 45,00 | 158.892 | 0,4500 | 450,00 | 1.588,92 | 1.588.918 | — |
| 100 A | 25,00 | 20,00 | 0,00 | 0,00 | 45,00 | 158.892 | 0,4500 | 450,00 | 1.588,92 | 1.588.918 | — |
| 500 B | 25,00 | 20,00 | 0,00 | 0,00 | 45,00 | 158.892 | 0,0900 | 90,00 | 317,78 | 317.784 | — |
| 500 M | 25,00 | 20,00 | 0,00 | 0,00 | 45,00 | 158.892 | 0,0900 | 90,00 | 317,78 | 317.784 | — |
| 500 A | 25,00 | 20,00 | 0,00 | 0,00 | 45,00 | 158.892 | 0,0900 | 90,00 | 317,78 | 317.784 | — |
| 1.000 B | 25,00 | 20,00 | 0,00 | 0,00 | 45,00 | 158.892 | 0,0450 | 45,00 | 158,89 | 158.892 | — |
| 1.000 M | 25,00 | 20,00 | 0,00 | 0,00 | 45,00 | 158.892 | 0,0450 | 45,00 | 158,89 | 158.892 | — |
| 1.000 A | 25,00 | 40,00 | 0,00 | 0,00 | 65,00 | 229.510 | 0,0650 | 65,00 | 229,51 | 229.510 | CDN |
| 5.000 B | 25,00 | 20,00 | 0,00 | 0,00 | 45,00 | 158.892 | 0,0090 | 9,00 | 31,78 | 31.778 | — |
| 5.000 M | 25,00 | 40,00 | 0,00 | 0,00 | 65,00 | 229.510 | 0,0130 | 13,00 | 45,90 | 45.902 | CDN |
| 5.000 A | 25,00 | 40,00 | 27,59 | 20,00 | 112,59 | 397.554 | 0,0225 | 22,52 | 79,51 | 79.511 | Img, Cola, Mail, CDN |
| 10.000 B | 25,00 | 20,00 | 0,00 | 0,00 | 45,00 | 158.892 | 0,0045 | 4,50 | 15,89 | 15.889 | — |
| 10.000 M | 25,00 | 40,00 | 9,00 | 20,00 | 94,00 | 331.907 | 0,0094 | 9,40 | 33,19 | 33.191 | Img, Cola, Mail, CDN |
| 10.000 A | 25,00 | 120,00 | 66,18 | 20,00 | 231,18 | 816.295 | 0,0231 | 23,12 | 81,63 | 81.629 | Img, Cola, Mail, CDN |
| 25.000 B | 25,00 | 40,00 | 0,00 | 0,00 | 65,00 | 229.510 | 0,0026 | 2,60 | 9,18 | 9.180 | CDN |
| 25.000 M | 25,00 | 40,00 | 29,50 | 20,00 | 114,50 | 404.291 | 0,0046 | 4,58 | 16,17 | 16.172 | Img, Cola, Mail, CDN |
| 25.000 A | 35,00 | 120,00 | 161,41 | 20,00 | 336,41 | 1.187.854 | 0,0135 | 13,46 | 47,51 | 47.514 | Img, Cola, Mail, DB/RT, CDN |
| 50.000 B | 25,00 | 40,00 | 9,00 | 20,00 | 94,00 | 331.907 | 0,0019 | 1,88 | 6,64 | 6.638 | Img, Cola, Mail, CDN |
| 50.000 M | 25,00 | 120,00 | 70,00 | 20,00 | 235,00 | 829.769 | 0,0047 | 4,70 | 16,60 | 16.595 | Img, Cola, Mail, CDN |
| 50.000 A | 41,03 | 320,00 | 335,08 | 42,50 | 738,61 | 2.607.973 | 0,0148 | 14,77 | 52,16 | 52.159 | Img, Cola, Mail, DB/RT, CDN |
| 100.000 B | 25,00 | 40,00 | 13,00 | 20,00 | 98,00 | 346.031 | 0,0010 | 0,98 | 3,46 | 3.460 | Img, Cola, Mail, CDN |
| 100.000 M | 35,00 | 120,00 | 133,55 | 20,00 | 308,55 | 1.089.468 | 0,0031 | 3,09 | 10,89 | 10.895 | Img, Cola, Mail, DB/RT, CDN |
| 100.000 A | 91,76 | 320,00 | 682,41 | 110,00 | 1.204,17 | 4.251.826 | 0,0120 | 12,04 | 42,52 | 42.518 | Img, Cola, Mail, DB/RT, CDN |

Para fechar ampliaciones, extrapolar con datos consecutivos comparables. Con crecimiento mensual estable g > 0 y MAU actual N, meses = techo de log(umbral/N) / log(1+g) con piso 0. Un mes de mínimo tráfico no justifica atribuir a usuarios reales las solicitudes de bots o el costo fijo.


## 7. Punto de equilibrio comercial

Consulta pública `wompi_credit_packages` del 11 dic., seis paquetes activos, y `market_commercial_config` del mismo corte. La disponibilidad del catálogo de paquetes no habilita cobro. La revisión desplegada mantiene `PAID_TOPUPS_ENABLED=false` y el checkout requiere el entorno de Sandbox local.

| Créditos | Precio COP | COP/crédito | Ahorro frente a precio de lista | Descuento |
|---:|---:|---:|---:|---:|
| 1 | 2.500 | 2.500 | 0 | 0% |
| 5 | 11.500 | 2.300 | 1.000 | 8% |
| 10 | 22.000 | 2.200 | 3.000 | 12% |
| 20 | 42.000 | 2.100 | 8.000 | 16% |
| 50 | 100.000 | 2.000 | 25.000 | 20% |
| 100 | 187.500 | 1.875 | 62.500 | 25% |

El precio de lista es COP 2.500/crédito. El margen bruto por crédito antes de costos cae hasta 25% por paquete, mientras el ingreso por compra aumenta. La configuración pública devuelve publicación pagada, destacado, renovación pagada y desbloqueo a **1 crédito** cada uno; duración **60 días**, **3 cupos gratuitos**, **2 créditos de bienvenida**, **1 unidad de inventario incluida** y máximo **5**, y **2 donaciones activas** con recompensa configurada de **1 crédito** por donación elegible. Los créditos gratuitos consumidos no generan ingreso. Los tres cupos son simultáneos y reutilizables. Dos créditos por cada 1.000 cuentas nuevas confirmadas representan hasta 2.000 usos pagables cubiertos, equivalentes a COP 5 M al precio de lista si todos se consumieran en sustitución de compras. El efecto real depende de redención y conducta; aplicar una reducción automática de ingresos de COP 5 M inflaría el impacto. Las donaciones también pueden diferir la primera compra.

**Método.** Referencia de un paquete de 5 créditos por comprador/mes. Ingreso bruto de equilibrio continuo = total COP de infraestructura. Compras mínimas enteras = techo(costo/11.500); créditos vendidos = compras × 5. Para una mezcla de paquetes, sustituir 11.500 por el ticket ponderado por compras. Los créditos inmediatamente siguientes a la venta de un paquete se contabilizan como emitidos, aunque no se gasten ese mes.


| MAU/nivel | COP bruto necesario | Compras de 5 | Créditos vendidos | Conversión mínima | Créditos equivalentes a 2.500–1.875 COP/unidad |
|---|---:|---:|---:|---:|---:|
| 100 B | 158.892 | 14 | 70 | 14,00% | 64–85 |
| 100 M | 158.892 | 14 | 70 | 14,00% | 64–85 |
| 100 A | 158.892 | 14 | 70 | 14,00% | 64–85 |
| 500 B | 158.892 | 14 | 70 | 2,80% | 64–85 |
| 500 M | 158.892 | 14 | 70 | 2,80% | 64–85 |
| 500 A | 158.892 | 14 | 70 | 2,80% | 64–85 |
| 1.000 B | 158.892 | 14 | 70 | 1,40% | 64–85 |
| 1.000 M | 158.892 | 14 | 70 | 1,40% | 64–85 |
| 1.000 A | 229.511 | 20 | 100 | 2,00% | 92–123 |
| 5.000 B | 158.892 | 14 | 70 | 0,28% | 64–85 |
| 5.000 M | 229.511 | 20 | 100 | 0,40% | 92–123 |
| 5.000 A | 397.548 | 35 | 175 | 0,70% | 160–213 |
| 10.000 B | 158.892 | 14 | 70 | 0,14% | 64–85 |
| 10.000 M | 331.908 | 29 | 145 | 0,29% | 133–178 |
| 10.000 A | 816.281 | 71 | 355 | 0,71% | 327–436 |
| 25.000 B | 229.511 | 20 | 100 | 0,08% | 92–123 |
| 25.000 M | 404.292 | 36 | 180 | 0,14% | 162–216 |
| 25.000 A | 1.187.841 | 104 | 520 | 0,42% | 476–634 |
| 50.000 B | 331.908 | 29 | 145 | 0,06% | 133–178 |
| 50.000 M | 829.769 | 73 | 365 | 0,15% | 332–443 |
| 50.000 A | 2.607.981 | 227 | 1.135 | 0,45% | 1.044–1.391 |
| 100.000 B | 346.032 | 31 | 155 | 0,03% | 139–185 |
| 100.000 M | 1.089.469 | 95 | 475 | 0,10% | 436–582 |
| 100.000 A | 4.251.840 | 370 | 1.850 | 0,37% | 1.701–2.268 |

Los créditos equivalentes se calculan por unidad. Si solo se venden paquetes enteros, se puede necesitar emitir más créditos. Con la base de USD 45 se necesitan 14 compras de 5 créditos, COP 161.000 brutos y 70 créditos emitidos.

### Conversión comercial simulada

Ingresos brutos en COP mensuales con un paquete de COP 11.500 por comprador. Comparar cada fila con los tres costos B/M/A para ese número de MAU. La tabla permite compradores esperados fraccionarios.

| MAU | 1% | 2% | 3% | 5% | 10% |
|---:|---:|---:|---:|---:|---:|
| 100 | 11.500 | 23.000 | 34.500 | 57.500 | 115.000 |
| 500 | 57.500 | 115.000 | 172.500 | 287.500 | 575.000 |
| 1.000 | 115.000 | 230.000 | 345.000 | 575.000 | 1.150.000 |
| 5.000 | 575.000 | 1.150.000 | 1.725.000 | 2.875.000 | 5.750.000 |
| 10.000 | 1.150.000 | 2.300.000 | 3.450.000 | 5.750.000 | 11.500.000 |
| 25.000 | 2.875.000 | 5.750.000 | 8.625.000 | 14.375.000 | 28.750.000 |
| 50.000 | 5.750.000 | 11.500.000 | 17.250.000 | 28.750.000 | 57.500.000 |
| 100.000 | 11.500.000 | 23.000.000 | 34.500.000 | 57.500.000 | 115.000.000 |

**Bruto, estructura e impuestos.** El costo de infraestructura se toma de la sección 6, separado del ingreso bruto. No hay comisión de cobro operativo aplicada en el modelo. Si se habilitara un proveedor, el ingreso neto por compra sería `ticket − comisión fija − (ticket × comisión porcentual) − impuestos atribuibles`. Dividir el costo total por ese neto y redondear al entero superior. Mantener en renglones separados IVA de facturas de proveedores, posible IVA de la venta, retenciones, reembolsos y contracargos. No se presume tarifa futura de Wompi, responsable fiscal ni impuesto sobre la venta de créditos. Con pagos deshabilitados, la conversión simulada no es una previsión de caja.

## 8. Capacidad, cuellos de botella y umbrales

**Capacidad local anterior.** [Etapa 11](docs/mercaremate-etapa-11.md) observó 6 REST/RPC en portada anónima, 16 autenticadas y 73 tramas WebSocket por pestaña en diez minutos del caso multipestaña. Su carga mixta inicial con 2.000 anuncios dio p95 3.013 ms con 10 VU y 54,5% de errores. [Iteración posterior](docs/mercaremate-catalogo-rendimiento.md) a 2.000 anuncios completó 50 VU con p95 1.754 ms y 0% errores, y falló a 100 VU con p95 5.001 ms y 33,73% errores. A 10.000 anuncios la [variante estructural](docs/mercaremate-catalogo-optimizacion-estructural.md) completó 25 VU durante 45 s, con 7,15 solicitudes/s, p95 1.821 ms y 0% errores. PostgreSQL alcanzó ~7,75 núcleos en la máquina local y ~530 MiB. Son referencias por cohorte y variante, con recursos locales. No se verificó esta revisión SQL en producción. Los casos con más de 10.000 publicaciones proyectadas ameritan contraste con el catálogo real y la latencia de producción. No se repitió la carga.

**Primeros umbrales comprobables.** En CDN Vercel, la ventana de equipo equivale aproximadamente al 7,4% de 1 M solicitudes. A ritmo lineal, serían ~101.400 en 30 días. El primer cambio de tramo del modelo sería B a ~15.060 MAU, M a ~3.106 y A a ~789; antes de 1 M hay que confirmar el tramo y agregar el resto del equipo. Segundo tramo cruza 10 M y el siguiente 50 M. El cupo comercial de referencia de 50/día llegaría a ~25.000/5.000/1.250 MAU B/M/A y la cuota Free Resend mensual a ~30.000/7.143/2.000; la diaria puede acercarse antes por picos y Auth. ImageKit Lite empieza a facturar transferencia adicional por encima de 40 GB. A volumen alto el modelo compara Lite con Pro según almacenamiento y egress. En Realtime el pico incluido Pro de 500 llegaría a ~166.667/50.000/16.667 MAU. El límite duro Pro de 10.000 conexiones concurrentes, el pico incluido facturable y las conexiones PostgreSQL son tres límites separados. Auth Pro llega a 100.000 MAU modelados, sin margen si existen otros usuarios o proyectos en la misma cuota.

### Umbrales propuestos, sin configuración ni alertas nuevas

Usar el límite de la cuenta confirmada y el pronóstico de cierre de ciclo para cuotas acumuladas. Para picos usar el máximo/p95 por hora y ventanas de actividad; para retención comparar fecha y tamaño mensual. La tabla da valores de referencia; para cualquier plan alternativo aplicar los mismos porcentajes a su cupo confirmado.

| Recurso y base | 50% | 70% | 85% | 95% |
|---|---:|---:|---:|---:|
| ImageKit Free egress, 20 GB | 10 | 14 | 17 | 19 |
| ImageKit Free DAM, 3 GB | 1,5 | 2,1 | 2,55 | 2,85 |
| ImageKit Lite egress/DAM, 40/10 GB | 20/5 | 28/7 | 34/8,5 | 38/9,5 |
| Vercel CDN base, 1 M req / 1 TB | 500k / 500 GB | 700k / 700 GB | 850k / 850 GB | 950k / 950 GB |
| Vercel crédito elegible, USD 20 | 10 | 14 | 17 | 19 |
| Resend Free, 100/día y 3.000/mes | 50 / 1.500 | 70 / 2.100 | 85 / 2.550 | 95 / 2.850 |
| Resend Pro, 50.000/mes | 25.000 | 35.000 | 42.500 | 47.500 |
| Presupuesto cola 50/24 h | 25 | 35 | 42,5 | 47,5 |
| Lote cron 3 / 15 min, media de lotes saturados y atraso | 1,5 | 2,1 | 2,55 | 2,85 |
| Supabase Pro egress y egress cacheado, 250 GB cada uno | 125 | 175 | 212,5 | 237,5 |
| Supabase Pro disco DB / Storage, 8 / 100 GB | 4 / 50 | 5,6 / 70 | 6,8 / 85 | 7,6 / 95 |
| Supabase Pro Auth, 100.000 MAU | 50.000 | 70.000 | 85.000 | 95.000 |
| Supabase Pro Realtime, 500 picos / 5 M mensajes | 250 / 2,5 M | 350 / 3,5 M | 425 / 4,25 M | 475 / 4,75 M |
| Supabase Micro directo/pooler, 60/200 | 30/100 | 42/140 | 51/170 | 57/190 |
| CPU y memoria Supabase, capacidad provisionada | 50% | 70% | 85% | 95% |
| Turnstile Free, widgets / hostnames por widget | 10 / 5 | 14 / 7 | 17 / 8,5 | 19 / 9,5 |

Redondear hacia arriba si se trata de recursos indivisibles. Usar el 50% para documentar tendencia, 70% para revisar cuota y ritmos, 85% para evaluar capacidad y costo antes del próximo ciclo, 95% para elevar la revisión operativa. Revisar además 429 o agotamiento de correo, demora del mensaje más antiguo y ejecuciones perdidas de cron, fallos de desafío, timeouts y p95 de catálogo. El p95 local de 2 s fue el umbral de las pruebas previas, útil de referencia hasta definir presupuesto de latencia de producción. Para métricas sin cuota comercial (consultas, RPC, cron) comparar p95, volumen/fallos y recursos que consumen. Al crecer la actividad comercial, priorizar Resend junto con la capacidad interna de despacho. El CDN, el atraso de la cola y el p95 del catálogo ayudan a distinguir aumentos de facturación de cambios en el servicio.

## 9. Datos pendientes que requieren revisión manual

| Servicio | Pendiente o limitación del corte |
|---|---|
| Supabase | Causa exacta de las advertencias de Auth y los errores internos de base de datos. El corte tampoco caracteriza el crecimiento histórico por tabla, el tamaño absoluto de la base, la carga sostenida ni el detalle por ruta RPC y job de cron. |
| Vercel | Tramo y red CDN activos, saldo de crédito del equipo y desglose por ruta del ciclo completo. Los totales de facturación conservan su ventana de 22 días y la observabilidad, su ventana de 24 horas. |
| ImageKit | Detalle por variante, dimensiones efectivas y medición de carga diferida en dispositivos. El panel confirma uso agregado y almacenamiento total. |
| Resend | Desglose de los 39 correos por tipo de envío, uso compartido con Auth y presupuesto de despacho efectivo para futuras proyecciones. |
| Turnstile | Confirmación administrativa del plan y su costo. La ventana del widget abarca 24 horas. |
| Dominio y buzón | Importe de renovación, período e impuestos, si corresponden. |

### Cierre de la Etapa 12

Queda completada la medición inicial de consumo y costos operativos al 11 de diciembre de 2026. Los datos de cada proveedor conservan su ventana de observación. La base de USD 45 mensuales sirve para presupuesto y los 24 escenarios de crecimiento conservan sus supuestos históricos de tráfico y actividad. Las integraciones de Google, Facebook y Apple siguen pospuestas y Wompi sigue desactivado.

## 10. Fuentes oficiales

Consultadas el **11 de diciembre de 2026**, hora de Colombia. Las cifras nuevas de cuenta y widget provienen de la revisión manual aportada en esa fecha.

- [Supabase precios y recursos](https://supabase.com/pricing), [Reports](https://supabase.com/docs/guides/observability/reports), [pico Realtime facturable](https://supabase.com/docs/guides/platform/manage-your-usage/realtime-peak-connections) y [límites operativos Realtime](https://supabase.com/docs/guides/realtime/limits).
- [Vercel precios](https://vercel.com/pricing), [plan Pro](https://vercel.com/docs/plans/pro-plan), [Flat Rate CDN](https://vercel.com/docs/pricing/flat-rate-cdn), [red y transferencia](https://vercel.com/docs/pricing/networking) y [tarifa regional](https://vercel.com/docs/pricing/regional-pricing). Evidencia de cuenta obtenida mediante API Vercel y CLI Metrics, con agregados de facturación y producción separados.
- [ImageKit planes](https://imagekit.io/plans/), [parámetros de facturación](https://imagekit.io/docs/how-pricing-works) y [Usage Analytics](https://imagekit.io/docs/usage-analytics).
- [Resend precios](https://resend.com/pricing), [límite de solicitudes](https://resend.com/docs/api-reference/rate-limit) y [Metrics Dashboard](https://resend.com/changelog/enhanced-metrics-dashboard).
- [Cloudflare Turnstile planes](https://developers.cloudflare.com/turnstile/plans/).
- [TRM oficial de la Superintendencia Financiera en Datos Abiertos](https://www.datos.gov.co/Econom-a-y-Finanzas/Tasa-de-Cambio-Representativa-del-Mercado-TRM/32sa-8pi3), vigencia 11 de diciembre de 2026; [DIAN, tarifa general](https://normograma.dian.gov.co/dian/compilacion/docs/oficio_dian_8714_2019.htm) y [DIAN, exclusión de computación en la nube](https://www.dian.gov.co/atencionciudadana/contactenos/Annimos%20PQRS/2026DP000061655.pdf#page=10).
