import { useState } from 'react';
import { staffRpc } from './staffClient.js';
export default function StaffPrepaidCampaign({row,onChanged}) {
  const [open,setOpen]=useState(false),[state,setState]=useState('active'),[reason,setReason]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  const save=async event=>{event.preventDefault();if(busy)return;setBusy(true);setError('');
    try{await staffRpc('staff_prepaid_state',{p_id:row.id,p_state:state,p_reason:reason});setOpen(false);onChanged();}
    catch(err){setError(err.message);}finally{setBusy(false);}};
  return <><button type="button" className="staff-button" onClick={()=>{setState(row.activo?'admin_paused':'active');setReason('');setError('');setOpen(true);}}>Estado</button>
    {open&&<dialog open className="staff-modal" aria-label="Estado de campaña"><form onSubmit={save}>
      <h2>{row.texto}</h2><label>Estado<select value={state} onChange={e=>setState(e.target.value)}>
        <option value="active">Activar</option><option value="admin_paused">Pausar por administración</option><option value="finished">Finalizar</option>
      </select></label><label>Motivo<input required minLength={8} value={reason} onChange={e=>setReason(e.target.value)} /></label>
      {error&&<p role="alert">{error}</p>}<button className="staff-button staff-button-primary" disabled={busy}>Confirmar</button>
      <button type="button" className="staff-button" onClick={()=>setOpen(false)} disabled={busy}>Cancelar</button>
    </form></dialog>}
  </>;
}
