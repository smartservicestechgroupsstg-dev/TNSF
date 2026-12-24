import { parseFeedXml, fetchWithTimeout, stripHtml } from './rssParser.js';

export const SCIENCE_CATEGORIES = [
  'Space & Astronomy', 'AI & Technology', 'Physics', 'Chemistry',
  'Biology', 'Environment', 'Experiments', 'Research',
];

export const SCIENCE_SOURCE_DEFS = [
  { key: 'nasa', name: 'NASA', defaultCategory: 'Space & Astronomy', limit: 10 },
  { key: 'sciencedaily', name: 'ScienceDaily', defaultCategory: 'Research', limit: 12 },
  { key: 'physorg', name: 'Phys.org', defaultCategory: 'Physics', limit: 12 },
  { key: 'nature', name: 'Nature', defaultCategory: 'Research', limit: 12 },
  { key: 'who', name: 'WHO', defaultCategory: 'Biology', limit: 8 },
];

const CATEGORY_PATTERNS = [
  ['Space & Astronomy', /\b(space|astronom\w*|nasa|esa|isro|planet\w*|star|stars|galax\w*|universe|cosmos|telescope|mars|moon|jupiter|saturn|asteroid\w*|comet\w*|rocket\w*|orbit\w*|astrophysic\w*|exoplanet\w*|black hole|supernova\w*|constellation\w*)\b/i],
  ['AI & Technology', /\b(artificial intelligence|machine learning|deep learning|neural network\w*|robot\w*|algorithm\w*|software|computing|computer\w*|quantum comput\w*|semiconductor\w*|microchip\w*|cyber\w*|data science|chatbot\w*|large language model\w*|llm|autonomous|drone\w*|technolog\w*)\b/i],
  ['Physics', /\b(physic\w*|quantum|particle\w*|photon\w*|laser\w*|gravity|gravitational|relativity|superconduct\w*|magnet\w*|optic\w*|nuclear|electron\w*|plasma|thermodynamic\w*|mechanics|dark matter|dark energy|string theory)\b/i],
  ['Chemistry', /\b(chemis\w*|molecul\w*|atom\w*|catalyst\w*|polymer\w*|compound\w*|chemical reaction\w*|nanomaterial\w*|electrochem\w*|biochem\w*|crystal\w*|isotope\w*|periodic table)\b/i],
  ['Biology', /\b(biolog\w*|health|medic\w*|disease\w*|virus\w*|bacteri\w*|gene|genes|genom\w*|cell|cellular|dna|rna|vaccine\w*|cancer|brain|neuro\w*|immun\w*|protein\w*|evolution\w*|species|plant\w*|animal\w*|microb\w*|clinical|patient\w*|infect\w*|epidemi\w*|who)\b/i],
  ['Environment', /\b(climate|environment\w*|ecolog\w*|biodiversity|ocean\w*|earth|pollut\w*|conservation|weather|glacier\w*|carbon|ecosystem\w*|sustainab\w*|wildlife|forest\w*|water quality|air quality|emission\w*|renewable|solar energy|biodivers\w*)\b/i],
  ['Experiments', /\b(experiment\w*|lab test\w*|prototype\w*|demonstrat\w*|hands-on|classroom|science kit|field test\w*|trial\w*)\b/i],
];

