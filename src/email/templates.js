import { PUBLIC_OPERATOR as operator } from '../legal/publicOperator.js';
import {WOMPI_MERCHANT_NOTICE} from '../config/paymentMerchant.js';
import { CONTACT_EMAIL } from '../config/availability.js';
import { formatCOP } from '../config/creditPricing.js';
import { SITE_URL } from '../seo/publicSite.js';
import { SLOGAN, emailButton, emailCallout, emailParagraph, escapeHTML, renderEmailLayout } from './layout.js';

const SITE = new URL('/', SITE_URL).href;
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

 advertising_approved: {
  label:'Publicidad', action:'Ver mis anuncios',
  next:'Tu pauta comienza cuando el equipo confirma el pago y activa la campaña. Cada día contratado corresponde a 24 horas de publicación activa. Si la campaña se pausa, conservarás el tiempo pendiente.',
  tip:'Entra desde el sitio oficial para consultar el estado de tu solicitud. Nunca compartas códigos de verificación por correo.',
 },
 deleted: {
  label:'Actualización de tu publicación', action:'Consultar el motivo en mi buzón',
  next:'Consulta el motivo y el detalle en tu buzón. Si consideras que hubo un error, contacta al equipo desde Mercaremate para solicitar una revisión.',
  tip:'No pagues a terceros que prometan recuperar tu publicación. Mercaremate no te pedirá contraseñas ni códigos de verificación por correo.',
 },
};

// Shared by the delivery worker and preview. Uses one official brand asset and no tracking pixels or external fonts.
export function renderActivityEmail(item) {
 const purchase=item.purchase;
 const pending=purchase?.outcome==='pending';
 const closed=purchase && purchase.outcome!=='accepted' && !pending;
 const offer=item.offer;
 const design=offer?{...content.published,label:'Descuento activo',action:'Ver publicación',next:'El precio de las unidades disponibles ya se actualizó.'}:pending?{...content.request,label:'Nueva solicitud de compra',action:'Ver solicitud de compra',next:'Tienes 36 horas para responder dentro de Mercaremate.'}:closed?{...content.purchase_accepted,label:'Estado de tu solicitud',action:'Ver mis compras',next:'Consulta el estado en Mis compras.'}:content[item.kind]||{label:'Actividad de tu cuenta',action:'Entrar a Mercaremate',next:'Consulta los detalles dentro de tu cuenta.',tip:'No compartas contraseñas ni códigos de verificación. Entra siempre desde el sitio oficial de Mercaremate.'};
 const title=String(item.title||'Aviso de actividad').replace(/[\r\n]/g,' ').slice(0,160);
 const sections={
  account_verified:'cuenta',published:'publicaciones',request:'mensajes',sale:'mensajes',
  suspension:'buzon',review:'buzon',deleted:'buzon',credits_purchase:'creditos',credits_gift:'creditos',
  purchase_accepted:'mensajes',donation_selected:'mensajes',donation_delivered:'mensajes',
  donation_credit:'creditos',unread_digest:'mensajes',expiry_digest:'publicaciones',
 };
 const destination=new URL(SITE);
 if(item.kind==='advertising_approved') { destination.pathname='/publicidad'; destination.searchParams.set('vista','solicitudes'); }
 if(sections[item.kind])destination.searchParams.set('aviso',sections[item.kind]);
 if(offer){
  destination.search='';
  destination.searchParams.set('articulo',offer.id);
 }
 if(purchase) {
  destination.searchParams.set('aviso',pending?'ventas':closed?'compras':'mensajes');
  if(/^[a-f0-9-]{36}$/i.test(purchase.chatId||'')) destination.searchParams.set('solicitud',purchase.chatId);
 }
 const purchaseText=purchase?[purchase.product,pending&&`Comprador: ${purchase.buyer}`,`Cantidad: ${purchase.quantity}`,`Total: ${formatCOP(Number(purchase.total))}`].filter(Boolean).join(' · '):'';
 let purchaseImage='';
 try { const image=new URL(offer?.image||purchase?.image); if(image.protocol==='https:' && image.hostname==='ik.imagekit.io' && /\/mibatute\/articulos\//.test(image.pathname) && !image.search && !image.username && !image.password) purchaseImage=`<img src="${escapeHTML(image.href)}" alt="" width="120" style="border-radius:8px;max-width:100%">`; } catch { /* No public photo available. */ }
 const digest=item.digest;
 const groups=item.kind==='expiry_digest'&&digest?[
  ['Próximas a vencer',digest.upcoming],['Vencidas',digest.expired],
 ].filter(([,rows])=>Array.isArray(rows)&&rows.length):[];
 const digestText=groups.map(([heading,rows])=>heading+'\n'+rows.map(row=>'- '+row.title+' · '+row.date).join('\n')).join('\n\n');
 const digestHtml=groups.map(([heading,rows])=>`<h2 style="font-size:18px">${heading}</h2><ul>${rows.map(row=>`<li>${escapeHTML(row.title)} · ${escapeHTML(row.date)}</li>`).join('')}</ul>`).join('');
 const detail=offer?[offer.name,offer.product,'Antes '+formatCOP(offer.original),'Descuento '+offer.rate+' %','Ahora '+formatCOP(offer.amount)].filter(Boolean).join(' · '):item.kind==='unread_digest'&&digest
  ? `Mensajes nuevos sin leer: ${digest.messages}. Conversaciones pendientes: ${digest.conversations}.`
  : String(item.detail||'Hay una actualización en tu cuenta.').slice(0,500);
 const subject=offer||pending?title:`Mercaremate · ${title}`;
 const promotion=offer?(offer.featured?null:'Puedes destacar tu publicación por un crédito para darle más visibilidad.'):item.kind==='published'?'Consulta en Mercaremate el costo vigente en créditos para destacar este anuncio hasta su vencimiento. Destacar es opcional y no garantiza una venta ni solicitudes.':null;
 const text=`${title}\n\n${detail}${purchaseText?'\n\n'+purchaseText:''}${digestText?'\n\n'+digestText:''}\n\n${design.next}${promotion?'\n\n'+promotion:''}\n\n${design.action}: ${destination.href}\nAccede con tu cuenta y abre el apartado correspondiente.\n\nTu seguridad primero\n${design.tip}\n\nMercaremate no comparte automáticamente tus datos de contacto con la contraparte. Tú decides qué compartir por el chat.\n\nAviso automático de actividad de Mercaremate. Si necesitas ayuda, responde a este correo o escribe a ${CONTACT_EMAIL}.\n\n${SLOGAN}\n${operator.name} · NIT ${operator.nit}\n${SITE}`;
 const html=renderEmailLayout({
  subject, title, label:design.label, preheader:detail,
  body:[
   emailParagraph(detail), purchaseImage, purchaseText?emailParagraph(purchaseText):'', digestHtml, emailParagraph(design.next),
   promotion ? emailCallout('Dale más visibilidad a tu publicación', promotion) : '',
   emailButton(design.action, destination.href),
   emailParagraph('Accede con tu cuenta y abre el apartado correspondiente.'),
   emailCallout('Tu seguridad primero', design.tip),
   emailParagraph('Mercaremate no comparte automáticamente tus datos de contacto con la contraparte. Tú decides qué compartir por el chat.'),
  ].join('\n'),
  footer:'Aviso automático de actividad. Si necesitas ayuda, puedes responder a este correo.',
 });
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
