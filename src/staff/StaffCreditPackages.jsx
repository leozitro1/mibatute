import {useCallback,useEffect,useState} from 'react';
import { ChevronDown, CreditCard } from 'lucide-react';
import {staffRpc} from './staffClient';
import {formatCOP} from '../config/creditPricing.js';
import StaffSettingsPanel from './StaffSettingsPanel.jsx';
import StaffBulkCreditGift from './StaffBulkCreditGift.jsx';

const states={approved:'Aprobadas',pending:'Pendientes',declined:'Rechazadas',voided:'Anuladas',error:'Con error',reversed:'Reversadas'};
const orderStates={approved:'Aprobada',pending:'Pendiente',declined:'Rechazada',voided:'Anulada',error:'Con error',reversed:'Reversada'};
const labels={unknown_reference:'Referencia desconocida',reference_mismatch:'Referencia distinta',amount_mismatch:'Importe distinto',
 currency_mismatch:'Moneda distinta',transaction_conflict:'Transacción duplicada o distinta',unknown_status:'Estado desconocido',
 reversal_review:'Reversión para revisar',status_conflict:'Estados incompatibles'};
const empty={credits:'',price_cop:'',discount:'',sort_order:0,active:true,recommended:false};
const dateFormat=new Intl.DateTimeFormat('es-CO',{dateStyle:'medium',timeZone:'America/Bogota'});

