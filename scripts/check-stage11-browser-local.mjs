import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import { localStatus } from './seed-applicants-local.mjs';

const status = localStatus();
const app = 'http://127.0.0.1:5174';
const api = 'http://127.0.0.1:54321';
const mail = 'http://127.0.0.1:54324';
assert.equal(status.API_URL, api);
const checked = ({ data, error }) => { assert.ifError(error); return data; };
const admin = createClient(api, status.SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false },
  global: { fetch: (url, init) => {
    assert.equal(new URL(url).origin, api);
    return fetch(url, { ...init, redirect: 'error' });
  } } });
const { chromium } = createRequire(import.meta.url)(process.env.STAGE11_PLAYWRIGHT || 'playwright');
const browser = await chromium.launch({ args: ['--no-proxy-server', '--disable-background-networking',
  '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'] });
const dir = await mkdtemp(join(tmpdir(), 'mercaremate-stage11-ui-'));
console.log(JSON.stringify({ artifacts: dir }));
const fixture = 'mibatute';
const password = '123456';
const sellerEmail = 'vendedor@example.com';
const buyerEmail = 'comprador@example.com';
const listed = checked(await admin.auth.admin.listUsers({ perPage: 1000 })).users;
const seller = listed.find(user => user.email === sellerEmail && user.app_metadata?.local_fixture === fixture);
const buyer = listed.find(user => user.email === buyerEmail && user.app_metadata?.local_fixture === fixture);
assert.ok(seller && buyer);
const photo = fileURLToPath(new URL('../public/demo-furniture-sponsor.jpg', import.meta.url));
const description = 'Fotografía y descripción ficticias para comprobar el flujo completo de Mercaremate.';
const output = value => console.log(JSON.stringify(value));
const run = Date.now();
const cases = [[1440, 900], [390, 844]].filter(([width]) => !process.env.STAGE11_WIDTH || Number(process.env.STAGE11_WIDTH) === width);
assert.ok(cases.length);
const contextFor = async (width, height) => {
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: width < 500,
    isMobile: width < 500, reducedMotion: 'reduce', serviceWorkers: 'block' });
  await context.route('**/*', route => [app, api, mail].includes(new URL(route.request().url()).origin)
    ? route.continue() : route.abort());
  await context.routeWebSocket('**/*', ws => new URL(ws.url()).host === '127.0.0.1:54321' ? ws.connectToServer() : ws.close());
  await context.tracing.start({ screenshots: true, snapshots: true });
  const page = await context.newPage();
  const state = { context, page, width, failed: false, dialogs: [], clicks: 0 };
  await page.exposeBinding('recordStage11Click', () => { state.clicks++; });
  await page.addInitScript(() => {
    document.addEventListener('click', () => { void window.recordStage11Click(); }, true);
  });
  page.setDefaultTimeout(8500);
  return state;
};
const button = (page, name) => page.getByRole('button', { name, exact: true }).filter({ visible: true }).first();
const capture = async (state, name, action) => {
  const pages = Array.isArray(state) ? state : [state];
  const width = pages[0].width;
  const started = performance.now();
  const counts = pages.map(item => item.clicks);
  try {
    const details = await action();
    const ends = pages.map(item => item.clicks);
    output({ width, name, ok: true, ms: Math.round(performance.now() - started),
      clicks: ends.reduce((total, end, i) => total + Math.max(0, end - counts[i]), 0), details });
    return true;
  } catch (error) {
    const message = String(error).split('\n').slice(0, 7).join(' ').slice(0, 550);
    output({ width, name, ok: false, ms: Math.round(performance.now() - started), message,
      dialogs: pages.flatMap(item => item.dialogs.slice(-3)) });
    await Promise.allSettled(pages.map((item, index) => {
      item.failed = true;
      return item.page.screenshot({ path: join(dir, `${width}-${name}-${index}.png`), fullPage: true, timeout: 5000 });
    }));
    return false;
  }
};
const close = async (state, key) => {
  await state.context.tracing.stop(state.failed ? { path: join(dir, `${state.width}-${key}.zip`) } : undefined);
  await state.context.close();
};
const openLogin = async page => {
  await button(page, 'Ingresar').click();
  return page.getByRole('dialog', { name: 'Ingresar' });
};
const login = async (state, email, pass = password) => {
  const page = state.page;
  await page.goto(app);
  const dialog = await openLogin(page);
  await dialog.getByPlaceholder('Correo electrónico').fill(email);
  await dialog.getByPlaceholder(/Contraseña/).fill(pass);
  await button(dialog, 'Entrar').click();
  await button(page, 'Notificaciones').waitFor();
};
const search = async (page, text) => {
  const box = page.getByRole('textbox', { name: 'Buscar', exact: true }).filter({ visible: true }).first();
  await box.fill(text);
  await box.press('Enter');
  const heading = page.getByRole('heading', { name: text, exact: true, level: 3 }).first();
  await heading.waitFor();
  return heading;
};
const measureRecovery = async state => {
  const email = 'cliente4@example.com';
  assert.ok(listed.some(user => user.email === email && user.app_metadata?.local_fixture === fixture));
  const { page } = state;
  const messages = async () => {
    const response = await fetch(mail + '/api/v1/messages', { redirect: 'error' });
    assert.ok(response.ok);
    return (await response.json()).messages;
  };
  const before = new Set((await messages()).map(message => message.ID));
  await page.goto(app);
  const dialog = await openLogin(page);
  await button(dialog, '¿Olvidaste tu contraseña?').click();
  await page.getByPlaceholder('Correo electrónico').fill(email);
  await button(page, 'Enviar enlace').click();
  await page.getByText('Solicitud recibida', { exact: true }).waitFor();
  let matches = [];
  for (let attempt = 0; attempt < 20 && !matches.length; attempt++) {
    matches = (await messages()).filter(message => !before.has(message.ID) &&
      message.To.some(recipient => recipient.Address === email));
    if (!matches.length) await new Promise(resolve => setTimeout(resolve, 200));
  }
  assert.equal(matches.length, 1);
  const mailResponse = await fetch(mail + '/api/v1/message/' + encodeURIComponent(matches[0].ID), { redirect: 'error' });
  assert.ok(mailResponse.ok);
  const message = await mailResponse.json();
  assert.match(message.Subject, /recupera/i);
  assert.match(message.HTML + message.Text, /type(?:=|%3D)recovery/);
  const link = (message.HTML || '').match(/href="(http:\/\/[^"]+\/auth\/v1\/verify[^"]+)"/)?.[1]?.replaceAll('&amp;', '&');
  assert.equal(new URL(link).origin, api);
  await page.goto(link);
  await page.getByText(/nueva contraseña/i).first().waitFor();
  const redirect = new URL(page.url()).pathname;
  let resetComplete = false;
  if (process.argv.includes('--extra')) {
    const account = listed.find(user => user.email === email && user.app_metadata?.local_fixture === fixture);
    const replacement = 'LocalStage11-' + run + '!';
    try {
      await page.getByPlaceholder('Nueva contraseña', { exact: true }).fill(replacement);
      await page.getByPlaceholder('Confirmar nueva contraseña', { exact: true }).fill(replacement);
      await button(page, 'Guardar contraseña').click();
      await page.getByText(/Contraseña actualizada/).waitFor();
      await login(state, email, replacement);
      resetComplete = true;
    } finally {
      checked(await admin.auth.admin.updateUserById(account.id, { password }));
    }
  }
  return { mails: matches.length, subject: message.Subject, redirect, resetComplete };
};
const publish = async (state, title, mode) => {
  const { page } = state;
  await button(page, 'Publica gratis').click();
  const dialog = page.getByRole('dialog', { name: 'Publicar artículo' });
  const step = () => button(dialog, 'Continuar').click();
  await dialog.getByRole('button', { name: mode === 'venta' ? /^Venta/ : /^Donación/ }).click();
  await step();
  await dialog.getByLabel('Agregar fotos del artículo').setInputFiles(photo);
  await button(page, 'Usar recorte').click();
  await dialog.getByAltText(/Foto 1/).waitFor();
  await step();
  await dialog.getByLabel('¿Qué quieres publicar?').fill(title);
  await dialog.getByLabel('Categoría', { exact: true }).selectOption('Hogar, muebles y decoración');
  await dialog.getByPlaceholder('Describe el artículo, estado, detalles...').fill(description);
  if (mode === 'venta') await dialog.getByPlaceholder('Ej: 20000').fill('32000');
  await step();
  await dialog.getByLabel('Localidad', { exact: true }).selectOption({ label: 'Chapinero' });
  await dialog.getByPlaceholder('Ej.: cerca al centro comercial Hayuelos').fill('Cerca del parque principal');
  await step();
  await button(dialog, 'Agregar pregunta').click();
  let group = dialog.getByRole('group', { name: 'Pregunta 1', exact: true });
  await group.locator('select').selectOption({ index: 2 });
  await group.locator('textarea').fill('Se encuentra en buen estado y listo para usar.');
  await button(dialog, 'Agregar pregunta').click();
  group = dialog.getByRole('group', { name: 'Pregunta 2', exact: true });
  await group.locator('select').selectOption('custom');
  await group.locator('input').fill('¿Se puede recoger por la tarde?');
  await group.locator('textarea').fill('Sí, se puede coordinar por el chat.');
  await step();
  const credit = dialog.getByRole('checkbox').filter({ visible: true }).first();
  if (await credit.count()) await credit.check();
  if (mode === 'venta') await dialog.getByRole('button', { name: /^Destacar por/ }).click();
  const submit = dialog.getByRole('button', { name: /^Publicar (gratis|con|y destacar)/ });
  if (!(await submit.isEnabled())) {
    throw new Error('Confirmación deshabilitada. ' + (await dialog.locator('.publish-cost-summary').innerText()) + ' ' +
      (await dialog.getByText(/Alcanzaste el límite de donaciones/).allTextContents()).join(' '));
  }
  const [response] = await Promise.all([
    page.waitForResponse(result => result.request().method() === 'POST' && new URL(result.url()).pathname.endsWith('/rpc/publish_article_with_credit')),
    submit.click(),
  ]);
  assert.ok(response.ok(), 'Publicación RPC HTTP ' + response.status());
  const result = await response.json();
  assert.equal(result.success, true, JSON.stringify(result));
  const saved = checked(await admin.from('articulos').select('faq,imagenes,is_featured')
    .eq('id', result.article.id).eq('owner_id', seller.id).single());
  assert.equal(saved.faq.length, 2, 'La publicación debe guardar ambas preguntas');
  assert.equal(saved.is_featured, mode === 'venta', 'El destacado de la publicación debe quedar aplicado');
  await dialog.waitFor({ state: 'hidden' });
  return { faq: 2, photos: saved.imagenes.length, featured: saved.is_featured };
};

