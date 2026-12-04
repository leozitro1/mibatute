import { useEffect, useRef } from 'react';
import { formatSalePrice } from '../config/salePrice.js';

export default function PurchaseConfirmation({ title, product, quantity, price, children, busy, onClose, onConfirm, confirmLabel, confirmDisabled = false }) {
  const dialog = useRef(null);
  useEffect(() => { dialog.current?.showModal(); }, []);
  return <dialog ref={dialog} aria-label={title}
    className="m-auto w-[calc(100%-2rem)] max-w-md rounded-xl border border-gray-200 bg-white p-5 text-gray-900 backdrop:bg-black/50"
    onCancel={event => { event.preventDefault(); if (!busy) onClose(); }}>
    <h2 className="text-lg font-bold">{title}</h2>
    {product && <p className="mt-2 font-semibold">{product}</p>}
    {quantity != null && <p className="my-2 text-sm">{quantity} × {formatSalePrice(price)} · <strong>Total {formatSalePrice(price * quantity)}</strong></p>}
    <div className="space-y-2 text-sm">{children}</div>
    <div className="mt-4 flex flex-wrap justify-end gap-2">
      <button type="button" autoFocus disabled={busy} onClick={onClose} className="min-h-11 rounded-lg border px-3">Cancelar</button>
      <button type="button" disabled={busy || confirmDisabled} onClick={onConfirm} className="min-h-11 rounded-lg bg-forest-green px-3 font-semibold text-white disabled:opacity-50">{confirmLabel}</button>
    </div>
  </dialog>;
}