export default function StaffCreditPackages() {
 const [data,setData]=useState(null),[form,setForm]=useState(empty);
 const [filter,setFilter]=useState(''),[page,setPage]=useState(0),[message,setMessage]=useState('');
 const [saving,setSaving]=useState(false),[pricing,setPricing]=useState('price');
 const [loadedPage,setLoadedPage]=useState(null);
 const refresh=useCallback(()=>staffRpc('staff_credit_package_payments',{p_state:filter||null,p_offset:page*25}),[filter,page]);
 useEffect(()=>{
  let active=true;
  refresh().then(value=>{
   if(active){setData(value);setLoadedPage({filter,page});}
  }).catch(error=>{if(active)setLoadedPage({filter,page,error:error.message});});
  return()=>{active=false;};
 },[refresh,filter,page]);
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
 const loading=loadedPage?.filter!==filter || loadedPage?.page!==page;
 const orders=loading||loadedPage?.error?[]:data?.orders||[];
 return <StaffSettingsPanel title="Paquetes, pagos y créditos" icon={CreditCard}>
  <form onSubmit={save} className="staff-settings-stack staff-package-form">
   <label className="staff-settings-field">Paquete<select value={form.id||''} disabled={saving} onChange={event=>choose(data?.packages.find(offer=>offer.id===event.target.value))}>
    <option value="">Crear paquete</option>
    {data?.packages.map(offer=><option key={offer.id} value={offer.id}>
     {offer.credits} créditos · {formatCOP(offer.totalCop)} COP · {offer.discountPct}% de descuento{!offer.available&&' · No disponible'}
    </option>)}
   </select></label>
   <fieldset disabled={saving} className="staff-settings-fields">
    <legend>{form.id?'Editar paquete':'Nuevo paquete'}</legend>
    <label className="staff-settings-number staff-settings-short">Créditos<input type="number" required min="1" max="1000" value={form.credits} onChange={event=>set('credits',event.target.value)}/></label>
    {Number(form.credits)!==1&&<>
     <label className="staff-settings-short">Calcular por<select value={pricing} onChange={event=>setPricing(event.target.value)}><option value="price">Precio final</option><option value="discount">Descuento</option></select></label>
     {pricing==='price'?<label className="staff-settings-number staff-settings-short">Precio (COP)<input type="number" required min="1" max="20000000" value={form.price_cop??''} onChange={event=>set('price_cop',event.target.value)}/></label>
      :<label className="staff-settings-number staff-settings-short">Descuento (%)<input type="number" required min="0" max="99.99" step=".01" value={form.discount} onChange={event=>set('discount',event.target.value)}/></label>}
    </>}
    <label className="staff-settings-number staff-settings-short">Orden<input type="number" required min="0" max="10000" value={form.sort_order} onChange={event=>set('sort_order',event.target.value)}/></label>
   </fieldset>
   {Number(form.credits)===1&&<p className="staff-settings-subtle">El precio de un crédito se define en Configuración comercial.</p>}
   <div className="staff-settings-actions staff-package-actions">
    <div className="staff-package-options">
    <label className="staff-settings-check"><input type="checkbox" disabled={saving} checked={form.active} onChange={event=>set('active',event.target.checked)}/> Activo</label>
    <label className="staff-settings-check"><input type="checkbox" disabled={saving} checked={form.recommended} onChange={event=>set('recommended',event.target.checked)}/> Recomendado</label>
    </div>
    <div className="staff-package-buttons">
    <button className="staff-button staff-button-primary" type="submit" disabled={saving}>{saving?'Guardando…':'Guardar paquete'}</button>
    {form.id&&<button className="staff-button" type="button" disabled={saving} onClick={()=>choose(null)}>Cancelar edición</button>}
    </div>
   </div>
  </form>
  <div className="staff-package-tools">
  <StaffBulkCreditGift />
  <details className="staff-settings-disclosure">
   <summary>Historial de pagos <ChevronDown size={16} aria-hidden="true" /></summary>
   <div className="staff-settings-stack">
    <p className="staff-settings-subtle">Las compras nuevas se hacen en Sandbox. Los ingresos de prueba se muestran por separado.</p>
    {data&&<ul className="staff-settings-counts staff-payment-counts" aria-label="Totales por estado">{Object.entries(states).map(([value,label])=><li key={value}>{label} <strong>{data.counts[value]||0}</strong></li>)}</ul>}
    <label className="staff-settings-field staff-settings-filter">Estado<select value={filter} disabled={saving} onChange={event=>{setFilter(event.target.value);setPage(0);}}>
     <option value="">Todos</option>{Object.entries(states).map(([value,label])=><option key={value} value={value}>{label}</option>)}
    </select></label>
    {loading ? <p role="status">Cargando pagos…</p> : loadedPage?.error ? <p className="staff-settings-feedback" role="alert">{loadedPage.error}</p> : (orders.length ? <ul className="staff-settings-rows">{orders.map(row=><li key={row.id}>
     <details className="staff-settings-record staff-payment-record">
      <summary><strong>{formatCOP(row.amount_in_cents/100)} COP</strong><span>{row.credits} créditos</span><span className="staff-payment-status" data-status={row.state}>{orderStates[row.state]||row.state}</span>
       <time dateTime={row.created_at}>{dateFormat.format(new Date(row.created_at))}</time><ChevronDown size={14} aria-hidden="true" /></summary>
      <dl><dt>Entorno</dt><dd>{row.environment==='test'?'Sandbox':'Histórico real'}</dd><dt>Referencia</dt><dd>{row.reference}</dd>
       {row.transaction_id&&<><dt>Transacción</dt><dd>{row.transaction_id}</dd></>}</dl>
     </details>
    </li>)}</ul> : <p role="status">No hay pagos en esta página.</p>)}
    {(page>0||orders.length===25)&&<div className="staff-settings-actions">
     {page>0&&<button className="staff-button" type="button" disabled={loading||saving} onClick={()=>setPage(page-1)}>Anterior</button>}
     <span>Página {page+1}</span>
     {orders.length===25&&<button className="staff-button" type="button" disabled={saving} onClick={()=>setPage(page+1)}>Siguiente</button>}
    </div>}
   </div>
  </details>
  <details className="staff-settings-disclosure">
   <summary>Créditos acreditados e ingresos <ChevronDown size={16} aria-hidden="true" /></summary>
   {data?.statistics.length===0&&<p>Sin compras registradas.</p>}
   <ul className="staff-settings-rows staff-package-statistics">{data?.statistics.map(row=><li key={`${row.package_id}/${row.credits}/${row.environment}`}>
    <div><strong>{row.credits} créditos {row.package_id?'':'(paquete histórico)'}</strong><small>{row.environment==='test'?'Sandbox':'Histórico real'}</small></div>
    <dl><div><dt>Aprobadas</dt><dd>{row.purchases}</dd></div><div><dt>Acreditados</dt><dd>{row.credited}</dd></div><div><dt>Ingresos</dt><dd>{formatCOP(row.revenue_cents/100)} COP</dd></div></dl>
   </li>)}</ul>
  </details>
  <details className="staff-settings-disclosure">
   <summary>Incidencias de conciliación <ChevronDown size={16} aria-hidden="true" /></summary>
   {data?.issues.length===0&&<p>Sin incidencias registradas.</p>}
   <ul className="staff-settings-rows">{data?.issues.map(row=><li key={row.id}>
    <details className="staff-settings-record">
     <summary><strong>{labels[row.reason]||row.reason}</strong><time dateTime={row.created_at}>{dateFormat.format(new Date(row.created_at))}</time>
      {row.reason==='reversal_review'&&<span>{row.resolved_at?'Resuelta':'Pendiente'}</span>}<ChevronDown size={14} aria-hidden="true" /></summary>
     <dl><dt>Referencia</dt><dd>{row.reference||'Sin referencia'}</dd><dt>Transacción</dt><dd>{row.transaction_id||'Sin código'}</dd>
      {row.observed?.expectedAmount!=null&&<><dt>Importe esperado</dt><dd>{formatCOP(row.observed.expectedAmount/100)} COP</dd></>}
      {row.observed?.receivedAmount!=null&&<><dt>Importe recibido</dt><dd>{formatCOP(row.observed.receivedAmount/100)} {row.observed.currency}</dd></>}</dl>
     {row.reason==='reversal_review'&&(row.resolved_at
      ? <p>Créditos descontados.</p>
      : <button className="staff-button" type="button" disabled={saving} onClick={()=>reviewReversal(row.id)}>Revisar y conciliar</button>)}
    </details>
   </li>)}</ul>
  </details>
  </div>
  {message&&<p className="staff-settings-feedback" role="status">{message}</p>}
 </StaffSettingsPanel>;
}
