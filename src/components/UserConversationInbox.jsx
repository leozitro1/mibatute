import PurchaseConfirmation from './PurchaseConfirmation.jsx';
import {useCallback,useEffect,useId,useRef,useState} from 'react';
import {MessageCircle,RefreshCw,ArrowLeft,ArrowRight, CircleHelp} from 'lucide-react';
import {supabase} from '../supabase/supabaseClient';
import {listenMarketSignals} from './marketSignals.js';
import useMobileApp from './useMobileApp.js';
import SaleSafetyButton from './SaleSafetyButton.jsx';
import { USER_CHAT_FILTERS, userChatType } from './userChatType.js';
import ChatRetentionNotice from './ChatRetentionNotice.jsx';
import useChatRetentionClock from './useChatRetentionClock.js';

export default function UserConversationInbox({userId,isActive,onOpenChat,selectedChatId,notifications=[],purchaseTarget,suspended=false}){
 const [page,setPage]=useState(1),[data,setData]=useState({rows:[],hasMore:false}),[busy,setBusy]=useState(false),[error,setError]=useState(''),[opening,setOpening]=useState(null);
 const [onlyOpen,setOnlyOpen]=useState(true);
 const [kind,setKind]=useState('all');
 const [decision,setDecision]=useState(null);
 const [deciding,setDeciding]=useState(false);
 useEffect(()=>{
  if(!isActive || !purchaseTarget?.purchaseChatId)return;
  setOnlyOpen(false);
  setKind('all');
  setPage(1);
 },[isActive,purchaseTarget]);
 const mobileApp=useMobileApp(),helpId=useId();
 const selectedKind=kind;
 const [helpOpen,setHelpOpen]=useState(false);
 const lastTrigger = useRef(null);
 const wasSelected = useRef(false);
 useEffect(() => {
  if (wasSelected.current && !selectedChatId) lastTrigger.current?.focus({ preventScroll: true });
  wasSelected.current = !!selectedChatId;
 }, [selectedChatId]);
 useEffect(()=>{
  if(!helpOpen)return;
  const timer=setTimeout(()=>setHelpOpen(false),10000);
  return()=>clearTimeout(timer);
 },[helpOpen]);
 const filterKey=JSON.stringify([userId,page,onlyOpen,selectedKind]);
 const sequence=useRef(0),loaded=useRef(null),[revision,setRevision]=useState(0);
 const load=useCallback(async()=>{
  const request=++sequence.current;setBusy(true);setError('');
  try{
   const args={p_page:page,p_open_only:onlyOpen,p_kind:selectedKind};
   const {data:result,error:failure}=await supabase.rpc('profile_chat_history',args);
   if(failure)throw failure;
   if(sequence.current===request){setData({...result,rows:result?.rows||[],hasMore:!!result?.hasMore,key:filterKey});loaded.current=filterKey;}
  }catch{if(sequence.current===request)setError('No se pudieron cargar las conversaciones. Intenta actualizar.');}
  finally{if(sequence.current===request)setBusy(false);}
 },[page,onlyOpen,selectedKind,filterKey]);
 useEffect(()=>{if(isActive&&loaded.current!==filterKey)load();},[isActive,filterKey,load,revision]);
 useEffect(()=>()=>{sequence.current++;},[]);
 useEffect(()=>listenMarketSignals(signal=>{
  if(signal.uid!==userId)return;
  if(signal.kind==='article'&&signal.article?.id){
   setData(previous=>({...previous,rows:signal.action==='DELETE'?previous.rows.filter(row=>row.article_id!==signal.article.id):previous.rows.map(row=>row.article_id===signal.article.id?{...row,title:signal.article.title??row.title,mode:signal.article.mode??row.mode,article_status:signal.article.status??row.article_status}:row)}));
   loaded.current=null;
   if(['entregado','delivered'].includes(signal.article.status))setRevision(value=>value+1);
  }
  if(signal.kind==='chat'&&signal.chat?.id){
   setData(previous=>({...previous,rows:signal.action==='DELETE'?previous.rows.filter(row=>row.chat_id!==signal.chat.id):previous.rows.map(row=>row.chat_id===signal.chat.id?{...row,chat_status:signal.chat.status??row.chat_status,...(['open','pending'].includes(signal.chat.status)&&!['entregado','delivered'].includes(row.article_status)?{deletion_after:null,deletion_held:false}:{})}:row)}));
   loaded.current=null;
   if(signal.action==='INSERT'||['closed','open'].includes(signal.chat.status))setRevision(value=>value+1);
  }
  if(signal.kind==='reconnect'){loaded.current=null;setRevision(value=>value+1);}
 }),[userId]);
 const currentData=data.key===filterKey?data:{rows:[],hasMore:false};
 const waiting=busy||(isActive&&data.key!==filterKey&&!error);
 const rows=currentData.rows.filter(row=>(!onlyOpen||((row.chat_status==='pending'&&row.purchase_request)||(row.chat_status==='open'&&!['entregado','delivered'].includes(row.article_status))))
  &&(selectedKind==='all'||userChatType(row,userId)?.key===selectedKind));
 const retentionNow=useChatRetentionClock(isActive&&rows.some(row=>row.deletion_after));
 const open=async (row, trigger)=>{
  if (row.chat_id === selectedChatId) return;
  if (trigger) lastTrigger.current = trigger;
  setOpening(row.chat_id);setError('');
  try{await onOpenChat?.({article:{id:row.article_id},buyerId:row.buyer_id,chatId:row.chat_id,fromInbox:true});}
  catch{setError('No se pudo abrir la conversación. Es posible que el artículo ya no exista.');}
  finally{setOpening(null);}
 };
 const decide = async () => {
  if (!decision || deciding) return;
  const {row, action} = decision;
  setDeciding(true);
  try {
   const {data,error:failure}=await supabase.rpc('resolve_purchase_request',{
    p_chat:row.chat_id,p_action:action,p_request:row.purchase_request.id,
    p_price:row.purchase_request.price,p_quantity:row.interested_units,p_available:row.inventory_available,
   });
   if(failure)throw failure;
   setDecision(null);
   await load();
   if(data.conditionsChanged)setError('Cambió el inventario disponible. Revisa y confirma nuevamente.');
   if(data.priceChanged)setError('Cambió el precio. El comprador debe confirmar una nueva solicitud.');
   if(data.unavailable)setError('La solicitud se cerró porque ya no quedan unidades suficientes.');
   if(data.expired)setError('La solicitud venció sin respuesta.');
   if(data.accepted)await open(row);
  }catch(failure){setError(failure.message);}
  finally{setDeciding(false);}
 };
 return <section className="user-conversations" aria-label="Conversaciones de compras, ventas y donaciones">
  <div className={`user-conversations-heading${mobileApp?' user-conversations-heading-mobile':''}`}><div className="user-conversations-intro">
   <h3 className={mobileApp?'user-conversations-title':undefined}>{mobileApp?'Conversaciones':'Conversaciones de usuarios'}
    {mobileApp&&<button type="button" className="user-conversations-help-button" aria-label="Ayuda sobre conversaciones de usuarios" aria-expanded={helpOpen} aria-controls={helpId} onClick={()=>setHelpOpen(value=>!value)}><CircleHelp size={19} aria-hidden="true"/></button>}
   </h3>
   <p id={helpId} hidden={mobileApp&&!helpOpen} className={mobileApp?'user-conversations-help':undefined}>Chats de compras, ventas y donaciones. Desmarca el filtro para ver también pendientes y cerrados. Los cerrados son de solo lectura y se eliminan 30 días después de su cierre o entrega. Una revisión temporal o solicitud pendiente no inicia ese contador. También pueden desaparecer al eliminar el artículo.</p>
  </div><div className="user-conversations-tools"><label className="user-conversations-open-filter"><input type="checkbox" aria-label="Solo chats abiertos" checked={onlyOpen} onChange={event=>{sequence.current++;loaded.current=null;setOnlyOpen(event.target.checked);setPage(1);}}/>{mobileApp?'Abiertos':'Solo chats abiertos'}</label><button type="button" onClick={load} disabled={busy} title="Actualizar conversaciones" aria-label="Actualizar conversaciones"><RefreshCw size={17} className={busy?'animate-spin':''}/></button></div></div>
  <div className="user-chat-type-filters" role="group" aria-label="Tipo de conversación">
   {USER_CHAT_FILTERS.map(filter=><button key={filter.key} type="button" aria-pressed={selectedKind===filter.key} onClick={()=>{
    if(kind===filter.key)return;
    sequence.current++;loaded.current=null;setError('');setKind(filter.key);setPage(1);
   }}>{filter.label}</button>)}
  </div>
  {suspended&&<p role="status">Durante la suspensión puedes consultar tus conversaciones en modo de solo lectura.</p>}
  {error&&<p role="alert" className="text-red-700">{error}</p>}
  {waiting?<p role="status">Cargando conversaciones…</p>:rows.length? <ul className="user-conversations-list">{rows.map(row=>{
   const closed=suspended||row.chat_status==='closed'||['entregado','delivered'].includes(row.article_status);
   const pending=row.chat_status==='pending';
   const purchasePending=pending&&row.purchase_request;
   const seller=String(row.seller_id)===String(userId);
   const outcomes={expired:'Sin respuesta',rejected:'Rechazada',canceled:'Cancelada',unavailable:'Sin unidades',price_changed:'Precio actualizado'};
   const stateLabel=outcomes[row.purchase_request?.outcome] || (closed?'Solo lectura':pending?'Pendiente':row.article_status==='en_revision'?'En revisión':'Abierta');
   const notice = notifications.find(item => item.type === 'chat' && String(item.chat_id) === String(row.chat_id) && !item.read);
   const unread = Number(notice?.unreadCount || 0);
   const selected = row.chat_id === selectedChatId;
   const timestamp = Date.parse(row.activity_at);
   return <li key={row.chat_id} className="user-conversation-card" data-selected={selected} data-unread={unread > 0}>
    <button className="user-conversation-main" type="button" onClick={event=>open(row, event.currentTarget)}
      disabled={!!opening || !!purchasePending} aria-current={selected ? 'true' : undefined}>
     {row.image_url?<img src={row.image_url} alt="" loading="lazy"/>:<span className="user-conversation-placeholder"><MessageCircle size={20} aria-hidden="true" /></span>}
     <span className="user-conversation-copy">
      <strong>{row.other_name || 'Usuario'}</strong>
      <span>{row.title || 'Artículo'}</span>
      <small>{userChatType(row,userId)?.label || 'Conversación'} · {stateLabel}</small>
      {opening === row.chat_id && <small role="status">Abriendo…</small>}
     </span>
     <span className="member-inbox-activity">
      {Number.isFinite(timestamp) && <time dateTime={new Date(timestamp).toISOString()}>
       {new Date(timestamp).toLocaleDateString('es-CO',{day:'numeric',month:'short'})}
      </time>}
      {unread > 0 && <span className="member-counter" aria-label={`${unread} mensajes sin leer`}>{unread > 99 ? '99+' : unread}</span>}
     </span>
    </button>
    <ChatRetentionNotice compact status={{delete_after:row.deletion_after,held:row.deletion_held,cleanup_enabled:row.cleanup_enabled}} now={retentionNow}/>
    {row.mode==='venta'&&!purchasePending&&<SaleSafetyButton articleId={row.article_id} chatId={row.chat_id} title={row.title} iconOnly
     onOpenChat={!opening ? ()=>open(row) : undefined} canMarkDelivered={!suspended}
     className="user-conversation-security" onUpdated={result=>{
       loaded.current=null;
       if(result.article||result.chat)setData(previous=>({...previous,rows:previous.rows.map(item=>item.chat_id===row.chat_id
         ?{...item,article_status:result.article?.status??item.article_status,chat_status:result.chat?.status??item.chat_status}:item)}));
     }} />}
    {purchasePending && <div className="col-span-full flex flex-wrap gap-2 px-2 text-sm">
     <span>Responder antes de {new Date(row.purchase_request.expires_at).toLocaleString('es-CO')}</span>
     {!suspended && (seller ? <>
       <button type="button" className="min-h-11 font-semibold text-forest-green" onClick={()=>setDecision({row,action:'accept'})}>Aceptar</button>
       <button type="button" className="min-h-11" onClick={()=>setDecision({row,action:'reject'})}>Rechazar</button>
     </> : <button type="button" className="min-h-11" onClick={()=>setDecision({row,action:'cancel'})}>Cancelar solicitud</button>)}
    </div>}
   </li>;
  })}</ul>:!error&&<p className="user-conversations-empty"><MessageCircle size={28}/>{selectedKind!=='all'
   ? `No tienes chats${onlyOpen?' abiertos':''} en ${USER_CHAT_FILTERS.find(filter=>filter.key===selectedKind)?.label.toLowerCase()}.${onlyOpen?' Desmarca «Abiertos» para ver también pendientes y cerrados.':''}`
   :onlyOpen?'No tienes chats abiertos. Desmarca el filtro para consultar los demás.':'Aún no tienes conversaciones con otros usuarios.'}</p>}
  {(page>1||currentData.hasMore)&&<div className="user-conversations-pages"><button type="button" disabled={waiting||page===1} onClick={()=>setPage(value=>value-1)} aria-label="Conversaciones anteriores"><ArrowLeft size={16}/></button><span>Página {page}</span><button type="button" disabled={waiting||!currentData.hasMore} onClick={()=>setPage(value=>value+1)} aria-label="Más conversaciones"><ArrowRight size={16}/></button></div>}
  {decision && <PurchaseConfirmation title={decision.action==='accept'?'Aceptar compra':decision.action==='reject'?'Rechazar solicitud':'Cancelar solicitud'}
    product={decision.row.title} quantity={decision.row.interested_units} price={decision.row.purchase_request.price}
    busy={deciding} onClose={()=>setDecision(null)} onConfirm={decide}
    confirmLabel={decision.action==='accept'?'Aceptar y conversar':decision.action==='reject'?'Confirmar rechazo':'Confirmar cancelación'}>
    {decision.action==='accept' ? <>
      <p>Comprador: {decision.row.other_name}{decision.row.buyer_rating!=null ? ` · Reputación: ${Number(decision.row.buyer_rating).toFixed(1)}/5` : ''}</p>
      <p>Las unidades se descuentan definitivamente de este ciclo. Si la negociación fracasa, no volverán a estar disponibles dentro del mismo ciclo. Aceptar no cuesta créditos y abre el chat para acordar el pago y la entrega.</p>
      {decision.row.interested_units===decision.row.inventory_available && <p className="font-bold">Al comprometer las últimas unidades se cierra el ciclo. Para volver a ofrecer el producto, renueva el ciclo. Si la publicación es gratuita, necesitas un cupo disponible y el nuevo ciclo incluye una unidad. Para mantener varias puedes desbloquear el inventario. Si la publicación es pagada, la renovación usa créditos e incluye el inventario desbloqueado.</p>}
    </> : <p>Se notificará a la otra persona y no se descontarán unidades ni créditos.</p>}
  </PurchaseConfirmation>}
 </section>;
}
