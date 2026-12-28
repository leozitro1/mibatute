import StaffOffers from './StaffOffers.jsx';
import StaffReputationSettings from './StaffReputationSettings.jsx';
import { useEffect, useState } from 'react';
import { ChevronDown, SlidersHorizontal } from 'lucide-react';
import { staffRpc } from './staffClient';
import StaffPublicationPicker from './StaffPublicationPicker.jsx';
import StaffSettingsPanel from './StaffSettingsPanel.jsx';
import StaffReferrals from './StaffReferrals.jsx';

const groups = [
 ['Créditos y publicaciones', [
  ['unit_price_cop','Precio individual (COP)',1,10000000],
  ['welcome_allowance','Cupos gratuitos permanentes',0,100],
  ['welcome_credit_amount','Créditos de bienvenida para cuentas nuevas',0,100],
  ['publication_days','Vigencia de venta (días)',1,365],
  ['publication_cost','Costo de publicación (créditos)',1,100],
  ['renewal_cost','Costo de renovación (créditos)',1,100],
  ['feature_cost','Costo de destacado (créditos)',1,100],
 ]],
 ['Inventario de venta', [
  ['units_limit','Unidades por ciclo',1,5],
  ['free_inventory_units','Unidades incluidas en un ciclo gratuito',1,5],
  ['inventory_unlock_cost','Desbloqueo de inventario (créditos)',1,100],
 ]],
 ['Donaciones', [
  ['donation_limit','Donaciones activas',1,100],
  ['donation_reward','Bonificación por entrega (créditos)',1,100],
 ]],
];
const fields = groups.flatMap(([, group]) => group);
const movementLabels = { legacy:'Inventario anterior', initial:'Inventario inicial', add:'Unidades agregadas', withdraw:'Unidades retiradas',
  remove:'Unidades retiradas', renew:'Renovación', reserve:'Reserva', cancel:'Cancelación', deliver:'Entrega', external:'Venta externa',
  external_sale:'Venta externa', unlock:'Inventario desbloqueado', accept:'Solicitud aceptada' };
const dateFormat = new Intl.DateTimeFormat('es-CO', { dateStyle:'medium', timeStyle:'short', timeZone:'America/Bogota' });

export default function StaffSaleInventory() {
  const [config,setConfig] = useState(null);
  const [reviews,setReviews] = useState(null);
  const [article,setArticle] = useState(null);
  const [history,setHistory] = useState(null);
  const [message,setMessage] = useState('');
  const [busy,setBusy] = useState('');
  useEffect(() => {
    let active = true;
    staffRpc('market_commercial_config').then(value => { if (active) setConfig(value); })
      .catch(error => { if (active) setMessage(error.message); });
    return () => { active = false; };
  }, []);
  async function save(event) {
    event.preventDefault();
    setBusy('config');setMessage('');
    try {
      const next = Object.fromEntries(fields.map(([key]) => [key,Number(config[key])]));
      setConfig(await staffRpc('staff_set_commercial_config',{p_config:next}));
      setMessage('Configuración guardada para nuevas operaciones.');
    } catch (error) { setMessage(error.message); }
    finally { setBusy(''); }
  }
  async function readHistory() {
    if (!article) return;
    setBusy('history');setMessage('');setHistory(null);
    try {
      setHistory(await staffRpc('sale_inventory_history',{p_article:article.id}));
    } catch (error) { setMessage(error.message); }
    finally { setBusy(''); }
  }
  async function readReviews() {
    setBusy('reviews');setMessage('');
    try {
      setReviews(await staffRpc('staff_donation_reward_reviews'));
    } catch (error) { setMessage(error.message); }
    finally { setBusy(''); }
  }
  return <StaffSettingsPanel title="Configuración comercial" icon={SlidersHorizontal}>
    <StaffOffers/>
    {!config && !message && <p role="status">Cargando configuración…</p>}
    {config && <form onSubmit={save} className="staff-settings-stack staff-commercial-form">
      {groups.map(([title, group]) => <fieldset key={title} className="staff-settings-fields" disabled={busy === 'config'}>
        <legend>{title}</legend>
        {group.map(([key,label,min,max]) => <label className="staff-settings-number" key={key}>{label}
        <input type="number" min={min} max={max} required value={config[key]}
          onChange={event=>setConfig({...config,[key]:event.target.value})} />
        </label>)}
      </fieldset>)}
      <div className="staff-settings-actions staff-commercial-save"><button className="staff-button staff-button-primary" type="submit" disabled={!!busy}>{busy === 'config' ? 'Guardando…' : 'Guardar configuración'}</button></div>
    </form>}
    <div className="staff-commercial-tools">
    <StaffReferrals />
    <StaffReputationSettings />
    <details className="staff-settings-disclosure">
      <summary>Historial de inventario <ChevronDown size={16} aria-hidden="true" /></summary>
      <div className="staff-settings-stack">
        <StaffPublicationPicker selected={article} mode="venta" disabled={busy === 'history'} onSelect={row=>{setArticle(row);setHistory(null);}} />
        <div className="staff-settings-actions"><button className="staff-button" type="button" disabled={!article || !!busy} onClick={readHistory}>
          {busy === 'history' ? 'Consultando…' : 'Consultar historial'}
        </button></div>
        {history && (history.cycles.length || history.movements.length ? <>
          <h3>Ciclos y renovaciones</h3>
          <ul className="staff-settings-rows">{history.cycles.map(cycle=><li key={cycle.cycle}>
            <strong>Ciclo {cycle.cycle}</strong> · {cycle.unit_limit} unidades · {cycle.credit_cost} créditos
          </li>)}</ul>
          <h3>Movimientos</h3>
          <ul className="staff-settings-rows">{history.movements.map(row=><li key={row.id}>
            <strong>{movementLabels[row.kind] || row.kind.replaceAll('_',' ')}</strong> · {row.quantity} unidades · {dateFormat.format(new Date(row.created_at))}
          </li>)}</ul>
        </> : <p role="status">Esta publicación no tiene movimientos de inventario.</p>)}
      </div>
    </details>
    <details className="staff-settings-disclosure">
      <summary>Bonificaciones de donaciones <ChevronDown size={16} aria-hidden="true" /></summary>
      <button className="staff-button" type="button" disabled={!!busy} onClick={readReviews}>{busy === 'reviews' ? 'Consultando…' : 'Consultar bonificaciones por revisar'}</button>
      {reviews && (reviews.length ? <ul className="staff-settings-rows">{reviews.map(row => <li key={row.article_id}>
        <details className="staff-settings-record">
          <summary><strong>{row.review_reason}</strong><time dateTime={row.created_at}>{dateFormat.format(new Date(row.created_at))}</time><ChevronDown size={14} aria-hidden="true" /></summary>
          <dl><dt>Publicación</dt><dd>{row.article_id}</dd><dt>Donante</dt><dd>{row.donor_id}</dd><dt>Beneficiario</dt><dd>{row.recipient_id}</dd></dl>
        </details>
      </li>)}</ul> : <p className="mt-2" role="status">Sin bonificaciones marcadas para revisión.</p>)}
    </details>
    </div>
    {message && <p role="status" className="staff-settings-feedback">{message}</p>}
  </StaffSettingsPanel>;
}
