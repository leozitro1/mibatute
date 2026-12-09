import {SELLER_REGISTRATION_REQUIRED} from './sellerRegistration.js';

export async function publicationStatus(client) {
  const { data, error } = await client.rpc('sale_publication_status');
  if (error) throw new Error(error.code === 'PGRST202' ? 'Falta habilitar los limites de publicaciones en la base de datos.' : error.message);
  return data;
}

export async function commitPublication(client, { article, requestId, useCredit = false, feature = false, maxCost }) {
  const { data, error } = await client.rpc('publish_article_with_credit', {
    p_article: Number.isInteger(maxCost) ? {...article, max_credit_cost:maxCost} : article, p_request_id: requestId, p_use_credit: useCredit,
    ...(feature?{p_feature:true}:{}),
  });
  if (error?.code === '23514' && error.message?.startsWith('Pregunta ')) {
    return { success: false, code: 'INVALID_ARTICLE_FAQ', error: error.message };
  }
  if (error) return { success: false, ...(error.code===SELLER_REGISTRATION_REQUIRED?{code:error.code}:{}), error: error.code === 'PGRST202'
    ? 'Falta habilitar los limites de publicaciones en la base de datos.' : error.message };
  if (!data || typeof data.success !== 'boolean') return { success: false, error: 'No se pudo confirmar la publicacion. Reintenta sin cambiar el formulario.' };
  return data;
}

export function publicationQuote(status,mode,feature=false, quantity=1) {
  const publicationCost=mode==='venta'&&status?.requiresCredit?(status.publication_cost ?? 1):0;
  const included = Math.min(status?.free_inventory_units ?? 1, status?.units_limit ?? 5);
  const unlockCost = mode==='venta' && !publicationCost && quantity>included ? (status?.inventory_unlock_cost ?? 1) : 0;
  const featureUnitCost=status?.feature_cost ?? 1;
  const featureCost=feature?featureUnitCost:0;
  const balance=Number.isInteger(status?.balance)?Math.max(0,status.balance):0;
  return {publicationCost,unlockCost,featureCost,total:publicationCost+unlockCost+featureCost,balance,included,
    canAddFeature:!!status&&balance>=publicationCost+unlockCost+featureUnitCost,
    sufficient:!!status&&balance>=publicationCost+unlockCost+featureCost};
}

export const creditLabel = amount => `${amount} crédito${amount === 1 ? '' : 's'}`;
export const commercialDate = value => new Date(value).toLocaleDateString('es-CO', {
  timeZone: 'America/Bogota', dateStyle: 'long',
});
