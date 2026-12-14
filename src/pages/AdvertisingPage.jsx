import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, ImagePlus, LayoutGrid, PanelLeft, Pencil, RefreshCw, Send } from 'lucide-react';
import Footer from '../components/Footer.jsx';
import AdvertisingPreview from '../components/AdvertisingPreview.jsx';
import AdvertisingReviewDialog from '../components/AdvertisingReviewDialog.jsx';
import AdvertisingSubmission from '../components/AdvertisingSubmission.jsx';
import useLocations from '../data/useLocations.js';
import useProductTaxonomy from '../data/useProductTaxonomy.js';
import { supabase } from '../supabase/supabaseClient.js';
import { uploadArticleImage } from '../supabase/articleService.js';
import { databaseActionError } from '../supabase/databaseActionError.js';
import { AD_FORMATS, AD_REQUEST_STATES, advertisingRequestData, advertisingFormatLabel, isAdvertisingRequestId } from '../sponsors/advertisingRequests.js';
import { sendReviewedAdvertising } from '../sponsors/advertisingSubmission.js';
import './AdvertisingPage.css';

const AuthModal = lazy(() => import('../components/AuthModal.jsx'));
const icons = { sidebar: PanelLeft, listing: LayoutGrid };
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const initialDraft = () => ({ placement: 'sidebar', brand: '', title: '', description: '', link: '', city: 'Bogotá', locality: '', category: '', price: '', starts_on: today(), ends_on: '', consent: false });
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
  const [user, setUser] = useState(null), [authReady, setAuthReady] = useState(false), [authOpen, setAuthOpen] = useState(false);
  const [draft, setDraft] = useState(initialDraft), [file, setFile] = useState(null), [preview, setPreview] = useState('');
  const [editing, setEditing] = useState(null);
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [review, setReview] = useState(null);
  const [details, setDetails] = useState(null), [detailError, setDetailError] = useState(null);
  const [history, setHistory] = useState(null), [historyError, setHistoryError] = useState(''), [historyBusy, setHistoryBusy] = useState(false);
  const [page, setPage] = useState(1), [revision, setRevision] = useState(0);
  const inFlight = useRef(false), imageUrl = useRef(''), submission = useRef(null), mounted = useRef(false), activeUserId = useRef(null);
  useEffect(() => {
    mounted.current = true;
    let receivedAuthEvent = false;
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!mounted.current) return;
      receivedAuthEvent = true;
      const nextId = session?.user?.id || null;
      if (activeUserId.current !== nextId) {
        setDetails(null); setDetailError(null); setReview(null);
        if (activeUserId.current) {
          submission.current = null; setEditing(null); setDraft(initialDraft()); setFile(null); setPreview('');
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
    setEditing(null); setDraft(initialDraft()); setFile(null); setPreview(''); setError('');
    if (imageUrl.current) { URL.revokeObjectURL(imageUrl.current); imageUrl.current = ''; }
    setSearchParams({ solicitud: id });
  };
  const refresh = () => { setHistoryBusy(true); setRevision(value => value + 1); };
  const beginReview = event => {
    event.preventDefault();
    if (inFlight.current) return;
    if (!user || activeUserId.current !== user.id) { setAuthOpen(true); return; }
    if (!user.email_confirmed_at) { setError('Confirma tu correo antes de enviar una solicitud.'); return; }
    if (!file && !editing?.image) { setError('Añade la imagen del anuncio.'); return; }
    let data;
    try { data = advertisingRequestData(draft); } catch (err) { setError(err.message); return; }
    setError(''); setReview({ data, file, preview, userId: user.id, correction: editing });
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
        submit: args => rpc(review.correction ? 'resubmit_advertising_request' : 'submit_advertising_request', args), currentUserId: () => activeUserId.current });
      if (!mounted.current || activeUserId.current !== userId) return;
      setReview(null); setEditing(null); setDetails(null); setDetailError(null);
      setSearchParams({ solicitud: result }, { replace: true });
    } catch (err) { if (mounted.current) setError(err.message); }
    finally { inFlight.current = false; if (mounted.current) setBusy(false); }
  };
  const createAnother = () => {
    submission.current = null; setEditing(null); setReview(null); setError(''); setDraft(initialDraft()); setFile(null); setPreview(''); setPage(1);
    if (imageUrl.current) { URL.revokeObjectURL(imageUrl.current); imageUrl.current = ''; }
    setSearchParams({});
  };
  const editRequest = request => {
    if (inFlight.current || request.owner_id !== activeUserId.current || request.status !== 'changes_requested' || !request.reviewed_at) return;
    const start = request.data.starts_on < today() ? today() : request.data.starts_on;
    const end = request.data.ends_on < start ? '' : request.data.ends_on;
    if (imageUrl.current) { URL.revokeObjectURL(imageUrl.current); imageUrl.current = ''; }
    submission.current = null;
    setEditing({ id: request.id, reviewedAt: request.reviewed_at, image: request.image_url, reason: request.review_reason });
    setDraft({ ...initialDraft(), ...request.data, starts_on: start, ends_on: end, price: request.data.price ?? '' });
    setFile(null); setPreview(request.image_url); setError(''); setReview(null);
    setSearchParams({});
    window.scrollTo(0, 0);
  };
  const sample = async () => {
    setError('');
    try {
      const response = await fetch('/demo-furniture-sponsor.jpg'); if (!response.ok) throw new Error();
      chooseFile(new File([await response.blob()], 'muebles-ejemplo.jpg', { type: 'image/jpeg' }));
      setDraft(previous => ({ ...previous, brand: 'Taller Vuelta', title: 'Restauración de muebles', description: 'Reparamos sillas, mesas y muebles de madera para que sigan contigo.', link: 'https://www.google.com/', category: 'Hogar & Muebles', city: 'Bogotá', locality: 'Chapinero', price: '80000', consent: false }));
    } catch { setError('No se pudo cargar la imagen de ejemplo.'); }
  };
  const ownHistory = history?.userId === user?.id ? history : null;
  const format = AD_FORMATS.find(item => item.id === draft.placement) || AD_FORMATS[0];
  const detailKey = `${user?.id}:${requestedId}`;
  const ownDetails = details?.key === detailKey ? details.request : null;
  const summaryError = !isAdvertisingRequestId(requestedId) ? 'El enlace de la solicitud no es válido.' : detailError?.key === detailKey ? detailError.message : '';
  return <div className="advertising-page">
    <header className="advertising-header"><Link to="/" className="advertising-logo" aria-label="Mercaremate, ir al inicio"><img src="/mercaremate-logo-verde.svg" alt="" width="132" height="43" /></Link><Link to="/" className="advertising-back"><ArrowLeft size={16} />Volver al catálogo</Link></header>
    <main className="advertising-main">
      {summaryRequested ? <AdvertisingSubmission request={ownDetails} loading={!authReady || (!!user && !ownDetails && !summaryError)} error={summaryError} signedIn={!!user}
        onLogin={() => setAuthOpen(true)} onRetry={() => { setDetails(null); setDetailError(null); setRevision(value => value + 1); }}
        onHistory={() => { setPage(1); setSearchParams({ vista: 'solicitudes' }); }} onCreate={createAnother} onEdit={editRequest} /> : <>
      {historyOnly ? <div className="advertising-heading"><h1>Mis solicitudes de publicidad</h1><div className="advertising-form-actions">{!user && authReady && <button type="button" className="advertising-secondary" onClick={() => setAuthOpen(true)}>Iniciar sesión</button>}<button type="button" className="advertising-primary" onClick={createAnother}>Crear otro anuncio</button></div></div> : <>
      <div className="advertising-heading"><div><h1>{editing ? 'Editar aviso para reenviar' : 'Publicidad en Mercaremate'}</h1><p>Solicitudes de pauta</p></div>{authReady && !user && <button type="button" className="advertising-primary" onClick={() => setAuthOpen(true)}>Iniciar sesión</button>}</div>
      {editing && <section className="advertising-payment-note" aria-label="Cambios solicitados">
        <h2>Cambios solicitados por el Super Admin</h2>
        <p>{editing.reason}</p>
      </section>}
      <fieldset className="advertising-formats" disabled={busy}><legend>Elige el espacio</legend>{AD_FORMATS.map(item => {
        const Icon = icons[item.icon];
        return <label key={item.id} className={draft.placement === item.id ? 'is-selected' : ''}><input type="radio" name="advertising-format" value={item.id} checked={draft.placement === item.id} onChange={() => change('placement', item.id)} /><Icon size={22} aria-hidden="true" /><span><strong>{item.label}</strong><small>{item.detail}</small></span></label>;
      })}</fieldset>
      <section className="advertising-placement-note" aria-live="polite" aria-labelledby="advertising-placement-title"><h2 id="advertising-placement-title">Dónde aparecerá: {format.label}</h2><p>{format.explanation}</p></section>
      <div className="advertising-workspace">
        <form onSubmit={beginReview} className="advertising-form">
          <fieldset disabled={busy}><legend>Tu anuncio</legend>
            <label>Empresa o marca<input required minLength={2} maxLength={80} value={draft.brand} onChange={event => change('brand', event.target.value)} autoComplete="organization" /></label>
            <label>Título<input required minLength={4} maxLength={100} value={draft.title} onChange={event => change('title', event.target.value)} /></label>
            <label>Descripción<textarea required minLength={10} maxLength={250} rows={3} value={draft.description} onChange={event => change('description', event.target.value)} /></label>
            <label className="advertising-file"><ImagePlus size={18} />Imagen del anuncio<input type="file" accept="image/jpeg,image/png,image/webp,image/avif" onChange={event => { chooseFile(event.target.files?.[0]); event.target.value = ''; }} />{editing && !file && <small className="advertising-submission-note">Puedes conservar la imagen actual o elegir otra.</small>}</label>
            <label>Enlace de destino<input type="url" placeholder="https://" required maxLength={2048} value={draft.link} onChange={event => change('link', event.target.value)} /></label>
            {draft.placement === 'listing' && <label>Precio del producto (COP)<input type="number" min="1" max="1000000000" step="1" required value={draft.price} onChange={event => change('price', event.target.value)} /><small className="advertising-submission-note">Es el precio que verán los interesados, no el valor de la pauta.</small></label>}
          </fieldset>
          <fieldset disabled={busy}><legend>Cobertura y vigencia solicitada</legend><div className="advertising-fields">
            <label>Ciudad<select value={draft.city} required onChange={event => { change('city', event.target.value); change('locality', ''); }}>{COLOMBIA_DATA.map(item => <option key={item.city}>{item.city}</option>)}</select></label>
            <label>Localidad<select value={draft.locality} onChange={event => change('locality', event.target.value)}><option value="">Toda la ciudad</option>{(COLOMBIA_DATA.find(item => item.city === draft.city)?.localities || []).map(locality => <option key={locality}>{locality}</option>)}</select></label>
          </div><label>Categoría<select value={draft.category} required onChange={event => change('category', event.target.value)}><option value="">Seleccionar categoría</option>{CATEGORY_TREE.map(item => <option key={item.key} value={item.key}>{item.label}</option>)}</select></label>
          <div className="advertising-fields"><label>Desde<input type="date" min={today()} required value={draft.starts_on} onChange={event => change('starts_on', event.target.value)} /></label><label>Hasta<input type="date" min={draft.starts_on || today()} required value={draft.ends_on} onChange={event => change('ends_on', event.target.value)} /></label></div></fieldset>
          <label className="advertising-consent"><input type="checkbox" required checked={draft.consent} disabled={busy} onChange={event => change('consent', event.target.checked)} /><span>Autorizo el uso de estos datos para gestionar mi solicitud de publicidad. <Link to="/privacidad">Privacidad</Link></span></label>
          <section className="advertising-payment-note" aria-labelledby="advertising-payment-title"><h2 id="advertising-payment-title">Activación y pago</h2><p>Después de revisar y aprobar tu anuncio, coordinaremos contigo el enlace de pago, el valor y la vigencia. La pauta se activará cuando confirmemos el pago y la programación. Crear la solicitud no genera ningún cobro.</p>{import.meta.env.DEV&&<p className="advertising-submission-note">En esta prueba local no se envían enlaces ni se procesan pagos.</p>}</section>
          {error && !review && <p className="advertising-error" role="alert">{error}</p>}
          <div className="advertising-form-actions"><button className="advertising-primary" type="submit" disabled={busy || !authReady}><Send size={16} />{busy ? 'Enviando...' : user ? (editing ? 'Revisar y reenviar' : 'Revisar y enviar') : 'Iniciar sesión para enviar'}</button>{editing ? <button type="button" className="advertising-secondary" disabled={busy}
            onClick={cancelEditing}>Cancelar edición</button>
            : import.meta.env.DEV && <button type="button" className="advertising-secondary" disabled={busy} onClick={sample}>Usar ejemplo</button>}</div>
        </form>
        <AdvertisingPreview draft={draft} image={preview} />
      </div>
      </>}
      {(!editing || historyOnly) && <section className="advertising-history"><div className="advertising-history-heading"><h2>{historyOnly ? 'Solicitudes enviadas' : 'Mis solicitudes'}</h2>{user && <button type="button" className="advertising-icon" aria-label="Actualizar solicitudes" title="Actualizar solicitudes" disabled={historyBusy} onClick={refresh}><RefreshCw size={18} /></button>}</div>
        {!user ? <p>Inicia sesión para enviar y consultar tus solicitudes.</p> : <>{historyError && <p className="advertising-error" role="alert">{historyError}</p>}{!ownHistory && !historyError && <p role="status">Cargando solicitudes...</p>}
          {ownHistory && <>{ownHistory.rows.length === 0 && <p>Aún no has enviado solicitudes.</p>}<ul>{ownHistory.rows.map(row => <li key={row.id}><div><strong><Link to={`/publicidad?solicitud=${row.id}`}>{row.data.title}</Link></strong><p>{advertisingFormatLabel(row.data.placement)} · {row.data.brand}</p><small>{row.data.starts_on} — {row.data.ends_on}</small></div><div><span className={`advertising-status advertising-status--${row.status}`}>{AD_REQUEST_STATES[row.status]}</span>{row.review_reason && <p>{row.review_reason}</p>}{row.status === 'changes_requested' && <button type="button" className="advertising-secondary" onClick={() => editRequest(row)}><Pencil size={15} aria-hidden="true" />Editar y reenviar</button>}</div></li>)}</ul>
          {ownHistory.pageCount > 1 && <nav className="advertising-pagination" aria-label="Páginas de mis solicitudes"><button type="button" className="advertising-icon" title="Página anterior" aria-label="Página anterior" disabled={page <= 1 || historyBusy} onClick={() => { setHistoryBusy(true); setPage(ownHistory.page - 1); }}><ArrowLeft size={16} /></button><span>{ownHistory.page} / {ownHistory.pageCount}</span><button type="button" className="advertising-icon" title="Página siguiente" aria-label="Página siguiente" disabled={ownHistory.page >= ownHistory.pageCount || historyBusy} onClick={() => { setHistoryBusy(true); setPage(ownHistory.page + 1); }}><ArrowRight size={16} /></button></nav>}</>}
        </>}
      </section>}
      </>}
    </main><Footer />
    {review && <AdvertisingReviewDialog review={review} busy={busy} error={error} onCancel={() => { if (!inFlight.current) setReview(null); }} onConfirm={confirmSubmission} />}
    {authOpen && <Suspense fallback={<p role="status">Cargando acceso...</p>}><AuthModal isOpen onClose={() => setAuthOpen(false)} onLogin={() => setAuthOpen(false)} /></Suspense>}
  </div>;
}
