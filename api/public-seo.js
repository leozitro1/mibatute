import {readFile} from 'node:fs/promises';
import process from 'node:process';
import {join} from 'node:path';
import {makePublicSeo,isPublicSeoRoute} from '../server/publicSeo.js';

let handler;
let shell;
export default async function publicSeo(req,res) {
 const uri = new URL(req.url,'http://localhost');
 const route = uri.searchParams.get('seoPath') || uri.pathname;
 uri.searchParams.delete('seoPath');
 if(!isPublicSeoRoute(route)){
  res.statusCode=404;res.end();return;
 }
 try {
  handler??=makePublicSeo({
   url:process.env.SUPABASE_URL||process.env.VITE_SUPABASE_URL,
   key:process.env.SUPABASE_ANON_KEY||process.env.VITE_SUPABASE_ANON_KEY,
   template:()=>shell??=readFile(join(process.cwd(),'dist','index.html'),'utf8').catch(error=>{
    shell=null;throw error;
   }),
  });
  await handler(req,res,route+uri.search);
 } catch {
  res.statusCode=503;res.setHeader('Cache-Control','no-store');res.end('Catálogo no disponible.');
 }
}
