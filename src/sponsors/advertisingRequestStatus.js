import { AD_REQUEST_STATES } from './advertisingRequests.js';

export const AD_REQUEST_FILTERS={...AD_REQUEST_STATES,unpaid:'No pagadas',paid:'Pagadas',active:'Publicadas',paused:'Pausadas',scheduled:'Programadas',expired:'Vencidas'};

export function advertisingRequestBadges(request) {
  const badges=[{key:'review',label:AD_REQUEST_STATES[request.status]||'Sin revisar',tone:request.status==='approved'?'green':request.status==='rejected'?'red':'amber'}];
  if(request.status!=='approved')return badges;
  if(request.billing_model==='prepaid') {
    const states={active:'Activa',advertiser_paused:'Pausada por anunciante',admin_paused:'Pausada por administración',
      finished:'Finalizada',balance:'Saldo insuficiente',daily:'Límite diario',total:'Presupuesto agotado',rates:'Tarifas pendientes',disabled:'Sistema deshabilitado'};
    if(request.campaign?.state)badges.push({key:'publication',label:states[request.campaign.state]||'Sin publicar',tone:request.campaign.state==='active'?'green':'muted'});
    return badges;
  }
  const paid=!!request.campaign?.payment_confirmed_at;
  badges.push({key:'payment',label:paid?'Pagada':'No pagada',tone:paid?'green':'amber'});
  const states={active:['Publicada','green'],paused:['Pausada','muted'],scheduled:['Programada','blue'],expired:['Vencida','red']};
  const [label,tone]=paid?(states[request.campaign?.state]||['Sin publicar','muted']):['Sin publicar','muted'];
  return [...badges,{key:'publication',label,tone}];
}
