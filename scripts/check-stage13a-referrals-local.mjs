import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';

const setup = readFileSync(new URL('./check-stage13a-referrals-local.sql', import.meta.url), 'utf8');
const guard = "set stage13a.local='docker-mibatute';\n";
function sql(statement) {
  return new Promise((resolve, reject) => {
    const process = spawn('docker', ['exec', '-i', 'supabase_db_mibatute', 'psql', '-XqAt', '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-f', '-']);
    let out = '';
    let error = '';
    process.stdout.on('data', chunk => { out += chunk; });
    process.stderr.on('data', chunk => { error += chunk; });
    process.on('error', reject);
    process.on('close', code => code !== 0 || /ERROR:/.test(error) ? reject(new Error(error || out)) : resolve(out.trim()));
    process.stdin.on('error', reject);
    process.stdin.end(guard + statement + '\n');
  });
}

const accounts = Array.from({ length: 18 }, () => randomUUID());
const [owner, other, ...guests] = accounts;
const reservationAccounts = Array.from({ length: 7 }, () => randomUUID());
const [reservationOwner, abandoned, premature, next, late, contenderOne, contenderTwo] = reservationAccounts;
const requests = Array.from({ length: 16 }, () => randomUUID());
const ids = [...accounts, ...reservationAccounts].map(uid => `'${uid}'`).join(',');
const tokens = [];
const authEmails = [`referral-${randomUUID()}@example.com`, `referral-${randomUUID()}@example.com`];
const authApi = 'http://127.0.0.1:54321';
const mailbox = 'http://127.0.0.1:54324';

async function authSignup(email, version, referralToken) {
  const [endpoint, key] = [
    process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY,
  ];
  assert.equal(new URL(endpoint).origin, authApi);
  assert.ok(key);
  const signup = await fetch(authApi + '/auth/v1/signup', {
    method: 'POST', redirect: 'error', headers: { apikey: key, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email, password: `Local-referral-${randomUUID()}`,
      data: {
        nombre: 'Prueba Referidos', movil: '3000000000', ciudad: 'Bogotá', localidad: 'Suba',
        legal_acceptance: {
          terms_accepted: true, privacy_accepted: true, adult_confirmed: true,
          terms_version: version, privacy_version: version,
        },
        ...(referralToken ? { referral_token: referralToken } : {}),
      },
    }),
  });
  const user = await signup.json();
  assert.ok(signup.ok, `Auth local respondió ${signup.status} ${user.error_code || ''}`);
  assert.match(user.id, /^[\da-f-]{36}$/);
  assert.ok(!user.email_confirmed_at);
  return user.id;
}

async function confirmFromMailbox(email) {
  const listing = await fetch(mailbox + '/api/v1/messages', { redirect: 'error' });
  assert.ok(listing.ok);
  const list = (await listing.json()).messages.filter(message => message.To.some(person => person.Address === email));
  assert.equal(list.length, 1, 'Auth debe enviar una única confirmación habitual');
  const path = '/api/v1/message/' + encodeURIComponent(list[0].ID);
  const response = await fetch(mailbox + path, { redirect: 'error' });
  assert.ok(response.ok);
  try {
    const letter = await response.json();
    const raw = (letter.HTML || '').match(/href="(http:\/\/[^"]+\/auth\/v1\/verify[^"]+)"/)?.[1];
    assert.ok(raw, ' falta enlace de confirmación en Mailpit');
    const link = new URL(raw.replaceAll('&amp;', '&'));
    assert.equal(link.origin, authApi);
    const confirmed = await fetch(link, { redirect: 'manual' });
    assert.ok([302, 303].includes(confirmed.status), `Auth respondió ${confirmed.status} al confirmar`);
  } finally {
    await fetch(mailbox + path, { method: 'DELETE', redirect: 'error' });
  }
}

const userInsert = (uid, token, confirmed = false) =>
  `select pg_temp.referral_test_user('${uid}','${uid}@example.test',${token ? `'${token}'` : 'null'},${confirmed});`;
