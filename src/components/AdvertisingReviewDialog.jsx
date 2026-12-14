import { useEffect, useRef } from 'react';
import { Send, X } from 'lucide-react';
import useDetailScroll from './useDetailScroll.js';
import AdvertisingRequestSummary from './AdvertisingRequestSummary.jsx';

export default function AdvertisingReviewDialog({ review, busy, error, onCancel, onConfirm }) {
  const dialog = useRef(null);
  useDetailScroll(true);
  useEffect(() => { if (dialog.current && !dialog.current.open) dialog.current.showModal(); }, []);
  return <dialog ref={dialog} className="advertising-review-dialog" aria-labelledby="advertising-review-heading" onCancel={event => { event.preventDefault(); if (!busy) onCancel(); }}>
    <form onSubmit={event => { event.preventDefault(); onConfirm(); }}>
      <header><div><h2 id="advertising-review-heading">Revisa tu anuncio antes de enviarlo</h2><p>Confirma que la imagen, el enlace y los datos son correctos.</p></div><button type="button" className="advertising-icon" aria-label="Cerrar revisión" title="Cerrar revisión" disabled={busy} onClick={onCancel}><X size={18} /></button></header>
      <div className="advertising-review-body"><AdvertisingRequestSummary data={review.data} image={review.preview} />
        <p className="advertising-submission-note">El anuncio quedará pendiente de revisión del Super Admin. Este envío no activa la publicidad ni genera ningún cobro.</p>
        {error && <p className="advertising-error" role="alert">{error}</p>}
      </div>
      <footer><button type="button" className="advertising-secondary" disabled={busy} onClick={onCancel}>Volver a editar</button><button type="submit" className="advertising-primary" disabled={busy}><Send size={16} />{busy ? 'Enviando...' : review.correction ? 'Confirmar y reenviar' : 'Confirmar y enviar'}</button></footer>
    </form>
  </dialog>;
}
