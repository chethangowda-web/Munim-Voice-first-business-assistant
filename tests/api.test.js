import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createApp } from '../src/server/app.js';

function startTestServer() {
  const { app } = createApp();
  return new Promise((resolve) => {
    const server = http.createServer(app);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

test('API full lifecycle: parse -> confirm -> dictionary.csv -> reminder -> 2nd-phone promise -> reset', async () => {
  const { server, baseUrl } = await startTestServer();
  try {
    // 1. Health & initial state
    const health = await fetch(`${baseUrl}/api/health`).then((r) => r.json());
    assert.equal(health.ok, true);

    const state0 = await fetch(`${baseUrl}/api/state`).then((r) => r.json());
    assert.equal(state0.metrics.typedChars, 0);

    // 2. Parse sale with self-correction
    const parsed = await fetch(`${baseUrl}/api/dictate/parse`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        transcript: 'Raju ko 2 kilo cheeni, 90... nahi, 95 rupaye, 50 cash, baaki udhaar.',
        typedChars: 0,
      }),
    }).then((r) => r.json());

    assert.equal(parsed.intent, 'sale');
    assert.equal(parsed.valid, true);
    assert.equal(parsed.normalized.total, 95);
    assert.equal(parsed.normalized.credit, 45);

    // 3. Confirm sale
    const confirmed = await fetch(`${baseUrl}/api/dictate/confirm`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ intent: 'sale', payload: parsed.normalized }),
    }).then((r) => r.json());

    assert.equal(confirmed.ok, true);
    // Raju started at 260 + 45 = 305
    assert.equal(confirmed.result.customer.balance, 305);

    // 4. Export Flow Dictionary CSV
    const csvRes = await fetch(`${baseUrl}/api/dictionary.csv`);
    assert.equal(csvRes.status, 200);
    const csvText = await csvRes.text();
    assert.match(csvText, /term,replacement,category/);

    // 5. Create reminder link for Raju
    const remRes = await fetch(`${baseUrl}/api/dictate/parse`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ transcript: 'Raju ko reminder bhej do' }),
    }).then((r) => r.json());

    assert.equal(remRes.intent, 'reminder');
    assert.equal(remRes.valid, true);
    const token = remRes.reminder.promise.token;
    assert.ok(token);

    // 6. Customer opens 2nd-phone promise endpoint & speaks promise
    const promiseInfo = await fetch(`${baseUrl}/api/promise/${token}`).then((r) => r.json());
    assert.equal(promiseInfo.customer.name, 'Raju');

    const promiseSave = await fetch(`${baseUrl}/api/promise/${token}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ transcript: 'Sunday ko 300 de dunga', confirm: true }),
    }).then((r) => r.json());

    assert.equal(promiseSave.ok, true);
    assert.equal(promiseSave.promise.amount, 300);
    assert.equal(promiseSave.promise.status, 'promised');

    // 7. Demo reset restores clean state
    const resetRes = await fetch(`${baseUrl}/api/demo/reset`, { method: 'POST' }).then((r) => r.json());
    assert.equal(resetRes.ok, true);
    assert.equal(resetRes.state.customers.find((c) => c.name === 'Raju').balance, 260);
  } finally {
    server.close();
  }
});
