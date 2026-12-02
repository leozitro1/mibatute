import { useEffect, useState } from 'react';
import { supabase } from '../supabase/supabaseClient';

const buttons = 'rounded-lg border border-gray-200 px-3 py-2 text-sm font-semibold text-forest-green disabled:opacity-50';
const labels = { initial:'Publicación inicial', legacy:'Inventario anterior', add:'Unidades agregadas', withdraw:'Retiro',
  external_sale:'Venta externa', reserve:'Reserva', cancel:'Cancelación', expire:'Reserva vencida', deliver:'Venta confirmada', renew:'Nuevo ciclo' };

export default function SaleInventory({ article, onChange, onAcquireCredits }) {
  const [current, setCurrent] = useState(null);
  const [quantity, setQuantity] = useState(1);
  const [limit, setLimit] = useState(5);
  const [quota, setQuota] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [creditRequired, setCreditRequired] = useState(false);
  const [history, setHistory] = useState(null);
  const row = current || article;
  const remaining = row.inventory_limit - row.inventory_added;
  const exhausted = row.inventory_available === 0 && row.inventory_reserved === 0;
  const renewable = exhausted && remaining === 0;
  useEffect(() => {
    let active = true;
    supabase.rpc('sale_publication_status').then(({data}) => { if (active && data) setQuota(data); });
    supabase.rpc('sale_inventory_limit').then(({data}) => {
      if (active && Number.isInteger(data)) setLimit(data);
    });
    return () => { active = false; };
  }, []);
  async function move(action, useCredit = false) {
    setBusy(true);
    setMessage('');
    const {data,error} = await supabase.rpc('sale_inventory_manage', {
      p_article:row.id,p_action:action,p_quantity:quantity,p_use_credit:useCredit,
    });
    setBusy(false);
    if (error) { setMessage(error.message); return; }
    if (data?.code) {
      setCreditRequired(true);
      setMessage(data.code === 'INSUFFICIENT_CREDITS' || !data.quote?.balance
        ? 'No tienes cupos disponibles. Adquiere un cupo adicional para continuar vendiendo.'
        : 'No tienes cupos gratuitos disponibles. Puedes renovar con un crédito.');
      return;
    }
    setCreditRequired(false);
    setHistory(null);
    setCurrent(data.article);
    if (action === 'renew') {
      const refreshed = await supabase.rpc('sale_publication_status');
      if (refreshed.data) setQuota(refreshed.data);
    }
    onChange?.(data.article);
  }
  async function readHistory() {
    const {data,error} = await supabase.rpc('sale_inventory_history',{p_article:row.id});
    if (error) setMessage(error.message);
    else setHistory(data);
  }
  return <section className="my-3 rounded-xl border border-gray-200 bg-white p-3" aria-label="Inventario">
    <h3 className="font-semibold">Inventario {exhausted && '· Agotado'}</h3>
    <p className="mt-1 text-sm">
      {row.inventory_available} disponibles · {row.inventory_reserved} reservadas · {row.inventory_sold} vendidas · {row.inventory_withdrawn} retiradas
    </p>
    {quota && <p className="mt-1 text-sm">{quota.freeRemaining} cupos gratuitos disponibles · {quota.balance} créditos</p>}
    <p className="mt-1 text-sm">{row.inventory_added} de {row.inventory_limit} incorporadas · puedes agregar {remaining}</p>
    {remaining === 0 && <p className="mt-1 text-sm">Has utilizado las {row.inventory_limit} unidades permitidas para esta publicación.</p>}
    {renewable && <p className="mt-1 text-sm">Para vender más unidades, debes renovar tu publicación.</p>}
    <div className="mt-3 flex flex-wrap items-end gap-2">
      <label className="text-sm">Cantidad
        <input type="number" min="1" max={renewable ? limit : row.inventory_limit} step="1" value={quantity}
          onChange={event=>setQuantity(Number(event.target.value))} className="ml-2 w-16 rounded-lg border border-gray-300 p-2" />
      </label>
      {remaining > 0 && <button type="button" className={buttons} disabled={busy || quantity<1 || quantity>remaining} onClick={()=>move('add')}>Agregar</button>}
      {row.inventory_available > 0 && <>
        <button type="button" className={buttons} disabled={busy || quantity<1 || quantity>row.inventory_available} onClick={()=>move('external_sale')}>Registrar venta externa</button>
        <button type="button" className={buttons} disabled={busy || quantity<1 || quantity>row.inventory_available} onClick={()=>move('withdraw')}>Retirar unidades</button>
      </>}
      {renewable && <button type="button" className={buttons} disabled={busy || quantity<1 || quantity>limit} onClick={()=>move('renew')}>Renovar publicación</button>}
      {renewable && creditRequired && <>
        <button type="button" className={buttons} disabled={busy || quantity<1 || quantity>limit} onClick={()=>move('renew',true)}>Renovar con un crédito</button>
        {onAcquireCredits && <button type="button" className={buttons} onClick={onAcquireCredits}>Adquirir cupo adicional</button>}
      </>}
      <button type="button" className={buttons} onClick={readHistory}>Ver historial</button>
    </div>
    <p className="mt-2 text-xs text-gray-600">Mercaremate nunca cobra comisiones por tus ventas.</p>
    {message && <p role="status" className="mt-2 text-sm">{message}</p>}
    {history && <div className="mt-3 max-h-48 overflow-y-auto text-sm">
      <p>Ciclos: {history.cycles.map(cycle=>`#${cycle.cycle} · ${cycle.unit_limit} unidades · ${cycle.credit_cost} créditos`).join(' / ')}</p>
      <ul>{history.movements.map(movement=><li key={movement.id}>{labels[movement.kind] || movement.kind} · {movement.quantity} · {new Date(movement.created_at).toLocaleDateString('es-CO')}</li>)}</ul>
    </div>}
  </section>;
}
