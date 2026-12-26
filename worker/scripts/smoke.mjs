// Local/remote read-only smoke test for the TNSF Worker API.
// Usage: node scripts/smoke.mjs [baseUrl] [--write]
// Env: TNSF_ADMIN_EMAIL, TNSF_ADMIN_PASSWORD (never hard-code credentials in files).
const base = (process.argv[2] || 'http://127.0.0.1:8787').replace(/\/$/, '');
const allowWrite = process.argv.includes('--write');
const adminEmail = process.env.TNSF_ADMIN_EMAIL || '';
const adminPassword = process.env.TNSF_ADMIN_PASSWORD || '';

let pass = 0, fail = 0;
function check(name, cond, detail = '') {
  if (cond) { pass++; console.log(`PASS ${name}`); }
  else { fail++; console.log(`FAIL ${name} ${detail}`); }
}
async function waitForUp(timeoutMs = 60000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const r = await fetch(`${base}/api/health`);
      if (r.status) return true;
    } catch {}
    await new Promise(r => setTimeout(r, 1500));
  }
  return false;
}
async function req(method, path, { token, body, headers = {}, origin } = {}) {
  const h = { ...headers };
  if (token) h.authorization = `Bearer ${token}`;
  if (origin) h.origin = origin;
  let payload = body;
  if (body !== undefined && !(body instanceof FormData) && typeof body !== 'string') {
    h['content-type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const res = await fetch(`${base}${path}`, { method, headers: h, body: payload });
  const text = await res.text();
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch {}
  return { status: res.status, json, text, headers: res.headers };
}

if (!(await waitForUp())) { console.error('Server did not start'); process.exit(2); }

const health = await req('GET', '/api/health');
check('health 200 + db connected', health.status === 200 && health.json?.dbConnected === true, `${health.status} ${health.text.slice(0, 200)}`);

const apiIndex = await req('GET', '/api');
check('api index', apiIndex.status === 200 && Array.isArray(apiIndex.json?.routes) && apiIndex.json.routes.length > 30);

const pub = await req('GET', '/');
check('root service info', pub.status === 200 && pub.json?.service === 'tnsf-science-platform-api');

const articles = await req('GET', '/api/articles?limit=2');
check('articles list', articles.status === 200 && Array.isArray(articles.json?.items) && typeof articles.json.total === 'number', `${articles.status} ${articles.text.slice(0, 200)}`);
if (articles.json?.items?.[0]?.slug) {
  const one = await req('GET', `/api/articles/${articles.json.items[0].slug}`);
  check('article by slug', one.status === 200 && one.json?.article?.slug === articles.json.items[0].slug, `${one.status}`);
}

for (const path of [
  '/api/issues', '/api/science-feed', '/api/opportunities', '/api/journals', '/api/live-sessions',
  '/api/videos', '/api/contests', '/api/community/posts', '/api/notifications', '/api/programs',
  '/api/projects', '/api/press-releases', '/api/homepage', '/api/academy-profiles', '/api/headlines',
]) {
  const r = await req('GET', path);
  check(`GET ${path}`, r.status === 200 && r.json && !r.json.error, `${r.status} ${r.text.slice(0, 160)}`);
}

const notFound = await req('GET', '/api/does-not-exist');
check('unknown API route 404 JSON', notFound.status === 404 && notFound.json?.error === 'Route not found', `${notFound.status} ${notFound.text.slice(0, 120)}`);

const badJson = await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{bad json' });
check('invalid JSON 400', badJson.status === 400 && (await badJson.json()).error === 'Request body must be valid JSON', String(badJson.status));

const pre = await req('OPTIONS', '/api/auth/login', { origin: 'https://tnsf.pages.dev', headers: { 'access-control-request-method': 'POST', 'access-control-request-headers': 'content-type,authorization' } });
check('CORS preflight allowed origin', pre.status === 204 && pre.headers.get('access-control-allow-origin') === 'https://tnsf.pages.dev', `${pre.status} ${pre.headers.get('access-control-allow-origin')}`);
const preBad = await req('OPTIONS', '/api/auth/login', { origin: 'https://evil.example' });
check('CORS preflight rejects unknown origin', preBad.status === 403, `${preBad.status}`);
const corsGet = await req('GET', '/api/health', { origin: 'https://tnsf.pages.dev' });
check('CORS header on GET', corsGet.headers.get('access-control-allow-origin') === 'https://tnsf.pages.dev');
const badOrigin = await req('GET', '/api/health', { origin: 'https://evil.example' });
check('unknown origin GET rejected', badOrigin.status === 403, `${badOrigin.status}`);

const unauth = await req('GET', '/api/auth/me');
check('me without token 401', unauth.status === 401 && unauth.json?.error === 'Authentication required', `${unauth.status}`);
const badToken = await req('GET', '/api/auth/me', { token: 'not-a-token' });
check('me with bad token 401', badToken.status === 401, `${badToken.status}`);

if (adminEmail && adminPassword) {
  const login = await req('POST', '/api/auth/login', { body: { email: adminEmail, password: adminPassword } });
  check('admin login', login.status === 200 && Boolean(login.json?.token) && login.json?.user?.role === 'super_admin', `${login.status} ${login.text.slice(0, 160)}`);
  if (login.json?.token) {
    const token = login.json.token;
    const me = await req('GET', '/api/auth/me', { token });
    check('admin me', me.status === 200 && me.json?.user?.email === adminEmail.toLowerCase(), `${me.status} ${me.text.slice(0, 160)}`);
    for (const path of ['/api/admin/overview', '/api/admin/users', '/api/admin/articles', '/api/admin/audit-logs', '/api/admin/programs', '/api/admin/community/posts', '/api/admin/videos', '/api/admin/members', '/api/admin/timeline', '/api/admin/academy-profiles', '/api/admin/ticker-headlines', '/api/admin/projects', '/api/admin/press-releases']) {
      const r = await req('GET', path, { token });
      check(`GET ${path}`, r.status === 200 && r.json && !r.json.error, `${r.status} ${r.text.slice(0, 160)}`);
    }
    const counts = await req('GET', '/api/admin/overview', { token });
    check('overview counts present', counts.json?.counts && typeof counts.json.counts.users === 'number', counts.text.slice(0, 160));
    const logout = await req('POST', '/api/auth/logout', { token, body: {} });
    check('logout', logout.status === 200 && logout.json?.loggedOut === true, `${logout.status} ${logout.text.slice(0, 160)}`);
    const afterLogout = await req('GET', '/api/auth/me', { token });
    check('revoked token rejected', afterLogout.status === 401 && afterLogout.json?.error === 'Session ended', `${afterLogout.status} ${afterLogout.text.slice(0, 120)}`);
  }
} else {
  console.log('SKIP admin tests (set TNSF_ADMIN_EMAIL / TNSF_ADMIN_PASSWORD)');
}

if (allowWrite) {
  console.log('--write flag is handled by scripts/smoke-write.mjs');
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
