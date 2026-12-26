import { configureModeration } from './lib/moderation.js';

function boundedNumber(value, fallback, min, max) {
  if (value === undefined || value === null || value === '') return fallback;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, parsed));
}

function enabled(value, fallback = true) {
  if (value === undefined || value === null || value === '') return fallback;
  if (typeof value === 'boolean') return value;
  return String(value).toLowerCase() !== 'false';
}

function splitList(value) {
  return String(value || '').split(',').map(item => item.trim()).filter(Boolean);
}

function buildConfig(env = {}) {
  const secret = env.JWT_SECRET || (env.NODE_ENV !== 'production' ? 'tnsf-dev-secret-change-in-production-min-32-chars' : '');
  if (!secret || secret.length < 32) {
    throw new Error('JWT_SECRET must be at least 32 characters long');
  }

  const publicSiteUrl = String(env.PUBLIC_SITE_URL || 'http://localhost:5173').replace(/\/+$/, '');
  const adminSiteUrl = String(env.ADMIN_SITE_URL || 'http://localhost:5173').replace(/\/+$/, '');
  const allowedOrigins = [...new Set([publicSiteUrl, adminSiteUrl, ...splitList(env.CORS_ORIGINS)].filter(Boolean))];

  return {
    nodeEnv: env.NODE_ENV || 'production',
    jwtSecret: secret,
    jwtExpiresIn: env.JWT_EXPIRES_IN || '8h',
    publicSiteUrl,
    adminSiteUrl,
    allowedOrigins,
    liveFeedsEnabled: enabled(env.LIVE_FEEDS_ENABLED, true),
    scienceFeedUrls: {
      nasa: env.SCIENCE_FEED_NASA_URL || 'https://www.nasa.gov/feed/',
      sciencedaily: env.SCIENCE_FEED_SCIENCEDAILY_URL || 'https://www.sciencedaily.com/rss/all.xml',
      physorg: env.SCIENCE_FEED_PHYSORG_URL || 'https://phys.org/rss-feed/',
      nature: env.SCIENCE_FEED_NATURE_URL || 'https://www.nature.com/nature.rss',
      who: env.SCIENCE_FEED_WHO_URL || 'https://www.who.int/rss-feeds/news-english.xml',
    },
    scienceFeedRefreshMinutes: boundedNumber(env.SCIENCE_FEED_REFRESH_MINUTES || 30, 30, 5, 1440),
    scienceFeedTimeoutMs: boundedNumber(env.SCIENCE_FEED_TIMEOUT_MS || 10000, 10000, 500, 30000),
    opportunityFeedUrls: env.OPPORTUNITY_FEED_URLS || '',
    opportunityFeedRefreshMinutes: boundedNumber(env.OPPORTUNITY_FEED_REFRESH_MINUTES || 45, 45, 30, 60),
    opportunityFeedTimeoutMs: boundedNumber(env.OPPORTUNITY_FEED_TIMEOUT_MS || 8000, 8000, 500, 30000),
    openAlexEnabled: enabled(env.OPENALEX_ENABLED, true),
    openAlexApiUrl: env.OPENALEX_API_URL || 'https://api.openalex.org/sources',
    openAlexApiKey: env.OPENALEX_API_KEY || '',
    openAlexMailto: env.OPENALEX_MAILTO || '',
    openAlexPages: boundedNumber(env.OPENALEX_PAGES || 2, 2, 1, 5),
    openAlexTimeoutMs: boundedNumber(env.OPENALEX_TIMEOUT_MS || 10000, 10000, 500, 30000),
    openAlexRefreshMinutes: boundedNumber(env.OPENALEX_REFRESH_MINUTES || 360, 360, 30, 1440),
    moderationExtraWords: env.MODERATION_EXTRA_WORDS || '',
    quetextApiKey: env.QUETEXT_API_KEY || '',
  };
}

// `config` is a single mutable object so every module can keep importing the same reference while
// `applyEnv` refreshes its values from the Worker bindings/secrets for each request.
export const config = buildConfig(process.env);

export function applyEnv(env = {}) {
  const source = { ...process.env };
  for (const [key, value] of Object.entries(env || {})) {
    if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') source[key] = String(value);
  }
  Object.assign(config, buildConfig(source));
  configureModeration(config.moderationExtraWords);
  return config;
}

export function getConfig(env = process.env) {
  return buildConfig(env);
}
