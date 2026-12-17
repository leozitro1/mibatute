import useProductTaxonomy from '../data/useProductTaxonomy.js';
import { useEffect,useRef } from 'react';
import { ExternalLink,MapPin,Save,X } from 'lucide-react';
import { advertisingDuration, advertisingFormatLabel } from '../sponsors/advertisingRequests.js';
import { advertisingRequestBadges } from '../sponsors/advertisingRequestStatus.js';
import { safeSponsorUrl } from '../sponsors/model.js';
import useDetailScroll from '../components/useDetailScroll.js';
import './StaffAdvertisingRequests.css';

const date=value=>value?new Intl.DateTimeFormat('es-CO',{day:'numeric',month:'short',year:'numeric',timeZone:'America/Bogota'}).format(new Date(value.length===10?`${value}T12:00:00-05:00`:value)):'Sin definir';

export function AdvertisingRequestBadges({request}) {
  return <div className="staff-ad-badges">{advertisingRequestBadges(request).map(item=><span key={item.key} className={`staff-ad-badge is-${item.tone}`}>{item.label}</span>)}</div>;
}

export default function StaffAdvertisingRequestDetail({request,busy,decision,reason,error,onDecision,onReason,onClose,onReview,onManage}) {
  const categories = useProductTaxonomy();
  const dialog=useRef(null),data=request.data,link=safeSponsorUrl(data.link),image=safeSponsorUrl(request.image_url,import.meta.env.DEV);
  useDetailScroll(true);
  useEffect(()=>{if(!dialog.current.open)dialog.current.showModal();},[]);
  return <dialog ref={dialog} className="staff-modal staff-ad-detail" aria-labelledby="advertising-review-title" onCancel={event=>{event.preventDefault();onClose();}}>
    <form onSubmit={onReview}>
      <header className="staff-ad-detail-heading"><div><h2 id="advertising-review-title">Solicitud de pauta</h2><p>{request.request_revision > 0 ? 'Aviso corregido y reenviado por el anunciante' : 'Datos enviados por el anunciante'}</p></div><button type="button" className="staff-icon-button" title="Cerrar" aria-label="Cerrar revisión" disabled={busy} onClick={onClose}><X size={18} /></button></header>
      <div className="staff-ad-detail-content">
        <aside className="staff-ad-detail-media">{image&&<img src={image} alt={data.title} />}<p>Solicitada por <strong>{request.owner_name||'Usuario'}</strong></p>
          {request.status === 'pending' && <>
            <p>Correo<strong>{request.owner_email || 'Sin registrar'}</strong></p>
            <p>Teléfono<strong>{request.owner_phone || 'Sin registrar'}</strong></p>
          </>}
          {request.created_at&&<p>Recibida el {date(request.created_at)}</p>}</aside>
        <div className="staff-ad-detail-info"><p className="staff-ad-detail-brand">{data.brand}</p><h3>{data.title}</h3><AdvertisingRequestBadges request={request} /><p className="staff-ad-detail-description">{data.description}</p>
          <dl className="staff-ad-detail-facts"><div><dt>Dónde aparece</dt><dd>{advertisingFormatLabel(data.placement)} · {data.show_on_home ? 'Categoría y página principal' : 'Solo en su categoría'}</dd></div><div><dt>Categoría</dt><dd>{data.category||'Todas las categorías'}</dd></div>
            <div className="is-wide"><dt>Ubicación</dt><dd><MapPin size={15} aria-hidden="true" />{data.city} › {data.locality||'Toda la ciudad'}</dd></div>
            {request.billing_model==='prepaid'?<>
              <div><dt>Presupuesto diario COP</dt><dd>{Number(request.daily_budget).toLocaleString('es-CO')}</dd></div>
              <div><dt>Presupuesto total COP</dt><dd>{request.total_budget?Number(request.total_budget).toLocaleString('es-CO'):'Sin límite'}</dd></div>
              <div className="is-wide"><dt>Tarifas aceptadas</dt><dd>Versión {request.accepted_rate_version}</dd></div>
            </>:<div className="is-wide"><dt>Duración solicitada</dt><dd>{advertisingDuration(data)} días de pauta</dd></div>}
            {request.campaign&&<div className="is-wide"><dt>Días restantes</dt><dd>{Math.ceil(request.campaign.seconds_left / 86400)}</dd></div>}
            {data.placement==='listing'&&<div><dt>Precio del producto</dt><dd className="staff-ad-detail-price">{new Intl.NumberFormat('es-CO',{style:'currency',currency:'COP',maximumFractionDigits:0}).format(data.price)}</dd></div>}
            <div className="is-wide"><dt>Enlace del anuncio</dt><dd>{link?<a href={link} target="_blank" rel="noopener noreferrer"><ExternalLink size={15} aria-hidden="true" /><span>{link}</span></a>:'Sin enlace válido'}</dd></div>
          </dl>
        </div>
      </div>
      <section className="staff-ad-detail-review" aria-labelledby="advertising-review-action-title"><h3 id="advertising-review-action-title">Revisión y gestión</h3>
        {request.status==='pending'?<><div className="staff-ad-review-fields"><div><label htmlFor="advertising-decision">Decisión</label><select id="advertising-decision" value={decision} disabled={busy} onChange={event=>onDecision(event.target.value)}><option value="approved">Aprobar solicitud</option><option value="changes_requested">Solicitar cambios</option><option value="rejected">Rechazar solicitud</option></select> {decision === 'approved' && <>
            <label htmlFor="advertising-category">Categoría al aprobar</label>
            <select key={request.id + ':' + request.request_revision + ':' + categories.length} id="advertising-category" name="category" defaultValue={data.category} required disabled={busy}>
              {!categories.some(item => item.key === data.category) && <option value="">Seleccionar categoría</option>}
              {categories.map(item => <option key={item.key} value={item.key}>{item.label}</option>)}
            </select>
          </>}
          <p>{request.billing_model==='prepaid'?'Aprobar prepara la campaña prepago. La habilitación requiere saldo y sistema activo.':'Aprobar prepara la campaña. Para publicarla hay que confirmar el pago y habilitarla.'}</p></div>
          <div><label htmlFor="advertising-reason">{decision==='approved'?'Observaciones (opcional)':'Motivo para el anunciante'}</label><textarea id="advertising-reason" maxLength={500} minLength={decision==='approved'?undefined:8} required={decision!=='approved'} value={reason} disabled={busy} onChange={event=>onReason(event.target.value)} /></div></div>
          <footer className="staff-ad-detail-footer"><button type="button" className="staff-button" disabled={busy} onClick={onClose}>Volver a la lista</button><button type="submit" className="staff-button staff-button-primary" disabled={busy}><Save size={17} />{busy?'Guardando...':'Guardar revisión'}</button></footer></>:<>
          {request.review_reason&&<div className="staff-ad-review-reason"><strong>Respuesta de la revisión</strong><p>{request.review_reason}</p></div>}
          <footer className="staff-ad-detail-footer"><p>{request.status==='approved'?(request.campaign?.payment_confirmed_at?'El pago está confirmado. Puedes gestionar la campaña.':'Pago sin confirmar. La aprobación por sí sola no publica el anuncio.'):request.status==='changes_requested'?'Cuando el anunciante reenvíe el aviso corregido, volverá a Pendientes con el mismo número de solicitud.':'La revisión de esta solicitud ya está registrada.'}</p>{request.status==='approved'&&<button type="button" className="staff-button staff-button-primary" disabled={busy} onClick={onManage}>Gestionar campaña</button>}</footer>
        </>}
        {error&&<p role="alert" className="staff-error">{error}</p>}
      </section>
    </form>
  </dialog>;
}
