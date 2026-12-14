import { commercialDate, creditLabel } from '../supabase/publicationCredits.js';
import { useEffect, useRef, useState } from 'react';
import { Clock3, Package, HandHeart, Gift } from 'lucide-react';
import { publicationStatus } from '../supabase/publicationCredits.js';
import { donationStatus } from '../supabase/donationApplications.js';
import { listenMarketSignals } from './marketSignals.js';
import './ProfileUsage.css';

const movementLabels = {
  reversion_recarga_wompi: 'Reversión de recarga', recarga_wompi: 'Recarga', recarga: 'Recarga', bonificacion_donacion: 'Bonificación por donación',
  creditos_bienvenida: 'Créditos de bienvenida',
  recompensa_referido: 'Recompensa por referido',
  reversion_referido: 'Reversión de recompensa por referido',
  desbloqueo_inventario: 'Desbloqueo de inventario',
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

export default function ProfileUsage({ client, userId, refreshKey, active, showMovements, movementPanelId, navigation, children }) {
  const [status, setStatus] = useState(null);
  const [failed, setFailed] = useState(false);
  const [movementRevision, setMovementRevision] = useState(0);
  const [movementRetry, setMovementRetry] = useState(0);
  const [movements, setMovements] = useState(null);
  const [movementError, setMovementError] = useState(null);
  const movementSnapshot = useRef(null);
  useEffect(() => {
    if (!active) return;
    let alive = true, busy = false, queued = false, timer;
    async function refresh() {
      if (busy) { queued = true; return; }
      busy = true;
      clearTimeout(timer);
      try {
        const [sales, donations] = await Promise.all([publicationStatus(client), donationStatus(client)]);
        if (!alive) return;
        setStatus({ sales, donations });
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
      if (signal.uid === userId && ['article', 'application', 'balance', 'reconnect'].includes(signal.kind)) {
        setMovementRevision(value => value + 1);
        refresh();
      }
    });
    window.addEventListener('focus', refresh);
    return () => { alive = false; clearTimeout(timer); stop(); window.removeEventListener('focus', refresh); movementSnapshot.current = null; };
  }, [active, client, userId, refreshKey]);

  const movementKey = JSON.stringify([userId, refreshKey, movementRevision, movementRetry]);
  useEffect(() => {
    if (!active || !showMovements || movementSnapshot.current === movementKey) return;
    const controller = new AbortController();
    client.rpc('my_commercial_credits').abortSignal(controller.signal).then(({ data, error }) => {
      if (controller.signal.aborted) return;
      if (error) setMovementError(movementKey);
      else {
        setMovementError(null);
        movementSnapshot.current = movementKey;
        setMovements(data.movements);
      }
    });
    return () => controller.abort();
  }, [active, showMovements, client, movementKey]);

  const sales = status?.sales, donations = status?.donations;
  return <>
  <section className="profile-usage is-expanded" aria-label="Beneficios y límites">
    <h3 className="credit-subtitle">Beneficios y límites</h3>
    {failed ? <p role="status">No pudimos actualizar tus créditos. Lo intentaremos de nuevo.</p>
      : !status ? <p role="status">Consultando tus créditos…</p> : <>
        <div className="profile-usage-columns">
          <div>
            <UsageBar label="Cupos gratuitos" used={sales.freeUsed ?? sales.freeLimit - sales.freeRemaining} limit={sales.freeLimit} icon={<Package size={15} strokeWidth={1.7} />} />
            <small>{sales.freeRemaining} {sales.freeRemaining === 1 ? 'publicación gratuita restante' : 'publicaciones gratuitas restantes'}</small>
            <small>{sales.paidPublications ?? 0} publicaciones con créditos · {sales.balance} créditos de saldo</small>
          </div>
          {Number.isInteger(sales.donationActive) && <div>
            <UsageBar label="Donaciones" used={sales.donationOccupied ?? sales.donationActive} limit={sales.donationLimit} icon={<Gift size={15} strokeWidth={1.7} />} />
            <small>{sales.donationRemaining === 0 ? 'Libera un cupo para donar otro artículo' : 'Donaciones · cupos gratuitos'}</small>
          </div>}
          <div>
            <UsageBar label="Postulaciones" used={donations.freeUsed} limit={donations.freeLimit} icon={<HandHeart size={15} strokeWidth={1.7} />} />
            {active && !donations.freeAvailable && donations.nextFreeAt
              ? <FreeRequestClock key={donations.nextFreeAt} deadline={donations.nextFreeAt} />
              : <small>Donaciones · últimas 24 h</small>}
          </div>
        </div>
        <details className="profile-usage-help">
          <summary>Cómo funcionan tus créditos</summary>
          <p>Las publicaciones adicionales cuestan {creditLabel(sales.publication_cost)}. Renovar una publicación pagada cuesta {creditLabel(sales.renewal_cost)}. Cada ciclo dura {sales.publication_days} días y destacar cuesta {creditLabel(sales.feature_cost)}.</p>
          <p>Cada ciclo gratuito incluye {sales.free_inventory_units ?? 1} unidad. Por {creditLabel(sales.inventory_unlock_cost ?? 1)} puedes desbloquear hasta {sales.units_limit ?? 5} unidades del mismo producto durante ese ciclo. Los ciclos pagados incluyen el inventario desbloqueado.</p>
          <p>Las publicaciones pausadas y las reservadas con una negociación abierta conservan su cupo. Cuando termina un ciclo gratuito, puedes reutilizar ese cupo para publicar o renovar.</p>
          <p>Publicar una donación es gratis. Puedes tener hasta {sales.donationLimit} donaciones activas. Al confirmar la entrega recibes {creditLabel(sales.donation_reward)}.</p>
          <p><strong>Postulaciones:</strong> tienes {donations.freeLimit} gratuitas en las últimas 24 horas. Cada cupo se recupera 24 horas después de utilizarlo. Cancelar o recibir un rechazo no recupera el cupo gratuito.</p>
          <p>{donations.pending} de {donations.maxPending} solicitudes pendientes.
            {donations.pending >= donations.maxPending ? ' Espera a resolver una antes de enviar otra.' : ' Una postulación adicional requiere 1 crédito.'}</p>
        </details>
      </>}
  </section>
  {navigation}
  <section id={movementPanelId} role="tabpanel" aria-labelledby={`${movementPanelId}-tab`} hidden={!showMovements}>
    {movementError === movementKey ? <div role="alert">
      No se pudo cargar el historial. <button type="button" className="min-h-11 font-semibold text-forest-green"
        onClick={() => setMovementRetry(value => value + 1)}>Reintentar</button>
    </div> : movementSnapshot.current !== movementKey ? <p role="status">Cargando movimientos…</p>
      : !movements?.length ? <p>Aún no tienes movimientos.</p>
        : <ul className="credit-movement-list">
          {movements.map((move, index) => <li key={`${move.created_at}-${index}`}>
            <div>
              <strong>{movementLabels[move.concepto] || move.concepto?.replaceAll('_', ' ') || 'Movimiento histórico'}</strong>
              <time dateTime={move.created_at}>{commercialDate(move.created_at)}</time>
              {move.referencia_id && <p className="credit-movement-reference">Referencia {move.referencia_id}</p>}
            </div>
            <span data-credit-direction={move.cantidad > 0 ? 'in' : move.cantidad < 0 ? 'out' : undefined}>
              {move.cantidad > 0 ? '+' : ''}{move.cantidad}
            </span>
          </li>)}
        </ul>}
  </section>
  {children}
  </>;
}
