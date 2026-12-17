import { execFile,execFileSync } from 'node:child_process';
import { promisify } from 'node:util';
import { readFile } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import assert from 'node:assert/strict';
import process from 'node:process';

const exec=promisify(execFile);
const container='supabase_db_mibatute';
const database='stage14_test_'+randomBytes(8).toString('hex');
const id=n=>'77777777-7777-4777-8777-'+String(n).padStart(12,'0');
const args=db=>['exec','-i',container,'psql','-U','postgres','-d',db,'-X','-q','-A','-t','-v','ON_ERROR_STOP=1'];
function sql(source,db=database) {
  return execFileSync('docker',args(db),{input:source,encoding:'utf8',maxBuffer:8*1024*1024,stdio:['pipe','pipe','pipe']}).trim();
}
function concurrent(source) {
  return new Promise((resolve,reject)=>{
    const child=execFile('docker',args(database),{maxBuffer:8*1024*1024},(error,stdout,stderr)=>{
      if(error)reject(new Error(stderr||error.message));else resolve(stdout.trim());
    });
    child.stdin.end(source);
  });
}
const read=path=>readFile(new URL('../'+path,import.meta.url),'utf8');
const migrations=['2026-10-15-sponsor-campaigns','2026-11-27-advertising-requests','2026-11-27-advertising-campaign-management',
  '2026-11-27-advertising-request-status','2026-12-31-advertising-request-resubmission','2027-01-02-advertising-category',
  '2027-01-03-advertising-active-days','2027-01-04-advertiser-dashboard','2027-01-05-advertiser-pause',
  '2027-01-06-advertiser-days-left','2027-01-22-stage14-advertising-prepaid','2027-01-23-location-edit-forward'];
