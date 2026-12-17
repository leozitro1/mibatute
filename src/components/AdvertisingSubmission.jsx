import PrepaidCampaignStats from './PrepaidCampaignStats.jsx';
import { Pencil, Plus, RefreshCw } from 'lucide-react';
import AdvertisingPerformance from './AdvertisingPerformance.jsx';
import AdvertisingPreview from './AdvertisingPreview.jsx';
import AdvertisingRequestSummary from './AdvertisingRequestSummary.jsx';

export default function AdvertisingSubmission({ request, loading, error, signedIn, canCreate, onLogin, onRetry, onCreate, onEdit, rpc, onChanged }) {
  const { data, campaign } = request || {};
  const draft = campaign ? { ...data, ...campaign, billing_model:request.billing_model,daily_budget:request.daily_budget,total_budget:request.total_budget } : {...data,billing_model:request?.billing_model,daily_budget:request?.daily_budget,total_budget:request?.total_budget};
  const statusLabels = { unpaid: 'Pendiente de pago', active: 'Publicado', paused: 'Pausado', expired: 'Finalizado', scheduled: 'Programado' };
  return <section className="advertising-submitted" aria-labelledby="advertising-submitted-title">
    <div className="advertising-heading"><h1 id="advertising-submitted-title">{draft?.title || 'Detalle del anuncio'}</h1></div>
    {loading ? <p role="status">Cargando el resumen de tu anuncio...</p> : !signedIn ? <p>Inicia sesión con la cuenta que envió el anuncio para ver su resumen.</p> : error ? <p className="advertising-error" role="alert">{error}</p> : request && <>
      <div className="advertising-detail-grid">
        <AdvertisingPreview draft={draft} image={campaign?.image || request.image_url} />
        <section className="advertising-detail-data" aria-labelledby="advertising-detail-data-title">
          <h2 id="advertising-detail-data-title">Datos del anuncio</h2>
          <AdvertisingRequestSummary data={draft} status={request.status} publicationStatus={statusLabels[campaign?.state]} />
        </section>
      </div>
      <AdvertisingPerformance key={request.id} campaign={campaign} />
      {campaign?.billing_model==='prepaid'&&<PrepaidCampaignStats campaign={campaign} rpc={rpc} onChanged={onChanged} />}
      {request.review_reason && <div className="advertising-payment-note"><h2>Respuesta del Super Admin</h2><p>{request.review_reason}</p></div>}
      <div className="advertising-payment-note"><h2>Qué sigue</h2><p>{request.status === 'pending' ? 'El Super Admin revisará la solicitud. Si se aprueba, se coordinará el pago y la activación de la pauta.' : request.status === 'approved' ? (request.billing_model==='prepaid'?'La campaña requiere habilitación y saldo para publicarse.':'La solicitud está aprobada. El equipo coordina contigo el pago y la activación de la pauta.') : request.status === 'changes_requested' ? 'Corrige el aviso según la respuesta del Super Admin y reenvíalo para revisión. Conservarás la misma solicitud.' : 'Consulta el motivo indicado por el Super Admin.'}{import.meta.env.DEV?' En esta prueba local no se envían enlaces ni se procesan pagos.':''}</p></div>
    </>}
    <div className="advertising-form-actions">{!signedIn && <button type="button" className="advertising-primary" onClick={onLogin}>Iniciar sesión</button>}{signedIn && error && <button type="button" className="advertising-secondary" onClick={onRetry}><RefreshCw size={16} />Volver a cargar resumen</button>}
      {canCreate && signedIn && request?.status === 'changes_requested' && <button type="button" className="advertising-primary" onClick={() => onEdit(request)}><Pencil size={16} aria-hidden="true" />Editar y reenviar</button>}
      {canCreate && <button type="button" className="advertising-primary" onClick={onCreate}><Plus size={16} />Crear otro anuncio</button>}</div>
  </section>;
}
