import { test } from 'node:test';
import assert from 'node:assert/strict';
import { products, preview } from '../src/shop/catalogue.js';
import { displayPlan } from '../src/shop/pricing.js';
import { paymentChoices, upiInstrument } from '../src/shop/upi.js';
import { pay } from '../src/shop/api.js';

test('Preview prices cover every title and stay separate from approved plans', () => {
  const books = products.filter(p => !p.subscription);
  const magazines = products.filter(p => p.subscription);
  assert.deepEqual(books.map(p => displayPlan(p, preview).price),
    [50, 160, 120, 50, 25, 50, 160, 80, 25, 25, 50, 70]);
  assert.deepEqual(magazines.map(p => displayPlan(p, preview).price), [180, 180, 50, 75, 100]);
  for (const item of products) {
    const suggestion = displayPlan(item, preview);
    assert.equal(suggestion.approved, false);
    assert.equal(suggestion.suggested, true);
    if (item.subscription) assert.equal(suggestion.months, 12);
    else assert.ok(suggestion.price < item.reference);
    for (const mode of ['test', 'live']) {
      const unlisted = displayPlan(item, { ...preview, mode });
      assert.equal(unlisted.price, undefined);
      assert.equal(unlisted.approved, false);
    }
  }
  assert.deepEqual(preview.prices, {});
  for (const mode of ['preview', 'test', 'live']) {
    const plan = displayPlan(magazines[0], { mode, prices: { thulir: { price: 120, months: 6 } } });
    assert.deepEqual(plan, { approved: true, price: 120, months: 6 });
  }
});

test('All apps stays unrestricted, with a QR option and no manual UPI ID entry', () => {
  const all = { method: 'upi', flows: ['intent', 'qr'] };
  assert.deepEqual(upiInstrument(), all);
  assert.deepEqual(upiInstrument('all'), all);
  assert.deepEqual(upiInstrument('invalid'), all);
  assert.deepEqual(upiInstrument('qr'), { method: 'upi', flows: ['qr'] });
});

test('Each app preference reaches Razorpay with QR fallback and the server-issued order amount', async t => {
  const order = { orderId: 'order_example', paise: 27500, key: 'rzp_test_example' };
  let options;
  globalThis.window = { Razorpay: class {
    constructor(input) { options = input; }
    open() { options.modal.ondismiss(); }
  } };
  t.after(() => { delete globalThis.window; });
  const apps = ['google_pay', 'phonepe', 'paytm', 'bhim', 'cred', 'mobikwik', 'navi', 'whatsapp'];
  assert.deepEqual(paymentChoices.map(([code]) => code), ['all', 'qr', ...apps]);
  for (const code of apps) {
    assert.equal(await pay(order, { name: 'Sample', phone: '9000000000' }, code), null);
    assert.equal(options.order_id, order.orderId);
    assert.equal(options.amount, order.paise);
    assert.equal(options.currency, 'INR');
    assert.deepEqual(options.config.display.blocks.upi.instruments,
      [{ method: 'upi', flows: ['intent', 'qr'], apps: [code] }]);
  }
});
