import { useEffect, useId, useRef, useState } from 'react';
import { Star } from 'lucide-react';
import { supabase } from '../supabase/supabaseClient';
import ReputationDialog from './ReputationDialog';
import { completeScores, criteria, criterionDescriptions, operationLabel, ratingDate, ratingNumber, scoreMean } from './reputationModel';

function StarChoice({ label, value, onChange, disabled, description }) {
  const group = useId();
  return <fieldset className="reputation-criterion" disabled={disabled} aria-describedby={description ? group : undefined}>
    <legend>{label}</legend>
    {description && <p id={group}>{description}</p>}
    <div className="reputation-star-controls">
      {[1, 2, 3, 4, 5].map(score => <label key={score}>
        <input type="radio" name={group} value={score} checked={value === score}
          onChange={() => onChange(score)} aria-label={score === 1 ? '1 estrella' : `${score} estrellas`} />
        <Star size={22} fill={score <= value ? 'currentColor' : 'none'} aria-hidden="true" />
      </label>)}
    </div>
  </fieldset>;
}

export default function RatingExperience({ article, reservation, onClose, onSubmitted }) {
  const [context, setContext] = useState(null);
  const [scores, setScores] = useState([0, 0, 0, 0, 0]);
  const [stars, setStars] = useState(0);
  const [confirming, setConfirming] = useState(false);
  const [message, setMessage] = useState('');
  const [retry, setRetry] = useState(0);
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);

  useEffect(() => {
    const ctrl = new AbortController();
    supabase.rpc('reputation_rating_context', { p_article: article.id, p_reservation: reservation ?? null })
      .abortSignal(ctrl.signal).then(({ data, error }) => {
        if (ctrl.signal.aborted) return;
        if (error) setMessage('No pudimos verificar la operación.');
        else setContext(data);
      });
    return () => ctrl.abort();
  }, [article.id, reservation, retry]);

  const ready = context?.eligible && (context.advanced ? completeScores(scores) : stars > 0);
  const mean = scoreMean(scores);
  async function submit(event) {
    event.preventDefault();
    if (!ready || inFlight.current || sent) return;
    if (!confirming) { setConfirming(true); return; }
    inFlight.current = true;
    setBusy(true);
    setMessage('');
    try {
      const { data, error } = await supabase.rpc('submit_reputation', {
        p_article: article.id, p_reservation: context.reservation ?? null,
        p_scores: context.advanced ? scores : null, p_stars: context.advanced ? null : stars,
      });
      if (error) throw error;
      setSent(true);
      setMessage(data.hidden
        ? 'Tu calificación fue registrada. Será visible cuando ambas personas hayan calificado o finalice el plazo de evaluación.'
        : 'Tu calificación fue registrada.');
      onSubmitted?.();
    } catch (error) {
      setMessage(error.message || 'No pudimos registrar la calificación.');
      setConfirming(false);
    } finally {
      setBusy(false);
      inFlight.current = false;
    }
  }

  return <ReputationDialog title="¿Cómo fue tu experiencia?" onClose={() => { if (!busy) onClose(); }}>
    <div className="reputation-product">
      {article.image && <img src={article.image} alt="" width="56" height="56" />}
      <div>
        <strong>{article.title}</strong>
        {context?.name && <p>{context.name} · {operationLabel(context.role)}</p>}
      </div>
    </div>
    {!context && !message && <p role="status">Consultando operación…</p>}
    {message && <p role="status">{message}</p>}
    {!context && message && <button type="button" className="member-data-button" onClick={() => { setMessage(''); setRetry(n => n + 1); }}>Reintentar</button>}
    {context?.deadline && !sent && <p className="reputation-muted">Plazo hasta el {ratingDate(context.deadline)} (hora de Bogotá).</p>}
    {context?.submitted && <>
      <p>Ya enviaste tu calificación. Promedio: {ratingNumber(context.score)} de 5.</p>
      {context.scores && <dl className="reputation-breakdown">
        {criteria.map(([key, name], i) => <div key={key}><dt>{name}</dt><dd>{ratingNumber(context.scores[i])}</dd></div>)}
      </dl>}
    </>}
    {context && !context.eligible && !context.submitted && <p>{context.deadline ? 'El plazo de evaluación terminó.' : 'Esta operación todavía no permite una calificación.'}</p>}
    {context?.eligible && !sent && <form className="reputation-form" onSubmit={submit}>
      {context.advanced ? <>
        {criteria.map(([key, label], i) => <StarChoice key={key} label={label} description={criterionDescriptions(context.role)[i]}
          value={scores[i]} disabled={busy || confirming} onChange={value => setScores(previous => previous.map((score, index) => index === i ? value : score))} />)}
        <p aria-live="polite">{scores.filter(Boolean).length} de 5 criterios completados{mean === null ? '' : ` · Promedio ${ratingNumber(mean)} de 5`}</p>
      </> : <StarChoice label="Calificación general" value={stars} onChange={setStars} disabled={busy || confirming} />}
      {confirming && <p role="alert">La calificación quedará guardada y no podrás modificarla.</p>}
      <div className="member-form-actions">
        {confirming && <button type="button" className="member-data-button" disabled={busy} onClick={() => setConfirming(false)}>Volver</button>}
        <button type="submit" className="member-data-button member-data-primary" disabled={!ready || busy}>
          {busy ? 'Enviando…' : confirming ? 'Confirmar calificación' : 'Enviar calificación'}
        </button>
      </div>
    </form>}
    {sent && <button type="button" className="member-data-button" onClick={onClose}>Listo</button>}
  </ReputationDialog>;
}
