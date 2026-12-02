import process from 'node:process';
import {createClient} from '@supabase/supabase-js';
import {verifySandboxPayment,wompiConfig} from '../server/wompi.js';

const config=wompiConfig();
if (!config.localSandbox||!config.configured) throw new Error('Se requiere Wompi Sandbox y Supabase local.');

const db=createClient(config.url,config.serviceKey,{auth:{persistSession:false,autoRefreshToken:false}});
const {data:orders,error}=await db.from('wompi_topups').select('reference,transaction_id')
 .eq('environment','test').eq('state','pending').not('transaction_id','is',null)
 .order('created_at').order('id');
if(error) throw new Error('No se pudieron leer las transacciones pendientes.');
let verified=0,issues=0,failed=0;
for(const order of orders) {
 try {
  const result=await verifySandboxPayment(config,order.transaction_id,order.reference);
  if(result.accepted)verified++;
  else issues++;
 } catch {failed++;}
}
console.log({verified,issues,failed});
if(failed)process.exitCode=1;
