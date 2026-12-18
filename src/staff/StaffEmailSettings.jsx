import StaffSettingsPanel from './StaffSettingsPanel.jsx';
import {useCallback,useEffect,useState} from 'react';
import {Mail,RefreshCw,Save,Send} from 'lucide-react';
import {staffClient,staffRpc} from './staffClient.js';
import StaffEmailPreview from './StaffEmailPreview.jsx';
import {EMAIL_EVENTS} from '../config/emailNotifications.js';

export default function StaffEmailSettings({onReady,onAccessExpired}){
 const [deliveryStatus,setDeliveryStatus]=useState(null);
 const [data,setData]=useState(null),[form,setForm]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const load=useCallback(async()=>{
  setBusy(true);setError('');
  try{const value=await staffRpc('staff_email_settings');setData(value);setForm(value.settings);onReady?.();}
  catch(err){if(err.code==='42501')onAccessExpired?.('Verifica nuevamente tu acceso.');else setError('No se pudo cargar la configuración. Comprueba que la migración de correos esté instalada.');}
  finally{setBusy(false);}
 },[onReady,onAccessExpired]);
 useEffect(()=>{load();},[load]);
 const change=patch=>{setForm(previous=>({...previous,...patch}));setNotice('');};
 const dirty=form&&data&&JSON.stringify(form)!==JSON.stringify(data.settings);
 const save=async event=>{
  event.preventDefault();setBusy(true);setError('');setNotice('');
  try{const value=await staffRpc('staff_email_save',{p_enabled:form.enabled,p_limit:Number(form.daily_limit),p_events:form.events,p_version:data.settings.updated_at,p_immediate:false,
    p_messages_at:form.messages_at,p_expiry_at:form.expiry_at,p_expiry_days:Number(form.expiry_days)});setData(value);setForm(value.settings);onReady?.();setNotice('Configuración guardada.');}
  catch(err){setError(err.message||'No se pudo guardar.');}finally{setBusy(false);}
 };
 const checkDelivery=async()=>{
  setBusy(true);setError('');setNotice('');
  try{
   const {data:session}=await staffClient.auth.getSession();
   const response=await fetch('/api/email-dispatch?check=1',{method:'POST',headers:{Authorization:`Bearer ${session?.session?.access_token||''}`}});
   const result=await response.json();if(!response.ok)throw new Error(result.error||'No se pudo comprobar el servidor.');
   setDeliveryStatus(result);
  }catch(err){setError(err.message);}finally{setBusy(false);}
 };
 const dispatch=async()=>{
  setBusy(true);setError('');setNotice('');
  try{
   const {data:session}=await staffClient.auth.getSession();
   const response=await fetch('/api/email-dispatch',{method:'POST',headers:{Authorization:`Bearer ${session?.session?.access_token||''}`}});
   const result=await response.json();if(!response.ok)throw new Error(result.error||'No se pudo procesar la cola.');
   await load();onReady?.();setNotice(result.configured?`Aceptados por Resend: ${result.sent}. Fallidos o por comprobar: ${result.failed}.${result.digestError?' No se pudieron preparar los resúmenes.':''}`:result.error);
  }catch(err){setError(err.message);}finally{setBusy(false);}
 };
 return <StaffSettingsPanel title="Correos de actividad" icon={Mail}>
  <div className="staff-location-list-heading"><button type="button" className="staff-button" disabled={busy} onClick={load}><RefreshCw size={15}/>Actualizar</button></div>
  <p>Controla los avisos de la página. Registro, activación y recuperación de contraseña se gestionan aparte en Supabase y comparten la cuota de Resend.</p>
  <p>El interruptor controla qué avisos se guardan. El envío también requiere que el servidor tenga sus credenciales y el programador configurados.</p>
  <button type="button" className="staff-button" disabled={busy} onClick={checkDelivery}><RefreshCw size={15}/>Comprobar configuración de envío</button>
  {deliveryStatus&&<div role="status" className={deliveryStatus.automaticReady?'staff-item-detail':'staff-error'}>
   <p>{deliveryStatus.automaticReady?'Servidor listo para procesar correos automáticamente.':deliveryStatus.manualReady?'El envío manual está configurado; falta habilitar el programador automático.':'El servidor aún no puede enviar correos. Activar los avisos no completa esta configuración.'}</p>
   {!!deliveryStatus.missing?.length&&<p>Falta configurar en Vercel: {deliveryStatus.missing.join(', ')}.</p>}
   <p>Esta comprobación no envía correos ni consume la cuota de Resend.</p>
  </div>}
  <StaffEmailPreview/>
  {error&&<p className="staff-error" role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}
  {form&&<form onSubmit={save}>
   <fieldset disabled={busy} className="staff-email-controls">
    <label><input type="checkbox" checked={form.enabled} onChange={event=>change({enabled:event.target.checked})}/> Activar correos de actividad</label>
    <div className="staff-email-field"><label htmlFor="email-daily-limit">Tope de avisos en cualquier período de 24 horas (1–80)</label>
    <input id="email-daily-limit" type="number" min="1" max="80" step="1" required value={form.daily_limit} onChange={event=>change({daily_limit:event.target.value})}/></div>
    <p>Recomendado para pruebas: 50. Este contador no incluye los correos de autenticación. Dejar margen no garantiza que la cuenta nunca alcance el límite global del proveedor.</p>
    <p>Despacho inmediato desactivado. Los avisos se procesan con el programador existente o desde este panel.</p>
    <div className="staff-email-schedule"><label>Hora del resumen de mensajes (Colombia) <input type="time" required value={(form.messages_at||'19:00').slice(0,5)} onChange={event=>change({messages_at:event.target.value})}/></label>
    <label>Hora de los recordatorios (Colombia) <input type="time" required value={(form.expiry_at||'09:00').slice(0,5)} onChange={event=>change({expiry_at:event.target.value})}/></label>
    <label>Días de anticipación <input type="number" min="1" max="30" required value={form.expiry_days??3} onChange={event=>change({expiry_days:event.target.value})}/></label></div>
    <div className="staff-email-options">{EMAIL_EVENTS.map(([key,title,description])=><label className="staff-email-option" key={key}><input type="checkbox" checked={!!form.events[key]} disabled={key==='credits_purchase'} onChange={event=>change({events:{...form.events,[key]:event.target.checked}})}/><span><strong>{title}</strong><small>{description}</small></span></label>)}</div>
    <p>Desactivar una opción descarta sus avisos pendientes. Al reactivarla solo se consideran eventos nuevos. Los pendientes vencen a las 24 horas. Un envío que ya comenzó puede completarse.</p>
    <button className="staff-button staff-button-primary" disabled={!dirty}><Save size={16}/>Guardar configuración</button>
   </fieldset>
  </form>}
  {data&&<><dl className="staff-email-metrics" aria-label="Actividad de correos">
    <div><dt>Intentos · 24 h</dt><dd>{data.attempts24h} <small>/ {data.settings.daily_limit}</small></dd></div>
    <div data-tone="success"><dt>Aceptados · 24 h</dt><dd>{data.sent24h}</dd></div>
    <div><dt>Pendientes</dt><dd>{data.pending}</dd></div>
    <div data-tone="error"><dt>Fallidos · 24 h</dt><dd>{data.rejected24h??0}</dd></div>
    <div data-tone="warning"><dt>Inciertos · 24 h</dt><dd>{data.uncertain24h??0}</dd></div>
  </dl>
  <p>El programador comprueba la cola y los resúmenes cada 15 minutos. Cada ejecución envía hasta 3 correos. Requiere configurar y habilitar el servidor al publicar. Sin consultas periódicas desde tu navegador. Los errores de cuota o credenciales pausan los avisos; una entrega incierta no se reenvía automáticamente.</p>
  <button type="button" className="staff-button" onClick={dispatch} disabled={busy||dirty||!data.settings.enabled||!data.pending||deliveryStatus?.manualReady===false}><Send size={16}/>Procesar hasta 3 pendientes</button></>}
 </StaffSettingsPanel>;
}
