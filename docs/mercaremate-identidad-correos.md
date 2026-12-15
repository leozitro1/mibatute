# Identidad de los correos de Mercaremate

Las 13 plantillas de Auth y las 17 variantes de Resend comparten el logo oficial, el eslogan, la tipografía, los botones y el pie con sitio y soporte. El HTML usa tablas, estilos en línea, reglas para pantallas estrechas y modo oscuro, y un ajuste de ancho para Outlook clásico. La bienvenida forma parte de la confirmación de registro.

El trabajador y la vista previa de Super Admin usan el mismo renderizador comercial. El cambio se limita a la presentación. El cron de 15 minutos, el bloqueo de pg_net, las preferencias y la deduplicación mantienen la implementación publicada. «Publicación creada» y «Compra de créditos confirmada» se pueden previsualizar. Conserva sus interruptores apagados y Wompi desactivado al publicar.

## Archivos y comprobaciones

- [HTML y asuntos de Auth](../supabase/email-templates/README.md) y [manifiesto](../supabase/email-templates/manifest.json).
- [Renderizador comercial](../src/email/templates.js), [estructura compartida](../src/email/layout.js) y [generador de vista previa](../scripts/render-mercaremate-email.mjs). Usa `node scripts/render-mercaremate-email.mjs` para generar la página local y `--write-auth` para regenerar los HTML de Auth.
- Pruebas de alcance del PATCH y del respaldo, restauración, rutas alojadas, variables, escape y tamaño. El simulador de Resend entregó 15 correos a Mailpit y el segundo despacho produjo cero duplicados. Las dos categorías apagadas y las 13 de Auth se comprobaron con HTML generado y pruebas automatizadas. Queda pendiente la revisión visual en Gmail, Outlook y Apple Mail y la comprobación de Auth alojado.

## Publicación

