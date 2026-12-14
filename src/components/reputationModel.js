export const criteria = [
  ['communication', 'Comunicación', 'Excelente comunicación'],
  ['punctuality', 'Puntualidad', 'Muy puntual'],
  ['transparency', 'Transparencia', 'Usuario transparente'],
  ['fulfillment', 'Cumplimiento', 'Cumple sus acuerdos'],
  ['kindness', 'Trato y amabilidad', 'Trato excelente'],
];

export const publicRatingRoles = {
  general: 'General', seller: 'Como vendedor', buyer: 'Como comprador',
};

export const ratingRoles = {
  ...publicRatingRoles,
  donor: 'Como donante', beneficiary: 'Como beneficiario',
};

const roles = {
  seller: ['Venta', 'cómo presentó el producto', 'el precio y las condiciones de venta'],
  buyer: ['Compra', 'la claridad de su interés y disponibilidad', 'el precio y las condiciones de compra'],
  donor: ['Donación', 'cómo describió el artículo donado', 'las condiciones de entrega'],
  beneficiary: ['Donación', 'la claridad sobre la recogida', 'las condiciones de recogida'],
};

export function operationLabel(role) {
  return roles[role]?.[0] ?? 'Operación en Mercaremate';
}

export function criterionDescriptions(role) {
  const [, transparency, agreement] = roles[role] ?? ['', 'la información compartida', 'las condiciones acordadas'];
  return [
    'Claridad y respuesta al coordinar la operación.',
    'Respeto por los horarios acordados.',
    `Honestidad en ${transparency}.`,
    `Cumplimiento de ${agreement}.`,
    'Respeto y amabilidad durante la experiencia.',
  ];
}

const display = new Intl.NumberFormat('es-CO', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const date = new Intl.DateTimeFormat('es-CO', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Bogota' });
export const ratingNumber = value => display.format(Number(value));
export const ratingDate = value => date.format(new Date(value));
export const completeScores = scores => scores.length === criteria.length && scores.every(value => Number.isInteger(value) && value >= 1 && value <= 5);
export const scoreMean = scores => completeScores(scores) ? scores.reduce((sum, value) => sum + value, 0) / criteria.length : null;
