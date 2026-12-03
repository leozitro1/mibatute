# Mercaremate · Cierre local de la etapa 8E-D

Referencia anterior al rediseño: commit `8aab01a` (cierre de 8C). La verificación combina pruebas automatizadas, SQL contra Supabase local, HTTP de loopback y revisión del código. Los flujos que requieren interacción visual están en la sección H.

## A. Funcionalidades verificadas

| Área | Evidencia local |
|---|---|
| Navegación | Revisión de las diez secciones, cierre de sesión, regreso al inicio, avisos y acciones pendientes. Las listas mantienen sus estados de búsqueda, filtros y paginación. La bandeja de usuarios permanece montada al abrir y cerrar el chat integrado. |
| Publicaciones y operaciones | Pruebas de elegibilidad de edición, pausa, reactivación, vigencia, renovación, destacados, inventario, reservas, ventas externas, entrega, eliminación, donaciones y postulaciones. Agotadas usa el mismo criterio que la fila y tiene prueba específica. Las calificaciones mantienen el diálogo y la acción existentes. |
| Mensajes | Una declaración de `ChatMessenger` en el marketplace, con presentación excluyente entre panel integrado y lateral. El hilo se identifica por cuenta y conversación. Al desmontar, su efecto cancela el respaldo, retira eventos y elimina el canal. Suite de visibilidad, deduplicación, privacidad y retención aprobada. |
| Créditos y pagos | SQL local para saldo, beneficios, abono y consumo, paquetes y recomendado, confirmación, abono único, recibos, recuperación tardía, permisos y reversiones. El flujo Wompi conserva la cotización y validación del servidor. |
| Favoritos, reputación, cuenta y soporte | Suite y código revisados para deduplicación y sincronización de favoritos, moderación, perfil y privacidad del avatar, validación de cuenta y clasificación de calificaciones pendientes. Soporte y solicitudes de datos conservan sus controladores existentes. |

## B. Regresión corregida

Al cambiar directamente de una cuenta autenticada a otra, `MarketplaceApp` conservaba durante la hidratación algunos paneles, referencias y cachés de la cuenta anterior. La transición ahora oculta el área autenticada, cancela lecturas de catálogo pendientes e invalida aperturas de chat. Vacía artículos privados, notificaciones, favoritos, destinos pendientes y diálogos de créditos. La referencia anterior de retorno de Wompi se retira al salir de la cuenta y su diálogo queda ligado al usuario autenticado. El perfil sigue usando una clave por cuenta para desmontar saldo, historial, reputación, formularios y soporte anteriores. Conserva las políticas del servidor.

## C. Resultados

- **572 pruebas aprobadas**, sin fallos ni omisiones. Compilación correcta y lint con **0 errores y 0 advertencias**.
- **SQL local:** 6A, 6B, cierre de 6B, 7 SEO, 8B y 8C aprobados.
- **Reservas simultáneas:** aprobadas con dos sesiones independientes, dos conversaciones y una sola unidad en una copia descartable de Supabase local. Ambas sesiones usaron el rol autenticado del vendedor sintético. Se observó que B esperaba el bloqueo de A; tras el commit de A, B fue rechazada por falta de unidades. Resultado final: 0 disponibles, 1 reservada, 0 vendidas y 1 reserva activa. La copia fue eliminada al finalizar.
- **HTTP local:** 200 en inicio, Bogotá, Ciclismo, sitemap, robots, Privacidad, Términos, Solicitudes de datos y los módulos de perfil y chat. Una ficha inexistente devolvió 404. Inicio conserva `noindex, follow`.
- **Dependencias:** `npm audit` reportó 0 vulnerabilidades conocidas.

## D. Consumo antes y después

Los disparadores y volúmenes de esta tabla son estimaciones por revisión de código. Las verificaciones reales de esta sesión son las pruebas y respuestas HTTP descritas arriba. Queda pendiente una traza de red autenticada que mida solicitudes por recorrido.

| Recorrido | Antes | Después |
|---|---|---|
| Entrada y Publicaciones | Perfil/Auth, saldo, reputación, calificaciones emitidas, insignias, contexto propietario `article_context`, actividad, tres RPC de créditos y detalles de verificación y vendedor. | Conserva identidad, permisos, saldo, reputación, contexto y actividad. Difiere tres RPC de créditos y los detalles de verificación y vendedor. Filtrar y paginar sigue siendo local. |
| Abrir Mensajes | Bandeja `profile_chat_history` y lecturas de compras y postulaciones al abrir Buzón. Los avisos dependían de la subpestaña. | Conserva la bandeja y el precargado de Compras que ya hacía Buzón. Avisos y Soporte se activan por separado. Abrir la bandeja no lee historiales individuales. |
| Seleccionar conversación | Contexto autorizado, historial, comprobaciones del hilo y canales de mensajes, presencia y recogida según el caso. | Mismas fuentes para chat integrado o lateral, con un hilo activo. La bandeja usa los contadores disponibles y el efecto del hilo anterior retira su canal cuando se desmonta. |
| Compras y Donaciones | `my_rescue_applications`, `chats`, `my_market_purchases` y actividad agrupada. Donaciones propias dentro de Publicaciones. | Mismos servicios y caché. Donaciones ofrecidas y postulaciones aplican un filtro local sobre las dos listas existentes. |
| Favoritos | Colección por cuenta, refresco por apertura o foco, deduplicación de 30 s y señal entre pestañas. | Mismo controlador y disparadores. Precio público reutilizado cuando ya está cargado. Sin lecturas por favorito. |
| Créditos y Movimientos | `sale_publication_status`, `donation_application_status` y `my_commercial_credits` consultaban juntas al montar el perfil. | Dos lecturas al abrir Créditos, la tercera al abrir Movimientos. El saldo inicial sigue en `account_credit_status`. La RPC de movimientos conserva su alcance y se carga bajo demanda. |
| Paquetes y recargas | Paquetes al abrir el diálogo y recargas al desplegar el historial, de cinco filas por página. | Paquetes en Créditos; la confirmación usa la oferta seleccionada y el servidor revalida. Historial en su pestaña, con el límite y la reutilización de la página consultada. |
| Datos personales | Identidad y ubicación llegaban juntas. Verificación y registro detallados montaban al entrar al perfil. | Una lectura de identidad y ubicación. Solo la primera apertura de Datos personales monta el detalle de verificación y vendedor. La insignia sigue disponible desde el inicio mediante un controlador compartido. |
| Soporte y cambios de sección | Soporte podía estar dentro del Buzón. `support_inbox` y `support_thread` se pedían al activar bandeja e hilo. | Una sola bandeja en Soporte con sus lecturas y paginación vigentes. Al salir se desmonta el soporte o el chat integrado correspondiente. |
| Diez minutos inactivo o pestaña oculta | Favoritos sin sondeo. Inventario, hasta diez lecturas de respaldo en diez minutos con chat de inventario abierto y visible, fuera de señales reales. | Igual. Ocultar o cerrar el chat cancela el respaldo de inventario. Favoritos e inventario tienen cero lecturas periódicas de respaldo en pestaña oculta; los mensajes todavía pueden llegar por su suscripción si el chat sigue abierto. |

