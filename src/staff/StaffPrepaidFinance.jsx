import { useEffect,useState } from 'react';
import { staffRpc } from './staffClient.js';

const sections={settings:'Configuración',accounts:'Saldos',ledger:'Movimientos',suspicious:'Eventos sospechosos',
  statistics:'Estadísticas',legacy_banner:'Banners anteriores',audit:'Auditoría'};
const fields={sidebar_impression:'Impresión menú lateral',sidebar_click:'Clic menú lateral',
  listing_impression:'Impresión lista',listing_click:'Clic lista',minimum_topup:'Recarga mínima COP',
  impression_window:'Ventana impresión (segundos)',click_window:'Ventana clic (segundos)',
  minute_limit:'Solicitudes por minuto',visitor_limit:'Emisiones por visitante y minuto'};
export default function StaffPrepaidFinance() {
  const [section,setSection]=useState('settings'),[data,setData]=useState(null),[form,setForm]=useState(null);
  const [reason,setReason]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false),[revision,setRevision]=useState(0);
  const [correction,setCorrection]=useState({owner:'',kind:'refund',amount:'',original:'',reason:''});
  useEffect(()=>{let active=true;staffRpc('staff_advertising_finance',{p_section:section}).then(result=>{
    if(!active)return;setData(result);setError('');
    if(section==='settings')setForm({...result,...result.rates});
  }).catch(err=>{if(active)setError(err.message);});return()=>{active=false;};},[section,revision]);
  const change=(key,value)=>setForm(previous=>({...previous,[key]:value}));
  const save=async event=>{event.preventDefault();if(busy)return;setBusy(true);setError('');
    try{await staffRpc('staff_advertising_settings',{p_config:form,p_reason:reason});setReason('');setRevision(v=>v+1);}
    catch(err){setError(err.message);}finally{setBusy(false);}};
  const correct=async event=>{event.preventDefault();if(busy)return;setBusy(true);setError('');
    try{await staffRpc('staff_advertising_correction',{p_owner:correction.owner,p_kind:correction.kind,
      p_amount:Number(correction.amount),p_original:correction.kind==='refund'?Number(correction.original):null,
      p_reason:correction.reason,p_reference:correction.reference||crypto.randomUUID()});
      setCorrection({owner:'',kind:'refund',amount:'',original:'',reason:''});setRevision(v=>v+1);}
    catch(err){setError(err.message);}finally{setBusy(false);}};
  const older=async()=>{if(busy||!Array.isArray(data)||!data.length)return;setBusy(true);
    try{const next=await staffRpc('staff_advertising_finance',{p_section:section,p_before:data.at(-1).id});setData([...data,...next]);}
    catch(err){setError(err.message);}finally{setBusy(false);}};
  const select=key=>{if(key===section)return;setData(null);setForm(null);setError('');setSection(key);};
  return <section aria-label="Finanzas publicitarias"><h2>Publicidad prepago</h2>
    <p>Solo fondos simulados en local. No hay recargas reales ni integración de pagos.</p>
    <div className="staff-actions">{Object.entries(sections).map(([key,label])=><button type="button" className="staff-button" key={key} aria-pressed={section===key} onClick={()=>select(key)}>{label}</button>)}</div>
    {error&&<p role="alert" className="staff-error">{error}</p>}
    {section==='settings'&&form&&<form onSubmit={save} className="staff-sponsor-editor">
      <label><input type="checkbox" disabled={!form.simulation_allowed} checked={form.enabled} onChange={e=>change('enabled',e.target.checked)} />Habilitar cobro simulado</label>
      {!form.simulation_allowed&&<p>La simulación requiere habilitación SQL exclusiva del entorno local.</p>}
      <p>Versión de tarifas {form.rate_version}. Una tarifa nueva requiere aceptación del anunciante.</p>
      <div className="staff-sponsor-fields">{Object.entries(fields).map(([key,label])=><label key={key}>{label}
        <input type="number" step="1" required min="1" value={form[key]} onChange={e=>change(key,Number(e.target.value))} /></label>)}</div>
      <label>Motivo del cambio<input required minLength={8} value={reason} onChange={e=>setReason(e.target.value)} /></label>
      <button className="staff-button staff-button-primary" disabled={busy}>Guardar configuración</button>
    </form>}
    {section!=='settings'&&data&&<div className="staff-sponsor-fields">
      {(Array.isArray(data)?data:[data]).map((row,index)=><article className="staff-item" key={row.id||row.owner_id||index}>
        <dl>{Object.entries(row).map(([key,value])=><div key={key}><dt className="staff-item-detail">{key}</dt>
          <dd style={{overflowWrap:'anywhere'}}>{typeof value==='object'?JSON.stringify(value):String(value??'—')}</dd></div>)}</dl>
      </article>)}
      {Array.isArray(data)&&!data.length&&<p>Sin registros.</p>}
    </div>}
    {['ledger','audit'].includes(section)&&Array.isArray(data)&&data.length>=50&&
      <button type="button" className="staff-button" disabled={busy} onClick={older}>Cargar anteriores</button>}
    {section==='accounts'&&<form onSubmit={correct} className="staff-sponsor-editor"><h3>Corrección financiera</h3>
      {['owner','amount','original','reason'].filter(key=>key!=='original'||correction.kind==='refund').map(key=><label key={key}>
        {{owner:'UUID del anunciante',amount:'Importe COP (ajuste negativo o positivo)',original:'ID del consumo original',reason:'Motivo'}[key]}
        <input required type={['amount','original'].includes(key)?'number':'text'} step="1" value={correction[key]}
          onChange={e=>setCorrection(p=>({...p,[key]:e.target.value,reference:p.reference||crypto.randomUUID()}))} /></label>)}
      <label>Tipo<select value={correction.kind} onChange={e=>setCorrection(p=>({...p,kind:e.target.value}))}>
        <option value="refund">Devolución</option><option value="adjustment">Ajuste</option></select></label>
      <button className="staff-button" disabled={busy}>Registrar corrección auditada</button>
    </form>}
    {section!=='settings'&&!data&&!error&&<p role="status">Cargando…</p>}
  </section>;
}
