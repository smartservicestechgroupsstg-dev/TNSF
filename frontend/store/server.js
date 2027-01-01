import { products, preview, maxQty } from '../src/shop/catalogue.js';

const api = 'https://tnsf-api.sstgtech.workers.dev/api';
const encoder = new TextEncoder();
const admin = user => ['admin', 'super_admin'].includes(user.role);
const integer = (value, min, max) => Number.isSafeInteger(value) && value >= min && value <= max;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const now = () => new Date().toISOString();

class StoreError extends Error {}
function check(condition, message = 'Invalid request.', status = 400) {
  if (!condition) throw Object.assign(new StoreError(message), { status });
}
async function readJSON(request, secret) {
  check(request.headers.get('content-type')?.split(';')[0].trim() === 'application/json', 'Expected JSON.', 415);
  const raw = await request.text();
  check(raw.length <= 32768, 'Request too large.', 413);
  if (secret) await verify(secret, raw, request.headers.get('x-razorpay-signature'));
  try { return JSON.parse(raw) || {}; } catch { check(false); }
}

async function member(request) {
  const authorization = request.headers.get('authorization');
  check(/^Bearer \S+$/i.test(authorization), 'Please sign in.', 401);
  const result = await fetch(api + '/auth/me', { headers: { authorization }, redirect: 'error' });
  check(result.ok, 'Please sign in again.', 401);
  const { user } = await result.json();
  check(user?._id && user.active === true, 'Active membership required.', 403);
  return user;
}

function gatewayMode(env, origin) {
  const mode = env.STORE_MODE;
  if (!['test', 'live'].includes(mode) || !env.STORE_DB || !env.RAZORPAY_KEY_SECRET ||
      !env.RAZORPAY_WEBHOOK_SECRET || !env.RAZORPAY_KEY_ID?.startsWith('rzp_' + mode + '_') ||
      (mode === 'live' && (origin !== 'https://tnsf.pages.dev' || env.STORE_LIVE_APPROVED !== 'yes'))) {
    return 'preview';
  }
  return mode;
}

async function catalogue(db, mode) {
  const row = db && await db.prepare('SELECT revision, config FROM shop_settings WHERE id=1').first();
  if (!row) return preview;
  const config = JSON.parse(row.config);
  const ready = config.shipping !== null && Object.keys(config.prices).length > 0;
  return { ...config, revision: row.revision, mode: ready ? mode : 'preview' };
}

async function saveSettings(db, user, data) {
  check(integer(data.revision, 0, 1e9) && data.prices && (data.shipping === null || integer(data.shipping, 0, 10000)));
  const prices = {};
  for (const [id, plan] of Object.entries(data.prices)) {
    const product = products.find(p => p.id === id);
    check(product && integer(plan?.price, 1, 100000), 'Enter a whole rupee price for each approved listing.');
    if (product.subscription) check(integer(plan.months, 1, 120), 'Enter a term of 1–120 months.');
    prices[id] = { price: plan.price, months: product.subscription ? plan.months : null };
  }
  const config = JSON.stringify({ shipping: data.shipping, prices });
  const statement = data.revision === 0
    ? db.prepare('INSERT OR IGNORE INTO shop_settings VALUES (1,1,?,?,?)').bind(config, user._id, now())
    : db.prepare('UPDATE shop_settings SET revision=revision+1,config=?,editor=?,updated_at=? WHERE id=1 AND revision=?')
      .bind(config, user._id, now(), data.revision);
  const result = await statement.run();
  check(result.meta.changes === 1, 'Catalogue changed. Reload before saving.', 409);
}

function address(input) {
  const delivery = {};
  for (const [field, limit] of Object.entries({ name: 90, phone: 10, address: 250, city: 80, state: 80, pin: 6 })) {
    const value = typeof input?.[field] === 'string' && input[field].trim();
    check(value && value.length <= limit && !/[\x00-\x1f]/.test(value), 'Check your delivery details.');
    delivery[field] = value;
  }
  check(/^[6-9]\d{9}$/.test(delivery.phone) && /^[1-9]\d{5}$/.test(delivery.pin), 'Check your mobile number and PIN code.');
  return delivery;
}

async function razorpay(env, path, body) {
  const auth = btoa(env.RAZORPAY_KEY_ID + ':' + env.RAZORPAY_KEY_SECRET);
  const result = await fetch('https://api.razorpay.com/v1/' + path, {
    method: body ? 'POST' : 'GET', redirect: 'error',
    headers: { Authorization: 'Basic ' + auth, 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body),
  });
  check(result.ok, 'Razorpay is unavailable. Check your orders before trying again.', 502);
  return result.json();
}

