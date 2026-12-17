import PrepaidBudgetFields from '../components/PrepaidBudgetFields.jsx';
import PrepaidAccount from '../components/PrepaidAccount.jsx';
import AdvertisingPauseDialog from '../components/AdvertisingPauseDialog.jsx';
import { safeSponsorUrl } from '../sponsors/model.js';
import AdvertisingCopyField from '../components/AdvertisingCopyField.jsx';
import { lazy, useCallback, Suspense, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, ImagePlus, Info, LayoutGrid, Megaphone, PanelLeft, Pause, Pencil, Play, Plus, RefreshCw, Send } from 'lucide-react';
import Footer from '../components/Footer.jsx';
import AdvertisingPreview from '../components/AdvertisingPreview.jsx';
import AdvertisingReviewDialog from '../components/AdvertisingReviewDialog.jsx';
import AdvertisingSubmission from '../components/AdvertisingSubmission.jsx';
import useLocations from '../data/useLocations.js';
import useProductTaxonomy from '../data/useProductTaxonomy.js';
import { supabase } from '../supabase/supabaseClient.js';
import { uploadArticleImage } from '../supabase/articleService.js';
import { databaseActionError } from '../supabase/databaseActionError.js';
import { AD_FORMATS, AD_REQUEST_STATES, advertisingDuration, advertisingRequestData, advertisingFormatLabel, isAdvertisingRequestId } from '../sponsors/advertisingRequests.js';
import { sendReviewedAdvertising } from '../sponsors/advertisingSubmission.js';
import './AdvertisingPage.css';

const AuthModal = lazy(() => import('../components/AuthModal.jsx'));
const icons = { sidebar: PanelLeft, listing: LayoutGrid };
function remainingAdvertisingDays(seconds) {
  if (seconds == null) return '';
  if (seconds > 0 && seconds < 86400) return 'Menos de 1 día restante';
  const days = Math.ceil(seconds / 86400);
  return days === 1 ? '1 día restante' : `${days} días restantes`;
}

const campaignStateLabel=state=>({active:'Publicado',paused:'Pausado',expired:'Finalizado',unpaid:'Pendiente de pago',scheduled:'Programado',
  advertiser_paused:'Pausado por ti',admin_paused:'Pausado por administración',finished:'Finalizado',balance:'Saldo insuficiente',
  daily:'Límite diario alcanzado',total:'Presupuesto agotado',rates:'Tarifas por aceptar',disabled:'Sistema deshabilitado'})[state]||'';
const initialDraft = () => ({ placement: '', brand: '', title: '', description: '', link: '', city: 'Bogotá', locality: '', category: '', show_on_home: false, price: '', billing_model:'prepaid', daily_budget:'', total_budget:'', rate_version:null, rate_consent:false, consent: false });
async function rpc(name, args) {
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw databaseActionError(error, 'No se pudo completar la solicitud. Intenta nuevamente.');
  return data;
}

