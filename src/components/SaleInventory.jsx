import InventoryUnlockConfirmation from './InventoryUnlockConfirmation.jsx';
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
  const [unlock, setUnlock] = useState(null);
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
  const canUnlock = row.inventory_unlocked === false && !expired && !renewable && !row.purchase_cycle_closed;
  const addLimit = canUnlock ? limit - row.inventory_added : remaining;
  useEffect(() => {
    let active = true;
    supabase.rpc('sale_publication_status').then(({data}) => { if (active && data) setQuota(data); });
    return () => { active = false; };
  }, []);
  async function applyResult(result, updateBalance) {
    if (result.error) throw result.error;
    const data = result.data;
    if (data?.code === 'CONFIRM_RENEWAL' || data?.code === 'CONFIRM_INVENTORY_UNLOCK') {
      setMessage('Cambió el costo. Revisa la operación y vuelve a confirmar.');
      return;
    }
    if (data?.code === 'INVENTORY_CYCLE_CHANGED') {
      setCurrent(data.article);
      setMessage('El ciclo cambió. Revisa el inventario antes de continuar.');
      return;
    }
    if (data?.code === 'FREE_SLOT_UNAVAILABLE' || data?.code === 'INSUFFICIENT_CREDITS') {
      setCreditRequired(data.code === 'INSUFFICIENT_CREDITS');
      setMessage(data.code === 'FREE_SLOT_UNAVAILABLE'
        ? 'Para renovar gratis, libera primero un cupo de venta.'
        : 'No tienes créditos suficientes para esta operación.');
      return;
    }
    setCreditRequired(false);
    setHistory(null);
    setCurrent(data.article);
    onChange?.(data.article);
    if (updateBalance) {
      if (Number.isInteger(data.balance)) notifyCreditBalance(row.owner_id,data.balance);
      const refreshed = await supabase.rpc('sale_publication_status');
      if (refreshed.data) setQuota(refreshed.data);
    }
  }
  async function move(action, amount = quantity) {
    setBusy(true);
    setMessage('');
    try {
      if (action === 'renew') {
        const params = {p_article:row.id,p_quantity:selectedQuantity,p_expected_cycle:row.inventory_cycle};
        const {data:offer,error} = await supabase.rpc('renew_sale_article',{...params,p_confirm:false});
        if (error) throw error;
        if (offer.code === 'CONFIRM_INVENTORY_UNLOCK') {
          setUnlock({offer,renew:true,params});
          return;
        }
        if (offer.code !== 'CONFIRM_RENEWAL') {
          await applyResult({data:offer},true);
          return;
        }
        if (offer.cost > offer.quote.balance) {
          setCreditRequired(true);
          setMessage(`Necesitas ${creditLabel(offer.cost)} para renovar.`);
          return;
        }
        const charge = offer.cost ? `por ${creditLabel(offer.cost)}` : 'gratis con un cupo disponible';
        if (!window.confirm(`¿Renovar hasta el ${commercialDate(offer.expiresAt)} ${charge}? El nuevo ciclo tendrá ${selectedQuantity} unidades, incluidas ${offer.carried} trasladadas.`)) return;
        await applyResult(await supabase.rpc('renew_sale_article',{...params,p_confirm:true,p_max_cost:offer.cost}),true);
        return;
      }
      if (action === 'add' && canUnlock && quantity>remaining) {
        const params = {p_article:row.id,p_action:'unlock',p_quantity:quantity,p_expected_cycle:row.inventory_cycle};
        const {data:offer,error} = await supabase.rpc('sale_inventory_manage',{...params,p_use_credit:false,p_max_cost:null});
        if (error) throw error;
        if (offer.code === 'CONFIRM_INVENTORY_UNLOCK') setUnlock({offer,renew:false,params});
        else await applyResult({data:offer},true);
        return;
      }
      await applyResult(await supabase.rpc('sale_inventory_manage',{p_article:row.id,p_action:action,p_quantity:amount}),false);
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }
  async function confirmUnlock() {
    if (!unlock || busy) return;
    setBusy(true);
    setMessage('');
    const {offer,renew,params} = unlock;
    try {
      const result = renew
        ? await supabase.rpc('renew_sale_article',{...params,p_confirm:true,p_max_cost:offer.cost,p_unlock:true})
        : await supabase.rpc('sale_inventory_manage',{...params,p_use_credit:true,p_max_cost:offer.cost});
      await applyResult(result,true);
    } catch (error) {
      setMessage(error.message);
    } finally {
      setUnlock(null);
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
    <p className="mt-1 text-sm">{row.inventory_unlocked === false ? 'Inventario gratuito' : 'Inventario desbloqueado'} · {row.inventory_limit} unidad(es) por ciclo</p>
    <p className="mt-1 text-sm">{row.inventory_added} de {row.inventory_limit} incorporadas · puedes agregar {remaining}</p>
    {remaining === 0 && !row.purchase_cycle_closed && <p className="mt-1 text-sm">Has utilizado las {row.inventory_limit} unidades permitidas para esta publicación.</p>}
    {renewable && <p className="mt-1 text-sm">Renueva la publicación para iniciar otro ciclo. {row.inventory_available > 0 && 'Las unidades disponibles se incluyen en el nuevo total.'}</p>}
    <div className="mt-3 flex flex-wrap items-end gap-2">
      <label className="text-sm">Cantidad
        <input type="number" min={mustWithdraw ? 1 : minimum} max={renewable && !mustWithdraw ? limit : Math.max(row.inventory_limit,addLimit)} step="1" value={mustWithdraw ? quantity : selectedQuantity}
          onChange={event=>setQuantity(Number(event.target.value))} className="ml-2 w-16 rounded-lg border border-gray-300 p-2" />
      </label>
      {!expired && addLimit > 0 && <button type="button" className={buttons} disabled={busy || quantity<1 || quantity>addLimit} onClick={()=>move('add')}>{canUnlock && quantity>remaining ? 'Desbloquear y agregar' : 'Agregar'}</button>}
      {!expired && row.inventory_available > 0 && <>
        <button type="button" className={buttons} disabled={busy || quantity<1 || quantity>row.inventory_available} onClick={()=>move('external_sale')}>Registrar venta externa</button>
        <button type="button" className={buttons} disabled={busy || quantity<1 || quantity>row.inventory_available} onClick={()=>move('withdraw')}>Retirar unidades</button>
      </>}
      {expired && !mustWithdraw && row.inventory_available>(quota?.free_inventory_units ?? 1) &&
        <button type="button" className={buttons} disabled={busy} onClick={()=>move('withdraw',1)}>Retirar 1 unidad</button>}
      {mustWithdraw && <button type="button" className={buttons} disabled={busy || quantity<1 || quantity>row.inventory_available} onClick={()=>move('withdraw')}>Retirar unidades</button>}
      {renewable && <button type="button" className={buttons} disabled={busy || selectedQuantity>limit} onClick={()=>move('renew')}>Renovar publicación</button>}
      {mustWithdraw && <p className="text-sm">Retira unidades de forma explícita para ajustarte al nuevo límite de {limit}.</p>}
      {creditRequired && onAcquireCredits && <button type="button" className={buttons} onClick={onAcquireCredits}>Recargar créditos</button>}
      <button type="button" className={buttons} onClick={readHistory}>Ver historial</button>
    </div>
    <p className="mt-2 text-xs text-gray-600">Mercaremate nunca cobra comisiones por tus ventas.</p>
    {unlock && <InventoryUnlockConfirmation offer={unlock.offer} included={quota?.free_inventory_units ?? 1}
      busy={busy} onClose={()=>setUnlock(null)} onConfirm={confirmUnlock}/>}
    {message && <p role="status" className="mt-2 text-sm">{message}</p>}
    {history && <div className="mt-3 max-h-48 overflow-y-auto text-sm">
      <p>Ciclos: {history.cycles.map(cycle=>`#${cycle.cycle} · ${cycle.unit_limit} unidades · ${creditLabel(cycle.credit_cost)}${cycle.expires_at ? ` · vence ${commercialDate(cycle.expires_at)}` : ''}`).join(' / ')}</p>
      <ul>{history.movements.map(movement=><li key={movement.id}>{labels[movement.kind] || movement.kind} · {movement.quantity} · {new Date(movement.created_at).toLocaleDateString('es-CO')}</li>)}</ul>
    </div>}
  </section>;
}
