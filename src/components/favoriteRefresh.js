export const FAVORITES_REFRESH_MS = 30000;
export const FAVORITES_CHANGE_KEY = 'mercaremate-favorites-changed';

export function createFavoriteRefresh(read,apply,now=Date.now) {
 let entry;
 return async (uid,{force=false}={})=>{
  if(!uid){entry=null;return null;}
  if(entry?.uid!==uid)entry={uid,checked:null,pending:null,dirty:false};
  const current=entry;
  if(current.pending){
   if(force)current.dirty=true;
   return current.pending;
  }
  if(!force&&current.checked!==null&&now()-current.checked<FAVORITES_REFRESH_MS)return null;
  current.pending=(async()=>{
   let result;
   do {
    current.dirty=false;
    result=await read(uid);
    if(entry!==current)return result.error;
    if(!result.error&&!current.dirty){
     current.checked=now();
     apply({uid,items:result.data||[]});
    }
   }while(current.dirty);
   return result.error;
  })();
  try{return await current.pending;}finally{current.pending=null;}
 };
}
