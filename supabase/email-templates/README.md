# Plantillas de correo de Mercaremate

Para aplicar las 13 plantillas juntas, usa [el procedimiento de actualización y recuperación](../../docs/mercaremate-identidad-correos.md).

Para una actualización manual, en **Supabase Dashboard → Authentication → Email Templates** (o **Authentication → Emails → Templates**), abre la plantilla indicada. Conserva una copia privada del asunto y el HTML actuales, pega el asunto en **Subject** y el contenido completo del archivo en **Body**. Guarda cada plantilla por separado únicamente cuando se autorice el cambio.

Antes de sustituir una plantilla alojada, comprueba que los enlaces y variables dinámicas coincidan con los del panel. Los archivos conservan los mecanismos de las plantillas locales y los predeterminados de Supabase para las demás. Si el panel usa un enlace propio con `TokenHash`, `RedirectTo` u otras variables, o un flujo solo OTP, conserva exactamente esa acción y sus variables al trasladarla al diseño nuevo. No cambies las rutas de Auth ni actives avisos deshabilitados.

| Plantilla en el panel | Asunto | HTML |
|---|---|---|
| Confirm sign up | `¡Bienvenido a Mercaremate! Confirma tu cuenta` | [confirm-signup.html](confirm-signup.html) |
| Reset password | `Recupera tu acceso a Mercaremate` | [reset-password.html](reset-password.html) |
| Change email address | `Confirma tu nuevo correo de Mercaremate` | [change-email.html](change-email.html) |
| Invite user | `Te invitaron a Mercaremate` | [invite-user.html](invite-user.html) |
| Magic link or OTP | `Tu enlace de acceso a Mercaremate` | [magic-link.html](magic-link.html) |
| Reauthentication | `{{ .Token }} es tu código de Mercaremate` | [reauthentication.html](reauthentication.html) |
| Password changed | `Se cambió tu contraseña de Mercaremate` | [password-changed.html](password-changed.html) |
| Email address changed | `Se cambió tu correo de Mercaremate` | [email-changed.html](email-changed.html) |
| Phone number changed | `Se cambió tu teléfono de Mercaremate` | [phone-changed.html](phone-changed.html) |
| Sign-in method linked | `Se vinculó un método de acceso a Mercaremate` | [identity-linked.html](identity-linked.html) |
| Sign-in method removed | `Se retiró un método de acceso a Mercaremate` | [identity-unlinked.html](identity-unlinked.html) |
| Verification method added | `Se añadió un método de verificación en Mercaremate` | [factor-enrolled.html](factor-enrolled.html) |
| Verification method removed | `Se retiró un método de verificación en Mercaremate` | [factor-unenrolled.html](factor-unenrolled.html) |

La configuración propuesta activa los avisos de contraseña, correo, vinculación y retirada de métodos de acceso, y alta y baja de MFA. El aviso de cambio de teléfono queda preparado y desactivado. El enlace de ayuda de las plantillas abre `info@mercaremate.com`. Conserva las opciones de envío y SMTP existentes. Después de aplicar, verifica confirmación, recuperación y cualquier flujo habilitado con cuentas de prueba controladas.

[Documentación de plantillas de Supabase](https://supabase.com/docs/guides/auth/auth-email-templates)
