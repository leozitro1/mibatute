import { isPublicationExpired } from './articleLifetime.js';

export function isPurchaseReserved(article, now = Date.now()) {
  return article?.has_open_purchase === true && (
    article.inventory_available === 0
    || [article.estado, article.status].includes('vencido')
    || isPublicationExpired(article, now)
  );
}

export function isCatalogReservationHidden(article, now = Date.now()) {
  const deadline = Date.parse(article?.catalog_hide_at || '');
  return Number.isFinite(deadline) && now >= deadline;
}
