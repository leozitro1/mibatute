import { useEffect, useRef, useState } from 'react';
import { Archive, ArchiveRestore, MessageCircle, Package, ShieldCheck, Clock3, ChevronDown } from 'lucide-react';
import { supabase } from '../supabase/supabaseClient';
import { formatCOP } from '../config/creditPricing.js';
import { listenMarketSignals } from './marketSignals.js';
import PurchaseRequestDecision from './PurchaseRequestDecision.jsx';
import { resolvePurchaseRequest } from '../supabase/purchaseRequestDecision.js';
import ReputationDialog from './ReputationDialog.jsx';
import RatingExperience from './RatingExperience.jsx';
import ChatSaleInventory from './ChatSaleInventory.jsx';
import SaleSafetyPanel from './SaleSafetyPanel.jsx';
import ProfileRatingAction from './ProfileRatingAction.jsx';
import ProfileListFilters from './ProfileListFilters.jsx';
import { DEFAULT_SALES_FILTERS } from './profileFilters.js';
import './ProfileSales.css';
import ReputationSummary from './ReputationSummary.jsx';
import { useProfilePhotoBatch } from '../imagekit/useProfilePhoto.js';

const filters = [
  ['all', 'Todas'], ['pending', 'Pendientes'],
  ['finished', 'Finalizadas'], ['canceled', 'Canceladas'], ['archived', 'Archivadas'],
];
const labels = { pending: 'Pendiente', finished: 'Finalizada', canceled: 'Cancelada' };
const outcomes = { rejected: 'Solicitud rechazada', expired: 'Solicitud vencida', unavailable: 'Sin unidades disponibles',
  price_changed: 'Precio actualizado', canceled: 'Solicitud cancelada' };