export default function AdvertisingPage() {
  const CATEGORY_TREE = useProductTaxonomy();
  const [searchParams, setSearchParams] = useSearchParams();
  const summaryRequested = searchParams.has('solicitud'), requestedId = searchParams.get('solicitud')?.toLowerCase() || '';
  const historyOnly = searchParams.get('vista') === 'solicitudes';
  const { COLOMBIA_DATA } = useLocations();
  const [user, setUser] = useState(null), [authReady, setAuthReady] = useState(false), [authOpen, setAuthOpen] = useState(true);
  const [rates,setRates]=useState(null),[ratesError,setRatesError]=useState('');
  const canCreate = Number.isSafeInteger(rates?.rates?.id);
  const [creating, setCreating] = useState(false);
  const [layouts, setLayouts] = useState({});
  const recordLayout = useCallback((mode, placement, copy) => {
    setLayouts(previous => JSON.stringify(previous[placement]?.[mode]) === JSON.stringify(copy) ? previous
      : { ...previous, [placement]: { ...previous[placement], [mode]: copy } });
  }, []);
  const [draft, setDraft] = useState(initialDraft), [file, setFile] = useState(null), [preview, setPreview] = useState('');
  const [editing, setEditing] = useState(null);
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [review, setReview] = useState(null);
  const [details, setDetails] = useState(null), [detailError, setDetailError] = useState(null);
  const [history, setHistory] = useState(null), [historyError, setHistoryError] = useState(''), [historyBusy, setHistoryBusy] = useState(false);
  const [campaignAction, setCampaignAction] = useState(null);
  const [campaignBusy, setCampaignBusy] = useState(false);
  const [campaignError, setCampaignError] = useState('');
  const [campaignNotice, setCampaignNotice] = useState('');
  const changingCampaign = useRef(false);
  const [page, setPage] = useState(1), [revision, setRevision] = useState(0);
  const inFlight = useRef(false), imageUrl = useRef(''), submission = useRef(null), mounted = useRef(false), activeUserId = useRef(null);
  useEffect(()=>{
    let active=true;
    rpc('advertising_public_rates').then(data=>{if(active){setRates(data);setRatesError('');}})
      .catch(()=>{if(active)setRatesError('No se pudieron consultar las tarifas.');});
    return()=>{active=false;};
  },[]);
  useEffect(() => {
    mounted.current = true;
    let receivedAuthEvent = false;
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!mounted.current) return;
      receivedAuthEvent = true;
      const nextId = session?.user?.id || null;
      if (activeUserId.current !== nextId) {
        setDetails(null); setDetailError(null); setReview(null);
        setCampaignAction(null); setCampaignError(''); setCampaignNotice('');
        if (activeUserId.current) {
          submission.current = null; setCreating(false); setEditing(null); setDraft(initialDraft()); setFile(null); setPreview('');
          if (imageUrl.current) { URL.revokeObjectURL(imageUrl.current); imageUrl.current = ''; }
        }
      }
      activeUserId.current = nextId; setUser(session?.user || null); setAuthReady(true);
    });
    supabase.auth.getSession().then(({ data: result }) => { if (mounted.current && !receivedAuthEvent) { activeUserId.current = result.session?.user?.id || null; setUser(result.session?.user || null); setAuthReady(true); } });
    return () => { mounted.current = false; data.subscription.unsubscribe(); if (imageUrl.current) URL.revokeObjectURL(imageUrl.current); };
  }, []);
  useEffect(() => {
    if (!user?.id || summaryRequested) return;
    let active = true;
    rpc('my_advertising_requests', { p_page: page }).then(data => { if (active) { setHistory({ ...data, userId: user.id }); setHistoryError(''); setHistoryBusy(false); } })
      .catch(err => { if (active) { setHistoryError(err.message); setHistoryBusy(false); } });
    return () => { active = false; };
  }, [user?.id, page, revision, summaryRequested]);
  useEffect(() => {
    if (!summaryRequested || !isAdvertisingRequestId(requestedId) || !user?.id) return;
    let active = true;
    const key = `${user.id}:${requestedId}`;
    rpc('my_advertising_request', { p_id: requestedId }).then(data => {
      if (!active) return;
      if (!data || data.id !== requestedId || data.owner_id !== user.id) throw new Error('No encontramos esta solicitud para tu cuenta.');
      setDetails({ key, request: data }); setDetailError(null);
    }).catch(err => { if (active) setDetailError({ key, message: err.message }); });
    return () => { active = false; };
  }, [summaryRequested, requestedId, user?.id, revision]);
  useEffect(() => { if (summaryRequested || historyOnly) window.scrollTo(0, 0); }, [summaryRequested, requestedId, historyOnly]);
  const change = (key, value) => {
    if (submission.current?.submitted) submission.current = null;
    setDraft(previous => ({ ...previous, [key]: value })); setError('');
  };
  const chooseFile = selected => {
    if (!selected) return;
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/avif'].includes(selected.type) || selected.size > 5 * 1024 * 1024) { setError('Selecciona una imagen JPG, PNG, WebP o AVIF de hasta 5 MB.'); return; }
    if (imageUrl.current) URL.revokeObjectURL(imageUrl.current);
    imageUrl.current = URL.createObjectURL(selected); setPreview(imageUrl.current); setFile(selected); submission.current = null; setError('');
  };
  const cancelEditing = () => {
    const id = editing.id;
    submission.current = null;
    setCreating(false); setEditing(null); setDraft(initialDraft()); setFile(null); setPreview(''); setError('');
    if (imageUrl.current) { URL.revokeObjectURL(imageUrl.current); imageUrl.current = ''; }
    setSearchParams(id?{ solicitud: id }:{});
  };
  const refresh = () => { setHistoryBusy(true); setRevision(value => value + 1); };
  const beginReview = event => {
    event.preventDefault();
    if (inFlight.current || !canCreate) return;
    if (!user || activeUserId.current !== user.id) { setAuthOpen(true); return; }
    if (!user.email_confirmed_at) { setError('Confirma tu correo antes de enviar una solicitud.'); return; }
    if (!file && !editing?.image) { setError('Añade la imagen del anuncio.'); return; }
    let data;
    if (!layouts[draft.placement]?.web || !layouts[draft.placement]?.mobile) {
      setError('Espera a que carguen las vistas previas de web y móvil para comprobar el texto.'); return;
    }
    try { data = advertisingRequestData({...draft,billing_model:'prepaid',rate_version:rates?.rates?.id}); } catch (err) { setError(err.message); return; }
    setError(''); setReview({ data, file, preview, userId: user.id, correction: editing?.reviewedAt?editing:null, existingImage:editing?.image, replaces:editing?.replaces });
  };
  const confirmSubmission = async () => {
    if (!review || inFlight.current) return;
    if (activeUserId.current !== review.userId) { setReview(null); setError('La sesión cambió. Revisa el anuncio con tu cuenta antes de enviarlo.'); return; }
    inFlight.current = true; setBusy(true); setError('');
    const userId = review.userId;
    try {
      if (!submission.current || submission.current.userId !== userId || submission.current.file !== review.file) {
        submission.current = { id: review.correction?.id || crypto.randomUUID(), userId, file: review.file, image: null };
      }
      const current = submission.current;
      const result = await sendReviewedAdvertising({ review, attempt: current, upload: uploadArticleImage,
        submit: args => rpc('submit_prepaid_advertising',{
          ...args,p_daily:review.data.daily_budget,p_total:review.data.total_budget,p_rate:review.data.rate_version,
          p_consent:review.data.rate_consent,p_reviewed_at:review.correction?.reviewedAt||null,p_replaces:review.replaces||null
        }), currentUserId: () => activeUserId.current });
      if (!mounted.current || activeUserId.current !== userId) return;
      setReview(null); setCreating(false); setEditing(null); setDetails(null); setDetailError(null);
      setSearchParams({ solicitud: result }, { replace: true });
    } catch (err) { if (mounted.current) setError(err.message); }
    finally { inFlight.current = false; if (mounted.current) setBusy(false); }
  };
  const createAnother = () => {
    if (!canCreate) return;
    submission.current = null; setCreating(true); setEditing(null); setReview(null); setError(''); setDraft(initialDraft()); setFile(null); setPreview(''); setPage(1);
    if (imageUrl.current) { URL.revokeObjectURL(imageUrl.current); imageUrl.current = ''; }
    setSearchParams({});
  };
  const editRequest = request => {
    if (!canCreate || inFlight.current || request.owner_id !== activeUserId.current) return;
    const revision=request.status==='approved'&&request.billing_model==='prepaid'&&request.campaign?.id;
    if (!revision&&(request.status!=='changes_requested'||!request.reviewed_at)) return;
    if (imageUrl.current) { URL.revokeObjectURL(imageUrl.current); imageUrl.current = ''; }
    submission.current = null;
    setCreating(true);
    setEditing(revision?{image:request.campaign.image||request.image_url,replaces:request.campaign.id,reason:'Los cambios se publicarán después de una nueva revisión.'}:
      { id: request.id, reviewedAt: request.reviewed_at, image: request.image_url, replaces:request.replaces_campaign_id, reason: request.review_reason });
    setDraft({ ...initialDraft(), ...request.data, billing_model:'prepaid',
      ...(revision?{title:request.campaign.title,description:request.campaign.description,brand:request.campaign.brand,link:request.campaign.link}:{}),
      daily_budget:request.campaign?.daily_budget??request.daily_budget??'',total_budget:request.campaign?.total_budget??request.total_budget??'',rate_consent:false,price:request.data.price??'' });
    setFile(null); setPreview(revision?(request.campaign.image||request.image_url):request.image_url); setError(''); setReview(null);
    setSearchParams({});
    window.scrollTo(0, 0);
  };
  const sample = async () => {
    setError('');
    try {
      const response = await fetch('/demo-furniture-sponsor.jpg'); if (!response.ok) throw new Error();
      chooseFile(new File([await response.blob()], 'muebles-ejemplo.jpg', { type: 'image/jpeg' }));
      setDraft(previous => ({ ...previous, brand: 'Taller Vuelta', title: 'Restauración de muebles', description: 'Restauramos mesas y sillas.', link: 'https://www.google.com/', category: 'Hogar & Muebles', city: 'Bogotá', locality: 'Chapinero', price: '80000', consent: false }));
    } catch { setError('No se pudo cargar la imagen de ejemplo.'); }
  };
  const confirmCampaignAction = async () => {
    if (changingCampaign.current || !campaignAction || campaignAction.userId !== activeUserId.current) return;
    changingCampaign.current = true;
    setCampaignBusy(true);
    setCampaignError('');
    try {
      if(campaignAction.prepaid) await rpc('my_toggle_prepaid_campaign',{p_id:campaignAction.campaignId,p_active:campaignAction.active});
      else await rpc('my_toggle_advertising_campaign', {
        p_id: campaignAction.id, p_active: campaignAction.active, p_version: campaignAction.version,
      });
      if (!mounted.current || activeUserId.current !== campaignAction.userId) return;
      setCampaignAction(null);
      setCampaignNotice(campaignAction.active ? 'Anuncio reactivado.' : 'Anuncio pausado.');
      refresh();
    } catch (err) {
      if (mounted.current && activeUserId.current === campaignAction.userId) {
        setCampaignError(err.message);
        refresh();
      }
    } finally {
      changingCampaign.current = false;
      if (mounted.current) setCampaignBusy(false);
    }
  };
  const ownHistory = history?.userId === user?.id ? history : null;
  const format = AD_FORMATS.find(item => item.id === draft.placement);
  const detailKey = `${user?.id}:${requestedId}`;
  const ownDetails = details?.key === detailKey ? details.request : null;
  const summaryError = !isAdvertisingRequestId(requestedId) ? 'El enlace de la solicitud no es válido.' : detailError?.key === detailKey ? detailError.message : '';
  return <div className="advertising-page">
    <header className="advertising-header"><Link to="/" className="advertising-logo" aria-label="Mercaremate, ir al inicio"><img src="/mercaremate-logo-verde.svg" alt="" width="132" height="43" /></Link><Link to={summaryRequested ? "/publicidad?vista=solicitudes" : "/"} className="advertising-back"><ArrowLeft size={16} />{summaryRequested ? "Volver a mis anuncios" : "Volver al catálogo"}</Link></header>
    <main className="advertising-main">
      {!authReady ? <p role="status">Comprobando sesión…</p> : !user ? (
        <section className="advertising-sign-in" aria-labelledby="advertising-sign-in-title">
          <div className="advertising-heading advertising-page-intro">
            <span className="advertising-intro-icon" aria-hidden="true"><Megaphone size={26} strokeWidth={1.8} /></span>
            <div><h1 id="advertising-sign-in-title">Publicidad en Mercaremate</h1>
              <p>Inicia sesión para crear un anuncio o consultar tus campañas.</p></div>
          </div>
          <button type="button" className="advertising-primary" onClick={() => setAuthOpen(true)}>Iniciar sesión</button>
        </section>
      ) : summaryRequested ? <AdvertisingSubmission rpc={rpc} canCreate={canCreate} onChanged={()=>setRevision(value=>value+1)} request={ownDetails} loading={!ownDetails && !summaryError} error={summaryError} signedIn
        onLogin={() => setAuthOpen(true)} onRetry={() => { setDetails(null); setDetailError(null); setRevision(value => value + 1); }}
        onCreate={createAnother} onEdit={editRequest} /> : <>
      <div className="advertising-heading advertising-page-intro">
        <div className="advertising-intro-copy">
          <span className="advertising-intro-icon" aria-hidden="true"><Megaphone size={26} strokeWidth={1.8} /></span>
          <div><h1>{historyOnly ? 'Mis anuncios' : editing ? 'Editar aviso para reenviar' : creating ? 'Crear anuncio' : 'Publicidad en Mercaremate'}</h1>
            <p>{historyOnly ? 'Consulta y administra tus anuncios.' : 'Gestiona tus anuncios y consulta su actividad.'}</p></div>
        </div>
        {(historyOnly || !creating) && <button type="button" className="advertising-primary" disabled={!canCreate} onClick={createAnother}>
          <Plus size={18} aria-hidden="true" />Crear anuncio
        </button>}
      </div>
      <PrepaidAccount key={user.id} rpc={rpc} />
      {ratesError && <section className="advertising-availability" role="status">
        <Info size={18} aria-hidden="true" /><p>{ratesError}</p>
      </section>}
      {creating && !historyOnly && canCreate && <>
      <p className="advertising-submission-note">Puedes enviar tu anuncio sin saldo. El Super Admin revisará el contenido antes de su publicación.</p>
      {editing && <section className="advertising-payment-note" aria-label="Cambios solicitados">
        <h2>Cambios solicitados por el Super Admin</h2>
        <p>{editing.reason}</p>
      </section>}
      <fieldset className="advertising-formats" disabled={busy}><legend>Elige el espacio</legend>{AD_FORMATS.map(item => {
        const Icon = icons[item.icon];
        return <label key={item.id} className={draft.placement === item.id ? 'is-selected' : ''}><input type="radio" name="advertising-format" value={item.id} checked={draft.placement === item.id} onChange={() => change('placement', item.id)} /><Icon size={22} aria-hidden="true" /><span><strong>{item.label}</strong><small>{item.detail}</small></span></label>;
      })}</fieldset>
      {editing && !format && <button type="button" className="advertising-secondary" onClick={cancelEditing}>Cancelar edición</button>}
      {format && <>
      <section className="advertising-placement-note" aria-live="polite" aria-labelledby="advertising-placement-title"><h2 id="advertising-placement-title">Dónde aparecerá: {format.label}</h2><p>{format.explanation}</p></section>
      <div className="advertising-workspace">
        <form onSubmit={beginReview} className="advertising-form">
          <fieldset disabled={busy} className="advertising-creative"><legend>Tu anuncio</legend>
            {draft.placement === 'listing'
              ? <AdvertisingCopyField name="brand" label="Empresa o marca" minLength={2} maxLength={80} value={draft.brand} change={change} layouts={layouts.listing} />
              : <label>Empresa o marca<input required minLength={2} maxLength={80} value={draft.brand} onChange={event => change('brand', event.target.value)} autoComplete="organization" /><small>Solo para identificar al anunciante.</small></label>}
            <AdvertisingCopyField name="title" label="Título" minLength={4} maxLength={100} value={draft.title} change={change} layouts={layouts[draft.placement]} />
            <AdvertisingCopyField name="description" label="Descripción" minLength={10} maxLength={250} value={draft.description} change={change} layouts={layouts[draft.placement]} />
            <label className="advertising-file"><ImagePlus size={18} />Imagen del anuncio<input type="file" accept="image/jpeg,image/png,image/webp,image/avif" onChange={event => { chooseFile(event.target.files?.[0]); event.target.value = ''; }} />{editing && !file && <small className="advertising-submission-note">Puedes conservar la imagen actual o elegir otra.</small>}</label>
            <label className={draft.placement === 'sidebar' ? 'advertising-wide' : undefined}>Enlace de destino<input type="url" placeholder="https://" required maxLength={2048} value={draft.link} onChange={event => change('link', event.target.value)} /></label>
            {draft.placement === 'listing' && <label>Precio del producto (COP)<input type="number" min="1" max="1000000000" step="1" required value={draft.price} onChange={event => change('price', event.target.value)} /><small className="advertising-submission-note">Es el precio que verán los interesados, no el valor de la pauta.</small></label>}
          </fieldset>
          <fieldset disabled={busy}><legend>Cobertura y presupuesto</legend><div className="advertising-fields">
            <label>Ciudad<select value={draft.city} required onChange={event => { change('city', event.target.value); change('locality', ''); }}>{COLOMBIA_DATA.map(item => <option key={item.city}>{item.city}</option>)}</select></label>
            <label>Localidad<select value={draft.locality} onChange={event => change('locality', event.target.value)}><option value="">Toda la ciudad</option>{(COLOMBIA_DATA.find(item => item.city === draft.city)?.localities || []).map(locality => <option key={locality}>{locality}</option>)}</select></label>
          </div><label>Categoría<select value={draft.category} required onChange={event => change('category', event.target.value)}><option value="">Seleccionar categoría</option>{CATEGORY_TREE.map(item => <option key={item.key} value={item.key}>{item.label}</option>)}</select></label>
          <label className="advertising-consent">
            <input type="checkbox" checked={draft.show_on_home} disabled={busy} onChange={event => change('show_on_home', event.target.checked)} />
            <span>Mostrar también en la página principal<small style={{display:'block'}}>Si dejas esta opción sin marcar, el aviso solo aparecerá en la categoría elegida.</small></span>
          </label>
          </fieldset>
          <PrepaidBudgetFields draft={draft} change={change} rates={rates} error={ratesError} placement={draft.placement} />
          <label className="advertising-consent"><input type="checkbox" required checked={draft.consent} disabled={busy} onChange={event => change('consent', event.target.checked)} /><span>Autorizo el uso de estos datos para gestionar mi solicitud de publicidad. <Link to="/privacidad">Privacidad</Link></span></label>
          {error && !review && <p className="advertising-error" role="alert">{error}</p>}
          <div className="advertising-form-actions"><button className="advertising-primary" type="submit" disabled={busy || !authReady}><Send size={16} />{busy ? 'Enviando...' : editing ? 'Revisar y reenviar' : 'Revisar y enviar'}</button>{editing ? <button type="button" className="advertising-secondary" disabled={busy}
            onClick={cancelEditing}>Cancelar edición</button>
            : <button type="button" className="advertising-secondary" disabled={busy} onClick={() => setCreating(false)}>Cancelar</button>}
            {!editing && import.meta.env.DEV && <button type="button" className="advertising-secondary" disabled={busy} onClick={sample}>Usar ejemplo</button>}</div>
        </form>
        <AdvertisingPreview onLayout={recordLayout} draft={draft} image={preview} />
      </div>
      </>}
      </>}
      {(!editing || historyOnly) && <section className="advertising-history"><div className="advertising-history-heading"><h2>{historyOnly ? 'Anuncios enviados' : 'Mis anuncios'}</h2><button type="button" className="advertising-icon" aria-label="Actualizar anuncios" title="Actualizar anuncios" disabled={historyBusy} onClick={refresh}><RefreshCw size={18} /></button></div>
        {campaignNotice && <p role="status">{campaignNotice}</p>}
        {historyError && <p className="advertising-error" role="alert">{historyError}</p>}{!ownHistory && !historyError && <p role="status">Cargando anuncios…</p>}
          {ownHistory && <>{ownHistory.rows.length === 0 && <p>Aún no has enviado anuncios.</p>}<ul>{ownHistory.rows.map(row => <li key={row.id}><Link className="advertising-history-entry" to={`/publicidad?solicitud=${row.id}`}>
            <span className="advertising-history-thumbnail">
              {safeSponsorUrl(row.image_url, import.meta.env.DEV) && <img src={row.image_url} alt="" width="64" height="64" loading="lazy" />}
            </span>
            <span className="advertising-history-copy">
              <strong>{row.data.title}</strong>
              <span className="advertising-history-format">{advertisingFormatLabel(row.data.placement)} · {row.data.brand}</span>
              <small className="advertising-history-duration">{row.billing_model==='prepaid'?'Prepago por consumo':`${advertisingDuration(row.data)} días de pauta`}</small>
              <small className="advertising-history-mobile-status">
                {remainingAdvertisingDays(row.campaign?.seconds_left)}
                {row.campaign?.state !== 'active' && <>
                  {row.campaign?.seconds_left != null && ' · '}
                  {campaignStateLabel(row.campaign?.state) || AD_REQUEST_STATES[row.status]}
                </>}
              </small>
            </span>
          </Link><div className="advertising-history-status"><span className={`advertising-status advertising-status--${row.status}`}>{AD_REQUEST_STATES[row.status]}</span>{row.review_reason && <p>{row.review_reason}</p>}
            {row.campaign && <div className="advertising-history-controls">
              <span className="advertising-publication-state" data-state={row.campaign.state}>{campaignStateLabel(row.campaign.state)}</span>
              {row.campaign.seconds_left != null && <small className="advertising-history-days-left">{remainingAdvertisingDays(row.campaign.seconds_left)}</small>}
            </div>}
            {canCreate && row.status === 'changes_requested' && <button type="button" className="advertising-secondary" onClick={() => editRequest(row)}><Pencil size={15} aria-hidden="true" />Editar y reenviar</button>}</div>
              {(row.campaign?.state === 'active' || (row.campaign?.state === 'paused' && row.campaign.can_resume) || (row.billing_model==='prepaid'&&['active','advertiser_paused'].includes(row.campaign?.manual_state))) &&
                <button type="button" className="advertising-secondary advertising-campaign-button"
                  title={(row.billing_model==='prepaid'?row.campaign.manual_state==='active':row.campaign.state==='active') ? 'Pausar' : 'Reactivar'}
                  aria-label={`${(row.billing_model==='prepaid'?row.campaign.manual_state==='active':row.campaign.state==='active') ? 'Pausar' : 'Reactivar'} ${row.data.title}`} disabled={historyBusy || campaignBusy} onClick={() => {
                  setCampaignError('');
                  setCampaignNotice('');
                  setCampaignAction({ id: row.id, title: row.data.title, active: row.billing_model==='prepaid'?row.campaign.manual_state==='advertiser_paused':row.campaign.state !== 'active', prepaid:row.billing_model==='prepaid',campaignId:row.campaign.id, version: row.campaign.version, userId: user.id });
                }}>
                  {(row.billing_model==='prepaid'?row.campaign.manual_state==='active':row.campaign.state==='active')
                    ? <><Pause size={16} aria-hidden="true" /><span>Pausar</span></>
                    : <><Play size={16} aria-hidden="true" /><span>Reactivar</span></>}
                </button>}
          </li>)}</ul>
          {ownHistory.pageCount > 1 && <nav className="advertising-pagination" aria-label="Páginas de mis anuncios"><button type="button" className="advertising-icon" title="Página anterior" aria-label="Página anterior" disabled={page <= 1 || historyBusy} onClick={() => { setHistoryBusy(true); setPage(ownHistory.page - 1); }}><ArrowLeft size={16} /></button><span>{ownHistory.page} / {ownHistory.pageCount}</span><button type="button" className="advertising-icon" title="Página siguiente" aria-label="Página siguiente" disabled={ownHistory.page >= ownHistory.pageCount || historyBusy} onClick={() => { setHistoryBusy(true); setPage(ownHistory.page + 1); }}><ArrowRight size={16} /></button></nav>}</>}
      </section>}
      </>}
    </main><Footer />
    {review && <AdvertisingReviewDialog review={review} busy={busy} error={error} onCancel={() => { if (!inFlight.current) setReview(null); }} onConfirm={confirmSubmission} />}
    {campaignAction && <AdvertisingPauseDialog action={campaignAction} busy={campaignBusy}
      error={campaignError} onCancel={() => setCampaignAction(null)} onConfirm={confirmCampaignAction} />}
    {authReady && !user && authOpen && <Suspense fallback={<p role="status">Cargando acceso...</p>}><AuthModal isOpen onClose={() => setAuthOpen(false)} onLogin={() => setAuthOpen(false)} /></Suspense>}
  </div>;
}
