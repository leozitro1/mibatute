import assert from 'node:assert/strict';
import { createHmac, randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import { localStatus } from './seed-applicants-local.mjs';

const app = process.env.STAGE11_CHECK_APP || 'http://127.0.0.1:5174';
assert.match(app, /^http:\/\/127\.0\.0\.1:\d+$/);
const api = 'http://127.0.0.1:54321';
const cfg = localStatus();
assert.equal(cfg.API_URL, api);
assert.match(cfg.DB_URL, /^postgres(?:ql)?:\/\/[^@]+@127\.0\.0\.1:54322\//);
const opts = { auth: { persistSession: false, autoRefreshToken: false }, global: { fetch: (url, init) => {
  assert.equal(new URL(url).origin, api);
  return fetch(url, { ...init, redirect: 'error' });
} } };
const svc = createClient(api, cfg.SERVICE_ROLE_KEY, opts);
const checked = ({ data, error }) => { assert.ifError(error); return data; };
const legal = checked(await svc.from('legal_releases').select('version,documents').eq('enabled', true).single());
assert.equal(legal.documents.fixture, 'mercaremate-stage11-local');
const marker = 'mercaremate-stage11-closing';
const consent = { terms_version: legal.version, privacy_version: legal.version, terms_accepted: true, privacy_accepted: true, adult_confirmed: true };
const { chromium } = createRequire(import.meta.url)(process.env.STAGE11_PLAYWRIGHT || 'playwright');
const browser = await chromium.launch({ args: ['--no-proxy-server', '--disable-background-networking',
  '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'] });
const evidence = await mkdtemp(join(tmpdir(), 'mercaremate-stage11-cierre-'));
const token = randomUUID().replaceAll('-', '').slice(0, 8);
console.log(JSON.stringify({ evidence }));
const requested = new Set((process.env.STAGE11_CASES || 'inventario,renovacion,rechazo,donacion,reporte,cuenta,tope').split(','));
const emit = result => console.log(JSON.stringify(result));
const button = (root, name) => root.getByRole('button', { name, exact: typeof name === 'string' }).filter({ visible: true }).first();
function totp(secret) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const bits = [...secret.toUpperCase().replace(/=+$/, '')].map(char => alphabet.indexOf(char).toString(2).padStart(5, '0')).join('');
  const key = Buffer.from((bits.match(/.{8}/g) || []).map(value => Number.parseInt(value, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
  const digest = createHmac('sha1', key).update(counter).digest();
  return String((digest.readUInt32BE(digest.at(-1) & 15) & 0x7fffffff) % 1000000).padStart(6, '0');
}
async function actor(role, width) {
  const email = `stage11-close-${token}-${role}-${width}@example.com`;
  const password = randomUUID();
  const { user } = checked(await svc.auth.admin.createUser({ email, password, email_confirm: true,
    app_metadata: { local_fixture: marker }, user_metadata: {
      nombre: role === 'buyer' ? 'Receptor ficticio' : 'Vendedor ficticio', ciudad: 'Bogotá', localidad: 'Chapinero',
      legal_acceptance: consent,
    } }));
  if (role === 'seller') {
    checked(await svc.from('seller_registrations').insert({ user_id: user.id, legal_name: 'Vendedor ficticio',
      document_type: 'CC', document_number: `E11-${token.toUpperCase().slice(0, 5)}-${width}`, notification_address: 'Ubicación ficticia',
      phone: '0000000112', consent_version: 'seller-2026-11-10.1' }));
    // This actor is a freshly created fixture. Its funded balance enables both tariff branches.
    checked(await svc.from('cupos').update({ saldo: 12 }).eq('usuario_id', user.id));
  }
  const client = createClient(api, cfg.ANON_KEY, opts);
  return { user, email, password, client, width };
}
async function fixtureArticle(seller, name, mode = 'venta') {
  await seller.client.auth.signInWithPassword({ email: seller.email, password: seller.password }).then(checked);
  const title = `${name} · cierre ${token} ${seller.width}`;
  const result = checked(await seller.client.rpc('publish_article_with_credit', {
    p_article: { title, mode, price: mode === 'venta' ? 32000 : 0, inventory_added: 1, max_credit_cost: 10,
      description: 'Publicación ficticia exclusiva de las pruebas locales de cierre.',
      city: 'Bogotá', locality: 'Chapinero', category: 'Hogar, muebles y decoración', subcategory: 'Muebles',
      estado_producto: 8, location_reference: 'Cerca del parque del barrio', imagenes: [app + '/demo-furniture-sponsor.jpg'] },
    p_request_id: randomUUID(), p_use_credit: true,
  }));
  assert.equal(result.success, true, JSON.stringify(result));
  return { ...result.article, cost: result.cost };
}
async function expire(article) {
  const now = new Date().toISOString();
  const past = new Date(Date.now() - 86400000).toISOString();
  checked(await svc.from('publication_republications').upsert({ article_id: article.id,
    owner_id: article.owner_id, republished_at: now, expires_at: past }));
  checked(await svc.from('articulos').update({ publication_expires_at: past }).eq('id', article.id).eq('owner_id', article.owner_id));
}
async function contextFor(width) {
  const context = await browser.newContext({ viewport: { width, height: 900 }, isMobile: width < 768,
    hasTouch: width < 768, serviceWorkers: 'block', reducedMotion: 'reduce' });
  await context.route('**/*', async route => {
    const url = new URL(route.request().url());
    return [app, api].includes(url.origin) ? route.continue() : route.abort();
  });
  await context.routeWebSocket('**/*', ws => new URL(ws.url()).host === '127.0.0.1:54321' ? ws.connectToServer() : ws.close());
  await context.tracing.start({ screenshots: true, snapshots: true });
  const page = await context.newPage();
  page.setDefaultTimeout(16000);
  const state = { context, page, failed: false, prompts: [] };
  page.on('dialog', dialog => { state.prompts.push(dialog.message()); void dialog.accept(); });
  return state;
}
async function login(page, user) {
  await page.goto(app);
  await button(page, 'Ingresar').click();
  const dialog = page.getByRole('dialog', { name: 'Ingresar' });
  await dialog.getByPlaceholder('Correo electrónico').fill(user.email);
  await dialog.getByPlaceholder(/Contraseña/).fill(user.password);
  const [response] = await Promise.all([
    page.waitForResponse(response => response.request().method() === 'POST' &&
      new URL(response.url()).pathname === '/auth/v1/token'),
    button(dialog, 'Entrar').click(),
  ]);
  assert.ok(response.ok(), 'Falló el inicio de sesión local');
  await dialog.waitFor({ state: 'hidden' });
  await button(page, 'Ver perfil').or(button(page, 'Perfil')).first().waitFor();
}
async function profile(page) {
  await page.goto(app);
  await button(page, 'Ver perfil').or(button(page, 'Perfil')).first().click();
  await page.getByRole('heading', { name: 'Mi Mercaremate', exact: true }).or(page.locator('.member-nav-link').first()).first().waitFor();
}
async function memberNav(page, label) {
  const more = button(page, 'Más');
  if (await more.isVisible() && ['Donaciones', 'Datos personales', 'Cerrar sesión'].includes(label)
    && await more.getAttribute('aria-expanded') === 'false') await more.click();
  await page.locator('.member-nav-link').filter({ hasText: label }).filter({ visible: true }).first().click();
}
async function listing(page, article) {
  const row = page.locator(`[data-profile-article-id="${article.id}"]`);
  const filter = page.getByRole('searchbox', { name: 'Buscar en el perfil' }).or(page.locator('.profile-list-search input')).filter({ visible: true }).first();
  if (await filter.isVisible()) await filter.fill(article.title);
  await row.waitFor();
  const expanded = row.locator('.profile-publication-toggle[aria-expanded="false"]');
  if (await expanded.isVisible()) await expanded.click();
  return row;
}
async function detail(page, article, term = article.title) {
  await page.goto(app);
  const search = page.getByRole('textbox', { name: 'Buscar', exact: true }).filter({ visible: true }).first();
  await search.fill(term);
  await search.press('Enter');
  await page.getByRole('heading', { name: article.title, level: 3, exact: true }).first().click();
  const panel = page.getByRole('dialog', { name: article.title, exact: true });
  await panel.waitFor();
  return panel;
}
const rpc = (page, name, action, match = () => true) => Promise.all([
  page.waitForResponse(response => response.request().method() === 'POST' &&
    new URL(response.url()).pathname === '/rest/v1/rpc/' + name && match(response.request())),
  action(),
]).then(async ([response]) => {
  const data = await response.json();
  assert.ok(response.ok(), JSON.stringify(data));
  return data;
});
const inventoryFields = 'inventory_unlocked,inventory_cycle,inventory_added';
const articleRead = (article, fields) => svc.from('articulos').select(fields).eq('id', article.id).single().then(checked);
async function publishDonation(page, seller) {
  const title = `Libros de prueba · cierre ${token} ${seller.width}`;
  await page.goto(app);
  await button(page, 'Publica gratis').click();
  const dialog = page.getByRole('dialog', { name: 'Publicar artículo' });
  const advance = () => button(dialog, 'Continuar').click();
  await button(dialog, /^Donación/).click();
  await advance();
  await dialog.getByLabel('Agregar fotos del artículo').setInputFiles(
    fileURLToPath(new URL('../public/demo-furniture-sponsor.jpg', import.meta.url)));
  await button(page, 'Usar recorte').click();
  await dialog.getByAltText(/Foto 1/).waitFor();
  await advance();
  await dialog.getByLabel('¿Qué quieres publicar?').fill(title);
  await dialog.getByLabel('Categoría', { exact: true }).selectOption('Hogar, muebles y decoración');
  await dialog.getByPlaceholder('Describe el artículo, estado, detalles...').fill('Donación ficticia para comprobar el flujo local de entrega.');
  await advance();
  await dialog.getByLabel('Localidad', { exact: true }).selectOption('Chapinero');
  await dialog.getByPlaceholder('Ej.: cerca al centro comercial Hayuelos').fill('Cerca del parque principal');
  await advance();
  await advance();
  const data = await rpc(page, 'publish_article_with_credit', () => button(dialog, 'Publicar gratis').click());
  assert.equal(data.success, true);
  assert.equal(data.article.owner_id, seller.user.id);
  await dialog.waitFor({ state: 'hidden' });
  return data.article;
}


async function scenario(width, states, name, operation) {
  if (!requested.has(name)) return;
  const start = performance.now();
  try {
    emit({ width, name, ok: true, details: await operation(), ms: Math.round(performance.now()-start) });
  } catch (error) {
    process.exitCode = 1;
    emit({ width, name, ok: false, ms: Math.round(performance.now()-start), error: String(error).slice(0, 650),
      prompts: states.flatMap(state => state.prompts.slice(-3)) });
    await Promise.allSettled(states.map((state, index) => {
      state.failed = true;
      return state.page.screenshot({ path: join(evidence, `${width}-${name}-${index}.png`) });
    }));
  }
}

try {
  for (const width of process.env.STAGE11_WIDTH ? [Number(process.env.STAGE11_WIDTH)] : [1440, 390]) {
    const seller = await actor('seller', width);
    const buyer = await actor('buyer', width);
    const selling = await contextFor(width);
    const shopping = await contextFor(width);
    let staff;
    try {
      const sellerPage = selling.page, buyerPage = shopping.page;
      try {
        await login(sellerPage, seller);
        await login(buyerPage, buyer);
      } catch (error) {
        for (const [index, state] of [selling, shopping].entries()) {
          state.failed = true;
          await state.page.screenshot({ path: join(evidence, `${width}-login-${index}.png`) }).catch(() => {});
        }
        throw error;
      }
      const free = await fixtureArticle(seller, 'Silla de prueba');
      const stock = await fixtureArticle(seller, 'Mesa de prueba');
      assert.equal(free.cost, 0);
      await scenario(width, [selling], 'inventario', async () => {
        await profile(sellerPage);
        const row = await listing(sellerPage, stock);
        await button(row, 'Editar').click();
        await button(sellerPage, 'Aumentar cantidad').click();
        const unlocked = await rpc(sellerPage, 'sale_inventory_manage', () => button(sellerPage, 'Desbloquear inventario').click(),
          request => request.postDataJSON()?.p_use_credit === true);
        assert.equal(unlocked.cost, 1);
        const stored = await articleRead(stock, inventoryFields);
        assert.equal(stored.inventory_unlocked, true);
        const ledger = checked(await svc.from('cupos_historial').select('cantidad').eq('referencia_id', stock.id));
        assert.deepEqual(ledger, [{ cantidad: -1 }]);
        return stored;
      });
      await scenario(width, [selling], 'renovacion', async () => {
        const extra = await fixtureArticle(seller, 'Estante de prueba');
        assert.equal(extra.cost, 0);
        const paid = await fixtureArticle(seller, 'Vitrina de prueba');
        assert.ok(paid.cost > 0);
        const outcomes = [];
        for (const article of [free, paid]) {
          await expire(article);
          await profile(sellerPage);
          const row = await listing(sellerPage, article);
          await button(row, 'Renovar').click();
          const [confirmed] = await Promise.all([
            sellerPage.waitForResponse(response => new URL(response.url()).pathname.endsWith('/renew_sale_article') &&
              response.request().method() === 'POST' && response.request().postDataJSON()?.p_confirm === true),
            button(sellerPage, 'Renovar publicación').click(),
          ]);
          assert.ok(confirmed.ok());
          const stored = await articleRead(article, 'inventory_cycle,publication_expires_at');
          assert.equal(stored.inventory_cycle, article.inventory_cycle + 1);
          const ledger = checked(await svc.from('cupos_historial').select('cantidad').eq('referencia_id', article.id)
            .eq('concepto', 'renovacion_venta'));
          assert.equal(ledger.length, article.cost > 0 ? 1 : 0);
          outcomes.push({ cycle: stored.inventory_cycle, credits: -(ledger[0]?.cantidad || 0) });
        }
        return outcomes;
      });
      await scenario(width, [selling, shopping], 'rechazo', async () => {
        const panel = await detail(buyerPage, stock);
        await button(panel, 'Comprar').click();
        const request = await rpc(buyerPage, 'request_sale_purchase', () => button(buyerPage, 'Confirmar solicitud').click());
        assert.ok(request.id);
        await profile(sellerPage);
        await memberNav(sellerPage, 'Mensajes');
        await sellerPage.getByRole('checkbox', { name: 'Solo chats abiertos' }).uncheck();
        const row = sellerPage.locator('.user-conversation-card').filter({ hasText: stock.title });
        await button(row, 'Rechazar').click();
        const decided = await rpc(sellerPage, 'resolve_purchase_request', () => button(sellerPage, 'Confirmar rechazo').click());
        assert.equal(decided.closed, true);
        const db = checked(await svc.from('chats').select('status,purchase_request').eq('id', request.id).single());
        assert.equal(db.status, 'closed');
        assert.equal(db.purchase_request.outcome, 'rejected');
        return { outcome: db.purchase_request.outcome };
      });
      await scenario(width, [selling, shopping], 'donacion', async () => {
        const donation = await publishDonation(sellerPage, seller);
        const panel = await detail(buyerPage, donation);
        await panel.getByPlaceholder(/Soy artesano/).fill('Me sirven para mi biblioteca en casa.');
        await button(panel, 'ENVIAR SOLICITUD').click();
        await panel.waitFor({ state: 'hidden' });
        await profile(sellerPage);
        await memberNav(sellerPage, 'Donaciones');
        const row = await listing(sellerPage, donation);
        await button(row, 'Ver solicitudes').click();
        const [reservation] = await Promise.all([
          sellerPage.waitForResponse(response => new URL(response.url()).pathname === '/rest/v1/articulos' &&
            response.request().method() === 'PATCH' && response.request().postDataJSON()?.status === 'reservado'),
          button(sellerPage, /Elegir|Seleccionar/).click(),
        ]);
        assert.ok(reservation.ok());
        assert.equal((await articleRead(donation, 'ganador_id')).ganador_id, buyer.user.id);
        await profile(sellerPage);
        await memberNav(sellerPage, 'Donaciones');
        const reserved = await listing(sellerPage, donation);
        await button(reserved, /Gestionar|Ver solicitudes/).click();
        const [update] = await Promise.all([
          sellerPage.waitForResponse(response => new URL(response.url()).pathname === '/rest/v1/articulos' &&
            response.request().method() === 'PATCH' && response.request().postDataJSON()?.status === 'entregado'),
          button(sellerPage, /Marcar entregado|Entregado \(cerrar\)/).click(),
        ]);
        assert.ok(update.ok());
        const delivered = await articleRead(donation, 'status,delivered_at');
        assert.equal(delivered.status, 'entregado');
        assert.ok(delivered.delivered_at);
        const ledger = checked(await svc.from('cupos_historial').select('cantidad').eq('referencia_id', donation.id)
          .eq('concepto', 'bonificacion_donacion'));
        assert.equal(ledger.length, 1);
        assert.ok(ledger[0].cantidad > 0);
        return { bonus: ledger[0].cantidad };
      });
      const reportStates = [shopping];
      await scenario(width, reportStates, 'reporte', async () => {
        const panel = await detail(buyerPage, stock, token);
        await button(panel, 'Reportar').click();
        await buyerPage.getByLabel('Motivo', { exact: true }).selectOption('Otro');
        await buyerPage.getByPlaceholder(/Cuéntanos brevemente/).fill('Reporte ficticio de moderación local.');
        await rpc(buyerPage, 'submit_article_report', () => button(buyerPage, 'ENVIAR REPORTE').click());
        const submitted = checked(await svc.from('reports').select('id').eq('articulo_id', stock.id).single());
        const moderator = await actor('staff', width);
        await svc.from('staff_accounts').insert({ user_id: moderator.user.id, role: 'master', active: true }).then(checked);
        staff = await contextFor(width);
        reportStates.push(staff);
        const staffPage = staff.page;
        await staffPage.goto(app + '/gestion/direccion');
        await staffPage.getByLabel('Correo o usuario').fill(moderator.email);
        await staffPage.getByLabel('Contraseña', { exact: true }).fill(moderator.password);
        await button(staffPage, 'Ingresar').click();
        await button(staffPage, 'Configurar autenticador').click();
        await staffPage.getByText('Clave de configuración manual', { exact: true }).click();
        const secret = await staffPage.locator('.staff-auth-secret').innerText();
        await staffPage.getByLabel('Código del autenticador').fill(totp(secret.trim()));
        await button(staffPage, 'Verificar').click();
        await staffPage.getByText('Espacio de gestión', { exact: true }).waitFor();
        if (width < 768) await button(staffPage, 'Abrir menú').click();
        await staffPage.locator('.staff-nav button').filter({ hasText: 'Reportes' }).click();
        await staffPage.getByRole('textbox', { name: 'Buscar en el panel' }).fill(stock.title);
        const row = staffPage.locator('tbody tr').filter({ hasText: stock.title });
        await row.waitFor();
        await button(row, 'En revisión').click();
        const modal = staffPage.getByRole('dialog').filter({ hasText: 'Poner en revisión' });
        await modal.locator('textarea').fill('Validación ficticia del recorrido de moderación.');
        await rpc(staffPage, 'staff_action', () => button(modal, 'Confirmar').click());
        await modal.waitFor({ state: 'hidden' });
        assert.equal(checked(await svc.from('reports').select('status').eq('id', submitted.id).single()).status, 'reviewing');
        assert.equal((await articleRead(stock, 'status')).status, 'en_revision');
        return { moderated: true };
      });
      await scenario(width, [selling], 'cuenta', async () => {
        await profile(sellerPage);
        await listing(sellerPage, stock);
        await memberNav(sellerPage, 'Cerrar sesión');
        await button(sellerPage, 'Ingresar').waitFor();
        await login(sellerPage, buyer);
        await profile(sellerPage);
        assert.equal(await sellerPage.locator(`[data-profile-article-id="${stock.id}"]`).count(), 0);
        await memberNav(sellerPage, 'Datos personales');
        const email = sellerPage.getByLabel('Correo (no editable)', { exact: true });
        await email.waitFor();
        assert.equal(await email.inputValue(), buyer.email);
        return { privateSellerListingHidden: true };
      });
      await scenario(width, [selling], 'tope', async () => {
        await sellerPage.goto(app);
        if (!(await button(sellerPage, 'Ingresar').isVisible())) {
          await profile(sellerPage);
          await memberNav(sellerPage, 'Cerrar sesión');
          await button(sellerPage, 'Ingresar').waitFor();
        }
        await login(sellerPage, { email: 'vendedor@example.com', password: '123456' });
        await button(sellerPage, 'Publica gratis').click();
        const dialog = sellerPage.getByRole('dialog', { name: 'Publicar artículo' });
        await dialog.getByText(/Alcanzaste el límite de 2 donaciones activas/).waitFor();
        assert.ok(await button(dialog, /^Donación/).isDisabled());
        assert.equal(await dialog.locator('input[type=file]').count(), 0);
        return { blockedBeforePhoto: true };
      });
    } finally {
      for (const [label, state] of [['seller', selling], ['buyer', shopping], ['staff', staff]]) {
        if (!state) continue;
        await state.context.tracing.stop(state.failed ? { path: join(evidence, `${width}-${label}.zip`) } : undefined);
        await state.context.close();
      }
    }
  }
} finally {
  await browser.close();
}
