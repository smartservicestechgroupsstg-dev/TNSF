// Minimal Express-compatible application/runtime for Cloudflare Workers.
// Supports exactly the feature set used by backend/src/server.js:
//   app.get/post/patch/put/delete/use, path params, middleware + error middleware,
//   res.status().json()/end()/send(), req.body/query/params/headers/ip, rateLimit().

const JSON_BODY_LIMIT = 2 * 1024 * 1024;

function compileRoute(routePath) {
  const clean = routePath === '/' ? '/' : routePath.replace(/\/+$/, '');
  const keys = [];
  const source = clean
    .split('/')
    .map((segment) => {
      if (segment.startsWith(':')) {
        keys.push(segment.slice(1));
        return '([^/]+)';
      }
      return segment.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    })
    .join('/');
  return { regex: new RegExp('^' + source + '/?$'), keys };
}

function createResponse() {
  const headers = new Headers();
  const res = {
    statusCode: 200,
    headersSent: false,
    finished: false,
    _response: null,
    _headers: headers,
    status(code) { res.statusCode = code; return res; },
    setHeader(name, value) { headers.set(String(name), String(value)); return res; },
    getHeader(name) { return headers.get(String(name)); },
    json(data) {
      if (res.finished) return res;
      headers.set('content-type', 'application/json; charset=utf-8');
      const body = JSON.stringify(data);
      res._response = new Response(body === undefined ? null : body, { status: res.statusCode, headers });
      res.headersSent = true;
      res.finished = true;
      return res;
    },
    send(body) {
      if (res.finished) return res;
      if (body !== null && typeof body === 'object') return res.json(body);
      return res.end(body === undefined ? undefined : String(body));
    },
    end(body) {
      if (res.finished) return res;
      let payload = null;
      if (body !== undefined && body !== null && res.statusCode !== 204 && res.statusCode !== 304) {
        payload = typeof body === 'string' ? body : String(body);
        if (!headers.has('content-type')) headers.set('content-type', 'text/html; charset=utf-8');
      }
      res._response = new Response(payload, { status: res.statusCode, headers });
      res.headersSent = true;
      res.finished = true;
      return res;
    },
  };
  return res;
}

function responseError(status, error) {
  return new Response(JSON.stringify({ error }), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  });
}

async function parseBody(request, req) {
  const method = request.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD') return null;
  const contentType = (request.headers.get('content-type') || '').toLowerCase();
  if (contentType.includes('multipart/form-data')) {
    req.isMultipart = true;
    req._request = request;
    req.body = {};
    return null;
  }
  if (!contentType.includes('application/json') && !contentType.includes('+json')) {
    req.body = {};
    return null;
  }
  const declared = Number(request.headers.get('content-length') || 0);
  if (declared > JSON_BODY_LIMIT) return responseError(413, 'Request body is too large.');
  let text = '';
  try {
    text = await request.text();
  } catch {
    return responseError(400, 'Request body must be valid JSON');
  }
  if (text.length > JSON_BODY_LIMIT) return responseError(413, 'Request body is too large.');
  if (!text.trim()) { req.body = {}; return null; }
  try {
    const parsed = JSON.parse(text);
    req.body = parsed === null || typeof parsed !== 'object' ? {} : parsed;
  } catch {
    return responseError(400, 'Request body must be valid JSON');
  }
  return null;
}

async function invokeMiddleware(fn, req, res, nextBuilder, existingError) {
  let called = false;
  let error = existingError;
  let resolveNext;
  const nextPromise = new Promise((resolve) => { resolveNext = resolve; });
  const next = (err) => {
    if (called) return;
    called = true;
    error = err === undefined ? null : err;
    resolveNext();
  };
  let ret;
  try {
    ret = fn(...nextBuilder(next));
  } catch (err) {
    return { error: err };
  }
  if (ret === undefined) return { error: called ? error : existingError };
  const settled = Promise.resolve(ret).then(
    () => ({ ok: true }),
    (err) => ({ ok: false, err }),
  );
  const outcome = await Promise.race([
    nextPromise.then(() => ({ next: true })),
    settled,
  ]);
  if (called) return { error };
  if (!outcome.ok) return { error: outcome.err };
  return { error: existingError };
}

async function invokeTerminal(fn, argsBuilder, existingError) {
  let called = false;
  let error = existingError;
  const next = (err) => {
    if (called) return;
    called = true;
    error = err === undefined ? null : err;
  };
  try {
    await fn(...argsBuilder(next));
  } catch (err) {
    return { error: err };
  }
  return { error: called ? error : existingError };
}

