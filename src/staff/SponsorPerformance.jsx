import { useEffect,useRef,useState } from 'react';
import { Eye,MousePointerClick,TrendingUp,X } from 'lucide-react';
import { ctr } from '../sponsors/model.js';
import { staffRpc } from './staffClient.js';
import { sponsorPlacementLabel } from '../sponsors/listingCampaign.js';
import './SponsorPerformance.css';

const number=value=>new Intl.NumberFormat('es-CO').format(Number(value)||0);
const dayLabel=value=>new Intl.DateTimeFormat('es-CO',{day:'numeric',month:'short',timeZone:'America/Bogota'}).format(new Date(`${value}T12:00:00-05:00`));

export function SponsorPerformance({data,days,detail=false}) {
  const [metric,setMetric]=useState('impressions');
  const trend=data.trend||[],totals=data.totals||{},peak=Math.max(0,...trend.map(day=>Number(day[metric]))),max=Math.max(1,peak);
  const empty=!Number(totals.impressions)&&!Number(totals.clicks);
  return <div className="sponsor-performance">
    <dl className="sponsor-performance-numbers">
      <div><dt><Eye size={18} />Impresiones</dt><dd>{number(totals.impressions)}</dd><p>Veces que se vio el anuncio</p></div>
      <div><dt><MousePointerClick size={18} />Clics al enlace</dt><dd>{number(totals.clicks)}</dd><p>Interés en visitar al anunciante</p></div>
      <div><dt><TrendingUp size={18} />Tasa de clics</dt><dd>{ctr(totals.impressions,totals.clicks)}</dd><p>Clics ÷ impresiones · CTR</p></div>
    </dl>
    <div className="sponsor-performance-chart-heading"><h3>Evolución diaria</h3><div className="sponsor-performance-switch" aria-label="Métrica de la gráfica">{[['impressions','Impresiones'],['clicks','Clics']].map(([key,label])=><button type="button" key={key} aria-pressed={metric===key} onClick={()=>setMetric(key)}>{label}</button>)}</div></div>
    {empty&&<p className="sponsor-performance-empty">Aún no hay actividad registrada en estos {days} días. Las cifras aparecerán cuando el anuncio reciba impresiones o clics de visitas que permitan la medición.</p>}
    <figure className="sponsor-performance-chart">
      <figcaption>{metric==='impressions'?'Impresiones':'Clics'} · últimos {days} días · máximo diario: {number(peak)}</figcaption>
      <div className="sponsor-performance-scroll"><div className={`sponsor-performance-bars is-${metric}`} style={{minWidth:Math.max(240,trend.length*12)}} aria-label={`Evolución diaria de ${metric==='impressions'?'impresiones':'clics'}`}>
        {trend.map(day=><div key={day.day} title={`${dayLabel(day.day)}: ${number(day.impressions)} impresiones, ${number(day.clicks)} clics`}><span style={{height:`${Number(day[metric])/max*100}%`}} /></div>)}
      </div></div><div className="sponsor-performance-range"><span>{trend[0]&&dayLabel(trend[0].day)}</span><span>{trend.at(-1)&&dayLabel(trend.at(-1).day)}</span></div>
    </figure>
    <details className="sponsor-performance-help"><summary>Cómo se cuentan estas cifras</summary><p>Una impresión requiere que al menos la mitad del anuncio permanezca visible durante un segundo, con la pestaña activa. Cada anuncio cuenta como máximo una impresión y un clic por carga de página. Un clic rápido también cuenta como impresión.</p><p>Las cifras son orientativas: se respeta la preferencia de medición y los bloqueadores pueden reducir los registros. No representan personas únicas ni compras en la web externa. Los envíos se agrupan y pueden tardar unos segundos.</p></details>
    {detail&&<details className="sponsor-performance-help"><summary>Ver cifras por día</summary><table className="staff-table"><thead><tr><th>Fecha</th><th>Impresiones</th><th>Clics</th><th>CTR</th></tr></thead><tbody>{[...trend].reverse().map(day=><tr key={day.day}><td>{dayLabel(day.day)}</td><td data-label="Impresiones">{number(day.impressions)}</td><td data-label="Clics">{number(day.clicks)}</td><td data-label="CTR">{ctr(day.impressions,day.clicks)}</td></tr>)}</tbody></table></details>}
  </div>;
}

export default function StaffSponsorReport({campaign,initialDays=30,onClose,onAccessExpired}) {
  const dialog=useRef(null),[days,setDays]=useState(initialDays),[revision,setRevision]=useState(0);
  const [result,setResult]=useState(null),[error,setError]=useState('');
  const key=`${campaign.id}:${days}:${revision}`;
  useEffect(()=>{dialog.current.showModal();},[]);
  useEffect(()=>{
    let active=true;
    staffRpc('staff_sponsor_report',{p_id:campaign.id,p_days:days}).then(data=>{if(active){setResult({key,data});setError('');}}).catch(err=>{if(active){setError(err.message);if(err.code==='42501')onAccessExpired('Acceso no autorizado.');}});
    return()=>{active=false;};
  },[campaign.id,days,key,onAccessExpired]);
  const busy=result?.key!==key&&!error;
  return <dialog ref={dialog} className="staff-modal sponsor-performance-dialog" aria-labelledby="sponsor-report-title" onCancel={event=>{event.preventDefault();onClose();}}>
    <div className="staff-modal-heading"><h2 id="sponsor-report-title">Rendimiento del anuncio</h2><button type="button" className="staff-icon-button" aria-label="Cerrar estadísticas" onClick={onClose}><X size={18} /></button></div>
    <div className="sponsor-performance-identity">{campaign.imagen_url&&<img src={campaign.imagen_url} alt="" />}<div><strong>{campaign.texto}</strong><p>{campaign.brand} · {sponsorPlacementLabel(campaign.placement)}</p></div></div>
    <div className="sponsor-performance-report-tools"><label>Período<select value={days} onChange={event=>{setError('');setDays(Number(event.target.value));}}>{[7,30,90].map(value=><option value={value} key={value}>Últimos {value} días</option>)}</select></label><button type="button" className="staff-button" disabled={busy} onClick={()=>{setError('');setRevision(value=>value+1);}}>Actualizar cifras</button></div>
    {busy&&<p role="status">Cargando estadísticas...</p>}{error&&<p role="alert" className="staff-error">{error}</p>}
    {!busy&&!error&&result?.key===key&&<SponsorPerformance data={result.data} days={days} detail />}
    <p className="staff-item-detail">Fechas y cortes diarios en hora de Colombia.</p>
  </dialog>;
}
