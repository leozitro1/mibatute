const TTL = 60000;
export function createSellerReputationReader(query,now=Date.now) {
 const entries=new Map();
 return {
  read(id) {
   const previous=entries.get(id);
   if(previous && (previous.pending || now()-previous.at<TTL))return previous.promise;
   if(entries.size>=100)entries.delete(entries.keys().next().value);
   const entry={pending:true,at:0};
   entry.promise=Promise.resolve().then(()=>query(id)).then(({data,error})=>{
    if(error){if(entries.get(id)===entry)entries.delete(id);return null;}
    entry.at=now();
    return {promedio:Number(data?.promedio||0),total:Number(data?.total||0)};
   }).catch(()=>{
    if(entries.get(id)===entry)entries.delete(id);
    return null;
   }).finally(()=>{entry.pending=false;});
   entries.set(id,entry);
   return entry.promise;
  },
  invalidate(id){entries.delete(id);},
 };
}
