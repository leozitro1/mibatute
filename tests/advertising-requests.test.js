import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { AD_FORMATS, advertisingRequestData, advertisingFormatLabel, isAdvertisingRequestId } from '../src/sponsors/advertisingRequests.js';

const user = '11111111-1111-1111-1111-111111111111';
const other = '22222222-2222-2222-2222-222222222222';
const master = '33333333-3333-3333-3333-333333333333';
const admin = '44444444-4444-4444-4444-444444444444';
const unconfirmed = '55555555-5555-5555-5555-555555555555';
const id = number => `aaaaaaaa-aaaa-aaaa-aaaa-${String(number).padStart(12, '0')}`;
const image = 'http://127.0.0.1:54321/storage/v1/object/public/article-images/example.jpg';
const dates = { starts_on: new Date().toISOString().slice(0, 10), ends_on: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10) };
const draft = { placement: 'listing', brand: 'Taller Vuelta', title: 'Restauración de muebles', description: 'Restauramos tus muebles de madera.', link: 'https://www.google.com/', city: 'Bogotá', locality: 'Chapinero', category: 'Hogar & Muebles', price: '80000', consent: true, ...dates };

test('advertising form offers only sidebar and listing, validating consent, destinations, price and dates', () => {
  assert.deepEqual(AD_FORMATS.map(format => format.id), ['sidebar', 'listing']);
  assert.equal(advertisingFormatLabel('banner'), 'Banner (formato anterior)');
  assert.equal(isAdvertisingRequestId(id(1)), true);
  for (const invalid of [null, '', 'invalid', '../another-user']) assert.equal(isAdvertisingRequestId(invalid), false);
  assert.ok(AD_FORMATS.every(format => format.explanation.includes('categoría')));
  assert.equal(advertisingRequestData(draft).show_on_home, false);
  assert.equal(advertisingRequestData({...draft,show_on_home:true}).show_on_home, true);
  assert.equal(advertisingRequestData(draft).price, 80000);
  assert.equal(advertisingRequestData({ ...draft, placement: 'sidebar', price: 'invalid' }).price, null);
  assert.throws(() => advertisingRequestData({ ...draft, placement: 'banner' }));
  assert.ok(!Object.hasOwn(advertisingRequestData({ ...draft, status: 'approved', owner_id: other }), 'status'));
  for (const patch of [{ consent: false }, { link: 'javascript:alert(1)' }, { link: 'https://user:pass@example.com' }, { placement: 'unknown' }, { price: 0 }, { price: 1.5 }, { starts_on: '2026-02-31' }, { ends_on: '2020-01-01' }, { brand: 'X' }]) assert.throws(() => advertisingRequestData({ ...draft, ...patch }));
});

