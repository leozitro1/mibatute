import { useEffect,useState } from 'react';
const money=n=>new Intl.NumberFormat('es-CO',{style:'currency',currency:'COP',maximumFractionDigits:0}).format(n||0);
const labels={simulated_topup:'Recarga simulada',impression:'Impresión',click:'Clic',refund:'Devolución',adjustment:'Ajuste'};
export default function PrepaidAccount({rpc}) {
  const [summary,setSummary]=useState(null),[rows,setRows]=useState(null),[error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  useEffect(()=>{let active=true;rpc('my_prepaid_summary').then(data=>{if(active)setSummary(data);})
    .catch(err=>{if(active)setError(err.message);});return()=>{active=false;};},[rpc]);
  const load=async(before=null)=>{
    if(busy)return;setBusy(true);setError('');
    try {const data=await rpc('my_advertising_movements',{p_before:before});setRows(before?[...(rows||[]),...data]:data);}
    catch(err){setError(err.message);}finally{setBusy(false);}
  };
  return <section className="advertising-payment-note" aria-label="Cuenta publicitaria">
    <h2>Cuenta publicitaria</h2>
    {summary&&<><p>Saldo disponible: <strong>{money(summary.balance)}</strong> · Campañas habilitadas: {summary.active}</p>
      <p>Saldo independiente de los créditos de publicaciones. Las recargas reales no están habilitadas.</p></>}
    <button type="button" className="advertising-secondary" disabled={busy} onClick={()=>rows?setRows(null):load()}>{rows?'Cerrar movimientos':'Ver movimientos'}</button>
    {error&&<p role="alert">{error}</p>}
    {rows&&<>{!rows.length&&<p>Sin movimientos.</p>}<ul>{rows.map(row=><li key={row.id}>{labels[row.kind]} · {money(row.amount)} · Saldo {money(row.balance_after)} · {new Date(row.created_at).toLocaleString('es-CO',{timeZone:'America/Bogota'})}</li>)}</ul>
      {rows.length>=50&&<button type="button" className="advertising-secondary" disabled={busy} onClick={()=>load(rows.at(-1).id)}>Cargar anteriores</button>}</>}
  </section>;
}
