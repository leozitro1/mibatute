# Actualización de identidad jurídica

Versión local 2026-12-16.1, pendiente de aprobación profesional.

La identidad empresarial proporcionada se centraliza en `src/legal/publicOperator.js`. Mercaremate es el nombre comercial y MERCAREMATE S.A.S. es la sociedad operadora y responsable del tratamiento actual. El representante actúa por la sociedad.

## Revisión jurídica pendiente

- Confirmar los datos con el RUT y el certificado de Cámara de Comercio, incluida la fecha de inicio efectivo de la operación de la sociedad y el alcance de cualquier transferencia de bases de datos.
- Revisar las autorizaciones existentes y la relación entre el anterior responsable y la sociedad. Los cambios sustanciales de identificación que puedan afectar la autorización deben comunicarse a los titulares antes o al implementar la nueva política. Una modificación de finalidades requiere evaluar y obtener la nueva autorización correspondiente. No convertir aceptaciones de prueba o históricas en nuevas autorizaciones.
- Definir el medio de comunicación, la evidencia de entrega y el procedimiento para titulares que soliciten supresión. Revisar obligaciones aplicables de registro y actualización ante la SIC, contratos de encargados y transferencias internacionales.

Referencias para el profesional

- [Ley 1581 de 2012](https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=49981)
- [Decreto 1377 de 2013](https://www.cancilleria.gov.co/normograma/compilacion/docs/decreto_1377_2013.htm)

## Configuración externa manual

Antes de publicar, revisar remitente y dominio institucional en Resend, plantillas de autenticación de Supabase, aviso de privacidad y datos de cuenta de los proveedores. Confirmar recepción de info@mercaremate.com y revisar los textos públicos externos. No se aplicaron cambios externos ni se enviaron avisos.

No se modificaron aceptaciones, transacciones, registros de auditoría ni migraciones históricas.

## Archivos de esta actualización

- Identidad y versiones `src/legal/publicOperator.js`, `src/legal/config.js`, `src/legal/policies.js`, `server/legalOperator.js`, `api/legal-operator.js`.
- Interfaz `src/components/LegalOperator.jsx`, `src/components/Footer.jsx`, `src/components/DataRightsInbox.jsx`.
- SEO `src/seo/metadata.js`, `src/seo/RouteMetadata.jsx`, `server/publicSeo.js`, `scripts/build-seo.mjs`.
- Correos `src/email/layout.js`, `src/email/templates.js`.
- Pruebas `tests/seo.test.js`, `tests/turnstile.test.js`.

Las páginas conservan sus estilos adaptables existentes. Se comprobó el HTML generado y la presencia de la identidad en JSON-LD. Queda pendiente la inspección visual en dispositivos reales.
