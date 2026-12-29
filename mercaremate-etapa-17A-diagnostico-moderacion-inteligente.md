# Mercaremate · Etapa 17A
## Diagnóstico de moderación inteligente

**Conclusión.** Es viable incorporar análisis contextual previo al guardado sin consultar a OpenAI para cada texto. PostgreSQL debe decidir qué puede guardarse directamente y exigir una autorización verificable en los casos dudosos. La prioridad es cerrar la diferencia de donaciones y separar las señales ambiguas de las prohibiciones inequívocas. Añadir una llamada desde el formulario dejaría abiertas las rutas directas a Supabase.

**Alcance y evidencia.** Lectura estática de la rama local main, base 8773ace, incluidos cambios pendientes. Se contrastaron componentes, servicios, migraciones y el esquema candidato local de Supabase. Este último es una referencia anterior a las migraciones recientes. No se consultó producción ni se certificaron sus permisos efectivos. No se ejecutaron pruebas, solicitudes a la API de moderación ni cambios operativos. El chat privado posterior a la aceptación queda excluido.

## 1. Estado actual

En los cuatro flujos el navegador se comunica con Supabase. La validación autoritativa existente reside en funciones y disparadores de PostgreSQL. No se identificó una etapa común en Vercel que inspeccione estos textos antes de escribirlos, ni clasificación contextual con IA, presupuesto o cola común de revisión previa.

| Módulo | Formulario y servicio | Supabase y cobertura efectiva según el código |
|---|---|---|
| Preguntas y respuestas | Son FAQ redactadas por quien publica. No se encontró un foro de preguntas de compradores. ArticleFaqEditor y articleFaqIssue comprueban hasta 5 pares completos, 160 caracteres por pregunta y 600 por respuesta, preguntas repetidas normalizadas, contactos, términos y ubicaciones precisas. ArticleFaq las muestra. | articulos.faq es JSONB. La restricción de tabla y el disparador article_faq_validate con guard_article_faq y canonical_article_faq controlan forma, claves, límites, duplicados y cada texto. Detectan también patrones de dirección, vivienda y coordenadas. Se omite la revalidación de FAQ intactas. **Cobertura convencional en ambas capas.** |
| Solicitud de compra | ProductDetail muestra aviso, contador y mensaje opcional de hasta 200 caracteres. purchaseMessageIssue valida antes de confirmar. MarketplaceApp llama a request_sale_purchase. | La versión de cuatro argumentos aplica purchase_message_issue. La firma antigua delega sin mensaje. Se guarda en chats.purchase_request.message. guard_purchase_request exige un permiso de la transacción en sale_contact_permits. **Control de contacto en ambas capas, sin diccionario administrativo de insultos.** El aviso al vendedor no necesita incluir el texto privado. |
| Postulación de donación | ProductDetail usa detectarContenidoNoPermitido al escribir y enviar. Exige justificación de 10 a 140 caracteres. donationApplications.js llama a apply_for_donation. | La RPC verifica longitud recortada, identidad, cuenta, disponibilidad, duplicados y cupos. Escribe en postulaciones.justificacion. En la RPC y las guardas revisadas no se encontró un filtro equivalente de contacto o abuso. **Brecha prioritaria**. Un cliente autenticado que cumpla los demás requisitos podría omitir el filtro visual llamando a la RPC, incluso si no tiene INSERT directo. |
| Títulos y descripciones | ArticleFields, publicationSteps, PublishModal y EditArticleModal usan validaciones compartidas. Título de hasta 160 y descripción de hasta 4.000 caracteres. | Alta mediante publish_article_with_credit, edición mediante updateArticle con UPDATE directo sobre articulos y edición administrativa mediante staff_edit_article. guard_publication_text revisa campos nuevos o cambiados, incluidos alias title/titulo y description/descripcion, con publication_text_problem. **Cobertura convencional en servidor**, sin interpretación de intención. |