const date = new Intl.DateTimeFormat('es-CO', { dateStyle: 'medium', timeZone: 'America/Bogota' });
const deadline = new Intl.DateTimeFormat('es-CO', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Bogota' });
const articleOf = row => ({ id: row.article_id, title: row.title, image: row.image_url });
const saleAmount = row => row.unit_price == null ? 'Sin valor registrado' : formatCOP(row.quantity * Number(row.unit_price));

function SalePhoto({ src }) {
  return <span className="profile-row-photo">
      {src ? <img src={src} alt="" loading="lazy" />
        : <span className="profile-sale-placeholder"><Package size={21} aria-hidden="true" /></span>}
    </span>;
}

export function SaleSummary({ row }) {
  const activity = Date.parse(row.activity_at);
  const status = outcomes[row.purchase_request?.outcome] || labels[row.state];
  return <div className="sale-summary">
    <div className="sale-summary-product">
      <SalePhoto src={row.image_url} />
      <div>
        <h3>{row.title}</h3>
        {status && <span className="profile-state-chip" data-state={row.state}>{status}</span>}
      </div>
    </div>
    <dl>
      <div><dt>Comprador</dt><dd>{row.other_name || 'Sin registrar'}</dd></div>
      {row.state!=='negotiating' && Number.isFinite(activity) && <div><dt>Última actividad</dt><dd>
        <time dateTime={row.activity_at}>{date.format(activity)}</time>
      </dd></div>}
      {row.state!=='negotiating' && <div><dt>Cantidad</dt><dd>{row.quantity} {row.quantity === 1 ? 'unidad' : 'unidades'}</dd></div>}
      {row.unit_price != null && <div><dt>Precio unitario</dt><dd>{formatCOP(Number(row.unit_price))}</dd></div>}
      {row.unit_price == null && row.publication_price != null
        ? <div className="sale-summary-total"><dt>Precio</dt><dd>{formatCOP(Number(row.publication_price))}</dd></div>
        : <div className="sale-summary-total"><dt>Total</dt><dd>{saleAmount(row)}</dd></div>}
    </dl>
    {row.reason && <p><strong>Motivo</strong> {row.reason}</p>}
  </div>;
}

export function SellerSaleRow({ row, readOnly, onDetails, onDecision, onChat, onRate, onArchive }) {
  const pending = row.state === 'pending';
  const expires = Date.parse(row.purchase_request?.expires_at);
  return <li className="profile-compact-row" data-sale-active={!row.archived && row.state === "negotiating" ? "true" : undefined} data-pending-request={pending && row.purchase_request ? 'true' : undefined}>
    <SalePhoto src={row.image_url} />
    <div className="profile-compact-content">
      <h4>{row.title}</h4>
      <div className="profile-row-summary">
        <strong className="profile-row-price">{row.unit_price == null && row.publication_price != null
          ? formatCOP(Number(row.publication_price)) : saleAmount(row)}</strong>
        {row.unit_price == null && row.publication_price != null && <small className="profile-row-metadata">Precio publicado</small>}
        {labels[row.state] && <span className="profile-state-chip" data-state={row.state}>{labels[row.state]}</span>}
      </div>
      <p className="profile-row-metadata">{row.other_name} · {row.quantity} {row.quantity === 1 ? 'unidad' : 'unidades'}</p>
      {pending && Number.isFinite(expires) && <p className="profile-row-metadata">Responde antes del <time dateTime={row.purchase_request.expires_at}>
        {deadline.format(expires)}
      </time></p>}
    </div>
    <div className="profile-compact-actions" aria-label="Acciones de la venta">
      {pending && row.purchase_request && !readOnly && <>
        <button type="button" className="profile-row-primary" onClick={() => onDecision(row,'accept')}>Aceptar</button>
        <button type="button" className="profile-row-message" onClick={() => onDecision(row,'reject')}>Rechazar</button>
      </>}
      {row.can_rate && !readOnly && <ProfileRatingAction rated={false} label="Calificar al comprador" onClick={() => onRate(row)} />}
      {!readOnly && onArchive && (row.archived || ['finished','canceled'].includes(row.state)) &&
        <button type="button" className="profile-row-message profile-sale-archive-action" onClick={() => onArchive(row)}>
          {row.archived ? <ArchiveRestore size={15} aria-hidden="true" /> : <Archive size={15} aria-hidden="true" />}
          {row.archived ? 'Desarchivar' : 'Archivar'}
        </button>}
      <button type="button" className={row.can_rate || (pending && row.purchase_request && !readOnly) ? "profile-row-message" : "profile-row-primary"} onClick={() => onDetails(row)}>
        {row.state === 'negotiating' && !readOnly ? 'Acciones' : 'Ver detalle'}
      </button>
      {row.chat_available && (!pending || (!row.purchase_request && !readOnly)) && <button type="button" className="profile-row-message"
        aria-label="Abrir conversación" title="Abrir conversación"
        onClick={() => onChat(row)}><MessageCircle size={17} aria-hidden="true" /></button>}
    </div>
  </li>;
}

function groupPendingSales(rows) {
  const groups=new Map();
  for (const row of rows) {
    const key=row.state==='pending' && row.purchase_request ? `pending:${row.article_id}` : row.id;
    if (!groups.has(key)) groups.set(key,[]);
    groups.get(key).push(row);
  }
  return [...groups.entries()];
}

function BuyerPhoto({url,name}) {
  const [broken,setBroken]=useState('');
  return <span className="purchase-buyer-avatar">{url && broken!==url?<img src={url} alt="" loading="lazy" referrerPolicy="no-referrer" onError={()=>setBroken(url)}/>:name?.[0]?.toUpperCase()||'U'}</span>;
}

export function PendingPurchaseGroup({rows,photos={},now,readOnly,onDecision,focused=false}) {
  const article=rows[0];
  return <li className="purchase-candidate-group">
    <details className="purchase-candidate-disclosure" open={focused || undefined}>
      <summary className="purchase-candidate-heading">
        <SalePhoto src={article.image_url}/>
        <span className="purchase-candidate-heading-copy">
          <strong className="purchase-candidate-title">{article.title}</strong>
          <span className="profile-row-summary">
            <strong className="profile-row-price">{formatCOP(Number(article.publication_price ?? article.unit_price))}</strong>
            <span className="profile-state-chip purchase-candidate-alert" data-state="pending">{rows.length} {rows.length===1?'solicitud pendiente':'solicitudes pendientes'}</span>
          </span>
          <span className="purchase-candidate-names">{rows.map(row=>row.other_name || 'Comprador').join(' · ')}</span>
        </span>
        <ChevronDown className="purchase-candidate-chevron" size={20} aria-hidden="true"/>
      </summary>
    <ul className="purchase-candidate-list">{rows.map(row=>{
      const minutes=Math.max(0,Math.ceil((Date.parse(row.purchase_request.expires_at)-now)/60000));
      const remaining=minutes>0?`${Math.floor(minutes/60)} h ${minutes%60} min`:'Plazo vencido';
      return <li key={row.id} className="purchase-candidate-row">
        <BuyerPhoto url={photos[row.buyer_photo]} name={row.other_name}/>
        <div className="purchase-candidate-info"><strong>{row.other_name||'Comprador'}</strong>
          <span className="purchase-candidate-trust"><ReputationSummary userId={row.buyer_id} reputation={{promedio:row.buyer_rating,total:row.buyer_rating_count}}/>{row.buyer_verified?<span className="purchase-verified"><ShieldCheck size={14}/> Verificada</span>:<span>Sin verificar</span>}</span>
          {row.purchase_request.message && <p className="purchase-candidate-message">{row.purchase_request.message}</p>}
          <span className="profile-row-metadata">{row.quantity} {row.quantity===1?'unidad':'unidades'} · <strong>{saleAmount(row)}</strong></span>
          <span className="purchase-candidate-time"><Clock3 size={14}/>{remaining}</span>
        </div>
        {!readOnly && <div className="purchase-candidate-actions"><button type="button" className="profile-row-primary" disabled={!minutes} onClick={()=>onDecision(row,'accept')}>Aceptar</button><button type="button" className="profile-row-message" disabled={!minutes} onClick={()=>onDecision(row,'reject')}>Rechazar</button></div>}
      </li>;
    })}</ul>
    </details>
  </li>;
}

export default function ProfileSales({ userId, readOnly, onOpenChat, onRefreshCount, target, now=Date.now() }) {
  const [selection,setSelection]=useState({...DEFAULT_SALES_FILTERS,page:1});
  const [query,setQuery]=useState('');
  const [summary,setSummary]=useState(null);
  const [ignoredTarget,setIgnoredTarget]=useState(null);
  const [data,setData]=useState(null), [error,setError]=useState(''), [revision,setRevision]=useState(0);
  const [message,setMessage]=useState(''), [details,setDetails]=useState(null), [rating,setRating]=useState(null);
  const [decision,setDecision]=useState(null), [busy,setBusy]=useState(false);
  const [archive,setArchive]=useState(null), [archiveError,setArchiveError]=useState('');
  const lock=useRef(false);
  const focusTarget=target && target!==ignoredTarget ? target : null;
  const chatId=focusTarget?.purchaseChatId ?? null;
  const articleId=focusTarget?.articleId ?? null;
  const buyerId=focusTarget?.buyerId ?? null;
  const {status,search,activity,sort,page}=selection;
  useEffect(()=>{
    const timer=setTimeout(()=>setQuery(search.trim()),220);
    return ()=>clearTimeout(timer);
  },[search]);
  const readKey=JSON.stringify([status,page,chatId,articleId,buyerId,query,activity,sort,revision]);
  useEffect(()=>{
    const controller=new AbortController();
    supabase.rpc('profile_seller_sales',{
      p_group_pending:true,p_status:status,p_page:page,p_chat:chatId,p_article:articleId,p_buyer:buyerId,p_search:query,
      p_activity:activity,p_sort:sort,
    })
      .abortSignal(controller.signal).then(({data:result,error:failure})=>{
        if(controller.signal.aborted)return;
        setError(failure ? 'No se pudieron cargar tus ventas. Intenta actualizar.' : '');
        setData({key:readKey,rows:result?.rows ?? [],hasMore:!!result?.hasMore,count:result?.count ?? 0,total:result?.total ?? 0});
      });
    return ()=>controller.abort();
  },[status,page,chatId,articleId,buyerId,query,activity,sort,readKey]);
  useEffect(()=>{
    let timer;
    const stop=listenMarketSignals(signal=>{
      if(signal.uid!==userId || !['chat','article','sale_safety','reconnect'].includes(signal.kind))return;
      clearTimeout(timer);timer=setTimeout(()=>setRevision(value=>value+1),250);
    });
    return ()=>{clearTimeout(timer);stop();};
  },[userId]);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all(['negotiating', 'pending'].map(state =>
      supabase.rpc('profile_seller_sales', { p_status: state, p_page: 1 })
        .abortSignal(controller.signal)
    )).then(([active, pending]) => {
      if (!controller.signal.aborted) {
        setSummary(active.error || pending.error ? null : {
          active: active.data?.count ?? 0,
          pending: pending.data?.count ?? 0,
        });
      }
    });
    return () => controller.abort();
  }, [userId, revision]);

  const refresh=()=>{setError('');setRevision(value=>value+1);onRefreshCount();};
  const confirmArchive=async()=>{
    if (!archive || lock.current) return;
    lock.current=true;
    setBusy(true);
    setArchiveError('');
    try {
      const {error:failure}=await supabase.rpc('archive_profile_sale',{p_id:archive.id,p_archived:!archive.archived});
      if (failure) throw failure;
      setMessage(archive.archived ? 'Venta desarchivada.' : 'Venta archivada.');
      setArchive(null);
      setSelection(previous=>({...previous,page:1}));
      refresh();
    } catch {
      setArchiveError('No pudimos actualizar esta venta. Intenta de nuevo.');
    } finally {
      lock.current=false;
      setBusy(false);
    }
  };
  const changeFilters=update=>{
    setIgnoredTarget(target);setError('');setMessage('');
    setSelection(previous=>({...(typeof update==='function' ? update(previous) : update),page:1}));
  };
  const changePage=page=>{setError('');setSelection(previous=>({...previous,page}));};
  const openChat=row=>onOpenChat?.({
    article:articleOf(row),buyerId:row.buyer_id,chatId:row.chat_id,fromInbox:row.state!=='pending',integrated:false,
  });
  async function decide() {
    if(!decision || lock.current)return;
    lock.current=true;setBusy(true);setMessage('');
    try {
      const {row,action}=decision;
      const {accepted,message:notice}=await resolvePurchaseRequest({...row,interested_units:row.quantity},action);
      setDecision(null);setDetails(null);setMessage(notice);refresh();
      if(accepted)await openChat({...row,state:'negotiating'});
    } catch(failure){setMessage(failure.message);}
    finally{lock.current=false;setBusy(false);}
  }

  const waiting=data?.key!==readKey;
  const current=waiting ? [] : data.rows;
  const photos=useProfilePhotoBatch(current.filter(row=>row.state==='pending').map(row=>row.buyer_photo));
  const choose=(row,action)=>{setMessage('');setDecision({row:{...row,interested_units:row.quantity},action});};
  return <>
    {summary && <p className="profile-publication-summary">
      {summary.active} {summary.active === 1 ? 'venta activa' : 'ventas activas'}
      <span aria-hidden="true"> · </span>
      {summary.pending} {summary.pending === 1 ? 'solicitud pendiente' : 'solicitudes pendientes'}
    </p>}
    <ProfileListFilters value={selection} onChange={changeFilters} salesStates={filters}
      count={data?.count ?? 0} total={data?.total ?? 0} />
    <section className="profile-sales" aria-label="Operaciones como vendedor">
      {readOnly && <p role="status">Tus ventas están disponibles en modo de solo lectura.</p>}
      {error && <p role="alert">{error} <button type="button" className="profile-row-message" onClick={refresh}>Reintentar</button></p>}
      {message && !decision && <p role="status">{message}</p>}
      {waiting ? <p role="status">Cargando ventas…</p> : !error && (current.length ? <ul className="profile-sales-list">
        {groupPendingSales(current).map(([key,rows])=>key.startsWith('pending:') ? <PendingPurchaseGroup key={key} rows={rows} photos={photos} now={now} readOnly={readOnly} onDecision={choose} focused={!!focusTarget}/> : <SellerSaleRow key={key} row={rows[0]} readOnly={readOnly} onDetails={setDetails}
          onDecision={choose}
          onChat={openChat} onRate={setRating} onArchive={row=>{setArchiveError('');setArchive(row);}} />)}
      </ul> : <p>{focusTarget ? 'La operación ya no está disponible.' : 'No hay ventas con esos filtros.'}</p>)}
      {!focusTarget && (page>1 || data?.hasMore) && <nav className="user-conversations-pages" aria-label="Páginas de ventas">
        <button type="button" disabled={waiting || page===1} onClick={()=>changePage(page-1)}>Anterior</button>
        <span>Página {page}</span>
        <button type="button" disabled={waiting || !data?.hasMore} onClick={()=>changePage(page+1)}>Siguiente</button>
      </nav>}
      {archive && <ReputationDialog title={archive.archived ? 'Desarchivar venta' : 'Archivar venta'} onClose={()=>{if(!lock.current)setArchive(null);}}>
        <p>{archive.archived ? 'La venta volverá a la lista de Mis ventas.' : 'Podrás consultar la venta desde el filtro Archivadas.'}</p>
        {archiveError && <p role="alert">{archiveError}</p>}
        <div className="profile-compact-actions profile-sale-archive-footer">
          <button type="button" className="profile-row-message" disabled={busy} onClick={()=>setArchive(null)}>Cancelar</button>
          <button type="button" className="profile-row-primary" disabled={busy} onClick={confirmArchive}>
            {archive.archived ? <ArchiveRestore size={16} aria-hidden="true" /> : <Archive size={16} aria-hidden="true" />}
            {busy ? 'Guardando…' : archive.archived ? 'Desarchivar' : 'Archivar'}
          </button>
        </div>
      </ReputationDialog>}
      {details && <ReputationDialog title="Detalle de la operación" onClose={()=>setDetails(null)}>
        <SaleSummary row={details} />
        {details.state==='negotiating' && details.reservation && !readOnly && (
          details.direct_sale && details.chat_available
            ? <ChatSaleInventory chat={{id:details.chat_id,seller_id:userId}}
                article={articleOf(details)} userId={userId} canAct
                embeddedReservation={details.reservation} onInventoryChange={()=>{setDetails(null);refresh();}}
                onOpenConversation={()=>{setDetails(null);void openChat(details);}} />
            : <SaleSafetyPanel articleId={details.article_id} chatId={details.chat_id || null}
                canMarkDelivered onUpdated={() => { setDetails(null); refresh(); }} />
        )}
        {details.state==='negotiating' && !details.reservation && <p className="profile-row-metadata">Esta venta todavía no tiene una reserva para gestionar.</p>}
        {details.state==='negotiating' && details.chat_available && (readOnly || !details.reservation || !details.direct_sale) &&
          <button type="button" className="member-data-button" onClick={()=>{setDetails(null);void openChat(details);}}>
            <MessageCircle size={17} aria-hidden="true" /> Abrir conversación
          </button>}
      </ReputationDialog>}
      {decision && <PurchaseRequestDecision decision={decision} busy={busy} error={message}
        onClose={()=>{setDecision(null);setMessage('');}} onConfirm={decide} />}
      {rating && <RatingExperience article={articleOf(rating)} reservation={rating.reservation}
        onClose={()=>setRating(null)} onSubmitted={refresh} />}
    </section>
  </>;
}
