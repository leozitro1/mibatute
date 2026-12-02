import {useCallback,useEffect,useState} from 'react';
import {staffRpc} from './staffClient';
import {formatCOP} from '../config/creditPricing.js';

const states={approved:'Aprobadas',pending:'Pendientes',declined:'Rechazadas',voided:'Anuladas',error:'Con error',reversed:'Reversadas'};
const labels={unknown_reference:'Referencia desconocida',reference_mismatch:'Referencia distinta',amount_mismatch:'Importe distinto',
 currency_mismatch:'Moneda distinta',transaction_conflict:'Transacción duplicada o distinta',unknown_status:'Estado desconocido',
 reversal_review:'Reversión para revisar',status_conflict:'Estados incompatibles'};
const empty={credits:'',price_cop:'',discount:'',sort_order:0,active:true,recommended:false};

export default function StaffCreditPackages() {
 const [data,setData]=useState(null),[form,setForm]=useState(empty);
 const [filter,setFilter]=useState(''),[page,setPage]=useState(0),[message,setMessage]=useState('');
 const [saving,setSaving]=useState(false),[pricing,setPricing]=useState('price');
 const refresh=useCallback(()=>staffRpc('staff_credit_package_payments',{p_state:filter||null,p_offset:page*25}),[filter,page]);
 useEffect(()=>{
  let active=true;
  refresh().then(value=>{if(active)setData(value);}).catch(error=>{if(active)setMessage(error.message);});
  return()=>{active=false;};
 },[refresh]);
 const set=(key,value)=>setForm(previous=>({...previous,[key]:value}));
 const choose=offer=>{setForm(offer?{...offer,discount:offer.discountPct}:empty);setPricing('price');};
 async function save(event) {
  event.preventDefault();
  setSaving(true);
  try {
   const credits=Number(form.credits);
   await staffRpc('staff_save_credit_package',{
    p_id:form.id||null,p_credits:credits,p_price:credits===1||pricing==='discount'?null:Number(form.price_cop),
    p_discount:credits!==1&&pricing==='discount'?Number(form.discount):null,p_active:form.active,
    p_recommended:form.recommended,p_sort:Number(form.sort_order),p_revision:form.revision||null,
   });
   setData(await refresh());choose(null);setMessage('Paquete guardado. Las órdenes existentes conservan sus condiciones.');
  } catch(error) {setMessage(error.message);}
  finally{setSaving(false);}
 }
 async function reviewReversal(id) {
  if (!window.confirm('¿Descontar los créditos de esta compra si consta que siguen sin utilizarse?')) return;
  setSaving(true);
  try {
   const result=await staffRpc('staff_reconcile_wompi_reversal',{p_issue:id});
   setData(await refresh());
   setMessage(result.resolution==='credits_removed'
    ? 'Reversión registrada con un único descuento.'
    : 'Sigue pendiente. No se pudo comprobar que los créditos de esta compra estén intactos.');
  } catch(error) {setMessage(error.message);}
  finally {setSaving(false);}
 }
 return <section className="staff-locations" aria-label="Paquetes y pagos">
  <h2>Paquetes y pagos de créditos</h2>
  <p>Las compras nuevas son pruebas Sandbox. Los ingresos de prueba se muestran por separado.</p>
  <ul>{data?.packages.map(offer=><li key={offer.id}>
   {offer.credits} créditos · {formatCOP(offer.totalCop)} COP · {offer.discountPct}% · {offer.available?'Activo':'No disponible'}
   {' · '}<button type="button" onClick={()=>choose(offer)}>Editar</button>
  </li>)}</ul>
  <h3>{form.id?'Editar paquete':'Crear paquete'}</h3>
  <form onSubmit={save}>
   <label>Créditos<input type="number" required min="1" max="1000" value={form.credits} onChange={event=>set('credits',event.target.value)}/></label>
   {Number(form.credits)===1?<p>Usa el precio individual de la configuración comercial.</p>:<>
    <label>Calcular por<select value={pricing} onChange={event=>setPricing(event.target.value)}><option value="price">Precio final</option><option value="discount">Descuento</option></select></label>
    {pricing==='price'?<label>Precio COP<input type="number" required min="1" max="20000000" value={form.price_cop??''} onChange={event=>set('price_cop',event.target.value)}/></label>
     :<label>Descuento %<input type="number" required min="0" max="99.99" step=".01" value={form.discount} onChange={event=>set('discount',event.target.value)}/></label>}
   </>}
   <label>Orden<input type="number" required min="0" max="10000" value={form.sort_order} onChange={event=>set('sort_order',event.target.value)}/></label>
   <label><input type="checkbox" checked={form.active} onChange={event=>set('active',event.target.checked)}/> Activo</label>
   <label><input type="checkbox" checked={form.recommended} onChange={event=>set('recommended',event.target.checked)}/> Recomendado</label>
   <button type="submit" disabled={saving}>Guardar paquete</button>
   {form.id&&<button type="button" onClick={()=>choose(null)}>Cancelar edición</button>}
  </form>
  {message&&<p role="status">{message}</p>}
  <h3>Compras y créditos acreditados</h3>
  <p>{Object.entries(states).map(([value,label])=>`${label} ${data?.counts[value]||0}`).join(' · ')}</p>
  <ul>{data?.statistics.map(row=><li key={`${row.package_id}/${row.credits}/${row.environment}`}>
   {row.credits} créditos {row.package_id?'':'(histórico)'} · {row.environment==='test'?'Sandbox':'Histórico real'} · {row.purchases} aprobadas · {row.credited} créditos acreditados · {formatCOP(row.revenue_cents/100)} COP
  </li>)}</ul>
  <label>Estado <select value={filter} onChange={event=>{setFilter(event.target.value);setPage(0);}}>
   <option value="">Todos</option>{Object.entries(states).map(([value,label])=><option key={value} value={value}>{label}</option>)}
  </select></label>
  <ul>{data?.orders.map(row=><li key={row.id} className="break-all">
   {new Date(row.created_at).toLocaleDateString('es-CO',{timeZone:'America/Bogota'})} · {row.credits} créditos · {formatCOP(row.amount_in_cents/100)} COP · {states[row.state]} · {row.reference}{row.transaction_id&&` · ${row.transaction_id}`}
  </li>)}</ul>
  {page>0&&<button type="button" onClick={()=>setPage(page-1)}>Anterior</button>}
  {data?.orders.length===25&&<button type="button" onClick={()=>setPage(page+1)}>Siguiente</button>}
  <h3>Incidencias de conciliación</h3>
  {data?.issues.length===0&&<p>Sin incidencias registradas.</p>}
  <ul>{data?.issues.map(row=><li key={row.id} className="break-all">
   {labels[row.reason]||row.reason} · {row.reference} · {row.transaction_id}
   {row.observed.expectedAmount!=null&&` · Esperado ${formatCOP(row.observed.expectedAmount/100)} COP`}
   {row.observed.receivedAmount!=null&&` · Recibido ${formatCOP(row.observed.receivedAmount/100)} ${row.observed.currency||''}`}
   {row.reason==='reversal_review'&&(row.resolved_at
    ? <p>Resuelta · créditos descontados</p>
    : <button type="button" disabled={saving} onClick={()=>reviewReversal(row.id)}>Revisar y conciliar</button>)}
  </li>)}</ul>
 </section>;
}
