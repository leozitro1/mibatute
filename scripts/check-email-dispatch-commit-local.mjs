import assert from 'node:assert/strict';
import { execFile, execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import handler from '../api/email-dispatch.js';
import { localStatus } from './seed-applicants-local.mjs';

const fixture = 'mercaremate-stage11-local';
const prefix = 'delivery-e2e-' + randomUUID();
const token = randomUUID();
const sqlQuote = value => "'" + value.replaceAll("'", "''") + "'";
const dockerArgs = ['exec','-i','supabase_db_mibatute','psql','-XAtq','-v','ON_ERROR_STOP=1','-U','postgres','-d','postgres'];
assert.ok(!process.env.DOCKER_HOST && !process.env.DOCKER_CONTEXT);
const context = execFileSync('docker',['context','show'],{encoding:'utf8'}).trim();
assert.match(execFileSync('docker',['context','inspect',context,'--format','{{.Endpoints.docker.Host}}'],{encoding:'utf8'}),/^unix:\/\/\//);
function sql(statement) {
  return new Promise((resolve,reject) => {
    const connection=[...dockerArgs];
    const child=execFile('docker',connection,{encoding:'utf8'},(error,out)=>{
      if(error) reject(new Error('Falló el SQL ficticio local')); else resolve(out.trim());
    });
    child.stdin.end(statement);
  });
}
const config=localStatus();
const api='http://127.0.0.1:54321';
assert.equal(config.API_URL,api);
const actor=await sql(`select id from auth.users where raw_app_meta_data->>'local_fixture'='${fixture}'
 and email_confirmed_at is not null and email like '%@example.test' order by id limit 1;`);
assert.match(actor,/^[\da-f-]{36}$/);
assert.equal(await sql("select count(*) from public.email_outbox where state in ('processing','pending');"),'0');
const original=JSON.parse(await sql('select to_jsonb(c) from public.email_controls c where id;'));
const originalFetch=globalThis.fetch;
const deliveries=new Map();
let errors=0,mode='success';
let providerStart=()=>{};
const server=createServer(handler);
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const port=server.address().port;
Object.assign(process.env,{
 EMAIL_NOTIFICATIONS_ENABLED:'true', CRON_SECRET:token,SUPABASE_URL:api,
 SUPABASE_SERVICE_ROLE_KEY:config.SERVICE_ROLE_KEY,RESEND_API_KEY:'resend-simulado',
 NOTIFICATION_EMAIL_FROM:'prueba@example.test',
});
globalThis.fetch=async(input,options)=>{
  const url=new URL(input instanceof Request?input.url:input);
  if(url.origin===api)return originalFetch(input,options);
  assert.equal(url.href,'https://api.resend.com/emails');
  const payload=JSON.parse(options.body);
  assert.equal(payload.to.length,1);
  assert.match(payload.to[0],/@example\.test$/);
  const key=options.headers['Idempotency-Key'];
  deliveries.set(key,(deliveries.get(key)||0)+1);
  providerStart();
  await delay(300);
  if(mode==='uncertain'){errors++;throw new Error('Respuesta de prueba interrumpida');}
  if(mode==='failed'){errors++;return Response.json({},{status:422});}
  return Response.json({id:'mock-'+key});
};
const queue=n=>`select public.queue_market_email('${actor}','request','${prefix}-${n}','Actividad ficticia','Prueba local');`;
const counts=()=>sql(`select count(*) filter (where state='sent'),count(*) filter (where state='pending'),
 count(*) filter(where state='failed'),count(*) filter(where state='uncertain')
 from public.email_outbox where starts_with(event_key,'${prefix}');`);
const cron=async()=>{
  const res=await originalFetch(`http://127.0.0.1:${port}/api/email-dispatch`,{headers:{Authorization:`Bearer ${token}`}});
  assert.equal(res.status,200);
  return res.json();
};
async function until(check) {
  for(let attempt=0;attempt<100;attempt++){
    if(await check())return;
    await delay(100);
  }
  assert.fail('El trabajador local no alcanzó el estado esperado.');
}
try {
  assert.equal(await sql("select count(*) from pg_trigger where tgrelid='public.email_outbox'::regclass and tgname='email_wake_worker';"),'0');
  await sql(`update public.email_controls set enabled=true,immediate_enabled=false,daily_limit=80,
   events=events||'{"request":true,"unread_digest":false,"expiry_digest":false}' where id;`);
  await sql('begin;'+queue('rollback')+'rollback;');
  assert.equal(await counts(),'0|0|0|0');

  const providerReady=new Promise(resolve=>{providerStart=resolve;});
  const transaction=sql('begin;'+[1,2,3,4,5].map(queue).join('\n')+'select pg_sleep(2);commit;');
  await until(async()=>Number(await sql("select count(*) from pg_stat_activity where wait_event='PgSleep' and pid<>pg_backend_pid();"))>0);
  assert.equal(await counts(),'0|0|0|0');
  assert.equal((await cron()).sent,0);
  await transaction;
  assert.equal(await counts(),'0|5|0|0');
  const activeCron=cron();
  await Promise.race([providerReady,delay(6000).then(()=>assert.fail('El proveedor simulado no recibió la llamada'))]);
  assert.equal((await cron()).sent,0);
  assert.equal((await activeCron).sent,3);
  assert.equal(await counts(),'3|2|0|0');
  assert.equal((await cron()).sent,2);
  assert.equal(await counts(),'5|0|0|0');

  for(const state of ['failed','uncertain']){
    mode=state;
    await sql(queue(state));
    assert.equal((await cron()).failed,1);
    assert.equal((await cron()).sent,0);
  }
  assert.equal(await counts(),'5|0|1|1');
  assert.equal(errors,2);
  assert.equal(deliveries.size,7);
  assert.ok([...deliveries.values()].every(count=>count===1));
  console.log(JSON.stringify({committedQueueOnly:true,rolledBackMessages:0,concurrentCronClaims:0,
    retainedAfterBatch:2,recoveredByCron:2,failed:1,uncertain:1,duplicateAttempts:0}));
} finally {
  globalThis.fetch=originalFetch;
  await new Promise(resolve=>server.close(resolve));
  await sql(`begin;
    delete from public.email_outbox where starts_with(event_key,'${prefix}');
    update public.email_controls set enabled=${original.enabled}, immediate_enabled=${original.immediate_enabled},
      daily_limit=${original.daily_limit},events=${sqlQuote(JSON.stringify(original.events))}::jsonb,
      updated_at=${sqlQuote(original.updated_at)}::timestamptz where id;
  commit;`);
}
