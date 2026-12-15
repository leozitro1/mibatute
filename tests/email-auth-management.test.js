import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { loadAuthEmailConfig, updateAuthEmail } from '../scripts/update-supabase-auth-email.mjs';

const project = 'abcdefghijklmnopqrst';
const options = {project, token:'simulado', log:()=>{}};

function management(initial, beforePatch = () => {}) {
 let hosted = {...initial, smtp_pass:'no respaldar'};
 const calls = [];
 return { calls, transport: async (url, {method,body,redirect}) => {
  assert.equal(url, 'https://api.supabase.com/v1/projects/' + project + '/config/auth');
  assert.equal(redirect,'error');
  calls.push(method);
  if (method === 'PATCH') {
   const fields = JSON.parse(body);
   await beforePatch();
   assert.ok(Object.keys(fields).every(key => Object.hasOwn(initial,key)));
   hosted = {...hosted,...fields};
  }
  return Response.json(hosted);
 }};
}

test('batch Auth update keeps a private scoped backup and restores null defaults', async t => {
 const folder = await mkdtemp(join(tmpdir(),'auth-email-test-'));
 t.after(()=>rm(folder,{recursive:true,force:true}));
 const backup = join(folder,'original.json');
 const desired = await loadAuthEmailConfig();
 assert.equal(Object.keys(desired).length,33);
 const switches = Object.entries(desired).filter(([key])=>key.startsWith('mailer_notifications_'));
 assert.equal(switches.filter(([,on])=>on).length,6);
 assert.equal(desired.mailer_notifications_phone_changed_enabled,false);
 const initial = {...desired, mailer_subjects_confirmation:null, mailer_notifications_password_changed_enabled:false};
 const mock = management(initial, async () => {
  const saved = await readFile(backup,'utf8');
  assert.deepEqual(JSON.parse(saved).fields,initial);
  assert.ok(!saved.includes('no respaldar'));
  assert.equal((await stat(backup)).mode & 0o777,0o600);
 });
 await updateAuthEmail({...options,transport:mock.transport});
 assert.deepEqual(mock.calls,['GET']);
 await updateAuthEmail({...options,transport:mock.transport,backup,apply:true});
 assert.deepEqual(mock.calls,['GET','GET','PATCH','GET']);
 const recovery = join(folder,'after.json');
 await updateAuthEmail({...options,transport:mock.transport,restore:backup,backup:recovery,apply:true});
 assert.deepEqual(mock.calls.slice(-3),['GET','PATCH','GET']);
 assert.deepEqual(JSON.parse(await readFile(recovery,'utf8')).fields,desired);
});

test('custom hosted redirect and OTP-only template stop a batch before PATCH',async()=>{
 for (const html of [
  '<a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}">Confirmar</a>',
  '<a href="https://mercaremate.com/verify?url={{ .ConfirmationURL }}">Confirmar</a>',
  '<p>{{ .Token }}</p>',
 ]) {
  const desired = await loadAuthEmailConfig();
  const mock = management({...desired,mailer_templates_magic_link_content:html});
  await assert.rejects(updateAuthEmail({...options,transport:mock.transport,apply:true,backup:'/tmp/unused-auth-test'}),/flujo de autenticación/);
  assert.deepEqual(mock.calls,['GET']);
 }
});
