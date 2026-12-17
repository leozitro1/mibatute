import { useState } from 'react';
import { ctr } from '../sponsors/model.js';
const money=n=>new Intl.NumberFormat('es-CO',{style:'currency',currency:'COP',maximumFractionDigits:0}).format(n||0);
const states={active:'Activa',advertiser_paused:'Pausada por anunciante',admin_paused:'Pausada por administración',
  finished:'Finalizada',balance:'Saldo insuficiente',daily:'Límite diario alcanzado',total:'Presupuesto total agotado',
  rates:'Tarifas pendientes de aceptación',disabled:'Sistema deshabilitado'};
export default function PrepaidCampaignStats({campaign,rpc,onChanged}) {
  const [rates,setRates]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  const load=async()=>{try{setRates(await rpc('advertising_public_rates'));}catch(err){setError(err.message);}};
  const accept=async()=>{setBusy(true);try{await rpc('my_accept_prepaid_rates',{p_id:campaign.id,p_version:rates.rates.id,p_consent:true});
    setRates(null);setError('');onChanged();}catch(err){setError(err.message);}finally{setBusy(false);}};
  const list=[['Estado',states[campaign.state]],['Impresiones orientativas',campaign.impressions],
    ['Impresiones facturables',campaign.billed_impressions],['Clics orientativos',campaign.clicks],
    ['Clics facturables',campaign.billed_clicks],['CTR orientativo',ctr(campaign.impressions,campaign.clicks)],
    ['Consumo por impresiones',money(campaign.total_impression_spend)],['Consumo por clics',money(campaign.total_click_spend)],
    ['Consumo total',money(campaign.total)],['Consumo de hoy',money(campaign.today)],
    ['Presupuesto diario',money(campaign.daily_budget)],['Presupuesto total',campaign.total_budget?money(campaign.total_budget):'Sin límite']];
  return <section className="advertising-payment-note"><h2>Consumo publicitario</h2>
    <dl className="advertising-request-summary">{list.map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    {campaign.state==='rates'&&<><button type="button" className="advertising-secondary" onClick={load}>Consultar nuevas tarifas</button>
      {rates&&<div><p>Menú lateral: {money(rates.rates.sidebar_impression)} por impresión y {money(rates.rates.sidebar_click)} por clic.</p>
        <p>Lista: {money(rates.rates.listing_impression)} por impresión y {money(rates.rates.listing_click)} por clic.</p>
        <button type="button" className="advertising-primary" disabled={busy} onClick={accept}>Aceptar tarifas y cobro combinado</button></div>}</>}
    {error&&<p role="alert">{error}</p>}
  </section>;
}
