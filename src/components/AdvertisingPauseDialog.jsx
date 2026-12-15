import { useEffect, useRef } from 'react';
import useDetailScroll from './useDetailScroll.js';

export default function AdvertisingPauseDialog({ action, busy, error, onCancel, onConfirm }) {
  const dialog = useRef(null);
  const verb = action.active ? 'Reactivar' : 'Pausar';
  useDetailScroll(true);
  useEffect(() => { dialog.current?.showModal(); }, []);
  return <dialog ref={dialog} className="advertising-review-dialog advertising-pause-dialog"
    aria-labelledby="advertising-pause-title" aria-describedby="advertising-pause-effect"
    onCancel={event => { event.preventDefault(); if (!busy) onCancel(); }}>
    <form onSubmit={event => { event.preventDefault(); onConfirm(); }}>
      <header><h2 id="advertising-pause-title">¿{verb} el anuncio?</h2></header>
      <div className="advertising-review-body">
        <p><strong>{action.title}</strong></p>
        <p id="advertising-pause-effect">{action.active
          ? 'El anuncio volverá a mostrarse y se reanudará el conteo del tiempo restante.'
          : 'El anuncio dejará de mostrarse. Conservarás el tiempo de pauta que quede.'}</p>
        {error && <p className="advertising-error" role="alert">{error}</p>}
      </div>
      <footer>
        <button type="button" className="advertising-secondary" disabled={busy} onClick={onCancel} autoFocus>Cancelar</button>
        <button type="submit" className="advertising-primary" disabled={busy}>{busy ? 'Guardando…' : verb + ' anuncio'}</button>
      </footer>
    </form>
  </dialog>;
}
