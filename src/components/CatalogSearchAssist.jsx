import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { supabase } from '../supabase/supabaseClient';
import { readRecentSearches, rememberSearch, writeRecentSearches } from './catalogSearch.js';

export default function CatalogSearchAssist({ term, city, onChoose }) {
  const [response, setResponse] = useState(null);
  const [recent, setRecent] = useState(readRecentSearches);
  const query = term.trim();
  useEffect(() => {
    if (query.length < 2) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      const {data,error} = await supabase.rpc('catalog_search_suggestions',{p_term:query,p_city:city}).abortSignal(controller.signal);
      if (!error && !controller.signal.aborted) setResponse({query,city,items:data || []});
    }, 280);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [query, city]);
  const suggestions = response?.query === query && response.city === city ? response.items : [];
  const items = query ? suggestions : recent;
  if (!items.length) return null;
  function remove(value) {
    const next = value ? recent.filter(item => item !== value) : [];
    setRecent(next);
    writeRecentSearches(next);
  }
  return <div className="absolute inset-x-0 top-full z-50 mt-1 max-h-64 overflow-y-auto rounded-xl border border-gray-200 bg-white p-2 shadow-sm"
    onPointerDown={event=>{if(event.target.closest('button')) event.preventDefault();}}>
    <div className="flex items-center justify-between gap-2 px-2 text-xs text-gray-600">
      <span>{query ? 'Sugerencias' : 'Búsquedas recientes'}</span>
      {!query && <button type="button" onClick={()=>remove()}>Borrar todas</button>}
    </div>
    <ul>
      {items.map(item=><li key={item} className="flex items-center gap-2">
        <button type="button" className="min-w-0 flex-1 break-words rounded-lg px-2 py-2 text-left text-sm hover:bg-gray-50"
          onClick={()=>{rememberSearch(item);onChoose(item);}}>{item}</button>
        {!query && <button type="button" className="p-2" aria-label={`Eliminar búsqueda ${item}`} onClick={()=>remove(item)}><X size={14}/></button>}
      </li>)}
    </ul>
  </div>;
}
