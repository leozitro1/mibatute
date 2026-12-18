import { useRef, useState } from 'react';
import { createClient } from '@supabase/supabase-js';
import { ChevronDown, Gift, LockKeyhole, Mail } from 'lucide-react';
import AuthCaptcha from '../components/AuthCaptcha.jsx';
import { captchaOptions } from '../security/turnstile.js';
import { authFetchFor } from '../supabase/authRequestGuard.js';
import { databaseActionError } from '../supabase/databaseActionError.js';
import { staffClient, staffRpc } from './staffClient.js';

const initial = { amount: 1, reason: '', title: '', message: '' };
const format = new Intl.NumberFormat('es-CO');

export default function StaffBulkCreditGift() {
  const [form,setForm] = useState(initial);
  const [preview,setPreview] = useState(null);
  const [password,setPassword] = useState('');
  const [code,setCode] = useState('');
  const [busy,setBusy] = useState(false);
  const [attempted,setAttempted] = useState(false);
  const [feedback,setFeedback] = useState('');
  const [result,setResult] = useState(null);
  const captcha = useRef(null);
  const inFlight = useRef(false);

  function change(field,value) {
    setForm(previous=>({...previous,[field]:value}));
    setFeedback('');
    setResult(null);
  }
  async function prepare(event) {
    event.preventDefault();
    if (inFlight.current) return;
    inFlight.current=true;
    setBusy(true);
    setFeedback('');
    setResult(null);
    try {
      const audience=await staffRpc('staff_prepare_credit_gift');
      setPreview({...audience,request:crypto.randomUUID()});
      setAttempted(false);
    } catch(error) { setFeedback(error.message); }
    finally { setBusy(false); inFlight.current=false; }
  }

  async function confirm(event) {
    event.preventDefault();
    if (inFlight.current || !preview?.count || !preview.emailEnabled) return;
    inFlight.current=true;
    setBusy(true);
    setFeedback('');
    let verificationClient;
    try {
      const {data:current,error:currentError}=await staffClient.auth.getUser();
      if (currentError || !current.user?.email) throw new Error('Verifica tu sesión de Super Admin.');
      verificationClient=createClient(import.meta.env.VITE_SUPABASE_URL,import.meta.env.VITE_SUPABASE_ANON_KEY,{
        global:{fetch:authFetchFor(import.meta.env.VITE_SUPABASE_URL)},
        auth:{storageKey:'mb-staff-gift-confirmation',persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},
      });
      const {data:login,error:loginError}=await verificationClient.auth.signInWithPassword({
        email:current.user.email,password,options:captchaOptions(captcha.current?.takeToken()),
      });
      setPassword('');
      if (loginError || login.user?.id!==current.user.id) throw new Error('No se pudo confirmar tu contraseña.');
      const {data:factors,error:factorError}=await verificationClient.auth.mfa.listFactors();
      const factor=factors?.totp?.find(item=>item.status==='verified');
      if (factorError || !factor) throw new Error('Configura el autenticador antes de continuar.');
      const {error:verifyError}=await verificationClient.auth.mfa.challengeAndVerify({factorId:factor.id,code});
      if (verifyError) throw new Error('Código del autenticador incorrecto o vencido.');
      const {error:sessionError}=await verificationClient.rpc('staff_open_session');
      if (sessionError) throw new Error('No se pudo verificar el acceso del Super Admin.');
      setAttempted(true);
      const {data,error}=await verificationClient.rpc('staff_send_credit_gift',{
        p_request:preview.request,p_amount:Number(form.amount),p_reason:form.reason.trim(),
        p_title:form.title.trim(),p_message:form.message.trim(),p_fingerprint:preview.fingerprint,
      });
      if (error) {
        if (!attempted && ['P0001','42501','22023'].includes(error.code)) setAttempted(false);
        throw databaseActionError(error,'No se pudo confirmar el regalo. Reintenta con la misma solicitud.');
      }
      setResult(data);
      setPreview(null);
      setForm(initial);
      setAttempted(false);
    } catch(error) { setFeedback(error.message); }
    finally {
      if (verificationClient) {
        try { await verificationClient.rpc('staff_close_session'); } catch { /* Session may not have opened. */ }
        try { await verificationClient.auth.signOut({scope:'local'}); } catch { /* Ephemeral verification client. */ }
      }
      setPassword('');
      setCode('');
      captcha.current?.reset();
      setBusy(false);
      inFlight.current=false;
    }
  }

  return <details className="staff-settings-disclosure staff-credit-gift">
    <summary><Gift size={16} aria-hidden="true"/> Regalo masivo de créditos <ChevronDown size={16} aria-hidden="true"/></summary>
    {result && <p className="staff-settings-feedback" role="status">
      {format.format(result.credits)} créditos entregados a {format.format(result.count)} usuarios. {format.format(result.emails)} correos preparados para su envío.
    </p>}
    {!preview ? <form className="staff-settings-stack" onSubmit={prepare}>
      <p className="staff-settings-subtle">Entrega de 1 a 5 créditos a las cuentas de usuarios no suspendidas ni bloqueadas. Excluye las cuentas del equipo.</p>
      <div className="staff-gift-fields">
        <label className="staff-settings-field">Créditos por usuario
          <select value={form.amount} onChange={event=>change('amount',event.target.value)} disabled={busy}>
            {[1,2,3,4,5].map(amount=><option key={amount} value={amount}>{amount}</option>)}
          </select>
        </label>
        <label className="staff-settings-field">Motivo
          <input required minLength={8} maxLength={150} value={form.reason} placeholder="Ej. Regalo de aniversario" onChange={event=>change('reason',event.target.value)} disabled={busy}/>
        </label>
        <label className="staff-settings-field">Asunto del correo
          <input required minLength={3} maxLength={120} value={form.title} placeholder="Ej. ¡Gracias por estar con nosotros!" onChange={event=>change('title',event.target.value)} disabled={busy}/>
        </label>
        <label className="staff-settings-field staff-gift-message">Mensaje del correo
          <textarea required minLength={5} maxLength={250} rows={3} value={form.message} placeholder="Escribe un mensaje para los usuarios..." onChange={event=>change('message',event.target.value)} disabled={busy}/>
          <small>{form.message.length}/250 caracteres</small>
        </label>
      </div>
      <button className="staff-button staff-button-primary" disabled={busy} type="submit">{busy?'Consultando…':'Revisar regalo'}</button>
    </form> : <form className="staff-settings-stack" onSubmit={confirm}>
      <dl className="staff-gift-summary">
        <div><dt>Beneficiarios</dt><dd>{format.format(preview.count)}</dd></div>
        <div><dt>Créditos totales</dt><dd>{format.format(preview.count*Number(form.amount))}</dd></div>
        <div><dt>Correos previstos</dt><dd>{format.format(preview.emails)}</dd></div>
      </dl>
      <div className="staff-gift-preview">
        <h3><Mail size={15} aria-hidden="true"/> {form.title}</h3>
        <p>Mercaremate te regaló {form.amount} {Number(form.amount)===1?'crédito':'créditos'}.</p>
        <p>Motivo: {form.reason}</p>
        <p>{form.message}</p>
      </div>
      <p className="staff-settings-subtle">Los correos a direcciones confirmadas se procesarán por la cola de envíos, con el límite diario configurado de {format.format(preview.dailyLimit)}.</p>
      {!preview.emailEnabled && <p className="staff-settings-feedback" role="alert">Activa los avisos de créditos de regalo en Correos antes de continuar.</p>}
      {!preview.count && <p>No hay usuarios beneficiarios.</p>}
      {preview.count>0 && preview.emailEnabled && <>
        <div className="staff-gift-security">
          <h3><LockKeyhole size={15} aria-hidden="true"/> Confirmar identidad</h3>
          <label className="staff-settings-field">Contraseña del Super Admin
            <input required type="password" autoComplete="current-password" value={password} disabled={busy} onChange={event=>setPassword(event.target.value)}/>
          </label>
          <label className="staff-settings-field">Código del autenticador
            <input required inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={code} disabled={busy} onChange={event=>setCode(event.target.value)}/>
          </label>
          <AuthCaptcha ref={captcha}/>
        </div>
        {attempted && <p className="staff-settings-subtle">Si la conexión falló después de confirmar, reintentar esta solicitud evita abonos duplicados.</p>}
      </>}
      <div className="staff-settings-actions">
        <button type="button" className="staff-button" disabled={busy || attempted} onClick={()=>{setPreview(null);setPassword('');setCode('');setFeedback('');}}>Volver</button>
        <button type="submit" className="staff-button staff-button-primary" disabled={busy || !preview.emailEnabled || !preview.count}>{busy?'Verificando…':attempted?'Reintentar confirmación':'Confirmar y regalar créditos'}</button>
      </div>
    </form>}
    {feedback && <p className="staff-settings-feedback" role="alert">{feedback}</p>}
  </details>;
}
