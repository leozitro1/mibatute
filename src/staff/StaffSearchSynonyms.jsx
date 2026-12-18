import { useEffect, useState } from 'react';
import { Search, Pencil, Trash2, Power } from 'lucide-react';
import { parseSynonyms } from './synonymTerms.js';
import { staffRpc } from './staffClient';
import StaffSettingsPanel from './StaffSettingsPanel.jsx';

const empty = { id:null, title:'', terms:'', active:true };
const size = 8;

export default function StaffSearchSynonyms() {
  const [groups,setGroups] = useState([]);
  const [draft,setDraft] = useState(empty);
  const [busy,setBusy] = useState(false);
  const [feedback,setFeedback] = useState('');
  const [success,setSuccess] = useState('');
  const [page,setPage] = useState(0);
  const [search,setSearch] = useState('');
  const [loading,setLoading] = useState(true);
  const [failed,setFailed] = useState(false);
  const [revision,setRevision] = useState(0);
  const {terms,error:validation} = parseSynonyms(draft.title,draft.terms);

  const normalize = value => value.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().trim();
  const query = normalize(search);
  const filtered = groups.filter(group=>group.terms.some(term=>normalize(term).includes(query)));
  const visiblePage = Math.min(page,Math.max(0,Math.ceil(filtered.length/size)-1));

  useEffect(()=>{
    let current=true;
    async function load() {
      try {
        const rows=await staffRpc('staff_catalog_search_synonyms');
        if (current) {
          setGroups(rows);
          setPage(previous=>Math.min(previous,Math.max(0,Math.ceil(rows.length/size)-1)));
        }
      } catch {
        if (current) setFailed(true);
      } finally {
        if (current) setLoading(false);
      }
    }
    load();
    return ()=>{current=false;};
  },[revision]);

  function reload() {
    setLoading(true);
    setFailed(false);
    setRevision(n=>n+1);
  }
  function change(next) {
    setDraft(next);
    setFeedback('');
    setSuccess('');
  }
  async function save(event) {
    event.preventDefault();
    if (validation) return setFeedback(validation);
    setBusy(true);
    setFeedback('');
    try {
      await staffRpc('staff_save_catalog_search_synonym',{
        p_id:draft.id,p_terms:terms,p_active:draft.active,
      });
      setSuccess('Grupo «'+terms[0]+'» '+(draft.id?'actualizado.':'creado.'));
      setDraft(empty);
      reload();
    } catch(error) {
      setFeedback(error.code==='22023'
        ? 'El buscador reconoce algunos nombres como iguales. Revisa plurales y variantes como PS5 y PlayStation 5.'
        : error.message);
    } finally { setBusy(false); }
  }
  async function act(group, remove) {
    if (remove && !window.confirm('¿Eliminar el grupo «'+group.terms[0]+'»?')) return;
    setBusy(true);
    setFeedback('');
    setSuccess('');
    try {
      if (remove) {
        await staffRpc('staff_delete_catalog_search_synonym',{p_id:group.id});
        if (draft.id===group.id) setDraft(empty);
      } else {
        await staffRpc('staff_save_catalog_search_synonym',{
          p_id:group.id,p_terms:group.terms,p_active:!group.active,
        });
        if (draft.id===group.id) setDraft(previous=>({...previous,active:!group.active}));
      }
      setSuccess(remove?'Grupo eliminado.':group.active?'Grupo desactivado.':'Grupo activado.');
      reload();
    } catch(error) {
      setFeedback(error.message);
    } finally { setBusy(false); }
  }
  return <StaffSettingsPanel title="Sinónimos del buscador" icon={Search}>
    <form onSubmit={save} className="staff-settings-stack staff-synonym-form">
      <label className="staff-settings-field">Título del grupo
        <input value={draft.title} placeholder="Ej. Celular" maxLength={70} disabled={busy}
          onChange={event=>change({...draft,title:event.target.value})}/>
        <small>Buscar el título o cualquiera de sus sinónimos encontrará publicaciones con los demás nombres.</small>
      </label>
      <label className="staff-settings-field">Sinónimos
        <textarea rows={2} value={draft.terms} placeholder="Ej. celu, móvil, teléfono móvil"
          disabled={busy} onChange={event=>change({...draft,terms:event.target.value})}/>
        <small>De 1 a 7 sinónimos, separados por comas o saltos de línea.</small>
      </label>
      {terms.length>1 && <div className="staff-synonym-preview">
        {terms.slice(1).map((term,index)=><span key={index}>{term}</span>)}
      </div>}
      <div className="staff-settings-actions">
        <label className="staff-settings-check"><input type="checkbox" disabled={busy} checked={draft.active} onChange={event=>change({...draft,active:event.target.checked})}/> Usar en el buscador</label>
        {draft.id && <button className="staff-button" type="button" disabled={busy} onClick={()=>change(empty)}>Cancelar</button>}
        <button className="staff-button staff-button-primary" type="submit" disabled={busy || (!draft.id && groups.length>=200)}>{busy?'Guardando…':draft.id?'Guardar cambios':'Crear grupo'}</button>
      </div>
    </form>
    {feedback && <p role="alert" className="staff-settings-feedback">{feedback}</p>}
    {success && <p role="status" className="staff-settings-feedback">{success}</p>}
    <div className="staff-synonym-list">
      <h3>Grupos guardados {!loading && !failed && <small>({groups.length}/200)</small>}</h3>
      <label className="staff-settings-field staff-synonym-search">
        <span>Buscar grupos</span>
        <input type="search" value={search} placeholder="Buscar título o sinónimo…" onChange={event=>{setSearch(event.target.value);setPage(0);}}/>
      </label>
      {query && !loading && !failed && <small>{filtered.length} grupos encontrados</small>}
      {loading ? <p>Cargando grupos…</p> : failed ? <p>No se pudieron cargar los grupos. <button className="staff-button" onClick={()=>reload()}>Reintentar</button></p> : <>
        {!filtered.length && <p>{query?'No se encontraron grupos con esa búsqueda.':'No hay grupos guardados.'}</p>}
        {filtered.slice(visiblePage*size,(visiblePage+1)*size).map(group=><div key={group.id} className="staff-synonym-row">
          <div><strong>{group.terms[0]}</strong>{!group.active && ' · Inactivo'}<div>{group.terms.slice(1).join(', ')}</div></div>
          <div className="staff-synonym-actions">
          <button type="button" className={'staff-button staff-synonym-toggle'+(group.active?' is-active':'')} disabled={busy}
            aria-pressed={group.active} title={group.active?'Desactivar en el buscador':'Activar en el buscador'}
            aria-label={group.active?'Desactivar en el buscador':'Activar en el buscador'} onClick={()=>act(group,false)}><Power size={16}/></button>
          <button type="button" className="staff-button" title="Editar" aria-label="Editar grupo" disabled={busy} onClick={event=>{
            change({...group,title:group.terms[0],terms:group.terms.slice(1).join(', ')});
            event.currentTarget.closest('.staff-settings-body')?.querySelector('.staff-synonym-form input')?.focus();
          }}><Pencil size={16}/></button>
          <button type="button" className="staff-button staff-synonym-delete" title="Eliminar" aria-label="Eliminar grupo" disabled={busy} onClick={()=>act(group,true)}><Trash2 size={16}/></button>
          </div>
        </div>)}
        {(visiblePage>0 || filtered.length>(visiblePage+1)*size) && <div className="staff-settings-actions">
          <button className="staff-button" disabled={!visiblePage || busy} onClick={()=>setPage(visiblePage-1)}>Anterior</button>
          Página {visiblePage+1}
          <button className="staff-button" disabled={filtered.length<=(visiblePage+1)*size || busy} onClick={()=>setPage(visiblePage+1)}>Siguiente</button>
        </div>}
      </>}
    </div>
  </StaffSettingsPanel>;
}