async function createOrder(env, user, config, data) {
  const { id, cart } = data;
  check(config.mode !== 'preview', 'Ordering is paused.', 503);
  check(data.revision === config.revision && data.mode === config.mode, 'Catalogue changed. Refresh to review the current total.', 409);
  check(typeof id === 'string' && uuid.test(id) && Array.isArray(cart) && cart.length && cart.length <= products.length);
  const seen = new Set();
  const lines = cart.map(entry => {
    const item = products.find(p => p.id === entry?.id);
    check(item && !seen.has(item.id) && integer(entry.qty, 1, maxQty(item)));
    seen.add(item.id);
    const plan = config.prices[item.id];
    check(plan, 'This title is unavailable.', 409);
    return { id: item.id, title: item.title, qty: entry.qty, ...plan };
  });
  const shipping = config.shipping;
  const paise = (shipping + lines.reduce((sum, line) => sum + line.price * line.qty, 0)) * 100;
  check(integer(paise, 100, 10000000) && paise === data.paise, 'Please check your cart total.', 409);
  const delivery = JSON.stringify(address(data.delivery));
  const db = env.STORE_DB;
  const inserted = await db.prepare(
    'INSERT OR IGNORE INTO shop_orders(id,member,mode,revision,created_at,lines,delivery,shipping,paise) VALUES(?,?,?,?,?,?,?,?,?)'
  ).bind(id, user._id, config.mode, config.revision, now(), JSON.stringify(lines), delivery, shipping, paise).run();
  let orderId;
  if (inserted.meta.changes) {
    const order = await razorpay(env, 'orders', { amount: paise, receipt: id, currency: 'INR' });
    check(/^order_[a-zA-Z0-9]+$/.test(order.id) && order.amount === paise && order.currency === 'INR', 'Order creation failed.', 502);
    orderId = order.id;
    await db.prepare('UPDATE shop_orders SET gateway_id=? WHERE id=?').bind(orderId, id).run();
  } else {
    const row = await db.prepare('SELECT * FROM shop_orders WHERE id=? AND member=? AND mode=?').bind(id, user._id, config.mode).first();
    check(row?.gateway_id && !row.paid_at && row.revision === config.revision && row.delivery === delivery &&
      row.lines === JSON.stringify(lines) && row.paise === paise, 'Please check your orders and reopen your cart.', 409);
    orderId = row.gateway_id;
  }
  return { id, key: env.RAZORPAY_KEY_ID, orderId, paise };
}

async function verify(secret, payload, signature) {
  check(typeof signature === 'string' && /^[a-f0-9]{64}$/i.test(signature), 'Invalid signature.', 401);
  const bytes = Uint8Array.from(signature.match(/../g), pair => parseInt(pair, 16));
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
  check(await crypto.subtle.verify('HMAC', key, bytes, encoder.encode(payload)), 'Invalid signature.', 401);
}

async function capture(env, row, paymentId) {
  check(typeof paymentId === 'string' && /^pay_[a-zA-Z0-9]+$/.test(paymentId));
  const payment = await razorpay(env, 'payments/' + paymentId);
  check(payment.id === paymentId && payment.order_id === row.gateway_id && payment.currency === 'INR' &&
    payment.method === 'upi' && payment.amount === row.paise && payment.status === 'captured' &&
    payment.captured === true && payment.amount_refunded === 0, 'Payment unconfirmed. Check My orders before paying again.', 409);
  const db = env.STORE_DB;
  await db.prepare('UPDATE shop_orders SET paid_at=?,payment_id=? WHERE id=? AND paid_at IS NULL')
    .bind(now(), paymentId, row.id).run();
  const saved = await db.prepare('SELECT payment_id FROM shop_orders WHERE id=?').bind(row.id).first();
  check(saved.payment_id === paymentId, 'Payment conflict. Contact TNSF.', 409);
  return { paid: true };
}

function expiry(start, months) {
  // Clamp to the last day of the target month, using Indian calendar dates.
  const d = new Date(Date.parse(start) + 19800000);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + months + 1, 0));
  last.setUTCDate(Math.min(d.getUTCDate(), last.getUTCDate()));
  return last.toISOString().slice(0, 10);
}

async function orders(db, mode, user, manage, url) {
  const offset = Number(url.searchParams.get('offset') || 0);
  check(integer(offset, 0, 1e8));
  const query = manage
    ? db.prepare('SELECT * FROM shop_orders WHERE mode=? AND paid_at IS NOT NULL ORDER BY paid_at DESC,id LIMIT 26 OFFSET ?').bind(mode, offset)
    : db.prepare('SELECT * FROM shop_orders WHERE mode=? AND member=? AND gateway_id IS NOT NULL ORDER BY created_at DESC,id LIMIT 26 OFFSET ?')
      .bind(mode, user._id, offset);
  const { results } = await query.all();
  return { more: results.length > 25, orders: results.slice(0, 25).map(row => ({
    id: row.id, amount: row.paise / 100, paidAt: row.paid_at, createdAt: row.created_at,
    dispatchedAt: row.dispatched_at, shipping: row.shipping,
    lines: JSON.parse(row.lines).map(line => ({ ...line, until: line.months && row.paid_at ? expiry(row.paid_at, line.months) : null })),
    ...(manage && { delivery: JSON.parse(row.delivery), payment: row.payment_id }),
  })) };
}

