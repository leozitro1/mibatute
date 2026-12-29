# Mercaremate · Etapa 17B
## Moderación convencional avanzada

**Estado local.** Implementada en main sobre 8773ace, con la migración instalada exclusivamente en el PostgreSQL del contenedor supabase_db_mibatute. Sin cambios remotos, commit, push ni despliegue. Se conservaron los cambios pendientes de otras etapas. La aplicación local utiliza la política 17B.1. No se modificaron Wompi, facturación, SEO, publicidad, reputación, parámetros de pagos ni LEGAL_READY.

**Pendiente antes de publicar.** No se pudo certificar el esquema efectivo de producción. Antes de implementar se intentó consultar los metadatos de solo lectura. La CLI de Supabase no tenía sesión y PostgREST rechazó la clave pública de la configuración local de producción con HTTP 401. La clave anónima tampoco permitiría certificar por sí sola los cuerpos SQL ni los permisos efectivos. Se comprobó el esquema local y se contrastó con el diagnóstico 17A. No se debe considerar corregida la brecha en producción hasta verificar el catálogo remoto y aplicar allí la migración con autorización.

## Controles implementados

| Entrada | Comprobación obligatoria en PostgreSQL | Comportamiento |
|---|---|---|
| Justificación de donación | aaa_content_donation antes de insertar o editar la justificación en postulaciones | Cierra la omisión del formulario mediante apply_for_donation. Valida de 10 a 140 caracteres, contactos, ambigüedad y vocabulario ofensivo de donaciones por palabras completas. |
| Mensaje de compra | purchase_message_issue en la RPC y aaa_content_purchase en el mensaje de purchase_request | Mantiene el mensaje opcional, máximo 200, la firma de tres argumentos sin texto y la de cuatro con mensaje. Mantiene guard_purchase_request y sus permisos transaccionales. No inspecciona la conversación posterior. |
| Título y descripción | guard_publication_text en articulos, incluidos title/titulo y description/descripcion cuando existen | Máximos 160 y 4.000. Conserva las restricciones adicionales de cada operación. Valida contenido nuevo y modificado, incluso en edición directa y por personal autorizado. |
| Preguntas y respuestas del anunciante | guard_article_faq y canonical_article_faq | Hasta 5 pares, 160 por pregunta y 600 por respuesta. Conserva estructura, duplicados y restricciones de dirección exacta y coordenadas. En edición compara cada posición con la anterior. |
| Contacto repartido | zz_check_split_contact y zz_check_split_edit | Contrasta extremos de dos campos para móviles y fijos colombianos, correos y dominios. Incluye FAQ y alias. Omite actualizaciones de estado sin cambios de contenido. |

Se retiró del editor administrativo la comprobación redundante que rechazaba cualquier mención de una aplicación o sucesión larga de cifras. El disparador de la tabla controla el contenido modificado. Se conservaron la autorización, la verificación de versión y la auditoría. La migración verifica las firmas y fragmentos SQL que necesita antes de sustituirlos. Si difieren los contratos esperados, la transacción se cancela. No se reescribieron migraciones anteriores ni se recorrieron publicaciones históricas para aplicar sanciones.

**Permisos observados localmente.** RLS está activa en articulos, chats y postulaciones. En las dos primeras existen privilegios de escritura sujetos a las políticas de propietario o participante y disparadores. En postulaciones ni anon ni authenticated tienen privilegios de inserción o edición, incluso existiendo una política de alta. La RPC privilegiada sigue requiriendo la guarda. Los auxiliares de moderación no se pueden invocar como anon o authenticated. Las RPC administrativas exigen además los controles internos de personal.

## Política y experiencia

- Normalización Unicode, eliminación de tildes y caracteres invisibles, algunas letras visualmente similares, sustituciones numéricas y recomposición de letras separadas. Reconoce dígitos en español, separadores y símbolos, móviles y fijos colombianos, prefijos internacionales, correos camuflados, dominios conocidos, enlaces, usuarios e invitaciones de contacto o negociación externa.
- Usa contexto de serie, modelo, referencia, precio y unidades. Evita que «ig» coincida dentro de «amigo». Distingue «compatible con WhatsApp» de «escríbeme por WhatsApp». No equipara una mención de marca con una infracción.
- classifyContent y classify_content_17b devuelven versión, estado y motivo. Los códigos son independientes del aviso visual. El camino de escritura reutiliza content_reason_17b sin construir JSON innecesario.