test('advertising requests protect owner data and only Super Admin can review, never publish or charge', async t => {
  const db = new PGlite();
  try {
    await db.exec(`create role anon;create role authenticated;create schema auth;
      create function auth.uid() returns uuid language sql stable as 'select nullif(current_setting(''request.uid'',true),'''')::uuid';
      create table auth.users(id uuid primary key,email_confirmed_at timestamptz);
      create table public.usuarios(id uuid primary key,nombre text,is_blocked boolean default false,bloqueado boolean default false,ban_until timestamptz);
      create table public.staff_accounts(user_id uuid,role text,active boolean);
      create table public.patrocinadores(id uuid);
      create function public.staff_require(text) returns void language plpgsql as $$begin
        if auth.uid() is null or current_setting('request.aal',true) is distinct from 'aal2' then raise exception 'Acceso no autorizado' using errcode='42501';end if;
      end;$$;
      grant usage on schema public,auth to authenticated,anon;
      insert into auth.users values('${user}',now()),('${other}',now()),('${master}',now()),('${admin}',now()),('${unconfirmed}',null);
      insert into usuarios(id,nombre) select id,'Prueba' from auth.users;
      insert into staff_accounts values('${master}','master',true),('${admin}','admin',true);`);
    const sql = await readFile(new URL('../supabase/migrations/2026-11-27-advertising-requests.sql', import.meta.url), 'utf8');
    await db.exec(sql); await db.exec(sql);
    await db.exec(await readFile(new URL('../supabase/migrations/2026-12-31-advertising-request-resubmission.sql', import.meta.url), 'utf8'));
    const as = async (uid, aal = 'aal1') => {
      await db.exec('reset role');
      await db.query("select set_config('request.uid',$1,false),set_config('request.aal',$2,false)", [uid, aal]);
      await db.exec(uid ? 'set role authenticated' : 'set role anon');
    };
    const submit = (number, patch = {}, url = image) => db.query('select public.submit_advertising_request($1,$2,$3) as id', [id(number), { ...advertisingRequestData(draft), ...patch }, url]);
    const own = async (page = 1) => (await db.query('select public.my_advertising_requests($1) as result', [page])).rows[0].result;
    const queue = async () => (await db.query("select public.staff_advertising_requests('',1,'pending') as result")).rows[0].result;
    const review = (number, decision, reason = '') => db.query('select public.staff_review_advertising_request($1,$2,$3)', [id(number), decision, reason]);

    await t.test('owner submissions remain pending; retries do not duplicate and anonymous/direct access is denied', async () => {
      await as(''); await assert.rejects(submit(1), /permission denied/);
      await assert.rejects(db.query('select public.my_advertising_request($1)', [id(1)]), /permission denied/);
      await as(unconfirmed); await assert.rejects(submit(1), /confirmada/);
      await as(user);
      await assert.rejects(submit(1, { consent: false }), /Revisa/);
      await assert.rejects(submit(1, { placement: 'banner' }), /Revisa/);
      await assert.rejects(submit(1, { link: 'javascript:alert(1)' }), /Revisa/);
      await assert.rejects(submit(1, { price: 0 }), /precio/);
      await assert.rejects(submit(1, {}, 'https://untrusted.example/photo.jpg'), /Revisa/);
      await submit(1, { status: 'approved', owner_id: other }); await submit(1);
      let result = await own(); assert.equal(result.total, 1); assert.equal(result.rows[0].status, 'pending');
      assert.equal(result.rows[0].owner_id, user); assert.equal(result.rows[0].data.notice_version, 'advertising-local-v1');
      const summary = (await db.query('select public.my_advertising_request($1) as request', [id(1)])).rows[0].request;
      assert.equal(summary.data.title, draft.title); assert.equal(summary.image_url, image);
      assert.equal(Object.hasOwn(summary, 'reviewed_by'), false);
      assert.equal(Object.hasOwn(result.rows[0], 'reviewed_by'), false);
      await assert.rejects(db.exec('select * from public.advertising_requests'), /permission denied/);
      await assert.rejects(db.exec("update public.advertising_requests set status='approved'"), /permission denied/);
      await submit(2, { placement: 'sidebar', price: null }); await submit(3, { title: 'Otra oferta comercial' });
      await assert.rejects(submit(4), /tres solicitudes/);
      await as(other); assert.equal((await own()).total, 0); await assert.rejects(submit(1), /ya fue enviada/);
      assert.equal((await db.query('select public.my_advertising_request($1) as request', [id(1)])).rows[0].request, null);
    });
    await t.test('MFA and master role are required, self-review is forbidden and decisions are immutable', async () => {
      await as(admin, 'aal2'); await assert.rejects(queue(), /Super Admin/); await assert.rejects(review(1, 'approved'), /Super Admin/);
      await as(master); await assert.rejects(queue(), /Acceso no autorizado/);
      await as(master, 'aal2'); assert.equal((await queue()).total, 3);
      await submit(20); await assert.rejects(review(20, 'approved'), /propia solicitud/);
      await assert.rejects(review(1, 'rejected', 'corto'), /motivo/);
      await review(1, 'approved'); await review(1, 'approved');
      await assert.rejects(review(1, 'rejected', 'Cambio posterior no autorizado'), /ya fue revisada/);
      await review(2, 'changes_requested', 'Usa una imagen horizontal de tu empresa.');
      await review(3, 'rejected', 'La imagen no corresponde al servicio.');
      await as(user); const rows = (await own()).rows;
      assert.deepEqual(new Set(rows.map(row => row.status)), new Set(['approved', 'changes_requested', 'rejected']));
      assert.ok(rows.find(row => row.status === 'changes_requested').review_reason.includes('horizontal'));
      await db.exec('reset role'); assert.equal((await db.query('select count(*)::integer as n from patrocinadores')).rows[0].n, 0);
    });
    await t.test('only the owner can correct and resend the same request, and staff must review the current revision', async () => {
      await as(user);
      const original = (await own()).rows.find(row => row.id === id(2));
      const corrected = { ...original.data, title: 'Restauración de muebles a medida' };
      const resend = (data = corrected, reviewedAt = original.reviewed_at, requestId = id(2)) =>
        db.query('select public.resubmit_advertising_request($1,$2,$3,$4) as id', [requestId, data, image, reviewedAt]);
      await as(other); await assert.rejects(resend(), /no disponible/);
      await as(''); await assert.rejects(resend(), /permission denied/);
      await as(user);
      await assert.rejects(resend({ ...corrected, consent: false }), /Revisa/);
      await assert.rejects(resend(corrected, dates.starts_on), /cambió de estado/);
      await assert.rejects(resend(corrected, original.reviewed_at, id(1)), /cambió de estado/);
      assert.equal((await resend()).rows[0].id, id(2));
      assert.equal((await resend()).rows[0].id, id(2));
      await assert.rejects(resend({ ...corrected, title: 'Otro título válido' }), /cambió de estado/);
      const ownerRequests = await own();
      assert.equal(ownerRequests.total, 3);
      const pending = ownerRequests.rows.find(row => row.id === id(2));
      assert.equal(pending.status, 'pending');
      assert.equal(pending.request_revision, 1);
      assert.equal(pending.data.title, corrected.title);
      assert.equal(pending.review_reason, '');
      await as(master, 'aal2');
      assert.equal((await queue()).rows.find(row => row.id === id(2)).data.title, corrected.title);
      await assert.rejects(db.query("select public.staff_review_advertising_revision($1,'approved','',0)", [id(2)]), /versión diferente/);
      await db.query("select public.staff_review_advertising_revision($1,'approved','',1)", [id(2)]);
      await as(user);
      assert.equal((await own()).rows.find(row => row.id === id(2)).status, 'approved');
      await db.exec('reset role');
      assert.equal((await db.query('select count(*)::integer as n from public.advertising_request_resubmissions')).rows[0].n, 1);
    });
    await t.test('daily limits, owner pagination and suspended accounts are enforced by the server', async () => {
      await db.exec('reset role');
      for (let index = 30; index < 40; index++) await db.query("insert into advertising_requests(id,owner_id,data,image_url,status) values($1,$2,$3,$4,'rejected')", [id(index), other, advertisingRequestData(draft), image]);
      await as(other); assert.equal((await own()).total, 10); assert.equal((await own()).rows.length, 5); assert.equal((await own(2)).rows.length, 5);
      assert.equal((await own(999)).page, 2); await assert.rejects(submit(41), /diez envíos/);
      await db.exec('reset role'); await db.query("update usuarios set ban_until=now()+interval '1 day' where id=$1", [user]);
      await as(user); await assert.rejects(submit(42), /confirmada y activa/);
    });
  } finally { await db.close(); }
});
