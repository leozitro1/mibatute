import {useEffect,useState} from 'react';
import '../components/CoverFrameEditor.css';
import {Sticker,Save} from 'lucide-react';
import StaffSettingsPanel from './StaffSettingsPanel.jsx';
import {staffClient,staffRpc} from './staffClient.js';
import {STICKERS,stickerAsset} from '../components/publicationStickers.js';

export default function StaffPublicationStickers({onReady,onAccessExpired}){
 const [settings,setSettings]=useState(null),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[error,setError]=useState('');
 useEffect(()=>{
  let active=true;
  staffClient.from('publication_sticker_settings').select('settings').eq('id',true).single()
   .then(({data,error})=>{if(!active)return;if(error)setError(error.message);else setSettings(data.settings);});
  return()=>{active=false;};
 },[]);
 const itemChange=(id,patch)=>setSettings(s=>({...s,items:{...s.items,[id]:{...s.items[id],...patch}}}));
 const move=(id,order)=>setSettings(s=>{
  const other=Object.keys(s.items).find(k=>s.items[k].order===order);
  if(!other||other===id)return s;
  return {...s,items:{...s.items,[id]:{...s.items[id],order},[other]:{...s.items[other],order:s.items[id].order}}};
 });
 const save=async e=>{
  e.preventDefault();if(busy)return;
  setBusy(true);setError('');setMessage('');
  try{setSettings(await staffRpc('staff_save_publication_stickers',{p_settings:settings}));setMessage('Configuración guardada.');onReady?.();}
  catch(err){if(err.code==='42501')onAccessExpired?.('Verifica nuevamente tu acceso.');else setError(err.message);}
  finally{setBusy(false);}
 };
 return <StaffSettingsPanel title="Stickers de publicaciones" icon={Sticker}>
  {error&&<p role="alert" className="staff-error">{error}</p>}{message&&<p role="status">{message}</p>}
  {!settings?<p>Cargando configuración…</p>:<form onSubmit={save} className="sticker-picker">
   <label><input type="checkbox" checked={settings.enabled} onChange={e=>setSettings({...settings,enabled:e.target.checked})}/> Habilitar stickers</label>
   <fieldset><legend>Tamaños permitidos</legend>
    {['small','medium'].map(size=><label key={size}><input type="checkbox" checked={settings.sizes[size]}
      onChange={e=>setSettings({...settings,sizes:{...settings.sizes,[size]:e.target.checked}})}/> {size==='small'?'Pequeño':'Mediano'}</label>)}
   </fieldset>
   {[...STICKERS].sort((a,b)=>settings.items[a.id].order-settings.items[b.id].order).map(item=>{
    const rule=settings.items[item.id];
    return <fieldset className="staff-sticker-row" key={item.id}>
     <img src={stickerAsset(item.id)} alt="" loading="lazy"/><div><strong>{item.name}</strong>
      <label><input type="checkbox" checked={rule.enabled} onChange={e=>itemChange(item.id,{enabled:e.target.checked})}/> Habilitado</label>
      <label><input type="checkbox" checked={rule.featuredOnly} onChange={e=>itemChange(item.id,{featuredOnly:e.target.checked})}/> Solo destacados</label>
      <label>Orden<select value={rule.order} onChange={e=>move(item.id,Number(e.target.value))}>
       {[1,2,3,4,5].map(n=><option key={n}>{n}</option>)}</select></label>
     </div>
    </fieldset>;
   })}
   <button className="staff-button staff-button-primary" disabled={busy} type="submit"><Save size={16}/> Guardar configuración</button>
  </form>}
 </StaffSettingsPanel>;
}
