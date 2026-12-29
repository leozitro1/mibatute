# Reconstrucción del esquema de Mercaremate

## Estado y alcance

La línea base de `supabase/baseline/current-schema-candidate.sql` es una **candidata local**, obtenida del catálogo estructural de producción antes de la etapa 14. No se ha aplicado como línea base en producción ni se ha modificado su historial de migraciones. Su adopción en producción requiere autorización expresa. El SQL se niega a ejecutar si encuentra objetos de aplicación existentes.

Las migraciones históricas permanecen intactas. La reproducción cronológica desde cero falla por dependencias y supuestos sobre objetos preexistentes, entre ellos la protección de FAQ de artículos. La corrección de localidades se conserva hacia adelante en `2027-01-23-location-edit-forward.sql`. Producción no contiene `supabase_migrations.schema_migrations`. La configuración local deshabilita las migraciones automáticas y la documentación registra ejecuciones manuales en SQL Editor. Esto explica la ausencia probable del historial del CLI. No se dispone de registros suficientes para atribuir cada ejecución histórica.

## Reconstrucción local

Se requiere el Supabase local existente, con el contenedor `supabase_db_mibatute`, Docker y Node. La candidata necesita una base nueva con los esquemas administrados de Supabase, sus roles y extensiones compatibles. No ejecutar sobre una base existente. No contiene filas de usuarios ni datos operativos, saldos, campañas o secretos. Los datos de referencia y las configuraciones de servicios deben provisionarse por separado mediante procedimientos revisados. No se clonan trabajos de cron ni infraestructura externa.

```sh
node scripts/check-schema-candidate.mjs --stage14
```

El comprobador crea y elimina únicamente una base local temporal con nombre aleatorio. Reconstruye una copia de los esquemas administrados locales, instala las extensiones disponibles, restaura la candidata y compara la huella del catálogo público con la referencia de producción. Comprueba también permisos de columna, disparadores de Auth, políticas de integración, funciones privadas y pertenencias a la publicación existente. Compara las versiones y esquemas de extensiones salvo pg_cron, que requiere la base postgres y se excluye de la prueba temporal. Los objetos administrados por Supabase dependen de la versión del entorno. La prueba no reproduce sus servicios ni sus datos.

La huella normaliza únicamente paréntesis y espacios en siete políticas de chat cuya expresión OR equivalente fue revisada. El indicador `--stage14` aplica en la base temporal la corrección hacia adelante y la etapa 14, y verifica que el motor y la simulación estén deshabilitados y no existan cuentas financieras.

## Archivos y actualización de la candidata

- `scripts/export-public-schema.sql` y `scripts/schema-inventory.sql` consultan exclusivamente catálogos. Requieren acceso autorizado de lectura al catálogo.
- `supabase/baseline/schema-supplement.sql` conserva los objetos y permisos de integración fuera de public.
- `supabase/baseline/requirements.json` contiene versiones y huella de referencia.
- `scripts/validate-schema-baseline.mjs` reconstruye desde una exportación JSON estructural y, con `SCHEMA_WRITE_CANDIDATE=1`, genera la candidata y su huella tras validarlas. `SCHEMA_CHECK_STAGE14=1` comprueba compatibilidad en la base temporal.

La exportación del catálogo puede contener código sensible. Guardarla temporalmente con permisos restrictivos fuera del repositorio, revisar funciones, literales, credenciales y datos privados antes de generar archivos, y eliminarla al terminar. Nunca exportar filas de producción. No publicar volcados ni archivos de entorno. La candidata generada incluye definiciones, permisos y políticas, sin datos operativos.

## Migraciones futuras

1. Crear una migración nueva con nombre `YYYYMMDDHHMMSS_descripcion.sql`, transaccional y revisada. Conservar los archivos históricos sin cambios.
2. Restaurar la candidata en una base desechable, aplicar en orden las migraciones posteriores y verificar estructura, permisos, RLS, dependencias y pruebas afectadas. Mantener una huella versionada del estado validado.
3. Comparar en modo lectura el esquema real con el esperado antes de cada despliegue. Respaldar y revisar el SQL y sus efectos sobre datos. Aplicar únicamente las migraciones pendientes autorizadas.
4. Para adoptar una línea base o habilitar el historial del CLI en producción, presentar primero la correspondencia verificable entre objetos y migraciones y obtener autorización expresa. No ejecutar `db push`, `migration repair` ni insertar registros de historial mientras esa adopción siga pendiente.

La etapa 14 y la corrección de localidades se ejecutaron directamente en producción. El historial remoto no fue creado ni alterado. El despliegue de la aplicación se verificó en Vercel con el commit indicado en el informe de cierre.
