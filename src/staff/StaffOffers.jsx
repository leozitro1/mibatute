import {useEffect,useState} from 'react';
import {staffRpc} from './staffClient';
export default function StaffOffers(){
 const [options,setOptions]=useState(null);
 const [message,setMessage]=useState('');
 useEffect(()=>{staffRpc('offer_settings').then(setOptions).catch(err=>setMessage(err.message))},[]);
 async function save(){
  try{setOptions(await staffRpc('offer_settings',{options}));setMessage('Configuración guardada.')}
  catch(err){setMessage(err.message)}
 }
 return <details className="offer-editor"><summary>Descuentos programados</summary>
 {options&&<>
 {Object.entries({enabled:'Nuevas programaciones',email:'Correo de activación',filter:'Filtro Ofertas'}).map(([key,label])=>
 <p key={key}><label><input type="checkbox" checked={options[key]} onChange={()=>setOptions({...options,[key]:!options[key]})}/> {label}</label></p>)}
 {Object.entries({days:[0,7,14,30],rates:[5,10,15,20]}).map(([key,values])=><div className="offer-options" key={key}>{values.map(n=>{
  const selected=options[key].includes(n);
  return <label key={n}><input type="checkbox" checked={selected} onChange={()=>setOptions({...options,[key]:selected?options[key].filter(v=>v!==n):[...options[key],n].sort((a,b)=>a-b)})}/> {n===0?'Hoy':n+(key==='days'?' días':' %')}</label>
 })}</div>)}
 <button type="button" onClick={save}>Guardar descuentos</button></>}
 <p role="status">{message}</p></details>
}
