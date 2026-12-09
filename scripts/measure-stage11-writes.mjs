import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createClient } from '@supabase/supabase-js';
import { registrationAcceptance } from '../src/legal/config.js';
import { commitPublication, publicationStatus } from '../src/supabase/publicationCredits.js';
import { localStatus } from './seed-applicants-local.mjs';

const status = localStatus();
const api = 'http://127.0.0.1:54321';
const mail = 'http://127.0.0.1:54324';
assert.equal(status.API_URL, api);
assert.match(status.DB_URL, /^postgres(?:ql)?:\/\/[^@]+@127\.0\.0\.1:54322\//);
const options = { auth: { persistSession: false, autoRefreshToken: false } };
let samples;
const stress = process.argv.includes('--race');
const measuredFetch = async (input, init = {}) => {
  const url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url);
  assert.equal(url.origin, api);
  const headers = new Headers(init.headers);
  headers.set('Accept-Encoding', 'identity');
  const method = init.method || 'GET';
  let uploaded = 0;
  if (init.body) {
    if (typeof init.body === 'string') uploaded = Buffer.byteLength(init.body);
    else if (init.body instanceof FormData) {
      const request = new Request(url, { method, headers, body: init.body });
      for (const [name, value] of request.headers) headers.set(name, value);
      init.body = Buffer.from(await request.arrayBuffer());
      uploaded = init.body.length;
    } else uploaded = init.body.byteLength ?? init.body.size;
  }
  const start = performance.now();
  const response = await fetch(url, { ...init, headers, redirect: 'error' });
  if (samples) {
    const bytes = (await response.clone().arrayBuffer()).byteLength;
    samples.push({ endpoint: url.pathname.replace(/\/local-images\/.+/, '/local-images/[fixture]'),
      method, status: response.status, uploaded, downloaded: bytes, ms: Math.round(performance.now() - start) });
  }
  return response;
};
const client = key => createClient(api, key, { ...options, global: { fetch: measuredFetch } });
const seller = client(status.ANON_KEY);
const buyer = client(status.ANON_KEY);
const signup = client(status.ANON_KEY);
const admin = client(status.SERVICE_ROLE_KEY);
const checked = ({ data, error }) => { assert.ifError(error); return data; };
const token = randomUUID();
const accounts = [];
let article, imagePath, mailId, signupError, sellerId, originalBalance, chatId;
const total = (rows, key) => rows.reduce((sum, row) => sum + (row[key] || 0), 0);
async function measure(step, action) {
  samples = [];
  const start = performance.now();
  try { return await action(); }
  finally {
    console.log(JSON.stringify({ step, ms: Math.round(performance.now() - start),
      requests: samples.length, rest: samples.filter(row => row.endpoint.startsWith('/rest/v1/')).length,
      upload: total(samples, 'uploaded'), download: total(samples, 'downloaded'), samples }));
    samples = undefined;
  }
}
async function fixture(actor, role) {
  const email = role + '@example.com';
  const { user } = checked(await actor.auth.signInWithPassword({ email, password: '123456' }));
  assert.equal(user.email, email);
  assert.equal(user.app_metadata.local_fixture, 'mibatute');
  return user.id;
}

