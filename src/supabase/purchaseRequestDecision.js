import { supabase } from './supabaseClient';

export async function resolvePurchaseRequest(row, action) {
  const { data, error } = await supabase.rpc('resolve_purchase_request', {
    p_chat: row.chat_id, p_action: action, p_request: row.purchase_request.id,
    p_price: row.purchase_request.price, p_quantity: row.interested_units, p_available: row.inventory_available,
  });
  if (error) throw error;
  return {
    accepted: data.accepted,
    message: data.conditionsChanged ? 'Cambió el inventario disponible. Revisa y confirma nuevamente.'
      : data.priceChanged ? 'Cambió el precio. El comprador debe confirmar una nueva solicitud.'
      : data.unavailable ? 'La solicitud se cerró porque ya no quedan unidades suficientes.'
      : data.expired ? 'La solicitud venció sin respuesta.' : '',
  };
}
