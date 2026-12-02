export const EMPTY_PRICE_RANGE = { minPrice: '', maxPrice: '' };
export const CATALOG_ORDER = [
  ['random','Predeterminado'], ['price-asc','Menor precio'], ['price-desc','Mayor precio'],
];

export function catalogPriceError({ minPrice = '', maxPrice = '' }) {
  const valid = value => value === '' || /^\d{1,30}(\.\d{1,9})?$/.test(value);
  if (!valid(minPrice) || !valid(maxPrice)) return 'Ingresa precios en pesos colombianos.';
  if (minPrice !== '' && maxPrice !== '') {
    const sortable = value => {
      const [whole,fraction=''] = String(value).split('.');
      return whole.padStart(30,'0') + fraction.padEnd(9,'0');
    };
    if (sortable(minPrice) > sortable(maxPrice)) return 'El precio mínimo debe ser menor o igual al máximo.';
  }
  return '';
}

const recentKey = 'mercaremate-recent-searches-v1';
export function readRecentSearches(storage) {
  try {
    const items = JSON.parse((storage ?? globalThis.localStorage).getItem(recentKey));
    return Array.isArray(items) ? items.filter(item => typeof item === 'string').slice(0, 8) : [];
  } catch {
    return [];
  }
}
export function writeRecentSearches(items, storage) {
  try { (storage ?? globalThis.localStorage).setItem(recentKey, JSON.stringify(items.slice(0, 8))); } catch { /* El navegador puede desactivar el almacenamiento. */ }
}
export function rememberSearch(term, storage) {
  const query = term.trim().replace(/\s+/g, ' ').slice(0, 160);
  if (!query) return;
  const recent = readRecentSearches(storage).filter(item => item.toLocaleLowerCase('es') !== query.toLocaleLowerCase('es'));
  writeRecentSearches([query, ...recent], storage);
}