try {
  if (!process.argv.includes('--skip-mail')) {
    const recovery = await contextFor(...cases[0]);
    await capture(recovery, 'correo-recuperacion', () => measureRecovery(recovery));
    await close(recovery, 'correo');
  }
  for (const dimensions of cases) {
    const [width] = dimensions;
    const posting = await contextFor(...dimensions);
    const shopping = await contextFor(...dimensions);
    for (const state of [posting, shopping]) state.page.on('dialog', dialog => {
      state.dialogs.push(dialog.message());
      void dialog.accept();
    });
    const balance = checked(await admin.from('cupos').select('saldo,updated_at').eq('usuario_id', seller.id).single());
    const titles = [`Etapa once local venta ${run + width}`, `Etapa once local donación ${run + width}`];
    try {
      const sellerReady = await capture(posting, 'sesion-vendedor', () => login(posting, sellerEmail));
      const buyerReady = await capture(shopping, 'sesion-comprador', () => login(shopping, buyerEmail));
      if (!sellerReady || !buyerReady) continue;
      const sold = await capture(posting, 'publicacion-destacado-faq', () => publish(posting, titles[0], 'venta'));
      if (!sold) await posting.page.goto(app);
      if (!process.argv.includes('--extra')) {
        await capture(posting, 'publicacion-donacion', () => publish(posting, titles[1], 'donacion'));
      } else if (sold) {
        await capture(posting, 'editar-y-retirar-faq', async () => {
          const target = posting.page;
          await button(target, 'Ver perfil').or(button(target, 'Perfil')).first().click();
          const listing = target.locator('[data-profile-article-id]').filter({ hasText: titles[0] });
          await listing.waitFor();
          const expand = listing.locator('.profile-publication-toggle[aria-expanded="false"]');
          if (await expand.isVisible()) await expand.click();
          if (!(await button(listing, 'Editar').isVisible())) await listing.getByLabel('Más acciones de ' + titles[0]).click();
          await button(listing, 'Editar').click();
          const editor = target.getByRole('dialog', { name: 'Editar publicación' });
          const first = editor.getByRole('group', { name: 'Pregunta 1', exact: true });
          if (!(await first.locator('textarea').isVisible())) await first.locator('button[aria-controls]').click();
          await first.locator('textarea').fill('Actualizado: se encuentra listo para usar.');
          await button(editor, 'Eliminar pregunta 2').click();
          await button(editor, 'Guardar Cambios').click();
          await editor.waitFor({ state: 'hidden' });
          const saved = checked(await admin.from('articulos').select('faq').eq('owner_id', seller.id).eq('title', titles[0]).single());
          assert.equal(saved.faq.length, 1);
          assert.match(saved.faq[0].answer, /^Actualizado:/);
        });
      }
      const page = shopping.page;
      const title = sold ? titles[0] : 'Huevos de Carton';
      await capture(shopping, 'buscar-filtros-favorito-faq', async () => {
        const heading = await search(page, title);
        const filter = button(page, 'Categorías');
        if (await filter.isVisible()) await filter.click();
        const category = page.locator('#category-filters button[aria-pressed="false"]').first();
        await category.click();
        await page.locator('#category-filters').getByRole('button', { name: 'Todo', exact: true }).click();
        await heading.waitFor();
        const heart = button(page, 'Guardar en favoritos: ' + title);
        if (await heart.count()) {
          await heart.click();
          await button(page, 'Quitar de favoritos: ' + title).waitFor();
          await button(page, 'Quitar de favoritos: ' + title).click();
        }
        await heading.click();
        await page.getByRole('heading', { name: title, exact: true, level: 1 }).waitFor();
        const faq = page.locator('.article-faq summary').first();
        await faq.waitFor();
        await faq.scrollIntoViewIfNeeded();
        await page.waitForLoadState('networkidle');
        const requested = [];
        const listener = request => requested.push(new URL(request.url()).pathname);
        page.on('request', listener);
        try {
          await faq.click();
          assert.equal(await faq.locator('..').evaluate(node => node.open), true);
          assert.deepEqual(requested, [], "Solicitudes coincidentes: " + requested.join(", "));
        } finally { page.off('request', listener); }
      });
      const sent = sold && await capture(shopping, 'solicitud-de-compra', async () => {
        if (!(await button(page, 'Comprar').isVisible())) {
          const heading = await search(page, titles[0]);
          await heading.click();
        }
        await button(page, 'Comprar').click();
        const [response] = await Promise.all([
          page.waitForResponse(result => result.request().method() === 'POST' && new URL(result.url()).pathname.endsWith('/rpc/request_sale_purchase')),
          button(page, 'Confirmar solicitud').click(),
        ]);
        assert.ok(response.ok());
        assert.ok((await response.json()).id);
      });
      if (sent) {
        const sellerPage = posting.page;
        const browseInbox = async target => {
          const profile = button(target, 'Ver perfil').or(button(target, 'Perfil')).first();
          await profile.click();
          await target.locator('.member-nav-link').filter({ hasText: 'Mensajes' }).filter({ visible: true }).first().click();
          return target.locator('.user-conversation-card').filter({ hasText: titles[0] });
        };
        const accepted = await capture(posting, 'aceptar-compra', async () => {
          await sellerPage.goto(app);
          await button(sellerPage, 'Notificaciones').waitFor();
          const row = await browseInbox(sellerPage);
          await button(row, 'Aceptar').click();
          const [response] = await Promise.all([
            sellerPage.waitForResponse(result => result.request().method() === 'POST' &&
              new URL(result.url()).pathname.endsWith('/rpc/resolve_purchase_request')),
            button(sellerPage, 'Aceptar y conversar').click(),
          ]);
          assert.equal((await response.json()).accepted, true);
          await sellerPage.getByRole('textbox', { name: 'Mensaje' }).waitFor();
        });
        if (accepted) await capture([posting, shopping], 'chat-y-entrega', async () => {
          await page.goto(app);
          const row = await browseInbox(page);
          await row.locator('.user-conversation-main').click();
          const send = async (from, to, value) => {
            await from.getByRole('textbox', { name: 'Mensaje' }).fill(value);
            await button(from, 'Enviar').click();
            await to.getByText(value, { exact: true }).waitFor();
          };
          await send(page, sellerPage, 'Hola, podemos coordinar la entrega por el chat.');
          await send(sellerPage, page, 'Claro, podemos vernos mañana en el parque.');
          await button(sellerPage, 'Confirmar venta').click();
          await sellerPage.getByText(/Transacción cerrada|Conversación finalizada/).first().waitFor();
          if (process.argv.includes('--extra')) {
            await sellerPage.locator('summary').filter({ hasText: 'Reserva y venta' }).click();
            await sellerPage.getByLabel('Calificar venta').selectOption('5');
            await sellerPage.getByText('Calificación registrada.', { exact: true }).waitFor();
          }
        });
      }
    } finally {
      let ledgerDelta = 0;
      const ids = [];
      for (const title of titles) {
        const article = checked(await admin.from('articulos').select('id').eq('owner_id', seller.id)
          .eq('title', title).eq('description', description).maybeSingle());
        if (!article) continue;
        ids.push(article.id);
        const files = checked(await admin.from('articulo_imagenes').select('path').eq('articulo_id', article.id));
        const sql = await readFile(new URL('./cleanup-stage11-local.sql', import.meta.url));
        execFileSync('docker', ['exec','-i','supabase_db_mibatute','psql','-U','postgres','-d','postgres',
          '-X','-v','ON_ERROR_STOP=1','-v','fixture_id='+article.id], { input: sql });
        if (files.length) checked(await admin.storage.from('local-images').remove(files.map(file => file.path)));
        const ledger = checked(await admin.from('cupos_historial').select('cantidad')
          .eq('usuario_id', seller.id).eq('referencia_id', article.id));
        ledgerDelta += ledger.reduce((sum, entry) => sum + entry.cantidad, 0);
      }
      const current = checked(await admin.from('cupos').select('saldo').eq('usuario_id', seller.id).single());
      assert.equal(current.saldo, balance.saldo + ledgerDelta, 'El saldo cambió fuera de la prueba');
      if (ledgerDelta) checked(await admin.from('cupos').update(balance)
        .eq('usuario_id', seller.id).eq('saldo', current.saldo).select('saldo').single());
      if (ids.length) checked(await admin.from('cupos_historial').delete().eq('usuario_id', seller.id).in('referencia_id', ids));
      await close(posting, 'vendedor');
      await close(shopping, 'comprador');
    }
  }
} finally {
  await browser.close();
}
