import {readFile} from 'node:fs/promises';
import {isPublicSeoRoute,makePublicSeo} from '../server/publicSeo.js';

export function localSeo(env) {
 return {
  name:'mercaremate-local-seo',
  apply:'serve',
  configureServer(server) {
   const url=env.SUPABASE_URL||env.VITE_SUPABASE_URL;
   if (!url || !['127.0.0.1','localhost','[::1]'].includes(new URL(url).hostname)) return;
   const key=env.SUPABASE_ANON_KEY||env.VITE_SUPABASE_ANON_KEY;
   if (!key) return;
   const handler=makePublicSeo({url,key,indexEnabled:false,
    template:async path=>server.transformIndexHtml(path,await readFile(new URL('../index.html',import.meta.url),'utf8'))});
   server.middlewares.use((req,res,next)=>{
    const uri=new URL(req.url,'http://localhost');
    if(!isPublicSeoRoute(uri.pathname))return next();
    return handler(req,res);
   });
  },
 };
}
