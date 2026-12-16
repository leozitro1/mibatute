import assert from 'node:assert/strict';
import { test } from 'node:test';
import { captureReferral, referralFromHash, referralShareLink, storedReferral } from '../src/supabase/referralLink.js';

const token = 'd5e2d3c3-ffcc-4111-8447-8e7001551234';

test('la invitación usa un fragmento y el servidor HTTP recibe la portada canónica', () => {
  const url = new URL(referralShareLink('https://mercaremate.com', token));
  assert.equal(url.origin + url.pathname + url.search, 'https://mercaremate.com/');
  assert.match(url.hash, /^#i=[A-Za-z0-9_-]{22}$/);
  assert.equal(referralFromHash(url.hash), token);
  assert.equal(referralFromHash(`#invitacion=${token}`), token);
  assert.equal(referralFromHash(url.hash + '&extra=1'), null);
});

test('la captura no altera los fragmentos de confirmación Auth ni acepta parámetros extra', () => {
  assert.equal(referralFromHash('#access_token=xyz&type=signup'), null);
  assert.equal(referralFromHash(`#invitacion=${token}&owner=otro`), null);
  assert.equal(referralFromHash('#invitacion=6'), null);
  const calls = [];
  const history = { state: { key: 'router' }, replaceState: (...args) => calls.push(args) };
  captureReferral({ hash: '#type=signup', pathname: '/auth/callback', search: '' }, history);
  assert.equal(calls.length, 0);
  captureReferral({ hash: new URL(referralShareLink('https://mercaremate.com', token)).hash, pathname: '/', search: '?app=1' }, history);
  assert.deepEqual(calls, [[history.state, '', '/?app=1']]);
  assert.equal(storedReferral(), token);
});
