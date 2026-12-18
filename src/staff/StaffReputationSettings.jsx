import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { staffRpc } from './staffClient';

const switches = [
  ['advanced', 'Activar para operaciones futuras'],
  ['bilateral', 'Publicación bilateral'],
  ['badges', 'Distintivos positivos'],
];
const limits = [
  ['days', 'Plazo en días', 1, 90, 1],
  ['badge_min_count', 'Evaluaciones mínimas para distintivos', 5, 100, 1],
  ['badge_min_score', 'Promedio mínimo para distintivos', 1, 5, 'any'],
  ['badge_max', 'Máximo de distintivos', 1, 2, 1],
];

export default function StaffReputationSettings() {
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  async function read() {
    setBusy(true);
    setMessage('');
    try { setData(await staffRpc('staff_reputation_settings')); }
    catch (error) { setMessage(error.message); }
    finally { setBusy(false); }
  }
  async function save(event) {
    event.preventDefault();
    setBusy(true);
    setMessage('');
    try {
      const settings = Object.fromEntries([
        ...switches.map(([key]) => [key,data[key]]),
        ...limits.map(([key]) => [key, Number(data[key])]),
      ]);
      setData(await staffRpc('staff_reputation_settings',{ p_settings: settings }));
      setMessage('Configuración guardada. El plazo y la publicación se aplican a operaciones futuras.');
    } catch (error) { setMessage(error.message); }
    finally { setBusy(false); }
  }
  return <details className="staff-settings-disclosure">
    <summary>Reputación y calificaciones <ChevronDown size={16} aria-hidden="true" /></summary>
    {data ? <form className="staff-settings-stack" onSubmit={save}>
      <fieldset className="staff-settings-fields" disabled={busy}>
        <legend>Reglas de reputación</legend>
        {switches.map(([key,label]) => <label key={key} className="staff-settings-check">
          <input type="checkbox" checked={data[key]} onChange={event=>setData({ ...data,[key]:event.target.checked })} /> {label}
        </label>)}
        {limits.map(([key,label,min,max,step]) => <label key={key} className="staff-settings-number">{label}
          <input required type="number" min={min} max={max} step={step} value={data[key]}
            onChange={event=>setData({ ...data,[key]:event.target.value })} />
        </label>)}
      </fieldset>
      <p className="staff-settings-subtle">Guardarlo requiere una verificación reciente con el autenticador.</p>
      <div className="staff-settings-actions"><button type="submit" className="staff-button staff-button-primary" disabled={busy}>Guardar reputación</button></div>
    </form> : <button type="button" className="staff-button" onClick={read} disabled={busy}>
      {busy ? 'Consultando…' : 'Consultar reglas de reputación'}
    </button>}
    {message && <p role="status">{message}</p>}
  </details>;
}
