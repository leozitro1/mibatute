# Prueba local de paquetes con Wompi Sandbox

1. Abre [Mercaremate local](http://127.0.0.1:5174/) y entra en **Perfil → Recargar créditos** con una cuenta de prueba.
2. Selecciona un paquete y revisa el total, precio de referencia y ahorro antes de confirmar. La orden conserva esas condiciones aunque el administrador edite el paquete.
3. Abre el widget de Wompi y usa los [datos oficiales de Sandbox](https://docs.wompi.co/docs/colombia/datos-de-prueba-en-sandbox/).
4. Consulta el resultado o retoma una orden desde **Historial de compras**. El servidor verifica la transacción con Wompi para acreditar el saldo. Una orden en procesamiento se consulta por su referencia.
5. En **Super Admin → Configuración → Paquetes y pagos de créditos**, revisa estados, referencias, créditos acreditados, importes e incidencias. Una anulación posterior a la aprobación pasa a revisión y conserva el movimiento histórico de abono.

| Créditos | Precio COP | Descuento |
| ---: | ---: | ---: |
| 1 | $2.500 | 0% |
| 5 | $11.500 | 8% |
| 10 | $22.000 | 12% |
| 20 | $42.000 | 16% |
| 50 | $100.000 | 20% |
| 100 | $187.500 | 25% |

El recibo aparece en el buzón. La cola de correo de prueba se verifica con `app.settings.wompi_test_email` en la transacción de pruebas y se revierte al terminar.

Wompi no puede entregar eventos directamente a localhost. La prueba por terminal reenvía al endpoint local eventos firmados y el servidor consulta el estado canónico en Sandbox. Los secretos se conservan en `.env.development.local`, fuera de Git.

## Recuperar y conciliar

Si el widget devuelve el identificador durante una desconexión, Mercaremate lo guarda por cuenta y referencia en ese navegador. Al volver a abrir la compra desde el historial, lo verifica con Wompi. Las transacciones ya conocidas también se pueden conciliar desde el servidor, incluso después de vencer la orden de checkout:

```sh
node --env-file=.env.development.local scripts/reconcile-wompi-local.mjs
```

Si se cerró la página antes de recibir el identificador y tampoco llegó el webhook, abre la orden y usa **Ya pagué** con el identificador de Wompi. Si no lo tienes, el operador puede localizarlo por referencia en el panel Sandbox. El endpoint documentado de recaudo consulta por identificador de transacción. [Transacciones de Wompi](https://docs.wompi.co/docs/colombia/transacciones/)

## Prueba futura con dominio público

En el panel **Sandbox**, configurar una URL HTTPS pública que entregue POST a `/api/wompi-events`. Usar un backend de pruebas, llaves de prueba y el secreto de eventos del mismo ambiente. La versión local bloquea ambientes y bases que no sean de prueba local, así que esta comprobación requiere preparar el entorno de pruebas de la migración y conservar separado el tráfico real. Verificar una orden con la página cerrada, reenvío del mismo evento y confirmación única del saldo. [Eventos de Wompi](https://docs.wompi.co/docs/colombia/eventos/)

Super Admin puede conciliar una reversión verificada si el libro de movimientos acredita que el abono permanece intacto. Si hubo débitos posteriores, la incidencia queda abierta para revisión y se preservan los demás créditos.