try {
  const email = 'e11-registro-' + token + '@example.com';
  if (!process.argv.includes('--skip-signup')) {
    try {
      await measure('Registrarse', async () => {
        const { user } = checked(await signup.auth.signUp({ email, password: randomUUID(), options: {
          emailRedirectTo: 'http://127.0.0.1:5173/auth/callback',
          data: { nombre: 'Prueba local etapa once', movil: '3000000001', ciudad: 'Bogotá', localidad: 'Chapinero',
            localidad_es: 'Chapinero', legal_acceptance: registrationAcceptance(true, true, true) },
        } }));
        assert.ok(user?.id);
        accounts.push(user.id);
      });
    } catch (error) {
      signupError = error.message;
      console.log(JSON.stringify({ signupError }));
    }
    for (let attempt = 0; !signupError && attempt < 12 && !mailId; attempt++) {
      const response = await fetch(mail + '/api/v1/messages', { redirect: 'error' });
      assert.ok(response.ok);
      const { messages } = await response.json();
      mailId = messages.find(message => message.To.some(recipient => recipient.Address === email))?.ID;
      if (!mailId) await new Promise(done => setTimeout(done, 200));
    }
    console.log(JSON.stringify({ confirmedInMailpit: Boolean(mailId) }));
  }

  sellerId = await fixture(seller, 'vendedor');
  const buyerId = await fixture(buyer, 'comprador');
  originalBalance = checked(await admin.from('cupos').select('saldo,updated_at').eq('usuario_id', sellerId).single());
  const offer = await publicationStatus(seller);
  assert.ok(offer.balance >= (offer.publication_cost ?? 1) + (offer.feature_cost ?? 1));
  const price = 50000;
  await measure('Publicar producto', async () => {
    const eligibility = checked(await seller.rpc('my_seller_registration_status'));
    assert.ok(!eligibility.enabled || eligibility.ready);
    imagePath = 'mibatute/articulos/' + sellerId + '/stage11-' + token + '.jpg';
    const bucket = seller.storage.from('local-images');
    const image = await readFile(new URL('../public/demo-furniture-sponsor.jpg', import.meta.url));
    checked(await bucket.upload(imagePath, new Blob([image], { type: 'image/jpeg' }), { contentType: 'image/jpeg' }));
    const { data: { publicUrl } } = bucket.getPublicUrl(imagePath);
    assert.equal(new URL(publicUrl).origin, api);
    const args = { requestId: token, useCredit: Boolean(offer.requiresCredit), maxCost: offer.publication_cost ?? 1, article: {
      owner_id: sellerId, owner_name: 'Vendedor ficticio', title: 'Control de Xbox medición local',
      mode: 'venta', price, description: 'Control físico para una medición local.', city: 'Bogotá', locality: 'Chapinero',
      location_reference: 'Cerca al parque principal', imagenes: [publicUrl], estado_producto: 8,
      category: 'Videojuegos y consolas', subcategory: 'Controles y periféricos de consolas', inventory_added: 1,
    } };
    const attempts = await Promise.all(Array.from({ length: stress ? 6 : 1 }, () => commitPublication(seller, args)));
    assert.ok(attempts.every(result => result.success && result.article.id === token), JSON.stringify(attempts));
    assert.equal(attempts.filter(result => !result.alreadyExists).length, 1);
    article = attempts[0].article;
    checked(await seller.from('articulo_imagenes').select('position').eq('articulo_id', article.id)
      .order('position', { ascending: false }).limit(1));
    checked(await seller.from('articulo_imagenes').insert({ articulo_id: article.id, owner_id: sellerId,
      url: publicUrl, path: imagePath, position: 0 }).select('id,url,position'));
  });
  await measure('Destacar publicación', async () => {
    const quote = await publicationStatus(seller);
    const args = { p_article: article.id, p_max_cost: quote.feature_cost ?? 1,
      p_expected_expiry: new Date(article.publication_expires_at || Date.parse(article.created_at) + 60 * 86400000).toISOString() };
    const results = await Promise.all(Array.from({ length: stress ? 6 : 1 }, async () =>
      checked(await seller.rpc('confirm_article_feature', args))));
    assert.ok(results.every(result => result.article.is_featured));
  });
  chatId = await measure('Enviar solicitud de compra', async () => {
    const args = { p_article: article.id, p_quantity: 1, p_price: price };
    const results = await Promise.all(Array.from({ length: stress ? 6 : 1 }, async () =>
      checked(await buyer.rpc('request_sale_purchase', args))));
    assert.ok(results[0].id);
    assert.equal(new Set(results.map(result => result.id)).size, 1);
    assert.equal(results.filter(result => !result.alreadyPending).length, 1);
    return results[0].id;
  });
  const pending = checked(await seller.from('chats').select('purchase_request').eq('id', chatId).single());
  const accept = async () => {
    const args = { p_chat: chatId, p_action: 'accept', p_request: pending.purchase_request.id,
      p_price: price, p_quantity: 1, p_available: 1 };
    const accepted = await Promise.all(Array.from({ length: stress ? 6 : 1 }, async () =>
      checked(await seller.rpc('resolve_purchase_request', args))));
    assert.ok(accepted.every(result => result.accepted));
  };
  if (stress) {
    await measure('Aceptar solicitud concurrente', accept);
    const current = checked(await admin.from('articulos').select('inventory_available,inventory_reserved').eq('id',token).single());
    assert.deepEqual(current, { inventory_available: 0, inventory_reserved: 1 });
    const ledger = checked(await admin.from('cupos_historial').select('concepto,cantidad').eq('usuario_id', sellerId).eq('referencia_id', token));
    assert.equal(ledger.filter(entry => entry.concepto === 'destacado').length, 1);
    assert.ok(ledger.filter(entry => entry.concepto === 'publicacion_venta').length <= 1);
    console.log(JSON.stringify({ concurrentPerOperation: 6, inventoryReserved: current.inventory_reserved, ledger }));
  } else await accept();
  await measure('Conversación activa', async () => {
    for (const [actor, senderId, other] of [[buyer, buyerId, seller], [seller, sellerId, buyer]]) {
      const body = 'Mensaje de prueba ' + senderId;
      const message = checked(await actor.from('chat_messages').insert({ chat_id: chatId, sender_id: senderId, body })
        .select('id').single());
      const received = checked(await other.from('chat_messages').select('body').eq('id', message.id).single());
      assert.equal(received.body, body);
    }
  });
} finally {
  const failures = [];
  async function cleanup(action) { try { checked(await action()); } catch (error) { failures.push(error.message); } }
  if (sellerId && originalBalance) {
    await cleanup(async () => {
      const ledger = checked(await admin.from('cupos_historial').select('cantidad').eq('usuario_id', sellerId).eq('referencia_id', token));
      const delta = total(ledger, 'cantidad');
      if (delta) {
        const current = checked(await admin.from('cupos').select('saldo').eq('usuario_id', sellerId).single());
        assert.equal(current.saldo, originalBalance.saldo + delta, 'El saldo ficticio cambió durante la prueba');
        const reverted = checked(await admin.from('cupos').update(originalBalance).eq('usuario_id', sellerId)
          .eq('saldo', current.saldo).select('saldo').single());
        assert.equal(reverted.saldo, originalBalance.saldo);
        checked(await admin.from('cupos_historial').delete().eq('usuario_id', sellerId).eq('referencia_id', token));
      }
      return { error: null };
    });
  }
  if (sellerId) await cleanup(async () => {
    const sql = await readFile(new URL('./cleanup-stage11-local.sql', import.meta.url));
    execFileSync('docker', ['exec', '-i', 'supabase_db_mibatute', 'psql', '-U', 'postgres', '-d', 'postgres',
      '-X', '-v', 'ON_ERROR_STOP=1', '-v', 'fixture_id=' + token], { input: sql });
    return { error: null };
  });
  if (imagePath) await cleanup(() => admin.storage.from('local-images').remove([imagePath]));
  for (const id of accounts.reverse()) await cleanup(() => admin.auth.admin.deleteUser(id));
  if (mailId) {
    const response = await fetch(mail + '/api/v1/message/' + encodeURIComponent(mailId), { method: 'DELETE', redirect: 'error' });
    if (!response.ok) failures.push('Mailpit HTTP ' + response.status);
  }
  console.log(JSON.stringify({ cleanupFailures: failures }));
  assert.deepEqual(failures, []);
}
