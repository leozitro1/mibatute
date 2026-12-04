import PurchaseConfirmation from './PurchaseConfirmation.jsx';
import { creditLabel } from '../supabase/publicationCredits.js';

export default function InventoryUnlockConfirmation({ offer, included, busy, onClose, onConfirm }) {
  const sufficient = offer.balance >= offer.cost;
  return <PurchaseConfirmation title="Desbloquea tu inventario" busy={busy}
    confirmDisabled={!sufficient} onClose={onClose} onConfirm={onConfirm} confirmLabel="Desbloquear inventario">
    <p>Tu publicación gratuita incluye {included === 1 ? 'una unidad' : `${included} unidades`}. Utiliza {offer.cost === 1 ? 'un crédito' : creditLabel(offer.cost)} para vender hasta {offer.unitsLimit === 5 ? 'cinco' : offer.unitsLimit} unidades del mismo producto durante este ciclo de publicación.</p>
    <dl className="grid grid-cols-2 gap-1">
      <dt>Costo</dt><dd>{creditLabel(offer.cost)}</dd>
      <dt>Saldo disponible</dt><dd>{creditLabel(offer.balance)}</dd>
      <dt>Saldo posterior</dt><dd>{sufficient ? creditLabel(offer.balance - offer.cost) : 'Saldo insuficiente'}</dd>
    </dl>
  </PurchaseConfirmation>;
}