**Supervisión existente.** StaffPublicationRules utiliza staff_publication_rules y staff_save_publication_rule, con permiso team, versión de edición y registro en staff_audit. Permite administrar términos y frases activos. El cliente obtiene publication_text_rules, comparte peticiones simultáneas y conserva la lista cinco minutos. Si falla la carga, el servidor conserva la última palabra. No se puede deducir del código qué términos están activos en producción. Las migraciones locales 20270201040000 y 20270201050000 añaden consulta y filtro de solicitudes en StaffChatAudit, con permiso chat_audit, motivo y auditoría de acceso. Es supervisión posterior del mensaje disponible, sin historial completo garantizado. Su despliegue no está confirmado.

## 2. Qué detectan los filtros y dónde fallan

- **Publicaciones y FAQ.** articleValidation.js y las funciones publication_text_fold, publication_match_key y publication_text_problem normalizan variantes de escritura. El cliente trata mayúsculas, tildes, Unicode, caracteres invisibles y algunos caracteres visualmente parecidos. Se recomponen ciertas letras separadas y expresiones como «arroba» y «punto». Se reconocen correos, enlaces con protocolo o www, una lista de dominios, usuarios con @ y referencias a redes según contexto. Se convierten dígitos escritos en español y se examinan secuencias de 7 a 15 cifras con separadores, móviles colombianos con o sin 57, prefijos internacionales y palabras cercanas de contacto. El diccionario compara palabras o frases normalizadas, incluidas sustituciones de letras por números o símbolos.
- **Compras.** Añade fijos colombianos, usuarios cortos, más extensiones de dominio y menciones explícitas de WhatsApp, Telegram y otras redes. La función SQL aprovecha solo el error de contacto del filtro general mediante el prefijo del texto del error. Cambiar esa redacción podría romper la detección heredada. Conviene devolver códigos estables. La exclusión del diccionario es deliberada en la migración actual.
- **Donaciones.** contentFilter.js utiliza patrones de teléfono con al menos siete cifras, correo, HTTP y www, más listas fijas de contactos e insultos por subcadena. Puede bloquear «amigo» por contener «ig». enmascararContenido cubre algunos teléfonos, correos y enlaces, pero deja otros identificadores. No basta como anonimización.
- **Límites comunes.** No se garantiza equivalencia entre expresiones de JavaScript y SQL, especialmente en Unicode, longitud y separadores. El análisis aislado puede perder datos repartidos entre título, descripción y FAQ. Dominios no previstos, lenguaje indirecto e insultos contextuales pueden pasar. Modelos de producto, horarios, referencias numéricas o menciones descriptivas de aplicaciones pueden generar falsos positivos. La IA selectiva tampoco detectará contenido que el clasificador convencional considere limpio.

## 3. Arquitectura propuesta, sin implementación

### Decisión y escritura

1. **Al escribir**, mantener validación local gratuita y mensajes por campo. No llamar a IA por pulsación. Al confirmar, comprobar identidad, permisos, tamaño, elegibilidad y reintentos ya resueltos. Aplicar en SQL una política común versionada con excepciones explícitas por módulo. Conservar las reglas obligatorias actuales. Analizar campos modificados y combinaciones pertinentes del resultado final, sin concatenar datos de diferentes usuarios.
2. **Texto inequívocamente prohibido** como un correo de contacto explícito o una dirección exacta en FAQ. Rechazar en SQL antes de persistir o notificar, sin IA. **Texto limpio** como «Puedo recoger dos unidades a las 5». Continuar por la operación actual. Una solicitud sin mensaje no requiere análisis de texto.
3. **Señal ambigua** como contacto fragmentado, posible insulto contextual o secuencia numérica dudosa. La operación se detiene sin efectos y devuelve un código específico. El cliente puede anticipar esta ruta si detecta dudas. Una única función de servidor en Vercel para los cuatro módulos verifica el token, repite la clasificación SQL y valida los límites antes de llamar al proveedor. Impedir que se use como clasificador abierto para texto arbitrario. Reutilizar el patrón de auth.getUser de api/profile-photo.js y los tiempos de espera de server/requestBudget.js.
4. **Fuera de cualquier bloqueo de negocio**, minimizar el fragmento y consultar un solo clasificador adecuado. Si falta contexto seguro, falla la verificación o no hay presupuesto, mantener la operación sin publicar. Una autorización solo sirve cuando todos los campos relevantes quedaron permitidos. Si alguno está bloqueado, prevalece el bloqueo. Si queda alguna duda, prevalece la revisión.
5. **Finalizar en una transacción corta.** Revalidar identidad, permisos, versión del registro, política vigente, cupos e inventario. Consumir la autorización y efectuar la escritura, aplicando después los efectos habituales dentro de la transacción. Ningún rechazo o espera debe generar reservas, descuentos de créditos, notificaciones, correos ni contenido indexable. En una edición sigue visible la última versión aprobada.

