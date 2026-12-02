import { useId, useState } from 'react';

const input = 'w-full border-2 border-gray-100 rounded-xl p-3 outline-none focus:border-forest-green';

export default function ProductAttributeFields({ fields, values, onChange, disabled }) {
  const prefix = useId();
  const [customFields, setCustomFields] = useState({});
  if (!fields.length) return null;
  return <fieldset disabled={disabled} className="grid grid-cols-1 sm:grid-cols-2 gap-4 min-w-0">
    <legend className="mb-2 text-xs font-semibold text-gray-600">Características del producto</legend>
    {fields.map(field => {
      const id = `${prefix}-${field.id}`, value = values?.[field.id];
      const label = <>{field.name}{field.unit ? ` (${field.unit})` : ''}{field.required ? ' *' : ''}</>;
      if (field.type === 'multiple') return <fieldset key={field.id} className="min-w-0">
        <legend className="text-xs font-semibold text-gray-600">{label}</legend>
        {field.options.map(option => <label key={option} className="flex gap-2 items-center text-sm mt-1">
          <input type="checkbox" checked={Array.isArray(value) && value.includes(option)} onChange={event => {
            const prior = Array.isArray(value) ? value : [];
            onChange(field.id, event.target.checked ? [...prior, option] : prior.filter(item => item !== option));
          }} />{option}</label>)}
      </fieldset>;
      const hasOther = field.type === 'select' && field.options.includes('Otra');
      const current = value == null ? '' : String(value);
      const usingOther = hasOther && current !== '' && (customFields[field.id] || !field.options.includes(current));
      const selected = usingOther ? 'Otra' : current;
      return <div key={field.id} className="min-w-0">
        <label htmlFor={id} className="block text-[10px] font-black text-gray-400 uppercase mb-1">{label}</label>
        {['select','boolean'].includes(field.type) ? <select id={id} className={input} required={field.required}
          value={selected} onChange={event => {
            const next = event.target.value;
            if (hasOther) setCustomFields(previous => ({ ...previous, [field.id]: next === 'Otra' }));
            onChange(field.id, next === '' ? null : field.type === 'boolean' ? next === 'true' : next);
          }}>
          <option value="">Selecciona…</option>
          {field.type === 'boolean' ? <><option value="true">Sí</option><option value="false">No</option></> :
            field.options.map(option => <option key={option}>{option}</option>)}
        </select> : <input id={id} className={input} type={field.type} step={field.type === 'number' ? 'any' : undefined} maxLength={250}
          required={field.required} value={value ?? ''} onChange={event => {
            const next = event.target.value;
            onChange(field.id, next === '' ? null : field.type === 'number' ? Number(next) : next);
          }} />}
        {hasOther && selected === 'Otra' && <input
          aria-label={`Indica otra opción para ${field.name}`} placeholder="Especifica (opcional)"
          className={`${input} mt-2`} maxLength={250} value={current === 'Otra' ? '' : current}
          onChange={event => onChange(field.id, event.target.value || 'Otra')} />}
      </div>;
    })}
  </fieldset>;
}
