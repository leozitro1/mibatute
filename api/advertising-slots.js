import process from 'node:process';
import { createHmac } from 'node:crypto';
import { isIP } from 'node:net';
import { createClient } from '@supabase/supabase-js';
import { createBudgetFetch } from '../server/requestBudget.js';

const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function protectedAdvertisingNetwork(address,key,day=new Date().toISOString().slice(0,10)) {
  return createHmac('sha256',key).update('advertising-network-v1|'+day+'|'+address).digest('hex');
}

export function advertisingClientAddress(headers, socketAddress, vercel) {
  const address=vercel ? headers['x-forwarded-for'] : socketAddress;
  return typeof address==='string' && isIP(address)!==0 ? address : null;
}

export default async function advertisingSlots(req,res) {
  res.setHeader('Cache-Control','private, no-store');
  const send=(status,body)=>res.status(status).json(body);
  if(req.method!=='POST'){res.setHeader('Allow','POST');return send(405,{error:'Método no permitido.'});}
  try {
    const origin=new URL(req.headers.origin);
    if(origin.host!==req.headers.host||req.headers['sec-fetch-site']==='cross-site')return send(403,{error:'Origen no permitido.'});
  } catch {return send(403,{error:'Origen no permitido.'});}
  const body=req.body||{},fields=['city','locality','category'];
  if(body.consent!==true||!uuid.test(body.seed||'')||!uuid.test(body.visitor||'')
    ||fields.some(key=>typeof body[key]!=='string'||body[key].length>100))return send(400,{error:'Solicitud inválida.'});
  const url=process.env.SUPABASE_URL||process.env.VITE_SUPABASE_URL;
  const anon=process.env.SUPABASE_ANON_KEY||process.env.VITE_SUPABASE_ANON_KEY;
  const key=process.env.SUPABASE_SERVICE_ROLE_KEY;
  const address=advertisingClientAddress(req.headers,req.socket?.remoteAddress,process.env.VERCEL==='1');
  if(!url||!anon||!key||!address)return send(503,{error:'Medición no disponible.'});
  const options={global:{fetch:createBudgetFetch()},auth:{persistSession:false,autoRefreshToken:false}};
  try {
    let viewer=null;
    if(req.headers.authorization){
      const token=/^Bearer (\S+)$/i.exec(req.headers.authorization)?.[1];
      if(!token)return send(401,{error:'Sesión inválida.'});
      const {data,error}=await createClient(url,anon,options).auth.getUser(token);
      if(error||!data?.user?.id)return send(401,{error:'Sesión inválida.'});
      viewer=data.user.id;
    }
    const {data,error}=await createClient(url,key,options).rpc('serve_prepaid_sponsor_slots',{
      p_city:body.city,p_locality:body.locality,p_category:body.category,p_seed:body.seed,
      p_visitor:body.visitor,p_consent:true,p_viewer:viewer,p_network:protectedAdvertisingNetwork(address,key),
    });
    if(error)return send(503,{error:'Medición no disponible.'});
    return send(200,data);
  } catch {return send(503,{error:'Medición no disponible.'});}
}
