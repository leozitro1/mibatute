import { useEffect, useState } from 'react';
import { supabase } from '../supabase/supabaseClient';
import { CREDIT_UNIT_PRICE_COP, formatCOP } from '../config/creditPricing.js';
import { creditLabel } from '../supabase/publicationCredits.js';
import { ArrowLeft, Gift, Tag, Coins, Handshake, ShieldCheck, ShieldAlert } from 'lucide-react';
import './HowItWorks.css';
import ReuseImpact from './ReuseImpact.jsx';

const creditFreeUnits = count => count === 1 ? 'una unidad' : `${count} unidades`;

const questions = [
  ['¿Qué sucede al eliminar un anuncio?', 'Un anuncio gratuito libera su cupo cuando finaliza definitivamente. Los créditos ya utilizados no se devuelven. Eliminar una donación sin entrega no genera una bonificación.'],
  ['¿Quién fija el precio de un artículo?', 'Tú decides el precio de venta de tu artículo. En Mercaremate, el comprador y el vendedor acuerdan directamente el pago. Las donaciones se ofrecen gratis.'],
  ['¿Mercaremate cobra una comisión si vendo?', 'No. Mercaremate no descuenta un porcentaje del precio de tu artículo. El crédito se usa para una función concreta, como una publicación adicional o un destacado; no es una comisión por concretar una venta.'],
  ['¿Cómo funcionan los cupos gratuitos?', 'Puedes reutilizar un cupo cuando finaliza definitivamente el ciclo. Las publicaciones pausadas y las reservadas con negociaciones abiertas conservan su cupo.'],
  ['¿Cuándo debo desbloquear el inventario?', 'Cada ciclo gratuito incluye una unidad. Puedes usar un crédito para vender hasta cinco unidades del mismo producto en ese ciclo. Los ciclos pagados incluyen el inventario desbloqueado.'],
  ['¿Las 24 horas se reinician a medianoche?', 'No. Se cuentan las postulaciones gratuitas de las últimas 24 horas. Si usas una hoy a las 10:00 a. m., ese espacio vuelve a estar disponible mañana a las 10:00 a. m. La pantalla te indicará cuándo puedes volver a postularte gratis.'],
  ['¿Un crédito me asegura recibir una donación?', 'No. Una postulación adicional permite solicitar otro artículo disponible. Quien dona decide a quién entregarlo: pagar un crédito no te da prioridad ni garantiza que te elijan. El artículo donado sigue siendo gratis.'],
  ['¿Por qué limitar las solicitudes?', 'Los límites ayudan a reducir las solicitudes impulsivas y el acaparamiento. Además de las 2 postulaciones gratuitas en 24 horas, puedes tener hasta 3 solicitudes pendientes a la vez, incluidas las que requieren créditos. Cada donación admite hasta 5 postulaciones.'],
  ['¿Quién paga y organiza el transporte?', 'Las personas acuerdan por el chat el lugar, la fecha y quién asume el transporte. Mercaremate no presta el servicio de entrega. Si recoger un artículo genera un gasto, aclárenlo antes de aceptar: una donación gratuita no incluye transporte gratuito.'],
];

