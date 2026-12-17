import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { sendReviewedAdvertising } from '../src/sponsors/advertisingSubmission.js';

function fixture() {
  const file = {}, id = 'aaaaaaaa-aaaa-aaaa-aaaa-000000000001';
  const review = { userId: 'owner', file, data: { title: 'Anuncio revisado' } };
  const attempt = { id, userId: 'owner', file, image: null };
  const calls = [];
  return { review, attempt, calls, currentUserId: () => 'owner', upload: async args => { calls.push(['upload', args]); return { success: true, url: 'https://ik.imagekit.io/example/image.webp' }; }, submit: async args => { calls.push(['submit', args]); return id; } };
}

test('sending requires an explicit review and uses its exact snapshot', async () => {
  const f = fixture(); await assert.rejects(sendReviewedAdvertising({ ...f, review: null }), /Revisa/);
  assert.equal(f.calls.length, 0);
  const id = await sendReviewedAdvertising(f);
  assert.equal(id, f.attempt.id); assert.equal(f.attempt.submitted, true); assert.equal(f.attempt.inFlight, false);
  assert.deepEqual(f.calls.map(([kind]) => kind), ['upload', 'submit']);
  assert.strictEqual(f.calls[1][1].p_data, f.review.data);
});

test('network retries keep the same request id and uploaded image', async () => {
  const f = fixture(); let count = 0;
  f.submit = async args => { f.calls.push(['submit', args]); if (++count === 1) throw new Error('network'); return f.attempt.id; };
  await assert.rejects(sendReviewedAdvertising(f), /network/);
  assert.equal(f.attempt.submitted, undefined); assert.equal(f.attempt.inFlight, false);
  await sendReviewedAdvertising(f);
  assert.equal(f.calls.filter(([kind]) => kind === 'upload').length, 1);
  assert.equal(new Set(f.calls.filter(([kind]) => kind === 'submit').map(([, args]) => args.p_id)).size, 1);
});

test('double confirmation cannot upload or submit concurrently', async () => {
  const f = fixture(); let release;
  f.upload = () => new Promise(resolve => { release = resolve; });
  const first = sendReviewedAdvertising(f);
  await assert.rejects(sendReviewedAdvertising(f), /ya está en curso/);
  release({ success: true, url: 'https://ik.imagekit.io/example/image.webp' });
  await first;
  assert.equal(f.calls.filter(([kind]) => kind === 'submit').length, 1);
});

test('session changes and upload failures prevent the actual submission', async () => {
  const f = fixture(); await assert.rejects(sendReviewedAdvertising({ ...f, currentUserId: () => 'other' }), /Revisa/);
  assert.equal(f.calls.length, 0);
  let uid = 'owner';
  await assert.rejects(sendReviewedAdvertising({ ...f, currentUserId: () => uid, upload: async () => { uid = 'other'; return { success: true, url: 'https://ik.imagekit.io/example/image.webp' }; } }), /sesión cambió/);
  assert.equal(f.calls.length, 0);
  const failure = fixture(); failure.upload = async () => ({ success: false, error: 'No upload' });
  await assert.rejects(sendReviewedAdvertising(failure), /No upload/); assert.equal(failure.calls.length, 0);
});

test('a corrected submission can reuse the image and keeps the folio and review version', async () => {
  const f = fixture();
  const correction = { id: f.attempt.id, reviewedAt: '2026-12-14T15:00:00.123456+00:00', image: 'https://ik.imagekit.io/example/original.webp' };
  Object.assign(f.review, { file: null, correction });
  f.attempt.file = null;
  assert.equal(await sendReviewedAdvertising(f), correction.id);
  assert.deepEqual(f.calls, [['submit', {
    p_id: correction.id, p_data: f.review.data, p_image_url: correction.image, p_reviewed_at: correction.reviewedAt,
  }]]);
});

test('missing acknowledgement never reports successful submission', async () => {
  const f = fixture(); f.submit = async () => null;
  await assert.rejects(sendReviewedAdvertising(f), /confirmar el envío/);
  assert.equal(f.attempt.submitted, undefined); assert.equal(f.attempt.inFlight, false);
});

test('form opens a review dialog first; success navigates to a persistent summary rather than resetting the form', async () => {
  const page = await readFile(new URL('../src/pages/AdvertisingPage.jsx', import.meta.url), 'utf8');
  assert.ok(page.includes('onSubmit={beginReview}'));
  const prepare = page.slice(page.indexOf('const beginReview'), page.indexOf('const confirmSubmission'));
  assert.ok(prepare.includes('setReview({ data, file, preview, userId: user.id'));
  assert.ok(prepare.includes('existingImage:editing?.image'));
  assert.ok(prepare.includes("billing_model:'prepaid'"));
  assert.ok(!prepare.includes('uploadArticleImage(')); assert.ok(!prepare.includes("rpc('submit_advertising_request'"));
  const confirm = page.slice(page.indexOf('const confirmSubmission'), page.indexOf('const createAnother'));
  assert.ok(confirm.includes('setSearchParams({ solicitud: result }, { replace: true })'));
  assert.ok(confirm.includes('if (!mounted.current || activeUserId.current !== userId) return;'));
  assert.ok(!confirm.includes('setDraft(initialDraft())'));
  assert.ok(page.includes("rpc('my_advertising_request', { p_id: requestedId })"));
  const modal = await readFile(new URL('../src/components/AdvertisingReviewDialog.jsx', import.meta.url), 'utf8');
  assert.ok(modal.includes('Volver a editar')); assert.ok(modal.includes('Confirmar y enviar'));
});
