import { useState } from 'react';
import { staffRpc } from './staffClient';
import { criteria, ratingDate, ratingNumber, ratingRoles } from '../components/reputationModel';

export default function StaffReputationReview({ articleId }) {
  const [rows, setRows] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [selected, setSelected] = useState(null);
  const [reason, setReason] = useState('');
  async function load() {
    setBusy(true);
    setMessage('');
    try { setRows(await staffRpc('staff_reputation_review', {p_article:articleId})); }
    catch (error) { setMessage(error.message); }
    finally { setBusy(false); }
  }
  async function moderate(event) {
    event.preventDefault();
    setBusy(true);
    setMessage('');
    try {
      await staffRpc('staff_reputation_moderate', { p_rating:selected.id,
        p_invalidate:!selected.invalidated_at,p_reason:reason.trim() });
      setRows(await staffRpc('staff_reputation_review',{p_article:articleId}));
      setSelected(null);
      setReason('');
      setMessage('Decisión registrada en auditoría.');
    } catch (error) { setMessage(error.message); }
    finally { setBusy(false); }
  }
  return <details className="staff-settings-disclosure">
    <summary>Revisar calificaciones de la publicación</summary>
    <p>La consulta y la moderación requieren autenticador reciente.</p>
    <button type="button" className="staff-button" disabled={busy} onClick={load}>Consultar calificaciones</button>
    {rows?.length===0 && <p>La publicación todavía no tiene evaluaciones.</p>}
    {rows?.length>0 && <ul className="staff-settings-rows">{rows.map(row=><li key={row.id}>
      <details>
        <summary>{ratingNumber(row.overall)} de 5 · {ratingRoles[row.reviewed_role] ?? 'Rol sin confirmar'} · {ratingDate(row.created_at)}{row.invalidated_at && ' · Invalidada'}</summary>
        {row.sale_reservation_id && <p>Operación {row.sale_reservation_id}</p>}
        {row.categories[0] !== null && <dl>{criteria.map(([id,label],index)=><div key={id}><dt>{label}</dt><dd>{row.categories[index]}</dd></div>)}</dl>}
        {row.history.length>0 && <ul>{row.history.map(event=><li key={event.at}>
          {event.action==='reputation.invalidate' ? 'Invalidación' : 'Restauración'} · {ratingDate(event.at)} · {event.reason} · Responsable {event.actor}
        </li>)}</ul>}
        <button type="button" className="staff-button" disabled={busy} onClick={()=>{setSelected(row);setReason('');}}>
          {row.invalidated_at ? 'Restaurar' : 'Invalidar'}
        </button>
      </details>
    </li>)}</ul>}
    {selected && <form onSubmit={moderate}>
      <label>Motivo de {selected.invalidated_at ? 'restauración' : 'invalidación'}
        <textarea minLength={10} maxLength={500} required value={reason} onChange={event=>setReason(event.target.value)} />
      </label>
      <button type="submit" className="staff-button" disabled={busy || reason.trim().length<10}>Registrar decisión</button>
      <button type="button" className="staff-button" disabled={busy} onClick={()=>setSelected(null)}>Cancelar</button>
    </form>}
    {message && <p role="status">{message}</p>}
  </details>;
}
