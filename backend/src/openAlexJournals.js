import { fetchWithTimeout, stripHtml } from './rssParser.js';

function safeText(value, max) {
  return stripHtml(value || '').slice(0, max).trim();
}

function validHttpUrl(value) {
  return typeof value === 'string' && /^https?:\/\//i.test(value.trim());
}

export function buildOpenAlexSourcesUrl({
  apiUrl = 'https://api.openalex.org/sources', page = 1, perPage = 100,
  apiKey = '', mailto = '',
} = {}) {
  const url = new URL(apiUrl);
  url.searchParams.set('filter', 'type:journal');
  url.searchParams.set('sort', 'works_count:desc');
  url.searchParams.set('per-page', String(perPage));
  url.searchParams.set('page', String(page));
  if (apiKey) url.searchParams.set('api_key', apiKey);
  if (mailto) url.searchParams.set('mailto', mailto);
  return url.toString();
}

export function mapOpenAlexSourceToJournal(source) {
  if (!source || typeof source !== 'object') return null;
  const openalexId = String(source.id || '').trim().slice(0, 100);
  const name = safeText(source.display_name, 240);
  if (!openalexId || !name) return null;

  const publisher = safeText(
    source.host_organization_name || source.publisher || 'Publisher not listed', 200,
  ) || 'Publisher not listed';
  const topic = Array.isArray(source.topics) ? source.topics[0] : null;
  const discipline = safeText(
    topic?.field?.display_name || topic?.domain?.display_name || topic?.subfield?.display_name,
    120,
  ) || 'Multidisciplinary Science';
  const issn = String(source.issn_l || (Array.isArray(source.issn) ? source.issn[0] : '') || '').slice(0, 50);
  const isOpenAccess = Boolean(source.is_oa || source.is_in_doaj);
  const scope = source.country_code === 'IN'
    ? 'Indian'
    : (isOpenAccess ? 'Open-Access' : 'International');
  const accessType = source.is_in_doaj
    ? 'Open Access (DOAJ)'
    : (isOpenAccess ? 'Open Access' : 'Subscription / Hybrid');
  const url = (validHttpUrl(source.homepage_url) ? source.homepage_url.trim() : openalexId).slice(0, 500);
  const works = Number(source.works_count);
  const worksText = Number.isFinite(works) && works > 0 ? ` Indexed works: ${works.toLocaleString('en-US')}.` : '';
  const description = `OpenAlex-indexed journal.${worksText} OpenAlex source ID: ${openalexId}.`.slice(0, 1500);

  return {
    openalexId,
    name,
    publisher,
    scope,
    discipline,
    issn,
    accessType: accessType.slice(0, 100),
    url,
    description,
    feedSource: 'openalex',
    isFeedItem: true,
  };
}

export async function fetchOpenAlexJournals({
  apiUrl = 'https://api.openalex.org/sources', apiKey = '', mailto = '',
  pages = 2, perPage = 100, fetcher = fetch, timeoutMs = 10000,
} = {}) {
  const pageCount = Math.min(5, Math.max(1, Number(pages) || 1));
  const all = [];
  for (let page = 1; page <= pageCount; page += 1) {
    const url = buildOpenAlexSourcesUrl({ apiUrl, page, perPage, apiKey, mailto });
    const data = await fetchWithTimeout(url, { fetcher, timeoutMs, as: 'json' });
    if (!data || !Array.isArray(data.results)) throw new Error('Unexpected OpenAlex response');
    for (const source of data.results) {
      const mapped = mapOpenAlexSourceToJournal(source);
      if (mapped) all.push(mapped);
    }
    if (data.results.length < perPage) break;
  }
  const seen = new Set();
  return all.filter((journal) => {
    if (seen.has(journal.openalexId)) return false;
    seen.add(journal.openalexId);
    return true;
  });
}

export async function syncOpenAlexJournals({
  queryFn, apiUrl, apiKey, mailto, pages = 2, perPage = 100,
  fetcher = fetch, timeoutMs = 10000, now = () => new Date(),
} = {}) {
  if (typeof queryFn !== 'function') throw new Error('queryFn is required');
  const completedAt = now().toISOString();
  try {
    const journals = await fetchOpenAlexJournals({
      apiUrl, apiKey, mailto, pages, perPage, fetcher, timeoutMs,
    });
    let written = 0;
    for (const journal of journals) {
      const saved = await queryFn(`
        INSERT INTO journal_entries
          (name, publisher, scope, discipline, issn, access_type, url, description,
           openalex_id, is_feed_item, feed_source)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,TRUE,'openalex')
        ON CONFLICT (openalex_id) DO UPDATE SET
          name = EXCLUDED.name, publisher = EXCLUDED.publisher, scope = EXCLUDED.scope,
          discipline = EXCLUDED.discipline, issn = EXCLUDED.issn,
          access_type = EXCLUDED.access_type, url = EXCLUDED.url,
          description = EXCLUDED.description, is_feed_item = TRUE,
          feed_source = 'openalex', updated_at = NOW()
        RETURNING id`,
      [journal.name, journal.publisher, journal.scope, journal.discipline, journal.issn,
        journal.accessType, journal.url, journal.description, journal.openalexId]);
      if (saved?.rowCount) written += 1;
    }
    if (journals.length) {
      await queryFn(`
        DELETE FROM journal_entries
         WHERE is_feed_item = TRUE AND feed_source = 'openalex'
           AND (openalex_id IS NULL OR NOT (openalex_id = ANY($1::text[])))`,
      [journals.map((journal) => journal.openalexId)]);
    }
    return {
      ok: true, totalFetched: journals.length, totalWritten: written, completedAt,
      message: journals.length
        ? 'OpenAlex journals refreshed.'
        : 'OpenAlex returned no journal entries; existing entries were kept.',
    };
  } catch (error) {
    return {
      ok: false, totalFetched: 0, totalWritten: 0, completedAt,
      message: 'OpenAlex journals could not be refreshed. Existing entries were kept.',
      error: String(error?.message || 'OpenAlex request failed').slice(0, 300),
    };
  }
}
