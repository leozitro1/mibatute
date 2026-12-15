import { safeSponsorUrl } from './model.js';

// CSS-pixel widths of the supplied desktop references (2x captures).
export const AD_WEB_PREVIEW_WIDTHS = Object.freeze({ sidebar: 252, listing: 229 });

export function advertisingPreviewContent(draft = {}, image = '') {
  return {
    placement: draft.placement === 'listing' ? 'listing' : 'sidebar',
    title: String(draft.title || 'El título de tu anuncio').slice(0, 100),
    description: String(draft.description || 'La descripción de tu producto o servicio.').slice(0, 250),
    brand: String(draft.brand || 'Tu empresa').slice(0, 80),
    city: String(draft.city || 'Bogotá').slice(0, 100), locality: String(draft.locality || '').slice(0, 100),
    image: typeof image === 'string' && image.startsWith('blob:') ? image : safeSponsorUrl(image, import.meta.env?.DEV) || '/demo-furniture-sponsor.jpg',
    mobile_image: safeSponsorUrl(draft.mobile_image, import.meta.env?.DEV),
    link: safeSponsorUrl(draft.link), price: Math.min(1_000_000_000, Math.max(0, Number(draft.price) || 0)),
  };
}

export function advertisingPreviewViewport(mode, windowWidth) {
  return mode === 'mobile' ? (windowWidth < 768 ? Math.max(280, windowWidth) : 390) : (windowWidth >= 1024 ? windowWidth : 1280);
}

export function advertisingPreviewMessage(event, frameWindow, origin) {
  return !!frameWindow && event.source === frameWindow && event.origin === origin &&
    ['mb:ad-preview-ready', 'mb:ad-preview-size'].includes(event.data?.type);
}

export function advertisingPreviewBounds(value, viewport) {
  if (!value || !['width', 'height', 'left', 'top'].every(key => Number.isFinite(value[key]))) return null;
  if (value.width < 1 || value.width > viewport || value.height < 1 || value.height > 1200 || value.left < 0 || value.top < 0 || value.left + value.width > viewport + 1 || value.top > 500) return null;
  return Object.fromEntries(['width', 'height', 'left', 'top'].map(key => [key, value[key]]));
}
