// Local "development mode" auth flow smoke test for the TNSF Worker API.
// Verifies the email-verification and password-reset token lifecycle that is exposed
// through *_tokenPreview fields when NODE_ENV !== 'production' (the Worker returns
// those previews instead of sending email; no mail provider is configured yet).
//
// MUST run against a disposable local server started with NODE_ENV=development/test:
//   wrangler dev -c .wrangler-test.jsonc --port 8793 --var NODE_ENV:development
// Usage: node scripts/smoke-auth-dev.mjs [baseUrl]
const base = (process.argv[2] || 'http://127.0.0.1:8793').replace(/\/$/, '');
if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(base)) {
  console.error('Refusing to run against a non-local URL:', base);
  process.exit(2);
}

const ts = Date.now();
let pass = 0, fail = 0;
function check(name, cond, detail = '') {
  if (cond) { pass++; console.log(`PASS ${name}`); }
  else { fail++; console.log(`FAIL ${name} ${String(detail).slice(0, 300)}`); }
}
async function req(method, path, { token, body, headers = {} } = {}) {
  const h = { ...headers };
  if (token) h.authorization = `Bearer ${token}`;
  let payload = body;
  if (body !== undefined && typeof body !== 'string') {
    h['content-type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const res = await fetch(`${base}${path}`, { method, headers: h, body: payload });
  const text = await res.text();
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch {}
  return { status: res.status, json, text };
}
const TOKEN_RE = /^[0-9a-f]{48}$/;

const health = await req('GET', '/api/health');
check('health 200 + db connected', health.status === 200 && health.json?.dbConnected === true, health.text);

// --- registration issues an email verification token ---
const email = `qa.auth.${ts}@tnsf.test`;
const password = 'QaAuthPass#2026';
const register = await req('POST', '/api/auth/register', {
  body: { name: 'QA Auth User', email, password, institution: 'QA Institute', district: 'Coimbatore' },
});
const verifyToken = register.json?.verificationTokenPreview;
check('register 201 student', register.status === 201 && register.json?.user?.role === 'student' && Boolean(register.json?.token), register.text);
check('register does not leak password hash', register.json && !('passwordHash' in register.json.user) && !('password_hash' in register.json.user), register.text.slice(0, 120));
check('register user.emailVerified false', register.json?.user?.emailVerified === false, register.text);
check('dev register returns verificationTokenPreview (48 hex)', typeof verifyToken === 'string' && TOKEN_RE.test(verifyToken || ''), JSON.stringify(verifyToken));
const userToken = register.json?.token;

// --- verify-email token lifecycle ---
const verifyMissing = await req('POST', '/api/auth/verify-email', { body: {} });
check('verify-email missing token 400', verifyMissing.status === 400 && verifyMissing.json?.error === 'Verification token is required', verifyMissing.text);
const verifyBogus = await req('POST', '/api/auth/verify-email', { body: { token: 'bogus-verify-token' } });
check('verify-email bogus token 400', verifyBogus.status === 400 && verifyBogus.json?.error === 'Invalid or expired verification token', verifyBogus.text);
const verifyOk = await req('POST', '/api/auth/verify-email', { body: { token: verifyToken } });
check('verify-email with preview token 200', verifyOk.status === 200 && verifyOk.json?.verified === true, verifyOk.text);
const meVerified = await req('GET', '/api/auth/me', { token: userToken });
check('me shows emailVerified true after verify', meVerified.status === 200 && meVerified.json?.user?.emailVerified === true, meVerified.text);
const verifyReuse = await req('POST', '/api/auth/verify-email', { body: { token: verifyToken } });
check('verify-email token single-use 400', verifyReuse.status === 400, verifyReuse.text);

// --- forgot-password / reset-password token lifecycle ---
const forgotMissing = await req('POST', '/api/auth/forgot-password', { body: {} });
check('forgot-password missing email 400', forgotMissing.status === 400 && forgotMissing.json?.error === 'Email is required', forgotMissing.text);
const forgotUnknown = await req('POST', '/api/auth/forgot-password', { body: { email: `nobody.${ts}@tnsf.test` } });
check('forgot-password unknown email generic 200 without preview', forgotUnknown.status === 200 && /If an account exists/.test(forgotUnknown.json?.message || '') && !('resetTokenPreview' in (forgotUnknown.json || {})), forgotUnknown.text);
const forgot1 = await req('POST', '/api/auth/forgot-password', { body: { email } });
const resetToken1 = forgot1.json?.resetTokenPreview;
check('forgot-password known email 200 with resetTokenPreview', forgot1.status === 200 && /If an account exists/.test(forgot1.json?.message || '') && typeof resetToken1 === 'string' && TOKEN_RE.test(resetToken1 || ''), JSON.stringify(resetToken1));
const resetBogus = await req('POST', '/api/auth/reset-password', { body: { token: 'bogus-reset-token', newPassword: 'QaAuthNew#2026' } });
check('reset-password bogus token 400', resetBogus.status === 400 && resetBogus.json?.error === 'Invalid or expired reset token', resetBogus.text);
const forgot2 = await req('POST', '/api/auth/forgot-password', { body: { email } });
const resetToken2 = forgot2.json?.resetTokenPreview;
check('second forgot-password issues a new token', forgot2.status === 200 && typeof resetToken2 === 'string' && TOKEN_RE.test(resetToken2 || '') && resetToken2 !== resetToken1, JSON.stringify(resetToken2));
const resetOldToken = await req('POST', '/api/auth/reset-password', { body: { token: resetToken1, newPassword: 'QaAuthNew#2026' } });
check('superseded reset token rejected 400', resetOldToken.status === 400, resetOldToken.text);
const resetShortPass = await req('POST', '/api/auth/reset-password', { body: { token: resetToken2, newPassword: 'short' } });
check('reset-password newPassword under 8 chars 400', resetShortPass.status === 400 && /Valid reset token and new password/.test(resetShortPass.json?.error || ''), resetShortPass.text);
const newPassword = 'QaAuthNew#2026';
const resetOk = await req('POST', '/api/auth/reset-password', { body: { token: resetToken2, newPassword } });
check('reset-password with latest token 200', resetOk.status === 200 && resetOk.json?.reset === true, resetOk.text);
const resetReuse = await req('POST', '/api/auth/reset-password', { body: { token: resetToken2, newPassword: 'QaAuthThird#2026' } });
check('reset token single-use 400', resetReuse.status === 400, resetReuse.text);
const loginOld = await req('POST', '/api/auth/login', { body: { email, password } });
check('login with old password 401', loginOld.status === 401 && loginOld.json?.error === 'Invalid email or password', loginOld.text);
const loginNew = await req('POST', '/api/auth/login', { body: { email, password: newPassword } });
check('login with new password 200', loginNew.status === 200 && Boolean(loginNew.json?.token) && loginNew.json?.user?.emailVerified === true, loginNew.text);
const meAfterReset = await req('GET', '/api/auth/me', { token: loginNew.json?.token });
check('me after reset keeps verified flag and profile', meAfterReset.status === 200 && meAfterReset.json?.user?.emailVerified === true && meAfterReset.json?.user?.email === email, meAfterReset.text);

console.log(`\nMarker data created in local DB: ts=${ts}, user=${email}`);
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
