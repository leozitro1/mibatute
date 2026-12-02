import {LEGAL_READY} from '../legal/config.js';
const env = import.meta.env ?? globalThis.process?.env ?? {};
function siteOrigin(value) {
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' || (url.protocol === 'http:' && ['localhost','127.0.0.1','[::1]'].includes(url.hostname))) return url.origin;
  } catch { /* Invalid configuration uses the provisional domain. */ }
  return 'https://www.mibatute.com';
}
export const SITE_URL = siteOrigin(env.VITE_PUBLIC_SITE_URL);
export const PUBLIC_INDEX_ENABLED = LEGAL_READY && env.VITE_PUBLIC_INDEX_ENABLED === 'true';
export const ARTICLE_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const productPath = (id, slug) => '/producto/' + (slug ? slug+'-' : '') + id;

export const ALL_CITIES = 'Todas las ciudades';
