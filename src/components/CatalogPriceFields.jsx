import { useId, useState } from 'react';
import { catalogPriceError } from './catalogSearch.js';

export function CatalogPriceFields({ value, onChange }) {
  const id=useId();
  return <div className="grid grid-cols-2 gap-2">
    {[['minPrice','Mínimo'],['maxPrice','Máximo']].map(([key,label])=><label key={key} htmlFor={id+key} className="min-w-0 text-sm">
      {label} (COP)
      <input id={id+key} type="text" inputMode="decimal" maxLength={40} value={value[key] || ''}
        onChange={event=>onChange({[key]:event.target.value})} className="mt-1 w-full rounded-lg border border-gray-200 px-2 py-2" />
    </label>)}
  </div>;
}

export function CatalogPriceEditor({ value, onApply }) {
  const [draft,setDraft]=useState(value);
  const error=catalogPriceError(draft);
  return <>
    <CatalogPriceFields value={draft} onChange={patch=>setDraft(previous=>({...previous,...patch}))} />
    {error && <p className="mt-2 text-xs text-red-700" role="status">{error}</p>}
    <button type="button" className="mt-2 text-sm font-semibold text-forest-green disabled:opacity-50"
      onClick={()=>onApply(draft)} disabled={!!error}>Aplicar precio</button>
  </>;
}
