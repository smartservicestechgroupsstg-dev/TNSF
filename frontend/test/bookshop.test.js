import test from 'node:test';
import assert from 'node:assert/strict';
import { products, statePlansUrl, planSummary } from '../src/shop/catalogue.js';
import { MAGAZINES } from '../src/public/data/tnsfReference.js';
import { normalizeCatalogue, parsePlans, fetchCatalogue } from '../store/state-source.js';

const plan = '<div class="plan Name"><h3>Thulir Life Plan</h3></div><div><del>₹2480</del><h1>₹ 2,000</h1><div>10 Yeras&nbsp;of&nbsp;Thulir</div></div>';
function product(id, name = 'Book ' + id) {
  return { id, name, permalink: 'https://tnsf.co.in/product/title-' + id + '/', type: 'simple',
    categories: [{ slug: 'science' }], prices: { currency_code: 'INR', currency_minor_unit: 2, price: '6000' },
    is_in_stock: true, is_purchasable: true };
}
const issue = { ...product(2705, 'Thulir'), description: 'Frequency : </b>Monthly' };

test('Every publication goes directly to the official site and each book has an individual product page', () => {
  assert.ok(products.some(p => !p.subscription));
  assert.ok(products.some(p => p.plans?.length));
  assert.equal(new Set(products.map(p => p.id)).size, products.length);
  for (const item of products) {
    const url = new URL(item.link);
    assert.equal(url.origin, 'https://tnsf.co.in');
    assert.equal(url.search + url.hash + url.username + url.password, '');
    if (!item.subscription || item.link !== statePlansUrl) assert.match(url.pathname, /^\/product\/[^/]+\/?$/);
    if (item.cover) assert.match(item.cover, /^https:\/\/tnsf\.co\.in\/wp-content\/uploads\//);
    assert.equal(item.price, item.reference ?? item.plans?.[0]?.price);
  }
  assert.deepEqual(MAGAZINES.map(m => m.id), products.filter(p => p.subscription).map(p => p.id));
});

test('The current plan amount and term are independent of the individual magazine listing', () => {
  assert.equal(planSummary(parsePlans(plan)[0]), '₹2,000 for 10 years');
  const revised = plan.replace('10 Yeras', '6 Months').replace('2,000', '150');
  const items = normalizeCatalogue([product(2), issue], revised);
  assert.equal(items[1].reference, 60);
  assert.equal(planSummary(items[1].plans[0]), '₹150 for 6 months');
  assert.throws(() => parsePlans('<html>maintenance</html>'));
  assert.throws(() => parsePlans(plan.replace('10 Yeras', 'unknown')));
});

test('The sync adds new publications, updates prices and omits duplicates and exams', () => {
  const next = { ...product(3, 'New issue'), description: 'Frequency: quarterly' };
  const changed = product(1);
  changed.prices.price = '4750';
  const items = normalizeCatalogue([issue, next, changed, product(5, 'THULIR TALENT TEST'), { ...changed, id: 9 }], plan);
  assert.equal(items.length, 3);
  assert.equal(items[1].subscription, true);
  assert.equal(items[2].reference, 47.5);
  assert.equal(items[2].link, changed.permalink);
});

test('Untrusted product destinations fail the refresh and tracking or cart parameters are stripped', () => {
  for (const permalink of ['https://tnsf.co.in.example/product/1', 'javascript:alert(1)', 'https://tnsf.co.in/checkout/',
    'https://tnsf.co.in/product/', 'https://tnsf.co.in/product/book/checkout/']) {
    assert.throws(() => normalizeCatalogue([{ ...product(1), permalink }, issue], plan));
  }
  const p = product(2);
  p.permalink += '?add-to-cart=2#checkout';
  p.images = [{ src: 'https://example.org/cover.jpg' }];
  const [clean] = normalizeCatalogue([p, issue], plan);
  assert.equal(clean.link, product(2).permalink);
  assert.equal(clean.cover, undefined);
});

test('Read all product pages and reject truncated, repeated or unexpectedly small feeds', async t => {
  const first = Array.from({ length: 100 }, (_, i) => product(i + 1));
  const requests = [];
  let last = [issue];
  t.mock.method(globalThis, 'fetch', async url => {
    if (url === statePlansUrl) return new Response(plan, { headers: { 'content-type': 'text/html' } });
    requests.push(url);
    return Response.json(url.endsWith('&page=2') ? last : first, { headers: { 'x-wp-total': '101' } });
  });
  const all = await fetchCatalogue();
  assert.equal(all.length, 101);
  assert.equal(requests.length, 2);
  assert.match(requests[1], /&page=2$/);
  await assert.rejects(fetchCatalogue([...all, ...all]), /reduction/);
  last = [];
  await assert.rejects(fetchCatalogue(), /Incomplete/);
  last = [first[0]];
  await assert.rejects(fetchCatalogue(), /repeated/);
});
