import {listenMarketSignals} from './marketSignals.js';
import { useEffect, useRef, useState } from 'react';
import ChatPickupAgreement from './ChatPickupAgreement.jsx';
import { supabase } from '../supabase/supabaseClient';

export default function ChatSaleInventory({ chat, article, userId, canAct, onActivityChange }) {
  const [state, setState] = useState(null);
  const [quantity, setQuantity] = useState(1);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [reason, setReason] = useState('');
  const [reasonAction, setReasonAction] = useState(null);
  const seller = chat.seller_id === userId;
  const chatId = chat.id;
  const readRef=useRef(null);
  const mutationVersion=useRef(0);
  const articleId=article.id;
  useEffect(() => {
    if (!userId) return;
    let active=true, pending=null, timer, eventTimer;
    let inFlight=false, lastRead=0, dirty=false;
    const read=async()=>{
      if(!active||document.hidden||inFlight)return;
      clearTimeout(timer);
      inFlight=true;
      lastRead=Date.now();
      const version=mutationVersion.current;
      pending=new AbortController();
      try {
        const {data,error}=await supabase.rpc('sale_inventory_status',{p_chat:chatId}).abortSignal(pending.signal);
        if(active&&!error&&version===mutationVersion.current)setState(data);
      } catch { /* Keep the most recent server-confirmed inventory. */ } finally {
        inFlight=false;
        pending=null;
        if(active&&!document.hidden){
          if(dirty){dirty=false;schedule();}
          else timer=window.setTimeout(read,60000);
        }
      }
    };
    const schedule=()=>{
      if(!active||document.hidden)return;
      if(inFlight){dirty=true;return;}
      clearTimeout(eventTimer);
      eventTimer=window.setTimeout(read,Math.max(0,1500-(Date.now()-lastRead)));
    };
    const visibility=()=>{
      if(document.hidden){clearTimeout(timer);clearTimeout(eventTimer);pending?.abort();}
      else schedule();
    };
    const stop=listenMarketSignals(signal=>{
      if(signal.uid===userId&&(signal.kind==='reconnect'||signal.article?.id===articleId||signal.chat?.id===chatId))schedule();
    });
    readRef.current=schedule;
    void read();
    document.addEventListener('visibilitychange',visibility);
    window.addEventListener('online',schedule);
    return ()=>{
      active=false;clearTimeout(timer);clearTimeout(eventTimer);pending?.abort();stop();
      document.removeEventListener('visibilitychange',visibility);
      window.removeEventListener('online',schedule);
    };
  },[articleId,chatId,userId]);
  async function move(action) {
    mutationVersion.current++;
    setBusy(true);
    setMessage('');
    const {data,error} = await supabase.rpc('sale_inventory_reservation',{
      p_chat:chatId,p_action:action,p_quantity:action==='reserve' ? quantity : null,
    });
    mutationVersion.current++;
    setBusy(false);
    if (error) setMessage(error.message);
    else setState(data);
  }
  async function submitReason(event) {
    event.preventDefault();
    mutationVersion.current++;
    setBusy(true);
    const cancel = reasonAction === 'cancel';
    const { data, error } = await supabase.rpc(cancel ? 'cancel_sale_inventory_reservation' : 'review_inventory_cancellation',
      { p_chat:chatId, p_reason:reason });
    mutationVersion.current++;
    setBusy(false);
    if (error) { setMessage(error.message); return; }
    if (cancel) setState(data);
    setMessage(cancel ? 'Reserva cancelada.' : 'Solicitud de revisión enviada.');
    setReason('');
    setReasonAction(null);
  }
  async function rate(stars) {
    const {error} = await supabase.from('reputacion').insert({
      reviewer_id:userId, reviewed_id:seller ? chat.buyer_id : chat.seller_id,
      articulo_id:article.id,sale_reservation_id:state.reservation.id,estrellas:stars,
    });
    setMessage(error?.code==='23505' ? 'Ya calificaste esta venta.' : error?.message || 'Calificación registrada.');
  }
  if (!state) return null;
  const reservation = state.reservation;
  const active = reservation?.id && (reservation.active ?? !reservation.ended_at);
  return <details className="border-b border-gray-100 px-4 py-2 text-sm" open={Boolean(active || reasonAction)}>
    <summary className="cursor-pointer font-semibold">{active ? `Reserva de ${reservation.quantity} unidades` : 'Reserva y venta'}</summary>
    <div className="mt-2 flex flex-wrap items-center gap-2">
      <span>{state.interest || 1} de interés · {state.available} disponibles</span>
      <button type="button" className="font-semibold text-forest-green" onClick={()=>readRef.current?.()}>Actualizar</button>
      {canAct && active && <>
        <button className="rounded-lg border border-gray-200 px-2 py-1 text-forest-green disabled:opacity-50" disabled={busy} onClick={()=>setReasonAction('cancel')}>Cancelar reserva</button>
        {seller && <button className="rounded-lg border border-gray-200 px-2 py-1 text-forest-green disabled:opacity-50" disabled={busy}
          onClick={()=>{if (window.confirm('¿Confirmas la venta de las unidades reservadas?')) void move('deliver');}}>Confirmar venta</button>}
      </>}
      {canAct && seller && !active && state.available > 0 && <>
        <label>Cantidad <input type="number" min="1" max={state.available} value={quantity}
          className="w-14 rounded border border-gray-300 px-1" onChange={event=>setQuantity(Number(event.target.value))} /></label>
        <button className="rounded-lg border border-gray-200 px-2 py-1 text-forest-green disabled:opacity-50" disabled={busy || quantity<1 || quantity>state.available} onClick={()=>move('reserve')}>Reservar</button>
      </>}
      {!seller && reservation?.canceled_by === chat.seller_id && <button className="rounded-lg border border-gray-200 px-2 py-1 text-forest-green disabled:opacity-50"
        disabled={busy} onClick={()=>setReasonAction('review')}>Solicitar revisión de la cancelación</button>}
      {!active && reservation?.fulfilled_at && <select aria-label="Calificar venta" value="" onChange={event=>void rate(Number(event.target.value))}>
        <option value="">Calificar venta</option>
        {[1,2,3,4,5].map(stars=><option key={stars} value={stars}>{stars} {stars===1?'estrella':'estrellas'}</option>)}
      </select>}
    </div>
    {reasonAction && <form className="mt-2 grid gap-2" onSubmit={submitReason}>
      <label className="grid gap-1">Motivo
        <textarea className="rounded-lg border border-gray-300 p-2" value={reason} onChange={event=>setReason(event.target.value)}
          minLength={8} maxLength={500} rows={2} required />
      </label>
      <div className="flex flex-wrap gap-2">
        <button type="submit" className="rounded-lg border border-gray-200 px-2 py-1 text-forest-green disabled:opacity-50" disabled={busy}>
          {reasonAction === 'cancel' ? 'Confirmar cancelación' : 'Enviar a Mercaremate'}
        </button>
        <button type="button" className="rounded-lg border border-gray-200 px-2 py-1 text-forest-green disabled:opacity-50" onClick={()=>{setReasonAction(null);setReason('');}}>Volver</button>
      </div>
    </form>}
    {reservation?.id && <div className="mt-2 max-h-[30dvh] overflow-y-auto">
      <ChatPickupAgreement key={reservation.id} chatId={chatId} userId={userId} sellerId={chat.seller_id}
        canAct={canAct && Boolean(active)} onActivityChange={onActivityChange} />
    </div>}
    {message && <p role="status">{message}</p>}
  </details>;
}
