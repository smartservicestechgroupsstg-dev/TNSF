import { XMLParser, XMLValidator } from 'fast-xml-parser';

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  textNodeName: '#text',
  removeNSPrefix: true,
  processEntities: true,
  trimValues: true,
  parseTagValue: false,
  parseAttributeValue: false,
});

const HTML_ENTITIES = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
  rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', ndash: '–', mdash: '—',
  hellip: '…', copy: '©', reg: '®', trade: '™', middot: '·', bull: '•',
  deg: '°', times: '×', divide: '÷', plusmn: '±', micro: 'µ', alpha: 'α',
  beta: 'β', gamma: 'γ', delta: 'δ', laquo: '«', raquo: '»', frac12: '½',
};

function decodeEntities(value = '') {
  return String(value)
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(Number.parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, num) => String.fromCodePoint(Number(num)))
    .replace(/&([a-z][a-z0-9]+);/gi, (match, name) => HTML_ENTITIES[name.toLowerCase()] ?? match);
}

export function stripHtml(value = '') {
  const text = Array.isArray(value) ? value.map(stripHtml).join(' ') : textOf(value);
  return decodeEntities(
    String(text)
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' '),
  ).replace(/\s+/g, ' ').trim();
}

function textOf(value) {
  if (value === null || value === undefined) return '';
  if (Array.isArray(value)) return value.map(textOf).find(Boolean) || '';
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (typeof value === 'object') {
    if (value['#text'] !== undefined) return textOf(value['#text']);
    if (value['@_href'] !== undefined) return String(value['@_href']);
  }
  return '';
}

function toArray(value) {
  if (value === null || value === undefined) return [];
  return Array.isArray(value) ? value : [value];
}

function firstNonEmpty(...values) {
  for (const value of values) {
    const text = textOf(value).trim();
    if (text) return text;
  }
  return '';
}

function linkOf(item) {
  const links = toArray(item?.link);
  if (!links.length) return '';
  for (const link of links) {
    if (typeof link === 'string') return link.trim();
    if (link && typeof link === 'object') {
      const rel = String(link['@_rel'] || '').toLowerCase();
      if (link['@_href'] && (!rel || rel === 'alternate' || rel === 'self')) return String(link['@_href']).trim();
      const text = textOf(link).trim();
      if (text) return text;
    }
  }
  return textOf(links[0]).trim();
}

function categoriesOf(item) {
  return toArray(item?.category)
    .map((entry) => (typeof entry === 'object' ? firstNonEmpty(entry['@_term'], entry['#text'], entry) : textOf(entry)))
    .map((entry) => decodeEntities(entry).trim())
    .filter(Boolean);
}

function parseDate(...values) {
  const raw = firstNonEmpty(...values);
  if (!raw) return null;
  const date = new Date(raw);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function normalizeItem(item) {
  const title = stripHtml(firstNonEmpty(item?.title, item?.['#text'])).slice(0, 300);
  const link = linkOf(item);
  const summary = stripHtml(firstNonEmpty(item?.description, item?.summary, item?.encoded, item?.content)).slice(0, 3000);
  const guid = firstNonEmpty(item?.guid, item?.id, item?.['@_about'], item?.['@_id'], link);
  const publishedAt = parseDate(item?.pubDate, item?.published, item?.updated, item?.date, item?.created, item?.['@_updated']);
  const categories = categoriesOf(item);
  if (!title || !/^https?:\/\//i.test(link)) return null;
  return { title, link, summary, guid, publishedAt, categories };
}

/**
 * Parses RSS 2.0, RDF/RSS 1.0 and Atom feeds into a common shape.
 * Returns { title, items } or throws when the document is not a valid feed.
 */
export function parseFeedXml(xml) {
  if (typeof xml !== 'string' || !xml.trim()) throw new Error('Empty feed response');
  const validation = XMLValidator.validate(xml, { allowBooleanAttributes: true });
  if (validation !== true) throw new Error('Invalid feed XML');
  let parsed;
  try {
    parsed = parser.parse(xml);
  } catch {
    throw new Error('Invalid feed XML');
  }

  let feedTitle = '';
  let rawItems = [];
  if (parsed?.rss) {
    const channel = Array.isArray(parsed.rss.channel) ? parsed.rss.channel[0] : parsed.rss.channel;
    feedTitle = stripHtml(channel?.title);
    rawItems = [...toArray(channel?.item), ...toArray(parsed.rss.item)];
  } else if (parsed?.RDF) {
    const root = parsed.RDF;
    const channel = Array.isArray(root.channel) ? root.channel[0] : root.channel;
    feedTitle = stripHtml(channel?.title);
    rawItems = [...toArray(root.item), ...toArray(channel?.item)];
  } else if (parsed?.feed) {
    const feed = parsed.feed;
    feedTitle = stripHtml(feed.title);
    rawItems = toArray(feed.entry);
  } else {
    throw new Error('Unsupported feed format');
  }

  const seen = new Set();
  const items = [];
  for (const raw of rawItems) {
    const item = normalizeItem(raw);
    if (!item) continue;
    const key = item.link;
    if (seen.has(key)) continue;
    seen.add(key);
    items.push(item);
  }
  return { title: feedTitle, items };
}

/**
 * Small fetch wrapper with a hard timeout. The timeout race also protects
 * against a custom fetcher that ignores AbortSignal.
 */
export async function fetchWithTimeout(url, {
  fetcher = fetch, timeoutMs = 8000, headers = {}, as = 'text',
} = {}) {
  const controller = new AbortController();
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new Error('Request timed out'));
    }, Math.max(1, Number(timeoutMs) || 8000));
    timer.unref?.();
  });
  try {
    const request = Promise.resolve().then(() => fetcher(url, {
      signal: controller.signal,
      redirect: 'follow',
      headers: {
        'User-Agent': 'TNSF-Coimbatore-LiveFeeds/1.0 (+https://tnsf.co.in/)',
        Accept: 'application/rss+xml, application/atom+xml, application/xml, application/json, text/xml, */*',
        ...headers,
      },
    }));
    const response = await Promise.race([request, timeout]);
    if (!response || !response.ok) throw new Error(`HTTP ${response?.status || 'error'}`);
    return await Promise.race([as === 'json' ? response.json() : response.text(), timeout]);
  } finally {
    clearTimeout(timer);
  }
}
