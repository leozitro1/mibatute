import {readFile} from 'node:fs/promises';
import process from 'node:process';
import {join} from 'node:path';
import {makePublicSeo,isPublicSeoRoute} from '../server/publicSeo.js';

let handler;
let shell;
export function resolvePublicSeoUrl(requestUrl) {
 const uri = new URL(requestUrl,'http://localhost');
 // Vercel may also pass its named capture as a query parameter.
 const route = isPublicSeoRoute(uri.pathname)
  ? uri.pathname
  : uri.searchParams.getAll('seoPath').map(path=>path.startsWith('/')?path:'/'+path).find(isPublicSeoRoute);
 if(!route)return null;
 uri.searchParams.delete('seoPath');
 return route+uri.search;
}

export default async function publicSeo(req,res) {
 const route=resolvePublicSeoUrl(req.url);
 if(!route){
  res.statusCode=404;res.end();return;
 }
 try {
  handler??=makePublicSeo({
   url:process.env.SUPABASE_URL||process.env.VITE_SUPABASE_URL,
   key:process.env.SUPABASE_ANON_KEY||process.env.VITE_SUPABASE_ANON_KEY,
   template:()=>shell??=readFile(join(process.cwd(),'dist','seo','shell.html'),'utf8').catch(error=>{
    shell=null;throw error;
   }),
  });
  await handler(req,res,route);
 } catch {
  res.statusCode=503;res.setHeader('Cache-Control','no-store');res.end('Catálogo no disponible.');
 }
}
