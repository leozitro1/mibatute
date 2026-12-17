import StaffPrepaidFinance from './StaffPrepaidFinance.jsx';
import StaffPrepaidCampaign from './StaffPrepaidCampaign.jsx';
import { lazy,Suspense,useEffect,useRef,useState } from 'react';
import { ArrowLeft,ArrowRight,BarChart3,Pause,Pencil,Play,Plus,RefreshCw,X } from 'lucide-react';
import { staffRpc } from './staffClient.js';
import StaffSponsorEditor from './StaffSponsorEditor.jsx';
import { ctr,SPONSOR_STATES,sponsorCoverage } from '../sponsors/model.js';
import { sponsorPlacementLabel } from '../sponsors/listingCampaign.js';
import StaffSponsorReport,{SponsorPerformance} from './SponsorPerformance.jsx';

const date=value=>value?new Date(value).toLocaleString('es-CO',{dateStyle:'short',timeStyle:'short',timeZone:'America/Bogota'}):'Sin límite';
const StaffAdvertisingRequests=lazy(()=>import('./StaffAdvertisingRequests.jsx'));
export default function StaffSponsors({query,revision,onReady,onAccessExpired}) {
  const [view,setView]=useState('campaigns');
  const [data,setData]=useState(null),[pagination,setPagination]=useState({query,page:1}),[days,setDays]=useState(30),[placement,setPlacement]=useState(''),[state,setState]=useState('');
  const page=pagination.query===query?pagination.page:1;
  const setPage=value=>setPagination({query,page:value});
  const [busy,setBusy]=useState(true),[error,setError]=useState(''),[editor,setEditor]=useState(null),[action,setAction]=useState(null),[refresh,setRefresh]=useState(0);
  const [report,setReport]=useState(null);
  const request=useRef(null),dialog=useRef(null),inFlight=useRef(false);
  useEffect(()=>{
    if(view!=='campaigns')return;
    let active=true;const key=JSON.stringify([query,revision,page,days,placement,state,refresh]);
    if(request.current?.key!==key)request.current={key,promise:staffRpc('staff_sponsor_dashboard',{p_search:query,p_page:page,p_days:days,p_placement:placement,p_state:state})};
    request.current.promise.then(result=>{if(active){setData(result);setError('');setBusy(false);onReady();}}).catch(err=>{if(active){setError(err.message);setBusy(false);if(err.code==='42501')onAccessExpired('Acceso no autorizado.');}});
    return()=>{active=false;};
  },[query,revision,page,days,placement,state,refresh,onReady,onAccessExpired,view]);
  useEffect(()=>{if(action&&!dialog.current.open)dialog.current.showModal();},[action]);
  const filter=(setter,value)=>{setBusy(true);setError('');setter(value);setPage(1);};
  const reload=()=>{setBusy(true);setError('');setRefresh(previous=>previous+1);};
  const toggle=async event=>{
    event.preventDefault();if(inFlight.current)return;inFlight.current=true;setBusy(true);setError('');
    try {
      await staffRpc('staff_save_sponsor',{p_id:action.id,p_data:{...action,activo:!action.activo},p_version:action.updated_at});
      setAction(null);onReady();reload();
    } catch(err){setError(err.message);setBusy(false);}finally{inFlight.current=false;}
  };
  return <><div className="staff-actions" role="tablist" aria-label="Publicidad"><button type="button" role="tab" aria-selected={view==='campaigns'} className="staff-button" onClick={()=>{setView('campaigns');if(view!=='campaigns')reload();}}>Campañas</button><button type="button" role="tab" aria-selected={view==='finance'} className="staff-button" onClick={()=>setView('finance')}>Finanzas publicitarias</button><button type="button" role="tab" aria-selected={view==='requests'} className="staff-button" onClick={()=>setView('requests')}>Solicitudes de pauta</button></div>
    {view==='finance'?<StaffPrepaidFinance />:view==='requests'?<Suspense fallback={<p role="status">Cargando solicitudes...</p>}><StaffAdvertisingRequests query={query} revision={revision} onReady={onReady} onAccessExpired={onAccessExpired} onCampaign={campaign=>{setView('campaigns');if(campaign.billing_model!=='prepaid')setEditor(campaign);reload();}}/></Suspense>:<section aria-label="Gestión de campañas">
    <div className="sponsor-campaign-intro"><div><h2>Rendimiento de tus campañas</h2><p>Revisa qué anuncios se ven, cuáles reciben clics y cuándo conviene ajustar su contenido.</p></div><button type="button" className="staff-button" disabled={busy} onClick={reload}><RefreshCw size={16} />Actualizar cifras</button></div>
    <div className="staff-filters"><div><label htmlFor="sponsors-slot">Espacio publicitario</label><select id="sponsors-slot" value={placement} onChange={event=>filter(setPlacement,event.target.value)}><option value="">Todos los espacios</option><option value="footer">Menú lateral</option><option value="listing">Lista de productos</option></select></div><div><label htmlFor="sponsors-state">Estado de campaña</label><select id="sponsors-state" value={state} onChange={event=>filter(setState,event.target.value)}><option value="">Todos los estados</option>{Object.entries(SPONSOR_STATES).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></div><div><label htmlFor="sponsors-period">Período</label><select id="sponsors-period" value={days} onChange={event=>filter(setDays,Number(event.target.value))}><option value={7}>Últimos 7 días</option><option value={30}>Últimos 30 días</option><option value={90}>Últimos 90 días</option></select></div></div>
    <div className="staff-sponsor-toolbar"><span role="status">{data?.total??0} campañas · {data?.active??0} activas</span><button type="button" className="staff-button staff-button-primary" onClick={()=>setView('requests')}><Plus size={17} />Revisar solicitudes</button></div>
    {error&&!action&&<p role="alert" className="staff-error">{error}</p>}{busy&&<p role="status" className="staff-item-detail">Actualizando campañas...</p>}
    {data&&!busy&&!error&&<>
      <SponsorPerformance data={data} days={days} />
      <table className="staff-table staff-sponsor-table"><thead><tr><th>Campaña</th><th>Estado / vigencia</th><th>Impresiones</th><th>Clics</th><th>CTR</th><th>Acciones</th></tr></thead><tbody>{data.rows.filter(row=>row.placement!=='hero').map(row=><tr key={row.id}><td><button type="button" className="staff-item staff-article-link" aria-label={`Ver estadísticas: ${row.texto}`} onClick={()=>setReport(row)}>{row.imagen_url&&<img src={row.imagen_url} alt="" />}<span><strong className="staff-item-title">{row.texto}</strong><span className="staff-item-detail">{sponsorPlacementLabel(row.placement)} · {row.brand||`${Math.max(1,row.creative_assets?.length||0)} imágenes`}</span><span className="staff-item-detail staff-sponsor-coverage" title={sponsorCoverage(row)}>{sponsorCoverage(row)}</span></span></button></td><td data-label="Estado / vigencia"><span className={`sponsor-campaign-state is-${row.billing_model==='prepaid'?row.prepaid_state:row.request_id&&!row.payment_confirmed_at?'unpaid':row.campaign_state}`}>{row.billing_model==='prepaid'?({active:'Habilitada',admin_paused:'Pausada por administración',advertiser_paused:'Pausada por anunciante',finished:'Finalizada'})[row.prepaid_state]:row.request_id&&!row.payment_confirmed_at?'Pendiente de pago':SPONSOR_STATES[row.campaign_state]}</span><span className="staff-item-detail">{row.billing_model==='prepaid'?'Prepago':row.starts_at?date(row.starts_at):'Desde ahora'}</span><span className="staff-item-detail">{row.billing_model!=='prepaid'&&date(row.ends_at)}</span></td><td data-label="Impresiones">{row.period_impressions}</td><td data-label="Clics">{row.period_clicks}</td><td data-label="CTR">{ctr(row.period_impressions,row.period_clicks)}</td><td><div className="staff-actions staff-report-actions"><button type="button" className="staff-button" onClick={()=>setReport(row)}><BarChart3 size={16} />Estadísticas</button>{row.billing_model==='prepaid'?<StaffPrepaidCampaign row={row} onChanged={reload} />:row.request_id?null:<button type="button" className="staff-icon-button" title="Editar campaña" aria-label={`Editar ${row.texto}`} onClick={()=>setEditor(row)}><Pencil size={17} /></button>}{row.billing_model!=='prepaid'&&<button type="button" className="staff-icon-button" title={row.activo?'Pausar campaña':'Activar campaña'} aria-label={row.activo?'Pausar campaña':'Activar campaña'} disabled={busy} onClick={()=>{if(row.request_id&&!row.payment_confirmed_at){setEditor(row);return;}setAction(row);setError('');}}>{row.activo?<Pause size={17} />:<Play size={17} />}</button>}</div></td></tr>)}</tbody></table>
      {!data.rows.length&&<p className="staff-empty">No hay campañas que coincidan.</p>}
      {data.pageCount>1&&<nav className="staff-pagination" aria-label="Paginación de campañas"><button type="button" className="staff-icon-button" aria-label="Campañas anteriores" title="Anterior" disabled={busy||data.page<=1} onClick={()=>{setBusy(true);setPage(data.page-1);}}><ArrowLeft size={17} /></button><span>{data.page} / {data.pageCount}</span><button type="button" className="staff-icon-button" aria-label="Campañas siguientes" title="Siguiente" disabled={busy||data.page>=data.pageCount} onClick={()=>{setBusy(true);setPage(data.page+1);}}><ArrowRight size={17} /></button></nav>}
      <p className="staff-sponsor-measurement-note">Medición orientativa por carga de página · hora de Colombia</p>
    </>}
    {editor&&<StaffSponsorEditor key={editor.id||'new'} campaign={editor.id?editor:null} onClose={()=>setEditor(null)} onSaved={()=>{setEditor(null);onReady();reload();}} />}
    {report&&<StaffSponsorReport campaign={report} initialDays={days} onClose={()=>setReport(null)} onAccessExpired={onAccessExpired} />}
    {action&&<dialog ref={dialog} className="staff-modal" aria-labelledby="sponsor-toggle-title" onCancel={event=>{event.preventDefault();if(!busy)setAction(null);}}><form onSubmit={toggle}><div className="staff-modal-heading"><h2 id="sponsor-toggle-title">{action.activo?'Pausar campaña':'Activar campaña'}</h2><button type="button" className="site-icon-close inline-flex items-center justify-center staff-icon-button" aria-label="Cerrar acción de campaña" title="Cerrar" disabled={busy} onClick={()=>setAction(null)}><X size={17} /></button></div><p>{action.texto}</p>{error&&<p role="alert" className="staff-error">{error}</p>}<button type="submit" className="staff-button staff-button-primary" disabled={busy}>Confirmar</button></form></dialog>}
  </section>}</>;
}