### Cómo impedir la omisión por acceso directo

- Mantener las RPC ordinarias para el camino limpio. Hacer obligatoria la misma comprobación en los disparadores de articulos, postulaciones y cambios del mensaje de purchase_request, sin inspeccionar mensajes privados. Cubrir altas, ediciones, alias, firmas antiguas, operaciones administrativas y cualquier copia que introduzca texto nuevo. Evitar reprocesar cambios exclusivos de estado.
- Para casos dudosos, solo el servidor podrá registrar una autorización breve en un esquema privado. Asociarla a usuario autenticado, módulo, acción, destino o identificador de alta, versión previa, huella de los campos finales exactos, versión de política, caducidad e identificador único. Comparar una serialización determinista de lo que realmente se guardará, sin usar únicamente el texto simplificado por el detector. Una decisión aprobada no sirve si se cambia una letra, usuario o destino.
- La RPC final consume una sola vez esa autorización bajo bloqueo y vincula el permiso a la transacción, siguiendo el patrón de sale_contact_permits. Los disparadores deben exigirlo también ante UPDATE directo. Un fallo revierte el consumo junto con la operación. Nunca confiar en una bandera del navegador, un resultado JSON del cliente o una autorización permanente. Mantener la autenticación del usuario en el flujo de negocio.
- Restringir tablas privadas y EXECUTE de funciones internas, revisar permisos heredados de PUBLIC, anon y authenticated, RLS y funciones privilegiadas. Usar privilegios mínimos, nombres calificados y search_path fijo. Verificar permisos reales antes de habilitar. RLS por sí sola no valida el contenido dentro de una RPC privilegiada. [Guía de funciones de Supabase](https://supabase.com/docs/guides/database/functions).

### Resultado estructurado

Ejemplo de respuesta interna, sin reproducir el texto del usuario.

```json
{
  "estado": "requiere_revision",
  "motivo": "posible_contacto_indirecto",
  "modulo": "solicitud_compra",
  "campo": "mensaje",
  "origen": "reglas",
  "version_politica": "v1"
}
```

| Estado | Motivos de ejemplo | Resultado |
|---|---|---|
| permitido | sin_indicios, contexto_legitimo | Puede continuar si se cumplen las demás validaciones. |
| bloqueado | contacto_explicito, termino_prohibido, abuso_confirmado | No guardar. Indicar campo, explicar el motivo y permitir corregir o solicitar revisión. |
| requiere_revision | contexto_incierto, presupuesto_agotado, proveedor_no_disponible, respuesta_invalida | No enviar. Ofrecer edición, reintento posterior o revisión humana. |

El servidor traduce códigos cerrados a mensajes y distingue una espera técnica de una infracción. **Ningún resultado de IA sanciona, suspende ni reduce la reputación del usuario.** Un revisor puede corregir un falso positivo sobre esa versión concreta, con motivo y auditoría. No autorizar automáticamente versiones futuras.

## 4. OpenAI y privacidad

El [endpoint de moderación de OpenAI](https://developers.openai.com/api/docs/guides/moderation) es gratuito y contempla categorías como acoso y amenazas. No ofrece una categoría específica para el intercambio de contacto comercial. Para ambigüedades propias de Mercaremate conviene evaluar un modelo de texto con [salida estructurada](https://developers.openai.com/api/docs/guides/structured-outputs) y esquema estricto. Elegir una ruta por caso, sin encadenar dos llamadas por defecto. El servidor debe validar enumeraciones, rechazos y respuestas incompletas. El texto se trata como datos no confiables, sin herramientas, enlaces abiertos ni instrucciones ejecutables. La IA no puede anular una prohibición inequívoca.

Enviar solo el fragmento imprescindible, el tipo de campo y la regla a evaluar. Sustituir posibles identificadores por marcadores locales que preserven la señal, por ejemplo [NÚMERO] o [USUARIO]. Excluir nombres de perfil, cuenta, IP, ubicación precisa, imágenes, historial, enlaces reales y datos del destinatario. En donaciones, evitar enviar relatos sensibles si no se pueden separar del fragmento. Si la redacción elimina el contexto necesario, derivar a revisión local.

Mantener la clave exclusivamente en servidor. Desactivar almacenamiento de respuestas cuando corresponda mediante store=false, evitar registrar cuerpos en trazas y no asumir retención cero. OpenAI documenta que los registros predeterminados de control de abuso pueden conservar contenido hasta 30 días, salvo excepciones. Revisar condiciones y avisos de privacidad antes de activar. [Controles de datos de OpenAI](https://developers.openai.com/api/docs/guides/your-data).

Por defecto, conservar el borrador en el formulario y solo metadatos mínimos del diagnóstico en servidor. Una cola humana con texto exige un envío explícito a revisión, almacenamiento privado separado, acceso auditado, caducidad y eliminación. Sin ese paso, no prometer que alguien revisará un texto que no se conservó. Tras la revisión, pedir reconfirmación si cambiaron condiciones de compra o postulación.

## 5. Super Admin, presupuesto y abuso

**Moderación inteligente** sería una sección nueva. Reutilizar la interfaz de reglas y staff_audit, con permiso específico comprobado en SQL para Super Admin. Separar el permiso de configurar del permiso de leer casos privados.

- Controles por módulo para IA y revisión manual. Desactivar IA mantiene los filtros convencionales y retiene las dudas. Nunca interpretar un límite cero como ilimitado. Registrar quién cambió cada ajuste, valores anteriores, fecha y versión.
- Límites globales y opcionales por módulo de solicitudes, tokens y costo diario y mensual. Usar días y meses de calendario de America/Bogota. Mostrar moneda, tarifas versionadas, consumo confirmado, reservado, disponible y alertas. Contabilizar también llamadas gratuitas para limitar abuso.
- Antes de llamar, una RPC privada reserva atómicamente en todos los períodos aplicables el máximo de entrada y salida permitido según tarifa vigente. Bloquear contadores en orden fijo y admitir solo si consumido más reservado más nueva reserva cabe en cada tope. Sin tarifa fiable, no iniciar una llamada de pago. Liberar la transacción antes de la red. Liquidar una sola vez con el uso reportado. Ante timeout de costo incierto, mantener la reserva hasta conciliación o contabilizar conservadoramente el máximo. Sin reinicios programados, usar claves por período.
- Evitar duplicados mediante una clave de idempotencia y una única evaluación en curso por usuario, módulo, destino, contenido y versión de política/modelo. Cachear brevemente resultados definitivos con huella HMAC privada. Separar caché de clasificación de permisos de escritura. No compartir textos entre usuarios, ni cachear errores como bloqueos. Limitar frecuencia y concurrencia por cuenta antes de gastar, incluso en intentos que nunca llegan a crear una solicitud. No reintentar automáticamente una llamada facturable incierta.
- Estadísticas agregadas por día, módulo, motivo y origen. Mostrar volumen, proporción derivada a IA, aciertos de caché, gasto, fallos, latencias p50/p95, revisiones y decisiones corregidas. Separar correcciones sobre casos revisados de una tasa general de falsos positivos. No guardar mensajes en el panel. Para contar rechazos SQL revertidos, usar telemetría separada o indicar cobertura parcial, pues un contador en la misma transacción también se revierte.

## 6. Impacto estimado y verificación pendiente

| Camino | Supabase | Vercel y proveedor | Latencia |
|---|---|---|---|
| Limpio o prohibido por regla | Misma operación con trabajo SQL adicional por campo. Sin consulta remota extra si se integra la política en la escritura. | 0 invocaciones nuevas y 0 llamadas de IA. | Normalización y comprobación local en la base. |
| Dudoso con caché | Validación de sesión, consulta de decisión y autorización si procede. | 1 invocación, 0 llamadas externas de IA. | Ida y vuelta al servidor. |
| Dudoso sin caché | Validación de sesión, prevalidación y reserva, liquidación y autorización, escritura final si se permite. | 1 invocación y hasta 1 llamada de IA. | Domina la espera del proveedor. Establecer timeout y cortar temporalmente tras fallos reiterados. |

**Ejemplo ilustrativo, sin mediciones de producción.** Con 10.000 envíos diarios, 3 % derivados y 20 % de aciertos entre derivados, serían unas 300 invocaciones de Vercel y hasta 240 consultas de IA diarias. Si se agrupan prevalidación y reserva en una RPC y liquidación y autorización en otra, serían unas 540 RPC auxiliares para esas evaluaciones, además de autenticación y posibles reenvíos de la operación inicial. El costo variable depende de tokens de entrada y salida por tarifa del modelo de pago. La moderación gratuita también consume tiempo de función y red. No requiere polling, cron ni Realtime adicional. El almacenamiento crece con decisiones, contadores y revisiones explícitas. Limitarlo con vencimiento y purga al operar. No hay base para afirmar milisegundos o costo mensual reales.

**Orden recomendado antes de activar.** Primero comprobar en producción mediante lectura los permisos, disparadores y firmas vigentes. Cerrar la brecha SQL de donaciones y unificar códigos sin ampliar silenciosamente el alcance del diccionario comercial. Después validar con ejemplos sintéticos de español colombiano y activar por módulo solo tras medir precisión y consumo.

Pruebas de aceptación futuras indispensables:

1. Comparar frontend y SQL con tildes, invisibles, palabras separadas, teléfonos escritos, dominios, contactos fragmentados, horarios, modelos, cifras legítimas y FAQ duplicadas.
2. Probar RPC antiguas, escrituras directas y edición administrativa con autorización ausente, vencida, reutilizada o asociada a otro texto o usuario. Comprobar que no hay efectos laterales ni exposición pública.
3. Simular solicitudes concurrentes al último cupo diario y mensual, reintentos, cambio de período, caída del proveedor, respuestas inválidas, rechazo del modelo y presupuesto cero.
4. Confirmar con proveedor simulado qué datos salen, revisar trazas, verificar acceso humano y comprobar que ningún fallo publica, cobra, notifica o sanciona.

### Referencias locales para reproducir el diagnóstico

- Formularios y filtros en src/components/articleValidation.js, articleFaq.js, ArticleFaqEditor.jsx, ProductDetail.jsx, PublishModal.jsx y EditArticleModal.jsx, además de src/utils/contentFilter.js.
- Servicios en src/supabase/publicationRules.js, publicationCredits.js, articleService.js y donationApplications.js. Administración en src/staff/StaffPublicationRules.jsx y StaffChatAudit.jsx.
- Supabase en supabase/baseline/current-schema-candidate.sql y supabase/migrations/ con 2026-10-20-donation-daily-quota.sql, 2026-10-28-publication-text-rules.sql, 2026-11-03-required-location-reference.sql, 2026-12-17-article-faq.sql y la serie 20270201000000 a 20270201050000.
- Pruebas existentes para ampliar en tests/publication-text-rules.test.js, tests/publication-steps.test.js y tests/purchase-candidates.test.js.

**Estado final.** Diagnóstico y propuesta únicamente. No se activó ni contrató ningún servicio, no se generaron claves y no se modificaron código, datos, configuración, reglas comerciales ni infraestructura.
