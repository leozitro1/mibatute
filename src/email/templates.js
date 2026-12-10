import {WOMPI_MERCHANT_NOTICE} from '../config/paymentMerchant.js';
import { CONTACT_EMAIL } from '../config/availability.js';
import { OFFICIAL_SITE_ORIGIN, SITE_URL } from '../seo/publicSite.js';

const SITE = new URL('/', SITE_URL).href;
const LOGO = new URL('/mercaremate-192.png', OFFICIAL_SITE_ORIGIN).href;
const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const content = {
 purchase_accepted: {label:'Solicitud aceptada', action:'Abrir Mis mensajes', next:'Acuerda el pago y la entrega directamente con el vendedor.', tip:'Comprueba el artículo y el pago por tus propios medios.'},
 donation_selected: {label:'Tu postulación', action:'Abrir Mis mensajes', next:'Coordina el lugar y la fecha de entrega con la persona que dona.', tip:'Una donación no requiere un pago para liberar el artículo.'},
 donation_delivered: {label:'Entrega de donación', action:'Abrir Mis mensajes', next:'Puedes revisar la conversación y el estado de la donación en tu cuenta.', tip:'Este aviso refleja el estado registrado en Mercaremate.'},
 donation_credit: {label:'Créditos ganados', action:'Ver mis créditos', next:'Consulta el abono y su motivo en tu cuenta.', tip:'Nunca pagues para reclamar créditos de una donación.'},
 unread_digest: {label:'Resumen diario', action:'Abrir Mis mensajes', next:'Inicia sesión para leer tus conversaciones pendientes.', tip:'El contenido de tus mensajes solo está disponible en Mercaremate.'},
 expiry_digest: {label:'Resumen diario', action:'Gestionar mis publicaciones', next:'Revisa el estado de cada publicación y las opciones disponibles desde tu perfil.', tip:'Consulta las condiciones vigentes antes de renovar.'},
 account_verified: {
  label:'Verificación de tu cuenta', action:'Ver mi cuenta en Mercaremate',
  next:'Ya puedes ver la insignia de cuenta verificada en tu perfil y junto a tus artículos. También encontrarás este aviso en las notificaciones y en tu buzón. La aprobación corresponde a una revisión manual de Mercaremate y no garantiza las operaciones entre usuarios.',
  tip:'Mercaremate no te pedirá contraseñas, códigos del autenticador ni pagos para conservar esta insignia. No compartas tu cédula por el chat.',
 },
 published: {
  label:'Tu publicación', action:'Ver mi publicación en Mercaremate',
  next:'Revisa que las fotos, el estado del artículo y la ubicación sean correctos. Las personas interesadas podrán enviarte solicitudes desde Mercaremate. Revisa el inventario y el costo de cualquier cambio en Gestionar.',
  tip:'Conversa por el chat interno. Comparte teléfono o dirección solo si lo decides y cuando sea necesario para acordar la entrega.',
 },
 request: {
  label:'Alguien está interesado', action:'Revisar la solicitud',
  next:'Revisa la solicitud en Mercaremate. Si es de compra, tienes hasta 36 horas para responder. El chat se abre cuando aceptas. Si es una postulación a una donación, sigue el proceso de selección de beneficiario.',
  tip:'No pagues por liberar una solicitud. Desconfía de enlaces externos y de capturas de transferencias: verifica el dinero directamente en tu banco.',
 },
 sale: {
  label:'Estado de tu operación', action:'Revisar mi operación',
  next:'La operación se marcó como entregada en la plataforma. Mercaremate sirve de puente de comunicación; este aviso no certifica el pago, el estado del artículo ni la entrega.',
  tip:'Acuerden la entrega en un lugar seguro. Verifica el artículo y el pago por tus propios medios; no envíes anticipos si no tienes certeza de la operación.',
 },
 suspension: {
  label:'Información sobre tu cuenta', action:'Consultar mi buzón',
  next:'En tu buzón encontrarás el motivo, la duración y cómo solicitar una revisión si consideras que hay un error. No necesitas pagar para pedir esa revisión.',
  tip:'Nadie necesita tu contraseña, códigos de verificación o dinero para revisar una sanción. Accede desde el sitio oficial de Mercaremate.',
 },
 review: {
  label:'Revisión de tu publicación', action:'Consultar el aviso en mi buzón',
  next:'El aviso del equipo explica el motivo y los pasos a seguir. Estar en revisión no confirma un incumplimiento. Mientras se revisa, la publicación no recibe nuevas compras ni postulaciones.',
  tip:'Realiza cualquier aclaración desde Mercaremate. No envíes documentos, claves ni pagos a personas que prometan reactivar tu publicación por fuera de la plataforma.',
 },
 credits_purchase: {
  label:'Recarga confirmada', action:'Consultar mis créditos',
  next:'Gracias por recargar y ayudarnos a mantener Mercaremate funcionando. Los créditos de esta compra ya fueron abonados. Puedes utilizarlos para publicar ventas adicionales, renovar ciclos pagados, desbloquear inventario, destacar o realizar postulaciones adicionales, según las reglas de cada función. Los créditos comprados no vencen. Consulta el detalle en tu perfil → Recargar créditos → Últimas 5 recargas. '+WOMPI_MERCHANT_NOTICE,
  tip:'No vuelvas a pagar para intentar corregir un saldo. Si notas una diferencia, conserva la referencia y consulta al equipo desde tu cuenta; nunca compartas datos de tarjeta ni códigos de verificación.',
 },
 credits_gift: {
  label:'Créditos sin costo para ti', action:'Ver mis créditos',
  next:'Puedes usarlos para publicar ventas adicionales, renovar ciclos pagados, desbloquear inventario o destacar una publicación, según las reglas de cada función. Consulta el movimiento y su motivo en tu cuenta. No es una compra ni genera un cobro.',
  tip:'No debes pagar, transferir dinero ni compartir claves para recibir estos créditos. Comprueba siempre tu saldo entrando directamente a Mercaremate.',
 },

 deleted: {
  label:'Actualización de tu publicación', action:'Consultar el motivo en mi buzón',
  next:'Consulta el motivo y el detalle en tu buzón. Si consideras que hubo un error, contacta al equipo desde Mercaremate para solicitar una revisión.',
  tip:'No pagues a terceros que prometan recuperar tu publicación. Mercaremate no te pedirá contraseñas ni códigos de verificación por correo.',
 },
};

