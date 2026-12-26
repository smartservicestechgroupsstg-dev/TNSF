import { applyEnv, config } from './config.js';
import { withDatabase } from './db.js';
import app, { refreshScienceFeeds, refreshOpenAlexJournals } from './app.js';

const SERVICE = 'tnsf-science-platform-api';
const UPLOAD_NAME = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.[a-z0-9]{2,5}$/i;

function jsonResponse(payload, status = 200, origin = '') {
  const headers = new Headers({ 'content-type': 'application/json; charset=utf-8' });
  applySecurityHeaders(headers);
  applyCorsHeaders(headers, origin);
  return new Response(JSON.stringify(payload), { status, headers });
}

function applySecurityHeaders(headers) {
  headers.set('x-content-type-options', 'nosniff');
  headers.set('x-frame-options', 'DENY');
  headers.set('referrer-policy', 'no-referrer');
}

function allowedOrigin(origin) {
  return Boolean(origin) && config.allowedOrigins.includes(origin);
}

function applyCorsHeaders(headers, origin) {
  if (!origin) return;
  headers.set('access-control-allow-origin', origin);
  headers.append('vary', 'Origin');
}

function preflight(request, origin) {
  const requestedHeaders = request.headers.get('access-control-request-headers');
  const headers = new Headers();
  applySecurityHeaders(headers);
  headers.set('access-control-allow-origin', origin);
  headers.set('vary', 'Origin');
  headers.set('access-control-allow-methods', 'GET,HEAD,PUT,PATCH,POST,DELETE');
  headers.set('access-control-allow-headers', requestedHeaders || 'Content-Type, Authorization');
  headers.set('access-control-max-age', '86400');
  return new Response(null, { status: 204, headers });
}

function withCors(response, origin) {
  if (!origin) return response;
  const headers = new Headers(response.headers);
  applyCorsHeaders(headers, origin);
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

function originRejected() {
  return new Response(JSON.stringify({ error: 'Origin not allowed by CORS' }), {
    status: 403,
    headers: { 'content-type': 'application/json; charset=utf-8', 'x-content-type-options': 'nosniff' },
  });
}

async function serveUpload(request, env) {
  const url = new URL(request.url);
  let name = '';
  try { name = decodeURIComponent(url.pathname.slice('/uploads/'.length)); } catch { name = ''; }
  if (!UPLOAD_NAME.test(name)) return jsonResponse({ error: 'Not found' }, 404);
  const bucket = env?.UPLOADS;
  if (!bucket || typeof bucket.get !== 'function') return jsonResponse({ error: 'File storage is not configured yet.' }, 503);
  const object = await bucket.get(name);
  if (!object) return jsonResponse({ error: 'Not found' }, 404);
  const headers = new Headers();
  headers.set('content-type', object.httpMetadata?.contentType || 'application/octet-stream');
  headers.set('cache-control', 'public, max-age=31536000, immutable');
  headers.set('cross-origin-resource-policy', 'cross-origin');
  headers.set('x-content-type-options', 'nosniff');
  if (object.httpEtag) headers.set('etag', object.httpEtag);
  if (typeof object.size === 'number') headers.set('content-length', String(object.size));
  return new Response(request.method === 'HEAD' ? null : object.body, { status: 200, headers });
}

async function handleRequest(request, env) {
  applyEnv(env);
  const url = new URL(request.url);
  const method = request.method.toUpperCase();
  const origin = request.headers.get('origin') || '';

  let early;
  if (url.pathname.startsWith('/uploads/') && (method === 'GET' || method === 'HEAD')) {
    early = await serveUpload(request, env);
  } else if (method === 'OPTIONS') {
    early = origin ? (allowedOrigin(origin) ? preflight(request, origin) : originRejected()) : jsonResponse({ error: 'Route not found' }, 404);
  } else if (origin && !allowedOrigin(origin)) {
    early = originRejected();
  }
  if (early) {
    if (url.pathname.startsWith('/uploads/')) return early;
    return withCors(early, origin && allowedOrigin(origin) ? origin : '');
  }

  try {
    return await withDatabase(env, async () => {
      const response = await app.handle(request);
      const headers = new Headers(response.headers);
      applySecurityHeaders(headers);
      applyCorsHeaders(headers, origin);
      return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
    });
  } catch (error) {
    console.error('[worker] Request failed:', error?.message || error);
    if (url.pathname === '/api/health') {
      return jsonResponse({
        status: 'degraded', service: SERVICE, dbConnected: false, database: null, time: new Date().toISOString(),
      }, 503, origin);
    }
    return jsonResponse({ error: 'Database unavailable. Please try again shortly.' }, 503, origin);
  }
}

async function runScheduled(event, env) {
  applyEnv(env);
  if (!config.liveFeedsEnabled) {
    console.log('[cron] Live feeds disabled; skipping refresh.');
    return;
  }
  const isJournalRun = String(event.cron || '').startsWith('0 */6');
  try {
    await withDatabase(env, async () => {
      if (isJournalRun) {
        if (!config.openAlexEnabled) { console.log('[cron] OpenAlex disabled; skipping journal indexing.'); return; }
        const result = await refreshOpenAlexJournals();
        console.log(`[cron] Journals: ${result?.message || 'done'}`);
      } else {
        const result = await refreshScienceFeeds();
        console.log(`[cron] Science feeds: ${result?.message || 'done'}`);
      }
    });
  } catch (error) {
    console.error('[cron] Refresh failed:', error?.message || error);
  }
}

export default {
  fetch(request, env) {
    return handleRequest(request, env);
  },
  async scheduled(event, env) {
    await runScheduled(event, env);
  },
};
