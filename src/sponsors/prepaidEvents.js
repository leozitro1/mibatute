import { adMeasurementAllowed } from '../legal/preferences.js';

const KEY='mb_ad_visitor_v1';
export function advertisingVisitor(storage,signals,randomUUID,now=Date.now()) {
  if(!adMeasurementAllowed(storage,signals)) {
    try { storage.removeItem(KEY); } catch { /* Storage unavailable. */ }
    return null;
  }
  try {
    const previous=JSON.parse(storage.getItem(KEY)||'null');
    if(previous?.id&&previous.expires>now)return previous.id;
    const id=randomUUID();
    storage.setItem(KEY,JSON.stringify({id,expires:now+7*86400000}));
    return id;
  } catch { return null; }
}

export function createPrepaidQueue({allowed,send,schedule=setTimeout,cancel=clearTimeout}) {
  const pending=new Map();
  let timer=null;
  const flush=async()=>{
    if(timer!==null){cancel(timer);timer=null;}
    if(!allowed()){pending.clear();return;}
    const batch=[...pending.values()].slice(0,20);
    batch.forEach(e=>pending.delete(e.token+e.kind));
    if(batch.length)try{await send(batch);}catch{/* Fail closed. Never retry an uncertain charge. */}
    if(pending.size&&timer===null)timer=schedule(flush,150);
  };
  return {
    add(token,kind,visible=false,continuous_ms=0) {
      if(!token||!allowed())return;
      pending.set(token+kind,{token,kind,visible,continuous_ms});
      if(pending.size>=20)void flush();
      else if(timer===null)timer=schedule(flush,150);
    },
    flush,
    clear(){if(timer!==null)cancel(timer);timer=null;pending.clear();},
  };
}
