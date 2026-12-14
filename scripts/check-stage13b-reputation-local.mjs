import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
const helpers = readFileSync(new URL('./check-stage13b-reputation-local.sql', import.meta.url), 'utf8');
const guard = "set stage13b.local='docker-mibatute';\n";
function sql(statement) {
  return new Promise((resolve,reject) => {
    const process = spawn('docker',['exec','-i','supabase_db_mibatute','psql','-XqAt','-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1','-f','-']);
    let out='', errors='';
    process.stdout.on('data',chunk=>{out+=chunk;});
    process.stderr.on('data',chunk=>{errors+=chunk;});
    process.on('error',reject);
    process.stdin.on('error',reject);
    process.on('close',code=>code===0?resolve(out.trim()):reject(new Error(errors||out)));
    process.stdin.end(guard+statement+'\n');
  });
}

const accounts=Array.from({length:11},()=>randomUUID());
const [seller,buyer,visitor,master,...others]=accounts;
const articles=Array.from({length:12},()=>randomUUID());
const reservations=articles.map(()=>randomUUID());
const replaced=randomUUID();
const sale=(index, owner, guest, when="now()-interval '1 day'", kind='sale') =>
  `select pg_temp.reputation_fixture_operation('${articles[index]}','${reservations[index]}','${owner}','${guest}',${when},'${kind}');`;
const started = new Date(Date.now()-60*86400000+Math.floor(Math.random()*1000)).toISOString();
const act=(uid,body)=>`begin; set local role authenticated; set local request.jwt.claim.sub='${uid}'; ${body}; commit;`;
const readDetail=async uid=>JSON.parse(await sql(`set role anon;select public.reputation_detail('${uid}');`));
const submit=(i, uid, values='[5,5,5,5,5]', useReservation=true) => sql(act(uid,
  `select public.submit_reputation('${articles[i]}',${useReservation ? `'${reservations[i]}'` : 'null'},'${values}'::jsonb)`));
