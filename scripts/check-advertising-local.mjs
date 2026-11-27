import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { advertisingRequestData } from '../src/sponsors/advertisingRequests.js';
import { reserveImageUpload } from '../src/imagekit/uploadQuota.js';

const env = { ...process.env, PATH: `/Applications/Docker.app/Contents/Resources/bin:${process.env.PATH}` };
const status = JSON.parse(execFileSync('npx', ['--yes', 'supabase@2.119.0', 'status', '-o', 'json'], { env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }));
assert.equal(new URL(status.API_URL).hostname, '127.0.0.1', 'Solo Supabase local.');
const options = { auth: { persistSession: false, autoRefreshToken: false } };
const seller = createClient(status.API_URL, status.ANON_KEY, options), buyer = createClient(status.API_URL, status.ANON_KEY, options);
const admin = createClient(status.API_URL, status.SERVICE_ROLE_KEY, options);
const checked = ({ data, error }) => { assert.ifError(error); return data; };
const id = randomUUID();
let path;
try {
  const owner = checked(await seller.auth.signInWithPassword({ email: 'vendedor@example.com', password: '123456' })).user;
  checked(await buyer.auth.signInWithPassword({ email: 'comprador@example.com', password: '123456' }));
  await reserveImageUpload(seller, 'articulos');
  path = `mibatute/articulos/${owner.id}/${id}-publicidad-prueba.jpg`;
  const bucket = seller.storage.from('local-images');
  checked(await bucket.upload(path, await readFile(new URL('../public/demo-furniture-sponsor.jpg', import.meta.url)), { contentType: 'image/jpeg' }));
  const image = bucket.getPublicUrl(path).data.publicUrl;
  const data = advertisingRequestData({ placement: 'listing', brand: 'Taller temporal local', title: 'Solicitud temporal de publicidad', description: 'Verificación local sin activar campañas ni cobros.', link: 'https://www.google.com/', city: 'Bogotá', locality: 'Chapinero', category: 'Hogar & Muebles', price: 80000, consent: true,
    starts_on: new Date().toISOString().slice(0, 10), ends_on: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10) });
  const args = { p_id: id, p_data: data, p_image_url: image };
  assert.equal(checked(await seller.rpc('submit_advertising_request', args)), id);
  assert.equal(checked(await seller.rpc('submit_advertising_request', args)), id);
  const own = checked(await seller.rpc('my_advertising_requests', { p_page: 1 })).rows.find(row => row.id === id);
  assert.equal(own.status, 'pending');
  const summary = checked(await seller.rpc('my_advertising_request', { p_id: id }));
  assert.equal(summary.id, id); assert.equal(summary.data.title, data.title); assert.equal(summary.image_url, image);
  assert.equal(checked(await buyer.rpc('my_advertising_request', { p_id: id })), null);
  const others = checked(await buyer.rpc('my_advertising_requests', { p_page: 1 })).rows;
  assert.equal(others.some(row => row.id === id), false);
  assert.ok((await seller.from('advertising_requests').update({ status: 'approved' }).eq('id', id)).error);
  assert.ok((await seller.rpc('staff_review_advertising_request', { p_id: id, p_decision: 'approved', p_reason: '' })).error);
  assert.ok((await seller.rpc('staff_advertising_requests', { p_search: '', p_page: 1, p_status: 'pending' })).error);
  assert.equal((await fetch(image)).status, 200);
  console.log('Correcto: imagen local, envío privado, reintento sin duplicados y bloqueo de aprobación por el anunciante.');
} finally {
  checked(await admin.from('advertising_requests').delete().eq('id', id));
  if (path) checked(await admin.storage.from('local-images').remove([path]));
  await seller.auth.signOut({ scope: 'local' }); await buyer.auth.signOut({ scope: 'local' });
}
