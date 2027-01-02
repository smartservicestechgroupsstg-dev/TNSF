import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequest } from '../functions/api/store/[[path]].js';

const request = (path, method = 'GET') => onRequest({
  request: new Request('https://tnsfcoimbatore.pages.dev/api/store/' + path, { method }),
});

test('Removed commerce endpoints never create orders or contact a payment provider', async t => {
  const calls = t.mock.method(globalThis, 'fetch', () => { throw new Error('Unexpected request'); });
  for (const path of ['orders', 'verify', 'webhook', 'catalogue', 'admin/catalogue', 'admin/dispatch', 'admin/orders']) {
    for (const method of ['GET', 'POST', 'PUT']) assert.equal((await request(path, method)).status, 404);
  }
  assert.equal((await request('articles', 'POST')).status, 405);
  assert.equal((await request('article?slug=..')).status, 400);
  assert.equal(calls.mock.callCount(), 0);
});

test('The free reading section still serves public articles', async t => {
  const article = { title: 'Science', slug: 'science', authors: [{ name: 'Editor', email: 'private@example.org' }] };
  t.mock.method(globalThis, 'fetch', async url => {
    assert.ok(url.startsWith('https://tnsf-api.tnsfcoimbatore.workers.dev/api/articles'));
    return Response.json(url.endsWith('/science') ? { article } : { items: [article] });
  });
  const listing = await (await request('articles')).json();
  assert.deepEqual(listing.items, [{ title: 'Science', slug: 'science' }]);
  const details = await (await request('article?slug=science')).json();
  assert.deepEqual(details.article.authors, [{ name: 'Editor' }]);
});
