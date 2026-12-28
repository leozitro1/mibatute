import { createElement, useContext, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, Percent, X } from 'lucide-react';
import { ManageOffer } from './Offers.jsx';
import { OfferOptions } from './offerContext.js';
import './SaleSafetyDialog.css';
import './PublicationActions.css';

export default function PublicationActions({ title, actions, offerArticle, onOfferSaved }) {
  const options = useContext(OfferOptions);
  const dialog = useRef(null);
  const heading = useId();
  const [showOffer, setShowOffer] = useState(false);
  const offer = offerArticle?.sale_offer;
  const canShowOffer = offerArticle && options && !offer?.retired && (offer || options.enabled);
  if (!actions.length && !canShowOffer) return null;

  const close = () => dialog.current?.close();
  return <>
    <button type="button" className="profile-row-message" aria-haspopup="dialog"
      aria-label={`Acciones de ${title}`} onClick={() => dialog.current.showModal()}>Acciones</button>
    {createPortal(
      <dialog ref={dialog} className="sale-safety-dialog publication-actions-dialog" aria-labelledby={heading}
        onClose={() => setShowOffer(false)}
        onClick={event => { if (event.target === event.currentTarget) close(); }}
        onKeyDown={event => event.stopPropagation()}>
        <div className="sale-safety-dialog-surface">
          <header className="sale-safety-dialog-heading">
            <div><h2 id={heading}>{showOffer ? 'Descuento' : 'Acciones'}</h2><p>{title}</p></div>
            <button type="button" className="site-icon-close inline-flex items-center justify-center h-9 w-9 shrink-0 rounded-lg hover:bg-gray-100"
              aria-label="Cerrar acciones" onClick={close}><X size={20} /></button>
          </header>
          <div className="sale-safety-dialog-content publication-actions-body">
            {showOffer && canShowOffer ? <>
              <button type="button" className="publication-actions-back" onClick={() => setShowOffer(false)}>
                <ArrowLeft size={16} aria-hidden="true" />Volver a acciones
              </button>
              <ManageOffer article={offerArticle} onSaved={onOfferSaved}
                key={JSON.stringify([offerArticle.id, offerArticle.price, offer])} />
            </> : <div className="publication-actions-grid">
              {canShowOffer && <button type="button" onClick={() => setShowOffer(true)}>
                <Percent size={22} aria-hidden="true" />
                {offer?.active ? 'Descuento activo' : offer ? 'Descuento programado' : 'Descuento'}
              </button>}
              {actions.map(({ label, icon, run, disabled, danger }) =>
                <button type="button" key={label} disabled={disabled} className={danger ? 'publication-action-danger' : ''}
                  onClick={() => { close(); run(); }}>
                  {createElement(icon, { size: 22, 'aria-hidden': true })}{label}
                </button>
              )}
            </div>}
          </div>
        </div>
      </dialog>, document.body)}
  </>;
}