const quoted=xs=>xs.map(x=>`'${x}'`).join(',');
let installed=false;
try {
  await sql(`begin;${helpers}
    ${accounts.map(id=>`select pg_temp.reputation_fixture_user('${id}');`).join('\n')}
    insert into public.reputation_rules(effective_at,advanced) values('${started}',true);
    ${sale(0,seller,buyer,"now()-interval '80 days'",'legacy')}
    ${sale(1,seller,buyer)}
    ${sale(2,seller,buyer,"now()-interval '2 days'",'donation')}
    ${sale(3,seller,buyer,"now()-interval '15 days'",'sale')}
    ${sale(4,seller,buyer,"now()-interval '1 day'",'canceled')}
    ${sale(5,seller,buyer,"now()-interval '1 day'",'external')}
    ${sale(11,seller,others[6],"now()-interval '80 days'",'legacy')}
    ${others.slice(0,5).map((uid,i)=>sale(i+6,seller,uid)).join('\n')}
    commit;`);
  installed=true;

  assert.equal((await readDetail(visitor)).general.total,0);
  const publicSeller=uid=>sql(`set role anon;select public.public_seller_reputation('${uid}');`).then(JSON.parse);
  assert.deepEqual(await publicSeller(seller),{promedio:null,total:0,sales:9});
  assert.deepEqual(await publicSeller(visitor),{promedio:null,total:0,sales:0});
  await sql(`begin;
    insert into public.sale_reservations(id,chat_id,articulo_id,buyer_id,seller_id,fulfilled_at,ended_at,quantity)
    values(gen_random_uuid(),gen_random_uuid(),'${articles[0]}','${buyer}','${seller}',now(),now(),3);
    set local role anon;
    do $$begin
      if (public.public_seller_reputation('${seller}')->>'sales')::integer<>9
      then raise exception 'La venta histórica y su reserva no se deben duplicar ni contar por unidades'; end if;
    end$$;
    rollback;`);

  const legacyChatPage=JSON.parse(await sql(act(seller,"select public.profile_chat_history(1,false,'all')")));
  assert.ok(Array.isArray(legacyChatPage.rows));
  await sql(`insert into public.reputacion(reviewer_id,reviewed_id,articulo_id,sale_reservation_id,estrellas,operation_compatible)
    values('${buyer}','${seller}','${articles[4]}','${reservations[4]}',5,false);`);
  assert.equal((await readDetail(seller)).general.total,0);
  await sql(`delete from public.reputacion where articulo_id='${articles[4]}';`);

  await assert.rejects(sql('set role anon;select public.my_reputation_sales();'),/permission denied/i);
  const operations=uid=>sql(act(uid,'select public.my_reputation_sales()')).then(JSON.parse);
  assert.deepEqual(await operations(visitor),[]);
  const sellerSales=await operations(seller);
  assert.equal(sellerSales.length,6);
  assert.ok(sellerSales.every(row=>row.role==='buyer' && !row.submitted && row.deadline));

  await assert.rejects(sql(`set role anon;select count(*) from public.reputacion;`),/permission denied/i);
  await assert.rejects(submit(1,visitor),/no elegible/i);
  await assert.rejects(submit(4,buyer),/no elegible/i);
  await assert.rejects(submit(5,buyer,'[5,5,5,5,5]',false),/no elegible/i);
  await assert.rejects(submit(3,buyer),/plazo/i);
  await assert.rejects(sql(act(buyer,`select public.submit_reputation('${articles[1]}','${reservations[1]}','[5,5,5,5,5]',1)`)),/cinco categorías/i);
  for(const bad of ['[1,2,3,4]','[0,2,3,4,5]','[1,2,3,4,6]','[1,2,3,4,4.5]','[1,2,3,4,"5"]']) {
    await assert.rejects(submit(1,buyer,bad),/estrellas/i);
  }
  await assert.rejects(sql(act(buyer,`insert into public.reputacion(reviewer_id,reviewed_id,articulo_id,sale_reservation_id,estrellas)
    values('${buyer}','${buyer}','${articles[1]}','${reservations[1]}',5)`)),/contraparte/i);
  await assert.rejects(sql(act(buyer,`insert into public.reputacion(reviewer_id,reviewed_id,articulo_id,sale_reservation_id,estrellas)
    values('${buyer}','${seller}','${articles[1]}','${reservations[1]}',5)`)),/cinco categorías/i);
  await sql(act(buyer,`select public.submit_reputation('${articles[0]}',null,null,3)`));
  let reputation=await readDetail(seller);
  assert.equal(reputation.general.score,3);
  assert.deepEqual(reputation.general.categories,{});
  assert.equal(reputation.seller.total,1);

  assert.equal(JSON.parse(await submit(1,buyer,'[5,4,3,4,5]')).hidden,true);
  assert.equal((await readDetail(seller)).general.total,1);
  assert.deepEqual(await publicSeller(seller),{promedio:3,total:1,sales:9});
  assert.equal(await sql(act(seller,`select count(*) from public.reputacion where articulo_id='${articles[1]}'`)),'0');
  assert.equal(await sql(act(buyer,`select overall::numeric(2,1) from public.reputacion where articulo_id='${articles[1]}'`)),'4.2');
  assert.equal(await sql(act(seller,`select public.reputation_rating_context('${articles[1]}','${reservations[1]}')->>'score'`)),'');
  assert.equal(await sql(`select count(*) from pg_publication_tables where pubname='supabase_realtime' and tablename='reputacion';`),'0');
  assert.equal(await sql(`select count(*) from public.activity_notifications where recipient_id='${seller}' and type='rating_public';`),'0');

  const simultaneous=await Promise.all([
    submit(1,seller,'[4,5,4,5,5]'),submit(1,seller,'[4,5,4,5,5]'),submit(1,buyer,'[1,1,1,1,1]'),
  ]);
  assert.ok(simultaneous.every(x=>JSON.parse(x).submitted));
  assert.equal(await sql(`select count(*) from public.reputacion where articulo_id='${articles[1]}';`),'2');
  assert.equal(await sql(`select count(*) from public.activity_notifications where recipient_id='${seller}' and type='rating_public';`),'1');
  assert.equal((await operations(buyer)).find(row=>row.reservation===reservations[1]).submitted,true);

  reputation=await readDetail(seller);
  assert.equal(reputation.general.total,2);
  assert.equal(reputation.general.score,3.6);
  assert.equal(reputation.general.categories.transparency,3);
  assert.deepEqual(reputation.general.best,['communication','kindness']);
  assert.deepEqual(reputation.general.badges,[]);
  assert.equal((await readDetail(buyer)).buyer.total,1);

  // Confirm a real bilateral race on a donation and prove the role comes from the operation.
  await Promise.all([submit(2,buyer,'[5,5,5,5,5]',false),submit(2,seller,'[5,5,5,5,5]',false)]);
  const sellerWithDonation=await readDetail(seller);
  const buyerWithDonation=await readDetail(buyer);
  assert.deepEqual(Object.keys(sellerWithDonation).sort(),['general','seller']);
  assert.deepEqual(Object.keys(buyerWithDonation).sort(),['buyer','general']);
  assert.equal(sellerWithDonation.seller.total,3);
  assert.equal(sellerWithDonation.seller.multidimensional,2);
  assert.equal(sellerWithDonation.general.total,3);
  assert.equal(buyerWithDonation.buyer.total,2);
  assert.equal(buyerWithDonation.general.total,2);
  assert.ok(Math.abs(sellerWithDonation.seller.score-(3+4.2+5)/3)<1e-10);
  assert.equal(sellerWithDonation.seller.categories.fulfillment,4.5);
  assert.equal(await sql(`select string_agg(reviewed_role,',' order by reviewed_role)
    from public.reputacion where articulo_id='${articles[2]}';`),'beneficiary,donor');

  await Promise.all(others.slice(0,5).map((uid,i)=>submit(i+6,uid,i===1?'[5,5,5,4,5]':'[5,5,5,5,5]')));
  assert.equal((await readDetail(seller)).general.total,3);
  // Move only the deadlines on temporary fixtures. A read performs publication even without a reciprocal write.
  await sql(`update public.reputacion set evaluation_deadline=clock_timestamp()
   where articulo_id in (${quoted(articles.slice(6))});`);
  reputation=await readDetail(seller);
  assert.equal(reputation.seller.total,8);
  assert.equal(reputation.seller.multidimensional,7);
  assert.ok(Math.abs(reputation.seller.categories.fulfillment-33/7)<1e-10);
  assert.equal(reputation.general.categories.communication,5);
  assert.equal(reputation.general.badges.length,2);
  assert.deepEqual(reputation.general.badges,['communication','kindness']);

  const sid=randomUUID();
  const rating=await sql(`select id from public.reputacion where articulo_id='${articles[1]}' and reviewer_id='${buyer}';`);
  await assert.rejects(sql(act(visitor,`select public.staff_reputation_moderate('${rating}',true,'Incidencia local documentada')`)),/autorizado/i);
  const audit=`set local request.jwt.claim.sub='${master}';
   select set_config('request.jwt.claims',jsonb_build_object('sub','${master}','aal','aal2','session_id','${sid}',
    'amr',jsonb_build_array(jsonb_build_object('method','totp','timestamp',extract(epoch from now()))))::text,true);`;
  await sql(`begin;
    insert into public.staff_accounts(user_id,role) values('${master}','master');
    insert into auth.sessions(id,user_id) values('${sid}','${master}');
    insert into auth.mfa_factors(id,user_id,factor_type,status,secret,created_at,updated_at)
      values(gen_random_uuid(),'${master}','totp','verified','local-fixture',now(),now());
    insert into public.staff_sessions(session_id,user_id) values('${sid}','${master}');
    set local role authenticated;${audit}
    select public.staff_reputation_moderate('${rating}',true,'Incidencia local documentada');
    commit;`);
  const moderated=await readDetail(seller);
  assert.equal(moderated.general.total,7);
  assert.equal(moderated.seller.multidimensional,6);
  assert.ok(Math.abs(moderated.seller.categories.fulfillment-29/6)<1e-10);
  assert.deepEqual(moderated.seller.badges,['communication','punctuality']);
  await sql(`begin;set local role authenticated;${audit}
    select public.staff_reputation_moderate('${rating}',false,'Revisión local documentada');
    select public.staff_reputation_settings('{"advanced":false,"days":10,"bilateral":false,"badges":false,"badge_min_count":5,"badge_min_score":4.8,"badge_max":2}');
    reset role;
    do $$begin
      if (select count(*) from public.staff_audit where actor_id='${master}' and action in ('reputation.invalidate','reputation.restore','settings.reputation'))<>3
      then raise exception 'Falta auditoría'; end if;
      if not (public.reputation_rules_at((select delivered_at from public.articulos where id='${articles[2]}'))).advanced
      then raise exception 'Cambió una condición histórica'; end if;
    end$$;
    rollback;`);

  // A review invalidated before the other participant submits can complete publication if restored in time.
  await sql(`update public.reputacion set evaluation_deadline=(select fulfilled_at+interval '360 hours' from public.sale_reservations
    where id='${reservations[6]}') where articulo_id='${articles[6]}';`);
  const first=await sql(`select id from public.reputacion where articulo_id='${articles[6]}';`);
  await sql(`begin;set local role authenticated;${audit}
    select public.staff_reputation_moderate('${first}',true,'Incidencia local de publicación');commit;`);
  assert.equal(JSON.parse(await submit(6,seller)).hidden,true);
  await sql(`begin;set local role authenticated;${audit}
    select public.staff_reputation_moderate('${first}',false,'Revisión local de publicación');commit;`);
  assert.equal(await sql(`select count(*) from public.reputacion
    where articulo_id='${articles[6]}' and published_at is not null;`),'2');

  const sizes=await sql(`select avg(pg_column_size(r))::numeric(8,2) from public.reputacion r
    where articulo_id in (${quoted(articles)}) and communication is not null;`);
  const erased=others[6];
  await sql(act(seller,`select public.submit_reputation('${articles[11]}',null,null,3)`));
  assert.equal((await readDetail(erased)).general.total,1);
  assert.equal(await sql(`select 'reputacion'=any(public.account_erasure_blockers('${erased}',null));`),'t');
  await sql(`begin;${helpers}
    delete from auth.users where id='${erased}' and raw_app_meta_data->>'local_fixture'='stage13b-reputation';
    select pg_temp.reputation_fixture_user('${replaced}');
    commit;`);
  assert.equal((await readDetail(erased)).general.total,0);
  assert.equal((await readDetail(replaced)).general.total,0);
  await sql(`delete from auth.users where id='${replaced}' and raw_app_meta_data->>'local_fixture'='stage13b-reputation';`);
  console.log(`Tamaño medio de una fila de prueba multidimensional: ${sizes} B.`);

  console.log('Reputación: legado, criterios, roles, RLS, 15 días, cuentas concurrentes, distintivos y auditoría aprobados.');
} finally {
  if(installed) await sql(`begin;
    delete from public.reputacion where articulo_id in (${quoted(articles)});
    delete from public.sale_reservations where articulo_id in (${quoted(articles)});
    delete from public.articulos where id in (${quoted(articles)});
    delete from public.staff_publication_history where article_id in (${quoted(articles)});
    delete from public.staff_audit where actor_id='${master}';
    delete from auth.users where id in (${quoted([...accounts,replaced])}) and raw_app_meta_data->>'local_fixture'='stage13b-reputation';
    delete from public.reputation_rules where effective_at='${started}';
    commit;`);
}