## E. Seguridad y privacidad

SQL comprobó la proyección SEO y restricciones de acceso a ubicación, compradores, conversaciones y operaciones comerciales. La revisión de fuente comprobó la separación por cuenta de las claves de perfil, saldo, favoritos y borradores, además del descarte de respuestas de notificaciones pertenecientes al UID anterior. El cambio A → B debe repetirse en navegador con cuentas sintéticas para observar ausencia de datos transitorios y liberación de canales.

## F. Dependencias

Manifiesto y lockfile intactos. La auditoría consultó el registro npm. No se instalaron ni actualizaron paquetes.

## G. Archivos de esta etapa

- `src/MarketplaceApp.jsx`: limpieza de sesión privada, avisos, cachés, diálogos, aperturas pendientes y retorno de Wompi.
- `docs/etapa-8e-d-cierre-local.md`: resultados y pendientes.

## H. Pruebas manuales pendientes

No se utilizó el navegador interno, según las instrucciones del proyecto. Quedan pendientes las capturas, recorridos interactivos, trazas de navegador y el pago Sandbox desde la nueva interfaz.

- **360, 390, 430, 768, 1024, 1280, 1440 y 1920 px:** menú Más, menú lateral, cabecera, formularios, tarjetas, menús contextuales, diálogos, textos largos, vacíos, carga, errores, contraste, foco, teclado, consola y blancos táctiles. Validar la web móvil y la app instalada, áreas seguras, teclado y ausencia de desbordamientos.
- **Navegación y sesión:** visitar las diez secciones, cerrar sesión y volver al inicio. Abrir avisos, filas y calificaciones pendientes. Validar filtros y paginación. Cambiar de A a B con paneles privados abiertos y observar consola, contenido y suscripciones.
- **Operaciones:** edición, pausa, reactivación, renovación, destacados, inventario, reserva, venta externa, confirmación, eliminación, donaciones, postulaciones y calificación. Validar favoritos y eliminación entre dos pestañas. Revisar foto, verificación, vendedor, soporte, solicitudes, seguimiento y cierre con cuentas sintéticas.
- **Chat y créditos:** chat lateral, integrado y móvil. Enviar y recibir, revisar no leídos y conservar borrador, posición y filtros al volver. Ejercitar recogida, reservas, denuncia, chat cerrado y teclado móvil. Recorrer paquete, confirmación, widget Sandbox, retorno, conciliación, saldo e historial. Medir lecturas con caché fría/caliente, durante diez minutos de inactividad y con la pestaña oculta.

## I. Comprobaciones con HTTPS público

En las etapas autorizadas, verificar recepción directa y firma del webhook Wompi Sandbox, reintentos, retorno y conciliación. Revisar callbacks de Supabase Auth, CAPTCHA, TLS y redirecciones con el dominio aprobado. Validar remitente y entrega real de correo antes de habilitarlo, además de la purga de imágenes retiradas en ImageKit usando URLs directas y variantes.

## J. Bloqueantes antes del lanzamiento

Completar los recorridos manuales críticos de H y corregir cualquier fallo constatado. Comparar esquema, migraciones y permisos efectivos de producción, comprobar respaldos y restauración, preparar configuración de Vercel y credenciales, obtener aprobación legal y confirmar DNS y reversión. La indexación queda aplazada hasta validar canonicals y sitemaps con el dominio aprobado. Pagos y correo reales permanecen sujetos a sus comprobaciones públicas.

## K. Infraestructura y producción

El diff frente a 8C conserva `api/`, `supabase/`, `vercel.json`, `package.json` y `package-lock.json`. El rediseño no añadió funciones Vercel, RPC, tablas, canales Realtime, sondeos periódicos, tareas programadas, dependencias ni proveedores. Se conservan la privacidad de 8B y la caché, deduplicación y suspensión del sondeo de 8C. Producción, dominio, DNS, indexación, cobros y despliegue permanecen intactos. La etapa 9A queda pendiente de autorización.