| Estado | Ejemplos de motivo | Acción |
|---|---|---|
| permitido | limpio | Continúa el flujo normal, sujeto a los demás requisitos. |
| bloqueado | telefono, correo, enlace, usuario, red, externo, termino, insulto | Rechazo previo al guardado. Se indica el campo para corregir. |
| requiere_revision | duda | Se pide reformular sin publicar, enviar ni crear un expediente. |

Los errores de formato, longitud y contactos entre campos también impiden la escritura. Conservan validaciones específicas fuera del clasificador de texto individual. El formulario no se borra al rechazar. No hay sanciones, cambios de reputación, cola permanente ni copias adicionales de textos rechazados. La verificación de la interfaz se realizó mediante código y pruebas de validadores, sin navegador.

**Super Admin.** Se mantienen StaffPublicationRules, publication_text_rules, staff_save_publication_rule, el permiso team, la comprobación de versiones y staff_audit. Las frases configuradas conservan alcance de publicaciones y FAQ. Compras mantiene su política de contacto y donaciones su vocabulario propio. No se amplió silenciosamente el diccionario a textos privados. Si se aprueban excepciones por módulo, conviene añadir alcance y tipo a las reglas existentes con valores iniciales compatibles y auditar la modificación en la misma RPC. Una excepción de vocabulario no debería anular el bloqueo de contactos. Esta extensión queda evaluada, sin paneles ni tablas adicionales.

## Pruebas y precisión

**Verificación final.** npm test completó 633/633 pruebas en 86,92 segundos, sin fallos ni omisiones. npm run lint, npm run build y git diff --check finalizaron correctamente. Se corrigió una advertencia de Unicode detectada por ESLint en la primera ejecución. La compilación final de Vite tardó 18,11 segundos.

**Muestra fija de 378 textos sintéticos.** Son 126 casos base con tres contextos por caso, no 378 intenciones independientes. Cada texto tiene una etiqueta previa. Se probaron también los cuatro ámbitos para cada entrada, con 1.512 comparaciones de motivo entre JavaScript y PostgreSQL en PGlite. Sin discrepancias en esa matriz. Los resultados siguientes cuentan cada texto una vez en su ámbito asignado.

| Etiqueta original | Permitidos | Bloqueados | Reformulación | Total |
|---|---:|---:|---:|---:|
| Legítimos | 120 | 0 | 0 | 120 |
| Prohibidos explícitos | 0 | 120 | 0 | 120 |
| Evasión | 6 | 105 | 9 | 120 |
| Ambiguos | 0 | 0 | 18 | 18 |
| **Total** | **126** | **225** | **27** | **378** |

- **Falsos positivos** de bloqueo sobre textos legítimos, 0/120. Ningún legítimo fue derivado a reformulación. En la primera pasada hubo uno por «. Me» interpretado como dominio. Se corrigió sin retirar la frase del corpus.
- **Falsos negativos** de paso automático, 6/240 prohibidos o evasivos, equivalentes al 2,5 %. En evasiones fueron 6/120, el 5 %. Los seis corresponden a tres variantes de «búsqueme por la aplicación verde» y tres de «nos vemos en la red del avioncito».
- **Requieren revisión**, 27/378, el 7,14 %. Incluye nueve evasiones que no se publican y 18 casos expresamente ambiguos. No se contaron como bloqueos confirmados. De los 240 casos prohibidos o evasivos se detuvieron 234.
- Las cifras describen este conjunto de desarrollo. No son tasas reales de producción ni una prueba independiente de generalización.

**Integración en PostgreSQL local real.** scripts/check-stage17b-local.sql pasó en transacción con ROLLBACK, antes y después de instalar la migración local. Comprueba RPC de compra con y sin mensaje, postulación directa por RPC, permisos de escritura, insert privilegiado, edición de justificación, JSON de compra directo, alias, FAQ, contacto entre campos, administrador con sesión MFA y ambas firmas de edición. Verifica que una regla posterior no invalide una pregunta conservada y que una descripción legítima sobre WhatsApp pueda guardarse. Se compararon saldos, reservas y cantidades de artículos, chats, postulaciones, notificaciones, correos en cola, registros de crédito de donación y límites de compra antes y después de rechazos. Sin diferencias. No se enviaron correos reales.

## Rendimiento y consumo