1. Abre la vista previa local. Revisa escritorio y móvil, y confirma asuntos, texto y destinos. El HTML comercial se publica con el código. Incluye únicamente los cambios de correo en la publicación Vercel y revisa el diff para evitar incluir trabajo ajeno del árbol local. No hay migraciones de base de datos para este cambio.
2. En Supabase identifica la referencia del proyecto y usa una sesión privada con un token de Management API autorizado para leer y actualizar Auth. Con OAuth usa los alcances `auth:read` y `auth:write`. Con un token de permisos granulares concede los permisos requeridos por los endpoints GET y PATCH del proyecto. El script usa el GET y un único PATCH de los campos aprobados, seguidos de un GET de verificación. [Lectura de Auth](https://supabase.com/docs/reference/api/v1-get-auth-service-config) · [Actualización de Auth](https://supabase.com/docs/reference/api/v1-update-auth-service-config) · [Plantillas de Supabase](https://supabase.com/docs/guides/auth/auth-email-templates).
3. Ejecuta primero la simulación. Imprime nombres de campos y advierte sobre enlaces o expresiones alojadas que requieren revisión. Si avisa de una ruta propia, un OTP sin enlace o variables adicionales, conserva ese flujo antes de proceder. Puedes trasladarlo al HTML desde el Dashboard con copia privada de ese asunto y HTML. Evita ediciones concurrentes de Auth durante el proceso.

```sh
# zsh. El valor se introduce en privado y no queda en el historial.
read -rs 'SUPABASE_ACCESS_TOKEN?Token de Management API: '
export SUPABASE_ACCESS_TOKEN
PROJECT_REF='sgxzjggxlswvpedrosck'
AUTH_BACKUPS="$HOME/.local/state/mercaremate-auth"
mkdir -p -m 700 "$AUTH_BACKUPS"
AUTH_BEFORE="$AUTH_BACKUPS/antes-$(date +%Y%m%d-%H%M%S).json"
node scripts/update-supabase-auth-email.mjs --project "$PROJECT_REF"
```

4. Tras autorizar la publicación y revisar la simulación, aplica. Se crea un archivo nuevo con permisos `0600` antes del PATCH. Guarda exclusivamente asuntos, contenidos y los siete interruptores. Conserva el archivo en privado también si falla la verificación posterior.

```sh
node scripts/update-supabase-auth-email.mjs --project "$PROJECT_REF" --apply --backup "$AUTH_BEFORE"
node scripts/update-supabase-auth-email.mjs --project "$PROJECT_REF"
unset SUPABASE_ACCESS_TOKEN
```

5. Comprueba que el GET diga «sin cambios». Deben quedar activos los avisos de contraseña y correo modificados, vinculación y retirada de métodos de acceso, y alta y baja de MFA. El de teléfono debe seguir apagado. Revisa que el cron de Vercel conserve su programación y que las dos categorías comerciales y el despacho inmediato sigan desactivados. Con autorización para envíos, verifica los flujos de Auth que ya usa la plataforma mediante cuentas de prueba controladas.

## Recuperación

Vuelve a cargar el token en una sesión privada y usa la ruta del respaldo de la misma referencia de proyecto. Simula la restauración, revisa los campos y aplica con un archivo nuevo para conservar también el estado previo a la recuperación. Si hay un error de red durante el PATCH, consulta primero el estado observado con la simulación. La restauración de valores predeterminados nulos se probó con la API simulada. Si Supabase alojado rechaza ese valor, restaura el valor predeterminado correspondiente desde el panel y vuelve a ejecutar la simulación de recuperación. Para revertir la presentación comercial, vuelve a la revisión anterior de Vercel. Son cambios independientes.

```sh
node scripts/update-supabase-auth-email.mjs --project "$PROJECT_REF" --restore "$AUTH_BEFORE"
AUTH_RECOVERY="$AUTH_BACKUPS/pre-recuperacion-$(date +%Y%m%d-%H%M%S).json"
node scripts/update-supabase-auth-email.mjs --project "$PROJECT_REF" --restore "$AUTH_BEFORE" --apply --backup "$AUTH_RECOVERY"
node scripts/update-supabase-auth-email.mjs --project "$PROJECT_REF" --restore "$AUTH_BEFORE"
unset SUPABASE_ACCESS_TOKEN
```


## Estado de publicación

Vercel publicó el commit `ed5b4ef` de `main`. Los registros de compilación confirman ese commit y la portada de mercaremate.com respondió HTTP 200. El commit contiene solo `src/email/layout.js` y `src/email/templates.js`. Los cambios locales de Wompi quedaron fuera. La simulación contra Supabase alojado y el PATCH están pendientes de la sesión privada del operador. La simulación con una API ficticia comprobó que una ruta personalizada o un flujo solo OTP detienen la escritura y que se excluyen los campos ajenos al correo.

## Prueba controlada después de aplicar Auth

Usa dos cuentas propias con direcciones bajo tu control. No cambies ajustes globales para provocar los envíos.

1. Registra la primera cuenta. Comprueba que llega un solo mensaje de confirmación con la bienvenida. Abre su enlace y valida que la cuenta quede confirmada y vuelva al destino esperado.
2. Solicita la recuperación de esa cuenta. Comprueba el asunto y el botón, abre el enlace, establece una contraseña exclusiva para la cuenta de prueba e inicia sesión con ella.
3. Con las dos cuentas propias, prueba un evento comercial que ya esté habilitado y permitido por las preferencias actuales. Por ejemplo, acepta desde la cuenta vendedora una solicitud de compra creada por la cuenta compradora en una publicación de prueba propia. Cancela la prueba si aparece cualquier contraparte externa. Espera el cron siguiente y comprueba que el comprador reciba un solo aviso, que el botón abra Mis mensajes y que el contenido no revele datos de contacto de la contraparte. Si la categoría o las preferencias están apagadas, elige un evento habilitado o registra la prueba como pendiente. No actives el despacho inmediato ni fuerces el cron.
4. Conserva un registro con fecha, evento y resultado. Evita copiar los enlaces de confirmación o recuperación y los códigos. Retira cualquier publicación creada para la prueba al terminar.
