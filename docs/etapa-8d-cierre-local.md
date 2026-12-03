# Etapa 8D · Cierre local

## Cambios y resultados

- Retirado `src/pages/MasterPage.jsx`. La revisión de referencias, rutas, importaciones directas y diferidas y del bundle confirmó que el módulo estaba desconectado. `StaffConsole` sirve las rutas vigentes de Operaciones y Dirección. El historial del módulo permanece en Git.
- 570 pruebas aprobadas, compilación correcta y lint con 0 errores y 0 advertencias. `npm audit` reportó 0 vulnerabilidades conocidas. Se conservaron las dependencias y el lockfile.
- Seis scripts SQL completados en Supabase local con datos de prueba: 6A, 6B, cierre de 6B, 7, 8B y 8C. Cubren las reglas comerciales, privacidad, permisos y RLS, administración, saldos, bonificaciones, inventario, reservas vencidas, confirmaciones duplicadas y reversiones. Los bloqueos de escritura se revisaron en SQL y la lectura de inventario se verificó sin bloqueo de escritura. Queda pendiente una prueba de reservas simultáneas mediante dos sesiones independientes.
- HTTP local: inicio, Bogotá, una categoría vigente, una ficha de prueba, los tres sitemaps, robots, gestión y privacidad respondieron. Una ficha inexistente devolvió 404. La categoría y ficha de muestra tenían un canonical cada una y `noindex`. Las solicitudes anónimas a referencias privadas de ubicación, identidades de comprador y beneficiario e ID interno de imagen fueron rechazadas por PostgREST. La respuesta SEO pública usa `no-store` y la suite verifica el retiro por moderación.
- Solo `.env.example` está versionado entre los archivos de entorno revisados. La búsqueda de valores privados conocidos en 178 archivos del bundle no encontró coincidencias. El archivo local ignorado `.vercel/.env.production.local` quedó con permisos de propietario (0600).
- Sin migraciones nuevas. Quedan pendientes pruebas interactivas en escritorio y móvil, incluida la sincronización real entre pestañas, cambio de cuenta, navegación, chat, permisos por rol, consola e invalidación de vistas abiertas. La eliminación de una página pública y la purga de su imagen en el CDN se verifican por separado.

## Inventario y consumo

| Proceso | Frecuencia y propósito |
|---|---|
| Funciones Vercel | `public-seo` sirve HTML y sitemaps. `legal-operator` sirve datos legales. `imagekit-auth`, `imagekit-delete`, `profile-photo-upload` y `profile-photo` gestionan imágenes. `wompi-checkout` y `wompi-events` gestionan el pago y su verificación. `email-dispatch` procesa la cola. |
| Vercel Cron y Resend | `email-dispatch` cada 15 min para drenar la cola. Si el despacho está desactivado, omite el procesamiento. |
| PostgreSQL | `mercaremate-sale-reservation-expiry` cada 5 min para liberar reservas sin usuarios conectados. `mibatute-chat-retention` a las 04:59 del cron para aplicar la retención. Ambos activos en local. |
| Supabase Realtime | Catálogo por ciudad y categoría, buzón privado por cuenta y general, soporte de personal, mensajes/presencia por conversación y cambios de acuerdos de recogida. Activación según sesión o vista. La señal privada existente incluye cambios de inventario. |
| Inventario | Reacciona a avisos, foco y reconexión. Respaldo de 60 s solo con el chat abierto y visible. Se limpia al ocultar la pestaña o cerrar el chat. Los avisos agrupan lecturas con una ventana de 1,5 s. |
| Favoritos y reputación | Favoritos sin sondeo, con memoria por usuario, evento de almacenamiento y revalidación deduplicada durante 30 s al volver o abrir la sección. Reputación con caché en memoria de 60 s e invalidación al calificar. |
| Catálogo, perfil y versión | Catálogo revalida al volver tras 10 min. Perfil comercial actualiza al vencer el cupo temporal y reintenta al minuto si falla. El archivo estático de versión se consulta cada 10 min si la pestaña está visible y al volver, con deduplicación. |
| Temporizadores de interfaz | Relojes de publicación y retención de chat a 60 s. Cuenta regresiva de perfil, autenticación y navegación a 1 s cuando aplica. Banners y patrocinados a 6,5 s y destacados a 4 s. Estos temporizadores son visuales. |
| Otros servicios externos | Supabase para datos, autenticación, Storage y Realtime. ImageKit para imágenes públicas. Vercel para alojamiento. Resend para correo. Wompi para pagos. Cloudflare Turnstile para CAPTCHA. Etiqueta de Google existente. |

Frente a 8A, 8B y 8C conservan las funciones, tareas programadas y canales. El respaldo de inventario baja de 40 a un máximo de 10 lecturas por 10 min visibles, sin contar la lectura inicial ni eventos. Favoritos pasa de 20 a 0 lecturas periódicas en ese intervalo. Con la pestaña oculta, ambos generan 0 lecturas periódicas de respaldo. Son estimaciones de código, pendientes de contrastar con sesiones reales. Los cambios de inventario pueden emitir avisos adicionales en el canal privado existente.

## Etapas 9 y 10

**Bloqueantes para el lanzamiento**

- Verificar que el CAPTCHA de Supabase Auth rechace solicitudes sin token válido. Revisar políticas de Storage, RLS, RPC y roles efectivos contra los de local, con cuentas sintéticas.
- Verificar los proyectos y variables de Vercel para cada entorno, el aislamiento de credenciales y las rotaciones que correspondan. Comparar esquema e historial de migraciones con local y resolver diferencias. Confirmar respaldo y ensayar restauración y reversión del despliegue.
- Aprobar los documentos legales. Preparar DNS, TLS, redirecciones, callbacks y reversión del dominio. Comprobar canonicals, sitemaps y `noindex` durante la transición.
- Probar escritorio y móvil, navegación, consola, publicación, chat y gestión. Confirmar la purga de una imagen moderada en ImageKit, incluidas URL directas y variantes.
- Antes de habilitar pagos, verificar el webhook directo firmado de Wompi con Sandbox en el dominio público, más repetición y conciliación. Antes de habilitar correo real, validar remitente, DNS de entrega y cola con destinatarios controlados.

**Seguimiento**

- Verificar la propiedad en Google Search Console y activar la indexación únicamente con aprobación, tras confirmar redirecciones, canonicals y sitemaps públicos. Vigilar cobertura y URL excluidas.
- Medir Core Web Vitals, errores de consola, invocaciones, uso de Realtime, consumo del CDN y estado de la cola con tráfico real.

Producción, dominio y configuración de proveedores quedaron intactos. La auditoría de dependencias consultó el registro de npm. El trabajo quedó local, sin commit, push ni despliegue.
