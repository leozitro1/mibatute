import { isSaleArticle } from '../supabase/articleContext.js';
import { preferLatestArticle } from './articleState.js';
import { isPublicationUnavailable } from './articleLifetime.js';
import { saleCancellation, donationRejection } from '../supabase/rescatesQuery.js';

export const DEFAULT_PROFILE_FILTERS = Object.freeze({
  search: '', status: 'todos', type: 'todos', activity: 'todos', featured: false, discounted: false, sort: 'priority',
});

export const DEFAULT_SALES_FILTERS = Object.freeze({
  search: '', status: 'all', activity: 'todos', sort: 'priority',
});

function normalize(value) {
  return String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

function statusOf(article) {
  const status = normalize(article.estado || article.status || 'disponible');
  return { available: 'disponible', reserved: 'reservado', delivered: 'entregado',
    'en revision': 'en_revision', revision: 'en_revision', review: 'en_revision' }[status] || status;
}

export function isProfileInventoryExhausted(article) {
  return isSaleArticle(article) && article.inventory_available === 0
    && article.inventory_reserved === 0 && statusOf(article) !== 'entregado';
}

export function canRateProfileArticle(article, { rescates = false, userId } = {}) {
  if (statusOf(article) !== 'entregado') return false;
  const recipient = isSaleArticle(article)
    ? article.buyer_id || article.buyerId
    : article.ganador_id || article.winner_id || article.winnerUid || article.recipient_id;
  if (!recipient) return false;
  return !rescates || (!!article.owner_id && !!userId && String(recipient) === String(userId));
}

export function hasPendingPurchaseRequest(article, now = Date.now(), row = {}) {
  const chat = article.transaction_chat;
  const request = row.purchase_request ?? chat?.purchase_request;
  return ['disponible', 'reservado'].includes(statusOf(article))
    && !isPublicationUnavailable(article, now)
    && (row._chatStatus || chat?.status) === 'pending'
    && request?.outcome === 'pending' && Date.parse(request.expires_at) > now;
}

export function hasPendingProfileRequest(article, {
  rescates = false, row = {}, posts = new Map(), notifications = {}, now = Date.now(),
} = {}) {
  const status = statusOf(article);
  const chatStatus = row._chatStatus || article.transaction_chat?.status;
  if (saleCancellation(row) || donationRejection(row) || chatStatus === 'closed'
    || isPublicationUnavailable(article, now)) return false;
  if (isSaleArticle(article)) {
    if (row.purchase_request || article.transaction_chat?.purchase_request) {
      return hasPendingPurchaseRequest(article, now, row);
    }
    return status === 'reservado' && !!(article.buyer_id || article.buyerId)
      && chatStatus === 'pending' && !(row._chatApprovedAt || article.transaction_chat?.approved_at);
  }
  if (status !== 'disponible' || article.ganador_id || article.winner_id || article.winnerUid || article.recipient_id) return false;
  if (rescates) return ['postulaciones', 'chats'].includes(row._source);
  const id = String(article.id || article.articulo_id || '');
  if (posts.has(id)) return posts.get(id) === true;
  if (Number.isInteger(article.interested_count)) return article.interested_count > 0;
  return Number(notifications[id]?.newSolicitudes || 0) > 0;
}

export function filterProfileItems(items, filters, {
  rescates = false, unread = new Map(), notifications = {}, chats = new Map(),
  posts = new Map(), overrides = new Map(), featured = {}, rated = new Set(), userId, now = Date.now(), publicationAdministration = false,
} = {}) {
  const term = normalize(filters.search);
  return items.map((row, index) => {
    const raw = rescates ? row.articulo || {} : row;
    const id = String(raw.id || raw.articulo_id || row.articulo_id || '');
    const article = preferLatestArticle(raw, overrides.get(id));
    const status = rescates && (row.purchaseCanceled || saleCancellation(row) || donationRejection(row)) ? 'cancelado'
      : isPublicationUnavailable(article, now) ? 'vencido'
        : statusOf(article);
    const sale = isSaleArticle(article);
    const exhausted = !rescates && status !== 'vencido' && isProfileInventoryExhausted(article);
    const hasUnread = !publicationAdministration && (unread.get(id) === true || Number(notifications[id]?.unreadChats || 0) > 0);
    const hasChat = chats.get(id) === true || !!row._chatId || !!article.transaction_chat?.id;
    const pending = !publicationAdministration && hasPendingProfileRequest(article, { rescates, row, posts, notifications, now });
    const hasRequests = sale ? pending : (rescates
      ? ['postulaciones', 'chats'].includes(row._source)
      : posts.get(id) === true || Number(notifications[id]?.newSolicitudes || 0) > 0);
    const isFeatured = featured[id] ?? article.is_featured ?? article.isFeatured ?? false;
    const canRate = !publicationAdministration && status !== 'cancelado' && canRateProfileArticle(article, { rescates, userId });
    const ratingOrder = canRate ? (rated.has(id) ? 2 : 0) : 1;
    return { row: rescates ? { ...row, articulo: article } : article, article, status, sale, exhausted,
      hasUnread, hasChat, hasRequests, pending, isFeatured, ratingOrder, index };
  }).filter(item => {
    if (term && !normalize([item.article.title || item.article.titulo,item.article.city || item.article.ciudad,item.article.locality || item.article.localidad_es,item.article.location_reference].filter(Boolean).join(' ')).includes(term)) return false;
    const matchesStatus = {
      todos: true,
      pendiente: item.pending,
      agotado: item.exhausted,
    };
    if (!(matchesStatus[filters.status] ?? (item.status === filters.status))) return false;
    if (filters.type !== 'todos' && item.sale !== (filters.type === 'venta')) return false;
    if (filters.featured && !item.isFeatured) return false;
    if (publicationAdministration && filters.discounted) {
      const offer = item.article.sale_offer;
      if (!item.sale || item.status !== 'disponible' || item.article.inventory_available === 0
        || !offer || offer.retired || offer.active === false) return false;
    }
    if (filters.activity === 'unread' && !item.hasUnread) return false;
    if (filters.activity === 'chat' && !item.hasChat) return false;
    if (filters.activity === 'requests' && !item.hasRequests) return false;
    if (filters.activity === 'pending' && !item.pending) return false;
    return true;
  }).sort((a, b) => {
    if (a.pending !== b.pending) return a.pending ? -1 : 1;
    if (a.ratingOrder !== b.ratingOrder) return a.ratingOrder - b.ratingOrder;
    if (filters.sort === 'priority') {
      const priority = item => item.status === 'cancelado' ? 5 : item.hasUnread ? 0 : item.status === 'reservado' ? 1 : item.pending ? 2 : item.status === 'entregado' ? 4 : 3;
      const difference = priority(a) - priority(b);
      if (difference) return difference;
    }
    const date = item => Date.parse(item.article.created_at || item.row.created_at || '') || 0;
    const difference = date(a) - date(b);
    return (filters.sort === 'oldest' ? difference : -difference) || a.index - b.index;
  }).map(item => item.row);
}
