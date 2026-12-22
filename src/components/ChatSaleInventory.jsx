import {listenMarketSignals} from './marketSignals.js';
import { useEffect, useRef, useState } from 'react';
import { CircleX, CheckCircle2, MessageCircle } from 'lucide-react';
import ChatPickupAgreement from './ChatPickupAgreement.jsx';
import RatingExperience from './RatingExperience.jsx';
import { supabase } from '../supabase/supabaseClient';

export default function ChatSaleInventory({ chat, article, userId, canAct, pickupTarget, onActivityChange, embeddedReservation, onInventoryChange, onOpenConversation }) {
  const [state, setState] = useState(null);
  const [readError, setReadError] = useState(false);
  const [quantity, setQuantity] = useState(1);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [reason, setReason] = useState('');
  const [reasonAction, setReasonAction] = useState(null);
  const [rating, setRating] = useState(null);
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
        if(active&&embeddedReservation)setReadError(Boolean(error));
      } catch {
        if(active&&embeddedReservation)setReadError(true);
      } finally {
        inFlight=false;
        pending=null;
        if(active&&!document.hidden&&!embeddedReservation){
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
    readRef.current=embeddedReservation ? read : schedule;
    void read();
    if (embeddedReservation) return ()=>{active=false;pending?.abort();};
    const stop=listenMarketSignals(signal=>{
      if(signal.uid===userId&&(signal.kind==='reconnect'||signal.article?.id===articleId||signal.chat?.id===chatId))schedule();
    });
    document.addEventListener('visibilitychange',visibility);
    window.addEventListener('online',schedule);
    return ()=>{
      active=false;clearTimeout(timer);clearTimeout(eventTimer);pending?.abort();stop();
      document.removeEventListener('visibilitychange',visibility);
      window.removeEventListener('online',schedule);
    };
  },[articleId,chatId,userId,embeddedReservation]);
  async function move(action) {
    mutationVersion.current++;
    setBusy(true);
    setMessage('');
    const {data,error} = embeddedReservation
      ? await supabase.rpc('profile_sale_reservation_action',{p_chat:chatId,p_reservation:embeddedReservation,p_action:action})
      : await supabase.rpc('sale_inventory_reservation',{
        p_chat:chatId,p_action:action,p_quantity:action==='reserve' ? quantity : null,
      });
    mutationVersion.current++;
    setBusy(false);
    if (error) setMessage(error.message);
    else {setState(data);onInventoryChange?.();}
  }
  async function submitReason(event) {
    event.preventDefault();
    mutationVersion.current++;
    setBusy(true);
    const cancel = reasonAction === 'cancel';
    const { data, error } = embeddedReservation
      ? await supabase.rpc('profile_sale_reservation_action',{
        p_chat:chatId,p_reservation:embeddedReservation,p_action:'cancel',p_reason:reason,
      })
      : await supabase.rpc(cancel ? 'cancel_sale_inventory_reservation' : 'review_inventory_cancellation',
        { p_chat:chatId, p_reason:reason });
    mutationVersion.current++;
    setBusy(false);
    if (error) { setMessage(error.message); return; }
    if (cancel) {setState(data);onInventoryChange?.();}
    setMessage(cancel ? 'Reserva cancelada.' : 'Solicitud de revisión enviada.');
    setReason('');
    setReasonAction(null);
  }
  if (!state) return embeddedReservation && <>
    {readError
      ? <p role="status">No se pudo consultar la reserva. <button type="button" onClick={()=>readRef.current?.()}>Reintentar</button></p>
      : <p role="status">Consultando la reserva…</p>}
    {readError && onOpenConversation && <button type="button" className="sale-operation-action" onClick={onOpenConversation}><MessageCircle size={20} aria-hidden="true"/>Abrir conversación</button>}
  </>;
  const reservation = state.reservation;
  const active = reservation?.id && (reservation.active ?? !reservation.ended_at);
  const canManage = canAct && (!embeddedReservation || reservation?.id === embeddedReservation);
  const Container=embeddedReservation?'div':'details';
  const actionClass=embeddedReservation?'sale-operation-action':'rounded-lg border border-gray-200 px-2 py-1 text-forest-green disabled:opacity-50';
  return <Container className={embeddedReservation?'sale-operation-controls':'border-b border-gray-100 px-4 py-2 text-sm'} open={embeddedReservation?undefined:Boolean(active || reasonAction)}>
    {!embeddedReservation && <summary className="cursor-pointer font-semibold">{active ? `Reserva de ${reservation.quantity} unidades` : 'Reserva y venta'}</summary>}
    <div className={embeddedReservation?'sale-operation-actions':'mt-2 flex flex-wrap items-center gap-2'}>
      {!embeddedReservation && <><span>{state.interest || 1} de interés · {state.available} disponibles</span>
      <button type="button" className="font-semibold text-forest-green" onClick={()=>readRef.current?.()}>Actualizar</button></>}
      {canManage && active && <>
        {seller && <button type="button" className={`${actionClass}${embeddedReservation?' sale-operation-cancel':''}`} disabled={busy} onClick={()=>setReasonAction('cancel')}>{embeddedReservation && <CircleX size={20} aria-hidden="true"/>}{embeddedReservation ? 'Cancelar venta' : 'Cancelar reserva'}</button>}
        {seller && <button type="button" className={`${actionClass}${embeddedReservation?' sale-operation-deliver':''}`} disabled={busy}
          onClick={()=>{if (window.confirm('¿Confirmas la venta de las unidades reservadas?')) void move('deliver');}}>{embeddedReservation && <CheckCircle2 size={20} aria-hidden="true"/>}{embeddedReservation ? 'Marcar entregado' : 'Confirmar venta'}</button>}
      </>}
      {canManage && !embeddedReservation && seller && !active && state.available > 0 && <>
        <label>Cantidad <input type="number" min="1" max={state.available} value={quantity}
          className="w-14 rounded border border-gray-300 px-1" onChange={event=>setQuantity(Number(event.target.value))} /></label>
        <button className="rounded-lg border border-gray-200 px-2 py-1 text-forest-green disabled:opacity-50" disabled={busy || quantity<1 || quantity>state.available} onClick={()=>move('reserve')}>Reservar</button>
      </>}
      {!seller && reservation?.canceled_by === chat.seller_id && <button className="rounded-lg border border-gray-200 px-2 py-1 text-forest-green disabled:opacity-50"
        disabled={busy} onClick={()=>setReasonAction('review')}>Solicitar revisión de la cancelación</button>}
      {embeddedReservation && onOpenConversation && <button type="button" className="sale-operation-action" disabled={busy} onClick={onOpenConversation}><MessageCircle size={20} aria-hidden="true"/>Abrir conversación</button>}
      {!active && reservation?.fulfilled_at && <button type="button" className="member-data-button"
        onClick={() => setRating(reservation.id)}>Calificar venta</button>}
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
    {!embeddedReservation && reservation?.id && <ChatPickupAgreement key={reservation.id} target={pickupTarget} chatId={chatId} userId={userId}
      sellerId={chat.seller_id} canAct={canAct && Boolean(active)} onActivityChange={onActivityChange} />}
    {rating && <RatingExperience article={{ id: articleId, title: article.title ?? article.titulo ?? 'Artículo',
      image: article.image_url ?? article.imagen_url_principal }} reservation={rating} onClose={() => setRating(null)} />}
    {message && <p role="status">{message}</p>}
  </Container>;
}