async function route(request, env) {
  const url = new URL(request.url);
  const path = url.pathname.slice('/api/store/'.length);
  const key = request.method + ' ' + path;
  const db = env.STORE_DB;
  const mode = gatewayMode(env, url.origin);
  if (key === 'GET catalogue') return catalogue(db, mode);
  if (key === 'GET articles' || key === 'GET article') {
    const slug = url.searchParams.get('slug');
    if (path === 'article') check(slug && /^[\p{L}\p{M}\p{N}_-]{1,250}$/u.test(slug));
    const upstream = await fetch(api + '/articles' + (path === 'articles' ? '?limit=50' : '/' + encodeURIComponent(slug)), { redirect: 'error' });
    check(upstream.ok, 'Could not load articles.', upstream.status);
    const data = await upstream.json();
    if (path === 'articles') {
      return { items: data.items.map(({ title, category, slug, abstract, memberPublication, pdfUrl }) =>
        ({ title, category, slug, abstract, memberPublication, pdfUrl })) };
    }
    const { title, category, publishedAt, authors, abstract, memberPublication, pdfUrl, fullText, manuscriptUrl, keywords, doi, license } = data.article;
    return { article: { title, category, publishedAt, authors: (authors || []).map(({ name }) => ({ name })),
      abstract, memberPublication, pdfUrl, fullText, manuscriptUrl, keywords, doi, license } };
  }
  if (!db && key === 'GET admin/catalogue') {
    const user = await member(request);
    check(admin(user), 'Administrator access required.', 403);
    return { ...preview, readOnly: true };
  }
  check(db, 'Bookshop preview. Order storage has not been connected.', 503);
  if (key === 'POST webhook') {
    check(mode !== 'preview', 'Gateway unavailable.', 503);
    const event = await readJSON(request, env.RAZORPAY_WEBHOOK_SECRET);
    if (event.event !== 'payment.captured') return { ignored: true };
    const payment = event.payload?.payment?.entity;
    check(typeof payment?.order_id === 'string');
    const row = await db.prepare('SELECT * FROM shop_orders WHERE gateway_id=? AND mode=?').bind(payment.order_id, mode).first();
    if (!row) return { ignored: true };
    return capture(env, row, payment.id);
  }
  const user = await member(request);
  const manage = path.startsWith('admin/');
  if (manage) check(admin(user), 'Administrator access required.', 403);
  if (key === 'GET admin/catalogue') return catalogue(db, mode);
  if (key === 'PUT admin/catalogue') {
    await saveSettings(db, user, await readJSON(request));
    return catalogue(db, mode);
  }
  const orderMode = env.STORE_MODE === 'test' ? 'test' : 'live';
  if (key === 'GET orders' || key === 'GET admin/orders') return orders(db, orderMode, user, manage, url);
  if (key === 'POST admin/dispatch') {
    const { id } = await readJSON(request);
    check(uuid.test(id));
    const result = await db.prepare('UPDATE shop_orders SET dispatched_at=? WHERE id=? AND mode=? AND paid_at IS NOT NULL AND dispatched_at IS NULL')
      .bind(now(), id, orderMode).run();
    check(result.meta.changes === 1, 'Check the order status.', 409);
    return { dispatched: true };
  }
  check(mode !== 'preview', 'Checkout is closed.', 503);
  if (mode === 'test') check(admin(user), 'Test checkout is for administrators only.', 403);
  if (key === 'POST orders') return createOrder(env, user, await catalogue(db, mode), await readJSON(request));
  if (key === 'POST verify') {
    const data = await readJSON(request);
    check(uuid.test(data.id));
    const row = await db.prepare('SELECT * FROM shop_orders WHERE id=? AND member=? AND mode=?').bind(data.id, user._id, mode).first();
    check(row?.gateway_id && data.razorpay_order_id === row.gateway_id, 'Unknown order.', 404);
    await verify(env.RAZORPAY_KEY_SECRET, row.gateway_id + '|' + data.razorpay_payment_id, data.razorpay_signature);
    return capture(env, row, data.razorpay_payment_id);
  }
  check(false, 'Unknown path.', 404);
}

export async function handleStore(request, env) {
  const headers = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' };
  try {
    return Response.json(await route(request, env), { headers });
  } catch (error) {
    if (error instanceof StoreError) return Response.json({ error: error.message }, { status: error.status, headers });
    return Response.json({ error: 'Bookshop service unavailable. Check existing orders before retrying.' }, { status: 503, headers });
  }
}
