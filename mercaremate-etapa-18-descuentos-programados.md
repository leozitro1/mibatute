# Mercaremate · Etapa 18
## Descuentos programados y filtro Ofertas

Implementación local en main, disponible en [localhost](http://127.0.0.1:5174). Las cuatro migraciones están instaladas en el contenedor supabase_db_mibatute. Producción sigue en la etapa anterior. La publicación de esta etapa requiere autorización.

### Arquitectura y reglas

El catálogo ya ordenaba, filtraba y paginaba identificadores con home_article_page. Después solicitaba las columnas visibles de los artículos de esa página. Se integró el precio efectivo en ambas lecturas. La selección «Ofertas» añade una condición a la consulta existente y permite combinar ciudad, localidad, categoría, subcategoría, búsqueda, tipo, verificación, condición y rango. Se conserva la prioridad de destacados. El filtro comparte el recuento y la paginación del catálogo.

La programación es opcional y gratuita. Las ventas gratuitas, pagadas y destacadas pasan por la misma operación de alta. Las donaciones quedan excluidas. PostgreSQL conserva el precio base de articulos y una fila de sale_offers por publicación con su ciclo, precio original, inicio, plazo, porcentaje, vencimiento del plazo y precio calculado en COP. Un descuento es visible al alcanzar la fecha prevista si hay unidades disponibles y la publicación sigue visible. Es una evaluación al leer, independiente del proceso de correo. Las consultas de la ficha SEO y las páginas SSR reciben el precio de seo_public_articles. La ficha, los favoritos cargados y los enlaces directos reutilizan los artículos del catálogo.

La opción «Hoy» activa el descuento al guardar. Se mantiene el primer plazo positivo como selección inicial cuando está disponible. El Super Admin puede retirar la opción. Se admite una reducción de 5, 10, 15 o 20 % después de 7, 14 o 30 días. El cálculo utiliza pesos enteros, redondea medio peso hacia arriba y exige un importe positivo e inferior al original. Se eligió iniciar el plazo completo al programar o modificar la oferta, incluso para publicaciones preexistentes. Así se evita atribuir antigüedad anterior sin evidencia. La fecha del formulario es estimada y se muestra en hora colombiana. La base determina la fecha definitiva. Se rechazan plazos que alcancen o superen la vigencia restante.

Al cambiar el precio antes de la fecha se borra la programación. Después de la fecha, el cambio retira la oferta y conserva el registro de uso del ciclo. Al agotarse definitivamente el inventario se cancela la programación pendiente. Una venta parcial mantiene la oferta sobre el saldo disponible. Una pausa no reinicia el reloj. Renovar con un ciclo nuevo elimina el registro anterior.

La RPC schedule_offer bloquea la publicación, valida propietario, precio esperado, estado, vigencia, condiciones y configuración. La escritura directa en sale_offers está restringida. Los usuarios públicos solo pueden consultar los campos comerciales de las ofertas visibles. La gestión del vendedor llega en article_context. La solicitud de compra recalcula el precio al adquirir el bloqueo y rechaza una cotización desactualizada. Una solicitud pendiente conserva su precio unitario y el vendedor confirma explícitamente las condiciones originales. La activación no reescribe acuerdos ni reservas.

### Ajustes para la revisión

- En Mis publicaciones, Acciones abre una ventana con iconos. Descuento explica la activación y el aviso por correo cuando está habilitado. Desde allí se puede programar, modificar o cancelar una oferta pendiente y consultar la activa.
- Con descuento se combina con Solo destacados, búsqueda y filtros existentes. Incluye ventas disponibles con ofertas activas. Excluye las pausadas, agotadas, vencidas, retiradas y pendientes de activación.
- La lista, los destacados y la ficha muestran el precio anterior tachado junto al precio final en negrita. Se retiró el porcentaje de la presentación pública y se amplió el espaciado entre dígitos en la ficha.
- Hoy figura antes de 7, 14 y 30 días. El descuento inmediato consume la única activación del ciclo. La revisión del formulario muestra el precio resultante antes de confirmar.

### Administración y correo

Configuración comercial incluye los interruptores de alta, filtro y aviso y las opciones de plazos y porcentajes. Los cambios requieren Super Admin y se registran en staff_audit. La configuración reutiliza market_commercial_settings. Las autorizaciones previas conservan sus términos.

email_prepare_digests aprovecha la ejecución existente. prepare_offer_mail toma hasta 30 ofertas visibles por lote con bloqueo y SKIP LOCKED. Usa el evento published, los controles de correo existentes y una clave única por artículo y ciclo. email_claim valida de nuevo visibilidad y propietario, respeta la expiración y el límite diario. La plantilla de Resend incluye el asunto «¡Tu producto ahora está en oferta!», nombre, imagen compatible con ImageKit, artículo, importes, porcentaje y enlace. La invitación a destacar por un crédito solo aparece para artículos sin destacar. Se comprobó la cola con datos locales, sin enviar mensajes externos.

### Migraciones en orden

1. supabase/migrations/20270203000000_stage18_offers.sql incorpora reglas, administración, precios, compras y correo.
2. supabase/migrations/20270203010000_stage18_catalog_access.sql adapta los permisos y la proyección al catálogo ejecutado con los privilegios del visitante. Se deben instalar las cuatro antes de exponer la nueva interfaz.
3. supabase/migrations/20270203020000_stage18_immediate_offer.sql habilita Hoy y conserva las demás opciones existentes.

4. supabase/migrations/20270203030000_stage18_visible_offer_prices.sql alinea la lectura de precios con el filtro, incluidas las publicaciones con vencimiento implícito. Se comprobó la bicicleta de prueba con $418.000 tachados y $397.100 en la tarjeta y la ficha de móvil y escritorio.

### Archivos de aplicación y pruebas

- src/components/PublicationActions.jsx, PublicationActions.css, UserProfile.css, ProfileListFilters.jsx, ProfileListFilters.css, profileFilters.js y ProductDetailDesign.css. Pruebas en tests/profile-filters.test.js.

- src/MarketplaceApp.jsx, src/components/ArticleFields.jsx, PublishModal.jsx, ProductCard.jsx, ProductDetail.jsx, FeaturedTicker.jsx, UserProfile.jsx y editArticleData.js.
- src/components/Offers.jsx, Offers.css, offerAmount.js y offerContext.js.
- src/supabase/articleService.js, src/staff/StaffOffers.jsx, src/staff/StaffSaleInventory.jsx y src/email/templates.js.
- tests/offers.test.js, scripts/check-stage18-revision-local.sql y scripts/check-purchase-candidates-local.mjs con la opción --offer.

### Resultados

- La suite general de la primera entrega pasó 635 pruebas. Tras los ajustes se repitieron las pruebas de PostgreSQL y las 16 pruebas de filtros y paginación, todas satisfactorias. Se comprobó la ventana de acciones con datos simulados en móvil y escritorio y el precio en la ficha y la lista reales de localhost. La última revisión de filtros pasó ESLint específico y git diff --check. La suite completa queda por repetir antes de publicar.
- PostgreSQL local con fechas simuladas y reversión de datos de prueba. Se comprobaron las 12 combinaciones, edición, cancelación, cambio de precio, límite de ciclo, renovación, venta parcial y total, pausa, reactivación, activación en el límite, privacidad, acceso de terceros, precio en la ficha y en seo_article, búsqueda con ciudad, localidad, precio y Ofertas. Una venta de $51.000 con 10 % pasó a $45.900. Se aceptaron solicitudes previas al precio original y nuevas al precio rebajado.
- Dos preparaciones produjeron un solo aviso. Se comprobó el contexto del correo, la invitación condicional y el límite diario. Se comprobó que deshabilitar altas preserva ofertas existentes.
- Seis conexiones PostgreSQL independientes inmediatamente después de activar una oferta sobre una unidad. Tres solicitudes admitidas, tres rechazadas por capacidad, precio anterior rechazado, una aceptación y cierre de las dos restantes. La prueba no sincronizó transacciones a ambos lados del instante exacto.
- La API local anónima respondió HTTP 200 al catálogo y a la selección de atributos de oferta. El intento de consultar directamente la fecha obtuvo HTTP 401.
- Se verificó el botón Ofertas en la portada de localhost a 390 y 1.200 px. Se ajustó el precio móvil para evitar cifras partidas. Las capturas muestran los componentes del formulario y la tarjeta con datos sintéticos.

### Rendimiento y recursos

Base local con 10.126 artículos. Medias de diez llamadas posteriores al calentamiento, rol de base de datos local, sin ofertas activas. La consulta normal pasó de 235,6 a 252,8 ms y el orden ascendente por precio de 236,9 a 241,4 ms en la primera migración. El filtro vacío tardó 4,6 ms. La versión anterior ignoraba la opción Ofertas.

Después del ajuste de acceso, con rol anónimo, 100 ofertas simuladas y 98 resultados visibles, tres llamadas por variante dieron 495,2 ms para catálogo, 486,7 ms para orden ascendente y 232,3 ms para Ofertas ordenadas. Los dos ensayos tienen permisos y datos distintos. No se puede atribuir su diferencia al descuento. Los tiempos corresponden a SQL local, sin transferencia ni renderizado.

Hay una fila opcional por artículo programado, índices de activación y avisos, más trabajo en PostgreSQL y unos campos adicionales en la respuesta. El catálogo evita reutilizar listas cuando se aproxima una activación dentro de la ventana de caché. La revisión de avisos añade trabajo al proceso de correo existente. No hay nuevas funciones Vercel, cron, servicios, canales Realtime ni consultas periódicas del navegador.

### Pendientes antes de producción

Verificar definiciones y permisos remotos, medir con una distribución realista de ofertas y revisar planes de ejecución con muchas publicaciones pausadas. La selección de correos limita las filas procesadas, aunque puede examinar más candidatos cuando no son visibles. Una pantalla abierta puede conservar el precio anterior hasta volver a consultar. En ese caso PostgreSQL rechaza la compra desactualizada. Falta verificar con sesión completa el recorrido de Super Admin, la edición desde el perfil, la expiración natural y los favoritos fuera de la página cargada. La prueba de SEO verificó el importe de la RPC que alimenta el renderizado. No se hizo una compra real ni un envío por Resend.

### Capturas locales

![Formulario y tarjeta en escritorio](stage18-revision-1200.png)

![Formulario y tarjeta en móvil](stage18-revision-390.png)
