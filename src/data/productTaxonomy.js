export function categoryFields(categories, category, subcategory) {
  const parent = categories.find(row => row.key === category);
  const child = parent?.children?.find(row => row.key === subcategory);
  return [...new Map([...(parent?.attributes || []), ...(child?.attributes || [])].map(field => [field.id, field])).values()]
    .filter(field => field.active !== false).sort((a,b) => (a.position ?? 0) - (b.position ?? 0));
}

export function taxonomyError(categories, form, validateText = () => '') {
  const parent = categories.find(row => row.key === form.category);
  const mode = parent?.condition ?? 'required';
  if (mode !== 'none' && ((mode === 'required' && form.conditionScore == null) ||
    (form.conditionScore != null && (!Number.isInteger(Number(form.conditionScore)) || Number(form.conditionScore) < 1 || Number(form.conditionScore) > 10)))) {
    return 'Indica el estado del artículo entre 1 y 10.';
  }
  for (const field of categoryFields(categories, form.category, form.subcategory)) {
    const value = form.catalogAttributes?.[field.id];
    if (value == null || value === '' || (Array.isArray(value) && !value.length)) {
      if (field.required) return `Completa el atributo ${field.name}.`;
      continue;
    }
    const valid = {
      text: () => typeof value === 'string' && value.trim().length > 0 && value.length <= 250 && !validateText(value),
      number: () => Number.isFinite(value),
      boolean: () => typeof value === 'boolean',
      select: () => field.options.includes(value)
        || (field.id === 'almacenamiento' && Number.isFinite(value) && value > 0
          && (field.options.includes(String(value)) || field.options.includes('Otra')))
        || (field.options.includes('Otra') && typeof value === 'string'
          && value.trim().length > 0 && value.length <= 250 && !validateText(value)),
      multiple: () => Array.isArray(value) && value.every(option => field.options.includes(option)),
    }[field.type]?.();
    if (!valid) return `Revisa el valor de ${field.name}.`;
  }
  return '';
}
