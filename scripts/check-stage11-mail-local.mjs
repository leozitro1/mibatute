import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { deliverNotifications } from '../server/emailNotifications.js';
import { DELIVERY_PREVIEWS } from '../src/email/templates.js';
import { SITE_URL } from '../src/seo/publicSite.js';

const mailpit = 'http://127.0.0.1:54324';
const sample = randomUUID();
const sender = 'stage11@example.test';
const events = DELIVERY_PREVIEWS.filter(item => !['published','credits_purchase'].includes(item.kind))
  .map((item, index) => ({ ...item, id: `${sample}-${index}`, to: `stage11-${index}-${sample}@example.test` }));
const queue = events.map(item => ({ item, state: 'pending' }));
const deliveries = new Map();
const messages = [];
const client = {
  async rpc(name, input) {
    if (name === 'email_claim') {
      const record = queue.find(row => row.state === 'pending');
      if (!record) return { data: null };
      record.state = 'sending';
      return { data: record.item };
    }
    assert.equal(name, 'email_finish');
    const record = queue.find(row => row.item.id === input.p_id);
    assert.equal(record?.state, 'sending');
    assert.equal(input.p_state, 'sent');
    record.state = 'sent';
    return { data: null };
  },
};
const callMailpit = (path, init) => fetch(mailpit + path, { ...init, redirect: 'error', signal: AbortSignal.timeout(5000) });
const resendMock = async (url, init) => {
  assert.equal(url, 'https://api.resend.com/emails');
  assert.equal(init.method, 'POST');
  const key = init.headers['Idempotency-Key'];
  if (deliveries.has(key)) return Response.json({ id: deliveries.get(key) });
  const payload = JSON.parse(init.body);
  const expected = events.find(item => key === 'mibatute-event/' + item.id);
  assert.deepEqual(payload.to, [expected.to]);
  assert.equal(payload.from, sender);
  assert.equal(payload.subject, 'Mercaremate · ' + expected.title);
  if (expected.detail) assert.ok(payload.text.includes(expected.detail));
  assert.ok(payload.text.includes(new URL('/', SITE_URL).href));
  const response = await callMailpit('/api/v1/send', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ From: { Email: sender }, To: [{ Email: expected.to }],
      Subject: payload.subject, Text: payload.text, HTML: payload.html,
      ReplyTo: [{ Email: payload.reply_to }], Tags: ['mercaremate-stage11'] }),
  });
  assert.ok(response.ok, 'Mailpit HTTP ' + response.status);
  const body = await response.json();
  const id = body.ID || body.id;
  assert.ok(id);
  deliveries.set(key, id);
  messages.push(id);
  return Response.json({ id });
};
try {
  const options = { client, apiKey: 'mock-local-stage11', from: sender, fetcher: resendMock };
  const first = await deliverNotifications({ ...options, max: events.length });
  const second = await deliverNotifications(options);
  assert.deepEqual(first, { sent: events.length, failed: 0 });
  assert.deepEqual(second, { sent: 0, failed: 0 });
  assert.equal(new Set(messages).size, events.length);
  for (const [index, id] of messages.entries()) {
    const response = await callMailpit('/api/v1/message/' + encodeURIComponent(id));
    assert.ok(response.ok);
    const message = await response.json();
    assert.equal(message.To[0].Address, events[index].to);
    assert.equal(message.Subject, 'Mercaremate · ' + events[index].title);
    if (events[index].detail) assert.ok(message.Text.includes(events[index].detail));
    assert.ok(message.HTML.includes(new URL('/', SITE_URL).href + '?aviso='));
  }
  console.log(JSON.stringify({ captured: messages.length, duplicateOnSecondDispatch: second.sent,
    subjects: events.map(item => item.title), provider: 'Resend simulado → Mailpit local' }));
} finally {
  if (messages.length) {
    const response = await callMailpit('/api/v1/messages', {
      method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ IDs: messages }),
    });
    assert.ok(response.ok, 'No se pudieron retirar los mensajes ficticios de Mailpit');
  }
}