const asUser = (uid, query) => `begin; set local role authenticated;
set local request.jwt.claim.sub='${uid}'; ${query}; commit;`;
const create = (uid, request) => sql(asUser(uid, `select public.create_referral_invitation('${request}')`));
const check = (condition, description) => `select pg_temp.referral_assert((${condition}),'${description}');`;
const confirm = uid => `update auth.users set email_confirmed_at=now() where id='${uid}';`;
const balance = (uid, amount) => `select saldo=${amount} from public.cupos where usuario_id='${uid}'`;
const original = JSON.parse(await sql(`select jsonb_build_object('enabled',referrals_enabled,
 'invitations',referral_invitation_limit,'reward',referral_reward,'limit',referral_credit_limit)
 from public.market_commercial_settings;`));
let active = false;
try {
  await sql(`begin;${setup}
    update public.market_commercial_settings set referrals_enabled=true,referral_invitation_limit=6,referral_reward=1,referral_credit_limit=6;
    ${userInsert(owner, null, true)}
    ${userInsert(other, null, true)}
    commit;`);
  active = true;

  const creation = await Promise.allSettled(requests.slice(0, 7).map(request => create(owner, request)));
  assert.equal(creation.filter(item => item.status === 'fulfilled').length, 6,
    JSON.stringify(creation.map(item => item.status === 'fulfilled' ? item.value.slice(0, 100) : item.reason.message)));
  const blocked = creation.find(item => item.status === 'rejected');
  assert.match(blocked.reason.message, /límite de invitaciones/);
  const firstSuccessful = creation.findIndex(item => item.status === 'fulfilled');
  const repeated = JSON.parse(await create(owner, requests[firstSuccessful]));
  assert.equal(repeated.token, JSON.parse(creation[firstSuccessful].value).token);
  assert.equal(repeated.summary.available, 0);
  assert.equal(repeated.summary.history.length, 6);
  assert.deepEqual(JSON.parse(await sql(asUser(other, 'select public.my_referrals()'))).history, []);
  await assert.rejects(sql(asUser(other, 'select public.staff_referral_overview()')), /no autorizado/i);

  tokens.push(...(await sql(`select token from public.referral_invitations where inviter_id='${owner}' order by ordinal;`)).split('\n'));
  await sql(`begin;${setup}
   update auth.users set raw_user_meta_data=raw_user_meta_data||jsonb_build_object('referral_token','${tokens[0]}')
    where id in ('${owner}','${other}');
   ${check(`select invitee_id is null from public.referral_invitations where token='${tokens[0]}'`,'Una cuenta existente reclamó el enlace')}
   do $$begin
    begin
     update public.referral_invitations set invitee_id='${owner}',attributed_at=now() where token='${tokens[0]}';
     raise exception 'Se admitió un autorreferido';
    exception when check_violation then null; end;
   end$$;
   rollback;`);
  const concurrentSignups = await Promise.allSettled(guests.slice(0,2).map(uid => sql(`begin;${setup}${userInsert(uid,tokens[0])}select pg_sleep(0.15);commit;`)));
  assert.ok(concurrentSignups.every(result => result.status === 'fulfilled'), concurrentSignups.map(result => result.reason?.message ?? 'ok').join('\n'));
  await sql(`begin;${setup}
   ${check(balance(owner,2),'Se entregó recompensa antes de confirmar')}
   ${check(`select count(*)=1 from public.referral_invitations where token='${tokens[0]}' and invitee_id in ('${guests[0]}','${guests[1]}')`,'La invitación tuvo más de una atribución')}
   ${guests.slice(2,7).map((uid,index)=>userInsert(uid,tokens[index+1])).join('\n')}
   ${userInsert(guests[7],null)}
   ${userInsert(guests[8],'00000000-inválido')}
   update auth.users set raw_user_meta_data=raw_user_meta_data||jsonb_build_object('referral_token','${tokens[4]}') where id='${guests[0]}';
   update auth.users set raw_user_meta_data=raw_user_meta_data||jsonb_build_object('referral_token','${tokens[4]}') where id='${other}';
   ${check(`select count(*)=6 from public.referral_invitations where inviter_id='${owner}' and invitee_id is not null`,'Atribución cambiada o perdida')}
   commit;`);

  const confirmations = await Promise.allSettled(guests.slice(0,9).map(uid =>
    sql(`begin;${confirm(uid)}select pg_sleep(0.12);commit;`)));
  assert.ok(confirmations.every(result=>result.status==='fulfilled'), confirmations.map(result => result.reason?.message ?? 'ok').join('\n'));
  await sql(`begin;${setup}
   ${confirm(guests[0])}
   ${check(balance(owner,8),'Saldo del referente distinto de bienvenida más seis recompensas')}
   ${check(`select count(*)=9 from public.cupos where usuario_id in (${guests.slice(0,9).map(uid=>`'${uid}'`).join(',')}) and saldo=2`,'La bienvenida cambió o hubo un abono al invitado')}
   ${check(`select count(*)=6 and sum(cantidad)=6 from public.cupos_historial where usuario_id='${owner}' and concepto='recompensa_referido'`,'Movimientos duplicados o faltantes')}
   ${check(`select count(*)=6 from public.activity_notifications where recipient_id='${owner}' and id like 'referral-%'`,'Notificaciones duplicadas o faltantes')}
   delete from auth.users where id=(select invitee_id from public.referral_invitations where token='${tokens[0]}');
   ${check(`select invitee_id is null and awarded=1 from public.referral_invitations where token='${tokens[0]}'`,'Supresión del invitado alteró el premio')}
   ${check(`select not public.referral_link_available('${tokens[0]}')`,'Invitación consumida reabierta por supresión')}
   rollback;`);

  const extra = await Promise.all(requests.slice(8,12).map(request => create(other,request)));
  const more = extra.map(result=>JSON.parse(result).token);
  await sql(`begin;${setup}
   ${userInsert(guests[9],more[0])}
   ${userInsert(guests[10],more[1])}
   ${userInsert(guests[11],more[2])}
   ${userInsert(guests[12],more[3])}
   update public.market_commercial_settings set referral_credit_limit=1;
   commit;`);
  const cap = await Promise.allSettled(guests.slice(9,11).map(uid=>sql(`begin;${confirm(uid)}select pg_sleep(0.15);commit;`)));
  assert.ok(cap.every(result => result.status==='fulfilled'), cap.map(result => result.reason?.message ?? 'ok').join('\n'));
  await sql(`begin;${setup}
   ${check(balance(other,3),'Confirmaciones concurrentes superaron el límite reducido')}
   ${check(`select count(*)=1 from public.referral_invitations where inviter_id='${other}' and blocked_reason='credit_limit'`,'Sin registro de bloqueo por límite')}
   update public.market_commercial_settings set referral_credit_limit=6;
   update auth.users set banned_until=now()+interval '1 hour' where id='${other}';
   ${confirm(guests[11])}
   ${check(`select blocked_reason='account' from public.referral_invitations where token='${more[2]}'`,'Cuenta suspendida obtuvo recompensa')}
   update auth.users set banned_until=null where id='${other}';
   update public.market_commercial_settings set referrals_enabled=false;
   ${confirm(guests[12])}
   ${check(`select blocked_reason='paused' from public.referral_invitations where token='${more[3]}'`,'Programa pausado otorgó recompensa')}
   ${check(balance(other,3),'La pausa o suspensión afectó créditos entregados')}
   ${userInsert(guests[13],more[0])}
   ${confirm(guests[13])}
   ${check(balance(guests[13],2),'El registro tradicional falló al desactivar el programa')}
   rollback;`);
  const master = guests[14];
  const staffSession = randomUUID();
  await sql(`begin;${setup}
   ${userInsert(master,null,true)}
   insert into public.staff_accounts(user_id,role) values('${master}','master');
   insert into auth.sessions(id,user_id) values('${staffSession}','${master}');
   insert into auth.mfa_factors(id,user_id,factor_type,status,secret,created_at,updated_at)
    values(gen_random_uuid(),'${master}','totp','verified','local-fixture',now(),now());
   insert into public.staff_sessions(session_id,user_id) values('${staffSession}','${master}');
   set local role authenticated;
   set local request.jwt.claim.sub='${master}';
   select set_config('request.jwt.claims',jsonb_build_object('sub','${master}','aal','aal2','session_id','${staffSession}',
    'amr',jsonb_build_array(jsonb_build_object('method','totp','timestamp',extract(epoch from now()))))::text,true);
   do $$begin
    begin
     perform public.staff_set_referral_config(true,6,7,6);
     raise exception 'Un premio mayor al máximo fue aceptado';
    exception when raise_exception then
     if sqlerrm<>'Los créditos por referido deben caber en el máximo acumulado.' then raise; end if;
    end;
   end$$;
   select public.staff_set_referral_config(false,5,1,4);
   ${check("(public.staff_referral_overview()->>'completed')::int = 7",'Agregados administrativos incorrectos')}
   ${check(`public.staff_reverse_referral('${tokens[1]}','Reversión local de prueba verificada')`,'Reversión no registrada')}
   ${check(`not public.staff_reverse_referral('${tokens[1]}','Reintento local de reversión verificada')`,'Reversión duplicada')}
   reset role;
   ${check(balance(owner,7),'Saldo incorrecto después de la reversión')}
   ${check(`select sum(awarded)=6 from public.referral_invitations where inviter_id='${owner}'`,'La reversión liberó un cupo histórico')}
   ${check(`select count(*)=2 from public.staff_audit where actor_id='${master}' and action in ('settings.referrals','referrals.reversal')`,'Faltan registros de auditoría')}
   rollback;`);
  // The previous race deliberately reduced the shared cap to one credit.
  await sql(`begin;${setup}
    update public.market_commercial_settings set referral_credit_limit=6;
    ${userInsert(reservationOwner,null,true)}
    commit;`);
  const reservations = await Promise.all(requests.slice(0,2).map(request => create(reservationOwner,request)));
  const [expiredLink, racedLink] = reservations.map(result => JSON.parse(result).token);
  await sql(`begin;${setup}
    ${userInsert(abandoned,expiredLink)}
    ${userInsert(premature,expiredLink)}
    ${userInsert(late,racedLink)}
    ${check(`select invitee_id='${abandoned}' from public.referral_invitations where token='${expiredLink}'`,'Se reemplazó la reserva antes de las 72 horas')}
    ${check(`select not public.referral_link_available('${expiredLink}')`,'Se publicó un enlace todavía reservado')}
    ${check(`select not public.referral_link_available_at(token,public.referral_reservation_deadline(attributed_at)-interval '1 microsecond')
      and public.referral_link_available_at(token,public.referral_reservation_deadline(attributed_at))
      from public.referral_invitations where token='${expiredLink}'`,'La frontera de las 72 horas es incorrecta')}
    update public.referral_invitations set attributed_at=clock_timestamp()-interval '72 hours' where token in ('${expiredLink}','${racedLink}');
    ${confirm(abandoned)}
    ${check(balance(abandoned,2),'La confirmación tardía perdió los créditos de bienvenida')}
    ${check(balance(reservationOwner,2),'La confirmación tardía premió al referente')}
    ${check(`select public.referral_link_available('${expiredLink}')`,'La confirmación tardía consumió el enlace')}
    commit;`);
  const sameLink = JSON.parse(await create(reservationOwner,requests[0]));
  assert.equal(sameLink.token,expiredLink,'Se generó otro enlace tras vencer la reserva');
  assert.equal(sameLink.summary.history.length,2);
  assert.equal(sameLink.summary.available,4);
  assert.ok(sameLink.summary.history.every(item => item.status==='pending' && item.reservedUntil===null && item.token));

  const racing = await Promise.allSettled([
    sql(`begin;${confirm(late)}select pg_sleep(0.12);commit;`),
    ...[contenderOne,contenderTwo].map(uid =>
      sql(`begin;${setup}${userInsert(uid,racedLink)}select pg_sleep(0.12);commit;`)),
  ]);
  assert.ok(racing.every(result => result.status==='fulfilled'), racing.map(result => result.reason?.message ?? 'ok').join('\n'));
  await sql(`begin;${setup}
    ${check(`select invitee_id in ('${contenderOne}','${contenderTwo}') and confirmed_at is null
      and attributed_at > clock_timestamp()-interval '1 minute' from public.referral_invitations where token='${racedLink}'`,
      'La carrera no produjo exactamente una reserva nueva')}
    ${check(balance(late,2),'La confirmación concurrente perdió la bienvenida')}
    ${check(balance(reservationOwner,2),'La confirmación de la reserva anterior generó un abono')}
    ${userInsert(next,expiredLink)}
    ${check(`select invitee_id='${next}' from public.referral_invitations where token='${expiredLink}'`,
      'La confirmación tardía impidió reservar otra vez el primer enlace')}
    commit;`);
  const replacements = await Promise.allSettled([next,contenderOne,contenderTwo].map(uid =>
    sql(`begin;${confirm(uid)}select pg_sleep(0.12);commit;`)));
  assert.ok(replacements.every(result => result.status==='fulfilled'), replacements.map(result => result.reason?.message ?? 'ok').join('\n'));
  const settledReservations = await sql(`select jsonb_build_object(
    'balance',(select saldo from public.cupos where usuario_id='${reservationOwner}'),
    'states',jsonb_agg(jsonb_build_object('credited',awarded,'confirmed',confirmed_at is not null,'blocked',blocked_reason,
      'role',case invitee_id when '${next}' then 'next' when '${contenderOne}' then 'first' when '${contenderTwo}' then 'second' else 'old' end)))
    from public.referral_invitations where inviter_id='${reservationOwner}';`);
  assert.equal(JSON.parse(settledReservations).balance,4,settledReservations);
  await sql(`begin;${setup}
    ${check(`select count(*)=2 from public.referral_invitations where inviter_id='${reservationOwner}' and awarded=1`,
      'Cambió el cupo histórico o se duplicó una recompensa')}
    ${check(`select count(*)=2 from public.cupos_historial where usuario_id='${reservationOwner}' and concepto='recompensa_referido'`,
      'El historial no contiene un abono por enlace')}
    ${check(`select count(*)=2 from public.activity_notifications where recipient_id='${reservationOwner}' and id like 'referral-%'`,
      'Las notificaciones no corresponden a las reservas nuevas')}
    rollback;`);
  console.log('Reservas: frontera de 72 h, reutilización, bienvenida tardía y carrera de confirmación contra dos altas aprobadas.');

  if (process.argv.includes('--auth')) {
    const authOwner = guests[15];
    await sql(`begin;${setup}${userInsert(authOwner,null,true)}commit;`);
    const { token } = JSON.parse(await create(authOwner, requests[15]));
    const version = await sql('select version from public.legal_releases where enabled order by published_at desc nulls last,version desc limit 1;');
    const referred = await authSignup(authEmails[0],version,token);
    const standard = await authSignup(authEmails[1],version);
    assert.equal(await sql(balance(authOwner,2) + ';'),'t');
    await confirmFromMailbox(authEmails[0]);
    await confirmFromMailbox(authEmails[1]);
    assert.deepEqual(await Promise.all([authOwner,referred,standard].map((uid,index) =>
      sql(balance(uid,index===0?3:2) + ';'))),['t','t','t']);
    console.log('GoTrue y Mailpit locales: alta referida y tradicional, confirmaciones y saldos aprobados.');
  }
  console.log('Referidos: concurrencia, cupos, abonos, RLS, privacidad, supresión, suspensión, pausa y auditoría aprobados.');
} finally {
  if (active) await sql(`begin;
    delete from public.referral_invitations where inviter_id in (${ids});
    delete from auth.users where (id in (${ids}) and raw_app_meta_data->>'local_fixture'='stage13a-referrals')
      or email in (${authEmails.map(email => `'${email}'`).join(',')});
    update public.market_commercial_settings set referrals_enabled=${original.enabled},
      referral_invitation_limit=${original.invitations},referral_reward=${original.reward},referral_credit_limit=${original.limit};
    commit;`);
}
