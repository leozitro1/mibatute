export function parseLocalities(value) {
  const names = value.split(/[,\n]+/).map(name => name.trim()).filter(Boolean);
  const key = name => name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ');
  let error = '';
  if (!names.length) error = 'Añade al menos una localidad.';
  else if (names.length > 100) error = 'Añade como máximo 100 localidades.';
  else if (names.some(name => name.length < 2 || name.length > 80 || [...name].some(char => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127))) error = 'Cada localidad debe tener entre 2 y 80 caracteres.';
  else if (new Set(names.map(key)).size !== names.length) error = 'La lista contiene localidades repetidas.';
  return { names, valid: !error, error };
}
