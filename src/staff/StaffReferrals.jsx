import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { staffRpc } from './staffClient';

const fields = [
  ['invitationLimit', 'Máximo de registros premiados por cuenta'],
  ['reward', 'Créditos por referido válido'],
  ['creditLimit', 'Máximo acumulado de créditos'],
];
const stats = [
  ['generated', 'Enlaces generados'], ['pending', 'Registros pendientes'],
  ['completed', 'Registros premiados'], ['attributed', 'Registros atribuidos'],
  ['awarded', 'Créditos entregados'], ['reversed', 'Créditos revertidos'], ['participants', 'Usuarios participantes'],
  ['atLimit', 'Usuarios que alcanzaron el máximo'], ['conversion', 'Conversión de registros atribuidos'],
  ['blocked', 'Recompensas bloqueadas'],
];

export default function StaffReferrals() {
  const [config, setConfig] = useState(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  async function read() {
    setBusy(true);
    setMessage('');
    try { setConfig(await staffRpc('staff_referral_overview')); }
    catch (error) { setMessage(error.message); }
    finally { setBusy(false); }
  }

  async function save(event) {
    event.preventDefault();
    setBusy(true);
    setMessage('');
    try {
      await staffRpc('staff_set_referral_config', {
        p_enabled: config.enabled, p_invitations: Number(config.invitationLimit),
        p_reward: Number(config.reward), p_limit: Number(config.creditLimit),
      });
      setConfig(await staffRpc('staff_referral_overview'));
      setMessage('Configuración de referidos guardada.');
    } catch (error) { setMessage(error.message); }
    finally { setBusy(false); }
  }

  return <details className="staff-settings-disclosure" onToggle={event => {
    if (event.currentTarget.open && !config && !busy) void read();
  }}>
    <summary>Programa de referidos <ChevronDown size={16} aria-hidden="true" /></summary>
    {message && <p role="status" className="staff-settings-feedback">{message}</p>}
    {config ? <form className="staff-settings-stack" onSubmit={save}>
      <fieldset className="staff-settings-fields" disabled={busy}>
        <legend>Reglas del programa</legend>
        <label className="staff-settings-check"><input type="checkbox" checked={config.enabled} onChange={event => setConfig({ ...config, enabled: event.target.checked })} /> Programa activo</label>
        {fields.map(([key, label]) => <label key={key} className="staff-settings-number">{label}
          <input type="number" required min={1} max={key === 'reward' ? config.creditLimit : 100} value={config[key]}
            onChange={event => setConfig({ ...config, [key]: event.target.value })} />
        </label>)}
      </fieldset>
      <div className="staff-settings-actions">
        <button type="submit" className="staff-button staff-button-primary" disabled={busy}>Guardar referidos</button>
        <button type="button" className="staff-button" disabled={busy} onClick={read}>Actualizar estadísticas</button>
      </div>
      <dl className="staff-commercial-stats">
        {stats.map(([key, label]) => <div key={key}><dt>{label}</dt><dd>{config[key]}{key === 'conversion' ? '%' : ''}</dd></div>)}
      </dl>
    </form> : <button type="button" disabled={busy} className="staff-button" onClick={read}>
      {busy ? 'Consultando…' : 'Consultar referidos'}
    </button>}
  </details>;
}
