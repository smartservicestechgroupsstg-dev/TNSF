import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { handleStore } from '../store/server.js';

const origin = 'https://tnsf.pages.dev';
const config = { prices: { '2393': { price: 50 }, thulir: { price: 300, months: 12 } }, revision: 0, shipping: 25 };
const delivery = { name: 'Test Reader', address: 'Sample Street', city: 'Coimbatore', state: 'Tamil Nadu', pin: '641001', phone: '9000000000' };
const makeOrder = () => ({
  id: crypto.randomUUID(), cart: [{ id: '2393', qty: 2 }, { id: 'thulir', qty: 1 }],
  mode: 'test', revision: 1, paise: 42500, delivery,
});
const sign = (secret, value) => createHmac('sha256', secret).update(value).digest('hex');

function setup(t) {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('../store/schema.sql', import.meta.url), 'utf8'));
  t.after(() => db.close());
  const env = {
    STORE_MODE: 'test', RAZORPAY_KEY_ID: 'rzp_test_example',
    RAZORPAY_KEY_SECRET: crypto.randomUUID(), RAZORPAY_WEBHOOK_SECRET: crypto.randomUUID(),
    STORE_DB: {
      prepare(sql) {
        const s = db.prepare(sql);
        let values = [];
        return {
          bind(...params) { values = params; return this; },
          run: () => ({ meta: s.run(...values) }),
          first: () => s.get(...values),
          all: () => ({ results: s.all(...values) }),
        };
      },
    },
  };
  const payment = {
    id: 'pay_test', order_id: 'order_test', status: 'captured', captured: true,
    currency: 'INR', amount: 42500, amount_refunded: 0, method: 'upi',
  };
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url === 'https://tnsf-api.sstgtech.workers.dev/api/auth/me') {
      const role = options.headers.authorization.slice(7);
      return Response.json({ user: { _id: role, role, active: true } });
    }
    calls.push(url);
    if (url === 'https://api.razorpay.com/v1/orders') {
      const { amount, currency } = JSON.parse(options.body);
      return Response.json({ id: 'order_test', amount, currency });
    }
    if (url === 'https://api.razorpay.com/v1/payments/pay_test') return Response.json(payment);
    throw new Error('Unexpected fetch');
  });
  async function call(path, data, status = 200, user = 'admin', signature, host = origin) {
    const headers = { 'content-type': 'application/json' };
    if (user) headers.authorization = 'Bearer ' + user;
    if (signature) headers['x-razorpay-signature'] = signature;
    const res = await handleStore(new Request(host + '/api/store/' + path, {
      method: data ? path === 'admin/catalogue' ? 'PUT' : 'POST' : 'GET',
      headers, body: data && JSON.stringify(data),
    }), env);
    const out = await res.json();
    assert.equal(res.status, status, path + ' ' + JSON.stringify(out));
    assert.equal(res.headers.get('cache-control'), 'private, no-store');
    return out;
  }
  return { call, env, calls, payment, db };
}

test('No billing without storage, admin prices, shipping, webhook secret and explicit live configuration', async t => {
  const { call, env, calls } = setup(t);
  assert.equal((await call('catalogue')).mode, 'preview');
  await call('orders', makeOrder(), 503);
  await call('admin/catalogue', { ...config, shipping: null });
  assert.equal((await call('catalogue')).mode, 'preview');
  await call('admin/catalogue', { ...config, revision: 1 });
  assert.equal((await call('catalogue')).mode, 'test');
  env.STORE_MODE = 'live';
  assert.equal((await call('catalogue')).mode, 'preview');
  env.RAZORPAY_KEY_ID = 'rzp_live_example';
  assert.equal((await call('catalogue')).mode, 'preview');
  env.STORE_LIVE_APPROVED = 'yes';
  assert.equal((await call('catalogue')).mode, 'live');
  assert.equal((await call('catalogue', null, 200, null, null, 'https://branch.tnsf.pages.dev')).mode, 'preview');
  delete env.RAZORPAY_WEBHOOK_SECRET;
  await call('orders', makeOrder(), 503);
  delete env.STORE_DB;
  await call('orders', makeOrder(), 503);
  assert.equal((await call('catalogue')).mode, 'preview');
  assert.equal(calls.length, 0);
});

