import { advertisingFormatLabel, AD_REQUEST_STATES } from '../sponsors/advertisingRequests.js';
import { safeSponsorUrl } from '../sponsors/model.js';

export default function AdvertisingRequestSummary({ data, image, status, id }) {
  const link = safeSponsorUrl(data.link);
  return <div className="advertising-request-summary">
    {image && <img className="advertising-summary-image" src={image} alt={data.title} />}
    <dl>
      {id && <><dt>Solicitud</dt><dd>{id}</dd></>}
      {status && <><dt>Estado</dt><dd className={`advertising-status advertising-status--${status}`}>{AD_REQUEST_STATES[status]}</dd></>}
      <dt>Formato</dt><dd>{advertisingFormatLabel(data.placement)}</dd>
      <dt>Empresa o marca</dt><dd>{data.brand}</dd>
      <dt>Título</dt><dd>{data.title}</dd>
      <dt>Descripción</dt><dd>{data.description}</dd>
      <dt>Enlace</dt><dd>{link ? <a href={link} target="_blank" rel="noopener noreferrer">{link}</a> : 'Sin enlace válido'}</dd>
      <dt>Ubicación</dt><dd>{data.city} · {data.locality || 'Toda la ciudad'}</dd>
      <dt>Categoría</dt><dd>{data.category}</dd>
      <dt>Fechas solicitadas</dt><dd>{data.starts_on} — {data.ends_on}</dd>
      {data.placement === 'listing' && <><dt>Precio del producto</dt><dd>{new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(data.price)}</dd></>}
    </dl>
  </div>;
}