export default function HowItWorks({ onBack, reuseImpact }) {
  const [config,setConfig] = useState(null);
  useEffect(() => {
    let active = true;
    supabase.rpc('market_commercial_config').then(({data}) => { if (active && data) setConfig(data); });
    return () => { active = false; };
  }, []);
  const price = formatCOP(config?.unit_price_cop ?? CREDIT_UNIT_PRICE_COP) + ' COP';
  const freeSlots = config?.welcome_allowance ?? 3;
  const welcomeCredits = config?.welcome_credit_amount ?? 2;
  const days = config?.publication_days ?? 60;
  const donations = config?.donation_limit ?? 2;
  const costs = [
    ['Publicar una donación', 'Gratis', `Hasta ${donations} activas. Gana ${creditLabel(config?.donation_reward ?? 1)} al confirmar la entrega.`],
    ['Cupos gratuitos permanentes', 'Gratis', `${freeSlots} publicaciones de venta simultáneas por cuenta.`],
    ['Publicar otra venta', creditLabel(config?.publication_cost ?? 1), `Incluye inventario desbloqueado. Cada ciclo dura ${days} días.`],
    ['Desbloquear inventario de un ciclo gratuito', creditLabel(config?.inventory_unlock_cost ?? 1), `Incluye hasta ${config?.units_limit ?? 5} unidades en el ciclo actual.`],
    ['Renovar una publicación', `Gratis o ${creditLabel(config?.renewal_cost ?? 1)}`, 'La renovación es gratis con un cupo disponible si el ciclo era gratuito. Los ciclos pagados conservan su costo.'],
    ['Destacar una publicación', creditLabel(config?.feature_cost ?? 1), 'El destacado dura hasta el vencimiento del anuncio.'],
    ['Buscar, solicitar una compra y contactar al vendedor', 'Gratis', 'El pago y la entrega se acuerdan entre las partes.'],
    ['Postularte a 2 donaciones en 24 horas', 'Gratis', 'Son 2 postulaciones por persona.'],
    ['Una postulación adicional a una donación', '1 crédito', 'Sujeta al límite de solicitudes pendientes.'],
  ];
  return <article className="marketplace-help how-guide">
    <header className="how-intro">
      <h1>Así funciona Mercaremate</h1>
      <button type="button" onClick={onBack} className="how-back"><ArrowLeft size={17} aria-hidden="true"/><span>Volver a los artículos</span></button>
      <p>Compra, vende y dona en tu ciudad. Tú fijas el precio de tus ventas y puedes ofrecer donaciones gratis.</p>
    </header>

    <section className="how-summary" aria-label="Lo esencial">
      <div><Gift size={21} aria-hidden="true"/><span>Publicar donaciones</span><strong>Gratis</strong></div>
      <div><Tag size={21} aria-hidden="true"/><span>Cupos de venta permanentes</span><strong>{freeSlots} gratis</strong></div>
      <div><Coins size={21} aria-hidden="true"/><span>Valor de 1 crédito</span><strong>{price}</strong></div>
    </section>

    <section className="how-advantage" aria-labelledby="how-advantage-title">
      <h2 id="how-advantage-title">Una alternativa a Mercado Libre, sin comisión por venta</h2>
      <p>En Mercaremate no descontamos un porcentaje del precio de tu artículo cuando vendes. Tú acuerdas el precio con la otra persona. Solo usas créditos si eliges una función adicional, como publicar más ventas de las gratuitas o destacar un artículo.</p>
      <p>En Mercaremate puedes <strong>buscar publicaciones por categoría y ubicación</strong> para comprar, vender o recibir una donación.</p>
      <h3>También una alternativa a Facebook Marketplace, cuidando tu privacidad</h3>
      <p>Publica sin vincular tu perfil de Facebook ni exponer tu vida personal en esa red. El contacto se centra en los artículos: la conversación con la otra persona se habilita por el chat interno de Mercaremate, cuando el vendedor acepta la solicitud de compra o el donante elige a un beneficiario. No tienes que compartir tu teléfono ni tu correo para hablar; tú decides qué datos compartir para coordinar la entrega.</p>
    </section>

    <section className="how-card how-role" aria-labelledby="how-role-title">
      <div className="how-section-title"><Handshake size={21} aria-hidden="true"/><h2 id="how-role-title">Mercaremate es un puente de comunicación</h2></div>
      <p>Facilitamos las publicaciones y el contacto por el chat interno. Mercaremate no es quien vende o dona el artículo, no recauda ni custodia su precio y no organiza su transporte o entrega.</p>
      <p>Quien vende o dona es responsable de describir el artículo con honestidad y cumplir lo acordado. Quien compra o recibe debe revisar el artículo y las condiciones antes de aceptar. Ustedes acuerdan directamente el pago, el lugar y la forma de entrega, y cada participante responde por sus propias actuaciones.</p>
      <p className="how-callout">Mercaremate no garantiza el cumplimiento de los acuerdos entre usuarios. Esto no elimina las obligaciones que legalmente correspondan a la plataforma ni los derechos de los participantes. Consulta los <a href="/terminos">Términos y condiciones</a>.</p>
    </section>

    <div className="how-modes">
      <section className="how-card" aria-labelledby="how-sell">
        <div className="how-section-title"><Tag size={21} aria-hidden="true"/><h2 id="how-sell">Quiero vender</h2></div>
        <p>Mantén hasta {freeSlots} publicaciones gratuitas permanentes con {creditFreeUnits(config?.free_inventory_units ?? 1)} por producto. Al confirmar tu cuenta nueva recibes {creditLabel(welcomeCredits)} de bienvenida. Usa tus créditos para publicar más productos, desbloquear inventario o destacar tus anuncios. Cada ciclo dura {days} días. Vende sin comisiones.</p>
        <ol>
          <li><strong>Crea tu publicación.</strong> Agrega fotos reales, precio, ubicación y una descripción honesta del estado del artículo.</li>
          <li><strong>Revisa a las personas interesadas.</strong> Tienes 36 horas para responder. Al aceptar se comprometen las unidades y se habilita el chat para acordar el pago y la entrega.</li>
          <li><strong>Coordina la entrega.</strong> Confirma el acuerdo con la otra persona y marca la operación como finalizada cuando corresponda.</li>
        </ol>
        <p className="how-callout">Cuando estén ocupados tus cupos, publicar otra venta cuesta <strong>{creditLabel(config?.publication_cost ?? 1)}</strong>.</p>
      </section>
      <section className="how-card" aria-labelledby="how-donate">
        <div className="how-section-title"><Gift size={21} aria-hidden="true"/><h2 id="how-donate">Quiero donar</h2></div>
        <p>Puedes tener hasta {donations} donaciones activas gratis. Las pausadas y reservadas cuentan. Recibes {creditLabel(config?.donation_reward ?? 1)} al confirmar cada entrega.</p>
        <ol>
          <li><strong>Elige «Donación» al publicar.</strong> Explica qué entregas, en qué estado está y dónde se recoge.</li>
          <li><strong>Recibe las postulaciones.</strong> Revisa los perfiles y los mensajes de quienes están interesados.</li>
          <li><strong>Elige a la persona.</strong> Tú decides a quién donar. Después coordinan la recogida por el chat y confirman la entrega.</li>
        </ol>
        <p className="how-callout">Publicar y entregar tu donación <strong>no requiere créditos</strong>. Destacarla es una opción aparte.</p>
      </section>
    </div>

    <section className="how-card how-apply" aria-labelledby="how-request">
      <div className="how-section-title"><Handshake size={21} aria-hidden="true"/><h2 id="how-request">Quiero recibir una donación</h2></div>
      <ol>
        <li><strong>Encuentra un artículo disponible.</strong> Lee su descripción, revisa la ubicación y comprueba que puedas recogerlo.</li>
        <li><strong>Postúlate y cuenta por qué te interesa.</strong> Tienes <strong>2 postulaciones gratuitas cada 24 horas</strong>, entre todas las donaciones.</li>
        <li><strong>Espera la decisión de quien dona.</strong> Postularte no reserva el artículo. Si te eligen, coordinen la entrega por el chat.</li>
      </ol>
      <div className="how-callout"><strong>¿Quieres postularte a otra?</strong> Una postulación adicional requiere 1 crédito. Se mantiene el máximo de 3 solicitudes pendientes a la vez. Usar créditos no cambia la decisión de quien dona.</div>
    </section>

    <section className="how-card how-privacy" aria-labelledby="how-privacy-title">
      <div className="how-section-title"><ShieldCheck size={21} aria-hidden="true"/><h2 id="how-privacy-title">El contacto es por el chat, por tu seguridad</h2></div>
      <p>La comunicación entre las personas de una operación se realiza únicamente por el chat de Mercaremate. No mostramos automáticamente a la contraparte tu correo, teléfono ni la dirección personal de tu cuenta.</p>
      <p>Quien vende o dona decide por el chat qué datos necesita compartir para coordinar la entrega. Cada persona controla sus propios datos: no tienes que entregar tu número de teléfono para conversar.</p>
      <p>No publiques teléfonos, correos ni usuarios o enlaces de redes sociales en títulos, descripciones o fotos. Usa el chat interno. Incumplir esta norma puede generar sanciones, previa revisión del equipo.</p>
      <p>No enviamos automáticamente datos de contacto de compradores, vendedores, donantes ni personas que reciben una donación a su contraparte. Ustedes deciden qué compartir por el chat para coordinarse. La información podrá suministrarse cuando corresponda por una obligación legal o un requerimiento de autoridad, conforme a la <a href="/privacidad">Política de privacidad</a>.</p>
      <p className="how-callout"><strong>Tu perfil público sí es visible:</strong> nombre público, foto y calificaciones, además de la ciudad y localidad del artículo. Los datos que tú incluyas en una publicación, foto o mensaje también podrán verlos sus destinatarios. Comparte solo lo necesario y nunca envíes contraseñas, códigos de verificación o datos de tarjetas.</p>
    </section>

    <section className="how-card how-safety" aria-labelledby="how-safety-title">
      <div className="how-section-title"><ShieldAlert size={21} aria-hidden="true"/><h2 id="how-safety-title">Tu seguridad va primero</h2></div>
      <p><strong>No envíes dinero si tienes dudas.</strong> Conversar por el chat o ver una calificación no garantiza que una operación sea segura.</p>
      <ul>
        <li>Evita anticipos a desconocidos. Revisa el artículo, su estado y las condiciones acordadas antes de pagar; no transfieras por presión ni por una supuesta urgencia.</li>
        <li>Si recibes un pago, confirma el abono en tu propia aplicación bancaria. Una captura o un comprobante enviado por la otra persona no demuestra que recibiste el dinero.</li>
        <li>Acuerda la entrega en un lugar público, concurrido y de día. Cuando sea posible, ve acompañado y evita revelar tu domicilio.</li>
        <li>No compartas contraseñas, códigos de verificación ni datos completos de tarjetas. Desconfía de enlaces de pago o cobros para «liberar» un artículo o una donación.</li>
        <li>Si algo no te da confianza, detén la operación y utiliza la opción de reportar. Conserva los mensajes y comprobantes para reclamar si lo necesitas.</li>
      </ul>
    </section>

    <section className="how-prices" aria-labelledby="how-costs">
      <div className="how-section-title"><Coins size={21} aria-hidden="true"/><h2 id="how-costs">Qué es gratis y qué requiere créditos</h2></div>
      <p>El precio individual es <strong>{price} por crédito</strong>. Los créditos comprados no vencen.</p>
      <div className="how-cost-list">{costs.map(([label,cost,detail])=><div className="how-cost-row" key={label}><div><h3>{label}</h3><p>{detail}</p></div><strong className={cost==='Gratis'?'how-price-free':''}>{cost}</strong></div>)}</div>
    </section>

    <section className="how-faq" aria-labelledby="how-questions"><h2 id="how-questions">Antes de empezar</h2>{questions.map(([question,answer])=><details key={question}><summary>{question}</summary><p>{answer}</p></details>)}</section>
    <footer className="how-impact-footer"><ReuseImpact impact={reuseImpact} /></footer>
  </article>;
}
