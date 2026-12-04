import { commercialDate, creditLabel } from '../supabase/publicationCredits.js';
import { DAY_MS, publicationExpiresAt } from './articleLifetime.js';
import { notifyCreditBalance } from './creditBalance.js';
import { preferLatestArticle } from './articleState.js';
import { useEffect, useState } from 'react';
import { supabase } from '../supabase/supabaseClient';

const buttons = 'rounded-lg border border-gray-200 px-3 py-2 text-sm font-semibold text-forest-green disabled:opacity-50';
const labels = { initial:'Publicación inicial', legacy:'Inventario anterior', add:'Unidades agregadas', withdraw:'Retiro',
  external_sale:'Venta externa', reserve:'Reserva', cancel:'Cancelación', expire:'Reserva vencida', deliver:'Venta confirmada', renew:'Unidades nuevas', carry_in:'Unidades trasladadas al ciclo', carry_out:'Unidades trasladadas al siguiente ciclo' };

export default function SaleInventory({ article, onChange, onAcquireCredits }) {
  const [current, setCurrent] = useState(null);
  const [quantity, setQuantity] = useState(1);
  const [quota, setQuota] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [creditRequired, setCreditRequired] = useState(false);
  const [history, setHistory] = useState(null);
  const row = preferLatestArticle(article,current);
  const remaining = row.purchase_cycle_closed ? 0 : row.inventory_limit - row.inventory_added;
  const exhausted = row.inventory_available === 0 && row.inventory_reserved === 0;
  const deadline = publicationExpiresAt(row);
  const daysLeft = Math.max(0, Math.ceil((deadline - Date.now()) / DAY_MS));
  const expired = daysLeft === 0;
  const renewable = row.inventory_reserved === 0 && (expired || (exhausted && remaining === 0));
  const minimum = renewable ? Math.max(1, row.inventory_available) : 1;
  const selectedQuantity = Math.max(quantity, minimum);
  const limit = quota?.units_limit ?? 5;
  const mustWithdraw = expired && row.inventory_available > limit;
  useEffect(() => {
    let active = true;
    supabase.rpc('sale_publication_status').then(({data}) => { if (active && data) setQuota(data); });
    return () => { active = false; };
  }, []);
  async function move(action) {
    setBusy(true);
    setMessage('');
    try {
      let result;
      if (action === 'renew') {
        const params = { p_article:row.id, p_quantity:selectedQuantity, p_expected_cycle:row.inventory_cycle };
        const {data:offer,error} = await supabase.rpc('renew_sale_article', {...params,p_confirm:false});
        if (error) throw error;
        if (offer.code === 'CONFIRM_RENEWAL') {
          if (offer.cost > offer.quote.balance) {
            setCreditRequired(true);
            setMessage(`Necesitas ${creditLabel(offer.cost)} para renovar.`);
            return;
          }
          const charge = offer.cost ? `por ${creditLabel(offer.cost)}` : 'gratis con un cupo disponible';
          if (!window.confirm(`¿Renovar hasta el ${commercialDate(offer.expiresAt)} ${charge}? El nuevo ciclo tendrá ${selectedQuantity} unidades, incluidas ${offer.carried} trasladadas.`)) return;
          result = await supabase.rpc('renew_sale_article', {...params,p_confirm:true,p_max_cost:offer.cost});
        } else result = {data:offer};
      } else {
        result = await supabase.rpc('sale_inventory_manage', {
          p_article:row.id,p_action:action,p_quantity:quantity,
        });
      }
      if (result.error) throw result.error;
      if (result.data?.code === 'CONFIRM_RENEWAL') {
        setMessage('Cambió el costo de la renovación. Revisa y vuelve a confirmar.');
        return;
      }
      if (result.data?.code === 'FREE_SLOT_UNAVAILABLE') {
        setMessage('Para renovar gratis, libera primero un cupo de venta.');
        return;
      }
      if (result.data?.code === 'INSUFFICIENT_CREDITS') {
        setCreditRequired(true);
        setMessage('Necesitas recargar créditos para renovar.');
        return;
      }
      setCreditRequired(false);
      setHistory(null);
      setCurrent(result.data.article);
      if (action === 'renew') {
        if (Number.isInteger(result.data.balance)) notifyCreditBalance(row.owner_id,result.data.balance);
        const refreshed = await supabase.rpc('sale_publication_status');
        if (refreshed.data) setQuota(refreshed.data);
      }
      onChange?.(result.data.article);
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }
  async function readHistory() {
    const {data,error} = await supabase.rpc('sale_inventory_history',{p_article:row.id});
    if (error) setMessage(error.message);
    else setHistory(data);
  }
  return <section className="my-3 rounded-xl border border-gray-200 bg-white p-3" aria-label="Inventario">
    <h3 className="font-semibold">Inventario · {expired ? 'Vencida' : exhausted ? 'Agotada' : row.status === 'pausado' ? 'Pausada' : 'Vigente'}</h3>
    <p className="mt-1 text-sm">Publicada el {commercialDate(row.created_at)} · Vence el {commercialDate(deadline)} · {daysLeft} días restantes</p>
    <p className="mt-1 text-sm">
      {row.inventory_available} disponibles · {row.inventory_reserved} reservadas · {row.inventory_sold} vendidas · {row.inventory_withdrawn} retiradas
    </p>
    {quota && <p className="mt-1 text-sm">{quota.freeRemaining} cupos gratuitos disponibles · {quota.balance} créditos</p>}
    <p className="mt-1 text-sm">{row.inventory_added} de {row.inventory_limit} incorporadas · puedes agregar {remaining}</p>
    {remaining === 0 && !row.purchase_cycle_closed && <p className="mt-1 text-sm">Has utilizado las {row.inventory_limit} unidades permitidas para esta publicación.</p>}
    {renewable && <p className="mt-1 text-sm">Renueva la publicación para iniciar otro ciclo. {row.inventory_available > 0 && 'Las unidades disponibles se incluyen en el nuevo total.'}</p>}
    <div className="mt-3 flex flex-wrap items-end gap-2">
      <label className="text-sm">Cantidad
        <input type="number" min={mustWithdraw ? 1 : minimum} max={renewable && !mustWithdraw ? limit : row.inventory_limit} step="1" value={mustWithdraw ? quantity : selectedQuantity}
          onChange={event=>setQuantity(Number(event.target.value))} className="ml-2 w-16 rounded-lg border border-gray-300 p-2" />
      </label>
      {!expired && remaining > 0 && <button type="button" className={buttons} disabled={busy || quantity<1 || quantity>remaining} onClick={()=>move('add')}>Agregar</button>}
      {!expired && row.inventory_available > 0 && <>
        <button type="button" className={buttons} disabled={busy || quantity<1 || quantity>row.inventory_available} onClick={()=>move('external_sale')}>Registrar venta externa</button>
        <button type="button" className={buttons} disabled={busy || quantity<1 || quantity>row.inventory_available} onClick={()=>move('withdraw')}>Retirar unidades</button>
      </>}
      {mustWithdraw && <button type="button" className={buttons} disabled={busy || quantity<1 || quantity>row.inventory_available} onClick={()=>move('withdraw')}>Retirar unidades</button>}
      {renewable && <button type="button" className={buttons} disabled={busy || selectedQuantity>limit} onClick={()=>move('renew')}>Renovar publicación</button>}
      {mustWithdraw && <p className="text-sm">Retira unidades de forma explícita para ajustarte al nuevo límite de {limit}.</p>}
      {creditRequired && onAcquireCredits && <button type="button" className={buttons} onClick={onAcquireCredits}>Recargar créditos</button>}
      <button type="button" className={buttons} onClick={readHistory}>Ver historial</button>
    </div>
    <p className="mt-2 text-xs text-gray-600">Mercaremate nunca cobra comisiones por tus ventas.</p>
    {message && <p role="status" className="mt-2 text-sm">{message}</p>}
    {history && <div className="mt-3 max-h-48 overflow-y-auto text-sm">
      <p>Ciclos: {history.cycles.map(cycle=>`#${cycle.cycle} · ${cycle.unit_limit} unidades · ${creditLabel(cycle.credit_cost)}${cycle.expires_at ? ` · vence ${commercialDate(cycle.expires_at)}` : ''}`).join(' / ')}</p>
      <ul>{history.movements.map(movement=><li key={movement.id}>{labels[movement.kind] || movement.kind} · {movement.quantity} · {new Date(movement.created_at).toLocaleDateString('es-CO')}</li>)}</ul>
    </div>}
  </section>;
}
