export function saleCancellation(row) {
  const article = row?.articulo;
  const canceledAt = Date.parse(row?._canceledAt || '');
  if (!String(article?.mode || article?.tipo || '').toLowerCase().includes('venta')
    || row?._chatStatus !== 'closed' || !Number.isFinite(canceledAt) || !row?._canceledBy) return null;
  const bySeller = String(row._canceledBy) === String(article.owner_id);
  return { bySeller, expiresAt: canceledAt + 24 * 60 * 60 * 1000 };
}

export function isRescateSaleLocked(row) {
  const article = row?.articulo;
  if (!String(article?.mode || article?.tipo || '').toLowerCase().includes('venta')) return false;
  const status = article?.estado || article?.status;
  return status === 'entregado' || (status === 'reservado' && !!(row._chatApprovedAt || row._chatStatus === 'open'));
}

export function donationRejection(row) {
  const rejectedAt = Date.parse(row?._rejectedAt || '');
  if (row?._source !== 'rechazadas' || !Number.isFinite(rejectedAt)) return null;
  return { expiresAt: rejectedAt + 24 * 60 * 60 * 1000 };
}

export function isRescateVisible(row, userId, now = Date.now()) {
  const article = row?.articulo;
  if (!article || !userId) return false;
  const rejection = donationRejection(row);
  if (rejection) return now < rejection.expiresAt;
  const cancellation = saleCancellation(row);
  if (cancellation) return cancellation.bySeller && now < cancellation.expiresAt;
  const status = String(article.estado || article.status || "disponible").toLowerCase().trim();
  const isSale = String(article.mode || article.tipo || "").toLowerCase().includes("venta");
  if (!isSale) {
    const winner = article.ganador_id || article.winner_id || article.recipient_id;
    return !(["reservado", "entregado"].includes(status) && winner)
      || String(winner) === String(userId);
  }
  if (row._source === 'chats' && row._chatId && row._chatStatus === 'open'
    && row._purchaseRequest?.outcome === 'accepted') return true;
  const buyer = article.buyer_id;
  if (String(buyer || "") === String(userId)) return true;
  const requested = ["postulaciones", "chats"].includes(row._source);
  return requested && (["disponible", "pausado", "en_revision"].includes(status)
    || (status === "reservado" && !buyer));
}

export function canOpenRescateChat(row, userId, hasChat = false) {
  const article = row?.articulo;
  if (!article || !userId) return false;
  if (donationRejection(row)) return false;
  if (saleCancellation(row) || row.purchaseCanceled || closedPurchase(row,userId)?.canceled) return false;
  const status = String(article.estado || article.status || "disponible").toLowerCase().trim();
  const chatStatus = row._chatStatus || article.transaction_chat?.status;
  const purchaseRequest = row._purchaseRequest || article.transaction_chat?.purchase_request;
  if (purchaseRequest && purchaseRequest.outcome !== 'accepted') return false;
  const chatExists = !!(row._chatId || article.transaction_chat?.id || hasChat);
  if (!chatExists || status === "en_revision" || chatStatus === "pending") return false;
  if (chatStatus === "closed" && !["entregado","delivered"].includes(status)) return false;
  if (String(article.mode || article.tipo || "").toLowerCase().includes("venta")) {
    return isRescateVisible(row, userId);
  }
  const winner = article.ganador_id || article.winner_id || article.recipient_id;
  return String(winner || "") === String(userId) && ["reservado", "entregado"].includes(status);
}

export function isWithdrawnPurchase(row) {
  return row?._withdrawnByBuyer === true || (row?._chatStatus === 'closed' && row?._purchaseRequest?.outcome === 'canceled');
}

export const PURCHASE_ARCHIVE_MS = 30 * 24 * 60 * 60 * 1000;

