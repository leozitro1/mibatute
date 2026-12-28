import {useContext,useState} from 'react';
import {supabase} from '../supabase/supabaseClient.js';
import {formatSalePrice} from '../config/salePrice.js';
import {offerAmount} from './offerAmount.js';
import './Offers.css';

import {OfferOptions} from './offerContext.js';
const date=value=>new Date(value).toLocaleString('es-CO',{dateStyle:'medium',timeStyle:'short',timeZone:'America/Bogota'});

export function OfferPrice({offer,children}){
 if(!offer || offer.retired || offer.active===false)return children;
 return <span className="offer-price"><small><s title="Precio original indicado por el vendedor"><span className="sr-only">Precio original indicado por el vendedor </span>{formatSalePrice(offer.original)}</s></small><strong>{formatSalePrice(offer.amount)}</strong></span>;
}

function Terms({price,value,change,options}){
 const [start]=useState(Date.now);
 const amount=offerAmount(price,value.rate);
 return <>
  <div className="offer-options">{['days','rates'].map(key=>{
   const days=key==='days';
   const field=days?'days':'rate';
   return <label key={key}>{days?'Plazo':'Descuento'}
    <select value={value[field]} onChange={e=>change({...value,[field]:Number(e.target.value)})}>
     {options[key].map(n=><option key={n} value={n}>{days && n===0 ? 'Hoy' : n+(days?' días':' %')}</option>)}
    </select>
   </label>;
  })}</div>
  {amount ? <p>{formatSalePrice(price)} − {value.rate} % → <strong>{formatSalePrice(amount)}</strong><br/>{value.days===0?'Se activa al guardar.':<>Activación estimada · {date(start+value.days*86400000)}</>}</p>
   : <p role="alert">Usa un precio entero que permita reducir al menos un peso.</p>}
 </>;
}
const defaults=options=>({days:options.days.find(day=>day>0)??0,rate:options.rates[0]});
export function CreateOffer({form,change}){
 const options=useContext(OfferOptions);
 if(!options?.enabled||form.mode!=='venta')return null;
 const update=offer=>change({...form,offer});
 return <div className="offer-editor">
  <label><input type="checkbox" checked={!!form.offer} onChange={e=>update(e.target.checked?defaults(options):null)}/> Descuento programado</label>
  {form.offer&&<><p>{form.offer.days===0?'El descuento se aplicará en cuanto publiques el producto.':'Si tu producto continúa disponible después del plazo seleccionado, aplicaremos automáticamente un descuento para ayudarte a venderlo.'}{options.email && ' Te notificaremos por correo electrónico cuando se active.'}</p>
  <Terms price={form.price} value={form.offer} change={update} options={options}/></>}
 </div>;
}
export function ManageOffer({article,onSaved}){
 const options=useContext(OfferOptions);
 const [offer,setOffer]=useState(article.sale_offer);
 const [draft,setDraft]=useState(null);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');

 if(!options||offer?.retired||(!options.enabled&&!offer))return null;
 async function save(value){
  setBusy(true);
  const result=await supabase.rpc('schedule_offer',{article_id:article.id,expected:article.price,delay_days:value?.days??null,percentage:value?.rate??null});
  setBusy(false);
  setError(result.error?.message||'');
  if(!result.error){
   setOffer(result.data);
   setDraft(null);
   onSaved?.();
  }
 }
 return <div className="offer-editor">
  {offer&&<p><strong>{offer.active?'Descuento activo':'Descuento programado'}</strong> · {date(offer.due)}<br/>{formatSalePrice(offer.original)} − {offer.rate} % → {formatSalePrice(offer.amount)}</p>}
  {!offer?.active&&<>
   {!offer && options.enabled && <p>
    Si tu artículo sigue disponible al terminar el plazo que elijas, aplicaremos el descuento automáticamente.
    {options.email && ' Te avisaremos por correo cuando se active el descuento y te enviaremos el nuevo precio.'}
   </p>}
   {draft?<><Terms price={article.price} options={options} value={draft} change={setDraft}/>
    <button type="button" disabled={busy||!offerAmount(article.price,draft.rate)} onClick={()=>save(draft)}>{draft.days===0?'Aplicar descuento ahora':'Guardar programación'}</button>
    <button type="button" disabled={busy} onClick={()=>setDraft(null)}>Cerrar</button></>
   :options.enabled&&<button type="button" disabled={busy} onClick={()=>setDraft(offer&&options.days.includes(offer.days)&&options.rates.includes(offer.rate)?offer:defaults(options))}>{offer?'Modificar programación':'Programar descuento'}</button>}
   {offer&&<button type="button" disabled={busy} onClick={()=>{if(window.confirm('¿Cancelar el descuento programado?'))save(null)}}>Cancelar programación</button>}
  </>}
  {error&&<p role="alert">{error}</p>}
 </div>;
}
