# Ensayo Wompi Sandbox desde Mercaremate

El modo público de prueba se activa solo por configuración. Reutiliza el Supabase local y los endpoints Vercel existentes. El Supabase de producción solo verifica la identidad de la cuenta de prueba autorizada. Los seis paquetes, órdenes, créditos de prueba, historial, recibos y reversiones pertenecen al Supabase local. No se copia información de producción.

## Preparar el destino aislado

1. Confirma que Supabase local en `127.0.0.1:54321` contiene únicamente datos de prueba. Crea o reutiliza una cuenta ficticia confirmada en esa base, con contraseña propia. Las funciones 6B deben estar instaladas en local.
2. Comprueba que las nuevas conexiones de la **base local** tienen `app.settings.wompi_test_credits=on`. Si hace falta habilitarlo, ejecuta `ALTER DATABASE postgres SET app.settings.wompi_test_credits = 'on';` únicamente en el contenedor local y reinicia las conexiones de PostgREST. Mantén `app.settings.wompi_test_email` apagado para que el ensayo no envíe correos externos. Nunca apliques esos ajustes en la base comercial.
3. Genera un secreto aleatorio hexadecimal de 64 caracteres y guárdalo como `WOMPI_SANDBOX_PROXY_TOKEN` en el entorno local de la terminal. Ejecuta `node scripts/wompi-sandbox-proxy.mjs`. Si ya tienes Cloudflare Tunnel disponible, abre un túnel temporal únicamente hacia `http://127.0.0.1:8788`. No expongas el puerto de Supabase, el panel ni la base. El proxy exige el secreto y solo reenvía las rutas necesarias al Supabase local.

## Variables del ensayo

En Vercel, después de la autorización, configura:

- `VITE_WOMPI_HOSTED_SANDBOX=true` para la interfaz de prueba.
- `WOMPI_ENABLED=true`, `WOMPI_HOSTED_SANDBOX=true` y `WOMPI_ENVIRONMENT=test`.
- `WOMPI_PUBLIC_KEY`, `WOMPI_PRIVATE_KEY`, `WOMPI_INTEGRITY_SECRET` y `WOMPI_EVENTS_SECRET`, todas de Wompi Sandbox.
- `WOMPI_SANDBOX_SUPABASE_URL` con la URL HTTPS del túnel temporal `*.trycloudflare.com`.
- `WOMPI_SANDBOX_SUPABASE_ANON_KEY` y `WOMPI_SANDBOX_SUPABASE_SERVICE_ROLE_KEY`, ambas del stack local.
- `WOMPI_SANDBOX_PROXY_TOKEN` con el mismo secreto del proxy.
- `WOMPI_SANDBOX_TESTER_ID` con el UUID de **una cuenta de pruebas controlada** de producción.
- `WOMPI_SANDBOX_ACCOUNT_EMAIL` y `WOMPI_SANDBOX_ACCOUNT_PASSWORD`, de la cuenta ficticia **local**.

Los valores privados se guardan únicamente en configuración de servidor. Conserva las variables normales de Supabase: solo se usan para comprobar la sesión del probador. El modo público fija el retorno a `https://mercaremate.com/`. `WOMPI_RETURN_ORIGIN` sigue reservado al modo local.

## Probar y cerrar

1. Mantén el proxy, el túnel y Supabase local activos. Confirma en Wompi Sandbox el webhook `https://mercaremate.com/api/wompi-events`.
2. Inicia sesión en Mercaremate con la cuenta controlada y abre `https://mercaremate.com/?wompi_sandbox=1`. Selecciona uno de los seis paquetes y usa únicamente datos de prueba de Wompi. Verifica el retorno y el recibo de prueba.
3. Abre **Historial de compras** para recuperar la orden si se cerró el navegador. Repite la verificación de la misma transacción y confirma en local que hay un solo abono y un solo recibo. Verifica que el saldo comercial de la cuenta en producción sigue igual. Para las reversiones, usa el panel de revisión de la instalación local.
4. Al terminar, deshabilita el modo con `WOMPI_HOSTED_SANDBOX=false` y `VITE_WOMPI_HOSTED_SANDBOX=false` y detén el proxy y el túnel. Conserva el entorno aislado mientras existan eventos pendientes que quieras conciliar.

[Datos de prueba de Wompi](https://docs.wompi.co/docs/colombia/datos-de-prueba-en-sandbox/) · [Eventos de Wompi](https://docs.wompi.co/docs/colombia/eventos/) · [Túnel temporal](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/)