// Shared by the delivery worker and preview. Uses one official brand asset and no tracking pixels or external fonts.
export function renderActivityEmail(item) {
 const design=content[item.kind]||{label:'Actividad de tu cuenta',action:'Entrar a Mercaremate',next:'Consulta los detalles dentro de tu cuenta.',tip:'No compartas contraseñas ni códigos de verificación. Entra siempre desde el sitio oficial de Mercaremate.'};
 const title=String(item.title||'Aviso de actividad').replace(/[\r\n]/g,' ').slice(0,160);
 const sections={
  account_verified:'cuenta',published:'publicaciones',request:'mensajes',sale:'mensajes',
  suspension:'buzon',review:'buzon',deleted:'buzon',credits_purchase:'creditos',credits_gift:'creditos',
  purchase_accepted:'mensajes',donation_selected:'mensajes',donation_delivered:'mensajes',
  donation_credit:'creditos',unread_digest:'mensajes',expiry_digest:'publicaciones',
 };
 const destination=new URL(SITE);
 if(sections[item.kind])destination.searchParams.set('aviso',sections[item.kind]);
 const digest=item.digest;
 const groups=item.kind==='expiry_digest'&&digest?[
  ['Próximas a vencer',digest.upcoming],['Vencidas',digest.expired],
 ].filter(([,rows])=>Array.isArray(rows)&&rows.length):[];
 const digestText=groups.map(([heading,rows])=>heading+'\n'+rows.map(row=>'- '+row.title+' · '+row.date).join('\n')).join('\n\n');
 const digestHtml=groups.map(([heading,rows])=>`<h2 style="font-size:18px">${heading}</h2><ul>${rows.map(row=>`<li>${escapeHTML(row.title)} · ${escapeHTML(row.date)}</li>`).join('')}</ul>`).join('');
 const detail=item.kind==='unread_digest'&&digest
  ? `Mensajes nuevos sin leer: ${digest.messages}. Conversaciones pendientes: ${digest.conversations}.`
  : String(item.detail||'Hay una actualización en tu cuenta.').slice(0,500);
 const subject=`Mercaremate · ${title}`;
 const promotion=item.kind==='published'?'Consulta en Mercaremate el costo vigente en créditos para destacar este anuncio hasta su vencimiento. Destacar es opcional y no garantiza una venta ni solicitudes.':null;
 const warning=['suspension','review','deleted'].includes(item.kind);
 const accent=warning?'#8a5428':'#176B40';
 const text=`${title}\n\n${detail}${digestText?'\n\n'+digestText:''}\n\n${design.next}${promotion?'\n\n'+promotion:''}\n\n${design.action}: ${destination.href}\nAccede con tu cuenta y abre el apartado correspondiente.\n\nTu seguridad primero\n${design.tip}\n\nMercaremate no comparte automáticamente tus datos de contacto con la contraparte. Tú decides qué compartir por el chat.\n\nAviso automático de actividad de Mercaremate. Si necesitas ayuda, responde a este correo o escribe a ${CONTACT_EMAIL}.`;
 const html=`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light"><title>${escapeHTML(subject)}</title>
<style>@media screen and (max-width:600px){.email-pad{padding:24px 20px!important}.email-title{font-size:25px!important}.email-shell{padding:12px 8px!important}.email-cta{display:block!important;text-align:center!important}}</style></head>
<body style="margin:0;padding:0;background:#F7F8FA;color:#20252A;font-family:Arial,Helvetica,sans-serif;-webkit-text-size-adjust:100%">
<div style="display:none;font-size:1px;color:#F7F8FA;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all">${escapeHTML(detail)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F7F8FA"><tr><td class="email-shell" align="center" style="padding:32px 16px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#ffffff;border:1px solid #E5E7EB;border-radius:20px;border-spacing:0">
<tr><td class="email-pad" style="padding:24px 36px;border-bottom:1px solid #E5E7EB">
<table role="presentation" cellpadding="0" cellspacing="0"><tr>
<td><img src="${LOGO}" width="46" height="46" alt="" style="display:block;border:0"></td>
<td style="padding-left:12px;font-size:24px;line-height:30px;font-weight:700;color:#176B40">Mercaremate</td>
</tr></table></td></tr>
<tr><td class="email-pad" style="padding:32px 36px">
<p style="margin:0 0 12px;font-size:12px;line-height:18px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:${accent}">${escapeHTML(design.label)}</p>
<h1 class="email-title" style="margin:0 0 20px;font-size:30px;line-height:1.2;font-weight:700;color:#20252A">${escapeHTML(title)}</h1>
<p style="margin:0 0 18px;font-size:16px;line-height:1.7;overflow-wrap:anywhere;word-break:break-word">${escapeHTML(detail)}</p>
${digestHtml}
<p style="margin:0 0 26px;font-size:15px;line-height:1.7;color:#4b5947">${escapeHTML(design.next)}</p>
${promotion?`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f0f5ec;border:1px solid #dce7d3;border-radius:12px;margin-bottom:24px"><tr><td style="padding:18px 20px"><p style="margin:0 0 8px;font-size:15px;font-weight:700;color:#176B40">Dale más visibilidad a tu publicación</p><p style="margin:0;font-size:14px;line-height:1.7;color:#3e5237">${escapeHTML(promotion)}</p></td></tr></table>`:''}
<table role="presentation" cellpadding="0" cellspacing="0" width="100%"><tr><td><a class="email-cta" href="${escapeHTML(destination.href)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:15px 22px;background:#176B40;border:1px solid #176B40;border-radius:10px;color:#ffffff;font-size:15px;line-height:22px;font-weight:700;text-decoration:none">${escapeHTML(design.action)}</a></td></tr></table>
<p style="margin:12px 0 26px;font-size:12px;line-height:18px;color:#596653">Accede con tu cuenta y abre el apartado correspondiente.</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fff6ec;border:1px solid #eed9bd;border-radius:12px"><tr><td style="padding:18px 20px"><p style="margin:0 0 8px;font-size:14px;line-height:20px;font-weight:700;color:#744517">Tu seguridad primero</p><p style="margin:0;font-size:14px;line-height:1.7;color:#654c32">${escapeHTML(design.tip)}</p></td></tr></table>
<p style="margin:22px 0 0;font-size:13px;line-height:1.7;color:#596653">Mercaremate no comparte automáticamente tus datos de contacto con la contraparte. Tú decides qué compartir por el chat.</p>
</td></tr><tr><td class="email-pad" style="padding:22px 36px;border-top:1px solid #e5eadf;background:#fafbf8;border-radius:0 0 20px 20px"><p style="margin:0;font-size:12px;line-height:1.8;color:#596653">Aviso automático de actividad de Mercaremate. Si necesitas ayuda, responde a este correo o escribe a <a href="mailto:${escapeHTML(CONTACT_EMAIL)}" style="color:#176B40">${escapeHTML(CONTACT_EMAIL)}</a>.</p></td></tr>
</table></td></tr></table></body></html>`;
 return {subject,text,html};
}

// Fictitious examples only; never read real accounts to generate a preview.
export const EMAIL_PREVIEWS = [
 {kind:'account_verified',title:'Tu cuenta fue verificada',detail:'El equipo de Mercaremate aprobó la revisión manual de tu cuenta. Tu perfil y tus artículos ya pueden mostrar la insignia de cuenta verificada.'},
 {kind:'published',title:'Publicación creada',detail:'Tu publicación «Bicicleta urbana» se creó en Mercaremate. Consulta su estado en tu cuenta.'},
 {kind:'request',title:'Nueva solicitud de donación',detail:'Hay una nueva postulación para «Escritorio de madera». Revísala en Mercaremate.'},
 {kind:'request',title:'Nueva solicitud de compra',detail:'Hay una nueva solicitud para «Bicicleta urbana». Revísala en Mercaremate.'},
 {kind:'sale',title:'Venta finalizada',detail:'La venta de «Bicicleta urbana» se marcó como entregada. Este aviso no acredita un pago ni una entrega verificada por Mercaremate.'},
 {kind:'sale',title:'Compra finalizada',detail:'La compra de «Bicicleta urbana» se marcó como entregada. Consulta el detalle en tu cuenta.'},
 {kind:'suspension',title:'Suspensión temporal de tu cuenta',detail:'Ejemplo: tu cuenta tiene una suspensión temporal de 3 días. En el aviso real aparecerá su fecha de finalización, en hora de Colombia. Consulta el motivo y las opciones de revisión en tu buzón de Mercaremate.'},
 {kind:'review',title:'Publicación en revisión',detail:'El equipo puso tu publicación en revisión. Consulta el motivo y el detalle en tu buzón de Mercaremate.'},
 {kind:'credits_purchase',title:'Compra de créditos confirmada',detail:'Se abonaron 3 créditos a tu cuenta. Total pagado: $7.000 COP. Referencia de ejemplo: MB-EJEMPLO. Revisa tu saldo y el movimiento en Mercaremate.'},
 {kind:'credits_gift',title:'Recibiste créditos sin costo',detail:'Mercaremate te otorgó 2 créditos de regalo o compensación, sin costo para ti. Consulta el movimiento y el motivo en tu cuenta.'},
 {kind:'deleted',title:'Publicación eliminada',detail:'El equipo eliminó tu publicación después de su revisión. Consulta el motivo y el detalle en tu buzón de Mercaremate.'},
];

export const DELIVERY_PREVIEWS = [
 ...EMAIL_PREVIEWS,
 {kind:'purchase_accepted',title:'Aceptaron tu solicitud de compra',detail:'El vendedor aceptó tu solicitud. Entra a Mis mensajes para acordar el pago y la entrega.'},
 {kind:'donation_selected',title:'Te eligieron para una donación',detail:'La persona que dona eligió tu postulación. Entra a Mis mensajes para acordar la entrega.'},
 {kind:'donation_delivered',title:'Donación marcada como entregada',detail:'La donación se marcó como entregada. Puedes consultar la operación en tu cuenta.'},
 {kind:'donation_credit',title:'Ganaste créditos por una donación',detail:'Recibiste 1 crédito por confirmar la entrega.'},
 {kind:'unread_digest',title:'Tienes mensajes sin leer',digest:{messages:4,conversations:2}},
 {kind:'expiry_digest',title:'Estado de vencimiento de tus publicaciones',detail:'Resumen diario de tus publicaciones.',
  digest:{upcoming:[{title:'Bicicleta de ejemplo',date:'14/12/2026'}],expired:[{title:'Libro de ejemplo',date:'10/12/2026'}]}},
];
