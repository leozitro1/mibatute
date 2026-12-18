import { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { staffRpc } from './staffClient';
import StaffSettingsPanel from './StaffSettingsPanel.jsx';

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
  return <StaffSettingsPanel title="Sinónimos del buscador" icon={Search}>
    <form onSubmit={save} className="staff-settings-stack staff-synonym-form">
      <label className="staff-settings-field">Grupo<select value={draft.id || ''} onChange={event=>choose(event.target.value)} disabled={busy}>
        <option value="">Nuevo grupo</option>
        {groups.map(group=><option key={group.id} value={group.id}>{group.terms.join(' / ')}{group.active?'':' (inactivo)'}</option>)}
      </select></label>
      <label className="staff-settings-field">Términos, uno por línea<textarea required rows={3} value={draft.terms} maxLength={567}
        disabled={busy} onChange={event=>setDraft({...draft,terms:event.target.value})}/></label>
      <div className="staff-settings-actions">
        <label className="staff-settings-check"><input type="checkbox" disabled={busy} checked={draft.active} onChange={event=>setDraft({...draft,active:event.target.checked})}/> Grupo activo</label>
        <button className="staff-button staff-button-primary" type="submit" disabled={busy}>Guardar grupo</button>
      </div>
    </form>
    {feedback && <p role="status" className="staff-settings-feedback">{feedback}</p>}
  </StaffSettingsPanel>;
}
