export const SALE_PRICE_ERROR = 'Ingresa un precio válido mayor a $0 COP.';

export function isValidSalePrice(value) {
  if (typeof value !== 'number' && typeof value !== 'string') return false;
  if (typeof value === 'string' && !/^\+?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(value.trim())) return false;
  const price = Number(value);
  return Number.isFinite(price) && price > 0;
}

const salePriceFormatter = new Intl.NumberFormat('es-CO', {
  style: 'currency', currency: 'COP', minimumFractionDigits: 0, maximumFractionDigits: 20,
});

export function formatSalePrice(value) {
  return isValidSalePrice(value) ? salePriceFormatter.format(value) : '';
}