export function closedPurchase(row, userId) {
  const article = row?.articulo;
  if (!article || !userId || !row.articulo_id || !String(article.mode || article.tipo || '').toLowerCase().includes('venta')) return null;
  if (row._closedPurchaseAt) {
    const closedAt = Date.parse(row._closedPurchaseAt);
    return Number.isFinite(closedAt) ? { closedAt, canceled:true, key:`${row._closedPurchaseChat}:${closedAt}` } : null;
  }
  const cancellation = saleCancellation(row);
  const delivered = ['entregado','delivered'].includes(article.estado || article.status)
    && String(article.buyer_id || article.comprador_id || '') === String(userId);
  const closedRequest = row._chatStatus === 'closed'
    && ['rejected','expired','canceled','unavailable','price_changed'].includes(row._purchaseRequest?.outcome);
  const canceled = !!cancellation || closedRequest;
  const closedAt = cancellation ? Date.parse(row._canceledAt)
    : closedRequest ? Date.parse(row._purchaseRequest.resolved_at) : delivered ? Date.parse(article.delivered_at) : NaN;
  return Number.isFinite(closedAt) ? { closedAt, canceled, key: `${row._chatId || row.articulo_id}:${closedAt}` } : null;
}

export function closedDonation(row, userId) {
  const article = row?.articulo;
  if (!article || !userId || !row.articulo_id
    || !['donacion','donación'].includes(String(article.mode || article.tipo || '').toLowerCase())) return null;
  const winner = article.ganador_id || article.winner_id || article.winnerUid || article.recipient_id;
  const delivered = ['entregado','delivered'].includes(article.estado || article.status) && String(winner || '') === String(userId);
  const rejection = donationRejection(row);
  const closedAt = rejection ? Date.parse(row._rejectedAt) : delivered ? Date.parse(article.delivered_at) : NaN;
  return Number.isFinite(closedAt) ? {closedAt,key:`donacion:${row.id || row.articulo_id}:${closedAt}`} : null;
}

export async function queryMisRescates(client, userId, { includeClosedPurchases = false } = {}) {
  if (!userId) return { data: [], error: null };

  const posts = await client.rpc("my_rescue_applications");
  const chats = await client.from("chats")
    .select("id,articulo_id,created_at,status,approved_at,canceled_at,canceled_by,purchase_request")
    .eq("buyer_id", userId);
  const purchases = await client.rpc("my_market_purchases");

  // A failed source must not look like an empty rescue history.
  const error = posts.error || chats.error || purchases.error;
  if (error) return { data: [], error };

  const byId = new Map((purchases.data || []).map(article => [article.id,article]));
  const rows = [
    ...(posts.data || []).map(row => ({ ...row, _source: row._source || "postulaciones" })),
    ...(chats.data || []).map(row => ({ ...row, articulo: byId.get(row.articulo_id) || row.articulo, _source: "chats", _chatId: row.id, _chatStatus: row.status,
      _purchaseRequest: row.purchase_request, _canceledAt: row.canceled_at, _canceledBy: row.canceled_by, _chatApprovedAt: row.approved_at })),
    ...(purchases.data || []).filter(article => String(article.buyer_id || article.comprador_id || "")===String(userId)).map(article => ({
      id: article.id,
      articulo_id: article.id,
      created_at: article.created_at,
      articulo: article,
      _source: "compras",
    })),
  ];
  const articles = new Map();
  const closedApplications = [];
  for (const row of rows) {
    if (includeClosedPurchases && donationRejection(row) && closedDonation(row,userId)) {
      closedApplications.push(row);
      continue;
    }
    if (!row.articulo_id || !row.articulo) continue;
    const key = String(row.articulo_id);
    const previous = articles.get(key);
    if (!previous) articles.set(key, row);
    else articles.set(key, { ...previous, articulo: row.articulo,
      _chatId: row._chatId || previous._chatId, _chatStatus: row._chatStatus || previous._chatStatus,
      _purchaseRequest: row._purchaseRequest || previous._purchaseRequest,
      _canceledAt: Object.hasOwn(row, '_canceledAt') ? row._canceledAt : previous._canceledAt,
      _canceledBy: Object.hasOwn(row, '_canceledBy') ? row._canceledBy : previous._canceledBy,
      _chatApprovedAt: Object.hasOwn(row, '_chatApprovedAt') ? row._chatApprovedAt : previous._chatApprovedAt });
  }
  return {
    data: [...articles.values(),...closedApplications].filter(row => (includeClosedPurchases && (closedPurchase(row,userId) || closedDonation(row,userId))) || isRescateVisible(row, userId))
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at)),
    error: null,
  };
}
