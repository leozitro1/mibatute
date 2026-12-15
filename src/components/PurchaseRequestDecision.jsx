import PurchaseConfirmation from './PurchaseConfirmation.jsx';
import ReputationSummary from './ReputationSummary.jsx';

export default function PurchaseRequestDecision({ decision, busy, error, onClose, onConfirm }) {
  const { row, action } = decision;
  return <PurchaseConfirmation title={action === 'accept' ? 'Aceptar compra' : action === 'reject' ? 'Rechazar solicitud' : 'Cancelar solicitud'}
    product={row.title} quantity={row.interested_units} price={row.purchase_request.price}
    busy={busy} onClose={onClose} onConfirm={onConfirm}
    confirmLabel={action === 'accept' ? 'Aceptar y conversar' : action === 'reject' ? 'Confirmar rechazo' : 'Confirmar cancelación'}>
    {action === 'accept' ? <>
      <p>Comprador: {row.other_name}</p>
      <ReputationSummary userId={row.buyer_id} reputation={{ promedio: row.buyer_rating, total: row.buyer_rating_count }} />
      <p>Las unidades se descuentan definitivamente de este ciclo. Si la negociación fracasa, no volverán a estar disponibles dentro del mismo ciclo. Aceptar no cuesta créditos y abre el chat para acordar el pago y la entrega.</p>
      {row.interested_units === row.inventory_available && <p className="font-bold">Al comprometer las últimas unidades se cierra el ciclo. Para volver a ofrecer el producto, renueva el ciclo. Si la publicación es gratuita, necesitas un cupo disponible y el nuevo ciclo incluye una unidad. Para mantener varias puedes desbloquear el inventario. Si la publicación es pagada, la renovación usa créditos e incluye el inventario desbloqueado.</p>}
    </> : <p>Se notificará a la otra persona y no se descontarán unidades ni créditos.</p>}
    {error && <p role="alert">{error}</p>}
  </PurchaseConfirmation>;
}
