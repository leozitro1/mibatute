import { ALL_CITIES } from './publicSite.js';

export const CITY_PREFERENCE_KEY = 'mercaremate.catalog.city';
const aliases = new Map([
  ['bogota dc','bogota'], ['bogota d c','bogota'], ['bogota distrito capital','bogota'],
  ['santafe de bogota','bogota'], ['santa fe de bogota','bogota'],
  ['santiago de cali','cali'], ['cartagena de indias','cartagena'],
]);

export function cityKey(value) {
  if (typeof value !== 'string' || value.length > 160) return '';
  const normalized = value.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase()
    .replace(/[^a-z0-9]+/g,' ').trim();
  return aliases.get(normalized) || normalized;
}

export function vercelCityHint(headers) {
  const read = name => typeof headers?.get === 'function' ? headers.get(name) : headers?.[name];
  const country = read('x-vercel-ip-country');
  const city = read('x-vercel-ip-city');
  if (typeof country !== 'string' || country.toUpperCase() !== 'CO' || typeof city !== 'string' || city.length > 160) return undefined;
  try {
    const decoded = decodeURIComponent(city);
    return /^[\p{L}\p{M}\p{N} .,'-]{1,80}$/u.test(decoded) ? decoded : undefined;
  } catch { return undefined; }
}

export function readCityPreference(storage) {
  try { return (storage ?? globalThis.localStorage).getItem(CITY_PREFERENCE_KEY) || ''; } catch { return ''; }
}
export function saveCityPreference(city, storage) {
  try { (storage ?? globalThis.localStorage).setItem(CITY_PREFERENCE_KEY,city); } catch { /* Storage can be disabled. */ }
}

export function explicitCatalogCity(page, url) {
  return page?.filters?.city || page?.article?.city || url.searchParams.get('ciudad') || url.searchParams.get('city')
    || (page?.filters?.category && page?.pagination?.page > 1 ? ALL_CITIES : '');
}

export function resolveCatalogCity({cities, manualCity, explicitCity, rememberedCity, profileCity, ipCity, allowAll = false}) {
  const enabled = cities.filter(row=>row.active!==false && row.city);
  const names = new Map(enabled.map(row=>[cityKey(row.city),row.city]));
  for (const candidate of [manualCity,explicitCity,rememberedCity,profileCity,ipCity,'Bogotá']) {
    if (allowAll && candidate === ALL_CITIES) return ALL_CITIES;
    const match = names.get(cityKey(candidate));
    if (match) return match;
  }
  return enabled[0]?.city || 'Bogotá';
}
