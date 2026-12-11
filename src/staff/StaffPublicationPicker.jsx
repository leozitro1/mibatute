import { useState } from 'react';
import { Search } from 'lucide-react';
import { staffRpc } from './staffClient.js';

const publicationId = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;

export default function StaffPublicationPicker({ selected, onSelect, recent = [], mode, disabled }) {
  const [term, setTerm] = useState('');
  const [results, setResults] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const options = results?.rows ?? recent;
  const selectedIsListed = options.some(row => row.id === selected?.id);

  async function search(event) {
    event.preventDefault();
    const query = term.trim();
    if (!query || busy) return;
    setError('');
    setResults(null);
    if (publicationId.test(query)) {
      onSelect({ id: query, title: 'Publicación por código' });
      return;
    }
    setBusy(true);
    try {
      setResults(await staffRpc('staff_queue', { p_section: 'articles', p_search: query, p_page: 1, p_filters: mode ? { mode } : {} }));
    } catch (failure) { setError(failure.message); }
    finally { setBusy(false); }
  }

  return <div className="staff-settings-stack">
    <form className="staff-settings-fields staff-settings-inline" onSubmit={search}>
      <label>Buscar publicación
        <input type="search" value={term} required maxLength={100} placeholder="Título o código de la publicación"
          disabled={busy || disabled} onChange={event => setTerm(event.target.value)} />
      </label>
      <button className="staff-button" type="submit" disabled={busy || disabled}><Search size={15} aria-hidden="true" />{busy ? 'Buscando…' : 'Buscar'}</button>
    </form>
    {error && <p role="alert" className="staff-settings-feedback">{error}</p>}
    {results && !options.length && <p role="status">No se encontraron publicaciones con ese título.</p>}
    {results?.total > options.length && <p role="status">Se muestran {options.length} de {results.total}. Escribe un título más específico.</p>}
    {(options.length > 0 || selected) && <label className="staff-settings-field">{results ? 'Resultados de búsqueda' : recent.length ? 'Publicaciones para revisión' : 'Publicación seleccionada'}
      <select disabled={disabled} value={selected?.id || ''} onChange={event => onSelect(options.find(row => row.id === event.target.value) ?? null)}>
        <option value="">Selecciona una publicación</option>
        {selected && !selectedIsListed && <option value={selected.id}>{selected.title}</option>}
        {options.map(row => <option key={row.id} value={row.id}>
          {[row.title, row.owner_name, row.locality || row.city, row.subcategory].filter(Boolean).join(' · ')}
        </option>)}
      </select>
    </label>}
  </div>;
}
