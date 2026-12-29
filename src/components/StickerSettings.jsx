import {useEffect,useState} from 'react';
import {StickerSettingsContext} from './stickerSettingsContext.js';
import {supabase} from '../supabase/supabaseClient.js';
let pending;
function loadSettings(){
  if(!pending)pending=Promise.resolve(supabase.from('publication_sticker_settings').select('settings').eq('id',true).single())
    .then(({data,error})=>error?null:data?.settings||null).catch(()=>null);
  return pending;
}
export function StickerSettingsProvider({children}){
  const [settings,setSettings]=useState(null);
  useEffect(()=>{let active=true;loadSettings().then(s=>{if(active)setSettings(s);});return()=>{active=false;};},[]);
  return <StickerSettingsContext.Provider value={settings}>{children}</StickerSettingsContext.Provider>;
}
