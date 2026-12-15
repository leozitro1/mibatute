import CreditPackageCards, {PackagePrice} from './CreditPackageCards.jsx';
import {creditLabel} from '../supabase/publicationCredits.js';
import {useCallback,useEffect,useRef,useState} from 'react';
import {Coins,X,RefreshCw,ExternalLink} from 'lucide-react';
import {hostedSandboxCheckoutUrl,loadWompiWidget,sandboxWidgetOptions} from './wompiWidget.js';
import WompiTopupHistory from './WompiTopupHistory.jsx';
import ContactButton from './ContactButton.jsx';
import {supabase} from '../supabase/supabaseClient';
import {LOCAL_WOMPI_SANDBOX} from '../config/availability.js';
import {WOMPI_MERCHANT_NOTICE} from '../config/paymentMerchant.js';
import {formatCOP} from '../config/creditPricing.js';
import {CREDIT_BALANCE_CHANGED} from './creditBalance.js';
import useCreditPackageCatalog from './useCreditPackageCatalog.js';

const recoveryKey=(uid,reference)=>`mercaremate:wompi:${uid}:${reference}`;

export default function WompiTopupDialog({onClose,onConfirmed,reference=null,transactionId=null,accountCredits=null,managed=false,initialOffer=null,onOrderChange,hosted=false}) {
 const enabled=LOCAL_WOMPI_SANDBOX||hosted;
 const {offers,error:catalogError,reload:reloadCatalog}=useCreditPackageCatalog(enabled&&!managed,hosted);
 const [selection,setSelection]=useState(()=>initialOffer?{offer:initialOffer,requestId:crypto.randomUUID()}:null);
 const [recoveryId,setRecoveryId]=useState('');
 const [data,setData]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [balance,setBalance]=useState(accountCredits?.balance ?? null),[balanceError,setBalanceError]=useState('');
 const confirmed=useRef(onConfirmed),orderChanged=useRef(onOrderChange),mounted=useRef(false),confirmation=useRef(null);
 const verification=useRef({reference,transactionId});
 confirmed.current=onConfirmed;
 orderChanged.current=onOrderChange;
 const request=useCallback(async(method='GET',body)=>{
  const {data:session}=await supabase.auth.getSession();
  if(!session?.session?.access_token)throw new Error('Inicia sesión para consultar o recargar créditos.');
  const target=verification.current;
  const query=new URLSearchParams();
  const key=recoveryKey(session.session.user.id,target.reference);
  if(method==='GET'&&target.reference){
   query.set('reference',target.reference);
   let saved;
   try{saved=localStorage.getItem(key);}catch{ /* storage unavailable */ }
   const id=target.transactionId||saved;
   if(id)query.set('transaction_id',id);
  }
  const response=await fetch(`/api/wompi-checkout${method==='GET'&&query.size?'?'+query:''}`,{method,headers:{Authorization:`Bearer ${session.session.access_token}`,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
  const result=await response.json();if(!response.ok||(!result.configured&&method==='GET'))throw new Error(result.error||'No se pudo consultar la recarga.');
  if(method==='GET'&&result.order?.transaction_id&&target.reference){
   try{localStorage.removeItem(key);}catch{ /* storage unavailable */ }
  }
  return result;
 },[]);
 const refresh=useCallback(async()=>{
  setBusy(true);setError('');
  try{const result=await request();if(!mounted.current)return;setData(result);
   if(result.order)orderChanged.current?.(result.order);
   if(Number.isFinite(result.balance))setBalance(result.balance);
   if(result.order?.state==='approved'&&confirmation.current!==result.order.reference){confirmation.current=result.order.reference;confirmed.current?.(result.balance);}
  }catch(err){if(mounted.current)setError(err.message);}finally{if(mounted.current)setBusy(false);}
 },[request]);
 useEffect(()=>{mounted.current=true;if(enabled&&reference)refresh();return()=>{mounted.current=false;};},[enabled,refresh,reference]);
 useEffect(()=>{
  if(!accountCredits?.id)return;
  let active=true,version=0;
  const changed=({detail})=>{
   if(detail?.uid!==accountCredits.id||!Number.isFinite(detail.saldo)||detail.saldo<0)return;
   version++;setBalance(detail.saldo);setBalanceError('');
  };
  window.addEventListener(CREDIT_BALANCE_CHANGED,changed);
  // Reuse the navbar balance; only read if its initial load was unavailable.
  if(!Number.isFinite(accountCredits.balance)){
   const initialVersion=version;
   void (async()=>{
    try{
     const {data:row,error:readError}=await supabase.from('cupos').select('saldo').eq('usuario_id',accountCredits.id).maybeSingle();
     if(!active||version!==initialVersion)return;
     if(readError)throw readError;
     setBalance(Number(row?.saldo ?? 0));
    }catch{if(active&&version===initialVersion)setBalanceError('No se pudo consultar tu saldo. Cierra y vuelve a abrir esta ventana para reintentar.');}
   })();
  }
  return()=>{active=false;window.removeEventListener(CREDIT_BALANCE_CHANGED,changed);};
 },[accountCredits]);
 useEffect(()=>{const close=event=>{if(event.key==='Escape')onClose();};document.addEventListener('keydown',close);return()=>document.removeEventListener('keydown',close);},[onClose]);
 const prepare=async()=>{
  if(!selection||busy)return;
  const {offer,requestId}=selection;
  setBusy(true);setError('');
  try{
   const result=await request('POST',{packageId:offer.id,requestId,revision:offer.revision,totalCop:offer.totalCop,listCop:offer.listCop});
   if(!mounted.current)return;
   verification.current={reference:result.order.reference,transactionId:null};
   setData(result);setSelection(null);
   if(result.order)orderChanged.current?.(result.order);
  }catch(err){if(mounted.current)setError(err.message);}
  finally{if(mounted.current)setBusy(false);}
 };
 const chooseAgain=()=>{
  if(managed){onClose();return;}
  verification.current={reference:null,transactionId:null};
  setRecoveryId('');setSelection(null);setData(null);setError('');reloadCatalog();
 };
 const inspect=order=>{
  setRecoveryId('');
  verification.current={reference:order.reference,transactionId:order.transaction_id};
  setSelection(null);
  void refresh();
 };
 const openSandbox=async()=>{
  setBusy(true);setError('');
  try{
   if(hosted){window.location.assign(hostedSandboxCheckoutUrl(data.checkoutUrl));return;}
   const options=sandboxWidgetOptions(data.checkoutUrl);
   const Widget=await loadWompiWidget();
   if(!mounted.current)return;
   const uid=data.order.usuario_id;
   new Widget(options).open(result=>{
    const id=result?.transaction?.id;
    if(id){
     try{localStorage.setItem(recoveryKey(uid,options.reference),id);}catch{ /* storage unavailable */ }
    }
    if(!mounted.current||verification.current.reference!==options.reference)return;
    if(id){verification.current={reference:options.reference,transactionId:id};void refresh();}
    else setBusy(false);
   });
  }catch(err){if(mounted.current){setError(err.message);setBusy(false);}}
 };
 useEffect(()=>{
  if(!enabled)return;
  const retry=()=>{if(verification.current.reference&&verification.current.transactionId)void refresh();};
  window.addEventListener('online',retry);
  return()=>window.removeEventListener('online',retry);
 },[enabled,refresh]);
 const order=data?.order;
 const approved=order?.state==='approved';
 const submitted=order&&verification.current.reference===order.reference&&verification.current.transactionId;
 const payable=order?.state==='pending'&&!submitted&&data.checkoutUrl&&Date.parse(order.expires_at)>Date.now();
 const status={approved:'Pago aprobado',pending:'Pago pendiente',declined:'Pago rechazado',voided:'Pago anulado',
  error:'El pago no pudo completarse',reversed:'Pago reversado'}[order?.state];
 return <div className="marketplace-overlay fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
  <section role="dialog" aria-modal="true" aria-labelledby="wompi-topup-title" className="marketplace-surface marketplace-modal relative w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-lg bg-white p-5 shadow-xl" onClick={event=>event.stopPropagation()}>
   <button type="button" aria-label="Cerrar recarga" onClick={onClose} className="site-icon-close inline-flex items-center justify-center absolute right-2 top-2 h-11 w-11 text-gray-500"><X size={20}/></button>
   <h2 id="wompi-topup-title" className="pr-9 text-lg font-black text-gray-800">{accountCredits?'Mis créditos':'Recargar créditos'}</h2>
   {hosted&&<p role="note" className="my-3 text-sm font-semibold text-forest-green">Wompi Sandbox · Sin dinero real. El saldo y los recibos son de prueba y están separados de tu cuenta comercial.</p>}
   {accountCredits&&<div className="my-4 rounded-2xl border border-green-100 bg-green-50 p-4">
    <p className="flex items-center gap-2 text-sm font-semibold text-green-900"><Coins size={20} aria-hidden="true"/>Créditos disponibles</p>
    {balanceError?<p role="alert" className="mt-2 text-sm text-red-700">{balanceError}</p>:<p role="status" className="mt-2 text-3xl font-black text-green-900">{balance===null?'Consultando…':balance}</p>}
   </div>}
   {!enabled?<p className="my-4 text-sm text-gray-600">Puedes consultar tu saldo y el historial de compras.</p>:<>
    {error&&<p role="alert" className="my-3 text-sm text-red-700">{error}</p>}
    {selection?<div className="my-4 rounded-xl border border-gray-200 p-4">
     <h3 className="mb-3 font-bold">Confirma la compra de {creditLabel(selection.offer.credits)}</h3>
     {selection.offer.recommended&&<p className="mb-2 text-xs font-semibold text-amber-800">Paquete recomendado</p>}
     <PackagePrice offer={selection.offer}/>
     {!hosted&&<p className="mt-3 text-sm">Tus créditos nunca vencen. Úsalos para publicar, renovar o destacar. Vende sin comisiones ni cobros recurrentes.</p>}
     <p className="mt-2 text-xs text-gray-600">Pago de prueba sin dinero real. {WOMPI_MERCHANT_NOTICE}</p>
     <div className="mt-4 flex flex-wrap gap-3">
      <button type="button" onClick={chooseAgain} disabled={busy} className="min-h-11 font-semibold text-forest-green">Volver a paquetes</button>
      <button type="button" onClick={prepare} disabled={busy} className="min-h-11 rounded-lg bg-forest-green px-4 text-sm font-semibold text-white disabled:opacity-50">Confirmar compra</button>
     </div>
    </div>:order?<div className="my-4 rounded-xl border border-gray-200 p-4 text-sm">
     <h3 role="status" className="font-bold">{status}</h3>
     <p>{creditLabel(order.credits)} · {formatCOP(order.amount_in_cents/100)} COP</p>
     {payable&&<p className="mt-2 text-xs text-gray-600">Pago de prueba sin dinero real. {WOMPI_MERCHANT_NOTICE}</p>}
     {approved&&<p>{hosted?'Saldo de prueba':'Saldo actual'}: {data.balance} créditos.</p>}
     {hosted&&data.receipt&&<details className="mt-2"><summary>Recibo de prueba</summary><p>{data.receipt}</p></details>}
     {order.state==='pending'&&order.transaction_id&&<p>Estamos esperando la confirmación de Wompi. No repitas el pago.</p>}
     <p className="break-all">Referencia: {order.reference}</p>
     <div className="mt-3 flex flex-wrap gap-3">
      {payable&&<button type="button" disabled={busy} onClick={openSandbox} className="flex min-h-11 items-center gap-2 rounded-lg bg-forest-green px-4 font-semibold text-white disabled:opacity-50"><ExternalLink size={16}/>Continuar en Wompi</button>}
      <button type="button" disabled={busy} onClick={refresh} className="flex min-h-11 items-center gap-2 font-semibold text-forest-green"><RefreshCw size={16}/>Verificar estado</button>
      <button type="button" disabled={busy} onClick={chooseAgain} className="min-h-11 font-semibold text-forest-green">Ver paquetes</button>
     </div>
     {order.state==='pending'&&!order.transaction_id&&<details className="mt-3">
      <summary className="cursor-pointer font-semibold text-forest-green">Ya pagué</summary>
      <form className="mt-2 space-y-2" onSubmit={event=>{
       event.preventDefault();
       verification.current={reference:order.reference,transactionId:recoveryId.trim()};
       void refresh();
      }}>
       <label htmlFor="wompi-recovery-id">Identificador de transacción de Wompi</label>
       <input id="wompi-recovery-id" className="block w-full min-w-0 rounded-lg border border-gray-300 p-2"
        value={recoveryId} onChange={event=>setRecoveryId(event.target.value)} pattern={String.raw`[a-zA-Z0-9_\-]+`} maxLength={100} required/>
       <button type="submit" disabled={busy} className="min-h-11 font-semibold text-forest-green">Consultar transacción</button>
      </form>
     </details>}
    </div>:managed&&reference?<div className="my-4 text-sm">
     {busy||!error?<p role="status">Consultando el estado de la recarga…</p>
       :<button type="button" className="min-h-11 font-semibold text-forest-green" onClick={refresh}>Volver a verificar</button>}
    </div>:catalogError?<p role="alert">{catalogError} <button type="button" onClick={reloadCatalog}>Reintentar</button></p>
     :offers?<CreditPackageCards offers={offers} disabled={busy} onSelect={offer=>{setError('');setSelection({offer,requestId:crypto.randomUUID()});}}/>
     :<p role="status">Consultando paquetes…</p>}
   </>}
   {!managed&&<WompiTopupHistory hosted={hosted} environment={enabled?'test':'prod'} updatedAt={order} onInspect={enabled&&!busy?inspect:null}/>}
   {(!enabled||order)&&<ContactButton className="text-sm font-semibold text-forest-green underline" subject="Consulta sobre recargas">Ayuda con recargas</ContactButton>}
  </section>
 </div>;
}
