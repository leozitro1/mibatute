import { commercialDate, creditLabel } from '../supabase/publicationCredits.js';
import { useEffect, useState } from 'react';
import { Clock3, Package, HandHeart, Gift } from 'lucide-react';
import { publicationStatus } from '../supabase/publicationCredits.js';
import { donationStatus } from '../supabase/donationApplications.js';
import { listenMarketSignals } from './marketSignals.js';
import './ProfileUsage.css';

const movementLabels = {
  reversion_recarga_wompi: 'Reversión de recarga', recarga_wompi: 'Recarga', recarga: 'Recarga', bonificacion_donacion: 'Bonificación por donación',
  renovacion_venta: 'Renovación de venta', publicacion_venta: 'Publicación de venta', destacado: 'Destacado',
};

function FreeRequestClock({ deadline }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const seconds = Math.max(0, Math.ceil((Date.parse(deadline) - now) / 1000));
  if (!Number.isFinite(seconds)) return null;
  const time = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map(value => String(value).padStart(2, '0')).join(':');
  return <p className="profile-usage-clock"><Clock3 size={12} aria-hidden="true" />
    {seconds > 0 ? <>Gratis en <strong role="timer" aria-live="off">{time}</strong></> : 'Actualizando…'}
  </p>;
}

function UsageBar({ label, used, limit, icon }) {
  return <>
    <div className="profile-usage-label"><h3><span className="profile-usage-icon" aria-hidden="true">{icon}</span>{label}</h3><strong aria-label={`${used} de ${limit}`}>{used}/{limit}</strong></div>
    <progress aria-label={label} value={Math.min(used, limit)} max={Math.max(limit,1)} />
  </>;
}

export default function ProfileUsage({ id, client, userId, refreshKey, expanded = false }) {
  const [status, setStatus] = useState(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true, busy = false, queued = false, timer;
    async function refresh() {
      if (busy) { queued = true; return; }
      busy = true;
      clearTimeout(timer);
      try {
        const [sales, donations, history] = await Promise.all([publicationStatus(client), donationStatus(client), client.rpc('my_commercial_credits')]);
        if (history.error) throw history.error;
        if (!alive) return;
        setStatus({ sales, donations, credits: history.data });
        setFailed(false);
        const deadlines = [!donations.freeAvailable && donations.nextFreeAt]
          .map(value => Date.parse(value)).filter(Number.isFinite);
        const deadline = Math.min(...deadlines);
        if (Number.isFinite(deadline)) {
          timer = setTimeout(refresh, deadline > Date.now() ? deadline - Date.now() + 250 : 60000);
        }
      } catch {
        if (alive) { setFailed(true); timer = setTimeout(refresh, 60000); }
      } finally {
        busy = false;
        if (alive && queued) { queued = false; refresh(); }
      }
    }
    refresh();
    const stop = listenMarketSignals(signal => {
      if (signal.uid === userId && ['article', 'application', 'balance', 'reconnect'].includes(signal.kind)) refresh();
    });
    window.addEventListener('focus', refresh);
    return () => { alive = false; clearTimeout(timer); stop(); window.removeEventListener('focus', refresh); };
  }, [client, userId, refreshKey]);

  const sales = status?.sales, donations = status?.donations, credits = status?.credits;
  return <section id={id} className={`profile-usage${expanded ? ' is-expanded' : ''}`} aria-label="Publicaciones gratuitas y créditos">
    {failed ? <p role="status">No pudimos actualizar tus créditos. Lo intentaremos de nuevo.</p>
      : !status ? <p role="status">Consultando tus créditos…</p> : <>
        <div className="profile-usage-columns">
          <div>
            <UsageBar label="Bienvenida" used={sales.freeLimit - sales.freeRemaining} limit={sales.freeLimit} icon={<Package size={15} strokeWidth={1.7} />} />
            <small>Te quedan {sales.freeRemaining} publicaciones gratuitas</small>
          </div>
          {Number.isInteger(sales.donationActive) && <div>
            <UsageBar label="Donaciones" used={sales.donationOccupied ?? sales.donationActive} limit={sales.donationLimit} icon={<Gift size={15} strokeWidth={1.7} />} />
            <small>{sales.donationRemaining === 0 ? 'Libera un cupo para donar otro artículo' : 'Donaciones · cupos gratuitos'}</small>
          </div>}
          <div>
            <UsageBar label="Postulaciones" used={donations.freeUsed} limit={donations.freeLimit} icon={<HandHeart size={15} strokeWidth={1.7} />} />
            {expanded && !donations.freeAvailable && donations.nextFreeAt
              ? <FreeRequestClock key={donations.nextFreeAt} deadline={donations.nextFreeAt} />
              : <small>Donaciones · últimas 24 h</small>}
          </div>
        </div>
        {expanded && <div className="mt-3 text-sm">
          <p>Comprados: <strong>{credits.purchased}</strong> · Ganados por donar: <strong>{credits.donationEarned}</strong> · Usados: <strong>{credits.spent}</strong></p>
          <details className="profile-usage-help">
            <summary>Historial de créditos</summary>
            {credits.movements.length === 0 ? <p>Aún no tienes movimientos.</p> : <ul className="max-h-64 overflow-y-auto">
              {credits.movements.map((move,index) => <li key={`${move.created_at}-${index}`}>
                {move.cantidad > 0 ? '+' : ''}{move.cantidad} · {movementLabels[move.concepto] || move.concepto?.replaceAll('_',' ') || 'Movimiento histórico'} · {commercialDate(move.created_at)}
              </li>)}
            </ul>}
          </details>
        </div>}
        <details className="profile-usage-help">
          <summary>Cómo funcionan tus créditos</summary>
          <p>Publica por {creditLabel(sales.publication_cost)} después de usar tus publicaciones de bienvenida. Renueva por {creditLabel(sales.renewal_cost)} durante {sales.publication_days} días o destaca hasta el vencimiento por {creditLabel(sales.feature_cost)}.</p>
          <p>Las publicaciones gratuitas de bienvenida se asignan una sola vez. Eliminar, pausar, vender o dejar vencer no las devuelve.</p>
          <p>Publicar una donación es gratis. Puedes tener hasta {sales.donationLimit} donaciones activas. Al confirmar la entrega recibes {creditLabel(sales.donation_reward)}.</p>
          <p><strong>Postulaciones:</strong> tienes {donations.freeLimit} gratuitas en las últimas 24 horas. Cada cupo se recupera 24 horas después de utilizarlo. Cancelar o recibir un rechazo no recupera el cupo gratuito.</p>
          <p>{donations.pending} de {donations.maxPending} solicitudes pendientes.
            {donations.pending >= donations.maxPending ? ' Espera a resolver una antes de enviar otra.' : ' Una postulación adicional requiere 1 crédito.'}</p>
        </details>
      </>}
  </section>;
}
