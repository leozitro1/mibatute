import { useEffect, useId, useRef } from 'react';
import { formatSalePrice } from '../config/salePrice.js';
import './PurchaseConfirmation.css';

export default function PurchaseConfirmation({ title, product, quantity, price, children, busy, onClose, onConfirm, confirmLabel, confirmDisabled = false }) {
  const dialog = useRef(null);
  const titleId = useId();
  useEffect(() => { dialog.current?.showModal(); }, []);
  return <dialog ref={dialog} aria-labelledby={titleId} className="purchase-confirmation"
    onCancel={event => { event.preventDefault(); if (!busy) onClose(); }}>
    <h2 id={titleId}>{title}</h2>
    {(product || quantity != null) && <div className="purchase-confirmation-summary">
      {product && <p className="purchase-confirmation-product">{product}</p>}
      {quantity != null && <>
        <p className="purchase-confirmation-units">{quantity} × {formatSalePrice(price)}</p>
        <dl className="purchase-confirmation-total">
          <dt>Total</dt>
          <dd>{formatSalePrice(price * quantity)}</dd>
        </dl>
      </>}
    </div>}
    <div className="purchase-confirmation-copy">{children}</div>
    <div className="purchase-confirmation-actions">
      <button type="button" autoFocus disabled={busy} onClick={onClose}>Cancelar</button>
      <button type="button" disabled={busy || confirmDisabled} onClick={onConfirm}>{busy ? 'Procesando…' : confirmLabel}</button>
    </div>
  </dialog>;
}
