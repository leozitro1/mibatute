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

const accounts = Array.from({ length: 16 }, () => randomUUID());
const [owner, other, abandoned, authOwner, ...guests] = accounts;
const ids = accounts.map(uid => `'${uid}'`).join(',');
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
const create = uid => sql(asUser(uid, `select public.create_referral_invitation('${randomUUID()}')`));
const check = (condition, description) => `select pg_temp.referral_assert((${condition}),'${description}');`;
const confirm = uid => `update auth.users set email_confirmed_at=now() where id='${uid}';`;
const balance = (uid, amount) => `select saldo=${amount} from public.cupos where usuario_id='${uid}'`;
const original = JSON.parse(await sql(`select jsonb_build_object('enabled',referrals_enabled,
 'invitations',referral_invitation_limit,'reward',referral_reward,'limit',referral_credit_limit)
 from public.market_commercial_settings;`));
async function concurrent(statements) {
  const results = await Promise.allSettled(statements.map(statement => sql(`begin;${statement}select pg_sleep(0.10);commit;`)));
  const failures = results.filter(result => result.status==='rejected');
  assert.equal(failures.length,0,failures.map(result=>result.reason.message).join('\n'));
  return results.map(result=>result.value);
}
let active = false;
try {
  await sql(`begin;${setup}
    update public.market_commercial_settings set referrals_enabled=true,referral_invitation_limit=6,referral_reward=1,referral_credit_limit=6;
    ${userInsert(owner,null,true)}
    ${userInsert(other,null,true)}
    commit;`);
  active = true;

  assert.equal(await sql(asUser(owner, "select public.account_credit_status()->>'showReferralPromo'")), 'true');

  const links = (await concurrent(Array.from({length:6},()=>`
    set local role authenticated; set local request.jwt.claim.sub='${owner}';
    select public.create_referral_invitation(gen_random_uuid());`))).map(value=>JSON.parse(value));
  const token = links[0].token;
  assert.ok(token);
  assert.ok(links.every(link=>link.token===token && link.summary.available===6));
  assert.deepEqual(JSON.parse(await sql(asUser(other,'select public.my_referrals()'))).history,[]);
  await assert.rejects(sql(asUser(other,'select public.staff_referral_overview()')), /no autorizado/i);

  const alias = randomUUID();
  await sql(`begin;${setup}
    ${check(`select count(*)=1 from public.referral_invitations where inviter_id='${owner}'`,'Se generó más de un enlace')}
    update auth.users set raw_user_meta_data=raw_user_meta_data||jsonb_build_object('referral_token','${token}') where id in ('${owner}','${other}');
    ${check(`select count(*)=0 from public.referral_registrations where inviter_id='${owner}'`,'Un usuario existente reclamó el enlace')}
    insert into public.referral_invitations(token,inviter_id,request_id,ordinal) values('${alias}','${owner}',gen_random_uuid(),2);
    ${check(`select public.referral_link_available('${alias}')`,'No se conservó un enlace compartido anteriormente')}
    ${userInsert(abandoned,alias)}
    ${check(`select (select pending from public.referral_capacity('${owner}',public.referral_reservation_deadline(attributed_at)-interval '1 microsecond'))=1
      and (select pending from public.referral_capacity('${owner}',public.referral_reservation_deadline(attributed_at)))=0
      from public.referral_registrations where invitee_id='${abandoned}'`,'La reserva no venció exactamente a las 72 horas')}
    update public.referral_registrations set attributed_at=clock_timestamp()-interval '72 hours' where invitee_id='${abandoned}';
    commit;`);

  const newGuests = guests.slice(0,7);
  await concurrent([
    confirm(abandoned),
    ...newGuests.map(uid=>setup+userInsert(uid,token)),
  ]);
  const held = JSON.parse(await sql(asUser(owner,'select public.my_referrals()')));
  assert.equal(held.token,token);
  assert.equal(held.pending,6);
  assert.equal(held.available,0);
  assert.equal(held.earned,0);
  assert.equal(held.history.filter(item=>item.status==='expired').length,1);
  assert.ok(held.history.every(item=>!Object.hasOwn(item,'invitee_id')));

  await concurrent(newGuests.map(confirm));
  assert.equal(await sql(asUser(owner, "select public.account_credit_status()->>'showReferralPromo'")), 'false');
  await sql(`begin;${setup}
    ${check(balance(owner,8),'El saldo no refleja exactamente seis recompensas y la bienvenida')}
    ${check(balance(abandoned,2),'La persona con reserva vencida perdió los créditos de bienvenida')}
    ${check(`select count(*)=7 from public.cupos where usuario_id in (${newGuests.map(id=>`'${id}'`).join(',')}) and saldo=2`,'Cambió la bienvenida normal')}
    ${check(`select count(*)=6 and sum(cantidad)=6 from public.cupos_historial where usuario_id='${owner}' and concepto='recompensa_referido'`,'Faltan movimientos o hay duplicados')}
    ${check(`select count(*)=6 from public.activity_notifications where recipient_id='${owner}' and id like 'referral-%'`,'Los avisos no coinciden con los abonos')}
    ${check(`select not public.referral_link_available('${token}') and not public.referral_link_available('${alias}')`,'El enlace admite premios al alcanzar seis')}
    ${confirm(newGuests[0])}
    delete from auth.users where id=(select invitee_id from public.referral_registrations where inviter_id='${owner}' and awarded>0 limit 1);
    ${check(`select count(*)=6 from public.referral_registrations where inviter_id='${owner}' and awarded=1`,'Una repetición o supresión cambió el saldo histórico')}
    rollback;`);

  const otherLink = JSON.parse(await create(other)).token;
  const [pendingOne, pendingTwo, suspended, paused] = guests.slice(7,11);
  await sql(`begin;${setup}
    ${userInsert(pendingOne,otherLink)} ${userInsert(pendingTwo,otherLink)}
    ${userInsert(suspended,otherLink)} ${userInsert(paused,otherLink)}
    update public.market_commercial_settings set referral_credit_limit=1;
    commit;`);
  await concurrent([confirm(pendingOne),confirm(pendingTwo)]);
  await sql(`begin;${setup}
    ${check(balance(other,3),'Confirmaciones simultáneas excedieron el tope reducido')}
    ${check(`select count(*)=1 from public.referral_registrations where inviter_id='${other}' and blocked_reason='credit_limit'`,'No se registró el bloqueo por tope')}
    update public.market_commercial_settings set referral_credit_limit=6;
    update auth.users set banned_until=now()+interval '1 hour' where id='${other}';
    ${confirm(suspended)}
    ${check(`select blocked_reason='account' from public.referral_registrations where invitee_id='${suspended}'`,'Una cuenta suspendida ganó un crédito')}
    update auth.users set banned_until=null where id='${other}';
    update public.market_commercial_settings set referrals_enabled=false;
    ${confirm(paused)}
    ${check(`select blocked_reason='paused' from public.referral_registrations where invitee_id='${paused}'`,'Una confirmación durante la pausa generó un premio')}
    ${check(balance(other,3),'La pausa o suspensión cambió abonos anteriores')}
    rollback;`);

  const master = guests[11];
  const staffSession = randomUUID();
  await sql(`begin;${setup}
    ${userInsert(master,null,true)}
    insert into public.staff_accounts(user_id,role) values('${master}','master');
    insert into auth.sessions(id,user_id) values('${staffSession}','${master}');
    insert into auth.mfa_factors(id,user_id,factor_type,status,secret,created_at,updated_at)
     values(gen_random_uuid(),'${master}','totp','verified','local-fixture',now(),now());
    insert into public.staff_sessions(session_id,user_id) values('${staffSession}','${master}');
    select id as award_id from public.referral_registrations where inviter_id='${owner}' and awarded>0 order by id limit 1 \\gset
    set local role authenticated;
    set local request.jwt.claim.sub='${master}';
    select set_config('request.jwt.claims',jsonb_build_object('sub','${master}','aal','aal2','session_id','${staffSession}',
     'amr',jsonb_build_array(jsonb_build_object('method','totp','timestamp',extract(epoch from now()))))::text,true);
    select public.staff_set_referral_config(false,5,1,4);
    ${check("(public.staff_referral_overview()->>'completed')::int >= 7",'Agregados administrativos incorrectos')}
    ${check("public.staff_reverse_referral(:'award_id','Reversión local de prueba verificada')",'Reversión no registrada')}
    ${check("not public.staff_reverse_referral(:'award_id','Reintento local de reversión verificada')",'Reversión duplicada')}
    reset role;
    ${check(balance(owner,7),'Saldo incorrecto después de la reversión')}
    ${check(`select sum(awarded)=6 from public.referral_registrations where inviter_id='${owner}'`,'La reversión liberó un cupo histórico')}
    ${check(`select count(*)=2 from public.staff_audit where actor_id='${master}' and action in ('settings.referrals','referrals.reversal')`,'Faltan registros de auditoría')}
    rollback;`);

  if (process.argv.includes('--auth')) {
    await sql(`begin;${setup}${userInsert(authOwner,null,true)}commit;`);
    const { token: authToken } = JSON.parse(await create(authOwner));
    const version = await sql('select version from public.legal_releases where enabled order by published_at desc nulls last,version desc limit 1;');
    const referred = await authSignup(authEmails[0],version,authToken);
    const standard = await authSignup(authEmails[1],version);
    assert.equal(await sql(balance(authOwner,2) + ';'),'t');
    await confirmFromMailbox(authEmails[0]);
    await confirmFromMailbox(authEmails[1]);
    assert.deepEqual(await Promise.all([authOwner,referred,standard].map((uid,index)=>
      sql(balance(uid,index===0?3:2)+';'))),['t','t','t']);
    console.log('GoTrue y Mailpit locales: altas referida y tradicional verificadas.');
  }
  console.log('Enlace único, alias anteriores, expiración, siete altas concurrentes, seis premios, RLS y reversión aprobados.');
} finally {
  if (active) await sql(`begin;
    delete from public.referral_registrations where inviter_id in (${ids});
    delete from public.referral_invitations where inviter_id in (${ids});
    delete from auth.users where (id in (${ids}) and raw_app_meta_data->>'local_fixture'='stage13a-referrals')
      or email in (${authEmails.map(email => `'${email}'`).join(',')});
    update public.market_commercial_settings set referrals_enabled=${original.enabled},
      referral_invitation_limit=${original.invitations},referral_reward=${original.reward},referral_credit_limit=${original.limit};
    commit;`);
}
