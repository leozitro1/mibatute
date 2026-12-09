import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { createClient } from '@supabase/supabase-js';
import { localStatus } from './seed-applicants-local.mjs';

const app = 'http://127.0.0.1:5174';
const api = 'http://127.0.0.1:54321';
const mailbox = 'http://127.0.0.1:54324';
const status = localStatus();
assert.equal(status.API_URL, api);
assert.match(status.DB_URL, /^postgres(?:ql)?:\/\/[^@]+@127\.0\.0\.1:54322\//);

const admin = createClient(api, status.SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
  global: { fetch: (url, options) => {
    assert.equal(new URL(url).origin, api);
    return fetch(url, { ...options, redirect: 'error' });
  } },
});
const checked = ({ data, error }) => { assert.ifError(error); return data; };
const release = checked(await admin.from('legal_releases').select('version,documents').eq('enabled', true).single());
assert.equal(release.documents.fixture, 'mercaremate-stage11-local');

const { chromium } = createRequire(import.meta.url)(process.env.STAGE11_PLAYWRIGHT || 'playwright');
const browser = await chromium.launch({ args: ['--no-proxy-server', '--disable-background-networking',
  '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'] });
const contexts = [];
async function pageFor(width) {
  const context = await browser.newContext({ viewport: { width, height: 860 }, hasTouch: width < 500,
    isMobile: width < 500, serviceWorkers: 'block' });
  contexts.push(context);
  await context.route('**/*', route => [app, api].includes(new URL(route.request().url()).origin)
    ? route.continue() : route.abort());
  await context.routeWebSocket('**/*', ws => new URL(ws.url()).host === '127.0.0.1:54321' ? ws.connectToServer() : ws.close());
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  page.on('dialog', dialog => dialog.accept());
  return page;
}
const button = (page, name) => page.getByRole('button', { name, exact: true }).filter({ visible: true }).first();
async function mail(path) {
  const response = await fetch(mailbox + path, { redirect: 'error' });
  assert.ok(response.ok);
  return response.json();
}
const recipients = (data, email) => data.messages.filter(message => message.To.some(person => person.Address === email));
try {
  const widths = process.env.STAGE11_WIDTH ? [Number(process.env.STAGE11_WIDTH)] : [1440, 390];
  for (const width of widths) {
    const email = 'stage11-registro-' + randomUUID() + '@example.com';
    const password = 'Local-Stage11-' + randomUUID();
    const page = await pageFor(width);
    const start = performance.now();
    await page.goto(app);
    await button(page, 'Ingresar').click();
    await button(page, 'Regístrate aquí').click();
    const dialog = page.getByRole('dialog', { name: 'Crear cuenta' });
    await dialog.getByPlaceholder('Nombre completo').fill('Registro ficticio Etapa Once');
    await dialog.getByPlaceholder('Celular de 10 dígitos').fill('0000000101');
    await dialog.getByRole('combobox', { name: 'Ciudad' }).click();
    await dialog.getByRole('option', { name: 'Bogotá', exact: true }).click();
    await dialog.locator('select[autocomplete="address-level3"]').selectOption('Chapinero');
    await dialog.getByPlaceholder('Correo electrónico').fill(email);
    await dialog.getByPlaceholder(/Contraseña/).fill(password);
    const consent = dialog.getByRole('checkbox').filter({ visible: true });
    assert.equal(await consent.count(), 3);
    for (let n = 0; n < 3; n++) {
      assert.equal(await button(dialog, 'Registrarme').isDisabled(), true);
      await consent.nth(n).check();
    }
    const [signup] = await Promise.all([
      page.waitForResponse(response => new URL(response.url()).pathname === '/auth/v1/signup' && response.request().method() === 'POST'),
      button(dialog, 'Registrarme').click(),
    ]);
    const user = await signup.json();
    assert.ok(signup.ok(), JSON.stringify({ status: signup.status(), message: user.msg, code: user.error_code }));
    assert.ok(user.id && !user.email_confirmed_at);
    const pending = checked(await admin.from('legal_consents').select('version,adult_confirmed,source').eq('user_id', user.id).single());
    assert.deepEqual(pending, { version: release.version, adult_confirmed: true, source: 'registration' });
    const before = checked(await admin.from('cupos_historial').select('id').eq('usuario_id', user.id).eq('concepto', 'creditos_bienvenida'));
    assert.equal(before.length, 0);
    let found = [];
    for (let n = 0; n < 25 && !found.length; n++) {
      found = recipients(await mail('/api/v1/messages'), email);
      if (!found.length) await new Promise(resolve => setTimeout(resolve, 250));
    }
    assert.equal(found.length, 1);
    const letter = await mail('/api/v1/message/' + encodeURIComponent(found[0].ID));
    assert.match(letter.Subject, /confirma tu cuenta/i);
    const rawLink = (letter.HTML || '').match(/href="(http:\/\/[^"]+\/auth\/v1\/verify[^"]+)"/)?.[1];
    const link = new URL(rawLink?.replaceAll('&amp;', '&'));
    assert.equal(link.origin, api);
    assert.equal(new URL(link.searchParams.get('redirect_to')).origin, app);
    const [confirm] = await Promise.all([
      page.waitForResponse(response => new URL(response.url()).pathname === '/auth/v1/verify'),
      page.goto(link.href),
    ]);
    assert.equal(confirm.status(), 303);
    const confirmed = checked(await admin.auth.admin.getUserById(user.id)).user;
    assert.ok(confirmed.email_confirmed_at);
    checked(await admin.auth.admin.updateUserById(user.id, { app_metadata: { local_fixture: 'mercaremate-stage11-ui' } }));

    const login = await pageFor(width);
    await login.goto(app);
    await button(login, 'Ingresar').click();
    const entering = login.getByRole('dialog', { name: 'Ingresar' });
    await entering.getByPlaceholder('Correo electrónico').fill(email);
    await entering.getByPlaceholder(/Contraseña/).fill(password);
    await button(entering, 'Entrar').click();
    await login.getByLabel('2 créditos disponibles', { exact: true }).filter({ visible: true }).first().waitFor();
    await page.goto(link.href);
    const ledger = checked(await admin.from('cupos_historial').select('cantidad').eq('usuario_id', user.id).eq('concepto', 'creditos_bienvenida'));
    assert.deepEqual(ledger, [{ cantidad: 2 }]);
    assert.equal(recipients(await mail('/api/v1/messages'), email).length, 1);
    console.log(JSON.stringify({ width, ms: Math.round(performance.now()-start), subject: letter.Subject,
      confirmed: true, credits: ledger[0].cantidad, mails: found.length, welcomeLedger: ledger.length }));
  }
} finally {
  await Promise.all(contexts.map(context => context.close()));
  await browser.close();
}
