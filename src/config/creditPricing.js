export const CREDIT_UNIT_PRICE_COP = 2500;
export function formatCOP(amount, maximumFractionDigits = 0) {
  return '$' + new Intl.NumberFormat('es-CO', { maximumFractionDigits }).format(amount);
}
