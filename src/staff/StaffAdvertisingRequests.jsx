import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Eye, Pause, Play, RefreshCw } from 'lucide-react';
import { staffRpc } from './staffClient.js';
import { advertisingFormatLabel } from '../sponsors/advertisingRequests.js';
import { AD_REQUEST_FILTERS } from '../sponsors/advertisingRequestStatus.js';
import { safeSponsorUrl } from '../sponsors/model.js';
import StaffAdvertisingRequestDetail,{AdvertisingRequestBadges} from './StaffAdvertisingRequestDetail.jsx';

export default function StaffAdvertisingRequests({ query, revision, onReady, onAccessExpired, onCampaign }) {
  const [data, setData] = useState(null), [status, setStatus] = useState('');
  const [paging, setPaging] = useState({ key: '', page: 1 }), [refresh, setRefresh] = useState(0);
  const [busy, setBusy] = useState(true), [error, setError] = useState(''), [selected, setSelected] = useState(null);
  const [decision, setDecision] = useState('approved'), [reason, setReason] = useState('');
  const locked = useRef(false);
  const key = JSON.stringify([query, status]), page = paging.key === key ? paging.page : 1;
  useEffect(() => {
    let active = true;
    staffRpc('staff_advertising_requests', { p_search: query, p_page: page, p_status: status })
      .then(result => { if (active) { setData(result); setSelected(previous=>previous?(result.rows.find(row=>row.id===previous.id)||previous):null); setError(''); setBusy(false); onReady(); } })
      .catch(err => { if (active) { setError(err.message); setBusy(false); if (err.code === '42501') onAccessExpired('Acceso no autorizado.'); } });
    return () => { active = false; };
  }, [query, status, page, revision, refresh, onReady, onAccessExpired]);
  const reload = () => { setBusy(true); setRefresh(value => value + 1); };
  const open = row => { setSelected(row); setReason(''); setDecision('approved'); setError(''); };
  const close = () => { if (!locked.current) setSelected(null); };
  const review = async event => {
    event.preventDefault(); if (locked.current) return;
    locked.current = true; setBusy(true); setError('');
    try {
      const category = new FormData(event.currentTarget).get('category');
      const reviewArgs = { p_id: selected.id, p_revision: selected.request_revision, p_reason: reason };
      if (decision === 'approved') {
        await staffRpc('staff_approve_advertising_category', { ...reviewArgs, p_category: category });
      } else {
        await staffRpc('staff_review_advertising_revision', { ...reviewArgs, p_decision: decision });
      }
      setSelected(decision==='approved'?{...selected,data:{...selected.data,category},status:decision,review_reason:reason}:null); onReady(); reload();
    } catch (err) { setError(err.message); setBusy(false); }
    finally { locked.current = false; }
  };
  const toggle = async campaign => {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setError('');
    try {
      await staffRpc('staff_toggle_advertising_campaign', {
        p_id: campaign.id, p_active: campaign.state !== 'active', p_version: campaign.updated_at,
      });
      reload();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    } finally {
      locked.current = false;
    }
  };
  const prepare = async () => {
    if(locked.current)return;locked.current=true;setBusy(true);setError('');
    try { const campaign=await staffRpc('staff_prepare_advertising_campaign',{p_id:selected.id});setSelected(null);onCampaign(campaign); }
    catch(err){setError(err.message);}
    finally{locked.current=false;setBusy(false);}
  };
  return <section aria-label="Solicitudes de pauta" aria-busy={busy}>
    <div className="staff-filters"><div><label htmlFor="advertising-review-status">Estado de solicitud</label><select id="advertising-review-status" value={status} onChange={event => { setBusy(true); setStatus(event.target.value); }}><option value="">Todos</option>{Object.entries(AD_REQUEST_FILTERS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></div>
      <button type="button" className="staff-icon-button" title="Actualizar solicitudes" aria-label="Actualizar solicitudes" disabled={busy} onClick={reload}><RefreshCw size={17} /></button></div>
    <p className="staff-item-detail">Después de aprobar, abre la solicitud y pulsa «Gestionar campaña». Allí puedes confirmar el pago recibido, activar la pauta. Puedes pausar o reanudar la campaña desde esta lista.</p>
    {error && !selected && <p role="alert" className="staff-error">{error}</p>}{busy && <p role="status">Cargando solicitudes...</p>}
    {data && !busy && <><div className="staff-sponsor-toolbar"><span role="status">{data.total} solicitudes</span></div>
      <table className="staff-table"><thead><tr><th>Anuncio</th><th>Solicitante</th><th>Estado</th><th>Impresiones</th><th>Clics</th><th>Acciones</th></tr></thead><tbody>{data.rows.map(row => <tr key={row.id}>
        <td><button type="button" className="staff-item staff-article-link" onClick={() => open(row)}>{safeSponsorUrl(row.image_url, import.meta.env.DEV) && <img src={row.image_url} alt="" loading="lazy" />}<span><strong className="staff-item-title">{row.data.title}</strong><span className="staff-item-detail">{row.data.brand}</span><span className="staff-item-detail">Se muestra en: Inicio › {advertisingFormatLabel(row.data.placement)} › {row.data.category || 'Todas las categorías'}</span><span className="staff-item-detail">Ubicación: {row.data.city || 'Todas las ciudades'} › {row.data.locality || 'Toda la ciudad'}</span></span></button></td>
        <td data-label="Solicitante">{row.owner_name || 'Usuario'}</td>
        <td data-label="Estado"><AdvertisingRequestBadges request={row} />
          {row.billing_model==='prepaid'?<span className="staff-item-detail">Prepago por consumo</span>:row.campaign?.seconds_left!=null&&<span className="staff-item-detail">{Math.ceil(row.campaign.seconds_left / 86400)} días restantes</span>}
        </td>
        <td data-label="Impresiones">{row.campaign?.impressions ?? '—'}</td>
        <td data-label="Clics">{row.campaign?.clicks ?? '—'}</td>
        <td><button type="button" className="staff-icon-button" title="Revisar solicitud" aria-label={`Revisar ${row.data.title}`} onClick={() => open(row)}><Eye size={17} /></button>
          {row.campaign?.payment_confirmed_at && ['active','paused'].includes(row.campaign.state) &&
            <button className="staff-button" type="button" disabled={busy} onClick={() => toggle(row.campaign)}>
              {row.campaign.state === 'active' ? <><Pause size={16} />Pausar</> : <><Play size={16} />Reanudar</>}
            </button>}
        </td>
      </tr>)}</tbody></table>{data.rows.length === 0 && <p className="staff-empty">No hay solicitudes con este estado.</p>}
      {data.pageCount > 1 && <nav className="staff-pagination" aria-label="Páginas de solicitudes de pauta"><button type="button" className="staff-icon-button" title="Anterior" aria-label="Solicitudes anteriores" disabled={busy || data.page <= 1} onClick={() => { setBusy(true); setPaging({ key, page: data.page - 1 }); }}><ArrowLeft size={17} /></button><span>{data.page} / {data.pageCount}</span><button type="button" className="staff-icon-button" title="Siguiente" aria-label="Solicitudes siguientes" disabled={busy || data.page >= data.pageCount} onClick={() => { setBusy(true); setPaging({ key, page: data.page + 1 }); }}><ArrowRight size={17} /></button></nav>}
    </>}
    {selected && <StaffAdvertisingRequestDetail request={selected} busy={busy} decision={decision} reason={reason} error={error}
      onDecision={setDecision} onReason={setReason} onClose={close} onReview={review} onManage={prepare} />}
  </section>;
}
