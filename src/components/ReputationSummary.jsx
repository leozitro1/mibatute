import { useEffect, useState } from 'react';
import { Award, ChevronDown, Star } from 'lucide-react';
import { supabase } from '../supabase/supabaseClient';
import ReputationDialog from './ReputationDialog';
import { criteria, publicRatingRoles, ratingNumber } from './reputationModel';

const countFormat = new Intl.NumberFormat('es-CO');
const salesLabel = sales => sales === 1 ? '1 venta' : `${countFormat.format(sales)} ventas`;
const ratingsLabel = count => count === 1 ? '1 calificación' : `${countFormat.format(count)} calificaciones`;

function CriterionStars({ score }) {
  return <span className="reputation-criterion-stars" aria-hidden="true">
    {[0, 1, 2, 3, 4].map(index => {
      const fill = Math.min(1, Math.max(0, score - index));
      return <span key={index}>
        <Star size={15} />
        {fill > 0 && <Star className="reputation-criterion-star-fill" size={15} fill="currentColor"
          style={{ clipPath: `inset(0 ${(1 - fill) * 100}% 0 0)` }} />}
      </span>;
    })}
  </span>;
}

export function ReputationDetail({ userId, onSummary, refreshKey, identity, sellerName, sales }) {
  const [data, setData] = useState(null);
  const [role, setRole] = useState('general');
  const [error, setError] = useState(false);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    supabase.rpc('reputation_detail', { p_user: userId }).abortSignal(controller.signal).then(result => {
      if (controller.signal.aborted) return;
      if (result.error) setError(true);
      else {
        setData(result.data);
        setError(false);
        onSummary?.({ userId, value: { promedio: result.data.general.score, total: result.data.general.total } });
      }
    });
    return () => controller.abort();
  }, [userId, revision, onSummary, refreshKey]);
  const sellerCatalog = Boolean(sellerName);
  const showStars = Boolean(identity) || sellerCatalog;
  const activeRole = (sellerCatalog || data?.[role]) ? role : 'general';
  const current = data?.[activeRole];
  const count = current?.total || 0;
  const countLabel = ratingsLabel(count);
  return <>
    {identity && <header className="reputation-profile-header">
      <div className="reputation-profile-identity">
        <img src={identity.photo} alt="" width="60" height="60" onError={identity.onPhotoError} />
        <h3>{identity.name}</h3>
      </div>
      {current && <div className="reputation-profile-rating" aria-live="polite">
        {count ? <>
          <strong>
            <Star size={23} fill="currentColor" aria-hidden="true" />
            {ratingNumber(current.score)} <span>de 5</span>
          </strong>
          <span>{countLabel}</span>
        </> : <span>Sin calificaciones</span>}
      </div>}
    </header>}
    {error ? <p role="status">No pudimos cargar el desglose. <button type="button" className="reputation-role-button"
      onClick={() => { setError(false); setRevision(n => n + 1); }}>Reintentar</button></p>
      : !data ? <p role="status">Consultando calificaciones…</p> : <>
        <div className="reputation-roles" aria-label="Reputación por rol" role="group">
          {Object.entries(publicRatingRoles).filter(([key]) => sellerCatalog || data[key]).map(([key, label]) => <button key={key}
            type="button" className="reputation-role-button" aria-pressed={activeRole === key} onClick={() => setRole(key)}>{label}</button>)}
        </div>
        {!identity && <div className="reputation-score-strip" aria-live="polite">
          {sellerCatalog && activeRole === 'general' && sales != null && <strong>{salesLabel(sales)}</strong>}
          {count > 0 && <strong><Star size={18} fill="currentColor" aria-hidden="true" /> {ratingNumber(current.score)} de 5</strong>}
          <span>{count || sellerCatalog && activeRole === 'general' ? countLabel
            : activeRole === 'general' ? 'Sin calificaciones' : `Sin calificaciones ${publicRatingRoles[activeRole].toLowerCase()}`}</span>
        </div>}
        {count > 0 && (current.multidimensional ? <>
          {current.multidimensional !== current.total && <p className="reputation-muted">El desglose se basa en {current.multidimensional} de {current.total} calificaciones.</p>}
          <dl className={showStars ? "reputation-breakdown reputation-breakdown-stars" : "reputation-breakdown"}>
            {criteria.map(([id, name]) => {
              const score = current.categories[id];
              const best = current.best.includes(id) && <small className="reputation-best-label">Mejor aspecto</small>;
              return <div key={id} data-best={Boolean(best)}>
                <dt>
                  <span>{name}</span>
                  {showStars ? <CriterionStars score={score} /> : best}
                </dt>
                <dd>
                  {!showStars && <progress aria-label={name} value={score} max="5" />}
                  <span>{ratingNumber(score)}</span>
                  {showStars && best}
                </dd>
              </div>;
            })}
          </dl>
          {current.badges.length > 0 && <ul className="reputation-badges" aria-label="Distintivos de reputación">
            {current.badges.map(id => <li key={id}><Award size={16} aria-hidden="true" /> {criteria.find(item => item[0] === id)?.[2]}</li>)}
          </ul>}
        </> : <p className="reputation-muted">Todavía no hay suficientes evaluaciones por categoría para mostrar el desglose.</p>)}
      </>}
  </>;
}

export default function ReputationSummary({ userId, reputation, sellerName, sales }) {
  const [open, setOpen] = useState(false);
  const [updated, setUpdated] = useState(null);
  const summary = updated?.userId === userId ? updated.value : reputation;
  const total = Number(summary?.total) || 0;
  const score = total > 0 ? ratingNumber(summary.promedio) : null;
  const text = sellerName
    ? [score, sales != null && `(${salesLabel(sales)})`, summary && `(${ratingsLabel(total)})`].filter(Boolean).join(' ') || 'Ver reputación'
    : score ? `${score} (${ratingsLabel(total)})` : 'Sin calificaciones';
  return <>
    {userId ? <button type="button" className="reputation-summary" aria-haspopup="dialog" onClick={() => setOpen(true)}>
      <Star size={15} fill={total ? 'currentColor' : 'none'} aria-hidden="true" /><span>{text}</span><ChevronDown size={14} aria-hidden="true" />
    </button> : <span>{text}</span>}
    {open && <ReputationDialog title={sellerName ? `Reputación de ${sellerName}` : "Detalle de reputación"} onClose={() => setOpen(false)}>
      <ReputationDetail key={userId} userId={userId} onSummary={setUpdated} sellerName={sellerName} sales={sales} />
    </ReputationDialog>}
  </>;
}