test('Admin and membership restrictions, validated plans and stale edits', async t => {
  const { call } = setup(t);
  await call('admin/catalogue', config, 403, 'editor');
  await call('admin/orders', null, 403, 'student');
  await call('orders', makeOrder(), 401, null);
  await call('admin/catalogue', { ...config, prices: { thulir: { price: 3 } } }, 400);
  await call('admin/catalogue', { ...config, shipping: -10 }, 400);
  await call('admin/catalogue', config);
  await call('admin/catalogue', config, 409);
  await call('orders', makeOrder(), 403, 'student');
});

test('Server checks prices, quantities, terms, address, revision and duplicate attempts', async t => {
  const { call, calls } = setup(t);
  await call('admin/catalogue', config);
  const input = makeOrder();
  for (const [patch, status] of [
    [{ paise: 1 }, 409], [{ revision: 0 }, 409], [{ mode: 'live' }, 409],
    [{ cart: [{ id: '2393', qty: 0 }] }, 400], [{ cart: [{ id: '2393', qty: 1.5 }] }, 400],
    [{ cart: [{ id: '2409', qty: 1 }] }, 409], [{ cart: [{ id: 'thulir', qty: 2 }] }, 400],
    [{ cart: [input.cart[0], input.cart[0]] }, 400], [{ delivery: { ...delivery, pin: '03003' } }, 400],
  ]) await call('orders', { ...input, ...patch }, status);
  assert.equal(calls.length, 0);
  const first = await call('orders', input);
  assert.equal(first.paise, 42500);
  assert.deepEqual(await call('orders', input), first);
  assert.equal(calls.length, 1);
  await call('admin/dispatch', { id: input.id }, 409);
  assert.deepEqual((await call('admin/orders')).orders, []);
});

test('Checkout requires verified ownership, signature, captured UPI and exact order, amount and currency', async t => {
  const { call, env, payment } = setup(t);
  await call('admin/catalogue', config);
  const { id } = await call('orders', makeOrder());
  const data = {
    id, razorpay_order_id: 'order_test', razorpay_payment_id: 'pay_test',
    razorpay_signature: sign(env.RAZORPAY_KEY_SECRET, 'order_test|pay_test'),
  };
  await call('verify', data, 404, 'super_admin');
  await call('verify', { ...data, razorpay_signature: '0'.repeat(64) }, 401);
  for (const [field, value] of Object.entries({ order_id: 'order_other', captured: false, status: 'authorized', currency: 'USD', amount: 100, amount_refunded: 1, method: 'card' })) {
    const before = payment[field];
    payment[field] = value;
    await call('verify', data, 409);
    payment[field] = before;
  }
  assert.equal((await call('orders')).orders[0].paidAt, null);
  await call('verify', data);
  await call('verify', data);
  assert.deepEqual((await call('orders', null, 200, 'student')).orders, []);
  const member = (await call('orders')).orders[0];
  assert.ok(member.paidAt && !member.delivery && !member.payment);
  assert.ok(member.lines[1].until);
  await call('admin/dispatch', { id });
  const [order] = (await call('admin/orders')).orders;
  assert.ok(order.dispatchedAt);
  assert.deepEqual(order.delivery, delivery);
  await call('admin/dispatch', { id }, 409);
});

test('A signed capture can complete an abandoned checkout, once, even after the catalogue is paused', async t => {
  const { call, env, payment, db } = setup(t);
  await call('admin/catalogue', config);
  await call('orders', makeOrder());
  await call('admin/catalogue', { ...config, prices: {}, revision: 1 });
  const body = { event: 'payment.captured', payload: { payment: { entity: payment } } };
  const signature = sign(env.RAZORPAY_WEBHOOK_SECRET, JSON.stringify(body));
  await call('webhook', { ...body, extra: 1 }, 401, null, signature);
  await call('webhook', body, 200, null, signature);
  await call('webhook', body, 200, null, signature);
  assert.equal((await call('admin/orders')).orders.length, 1);
  db.exec("UPDATE shop_orders SET paid_at='2028-02-29T11:00:00.000Z'");
  assert.equal((await call('orders')).orders[0].lines[1].until, '2029-02-28');
});
