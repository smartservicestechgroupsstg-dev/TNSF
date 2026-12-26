import crypto from 'node:crypto';
import { fetchWithTimeout, parseFeedXml, stripHtml } from './rssParser.js';

export const OPPORTUNITY_KEYWORDS = [
  'job', 'jobs', 'exam', 'exams', 'examination', 'examinations',
  'recruitment', 'recruitments', 'notification', 'notifications',
  'vacancy', 'vacancies', 'result', 'results', 'admit card', 'admit cards',
  'hall ticket', 'hall tickets', 'answer key', 'merit list', 'cut off', 'cutoff',
  'application', 'apply online', 'apply now', 'hiring', 'career', 'careers',
  'walk in', 'walk-in', 'fellowship', 'fellowships', 'scholarship', 'scholarships',
  'internship', 'internships', 'apprenticeship', 'apprenticeships', 'syllabus',
  'interview', 'selection', 'joining', 'probationary', 'opening', 'openings',
  'post', 'posts', 'opportunity', 'opportunities', 'research associate',
  'research assistant', 'project assistant', 'project fellow', 'junior research fellow',
  'senior research fellow', 'jrf', 'srf', 'postdoc', 'postdoctoral', 'scientist',
  'officer', 'assistant',
];

const KEYWORD_REGEX = new RegExp(
  '\\b(?:' + OPPORTUNITY_KEYWORDS
    .slice()
    .sort((a, b) => b.length - a.length)
    .map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('|') + ')\\b',
  'i',
);

const RESEARCH_ROLE = /\b(research associate|research assistant|research fellow|project assistant|project fellow|junior research fellow|senior research fellow|jrf|srf|postdoc|postdoctoral|scientist|phd|research vacancy|research position)\b/i;
const EXAM_TERMS = /\b(admit card|hall ticket|answer key|exam|exams|examination|examinations|syllabus|merit list|cut ?off|result|results)\b/i;
const JOB_TERMS = /\b(recruitment|recruitments|vacancy|vacancies|hiring|career|careers|walk[- ]?in|apprentice\w*|probationary|job|jobs)\b/i;
const PRIVATE_TERMS = /\b(private|corporate|company|industry)\b/i;