export function scienceSourcesFromConfig(config) {
  if (!config?.liveFeedsEnabled) return [];
  const urls = config.scienceFeedUrls || {};
  return SCIENCE_SOURCE_DEFS
    .map((def) => ({ ...def, url: String(urls[def.key] || '').trim() }))
    .filter((source) => /^https?:\/\//i.test(source.url));
}

export function mapScienceCategory(text, fallback = 'Research') {
  const haystack = String(text || '');
  for (const [category, pattern] of CATEGORY_PATTERNS) {
    if (pattern.test(haystack)) return category;
  }
  return SCIENCE_CATEGORIES.includes(fallback) ? fallback : 'Research';
}

export function normalizeScienceItem(item, source) {
  const title = stripHtml(item?.title || '').slice(0, 300).trim();
  const link = String(item?.link || '').trim().slice(0, 500);
  if (!title || !/^https?:\/\//i.test(link)) return null;
  const summary = stripHtml(item?.summary || item?.description || item?.title || '').slice(0, 3000);
  const publisher = String(source?.name || 'External feed').trim().slice(0, 180);
  const published = item?.publishedAt ? new Date(item.publishedAt) : new Date();
  const publishedAt = Number.isNaN(published.getTime()) ? new Date() : published;
  return {
    title,
    summary,
    category: mapScienceCategory(`${title} ${summary} ${(item?.categories || []).join(' ')}`, source?.defaultCategory),
    publisher,
    sourceUrl: link,
    publishedAt,
    feedSource: String(source?.key || 'feed').slice(0, 120),
    isFeedItem: true,
  };
}

function hostName(url) {
  try { return new URL(url).hostname.replace(/^www\./i, ''); } catch { return 'External feed'; }
}

/**
 * Fetches every configured source in parallel, then upserts live feed items
 * into science_items. A failing source leaves its previous database rows in place.
 */
export async function syncScienceFeeds({
  queryFn, sources = [], fetcher = fetch, timeoutMs = 8000, now = () => new Date(),
} = {}) {
  if (typeof queryFn !== 'function') throw new Error('queryFn is required');
  if (!sources.length) {
    return {
      ok: false, partial: false, totalFetched: 0, totalWritten: 0, sources: [],
      completedAt: now().toISOString(), message: 'No live science feed sources are configured.',
    };
  }

  const results = await Promise.all(sources.map(async (source) => {
    const base = { key: source.key, name: source.name, url: source.url };
    try {
      const xml = await fetchWithTimeout(source.url, { fetcher, timeoutMs });
      const parsed = parseFeedXml(xml);
      const sourceName = source.name || parsed.title || hostName(source.url);
      const items = parsed.items
        .map((item) => normalizeScienceItem(item, { ...source, name: sourceName }))
        .filter(Boolean)
        .sort((a, b) => b.publishedAt.getTime() - a.publishedAt.getTime())
        .slice(0, source.limit || 12);
      let written = 0;
      for (const item of items) {
        const saved = await queryFn(`
          INSERT INTO science_items
            (title, summary, category, publisher, source_url, published_at, trending,
             is_sample_data, is_feed_item, feed_source)
          VALUES ($1,$2,$3,$4,$5,$6,FALSE,FALSE,TRUE,$7)
          ON CONFLICT (source_url) DO UPDATE SET
            title = EXCLUDED.title, summary = EXCLUDED.summary, category = EXCLUDED.category,
            publisher = EXCLUDED.publisher, published_at = EXCLUDED.published_at,
            is_sample_data = FALSE, is_feed_item = TRUE, feed_source = EXCLUDED.feed_source,
            updated_at = NOW()
          WHERE science_items.is_feed_item = TRUE OR science_items.is_sample_data = TRUE
          RETURNING id`,
        [item.title, item.summary, item.category, item.publisher, item.sourceUrl,
          item.publishedAt, item.feedSource]);
        if (saved?.rowCount) written += 1;
      }
      if (items.length) {
        await queryFn(`
          DELETE FROM science_items
           WHERE is_feed_item = TRUE AND feed_source = $1
             AND NOT (source_url = ANY($2::text[]))`,
        [source.key, items.map((item) => item.sourceUrl)]);
      }
      return { ...base, status: 'ok', fetched: items.length, written };
    } catch (error) {
      return {
        ...base, status: 'error', fetched: 0, written: 0,
        error: String(error?.message || 'Feed request failed').slice(0, 300),
      };
    }
  }));

  const failures = results.filter((result) => result.status === 'error');
  const successes = results.filter((result) => result.status === 'ok');
  return {
    ok: failures.length === 0,
    partial: successes.length > 0 && failures.length > 0,
    totalFetched: successes.reduce((sum, result) => sum + result.fetched, 0),
    totalWritten: successes.reduce((sum, result) => sum + result.written, 0),
    sources: results,
    completedAt: now().toISOString(),
    message: failures.length === 0
      ? 'Live science feeds refreshed.'
      : successes.length
        ? 'Some live science feeds could not be reached; existing items were kept.'
        : 'Live science feeds could not be reached. Existing items were kept.',
  };
}
