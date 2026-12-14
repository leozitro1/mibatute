import { CheckCircle2, Pencil, Plus, RefreshCw } from 'lucide-react';
import AdvertisingRequestSummary from './AdvertisingRequestSummary.jsx';

export default function AdvertisingSubmission({ request, loading, error, signedIn, onLogin, onRetry, onHistory, onCreate, onEdit }) {
  return <section className="advertising-submitted" aria-labelledby="advertising-submitted-title">
    <div className="advertising-heading"><div>{request && <CheckCircle2 size={32} className="advertising-submitted-check" aria-hidden="true" />}<h1 id="advertising-submitted-title">{request?.status === 'pending' ? 'Solicitud enviada a revisión' : 'Resumen de tu solicitud'}</h1>
      {request && <p>Tu solicitud quedó registrada. Enviar la solicitud no genera cobros ni activa automáticamente la publicidad.</p>}</div></div>
    {loading ? <p role="status">Cargando el resumen de tu anuncio...</p> : !signedIn ? <p>Inicia sesión con la cuenta que envió el anuncio para ver su resumen.</p> : error ? <p className="advertising-error" role="alert">{error}</p> : request && <>
      <AdvertisingRequestSummary data={request.data} image={request.image_url} status={request.status} id={request.id} />
      {request.review_reason && <div className="advertising-payment-note"><h2>Respuesta del Super Admin</h2><p>{request.review_reason}</p></div>}
      <div className="advertising-payment-note"><h2>Qué sigue</h2><p>{request.status === 'pending' ? 'El Super Admin revisará la solicitud. Si se aprueba, se coordinará el enlace de pago y la programación de la pauta.' : request.status === 'approved' ? 'La solicitud está aprobada. El equipo coordina contigo el pago y la programación de la pauta.' : request.status === 'changes_requested' ? 'Corrige el aviso según la respuesta del Super Admin y reenvíalo para revisión. Conservarás la misma solicitud.' : 'Consulta el motivo indicado por el Super Admin.'}{import.meta.env.DEV?' En esta prueba local no se envían enlaces ni se procesan pagos.':''}</p></div>
    </>}
    <div className="advertising-form-actions">{!signedIn && <button type="button" className="advertising-primary" onClick={onLogin}>Iniciar sesión</button>}{signedIn && error && <button type="button" className="advertising-secondary" onClick={onRetry}><RefreshCw size={16} />Volver a cargar resumen</button>}
      {signedIn && request?.status === 'changes_requested' && <button type="button" className="advertising-primary" onClick={() => onEdit(request)}><Pencil size={16} aria-hidden="true" />Editar y reenviar</button>}
      <button type="button" className="advertising-secondary" onClick={onHistory}>Ver mis solicitudes</button><button type="button" className="advertising-primary" onClick={onCreate}><Plus size={16} />Crear otro anuncio</button></div>
  </section>;
}