let created=false;
try {
  sql('create database '+database+' template template0','postgres');created=true;
  let setup=await read('tests/fixtures/advertising-postgres.sql');
  // La reparación geográfica se verifica en la suite de localidades con sus tablas completas.
  for(const name of migrations.filter(n=>!n.includes('location-edit-forward'))) {
    setup+='\n'+await read('supabase/migrations/'+name+'.sql');
    if(name==='2026-12-31-advertising-request-resubmission')setup+=`\ndo $$begin
      execute replace(pg_get_functiondef('public.public_sponsor_slots(text,text,text,uuid)'::regprocedure),
        'target_categories ? left(p_category,100)','public.catalog_campaign_category_matches(target_categories,p_category)');end;$$;\n`;
  }
  sql(setup);
  const creative=JSON.stringify({placement:'sidebar',brand:'Prueba',title:'Muebles de madera',
    description:'Restauración de muebles',link:'https://example.com/',city:'Bogotá',locality:'',category:'Mascotas',consent:true,show_on_home:true});
  const identity=(uid,aal='aal1')=>`select set_config('request.uid','${uid}',false),set_config('request.aal','${aal}',false);`;
  const submit=n=>`select public.submit_prepaid_advertising('${id(n)}','${creative}','https://ik.imagekit.io/demo/ad.jpg',100,1000,1,true,null,null);`;
  const approve=n=>`select public.staff_approve_advertising_category('${id(n)}',0,'','Mascotas');`;
  sql('update advertising_settings set simulation_allowed=true,enabled=true;'+identity(id(2))+submit(10)+submit(11)+identity(id(1),'aal2')+approve(10)+approve(11)+`
    update advertising_settings set simulation_allowed=true,enabled=true,minute_limit=10000;
    select local_simulate_advertising_topup('${id(2)}',20000,'pg-local-test');
    select staff_prepaid_state(id,'active','Activación de prueba') from patrocinadores where billing_model='prepaid';
    select staff_advertising_correction('${id(2)}','adjustment',-19970,'pg-balance-test','Saldo de prueba',null);
    insert into advertising_exposures(campaign_id,visitor_hash,network_hash,issued_at)
      select p.id,md5(p.id::text||n),md5(p.id::text||n)||md5(n::text),now()-interval '5 seconds'
      from patrocinadores p cross join generate_series(1,40) n where p.billing_model='prepaid';
  `);
  const tokens=JSON.parse(sql(`select json_agg(token order by token) from advertising_exposures;`));
  assert.equal(tokens.length,80);
  const event=token=>JSON.stringify([{token,kind:'impression',visible:true,continuous_ms:1000}]);
  const call=token=>`select public.record_prepaid_sponsor_events('${event(token)}'::jsonb);`;
  const prefix="begin; set local role anon; select pg_backend_pid();";
  const dup=await Promise.all(Array.from({length:8},()=>concurrent(prefix+call(tokens[0])+"select pg_sleep(0.02);commit;")));
  assert.equal(dup.filter(x=>x.includes('charged')).length,1);
  const pids=new Set(dup.map(x=>x.split('\n')[0]));
  assert.equal(pids.size,8);
  for(let round=0;round<4;round++){
    await Promise.all(Array.from({length:12},(_,worker)=>{
      const work=tokens.filter((_,i)=>i%12===worker).map(token=>call(token)+'select pg_sleep(0.01);commit;').join('\n');
      return concurrent("set role anon;begin;\n"+work.replaceAll('commit;','commit;begin;'));
    }));
  }
  const snapshot=()=>JSON.parse(sql(`select json_build_object(
    'balance',(select balance from advertising_accounts where owner_id='${id(2)}'),
    'ledger',(select sum(amount) from advertising_ledger where owner_id='${id(2)}'),
    'debits',(select count(*) from advertising_ledger where kind='impression'),
    'spent',(select sum(billed_total) from patrocinadores where billing_model='prepaid'),
    'ledger_spent',(select -sum(amount) from advertising_ledger where kind in ('impression','click')),
    'daily',(select sum(amount) from advertising_daily_spend))::text;`));
  const exhausted=snapshot();
  assert.equal(exhausted.balance,0);assert.equal(exhausted.ledger,0);
  assert.equal(exhausted.debits,30);assert.equal(exhausted.spent,30);
  assert.equal(exhausted.ledger_spent,30);assert.equal(exhausted.daily,30);
  sql(identity(id(1),'aal2')+`
    select staff_advertising_correction('${id(2)}','adjustment',1000,'pg-refill-test','Ajuste de prueba',null);
    select set_config('app.advertising_review','state',false);
    update patrocinadores set daily_budget=coalesce((select amount from advertising_daily_spend d where d.campaign_id=patrocinadores.id),0)+2,
      total_budget=billed_total+2 where billing_model='prepaid';
    insert into advertising_exposures(campaign_id,visitor_hash,network_hash,issued_at)
      select p.id,md5('new'||p.id::text||n),md5('new'||p.id::text||n)||md5('new'||n::text),now()-interval '5 seconds'
      from patrocinadores p cross join generate_series(1,10)n where billing_model='prepaid';
  `);
  const fresh=JSON.parse(sql("select json_agg(token) from advertising_exposures where visitor_hash not in (select visitor_hash from advertising_event_receipts) and issued_at>now()-interval '30 seconds';"));
  for(let i=0;i<fresh.length;i+=12)await Promise.all(fresh.slice(i,i+12).map(token=>concurrent(prefix+call(token)+'commit;')));
  const bounded=snapshot();
  const unused=JSON.parse(sql(`select json_agg(token) from advertising_exposures e
    where not exists(select 1 from advertising_event_receipts r where r.token=e.token);`))[0];
  const check=token=>JSON.parse(sql('set role anon;'+call(token)));
  assert.deepEqual(check(unused),['daily']);
  sql("begin;select set_config('app.advertising_review','state',true);update patrocinadores set daily_budget=100000 where billing_model='prepaid';commit;");
  assert.deepEqual(check(unused),['total']);
  assert.ok(bounded.spent<=34);assert.equal(bounded.spent,bounded.ledger_spent);assert.equal(bounded.spent,bounded.daily);
  assert.equal(bounded.balance,bounded.ledger);assert.ok(bounded.balance>=0);
  console.log(JSON.stringify({postgres:'17',independentConnections:pids.size,exhausted,bounded},null,2));
} finally {
  if(created)sql('drop database '+database,'postgres');
}
