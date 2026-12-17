import { useEffect,useState } from 'react';
import { supabase } from '../supabase/supabaseClient';
import { createSponsorMetrics } from './metricsQueue.js';
import { advertisingVisitor,createPrepaidQueue } from './prepaidEvents.js';
import { metricsAllowed,adMeasurementAllowed,AD_BILLING_EVENT,AD_BILLING_KEY,METRICS_EVENT,METRICS_KEY } from '../legal/preferences.js';
import { safeSponsorUrl,sponsorContext } from './model.js';

const cache=new Map();
let tracker,seed,financial;
const allowed=()=>adMeasurementAllowed(localStorage,navigator);
const visitor=()=>advertisingVisitor(localStorage,navigator,()=>crypto.randomUUID());
function financialQueue() {
  if(!financial)financial=createPrepaidQueue({allowed,send:async events=>{
    const {error}=await supabase.rpc('record_prepaid_sponsor_events',{p_events:events});
    if(error)throw error;
  }});
  return financial;
}
function clearConsent(){tracker?.clear();financial?.clear();cache.clear();visitor();}
window.addEventListener(METRICS_EVENT,clearConsent);
window.addEventListener(AD_BILLING_EVENT,clearConsent);
window.addEventListener('storage',event=>{if(event.key===METRICS_KEY||event.key===AD_BILLING_KEY||event.key===null)clearConsent();});
supabase.auth.onAuthStateChange(()=>{cache.clear();financial?.clear();});
window.addEventListener(METRICS_EVENT,event=>{if(!event.detail?.accepted)tracker?.clear();});
window.addEventListener('storage',event=>{if((event.key===METRICS_KEY||event.key===AD_BILLING_KEY||event.key===null)&&event.newValue!=='accepted')tracker?.clear();});
function slots(context) {
  const key=JSON.stringify(context),previous=cache.get(key);
  if(previous?.expires>Date.now())return Promise.resolve(previous.items);
  if(previous?.promise)return previous.promise;
  if(!seed)seed=crypto.randomUUID();
  const entry={};cache.set(key,entry);
  if(cache.size>20)cache.delete(cache.keys().next().value);
  const id=visitor();
  entry.promise=supabase.rpc('public_sponsor_slots',{...context,p_seed:seed}).then(async response=>{
    if(response.error||!id||!response.data?.some(item=>item.billing_model==='prepaid'))return response;
    try {
      const {data:{session}}=await supabase.auth.getSession();
      const result=await fetch('/api/advertising-slots',{method:'POST',
        headers:{'Content-Type':'application/json',...(session?{Authorization:`Bearer ${session.access_token}`}:{})},
        body:JSON.stringify({city:context.p_city,locality:context.p_locality,category:context.p_category,seed,visitor:id,consent:allowed()})});
      if(result.ok)return {data:await result.json(),error:null};
    } catch {/* Mostrar sin facturar si no hay evidencia verificable. */}
    return response;
  }).then(({data,error})=>{
    if(error)throw error;
    const clean=asset=>({imagen_url:safeSponsorUrl(asset.imagen_url,import.meta.env.DEV),mobile_image_url:safeSponsorUrl(asset.mobile_image_url,import.meta.env.DEV)});
    entry.items=(data||[]).map(item=>({...item,...clean(item),creative_assets:(item.creative_assets||[]).map(clean).filter(asset=>asset.imagen_url),enlace:safeSponsorUrl(item.enlace)})).filter(item=>item.imagen_url);
    entry.expires=Date.now()+60_000;return entry.items;
  }).finally(()=>{entry.promise=null;});
  return entry.promise;
}
export function useSponsorSlots(placement,filters,enabled=true) {
  const context=sponsorContext(filters),key=JSON.stringify(context);
  const [result,setResult]=useState({key:'',items:[]});
  useEffect(()=>{
    if(!enabled)return;
    let active=true;
    const load=()=>slots(JSON.parse(key)).then(items=>{if(active)setResult({key,items:items.filter(item=>item.placement===placement)});}).catch(()=>{});
    const timer=setTimeout(load,200);
    const refresh=setInterval(()=>{if(!document.hidden)load();},60_000);
    const refreshConsent=()=>{setTimeout(load,0);};
    window.addEventListener('focus',load);
    window.addEventListener(METRICS_EVENT,refreshConsent);
    window.addEventListener(AD_BILLING_EVENT,refreshConsent);
    window.addEventListener('storage',refreshConsent);
    return()=>{active=false;clearTimeout(timer);clearInterval(refresh);window.removeEventListener('focus',load);
      window.removeEventListener(METRICS_EVENT,refreshConsent);window.removeEventListener(AD_BILLING_EVENT,refreshConsent);
      window.removeEventListener('storage',refreshConsent);};
  },[placement,key,enabled]);
  return enabled&&result.key===key?result.items:[];
}
function metrics() {
  if(!metricsAllowed(localStorage,navigator)){tracker?.clear();return null;}
  if(!tracker) {
    tracker=createSponsorMetrics({visit:crypto.randomUUID(),send:async(payload,keepalive)=>{
      if(!metricsAllowed(localStorage,navigator))return;
      const response=await fetch(`${import.meta.env.VITE_SUPABASE_URL}/rest/v1/rpc/record_sponsor_metrics`,{
        method:'POST',keepalive,headers:{'Content-Type':'application/json',apikey:import.meta.env.VITE_SUPABASE_ANON_KEY,Authorization:`Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`},body:JSON.stringify(payload),
      });
      if(!response.ok)throw new Error('No se pudo registrar el lote.');
    }});
    document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')tracker.flush(true);});
    window.addEventListener('pagehide',()=>tracker.flush(true));
  }
  return tracker;
}
export const recordSponsorClick=(id,placement,token,event)=>{
  metrics()?.click(id,placement);
  if(event?.isTrusted&&token&&allowed())financialQueue().add(token,'click');
};
export function useSponsorImpression(ref,id,placement,token) {
  useEffect(()=>{
    if(!id||!ref.current||typeof IntersectionObserver==='undefined')return;
    let timer=null,visible=false;
    const reset=()=>{if(timer!==null)clearTimeout(timer);timer=null;};
    const update=()=>{
      reset();if(visible&&document.visibilityState==='visible')timer=setTimeout(()=>{
        if(!visible||document.visibilityState!=='visible')return;
        metrics()?.impression(id,placement);
        if(token&&allowed())financialQueue().add(token,'impression',true,1000);
      },1000);
    };
    const observer=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting&&entry.intersectionRatio>=.5;update();},{threshold:[0,.5,1]});
    observer.observe(ref.current);document.addEventListener('visibilitychange',update);
    return()=>{reset();observer.disconnect();document.removeEventListener('visibilitychange',update);};
  },[ref,id,placement,token]);
}