export function createApp() {
  const stack = [];

  function addRoute(method, routePath, fns) {
    const compiled = compileRoute(routePath);
    stack.push({ type: 'route', method, routePath, ...compiled, fns });
  }

  const app = {
    get(path, ...fns) { addRoute('GET', path, fns); return app; },
    post(path, ...fns) { addRoute('POST', path, fns); return app; },
    patch(path, ...fns) { addRoute('PATCH', path, fns); return app; },
    put(path, ...fns) { addRoute('PUT', path, fns); return app; },
    delete(path, ...fns) { addRoute('DELETE', path, fns); return app; },
    use(pathOrFn, ...rest) {
      let prefix = '/';
      let fns = rest;
      if (typeof pathOrFn === 'string') prefix = pathOrFn.replace(/\/+$/, '') || '/';
      else fns = [pathOrFn, ...rest];
      stack.push({
        type: 'use',
        prefix,
        match(pathname) {
          if (prefix === '/') return true;
          return pathname === prefix || pathname.startsWith(prefix + '/');
        },
        params: {},
        fns,
      });
      return app;
    },

    async handle(request) {
      const url = new URL(request.url);
      let pathname = url.pathname || '/';
      if (pathname.length > 1) pathname = pathname.replace(/\/+$/, '') || '/';
      const method = request.method.toUpperCase();
      const lookupMethod = method === 'HEAD' ? 'GET' : method;

      const headers = {};
      for (const [key, value] of request.headers) headers[key.toLowerCase()] = value;
      const query = {};
      for (const [key, value] of url.searchParams) query[key] = value;

      const req = {
        method,
        path: pathname,
        originalUrl: request.url,
        headers,
        query,
        params: {},
        body: {},
        isMultipart: false,
        _request: request,
        ip: (headers['cf-connecting-ip'] || (headers['x-forwarded-for'] || '').split(',')[0].trim() || 'local'),
      };

      const bodyError = await parseBody(request, req);
      if (bodyError) return bodyError;

      const res = createResponse();
      let currentError = null;

      for (const layer of stack) {
        if (res.finished) break;
        let matched = false;
        if (layer.type === 'use') {
          matched = layer.match(pathname);
          req.params = {};
        } else {
          matched = layer.method === lookupMethod || (layer.method === 'GET' && method === 'HEAD');
          if (matched) {
            const m = layer.regex.exec(pathname);
            if (!m) matched = false;
            else {
              const params = {};
              layer.keys.forEach((key, index) => {
                try { params[key] = decodeURIComponent(m[index + 1]); } catch { params[key] = m[index + 1]; }
              });
              req.params = params;
            }
          }
        }
        if (!matched) continue;

        const fns = layer.fns;
        for (let i = 0; i < fns.length; i++) {
          if (res.finished) break;
          const fn = fns[i];
          const isErrorHandler = fn.length === 4;
          if (isErrorHandler && !currentError) continue;
          if (!isErrorHandler && currentError) continue;

          if (isErrorHandler) {
            const result = await invokeTerminal(
              fn,
              (next) => [currentError, req, res, next],
              currentError,
            );
            currentError = res.finished ? null : (result.error || currentError);
            if (res.finished) break;
            continue;
          }

          const isRoute = layer.type === 'route';
          const isLastRouteHandler = isRoute && i === fns.length - 1;
          const isTerminal = isLastRouteHandler || fn.length < 3;

          if (isTerminal) {
            const result = await invokeTerminal(fn, (next) => [req, res, next], null);
            if (result.error) currentError = result.error;
          } else {
            const result = await invokeMiddleware(fn, req, res, (next) => [req, res, next], null);
            if (result.error) currentError = result.error;
            if (res.finished) break;
          }
        }
      }

      if (res.finished) return res._response;

      if (currentError) {
        console.error('[worker] Unhandled error:', currentError);
        return responseError(500, 'Internal server error');
      }
      return responseError(404, 'Route not found');
    },
  };
  return app;
}

// In-memory, per-isolate approximation of express-rate-limit.
// Cloudflare may run several isolates, so this is best-effort rather than a global quota.
export function rateLimit({ windowMs, limit, keyGenerator, handler, message } = {}) {
  const hits = new Map();
  const windowMsSafe = Number(windowMs) > 0 ? Number(windowMs) : 60000;
  const max = Number(limit) > 0 ? Number(limit) : 60;

  return function rateLimitMiddleware(req, res, next) {
    const now = Date.now();
    if (hits.size > 5000) {
      for (const [key, entry] of hits) if (entry.resetAt <= now) hits.delete(key);
    }
    let key = 'local';
    try {
      key = String(keyGenerator ? keyGenerator(req) : (req.ip || 'local'));
    } catch {
      key = 'local';
    }
    let entry = hits.get(key);
    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + windowMsSafe };
      hits.set(key, entry);
    }
    entry.count += 1;
    res.setHeader('RateLimit-Limit', String(max));
    res.setHeader('RateLimit-Remaining', String(Math.max(0, max - entry.count)));
    res.setHeader('RateLimit-Reset', String(Math.ceil(entry.resetAt / 1000)));
    if (entry.count > max) {
      res.setHeader('Retry-After', String(Math.max(1, Math.ceil((entry.resetAt - now) / 1000))));
      if (typeof handler === 'function') return handler(req, res, next);
      const body = message && typeof message === 'object'
        ? message
        : { error: typeof message === 'string' ? message : 'Too many requests, please try again later.' };
      return res.status(429).json(body);
    }
    return next();
  };
}

// Placeholder for `express.json()`: the JSON body is parsed by app.handle() before routing.
export function jsonBody() {
  return (req, res, next) => next();
}
