import { useEffect, useState } from 'react';
import { staffRpc } from './staffClient';

const empty={id:null,terms:'',active:true};
export default function StaffSearchSynonyms() {
  const [groups,setGroups]=useState([]);
  const [draft,setDraft]=useState(empty);
  const [busy,setBusy]=useState(false);
  const [feedback,setFeedback]=useState('');
  useEffect(()=>{
    let active=true;
    staffRpc('staff_catalog_search_synonyms').then(rows=>{if(active)setGroups(rows);})
      .catch(error=>{if(active)setFeedback(error.message);});
    return ()=>{active=false;};
  },[]);
  function choose(id) {
    const group=groups.find(row=>row.id===id);
    setDraft(group ? {...group,terms:group.terms.join('\n')} : empty);
    setFeedback('');
  }
  async function save(event) {
    event.preventDefault();
    setBusy(true);
    setFeedback('');
    try {
      const id=await staffRpc('staff_save_catalog_search_synonym',{
        p_id:draft.id,p_terms:draft.terms.split('\n').map(term=>term.trim()).filter(Boolean),p_active:draft.active,
      });
      setGroups(await staffRpc('staff_catalog_search_synonyms'));
      setDraft(previous=>({...previous,id}));
      setFeedback('Grupo guardado.');
    } catch(error) { setFeedback(error.message); }
    finally { setBusy(false); }
  }
  return <section className="staff-locations" aria-label="Sinónimos del buscador">
    <h2>Sinónimos del buscador</h2>
    <form onSubmit={save} className="grid max-w-xl gap-3">
      <label>Grupo<select value={draft.id || ''} onChange={event=>choose(event.target.value)} disabled={busy}>
        <option value="">Nuevo grupo</option>
        {groups.map(group=><option key={group.id} value={group.id}>{group.terms.join(' / ')}{group.active?'':' (inactivo)'}</option>)}
      </select></label>
      <label>Términos, uno por línea<textarea required rows={4} value={draft.terms} maxLength={567}
        onChange={event=>setDraft({...draft,terms:event.target.value})}/></label>
      <label><input type="checkbox" checked={draft.active} onChange={event=>setDraft({...draft,active:event.target.checked})}/> Grupo activo</label>
      <button type="submit" disabled={busy}>Guardar grupo</button>
    </form>
    {feedback && <p role="status">{feedback}</p>}
  </section>;
}
