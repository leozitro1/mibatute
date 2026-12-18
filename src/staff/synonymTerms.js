export function parseSynonyms(title, value) {
  const terms = [title.trim(), ...value.split(/[,;\n]/).map(term => term.trim()).filter(Boolean)];
  const keys = terms.map(term => term.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim());
  let error = '';
  if (!terms[0] || /[,;\n]/.test(title)) error = 'Escribe un solo título para el grupo.';
  else if (terms.length < 2) error = 'Añade al menos un sinónimo.';
  else if (terms.length > 8) error = 'Puedes añadir hasta 7 sinónimos por título.';
  else if (terms.some(term => [...term].length > 70)) error = 'Cada nombre admite hasta 70 caracteres.';
  else if (keys.includes('')) error = 'Cada nombre debe incluir letras o números.';
  else if (new Set(keys).size !== terms.length) error = 'Elimina los nombres repetidos. Las tildes y mayúsculas no cuentan como diferencias.';
  return { terms, error };
}
