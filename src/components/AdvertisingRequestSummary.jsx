import { advertisingDuration, advertisingFormatLabel, AD_REQUEST_STATES } from '../sponsors/advertisingRequests.js';
import { safeSponsorUrl } from '../sponsors/model.js';

export default function AdvertisingRequestSummary({ data, image, status, publicationStatus, id }) {
  const link = safeSponsorUrl(data.link);
  return <div className={image ? "advertising-request-summary" : "advertising-request-summary is-text-only"}>
    {image && <img className="advertising-summary-image" src={image} alt={data.title} />}
    <dl>
      {id && <><dt>Solicitud</dt><dd>{id}</dd></>}
      {status && <><dt>Estado</dt><dd className={`advertising-status advertising-status--${status}`}>{AD_REQUEST_STATES[status]}</dd></>}
      {publicationStatus && <><dt>Publicación</dt><dd>{publicationStatus}</dd></>}
      <dt>Formato</dt><dd>{advertisingFormatLabel(data.placement)}</dd>
      <dt>Empresa o marca</dt><dd>{data.brand}</dd>
      <dt>Título</dt><dd>{data.title}</dd>
      <dt>Descripción</dt><dd>{data.description}</dd>
      <dt>Enlace</dt><dd>{link ? <a href={link} target="_blank" rel="noopener noreferrer">{link}</a> : 'Sin enlace válido'}</dd>
      <dt>Ubicación</dt><dd>{data.city} · {data.locality || 'Toda la ciudad'}</dd>
      <dt>Categoría</dt><dd>{data.category}</dd>
      <dt>Página principal</dt><dd>{data.show_on_home ? 'Sí' : 'No'}</dd>
      {data.billing_model==='prepaid'?<>
        <dt>Presupuesto diario</dt><dd>{Number(data.daily_budget).toLocaleString('es-CO')} COP</dd>
        <dt>Presupuesto total</dt><dd>{data.total_budget?Number(data.total_budget).toLocaleString('es-CO')+' COP':'Sin límite total'}</dd>
      </>:<><dt>Duración solicitada</dt><dd>{advertisingDuration(data)} días de pauta</dd></>}
      {data.placement === 'listing' && <><dt>Precio del producto</dt><dd>{new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(data.price)}</dd></>}
    </dl>
  </div>;
}
