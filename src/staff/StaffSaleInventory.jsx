import { useEffect, useState } from 'react';
import { staffRpc } from './staffClient';

export default function StaffSaleInventory() {
  const [limit,setLimit] = useState('');
  const [articleId,setArticleId] = useState('');
  const [history,setHistory] = useState(null);
  const [message,setMessage] = useState('');
  useEffect(() => {
    let active = true;
    staffRpc('sale_inventory_limit').then(value => { if (active) setLimit(value); })
      .catch(error => { if (active) setMessage(error.message); });
    return () => { active = false; };
  }, []);
  async function save(event) {
    event.preventDefault();
    try {
      const value = await staffRpc('staff_set_sale_inventory_limit',{p_limit:Number(limit)});
      setMessage(`Máximo actualizado a ${value} para nuevas publicaciones y ciclos.`);
    } catch (error) { setMessage(error.message); }
  }
  async function read(event) {
    event.preventDefault();
    try {
      setHistory(await staffRpc('sale_inventory_history',{p_article:articleId.trim()}));
      setMessage('');
    } catch (error) { setMessage(error.message); }
  }
  return <section className="staff-locations" aria-label="Inventario de ventas">
    <h2>Inventario de ventas</h2>
    <form onSubmit={save}>
      <label>Máximo de unidades por ciclo
        <input type="number" min="1" max="100" required value={limit} onChange={event=>setLimit(event.target.value)} />
      </label>
      <button type="submit">Guardar límite</button>
    </form>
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