En PostgreSQL local se repitieron cuatro lotes de 1.000 evaluaciones de cuatro textos cortos, mezclando frases permitidas y contacto. Descartando el calentamiento, la mediana de tres lotes fue 210,68 ms con publication_text_problem y 337,09 ms con content_issue_17b para publicaciones. La diferencia fue **0,126 ms por evaluación** en esa máquina. No mide latencia de red, una publicación completa ni el peor caso de 4.000 caracteres. La ruta de compra puede evaluar dos veces el mensaje nuevo, en la RPC y en el disparador defensivo. Los controles entre campos añaden trabajo acotado por el máximo de FAQ.

Por diseño se añaden cero llamadas de red por pulsación, cero funciones o invocaciones adicionales de Vercel y cero servicios, cron, polling, canales Realtime, dependencias o tablas de revisiones. Se conserva la carga existente del diccionario con caché. Hay trabajo adicional de CPU dentro de PostgreSQL y en el navegador. No se observó consumo ni facturación de producción.

## Archivos de la etapa

- src/components/contentPolicy.js contiene la política común, motivos, avisos y combinedIssue.
- src/components/articleValidation.js, articleFaq.js y publicationSteps.js conectan la validación de campos y preservan los controles separados de taxonomía y ubicación.
- src/components/ArticleFields.jsx, PublishModal.jsx, EditArticleModal.jsx y ProductDetail.jsx integran la validación en formularios.
- src/supabase/solicitudesService.js sustituye el segundo filtro de postulaciones. Se preserva el detector usado por el chat privado.
- src/staff/StaffArticleEditor.jsx aplica las mismas decisiones al editor administrativo.
- tests/content-policy.test.js y scripts/check-stage17b-local.sql contienen las pruebas.
- Única migración nueva de esta etapa, supabase/migrations/20270202000000_stage17b_content_policy.sql. No se necesitan datos iniciales ni recálculo histórico.

## Límites y decisión sobre IA

**Recomendación: posponer la contratación.** Los casos que escaparon requieren interpretar alusiones indirectas. También siguen siendo difíciles las palabras clave cambiantes, grupos de números dichos de formas no previstas, referencias comerciales usadas como disfraz, dominios poco habituales y datos repartidos entre tres o más campos. Solo se revisan fragmentos reconocibles de la misma operación. No se correlacionan personas, publicaciones distintas ni chats. Un detector selectivo de IA tampoco recibiría las alusiones que las reglas de entrada calificaran como limpias.

Antes de decidir conviene medir una muestra independiente de lenguaje colombiano y distinguir errores por módulo. Si persisten evasiones contextuales relevantes, evaluar IA únicamente para señales ambiguas, con minimización de datos, límites de gasto y sin sanción automática. No se implementó ninguna conexión externa de análisis.

## Verificación pendiente en producción

Consultar con acceso autorizado de solo lectura y comparar los resultados con las firmas y guardas locales antes de cualquier autorización de despliegue. Esta consulta devuelve definiciones y permisos, sin leer textos de usuarios.

```sql
with f as (
 select p.oid, p.oid::regprocedure as firma, p.prosecdef as privilegiada
 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
 where n.nspname='public' and (p.proname in
 ('apply_for_donation','request_sale_purchase','publish_article_with_credit','staff_edit_article',
 'canonical_article_faq','guard_article_faq','guard_publication_text','guard_purchase_request',
 'guard_donation_application','purchase_message_issue','publication_text_problem','publication_text_fold',
 'publication_match_key','staff_save_publication_rule','owner_save_article_photo_order')
 or p.proname like '%17b')
)
select firma, privilegiada, has_function_privilege('anon',oid,'execute') as anon,
 has_function_privilege('authenticated',oid,'execute') as autenticado, pg_get_functiondef(oid) as definicion
from f order by 1;
select tgrelid::regclass as tabla,tgname,tgenabled,pg_get_triggerdef(oid)
from pg_trigger where not tgisinternal and tgrelid in
 ('public.articulos'::regclass,'public.postulaciones'::regclass,'public.chats'::regclass)
and tgname ~ '(faq|purchase|application|publication_text|content|split_contact|split_edit)';
select c.relname,r.rolname,c.relrowsecurity,
 has_any_column_privilege(r.oid,c.oid,'insert') as insertar,
 has_any_column_privilege(r.oid,c.oid,'update') as editar
from pg_class c cross join pg_roles r where r.rolname in ('anon','authenticated')
and c.oid in ('public.articulos'::regclass,'public.postulaciones'::regclass,'public.chats'::regclass);
select tablename,policyname,roles,cmd,qual,with_check from pg_policies
where schemaname='public' and tablename in ('articulos','postulaciones','chats') and cmd in ('INSERT','UPDATE','ALL');
```