export function parseOpportunityFeedUrls(value) {
  const parts = Array.isArray(value) ? value : String(value || '').split(',');
  const seen = new Set();
  const urls = [];
  for (const part of parts) {
    const url = String(part || '').trim();
    if (!/^https?:\/\//i.test(url) || seen.has(url)) continue;
    try {
      const parsed = new URL(url);
      if (!['http:', 'https:'].includes(parsed.protocol)) continue;
    } catch { continue; }
    seen.add(url);
    urls.push(url);
  }
  return urls;
}

export function isRelevantOpportunity(text) {
  return KEYWORD_REGEX.test(String(text || ''));
}

export function classifyOpportunityType(text) {
  const haystack = String(text || '');
  if (/\b(intern|interns|internship|internships)\b/i.test(haystack)) return 'Internship';
  if (/\b(scholarship|scholarships)\b/i.test(haystack)) return 'Scholarship';
  if (PRIVATE_TERMS.test(haystack)) return 'Private Science Job';
  if (RESEARCH_ROLE.test(haystack)) return 'Research Vacancy';
  if (EXAM_TERMS.test(haystack)) return 'Government Exam';
  if (/\b(fellowship|fellowships)\b/i.test(haystack)) return 'Fellowship';
  if (JOB_TERMS.test(haystack)) return 'Government Job';
  return 'Government Exam';
}

function hostName(url) {
  try { return new URL(url).hostname.replace(/^www\./i, ''); } catch { return 'External feed'; }
}

function feedItemId(link) {
  return 'feed-' + crypto.createHash('sha1').update(String(link)).digest('hex').slice(0, 20);
}

export function mapFeedItemToOpportunity(item, source = {}) {
  const title = stripHtml(item?.title || '').slice(0, 260).trim();
  const link = String(item?.link || '').trim().slice(0, 500);
  if (!title || !/^https?:\/\//i.test(link)) return null;
  const summary = stripHtml(item?.summary || '').slice(0, 2000);
  const sourceName = String(source.name || 'External feed').trim().slice(0, 200);
  const type = classifyOpportunityType(`${title} ${summary} ${(item?.categories || []).join(' ')}`);
  return {
    _id: feedItemId(link),
    title,
    organization: sourceName,
    type,
    eligibility: 'Refer to the original notification for eligibility details.',
    deadline: null,
    publishedAt: item?.publishedAt || null,
    location: '',
    applyUrl: link,
    sourceUrl: link,
    sourceName,
    summary,
    isFeedItem: true,
    sourceType: 'feed',
  };
}

export function filterOpportunityItems(items = [], { type = 'All', q = '' } = {}) {
  const query = String(q || '').trim().toLowerCase();
  return items.filter((item) => {
    if (type && type !== 'All' && item.type !== type) return false;
    if (!query) return true;
    const searchable = [
      item.title, item.organization, item.eligibility, item.location,
      item.summary, item.type, item.sourceName,
    ].filter(Boolean).join(' ').toLowerCase();
    return searchable.includes(query);
  });
}

async function fetchSource(url, { fetcher, timeoutMs, maxItemsPerFeed }) {
  try {
    const xml = await fetchWithTimeout(url, { fetcher, timeoutMs });
    const parsed = parseFeedXml(xml);
    const sourceName = (parsed.title || hostName(url)).slice(0, 200);
    const items = parsed.items
      .filter((item) => isRelevantOpportunity(`${item.title} ${item.summary} ${(item.categories || []).join(' ')}`))
      .map((item) => mapFeedItemToOpportunity(item, { name: sourceName, url }))
      .filter(Boolean)
      .slice(0, maxItemsPerFeed);
    return { url, sourceName, status: 'ok', fetched: parsed.items.length, matched: items.length, items };
  } catch (error) {
    return {
      url, sourceName: hostName(url), status: 'error', fetched: 0, matched: 0, items: [],
      error: String(error?.message || 'Feed request failed').slice(0, 300),
    };
  }
}

function emptyStatus(configured) {
  return {
    configured, ok: false, partial: false, stale: false,
    lastAttemptAt: null, lastSuccessAt: null, sources: [], errors: [],
  };
}

/**
 * In-memory cached aggregator for optional opportunity RSS feeds.
 * A feed failure never removes cached items and never throws to the API caller.
 */
export function createOpportunityFeedService({
  urls = [], fetcher = fetch, ttlMs = 45 * 60 * 1000, timeoutMs = 8000,
  maxItemsPerFeed = 20, now = () => Date.now(),
} = {}) {
  const feedUrls = parseOpportunityFeedUrls(urls);
  const cacheTtl = Math.max(1, Number(ttlMs) || 45 * 60 * 1000);
  const state = {
    items: [],
    fetchedAt: 0,
    expiresAt: 0,
    lastSuccessAt: null,
    status: emptyStatus(feedUrls.length > 0),
  };
  let inFlight = null;

  function snapshot(extra = {}) {
    return {
      items: state.items.map((item) => ({ ...item })),
      status: {
        ...state.status,
        configured: feedUrls.length > 0,
        cached: Boolean(state.fetchedAt && now() < state.expiresAt),
        ...extra,
      },
    };
  }

  async function refresh() {
    const attemptAt = new Date(now()).toISOString();
    const results = await Promise.all(feedUrls.map((url) => fetchSource(url, {
      fetcher, timeoutMs, maxItemsPerFeed,
    })));
    const successful = results.filter((result) => result.status === 'ok');
    if (successful.length > 0) {
      const seen = new Set();
      const merged = [];
      for (const result of successful) {
        for (const item of result.items) {
          if (seen.has(item.sourceUrl)) continue;
          seen.add(item.sourceUrl);
          merged.push(item);
        }
      }
      merged.sort((a, b) => {
        const aTime = a.publishedAt ? new Date(a.publishedAt).getTime() : 0;
        const bTime = b.publishedAt ? new Date(b.publishedAt).getTime() : 0;
        return bTime - aTime;
      });
      state.items = merged;
      state.fetchedAt = now();
      state.expiresAt = state.fetchedAt + cacheTtl;
      state.lastSuccessAt = attemptAt;
    } else {
      state.expiresAt = now() + Math.min(cacheTtl, 60_000);
    }
    state.status = {
      configured: true,
      ok: successful.length === feedUrls.length,
      partial: successful.length > 0 && successful.length < feedUrls.length,
      stale: successful.length === 0 && state.items.length > 0,
      lastAttemptAt: attemptAt,
      lastSuccessAt: state.lastSuccessAt,
      sources: results.map(({ items: _items, ...meta }) => meta),
      errors: results
        .filter((result) => result.status === 'error')
        .map((result) => ({ sourceName: result.sourceName, url: result.url, error: result.error })),
    };
  }

  async function getItems({ force = false } = {}) {
    if (!feedUrls.length) return snapshot();
    const current = now();
    if (!force && state.expiresAt && current < state.expiresAt) {
      return snapshot({ cached: Boolean(state.fetchedAt) });
    }
    if (!inFlight) {
      inFlight = refresh().finally(() => { inFlight = null; });
    }
    await inFlight;
    return snapshot();
  }

  function getStatus() {
    return snapshot().status;
  }

  return {
    getItems,
    getStatus,
    refresh: () => getItems({ force: true }),
    configured: feedUrls.length > 0,
    urls: feedUrls,
  };
}
