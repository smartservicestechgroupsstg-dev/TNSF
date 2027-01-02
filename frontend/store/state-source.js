const site = 'https://tnsf.co.in';
const subscriptions = site + '/magazines-subscriptions/';
const pageSize = 100;
const magazineIds = {
  2705: 'thulir', 2706: 'jantar-mantar', 2888: 'vignana-siragu',
  3254: 'arivu-thenral', 7606: 'kuzhanthaikal-thulir',
};
const planLabels = {
  thulir: 'thulir', jantarmantar: 'jantar-mantar', vignanasiragu: 'vignana-siragu',
  arivuthenral: 'arivu-thenral', vizhuthu: 'vizhuthu', puthuvizhuthu: 'vizhuthu',
  kuzhanthaikalthulir: 'kuzhanthaikal-thulir',
};

function requireValid(value, message) {
  if (!value) throw new Error(message);
}

function plain(value) {
  return String(value ?? '').replace(/<[^>]*>/g, ' ')
    .replace(/&(?:nbsp|#160);/gi, ' ').replace(/&amp;/gi, '&')
    .replace(/&#(\d{1,6});/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, ' ')
    .replace(/\s+/g, ' ').trim().normalize('NFC');
}

function label(value) {
  const result = plain(value);
  requireValid(result && result.length <= 220 && !/[<>]/.test(result), 'Invalid publication title');
  return result;
}

function sourceUrl(value, path) {
  if (!value || typeof value !== 'string' || value.length > 2048) return;
  try {
    const url = new URL(value);
    if (url.origin !== site || url.username || url.password || !url.pathname.startsWith(path)) return;
    // Keep only a direct, read-only page or cover link. Never forward cart parameters.
    return url.origin + url.pathname;
  } catch { return; }
}

const identity = name => name.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, '');

export function parsePlans(html) {
  // Each state plan currently uses a heading, an optional struck-out amount
  // and a separate current price. The site spells "Years" as "Yeras".
  const cards = html.split(/<div\b[^>]*class=["'][^"']*\bplan\s+name\b[^"']*["'][^>]*>/i).slice(1);
  requireValid(cards.length && cards.length <= 100, 'Missing or unrecognised TNSF subscription cards');
  return cards.map(card => {
    const block = card.slice(0, 1600).replace(/<del\b[^>]*>[\s\S]*?<\/del>/gi, '');
    const heading = label(block.match(/<h3\b[^>]*>([\s\S]*?)<\/h3>/i)?.[1]);
    const amount = block.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i);
    const price = Number(plain(amount?.[1]).replace(/^(?:₹|Rs\.?)\s*/i, '').replace(/,/g, ''));
    const duration = plain(block.slice((amount?.index || 0) + (amount?.[0]?.length || 0), 1000))
      .match(/\b(\d{1,3})\s*(years?|yeras|yrs?|months?)\b/i);
    requireValid(duration && Number.isSafeInteger(price) && price > 0 && price <= 100000, 'Invalid TNSF subscription plan');
    const months = Number(duration[1]) * (/^y/i.test(duration[2]) ? 12 : 1);
    requireValid(months > 0 && months <= 600, 'Invalid TNSF plan duration');
    const title = heading.replace(/\s+(?:(?:life|annual|monthly|yearly|lifetime)\s+)?(?:subscription|plan)$/i, '').trim();
    return { title, heading, price, months };
  });
}

function publication(row) {
  requireValid(Number.isSafeInteger(row?.id) && row.id > 0 && Array.isArray(row.categories), 'Invalid store product');
  const name = label(row.name);
  const tags = row.categories.map(c => c.slug);
  const description = plain([row.short_description, row.description].join(' '));
  const frequency = description.match(/\bFrequency\s*:\s*(bi[- ]?monthly|monthly|weekly|quarterly|yearly)\b/i)?.[1]?.toLowerCase();
  const magazine = !!(magazineIds[row.id] || frequency || tags.some(tag => /^(magazines?|subscriptions?|periodicals?)$/.test(tag)));
  if (row.type !== 'simple' || row.is_password_protected || row.is_virtual || row.is_downloadable ||
      /talent[\s-]*test|\b(registration|donation|workshop|admission|event|exam fee|course|membership fee)\b/i.test([name, ...tags].join(' ')) ||
      (!magazine && tags.includes('membership'))) return;
  const p = row.prices;
  requireValid(p?.currency_code === 'INR' && Number.isInteger(p.currency_minor_unit) &&
    p.currency_minor_unit >= 0 && p.currency_minor_unit <= 3, 'Unexpected store currency');
  const reference = p.price === '' ? null : Number(p.price) / (10 ** p.currency_minor_unit);
  requireValid(reference === null || (typeof p.price === 'string' && /^\d+$/.test(p.price) &&
    Number.isFinite(reference) && reference >= 0 && reference <= 100000), 'Invalid store price');
  const language = description.match(/\blanguage\s*:\s*(Tamil|English)/i)?.[1];
  const link = sourceUrl(row.permalink, '/product/');
  requireValid(link && /^\/product\/[^/]+\/?$/.test(new URL(link).pathname), 'Missing official product link');
  const cover = sourceUrl(row.images?.[0]?.src, '/wp-content/uploads/');
  const available = row.is_in_stock === true && row.is_purchasable === true;
  return {
    id: magazineIds[row.id] || String(row.id), title: name,
    ...(magazine && { subscription: true }), ...(frequency && { frequency }),
    language: (language ? /^tamil$/i.test(language) : /[\u0b80-\u0bff]/.test(name)) ? 'Tamil' : 'English',
    reference, available, link, ...(cover && { cover }),
  };
}

export function normalizeCatalogue(rows, html) {
  const ids = new Set();
  const items = new Map();
  for (const row of rows) {
    requireValid(!ids.has(row.id), 'Store pagination repeated a product');
    ids.add(row.id);
    const item = publication(row);
    if (!item) continue;
    const key = [!!item.subscription, identity(item.title), item.reference].join('/');
    const prior = items.get(key);
    if (!prior || (!prior.available && item.available)) items.set(key, item);
  }
  const result = [...items.values()];
  const magazines = new Map(result.filter(item => item.subscription).map(item => [identity(item.title), item]));
  for (const { title, heading, price, months } of parsePlans(html)) {
    const key = identity(title);
    const id = Object.hasOwn(planLabels, key) ? planLabels[key] : 'plan-' + key;
    let item = result.find(p => p.id === id) || magazines.get(key);
    if (!item) {
      item = { id, title, subscription: true, language: id === 'vizhuthu' ? 'Tamil' : 'Unspecified', link: subscriptions };
      result.push(item);
      magazines.set(key, item);
    }
    item.plans ??= [];
    if (!item.plans.some(p => p.heading === heading && p.price === price && p.months === months)) {
      item.plans.push({ heading, price, months });
    }
  }
  requireValid(result.some(p => !p.subscription) && result.some(p => p.subscription && p.reference != null), 'Incomplete publication catalogue');
  requireValid(new Set(result.map(item => item.id)).size === result.length, 'Duplicate catalogue identifier');
  return result;
}

async function get(url, accept, limit) {
  const response = await fetch(url, {
    redirect: 'error', signal: AbortSignal.timeout(15000),
    headers: { Accept: accept, 'User-Agent': 'TNSF-Coimbatore-Catalogue/1.0 (+https://tnsfcoimbatore.pages.dev/shop)' },
  });
  requireValid(response.ok && response.headers.get('content-type')?.includes(accept), 'Unexpected TNSF response ' + response.status);
  requireValid(Number(response.headers.get('content-length') || 0) <= limit, 'Large source response');
  let length = 0;
  const decoder = new TextDecoder();
  let body = '';
  for await (const part of response.body) {
    length += part.byteLength;
    requireValid(length <= limit, 'Large source response');
    body += decoder.decode(part, { stream: true });
  }
  return { body: body + decoder.decode(), headers: response.headers };
}

async function readProducts() {
  const rows = [];
  let expected = null;
  for (let page = 1; page <= 25; page++) {
    const url = site + '/wp-json/wc/store/v1/products?per_page=' + pageSize + (page > 1 ? '&page=' + page : '');
    const { body, headers } = await get(url, 'application/json', 8_000_000);
    const entries = JSON.parse(body);
    requireValid(Array.isArray(entries) && entries.length <= pageSize, 'Malformed product page');
    if (headers.has('x-wp-total')) {
      const total = Number(headers.get('x-wp-total'));
      requireValid(Number.isSafeInteger(total) && total > 0 && (expected === null || total === expected), 'Product count changed during sync');
      expected = total;
    }
    rows.push(...entries);
    if (expected !== null && rows.length === expected) return rows;
    if (entries.length < pageSize) {
      requireValid(expected === null, 'Incomplete product pages');
      return rows;
    }
  }
  throw new Error('TNSF product page limit reached');
}

export async function fetchCatalogue(previous = []) {
  const [rows, plans] = await Promise.all([readProducts(), get(subscriptions, 'text/html', 2_000_000)]);
  const items = normalizeCatalogue(rows, plans.body);
  for (const group of [all => all.filter(p => !p.subscription).length, all => all.filter(p => p.subscription).length,
    all => all.reduce((n, p) => n + (p.plans?.length || 0), 0)]) {
    requireValid(group(items) >= group(previous) * 0.7, 'Unexpected reduction in state listings. Retaining the previous snapshot.');
  }
  return items;
}
