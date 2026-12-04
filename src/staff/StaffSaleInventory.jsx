import { useEffect, useState } from 'react';
import { staffRpc } from './staffClient';

const fields = [
  ['unit_price_cop','Precio individual (COP)',1,10000000],
  ['welcome_allowance','Cupos gratuitos permanentes',0,100],
  ['welcome_credit_amount','Créditos de bienvenida para cuentas nuevas',0,100],
  ['publication_days','Vigencia de venta (días)',1,365],
  ['publication_cost','Costo de publicación (créditos)',1,100],
  ['renewal_cost','Costo de renovación (créditos)',1,100],
  ['feature_cost','Costo de destacado (créditos)',1,100],
  ['units_limit','Unidades por ciclo',1,5],
  ['free_inventory_units','Unidades incluidas en un ciclo gratuito',1,5],
  ['inventory_unlock_cost','Desbloqueo de inventario (créditos)',1,100],
  ['donation_limit','Donaciones activas',1,100],
  ['donation_reward','Bonificación por entrega (créditos)',1,100],
];

export default function StaffSaleInventory() {
  const [config,setConfig] = useState(null);
  const [reviews,setReviews] = useState(null);
  const [articleId,setArticleId] = useState('');
  const [history,setHistory] = useState(null);
  const [message,setMessage] = useState('');
  useEffect(() => {
    let active = true;
    staffRpc('market_commercial_config').then(value => { if (active) setConfig(value); })
      .catch(error => { if (active) setMessage(error.message); });
    return () => { active = false; };
  }, []);
  async function save(event) {
    event.preventDefault();
    try {
      const next = Object.fromEntries(fields.map(([key]) => [key,Number(config[key])]));
      setConfig(await staffRpc('staff_set_commercial_config',{p_config:next}));
      setMessage('Configuración guardada para nuevas operaciones.');
    } catch (error) { setMessage(error.message); }
  }
  async function read(event) {
    event.preventDefault();
    try {
      setHistory(await staffRpc('sale_inventory_history',{p_article:articleId.trim()}));
      setMessage('');
    } catch (error) { setMessage(error.message); }
  }
  async function readReviews() {
    try {
      setReviews(await staffRpc('staff_donation_reward_reviews'));
    } catch (error) { setMessage(error.message); }
  }
  return <section className="staff-locations" aria-label="Configuración comercial">
    <h2>Configuración comercial</h2>
    {config && <form onSubmit={save}>
      {fields.map(([key,label,min,max]) => <label key={key}>{label}
        <input type="number" min={min} max={max} required value={config[key]}
          onChange={event=>setConfig({...config,[key]:event.target.value})} />
      </label>)}
      <button type="submit">Guardar configuración</button>
    </form>}
    <button type="button" onClick={readReviews}>Revisar bonificaciones de donaciones</button>
    {reviews && (reviews.length ? <ul>{reviews.map(row => <li key={row.article_id}>
      {row.review_reason} · {new Date(row.created_at).toLocaleDateString('es-CO')} · Aviso {row.article_id}
      <br />Donante {row.donor_id} · Beneficiario {row.recipient_id}
    </li>)}</ul> : <p>Sin bonificaciones marcadas para revisión.</p>)}
    <form onSubmit={read}>
      <label>ID de publicación<input required value={articleId} onChange={event=>setArticleId(event.target.value)} /></label>
      <button type="submit">Consultar ciclos y movimientos</button>
    </form>
    {message && <p role="status">{message}</p>}
    {history && <div>
      <h3>Ciclos y renovaciones</h3>
      <ul>{history.cycles.map(cycle=><li key={cycle.cycle}>Ciclo {cycle.cycle} · {cycle.unit_limit} unidades · {cycle.credit_cost} créditos</li>)}</ul>
      <h3>Movimientos</h3>
      <ul>{history.movements.map(row=><li key={row.id}>{row.kind} · {row.quantity} · {new Date(row.created_at).toLocaleString('es-CO')}</li>)}</ul>
    </div>}
  </section>;
}
