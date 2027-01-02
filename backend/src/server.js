import { registerQuizzes } from './quizzes.js';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { pool, query, checkDatabaseConnection, closeDatabase } from './db.js';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { hashPassword, verifyPassword } from './password.js';
import jwt from 'jsonwebtoken';
import multer from 'multer';
import { z } from 'zod';
import { config } from './config.js';
import { normalizeDeadline, normalizeSessionDateTime } from './dateInput.js';
import { ACCOUNT_ROLES, PUBLIC_REGISTRATION_ROLES } from './models.js';
import { recordAudit, requireAuth, requireRole, optionalAuth } from './middleware.js';
import { createScreening } from './screening.js';
import { scanQuetext } from './quetext.js';
import { checkSubmission, contentKey, manuscriptWordCount } from './submissionCheck.js';
import { moderateFields, filterText } from './moderation.js';
import { scienceSourcesFromConfig, syncScienceFeeds } from './liveScience.js';
import { createOpportunityFeedService, filterOpportunityItems, parseOpportunityFeedUrls } from './liveOpportunities.js';
import { createPressFeedService, filterPressItems, parsePressFeedUrls } from './livePress.js';
import { parseYouTubeUrl } from './videoUrl.js';
import { parseDriveManuscriptUrl, fetchDriveManuscriptText } from './manuscriptDrive.js';
import { syncOpenAlexJournals } from './openAlexJournals.js';
import {
  APPROVAL_MODULES, approvalModule, defaultAutoApprove, resolveCreateReviewState,
  pendingCountSelect, pendingListSql, approveAllSql, approveOneSql, rejectOneSql,
} from './approval.js';

const scienceSources = scienceSourcesFromConfig(config);
const opportunityFeedService = createOpportunityFeedService({
  urls: config.liveFeedsEnabled ? parseOpportunityFeedUrls(config.opportunityFeedUrls) : [],
  ttlMs: config.opportunityFeedRefreshMinutes * 60 * 1000,
  timeoutMs: config.opportunityFeedTimeoutMs,
});
const pressFeedService = createPressFeedService({
  urls: config.liveFeedsEnabled ? parsePressFeedUrls(config.pressFeedUrls) : [],
  ttlMs: config.pressFeedRefreshMinutes * 60 * 1000,
  timeoutMs: config.pressFeedTimeoutMs,
});
const feedState = {
  science: null,
  journals: null,
};

async function refreshScienceFeeds() {
  if (!config.liveFeedsEnabled) {
    return {
      ok: false, partial: false, totalFetched: 0, totalWritten: 0, sources: [],
      completedAt: new Date().toISOString(),
      message: 'Live feeds are disabled (LIVE_FEEDS_ENABLED=false).',
    };
  }
  const result = await syncScienceFeeds({
    queryFn: query, sources: scienceSources, timeoutMs: config.scienceFeedTimeoutMs,
  });
  feedState.science = result;
  return result;
}

async function refreshOpenAlexJournals() {
  if (!config.liveFeedsEnabled || !config.openAlexEnabled) {
    return {
      ok: false, totalFetched: 0, totalWritten: 0, completedAt: new Date().toISOString(),
      message: 'OpenAlex journal sync is disabled by environment settings.',
    };
  }
  const result = await syncOpenAlexJournals({
    queryFn: query, apiUrl: config.openAlexApiUrl, apiKey: config.openAlexApiKey,
    mailto: config.openAlexMailto, pages: config.openAlexPages,
    timeoutMs: config.openAlexTimeoutMs,
  });
  feedState.journals = result;
  return result;
}

const incomingDir = path.join(config.uploadDir, '.incoming');
fs.mkdirSync(incomingDir, { recursive: true });

const contentExtensions = new Map([
  ['application/pdf', '.pdf'],
  ['image/jpeg', '.jpg'],
  ['image/png', '.png'],
  ['image/webp', '.webp'],
  ['image/gif', '.gif'],
  ['application/msword', '.doc'],
  ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', '.docx'],
  ['text/plain', '.txt'],
]);
const contentUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, incomingDir),
    filename: (_req, file, cb) => cb(null, crypto.randomUUID() + (contentExtensions.get(file.mimetype) || '.bin')),
  }),
  limits: { fileSize: 15 * 1024 * 1024, files: 2, fields: 30, fieldSize: 100000 },
  fileFilter: (_req, file, cb) => contentExtensions.has(file.mimetype)
    ? cb(null, true)
    : cb(new Error('Unsupported file type')),
});
const contentUploadFields = contentUpload.fields([
  { name: 'coverImage', maxCount: 1 },
  { name: 'attachment', maxCount: 1 },
]);

const uuidSchema = z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
const deadlineDateSchema = z.string().trim()
  .refine((value) => normalizeDeadline(value) !== null, { message: 'Invalid deadline date or timestamp' })
  .transform((value) => normalizeDeadline(value));
const sessionDateTimeSchema = z.string().trim()
  .refine((value) => normalizeSessionDateTime(value) !== null, { message: 'Invalid session date or time' })
  .transform((value) => normalizeSessionDateTime(value));

function uploadedFiles(req) {
  return req.files ? Object.values(req.files).flat() : [];
}

async function persistUploads(req) {
  const stored = {};
  for (const [field, list] of Object.entries(req.files || {})) {
    const file = list[0];
    if (!file) continue;
    const destination = path.join(config.uploadDir, file.filename);
    await fs.promises.rename(file.path, destination);
    stored[field] = `/uploads/${file.filename}`;
  }
  return stored;
}

async function cleanupIncomingUploads(req) {
  for (const file of uploadedFiles(req)) {
    await fs.promises.rm(file.path, { force: true }).catch(() => {});
  }
}

async function cleanupStoredUploads(urls) {
  for (const url of urls) {
    if (typeof url === 'string' && url.startsWith('/uploads/')) {
      await fs.promises.rm(path.join(config.uploadDir, path.basename(url)), { force: true }).catch(() => {});
    }
  }
}

function uploadedUrl(req, field, existing = '') {
  const file = req.files?.[field]?.[0];
  return file ? `/uploads/${file.filename}` : existing;
}

const optionalDateOnly = z.preprocess(
  value => (value === '' || value === null || value === undefined ? null : value),
  z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD dates').nullable().optional(),
);

const optionalInteger = (min, max) => z.preprocess(value => {
  if (value === '' || value === null || value === undefined) return null;
  return Number(value);
}, z.number().int().min(min).max(max).nullable().optional());

function memberName(req) {
  return filterText(req.user.name).text || 'Member';
}

// --- APPROVAL WORKFLOW HELPERS ---
async function isAutoApprove(moduleKey) {
  try {
    const result = await query('SELECT auto_approve FROM approval_settings WHERE module = $1', [moduleKey]);
    if (result.rowCount) return Boolean(result.rows[0].auto_approve);
  } catch (error) {
    if (error?.code !== '42P01') throw error;
  }
  return defaultAutoApprove(moduleKey);
}

async function ensureApprovalSettings() {
  const values = [];
  const params = [];
  for (const definition of APPROVAL_MODULES) {
    values.push(`($${params.length + 1}, $${params.length + 2})`);
    params.push(definition.key, definition.defaultAutoApprove);
  }
  await query(
    `INSERT INTO approval_settings (module, auto_approve)
     VALUES ${values.join(', ')}
     ON CONFLICT (module) DO NOTHING`,
    params,
  );
}

async function pendingCounts() {
  const result = await query(`SELECT ${pendingCountSelect()}`);
  return result.rows[0] || {};
}

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', config.trustProxy);
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));

const origins = [config.publicSiteUrl, config.adminSiteUrl].filter(Boolean);
app.use(
  cors({
    origin(origin, cb) {
      if (!origin || origins.includes(origin)) return cb(null, true);
      return cb(new Error('Origin not allowed by CORS'));
    },
  })
);
app.use(express.json({ limit: '2mb' }));
app.use('/uploads', express.static(config.uploadDir));

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) =>
    res.status(429).json({ error: 'Too many authentication attempts. Please try again in 15 minutes.' }),
});
app.use('/api/auth/login', authLimiter);
app.use('/api/auth/register', authLimiter);

function signToken(user) {
  return jwt.sign(
    { sub: String(user._id), role: user.role },
    config.jwtSecret,
    { jwtid: crypto.randomUUID(), expiresIn: config.jwtExpiresIn, issuer: 'tnsf-science-platform-api', audience: 'tnsf-platform' }
  );
}

function voterKey(req) {
  const ip = req.headers['x-forwarded-for'] || req.ip || 'local';
  const ua = req.headers['user-agent'] || 'browser';
  return crypto.createHash('sha256').update(`${ip}|${ua}`).digest('hex');
}

function communityVoterKey(req) {
  return `user:${req.user._id}`;
}

app.get('/', (_req, res) =>
  res.json({ status: 'ok', service: 'tnsf-science-platform-api', api: '/api', version: '2.0.0' })
);

app.get('/api', (_req, res) =>
  res.json({
    status: 'ok',
    service: 'tnsf-science-platform-api',
    version: '2.0.0',
    routes: [
      'GET /api/health',
      'POST /api/auth/register',
      'POST /api/auth/login',
      'POST /api/auth/logout',
      'GET /api/auth/me',
      'PATCH /api/auth/me',
      'POST /api/auth/forgot-password',
      'POST /api/auth/reset-password',
      'POST /api/auth/verify-email',
      'GET /api/articles',
      'GET /api/articles/:slug',
      'GET /api/issues',
      'GET /api/science-feed',
      'GET /api/opportunities',
      'GET /api/journals',
      'GET /api/live-sessions',
      'POST /api/live-sessions/:id/register',
      'GET /api/videos',
      'POST /api/videos',
      'POST /api/videos/:id/like',
      'POST /api/videos/:id/share',
      'POST /api/videos/:id/comments',
      'POST /api/videos/:id/report',
      'GET /api/contests',
      'POST /api/contests/:id/vote',
      'GET /api/community/posts',
      'POST /api/community/posts',
      'POST /api/community/posts/:id/like',
      'POST /api/community/posts/:id/share',
      'POST /api/community/posts/:id/comments',
      'POST /api/community/posts/:id/report',
      'GET /api/notifications',
      'GET /api/programs',
      'GET /api/projects',
      'GET /api/press-releases',
      'GET /api/press-releases/:slug',
      'GET /api/homepage',
      'GET /api/academy-profiles',
      'GET /api/headlines',
      'GET /api/admin/*',
      'POST /api/screening/check',
    ],
  })
);

app.get('/api/health', async (_req, res) => {
  let postgresConnected = false;
  let database = null;
  try {
    const result = await checkDatabaseConnection();
    postgresConnected = true;
    database = result.database;
  } catch (error) {
    console.warn('[health] PostgreSQL check failed:', error.message);
  }
  res.status(postgresConnected ? 200 : 503).json({
    status: postgresConnected ? 'ok' : 'degraded',
    service: 'tnsf-science-platform-api',
    dbConnected: postgresConnected,
    database,
    time: new Date().toISOString(),
  });
});

// --- AUTHENTICATION (6 roles, non-privileged public signup, forgot/reset, verification) ---
const registerSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().email().max(254),
  password: z.string().min(8).max(200),
  role: z.enum(['student', 'teacher', 'researcher', 'educationalist']).optional().default('student'),
  institution: z.string().max(200).optional().default(''),
  district: z.string().max(120).optional().default(''),
  qualifications: z.string().max(500).optional().default(''),
  bio: z.string().max(1000).optional().default(''),
});

const userSelect = `
  id AS "_id", name, email, role, active,
  email_verified AS "emailVerified",
  profile_verified AS "profileVerified",
  approval_status AS "approvalStatus",
  institution, district, bio, qualifications,
  last_login_at AS "lastLoginAt",
  created_at AS "createdAt",
  updated_at AS "updatedAt"
`;

app.post('/api/auth/register', moderateFields(['bio']), async (req, res, next) => {
  try {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid registration details', details: parsed.error.issues });
    const email = parsed.data.email.toLowerCase();
    const safeRole = PUBLIC_REGISTRATION_ROLES.includes(parsed.data.role) ? parsed.data.role : 'student';
    const rawVerifyToken = crypto.randomBytes(24).toString('hex');
    const verifyHash = crypto.createHash('sha256').update(rawVerifyToken).digest('hex');
    const passwordHash = await hashPassword(parsed.data.password);
    const usersAutoApprove = await isAutoApprove('users');
    const approvalStatus = usersAutoApprove ? 'approved' : 'pending';
    const result = await query(
      `INSERT INTO users
        (name, email, password_hash, role, active, email_verified,
         email_verification_token_hash, profile_verified, institution, district,
         qualifications, bio, approval_status)
       VALUES ($1,$2,$3,$4,TRUE,FALSE,$5,FALSE,$6,$7,$8,$9,$10)
       RETURNING ${userSelect}`,
      [parsed.data.name, email, passwordHash, safeRole, verifyHash, parsed.data.institution,
       parsed.data.district, parsed.data.qualifications, parsed.data.bio, approvalStatus],
    );
    const user = result.rows[0];
    await recordAudit(req, 'USER_REGISTERED', 'User', user._id, `Registered ${email} as ${safeRole}${approvalStatus === 'pending' ? ' (awaiting approval)' : ''}`);
    res.status(201).json({
      token: approvalStatus === 'approved' ? signToken(user) : undefined,
      user: {
        id: String(user._id), name: user.name, email: user.email, role: user.role,
        emailVerified: user.emailVerified, profileVerified: user.profileVerified,
        approvalStatus: user.approvalStatus,
        institution: user.institution, district: user.district,
      },
      approvalRequired: approvalStatus === 'pending',
      message: approvalStatus === 'pending'
        ? 'Account created. An administrator must approve it before you can sign in.'
        : 'Account created.',
      verificationTokenPreview: config.nodeEnv !== 'production' ? rawVerifyToken : undefined,
    });
  } catch (e) {
    if (e.code === '23505') return res.status(409).json({ error: 'An account with this email already exists' });
    next(e);
  }
});

app.post('/api/auth/verify-email', async (req, res, next) => {
  try {
    const rawToken = String(req.body?.token || '').trim();
    if (!rawToken) return res.status(400).json({ error: 'Verification token is required' });
    const hash = crypto.createHash('sha256').update(rawToken).digest('hex');
    const result = await query(
      `UPDATE users SET email_verified = TRUE, email_verification_token_hash = NULL,
         updated_at = NOW()
       WHERE email_verification_token_hash = $1 RETURNING id`,
      [hash],
    );
    if (!result.rowCount) return res.status(400).json({ error: 'Invalid or expired verification token' });
    res.json({ verified: true, message: 'Email address verified.' });
  } catch (e) { next(e); }
});

app.post('/api/auth/login', async (req, res, next) => {
  try {
    const parsed = z.object({ email: z.string().email().max(254), password: z.string().min(1).max(200) }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Valid email and password are required' });
    const result = await query(`SELECT ${userSelect}, password_hash AS "passwordHash"
      FROM users WHERE email = $1 LIMIT 1`, [parsed.data.email.toLowerCase()]);
    const user = result.rows[0];
    const verified = user ? await verifyPassword(parsed.data.password, user.passwordHash) : { ok: false, needsRehash: false };
    if (!user || !verified.ok) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }
    if (user.approvalStatus === 'pending') return res.status(403).json({ error: 'Your account is awaiting administrator approval.' });
    if (user.approvalStatus === 'rejected') return res.status(403).json({ error: 'Your registration was not approved. Contact an administrator.' });
    if (!user.active) return res.status(403).json({ error: 'This account has been suspended. Contact an administrator.' });
    if (verified.needsRehash) {
      const upgradedHash = await hashPassword(parsed.data.password);
      await query('UPDATE users SET password_hash = $2, last_login_at = NOW(), updated_at = NOW() WHERE id = $1', [user._id, upgradedHash]);
    } else {
      await query('UPDATE users SET last_login_at = NOW(), updated_at = NOW() WHERE id = $1', [user._id]);
    }
    delete user.passwordHash;
    user.lastLoginAt = new Date();
    res.json({
      token: signToken(user),
      user: {
        id: String(user._id), name: user.name, email: user.email, role: user.role,
        emailVerified: user.emailVerified, profileVerified: user.profileVerified,
        approvalStatus: user.approvalStatus,
        institution: user.institution, district: user.district, bio: user.bio,
      },
    });
  } catch (e) { next(e); }
});

app.post('/api/auth/logout', requireAuth, async (req, res, next) => {
  try {
    await query(
      `INSERT INTO revoked_sessions (session_digest, expires_at)
       VALUES ($1, $2) ON CONFLICT (session_digest)
       DO UPDATE SET expires_at = EXCLUDED.expires_at`,
      [req.sessionDigest, req.sessionExpiresAt],
    );
    await recordAudit(req, 'USER_LOGOUT', 'User', req.user._id, 'Session ended');
    res.json({ loggedOut: true });
  } catch (e) { next(e); }
});

app.get('/api/auth/me', requireAuth, async (req, res, next) => {
  try {
    const result = await query(`SELECT ${userSelect} FROM users WHERE id = $1 LIMIT 1`, [req.user._id]);
    const user = result.rows[0];
    if (!user) return res.status(404).json({ error: 'User not found' });
    const areas = await query(
      'SELECT research_area FROM user_research_areas WHERE user_id = $1 ORDER BY position, research_area',
      [req.user._id],
    );
    user.researchAreas = areas.rows.map((row) => row.research_area);
    res.json({ user });
  } catch (e) { next(e); }
});

app.patch('/api/auth/me', requireAuth, moderateFields(['bio']), async (req, res, next) => {
  try {
    const parsed = z.object({
      name: z.string().trim().min(2).max(120).optional(),
      institution: z.string().max(200).optional(),
      district: z.string().max(120).optional(),
      bio: z.string().max(1000).optional(),
      qualifications: z.string().max(500).optional(),
      researchAreas: z.array(z.string().trim().min(1).max(80)).max(15).optional(),
    }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid profile update', details: parsed.error.issues });
    const fields = {
      name: 'name', institution: 'institution', district: 'district',
      bio: 'bio', qualifications: 'qualifications',
    };
    const assignments = [];
    const values = [];
    for (const [key, column] of Object.entries(fields)) {
      if (parsed.data[key] !== undefined) {
        values.push(parsed.data[key]);
        assignments.push(column + ' = $' + values.length);
      }
    }
    if (assignments.length) {
      values.push(req.user._id);
      await query(
        'UPDATE users SET ' + assignments.join(', ') + ', updated_at = NOW() WHERE id = $' + values.length,
        values,
      );
    }
    if (parsed.data.researchAreas !== undefined) {
      const client = await (await import('./db.js')).pool.connect();
      try {
        await client.query('BEGIN');
        await client.query('DELETE FROM user_research_areas WHERE user_id = $1', [req.user._id]);
        for (let i = 0; i < parsed.data.researchAreas.length; i++) {
          await client.query(
            'INSERT INTO user_research_areas (user_id, research_area, position) VALUES ($1,$2,$3)',
            [req.user._id, parsed.data.researchAreas[i], i],
          );
        }
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      } finally { client.release(); }
    }
    const result = await query(`SELECT ${userSelect} FROM users WHERE id = $1`, [req.user._id]);
    const areas = await query(
      'SELECT research_area FROM user_research_areas WHERE user_id = $1 ORDER BY position, research_area',
      [req.user._id],
    );
    res.json({ user: { ...result.rows[0], researchAreas: areas.rows.map((row) => row.research_area) } });
  } catch (e) { next(e); }
});

app.post('/api/auth/forgot-password', async (req, res, next) => {
  try {
    const email = String(req.body?.email || '').toLowerCase().trim();
    if (!email) return res.status(400).json({ error: 'Email is required' });
    const rawReset = crypto.randomBytes(24).toString('hex');
    const hash = crypto.createHash('sha256').update(rawReset).digest('hex');
    const result = await query(
      `UPDATE users SET reset_password_token_hash = $1,
         reset_password_expires_at = NOW() + INTERVAL '1 hour', updated_at = NOW()
       WHERE email = $2 RETURNING id`,
      [hash, email],
    );
    res.json({
      message: 'If an account exists for that email, password reset instructions have been issued.',
      resetTokenPreview: result.rowCount && config.nodeEnv !== 'production' ? rawReset : undefined,
    });
  } catch (e) { next(e); }
});

app.post('/api/auth/reset-password', async (req, res, next) => {
  try {
    const parsed = z.object({ token: z.string().min(8), newPassword: z.string().min(8).max(200) }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Valid reset token and new password (8+ chars) required' });
    const hash = crypto.createHash('sha256').update(parsed.data.token.trim()).digest('hex');
    const passwordHash = await hashPassword(parsed.data.newPassword);
    const result = await query(
      `UPDATE users SET password_hash = $1, reset_password_token_hash = NULL,
         reset_password_expires_at = NULL, updated_at = NOW()
       WHERE reset_password_token_hash = $2 AND reset_password_expires_at > NOW()
       RETURNING id AS "_id", email`,
      [passwordHash, hash],
    );
    const user = result.rows[0];
    if (!user) return res.status(400).json({ error: 'Invalid or expired reset token' });
    await recordAudit(req, 'PASSWORD_RESET', 'User', user._id, `Reset password for ${user.email}`);
    res.json({ reset: true, message: 'Password updated. You can now sign in.' });
  } catch (e) { next(e); }
});

// --- PUBLIC ARTICLES & ISSUES ---
app.get('/api/articles', async (req, res, next) => {
  try {
    const page = Math.max(1, Math.min(10000, Number(req.query.page) || 1));
    const limit = Math.max(1, Math.min(50, Number(req.query.limit) || 12));
    const values = [];
    const where = ["a.status = 'published'"];
    if (req.query.q) {
      values.push(String(req.query.q).slice(0, 100));
      where.push("to_tsvector('english', coalesce(a.title,'') || ' ' || coalesce(a.abstract,'')) @@ plainto_tsquery('english', $" + values.length + ")");
    }
    if (req.query.category) {
      values.push(String(req.query.category).slice(0, 100));
      where.push("a.category = $" + values.length);
    }
    if (req.query.year && String(req.query.year).length === 4 && Number.isInteger(Number(req.query.year))) {
      values.push(Number(req.query.year));
      where.push("EXTRACT(YEAR FROM a.published_at) = $" + values.length);
    }
    const whereSql = where.join(' AND ');
    const count = await query("SELECT COUNT(*)::int AS total FROM articles a WHERE " + whereSql, values);
    values.push(limit, (page - 1) * limit);
    const result = await query(`
      SELECT a.id AS "_id", a.title, a.slug, a.category, a.abstract,
             a.member_publication AS "memberPublication", a.published_at AS "publishedAt",
             a.pdf_url AS "pdfUrl", a.doi, a.license, a.status,
             a.created_at AS "createdAt", a.updated_at AS "updatedAt",
             CASE WHEN i.id IS NULL THEN NULL ELSE jsonb_build_object(
               '_id', i.id, 'title', i.title, 'magazine', i.magazine,
               'volume', i.volume, 'issueNumber', i.issue_number, 'year', i.year
             ) END AS issue,
             COALESCE((SELECT jsonb_agg(jsonb_build_object('name', au.name, 'affiliation', au.affiliation, 'email', au.email) ORDER BY au.position)
                       FROM article_authors au WHERE au.article_id = a.id), '[]'::jsonb) AS authors,
             COALESCE((SELECT jsonb_agg(k.keyword ORDER BY k.position)
                       FROM article_keywords k WHERE k.article_id = a.id), '[]'::jsonb) AS keywords,
             COALESCE((SELECT jsonb_agg(r.reference_text ORDER BY r.position)
                       FROM article_references r WHERE r.article_id = a.id), '[]'::jsonb) AS "references"
        FROM articles a LEFT JOIN issues i ON i.id = a.issue_id
       WHERE ${whereSql}
       ORDER BY a.published_at DESC NULLS LAST, a.id DESC
       LIMIT $${values.length - 1} OFFSET $${values.length}`, values);
    res.json({ items: result.rows, page, limit, total: count.rows[0].total, pages: Math.ceil(count.rows[0].total / limit) });
  } catch (e) { next(e); }
});

const journalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, limit: 10, keyGenerator: req => String(req.user._id),
  message: { error: 'Too many journal submissions. Try again in 15 minutes.' },
});
app.post('/api/articles', requireAuth, journalLimiter, async (req, res, next) => {
  try {
    const parsed = z.object({
      title: z.string().trim().min(4).max(300),
      abstract: z.string().trim().min(20).max(10000),
      manuscriptUrl: z.string().trim().min(10).max(2048),
    }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Enter a title (4–300 characters), abstract (20–10,000 characters) and a Google Drive manuscript link.' });
    const drive = parseDriveManuscriptUrl(parsed.data.manuscriptUrl);
    if (!drive.ok) return res.status(400).json({ error: drive.error });
    const manuscript = await fetchDriveManuscriptText(drive);
    if (!manuscript.ok) return res.status(manuscript.status || 422).json({ error: manuscript.error });
    const data = { title: parsed.data.title, abstract: parsed.data.abstract, fullText: manuscript.text };
    if (manuscriptWordCount(data.fullText) < 40) return res.status(422).json({ error: 'The Google Drive manuscript must contain at least 40 words.' });
    const problem = await checkSubmission(data, ['title', 'abstract', 'fullText']);
    if (problem) return res.status(422).json({ error: problem });
    const report = await scanQuetext({ owner: String(req.user._id), title: data.title, text: data.abstract + '\n\n' + data.fullText });
    if (report.status === 'pending') return res.status(409).json({ error: 'Quetext is processing this report. Wait ten seconds and select Check and submit again to resume it.' });
    if (report.status === 'too_long') return res.status(422).json({ error: 'Quetext accepts up to 50,000 words per scan.' });
    if (report.status === 'match') return res.status(422).json({
      error: report.phrase ? 'Quetext found matching text: “' + report.phrase + '”.' : 'Quetext reported text overlap. Please review the manuscript.',
      sourceUrl: report.url,
    });
    if (report.status !== 'clear') return res.status(503).json({ error: 'Quetext check unavailable. Publication is on hold. Check the account key or word quota and retry.' });
    const autoApprove = await isAutoApprove('articles');
    const status = autoApprove ? 'published' : 'pending_approval';
    const slug = 'journal-' + crypto.randomUUID();
    const created = await query(`
      WITH inserted AS (
        INSERT INTO articles
          (title, slug, category, abstract, full_text, manuscript_url, status, member_publication,
           published_at, created_by, submission_key)
        VALUES ($1, $2, 'Science', $3, $4, $5, $6, TRUE, $7, $8, $9)
        RETURNING id, slug
      )
      INSERT INTO article_authors (article_id, name, position)
      SELECT id, $10, 0 FROM inserted
      RETURNING article_id, (SELECT slug FROM inserted) AS slug`,
      [data.title, slug, data.abstract, data.fullText, drive.canonicalUrl, status, autoApprove ? new Date() : null,
       req.user._id, contentKey(data.fullText), memberName(req)]);
    res.status(201).json({
      articleId: created.rows[0].article_id,
      status,
      manuscriptUrl: drive.canonicalUrl,
      message: autoApprove
        ? 'Journal article published. Originality and language checks passed and auto-approval is on.'
        : 'Journal article submitted for admin approval. It will be published after an administrator approves it.',
    });
  } catch (error) { next(error); }
});

app.get('/api/articles/:slug', async (req, res, next) => {
  try {
    const result = await query(`
      SELECT a.id AS "_id", a.title, a.slug, a.category, a.abstract, a.full_text AS "fullText",
             a.manuscript_url AS "manuscriptUrl",
             a.member_publication AS "memberPublication", a.published_at AS "publishedAt",
             a.pdf_url AS "pdfUrl", a.doi, a.license, a.status,
             a.created_at AS "createdAt", a.updated_at AS "updatedAt",
             CASE WHEN i.id IS NULL THEN NULL ELSE to_jsonb(i) || jsonb_build_object(
               '_id', i.id, 'issueNumber', i.issue_number, 'publishedAt', i.published_at,
               'coverImageUrl', i.cover_image_url, 'pdfUrl', i.pdf_url
             ) END AS issue,
             COALESCE((SELECT jsonb_agg(jsonb_build_object('name', au.name, 'affiliation', au.affiliation, 'email', au.email) ORDER BY au.position)
                       FROM article_authors au WHERE au.article_id = a.id), '[]'::jsonb) AS authors,
             COALESCE((SELECT jsonb_agg(k.keyword ORDER BY k.keyword)
                       FROM article_keywords k WHERE k.article_id = a.id), '[]'::jsonb) AS keywords,
             COALESCE((SELECT jsonb_agg(r.reference_text ORDER BY r.position)
                       FROM article_references r WHERE r.article_id = a.id), '[]'::jsonb) AS "references"
        FROM articles a LEFT JOIN issues i ON i.id = a.issue_id
       WHERE a.slug = $1 AND a.status = 'published' LIMIT 1`, [req.params.slug]);
    const article = result.rows[0];
    if (!article) return res.status(404).json({ error: 'Article not found' });
    if (!article.memberPublication) delete article.fullText;
    res.json({ article });
  } catch (e) { next(e); }
});



app.get('/api/issues', async (req, res, next) => {
  try {
    const values = [];
    let where = "status = 'published'";
    if (req.query.magazine) { values.push(String(req.query.magazine).slice(0, 120)); where += " AND magazine = $1"; }
    const result = await query(`
      SELECT id AS "_id", title, magazine, volume, issue_number AS "issueNumber", year,
             published_at AS "publishedAt", cover_image_url AS "coverImageUrl",
             pdf_url AS "pdfUrl", description, status, created_at AS "createdAt", updated_at AS "updatedAt"
        FROM issues WHERE ${where}
       ORDER BY year DESC, volume DESC, issue_number DESC`, values);
    res.json({ items: result.rows });
  } catch (e) { next(e); }
});



// --- LIVE SCIENCE FEED, JOBS/EXAMS, JOURNALS, LIVE SESSIONS, VIDEOS, CONTESTS, COMMUNITY, NOTIFICATIONS ---
app.get('/api/science-feed', async (req, res, next) => {
  try {
    const values = [];
    const where = ['is_sample_data = FALSE', "approval_status = 'approved'"];
    if (req.query.category && req.query.category !== 'All') { values.push(String(req.query.category).slice(0, 100)); where.push("category = $" + values.length); }
    if (req.query.q) { values.push('%' + String(req.query.q).slice(0, 80) + '%'); where.push("(title ILIKE $" + values.length + " OR summary ILIKE $" + values.length + " OR publisher ILIKE $" + values.length + ")"); }
    const clause = 'WHERE ' + where.join(' AND ');
    const [items, counts, totals] = await Promise.all([
      query(`SELECT id AS "_id", title, summary, category, publisher, source_url AS "sourceUrl",
                    published_at AS "publishedAt", trending, is_sample_data AS "isSampleData",
                    is_feed_item AS "isFeedItem", feed_source AS "feedSource",
                    created_at AS "createdAt", updated_at AS "updatedAt"
               FROM science_items ${clause} ORDER BY published_at DESC, id DESC LIMIT 50`, values),
      query("SELECT category, COUNT(*)::int AS count FROM science_items WHERE is_sample_data = FALSE AND approval_status = 'approved' GROUP BY category"),
      query(`SELECT (SELECT COUNT(*)::int FROM science_items WHERE is_sample_data = FALSE AND approval_status = 'approved') AS feed,
                    (SELECT COUNT(*)::int FROM articles WHERE status = 'published') AS articles,
                    (SELECT COUNT(*)::int FROM journal_entries WHERE approval_status = 'approved') AS journals`)
    ]);
    const categories = ['Space & Astronomy', 'AI & Technology', 'Physics', 'Chemistry', 'Biology', 'Environment', 'Experiments', 'Research'];
    const countsByCategory = Object.fromEntries(categories.map((cat) => [cat, 0]));
    for (const row of counts.rows) countsByCategory[row.category] = row.count;
    res.json({
      items: items.rows,
      stats: { totalFeedItems: totals.rows[0].feed, publishedArticles: totals.rows[0].articles, indexedJournals: totals.rows[0].journals, disciplineCounts: countsByCategory },
      externalFeedConfigured: config.liveFeedsEnabled && scienceSources.length > 0,
      liveFeedSources: scienceSources.map((source) => ({ key: source.key, name: source.name })),
      feedStatus: feedState.science ? {
        ok: feedState.science.ok, partial: feedState.science.partial,
        completedAt: feedState.science.completedAt, message: feedState.science.message,
      } : null,
    });
  } catch (e) { next(e); }
});



app.get('/api/opportunities', async (req, res, next) => {
  try {
    const result = await query(`
      SELECT id AS "_id", title, organization, type, eligibility, deadline, location,
             apply_url AS "applyUrl", summary, is_sample_data AS "isSampleData",
             created_at AS "createdAt", updated_at AS "updatedAt"
        FROM opportunities
       WHERE is_sample_data = FALSE AND approval_status = 'approved'
       ORDER BY deadline ASC, id DESC LIMIT 200`);
    const adminItems = result.rows.map((row) => ({ ...row, isFeedItem: false, sourceType: 'admin' }));

    let feedItems = [];
    let feedStatus = {
      configured: opportunityFeedService.configured, ok: false, partial: false,
      stale: false, lastAttemptAt: null, lastSuccessAt: null, errors: [], sources: [],
    };
    try {
      const feed = await opportunityFeedService.getItems();
      feedItems = Array.isArray(feed.items) ? feed.items : [];
      feedStatus = feed.status || feedStatus;
    } catch (error) {
      feedStatus = {
        ...feedStatus,
        errors: [{ error: String(error?.message || 'Opportunity feeds unavailable').slice(0, 300) }],
      };
    }

    const type = req.query.type && req.query.type !== 'All' ? String(req.query.type).slice(0, 100) : 'All';
    const q = req.query.q ? String(req.query.q).slice(0, 80) : '';
    const items = [
      ...filterOpportunityItems(adminItems, { type, q }),
      ...filterOpportunityItems(feedItems, { type, q }),
    ];
    res.json({
      items,
      feed: {
        configured: Boolean(feedStatus.configured),
        ok: Boolean(feedStatus.ok),
        partial: Boolean(feedStatus.partial),
        stale: Boolean(feedStatus.stale),
        lastAttemptAt: feedStatus.lastAttemptAt || null,
        lastSuccessAt: feedStatus.lastSuccessAt || null,
        errorCount: Array.isArray(feedStatus.errors) ? feedStatus.errors.length : 0,
      },
    });
  } catch (e) { next(e); }
});



app.get('/api/journals', async (req, res, next) => {
  try {
    const values = [];
    const where = ["approval_status = 'approved'"];
    if (req.query.scope && req.query.scope !== 'All') { values.push(String(req.query.scope).slice(0, 100)); where.push("scope = $" + values.length); }
    if (req.query.q) { values.push('%' + String(req.query.q).slice(0, 80) + '%'); where.push("(name ILIKE $" + values.length + " OR publisher ILIKE $" + values.length + " OR discipline ILIKE $" + values.length + ")"); }
    const result = await query(`
      SELECT id AS "_id", name, publisher, scope, discipline, issn,
             access_type AS "accessType", url, description,
             openalex_id AS "openalexId", is_feed_item AS "isFeedItem",
             feed_source AS "feedSource", created_at AS "createdAt", updated_at AS "updatedAt"
        FROM journal_entries WHERE ${where.join(" AND ")}
       ORDER BY name ASC LIMIT 300`, values);
    res.json({ items: result.rows, liveJournalsConfigured: config.liveFeedsEnabled && config.openAlexEnabled });
  } catch (e) { next(e); }
});



// Compare fixed-width UTC ISO timestamps without casting arbitrary description text.
// Older sessions expire at midnight following their scheduled date in India.
const activeSessionSql = `(CASE
  WHEN s.description ~ '^Ends at: [0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}[.][0-9]{3}Z$'
    THEN substring(s.description FROM 10) > to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
  ELSE (s.scheduled_at AT TIME ZONE 'Asia/Kolkata')::date >= (now() AT TIME ZONE 'Asia/Kolkata')::date
END)`;

app.get('/api/live-sessions', async (_req, res, next) => {
  try {
    const result = await query(`
      SELECT s.id AS "_id", s.title, s.speaker, s.session_type AS "sessionType",
             s.scheduled_at AS "scheduledAt", s.stream_url AS "streamUrl",
             s.recording_url AS "recordingUrl", s.description,
             s.created_at AS "createdAt", s.updated_at AS "updatedAt",
             COUNT(r.id)::int AS "attendeeCount"
        FROM live_sessions s LEFT JOIN session_registrations r ON r.session_id = s.id
       WHERE s.approval_status = 'approved' AND ${activeSessionSql}
       GROUP BY s.id ORDER BY s.scheduled_at ASC LIMIT 50`);
    res.json({ items: result.rows });
  } catch (e) { next(e); }
});



app.post('/api/live-sessions/:id/register', requireAuth, async (req, res, next) => {
  try {
    const { _id: memberId, name, email, role } = req.user;
    const inserted = await query(`
      INSERT INTO session_registrations (session_id, member_id, name, email, role)
      SELECT id, $2, $3, $4, $5 FROM live_sessions s WHERE id = $1 AND approval_status = 'approved' AND ${activeSessionSql}
      ON CONFLICT (session_id, member_id) DO NOTHING
      RETURNING session_id`, [req.params.id, memberId, name, email, role]);
    if (!inserted.rowCount) {
      const exists = await query(`SELECT 1 FROM live_sessions s WHERE id = $1 AND approval_status = 'approved' AND ${activeSessionSql}`, [req.params.id]);
      if (!exists.rowCount) return res.status(404).json({ error: 'Session not found' });
    }
    const count = await query('SELECT COUNT(*)::int AS count FROM session_registrations WHERE session_id = $1', [req.params.id]);
    res.json({ registered: true, alreadyRegistered: !inserted.rowCount, attendeeCount: count.rows[0].count });
  } catch (e) {
    next(e);
  }
});

app.get('/api/videos', async (req, res, next) => {
  try {
    const values = [];
    const where = ["v.moderation_status = 'approved'"];
    if (req.query.category && req.query.category !== 'All') { values.push(String(req.query.category).slice(0, 100)); where.push("v.category = $" + values.length); }
    const [result, ranking] = await Promise.all([
      query(`
        SELECT v.id AS "_id", v.title, v.description, v.category, v.creator_id AS "creatorId",
               v.creator_name AS "creatorName", v.creator_role AS "creatorRole", v.video_url AS "videoUrl",
               v.storage_mode AS "storageMode", v.moderation_status AS "moderationStatus",
               v.likes_count AS "likesCount", v.shares_count AS "sharesCount",
               v.contest_id AS "contestId", v.votes_count AS "votesCount",
               v.created_at AS "createdAt", v.updated_at AS "updatedAt",
               COALESCE((SELECT jsonb_agg(jsonb_build_object('authorName', c.author_name, 'authorRole', c.author_role, 'body', c.body, 'createdAt', c.created_at) ORDER BY c.created_at)
                         FROM video_comments c WHERE c.video_id = v.id), '[]'::jsonb) AS comments
          FROM videos v WHERE ${where.join(" AND ")}
         ORDER BY v.created_at DESC LIMIT 60`, values),
      query(`
        SELECT v.id AS "_id", v.title, v.category, v.creator_name AS "creatorName",
               v.likes_count AS "likesCount", v.shares_count AS "sharesCount",
               (v.likes_count + v.shares_count) AS "score"
          FROM videos v WHERE v.moderation_status = 'approved'
         ORDER BY (v.likes_count + v.shares_count) DESC, v.likes_count DESC, v.shares_count DESC, v.created_at DESC
         LIMIT 30`)
    ]);
    res.json({ items: result.rows, ranking: ranking.rows });
  } catch (e) { next(e); }
});



app.post('/api/videos', requireAuth, async (req, res, next) => {
  try {
    if (String(req.headers?.['content-type'] || '').toLowerCase().includes('multipart/form-data')) {
      return res.status(400).json({ error: 'Only YouTube links are accepted. Video file uploads are not supported.' });
    }
    const title = String(req.body?.title || '').trim();
    const description = String(req.body?.description || '').trim();
    const category = String(req.body?.category || 'Physics').trim();
    const creatorName = memberName(req);
    const creatorRole = req.user.role;
    const contestId = req.body?.contestId && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(req.body.contestId) ? req.body.contestId : null;

    const videoUrl = parseYouTubeUrl(req.body?.videoUrl);
    if (!videoUrl) {
      return res.status(400).json({ error: 'Enter a valid YouTube video link (youtube.com/watch?v=..., youtu.be/..., youtube.com/shorts/..., or youtube.com/live/...).' });
    }
    if (!title || title.length < 3 || !creatorName) {
      return res.status(400).json({ error: 'Title, creator name, and a YouTube video link are required' });
    }
    if (title.length > 200 || description.length > 2000 || category.length > 100) return res.status(400).json({ error: 'Video title, description or category is too long.' });
    const problem = await checkSubmission({ title, description, category }, ['title', 'description']);
    if (problem) return res.status(422).json({ error: problem });
    const autoApprove = await isAutoApprove('videos');
    const moderationStatus = autoApprove ? 'approved' : 'pending';
    const created = await query(`
      INSERT INTO videos
        (submission_key, title, description, category, creator_id, creator_name,
         creator_role, video_url, storage_mode, contest_id, moderation_status)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'external_url',$9,$10)
      RETURNING id AS "_id", title, description, category, creator_id AS "creatorId",
                creator_name AS "creatorName", creator_role AS "creatorRole",
                video_url AS "videoUrl", storage_mode AS "storageMode",
                moderation_status AS "moderationStatus", likes_count AS "likesCount",
                shares_count AS "sharesCount", contest_id AS "contestId",
                votes_count AS "votesCount", created_at AS "createdAt"`,
      [contentKey(title + ' ' + description), title, description, category, req.user._id,
       creatorName, creatorRole, videoUrl, contestId, moderationStatus]);
    res.status(201).json({
      video: created.rows[0],
      approvalPending: moderationStatus === 'pending',
      message: moderationStatus === 'pending'
        ? 'Video submitted for admin approval. It will be visible publicly after an administrator approves it.'
        : 'Video published.',
    });
  } catch (e) {
    next(e);
  }
});

// Keep historic counts and enforce one new like and report per account.
async function videoActionQuery(sql, args) {
  try { return await query(sql, args); }
  catch (err) {
    if (err.code !== '42P01') throw err;
    await query(`CREATE TABLE IF NOT EXISTS video_member_actions (
      video_id uuid REFERENCES videos(id) ON DELETE CASCADE,
      member_id uuid REFERENCES users(id) ON DELETE CASCADE,
      action text CHECK (action IN ('like','report')),
      PRIMARY KEY (video_id,member_id,action)
    )`);
    return query(sql, args);
  }
}
app.get('/api/video-actions', requireAuth, async (req, res, next) => {
  try {
    const result = await videoActionQuery('SELECT video_id AS id, action FROM video_member_actions WHERE member_id=$1', [req.user._id]);
    res.json({items:result.rows});
  } catch (e) { next(e); }
});
app.post('/api/videos/:id/like', requireAuth, async (req, res, next) => {
  try {
    const result = await videoActionQuery(`WITH added AS (
      INSERT INTO video_member_actions(video_id,member_id,action)
      SELECT id,$2,'like' FROM videos WHERE id=$1 AND moderation_status='approved'
      ON CONFLICT DO NOTHING RETURNING video_id
    ) UPDATE videos SET likes_count=likes_count+1,updated_at=NOW()
      WHERE id IN (SELECT video_id FROM added) RETURNING likes_count AS "likesCount"`, [req.params.id,req.user._id]);
    const current = result.rowCount ? result : await query(`SELECT likes_count AS "likesCount" FROM videos WHERE id=$1 AND moderation_status='approved'`, [req.params.id]);
    if (!current.rowCount) return res.status(404).json({error:'Video not found'});
    res.json({likedByMe:true,likesCount:current.rows[0].likesCount});
  } catch (e) { next(e); }
});
app.post('/api/videos/:id/share', requireAuth, rateLimit({windowMs:60000,limit:20}), async (req, res, next) => {
  try {
    const result = await query(`UPDATE videos SET shares_count=shares_count+1,updated_at=NOW()
      WHERE id=$1 AND moderation_status='approved' RETURNING shares_count AS "sharesCount"`,[req.params.id]);
    if (!result.rowCount) return res.status(404).json({error:'Video not found'});
    res.json(result.rows[0]);
  } catch (e) { next(e); }
});
app.post('/api/videos/:id/report', requireAuth, async (req, res, next) => {
  try {
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
    if (reason.length<3 || reason.length>500) return res.status(400).json({error:'Enter a reason of 3–500 characters.'});
    const result = await videoActionQuery(`WITH added AS (
      INSERT INTO video_member_actions(video_id,member_id,action)
      SELECT id,$2,'report' FROM videos WHERE id=$1 AND moderation_status='approved'
      ON CONFLICT DO NOTHING RETURNING video_id
    ) INSERT INTO video_reports(video_id,reported_by_name,reason)
      SELECT video_id,$3,$4 FROM added RETURNING id`, [req.params.id,req.user._id,memberName(req).slice(0,120),reason]);
    if (!result.rowCount) {
      const exists = await query("SELECT 1 FROM videos WHERE id=$1 AND moderation_status='approved'", [req.params.id]);
      if (!exists.rowCount) return res.status(404).json({error:'Video not found'});
    }
    res.status(result.rowCount ? 201 : 200).json({reported:true,alreadyReported:!result.rowCount});
  } catch (e) { next(e); }
});

app.post('/api/videos/:id/comments', requireAuth, async (req, res, next) => {
  try {
    const parsed = z.object({ body: z.string().trim().min(1).max(2000) }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Comment text is required' });
    const problem = await checkSubmission(parsed.data, ['body']);
    if (problem) return res.status(422).json({ error: problem });
    const result = await query(`
      INSERT INTO video_comments (video_id, author_name, author_role, body)
      SELECT id, $2, $3, $4 FROM videos WHERE id = $1 AND moderation_status = 'approved'
      RETURNING id, author_name AS "authorName", author_role AS "authorRole", body, created_at AS "createdAt"`,
      [req.params.id, memberName(req), req.user.role, parsed.data.body]);
    if (!result.rowCount) return res.status(404).json({ error: 'Video not found' });
    res.status(201).json({ comment: result.rows[0] });
  } catch (e) { next(e); }
});

app.get('/api/contests', async (_req, res, next) => {
  try {
    const [contests, submissions] = await Promise.all([
      query(`
        SELECT c.id AS "_id", c.title, c.category, c.rules, c.deadline, c.status,
               c.winner_submission_id AS "winnerSubmissionId",
               CASE WHEN v.id IS NULL THEN NULL ELSE jsonb_build_object(
                 '_id', v.id, 'title', v.title, 'creatorName', v.creator_name, 'votesCount', v.votes_count
               ) END AS "winnerSubmission",
               c.created_at AS "createdAt", c.updated_at AS "updatedAt"
          FROM contests c LEFT JOIN videos v ON v.id = c.winner_submission_id
         WHERE c.approval_status = 'approved'
         ORDER BY c.deadline DESC`),
      query(`
        SELECT id AS "_id", title, description, category, creator_id AS "creatorId",
               creator_name AS "creatorName", creator_role AS "creatorRole",
               video_url AS "videoUrl", storage_mode AS "storageMode",
               moderation_status AS "moderationStatus", likes_count AS "likesCount",
               shares_count AS "sharesCount", contest_id AS "contestId",
               votes_count AS "votesCount", created_at AS "createdAt"
          FROM videos WHERE contest_id IS NOT NULL AND moderation_status = 'approved'
         ORDER BY votes_count DESC, created_at DESC`)
    ]);
    res.json({ contests: contests.rows, submissions: submissions.rows });
  } catch (e) { next(e); }
});

app.post('/api/contests/:id/vote', requireAuth, async (req, res, next) => {
  try {
    const submissionId = String(req.body?.submissionId || '');
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(submissionId)) {
      return res.status(400).json({ error: 'Valid submissionId is required' });
    }
    const fp = voterKey(req);
    const voted = await query(`
      WITH eligible AS (
        SELECT c.id AS contest_id, v.id AS video_id
          FROM contests c JOIN videos v ON v.contest_id = c.id
         WHERE c.id = $1 AND c.status = 'open' AND c.approval_status = 'approved'
           AND v.id = $2 AND v.moderation_status = 'approved'
      ), inserted AS (
        INSERT INTO contest_votes (contest_id, voter_fingerprint, video_id)
        SELECT contest_id, $3, video_id FROM eligible
        ON CONFLICT (contest_id, voter_fingerprint) DO NOTHING
        RETURNING video_id
      )
      UPDATE videos SET votes_count = votes_count + 1, updated_at = NOW()
       WHERE id IN (SELECT video_id FROM inserted)
      RETURNING id AS "submissionId", votes_count AS "votesCount"`,
      [req.params.id, submissionId, fp]);
    if (!voted.rowCount) {
      const contest = await query('SELECT status, approval_status FROM contests WHERE id = $1', [req.params.id]);
      if (!contest.rowCount || contest.rows[0].approval_status !== 'approved') return res.status(404).json({ error: 'Contest not found' });
      if (contest.rows[0].status !== 'open') return res.status(400).json({ error: 'Voting is closed for this contest' });
      const duplicate = await query('SELECT 1 FROM contest_votes WHERE contest_id = $1 AND voter_fingerprint = $2', [req.params.id, fp]);
      if (duplicate.rowCount) return res.status(429).json({ error: 'Duplicate vote detected from this browser/network for this contest.' });
      return res.status(404).json({ error: 'Contest video submission not found' });
    }
    res.json({ voted: true, ...voted.rows[0] });
  } catch (e) { next(e); }
});

// --- COMMUNITY POSTS & VERIFICATION ---
app.get('/api/community/posts', optionalAuth, async (req, res, next) => {
  try {
    const viewerKey = req.user ? communityVoterKey(req) : '';
    const values = [viewerKey];
    const where = ["p.moderation_status = 'approved'"];
    if (req.query.topic && req.query.topic !== 'All') { values.push(String(req.query.topic).slice(0, 80)); where.push("p.topic = $" + values.length); }
    const [result, ranking] = await Promise.all([
      query(`
        SELECT p.id AS "_id", p.title, p.body, p.topic, p.author_id AS "authorId",
               p.author_name AS "authorName", p.author_role AS "authorRole",
               p.author_verified AS "authorVerified", p.moderation_status AS "moderationStatus",
               p.shares_count AS "sharesCount", p.created_at AS "createdAt", p.updated_at AS "updatedAt",
               (SELECT COUNT(*)::int FROM post_likes l WHERE l.post_id = p.id) AS "likesCount",
               (($1::text <> '') AND EXISTS (SELECT 1 FROM post_likes l WHERE l.post_id = p.id AND l.voter_key = $1::text)) AS "likedByMe",
               COALESCE((SELECT jsonb_agg(jsonb_build_object('id', c.id, 'authorName', c.author_name, 'authorRole', c.author_role, 'body', c.body, 'createdAt', c.created_at) ORDER BY c.created_at)
                         FROM post_comments c WHERE c.post_id = p.id), '[]'::jsonb) AS comments
          FROM community_posts p WHERE ${where.join(' AND ')}
         ORDER BY p.created_at DESC LIMIT 60`, values),
      query(`
        SELECT p.id AS "_id", p.title, p.topic, p.author_name AS "authorName",
               COALESCE(l.likes, 0)::int AS "likesCount", p.shares_count AS "sharesCount",
               (COALESCE(l.likes, 0) + p.shares_count)::int AS "score"
          FROM community_posts p
          LEFT JOIN LATERAL (SELECT COUNT(*)::int AS likes FROM post_likes pl WHERE pl.post_id = p.id) l ON TRUE
         WHERE p.moderation_status = 'approved'
         ORDER BY (COALESCE(l.likes, 0) + p.shares_count) DESC, COALESCE(l.likes, 0) DESC, p.shares_count DESC, p.created_at DESC
         LIMIT 30`)
    ]);
    res.json({ items: result.rows, ranking: ranking.rows });
  } catch (e) { next(e); }
});

app.post('/api/community/posts', requireAuth, async (req, res, next) => {
  try {
    const parsed = z.object({
      title: z.string().trim().min(4).max(240),
      body: z.string().trim().min(10).max(8000),
      topic: z.string().max(80).optional().default('General Science'),
    }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Title and body (min 10 chars) are required' });
    const isStaff = ['admin', 'super_admin', 'editor'].includes(req.user.role);
    const problem = await checkSubmission(parsed.data, ['title', 'body']);
    if (problem) return res.status(422).json({ error: problem });
    const autoApprove = await isAutoApprove('community_posts');
    const moderationStatus = autoApprove ? 'approved' : 'pending';
    const result = await query(`
      INSERT INTO community_posts
        (submission_key, title, body, topic, author_id, author_name, author_role, author_verified, moderation_status)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
      RETURNING id AS "_id", title, body, topic, author_id AS "authorId",
                author_name AS "authorName", author_role AS "authorRole",
                author_verified AS "authorVerified", moderation_status AS "moderationStatus",
                shares_count AS "sharesCount", created_at AS "createdAt"`,
      [contentKey(parsed.data.body), parsed.data.title, parsed.data.body, parsed.data.topic,
       req.user._id, memberName(req), req.user.role, Boolean(req.user.profileVerified || isStaff), moderationStatus]);
    res.status(201).json({
      post: { ...result.rows[0], likesCount: 0, comments: [] },
      approvalPending: moderationStatus === 'pending',
      message: moderationStatus === 'pending'
        ? 'Post submitted for admin approval. It will be visible publicly after an administrator approves it.'
        : 'Post published.',
    });
  } catch (e) { next(e); }
});

app.post('/api/community/posts/:id/like', requireAuth, async (req, res, next) => {
  try {
    const key = communityVoterKey(req);
    const post = await query("SELECT id FROM community_posts WHERE id = $1 AND moderation_status = 'approved'", [req.params.id]);
    if (!post.rowCount) return res.status(404).json({ error: 'Post not found' });
    const prior = await query('SELECT 1 FROM post_likes WHERE post_id = $1 AND voter_key = $2', [req.params.id, key]);
    let liked;
    if (prior.rowCount) {
      await query('DELETE FROM post_likes WHERE post_id = $1 AND voter_key = $2', [req.params.id, key]);
      liked = false;
    } else {
      await query('INSERT INTO post_likes (post_id, voter_key) VALUES ($1,$2) ON CONFLICT DO NOTHING', [req.params.id, key]);
      liked = true;
    }
    const count = await query('SELECT COUNT(*)::int AS "likesCount" FROM post_likes WHERE post_id = $1', [req.params.id]);
    res.json({ ...count.rows[0], liked });
  } catch (e) { next(e); }
});

app.post('/api/community/posts/:id/share', async (req, res, next) => {
  try {
    const result = await query("UPDATE community_posts SET shares_count = shares_count + 1, updated_at = NOW() WHERE id = $1 AND moderation_status = 'approved' RETURNING shares_count AS \"sharesCount\"", [req.params.id]);
    if (!result.rowCount) return res.status(404).json({ error: 'Post not found' });
    res.json(result.rows[0]);
  } catch (e) { next(e); }
});

app.post('/api/community/posts/:id/comments', requireAuth, async (req, res, next) => {
  try {
    const parsed = z.object({ body: z.string().trim().min(1).max(2000) }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Comment text is required' });
    const problem = await checkSubmission(parsed.data, ['body']);
    if (problem) return res.status(422).json({ error: problem });
    const result = await query(`
      INSERT INTO post_comments (post_id, author_name, author_role, body)
      SELECT id, $2, $3, $4 FROM community_posts WHERE id = $1 AND moderation_status = 'approved'
      RETURNING id, author_name AS "authorName", author_role AS "authorRole", body, created_at AS "createdAt"`,
      [req.params.id, memberName(req), req.user.role, parsed.data.body]);
    if (!result.rowCount) return res.status(404).json({ error: 'Post not found' });
    res.status(201).json({ comment: result.rows[0] });
  } catch (e) { next(e); }
});

app.post('/api/community/posts/:id/report', requireAuth, async (req, res, next) => {
  try {
    const parsed = z.object({ reason: z.string().trim().min(3).max(500) }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Please provide a reason for reporting' });
    const result = await query(`
      INSERT INTO post_reports (post_id, reported_by_name, reason)
      SELECT id, $2, $3 FROM community_posts WHERE id = $1 AND moderation_status = 'approved' RETURNING id`,
      [req.params.id, memberName(req), parsed.data.reason]);
    if (!result.rowCount) return res.status(404).json({ error: 'Post not found' });
    res.status(201).json({ reported: true });
  } catch (e) { next(e); }
});

app.get('/api/notifications', async (req, res, next) => {
  try {
    const values = [];
    const where = ["approval_status = 'approved'"];
    if (req.query.role) {
      values.push(String(req.query.role));
      where.push("(audience_role = 'all' OR audience_role = $" + values.length + ")");
    }
    const result = await query(`
      SELECT id AS "_id", title, message, audience_role AS "audienceRole",
             category, link_url AS "linkUrl", created_at AS "createdAt", updated_at AS "updatedAt"
        FROM notifications WHERE ${where.join(' AND ')}
       ORDER BY created_at DESC LIMIT 30`, values);
    res.json({ items: result.rows });
  } catch (e) { next(e); }
});

// --- PROGRAMS, STUDENT PROJECTS, PRESS RELEASES, HOMEPAGE, ACADEMY & TICKER ---
app.get('/api/programs', async (req, res, next) => {
  try {
    const values = [];
    const where = ["status = 'published'"];
    if (req.query.category && req.query.category !== 'All') {
      values.push(String(req.query.category).slice(0, 100));
      where.push(`category = $${values.length}`);
    }
    if (req.query.q) {
      values.push('%' + String(req.query.q).slice(0, 80) + '%');
      where.push(`(title ILIKE $${values.length} OR summary ILIKE $${values.length} OR description ILIKE $${values.length})`);
    }
    const result = await query(`
      SELECT id AS "_id", title, category, summary, description, location,
             start_date AS "startDate", end_date AS "endDate",
             cover_image_url AS "coverImageUrl", attachment_url AS "attachmentUrl",
             external_url AS "externalUrl", status,
             created_at AS "createdAt", updated_at AS "updatedAt"
        FROM programs
       WHERE ${where.join(' AND ')}
       ORDER BY start_date DESC NULLS LAST, created_at DESC
       LIMIT 100`, values);
    res.json({ items: result.rows });
  } catch (e) { next(e); }
});

app.get('/api/projects', async (req, res, next) => {
  try {
    const values = [];
    const where = ["status = 'published'"];
    if (req.query.category && req.query.category !== 'All') {
      values.push(String(req.query.category).slice(0, 100));
      where.push(`category = $${values.length}`);
    }
    if (req.query.q) {
      values.push('%' + String(req.query.q).slice(0, 80) + '%');
      where.push(`(title ILIKE $${values.length} OR students ILIKE $${values.length} OR school ILIKE $${values.length} OR summary ILIKE $${values.length})`);
    }
    const result = await query(`
      SELECT id AS "_id", title, students, school, district, class_level AS "classLevel",
             category, mentor, summary, description, project_year AS "projectYear",
             cover_image_url AS "coverImageUrl", attachment_url AS "attachmentUrl",
             external_url AS "externalUrl", status,
             created_at AS "createdAt", updated_at AS "updatedAt"
        FROM student_projects
       WHERE ${where.join(' AND ')}
       ORDER BY project_year DESC NULLS LAST, created_at DESC
       LIMIT 100`, values);
    res.json({ items: result.rows });
  } catch (e) { next(e); }
});

app.get('/api/press-releases', async (req, res, next) => {
  try {
    const values = [];
    const where = ["status = 'published'"];
    if (req.query.category && req.query.category !== 'All') {
      values.push(String(req.query.category).slice(0, 100));
      where.push(`category = $${values.length}`);
    }
    if (req.query.q) {
      values.push('%' + String(req.query.q).slice(0, 80) + '%');
      where.push(`(title ILIKE $${values.length} OR summary ILIKE $${values.length} OR body ILIKE $${values.length})`);
    }
    const result = await query(`
      SELECT id AS "_id", title, slug, summary, body, category, location,
             published_at AS "publishedAt", cover_image_url AS "coverImageUrl",
             attachment_url AS "attachmentUrl", status,
             created_at AS "createdAt", updated_at AS "updatedAt"
        FROM press_releases
       WHERE ${where.join(' AND ')}
       ORDER BY published_at DESC, created_at DESC
       LIMIT 100`, values);
    const adminItems = result.rows.map((row) => ({ ...row, isFeedItem: false, sourceType: 'admin' }));

    let feedItems = [];
    let feedStatus = {
      configured: pressFeedService.configured, ok: false, partial: false, stale: false,
      lastAttemptAt: null, lastSuccessAt: null, errors: [], sources: [],
    };
    try {
      const feed = await pressFeedService.getItems();
      feedItems = Array.isArray(feed.items) ? feed.items : [];
      feedStatus = feed.status || feedStatus;
    } catch (error) {
      feedStatus = {
        ...feedStatus,
        errors: [{ error: String(error?.message || 'Press feeds unavailable').slice(0, 300) }],
      };
    }

    const category = req.query.category && req.query.category !== 'All' ? String(req.query.category).slice(0, 100) : 'All';
    const q = req.query.q ? String(req.query.q).slice(0, 80) : '';
    const items = [
      ...adminItems,
      ...filterPressItems(feedItems, { category, q }),
    ].sort((a, b) => {
      const aTime = a.publishedAt ? new Date(a.publishedAt).getTime() : 0;
      const bTime = b.publishedAt ? new Date(b.publishedAt).getTime() : 0;
      return (Number.isFinite(bTime) ? bTime : 0) - (Number.isFinite(aTime) ? aTime : 0);
    });
    res.json({
      items,
      feed: {
        configured: Boolean(feedStatus.configured),
        ok: Boolean(feedStatus.ok),
        partial: Boolean(feedStatus.partial),
        stale: Boolean(feedStatus.stale),
        lastAttemptAt: feedStatus.lastAttemptAt || null,
        lastSuccessAt: feedStatus.lastSuccessAt || null,
        errorCount: Array.isArray(feedStatus.errors) ? feedStatus.errors.length : 0,
      },
    });
  } catch (e) { next(e); }
});

app.get('/api/press-releases/:slug', async (req, res, next) => {
  try {
    if (/^feed-[0-9a-f]{16}$/i.test(req.params.slug)) {
      const feed = await pressFeedService.getItems();
      const feedItem = feed.items.find((item) => item.slug === req.params.slug);
      if (feedItem) return res.json({ item: feedItem });
      return res.status(404).json({ error: 'Press release not found' });
    }
    const result = await query(`
      SELECT id AS "_id", title, slug, summary, body, category, location,
             published_at AS "publishedAt", cover_image_url AS "coverImageUrl",
             attachment_url AS "attachmentUrl", status,
             created_at AS "createdAt", updated_at AS "updatedAt"
        FROM press_releases
       WHERE slug = $1 AND status = 'published'
       LIMIT 1`, [req.params.slug]);
    if (!result.rowCount) return res.status(404).json({ error: 'Press release not found' });
    res.json({ item: result.rows[0] });
  } catch (e) { next(e); }
});

app.get('/api/homepage', async (_req, res, next) => {
  try {
    const [timeline, members] = await Promise.all([
      query(`
        SELECT id AS "_id", year, title, description, sort_order AS "sortOrder", status,
               created_at AS "createdAt", updated_at AS "updatedAt"
          FROM history_timeline
         WHERE status = 'published'
         ORDER BY sort_order ASC, year ASC, created_at ASC`),
      query(`
        SELECT id AS "_id", name, designation, district, phone, category, bio,
               photo_url AS "photoUrl", email, profile_url AS "profileUrl",
               sort_order AS "sortOrder", status,
               created_at AS "createdAt", updated_at AS "updatedAt"
          FROM forum_members
         WHERE status = 'published'
         ORDER BY sort_order ASC, name ASC`),
    ]);
    res.json({ timeline: timeline.rows, members: members.rows });
  } catch (e) { next(e); }
});

app.get('/api/academy-profiles', async (_req, res, next) => {
  try {
    const result = await query(`
      SELECT id AS "_id", name, tagline, description, exams, highlights,
             location, phone, email, website_url AS "websiteUrl",
             image_url AS "imageUrl", status, created_at AS "createdAt",
             updated_at AS "updatedAt"
        FROM academy_profiles
       WHERE status = 'published'
       ORDER BY created_at ASC, name ASC`);
    res.json({ items: result.rows });
  } catch (e) { next(e); }
});

app.get('/api/headlines', async (_req, res, next) => {
  try {
    const [custom, press, science, notices] = await Promise.all([
      query(`
        SELECT id AS "_id", text, link_url AS "linkUrl", category, sort_order AS "sortOrder"
          FROM ticker_headlines
         WHERE active = TRUE AND approval_status = 'approved'
         ORDER BY sort_order ASC, created_at DESC
         LIMIT 15`),
      query(`
        SELECT id AS "_id", title AS text, '' AS "linkUrl", 'Press Release' AS category,
               published_at AS "publishedAt"
          FROM press_releases
         WHERE status = 'published'
         ORDER BY published_at DESC LIMIT 6`),
      query(`
        SELECT id AS "_id", title AS text, source_url AS "linkUrl", category,
               publisher AS "sourceName", is_feed_item AS "isFeedItem",
               published_at AS "publishedAt"
          FROM science_items
         WHERE is_sample_data = FALSE AND approval_status = 'approved'
         ORDER BY published_at DESC LIMIT 8`),
      query(`
        SELECT id AS "_id", title AS text, link_url AS "linkUrl", category,
               created_at AS "publishedAt"
          FROM notifications
         WHERE approval_status = 'approved'
         ORDER BY created_at DESC LIMIT 4`),
    ]);
    const customItems = custom.rows.map(row => ({
      _id: 'ticker-' + row._id,
      text: row.text,
      linkUrl: row.linkUrl || '',
      category: row.category || 'Headline',
      custom: true,
    }));
    const autoItems = [
      ...press.rows.map(row => ({ ...row, _id: 'press-' + row._id })),
      ...science.rows.map(row => ({ ...row, _id: 'science-' + row._id })),
      ...notices.rows.map(row => ({ ...row, _id: 'notice-' + row._id })),
    ];
    res.json({ items: [...customItems, ...autoItems].slice(0, 30) });
  } catch (e) { next(e); }
});

// --- ADMIN & SUPER ADMIN ENDPOINTS ---
const staffRoles = ['admin', 'super_admin', 'editor'];

registerQuizzes(app, query, rateLimit({
  windowMs: 15 * 60 * 1000, limit: 5,
  message: { error: 'Too many quiz submissions. Please try again later.' },
}), requireAuth, requireRole(...staffRoles));

app.get('/api/admin/overview', requireAuth, requireRole(...staffRoles), async (_req, res, next) => {
  try {
    const result = await query(`
      SELECT
        (SELECT COUNT(*)::int FROM users) AS users,
        (SELECT COUNT(*)::int FROM articles) AS articles,
        (SELECT COUNT(*)::int FROM articles WHERE status = 'published') AS "publishedArticles",
        (SELECT COUNT(*)::int FROM articles WHERE status = 'pending_approval') AS "pendingArticles",
        (SELECT COUNT(*)::int FROM community_posts WHERE moderation_status = 'pending') AS "pendingPosts",
        (SELECT COUNT(*)::int FROM videos) AS videos,
        (SELECT COUNT(*)::int FROM opportunities) AS opportunities,
        (SELECT COUNT(*)::int FROM journal_entries) AS journals,
        (SELECT COUNT(*)::int FROM live_sessions) AS "liveSessions",
        (SELECT COUNT(*)::int FROM contests) AS contests,
        (SELECT COUNT(*)::int FROM programs) AS programs,
        (SELECT COUNT(*)::int FROM student_projects) AS projects,
        (SELECT COUNT(*)::int FROM press_releases) AS "pressReleases",
        (SELECT COUNT(*)::int FROM history_timeline) AS timeline,
        (SELECT COUNT(*)::int FROM forum_members) AS members,
        (SELECT COUNT(*)::int FROM academy_profiles) AS academies`);
    const pending = await pendingCounts();
    res.json({ counts: result.rows[0], pending });
  } catch (e) { next(e); }
});

app.get('/api/admin/users', requireAuth, requireRole('admin', 'super_admin'), async (_req, res, next) => {
  try {
    const result = await query(`
      SELECT id AS "_id", name, email, role, active,
             email_verified AS "emailVerified", profile_verified AS "profileVerified",
             approval_status AS "approvalStatus",
             institution, district, qualifications, last_login_at AS "lastLoginAt",
             created_at AS "createdAt"
        FROM users ORDER BY created_at DESC LIMIT 200`);
    res.json({ items: result.rows });
  } catch (e) { next(e); }
});

app.post('/api/admin/users', requireAuth, requireRole('super_admin'), async (req, res, next) => {
  try {
    const parsed = z.object({
      name: z.string().trim().min(2).max(120),
      email: z.string().email().max(254),
      password: z.string().min(10).max(200),
      role: z.enum(ACCOUNT_ROLES),
    }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid user creation data', details: parsed.error.issues });
    const email = parsed.data.email.toLowerCase();
    const passwordHash = await hashPassword(parsed.data.password);
    const created = await query(`
      INSERT INTO users (name, email, password_hash, role, active, email_verified, profile_verified)
      VALUES ($1,$2,$3,$4,TRUE,TRUE,TRUE)
      RETURNING id AS "_id", name, email, role`,
      [parsed.data.name, email, passwordHash, parsed.data.role]);
    const user = created.rows[0];
    await recordAudit(req, 'SUPER_ADMIN_CREATE_USER', 'User', user._id, `Created ${email} with role ${user.role}`);
    res.status(201).json({ user: { id: String(user._id), name: user.name, email: user.email, role: user.role } });
  } catch (e) {
    if (e.code === '23505') return res.status(409).json({ error: 'Email already exists' });
    next(e);
  }
});

app.patch('/api/admin/users/:id', requireAuth, requireRole('admin', 'super_admin'), async (req, res, next) => {
  try {
    const parsed = z.object({
      role: z.enum(ACCOUNT_ROLES).optional(),
      active: z.boolean().optional(),
      profileVerified: z.boolean().optional(),
      emailVerified: z.boolean().optional(),
      approvalStatus: z.enum(['pending', 'approved', 'rejected']).optional(),
    }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid user update fields' });
    if ((parsed.data.role === 'super_admin' || parsed.data.role === 'admin') && req.user.role !== 'super_admin') {
      return res.status(403).json({ error: 'Only Super Admin can assign Admin or Super Admin roles' });
    }
    const fields = {
      role: 'role', active: 'active', profileVerified: 'profile_verified',
      emailVerified: 'email_verified', approvalStatus: 'approval_status',
    };
    const values = [], sets = [];
    for (const [key, column] of Object.entries(fields)) {
      if (parsed.data[key] !== undefined) { values.push(parsed.data[key]); sets.push(column + ' = $' + values.length); }
    }
    if (!sets.length) return res.status(400).json({ error: 'No user fields supplied' });
    values.push(req.params.id);
    const updated = await query(`
      UPDATE users SET ${sets.join(', ')}, updated_at = NOW()
       WHERE id = $${values.length}
       RETURNING id AS "_id", name, email, role, active,
                 email_verified AS "emailVerified", profile_verified AS "profileVerified",
                 approval_status AS "approvalStatus"`, values);
    if (!updated.rowCount) return res.status(404).json({ error: 'User not found' });
    await recordAudit(req, 'ADMIN_UPDATE_USER', 'User', updated.rows[0]._id, JSON.stringify(parsed.data));
    res.json({ user: updated.rows[0] });
  } catch (e) { next(e); }
});

app.get('/api/admin/articles', requireAuth, requireRole(...staffRoles), async (_req, res, next) => {
  try {
    const result = await query(`
      SELECT a.id AS "_id", a.title, a.slug, a.category, a.abstract,
             CASE WHEN a.status = 'pending_approval' THEN a.full_text ELSE NULL END AS "fullText",
             a.manuscript_url AS "manuscriptUrl",
             a.member_publication AS "memberPublication",
             a.issue_id AS issue, a.published_at AS "publishedAt", a.pdf_url AS "pdfUrl",
             a.doi, a.license, a.status, a.review_note AS "reviewNote",
             a.reviewed_by AS "reviewedBy", a.reviewed_at AS "reviewedAt",
             a.created_by AS "createdBy",
             a.created_at AS "createdAt", a.updated_at AS "updatedAt",
             CASE WHEN i.id IS NULL THEN NULL ELSE jsonb_build_object(
               '_id', i.id, 'title', i.title, 'magazine', i.magazine,
               'volume', i.volume, 'issueNumber', i.issue_number, 'year', i.year
             ) END AS issue_details,
             COALESCE((SELECT jsonb_agg(jsonb_build_object('name', au.name, 'affiliation', au.affiliation, 'email', au.email) ORDER BY au.position)
                       FROM article_authors au WHERE au.article_id = a.id), '[]'::jsonb) AS authors,
             COALESCE((SELECT jsonb_agg(k.keyword ORDER BY k.keyword)
                       FROM article_keywords k WHERE k.article_id = a.id), '[]'::jsonb) AS keywords,
             COALESCE((SELECT jsonb_agg(r.reference_text ORDER BY r.position)
                       FROM article_references r WHERE r.article_id = a.id), '[]'::jsonb) AS references
        FROM articles a LEFT JOIN issues i ON i.id = a.issue_id
       ORDER BY a.updated_at DESC LIMIT 200`);
    res.json({ items: result.rows.map(({ issue_details, ...article }) => ({ ...article, issue: issue_details })) });
  } catch (e) { next(e); }
});

const articleSchema = z.object({
  title: z.string().trim().min(4).max(300),
  slug: z.string().trim().min(3).max(180).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  category: z.string().max(100).optional().default('Science'),
  abstract: z.string().trim().min(20).max(10000),
  authors: z
    .array(
      z.object({
        name: z.string().trim().min(2).max(120),
        affiliation: z.string().max(250).optional().default(''),
        email: z.union([z.string().email(), z.literal('')]).optional().default(''),
      })
    )
    .min(1)
    .max(30),
  keywords: z.array(z.string().trim().min(1).max(80)).max(30).optional().default([]),
  issue: z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i).optional().nullable(),
  publishedAt: z.string().optional().nullable(),
  pdfUrl: z.string().max(500).optional().or(z.literal('')).nullable(),
  doi: z.string().max(200).optional().or(z.literal('')),
  license: z.string().max(200).optional().or(z.literal('')),
  references: z.array(z.string().max(1000)).max(300).optional().default([]),
  fullText: z.string().max(1000000).optional().default(''),
  status: z.enum(['draft', 'pending_approval', 'published', 'rejected', 'archived']).optional().default('draft'),
});

app.post('/api/admin/articles', requireAuth, requireRole(...staffRoles), moderateFields(['title', 'abstract', 'fullText']), async (req, res, next) => {
  const client = await pool.connect();
  try {
    const parsed = articleSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid article data', details: parsed.error.issues });
    const d = parsed.data;
    const definition = approvalModule('articles');
    const autoApprove = await isAutoApprove('articles');
    const reviewStatus = resolveCreateReviewState(definition, d.status, autoApprove);
    await client.query('BEGIN');
    const inserted = await client.query(`
      INSERT INTO articles
        (title, slug, category, abstract, full_text, issue_id, published_at, pdf_url, doi, license, status, created_by)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
      RETURNING id AS "_id", title, slug, category, abstract, issue_id AS issue,
                published_at AS "publishedAt", pdf_url AS "pdfUrl", doi, license,
                status, created_by AS "createdBy", created_at AS "createdAt", updated_at AS "updatedAt"`,
      [d.title, d.slug, d.category, d.abstract, d.fullText, d.issue || null,
       reviewStatus === 'published' ? (d.publishedAt ? new Date(d.publishedAt) : new Date()) : null,
       d.pdfUrl || null, d.doi || null, d.license || null, reviewStatus, req.user._id]);
    const id = inserted.rows[0]._id;
    for (let i = 0; i < d.authors.length; i++) {
      const a = d.authors[i];
      await client.query('INSERT INTO article_authors (article_id,name,affiliation,email,position) VALUES ($1,$2,$3,$4,$5)',
        [id, a.name, a.affiliation || '', a.email || '', i]);
    }
    for (let i = 0; i < d.keywords.length; i++) await client.query('INSERT INTO article_keywords (article_id,keyword,position) VALUES ($1,$2,$3) ', [id, d.keywords[i], i]);
    for (let i = 0; i < d.references.length; i++) await client.query('INSERT INTO article_references (article_id,reference_text,position) VALUES ($1,$2,$3)', [id, d.references[i], i]);
    await client.query('COMMIT');
    await recordAudit(req, 'CREATE_ARTICLE', 'Article', id, `${d.title} (status=${reviewStatus})`);
    res.status(201).json({
      article: inserted.rows[0],
      approvalPending: reviewStatus === definition.pendingValue,
      message: reviewStatus === definition.pendingValue
        ? 'Saved for admin approval. It will be published after an administrator approves it.'
        : undefined,
    });
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    if (e.code === '23505') return res.status(409).json({ error: e.constraint?.includes('slug') ? 'Slug already exists' : 'Duplicate article data' });
    next(e);
  } finally { client.release(); }
});

app.patch('/api/admin/articles/:id', requireAuth, requireRole(...staffRoles), moderateFields(['title', 'abstract', 'fullText']), async (req, res, next) => {
  const client = await pool.connect();
  try {
    if (!uuidSchema.safeParse(req.params.id).success) return res.status(400).json({ error: 'Invalid article id' });
    const parsed = articleSchema.partial().safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid article data', details: parsed.error.issues });
    const d = parsed.data;
    const map = { title:'title', slug:'slug', category:'category', abstract:'abstract', fullText:'full_text',
      issue:'issue_id', publishedAt:'published_at', pdfUrl:'pdf_url', doi:'doi', license:'license', status:'status' };
    const values = [], sets = [];
    for (const [key, column] of Object.entries(map)) {
      if (d[key] !== undefined) {
        let value = d[key];
        if (key === 'issue' && !value) value = null;
        if (key === 'publishedAt' && value) value = new Date(value);
        values.push(value);
        sets.push(column + ' = $' + values.length);
      }
    }
    if (d.status === 'published' && d.publishedAt === undefined) sets.push("published_at = COALESCE(published_at, NOW())");
    values.push(req.params.id);
    await client.query('BEGIN');
    const updated = await client.query(`
      UPDATE articles SET ${sets.length ? sets.join(', ') + ', ' : ''}updated_at = NOW()
       WHERE id = $${values.length}
       RETURNING id AS "_id", title, slug, category, abstract, issue_id AS issue,
                 published_at AS "publishedAt", pdf_url AS "pdfUrl", doi, license,
                 status, created_at AS "createdAt", updated_at AS "updatedAt"`, values);
    if (!updated.rowCount) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'Article not found' }); }
    if (d.authors !== undefined) {
      await client.query('DELETE FROM article_authors WHERE article_id = $1', [req.params.id]);
      for (let i = 0; i < d.authors.length; i++) {
        const a = d.authors[i];
        await client.query('INSERT INTO article_authors (article_id,name,affiliation,email,position) VALUES ($1,$2,$3,$4,$5)',
          [req.params.id, a.name, a.affiliation || '', a.email || '', i]);
      }
    }
    if (d.keywords !== undefined) {
      await client.query('DELETE FROM article_keywords WHERE article_id = $1', [req.params.id]);
      for (let i = 0; i < d.keywords.length; i++) await client.query('INSERT INTO article_keywords (article_id,keyword,position) VALUES ($1,$2,$3) ', [req.params.id, d.keywords[i], i]);
    }
    if (d.references !== undefined) {
      await client.query('DELETE FROM article_references WHERE article_id = $1', [req.params.id]);
      for (let i = 0; i < d.references.length; i++) await client.query('INSERT INTO article_references (article_id,reference_text,position) VALUES ($1,$2,$3)', [req.params.id, d.references[i], i]);
    }
    await client.query('COMMIT');
    await recordAudit(req, 'UPDATE_ARTICLE', 'Article', req.params.id, `status=${updated.rows[0].status}`);
    res.json({ article: updated.rows[0] });
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    next(e);
  } finally { client.release(); }
});

app.delete('/api/admin/articles/:id', requireAuth, requireRole('admin', 'super_admin'), async (req, res, next) => {
  try {
    if (!uuidSchema.safeParse(req.params.id).success) return res.status(400).json({ error: 'Invalid article id' });
    const item = await query('DELETE FROM articles WHERE id = $1 RETURNING id, title', [req.params.id]);
    if (!item.rowCount) return res.status(404).json({ error: 'Article not found' });
    await recordAudit(req, 'DELETE_ARTICLE', 'Article', req.params.id, item.rows[0].title);
    res.status(204).end();
  } catch (e) { next(e); }
});

app.patch('/api/admin/articles/:id/approve', requireAuth, requireRole(...staffRoles), async (req, res, next) => {
  try {
    if (!uuidSchema.safeParse(req.params.id).success) return res.status(400).json({ error: 'Invalid article id' });
    const parsed = z.object({ note: z.string().trim().max(1000).optional().default('') }).safeParse(req.body || {});
    if (!parsed.success) return res.status(400).json({ error: 'Invalid review note', details: parsed.error.issues });
    const result = await query(`
      UPDATE articles
         SET status = 'published',
             review_note = $2,
             reviewed_by = $3,
             reviewed_at = NOW(),
             published_at = COALESCE(published_at, NOW()),
             updated_at = NOW()
       WHERE id = $1
       RETURNING id AS "_id", title, slug, category, abstract, status,
                 published_at AS "publishedAt", review_note AS "reviewNote",
                 reviewed_by AS "reviewedBy", reviewed_at AS "reviewedAt",
                 updated_at AS "updatedAt"`,
      [req.params.id, parsed.data.note, req.user._id]);
    if (!result.rowCount) return res.status(404).json({ error: 'Article not found' });
    await recordAudit(req, 'APPROVE_ARTICLE', 'Article', req.params.id, `Published ${result.rows[0].title}${parsed.data.note ? ' · ' + parsed.data.note : ''}`);
    res.json({ article: result.rows[0], message: 'Article approved and published.' });
  } catch (e) { next(e); }
});

app.patch('/api/admin/articles/:id/reject', requireAuth, requireRole(...staffRoles), async (req, res, next) => {
  try {
    if (!uuidSchema.safeParse(req.params.id).success) return res.status(400).json({ error: 'Invalid article id' });
    const parsed = z.object({ note: z.string().trim().max(1000).optional().default('') }).safeParse(req.body || {});
    if (!parsed.success) return res.status(400).json({ error: 'Invalid review note', details: parsed.error.issues });
    const result = await query(`
      UPDATE articles
         SET status = 'rejected',
             review_note = $2,
             reviewed_by = $3,
             reviewed_at = NOW(),
             published_at = NULL,
             updated_at = NOW()
       WHERE id = $1
       RETURNING id AS "_id", title, slug, category, abstract, status,
                 published_at AS "publishedAt", review_note AS "reviewNote",
                 reviewed_by AS "reviewedBy", reviewed_at AS "reviewedAt",
                 updated_at AS "updatedAt"`,
      [req.params.id, parsed.data.note || 'Rejected during editorial review', req.user._id]);
    if (!result.rowCount) return res.status(404).json({ error: 'Article not found' });
    await recordAudit(req, 'REJECT_ARTICLE', 'Article', req.params.id, result.rows[0].reviewNote);
    res.json({ article: result.rows[0], message: 'Article rejected. It will not be published.' });
  } catch (e) { next(e); }
});

app.post('/api/admin/issues', requireAuth, requireRole(...staffRoles), moderateFields(['title', 'description']), async (req, res, next) => {
  try {
    const parsed = z.object({
      title:z.string().min(3).max(240), magazine:z.string().max(120).optional().default('TNSF E-Journal'),
      volume:z.number().int().min(1), issueNumber:z.number().int().min(1),
      year:z.number().int().min(1900).max(2200), publishedAt:z.string().optional().nullable(),
      coverImageUrl:z.string().max(500).optional().or(z.literal('')),
      pdfUrl:z.string().max(500).optional().or(z.literal('')),
      description:z.string().max(3000).optional(), status:z.enum(['pending','draft','published','rejected','archived']).optional().default('published')
    }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error:'Invalid issue data', details:parsed.error.issues });
    const d=parsed.data;
    const definition = approvalModule('issues');
    const autoApprove = await isAutoApprove('issues');
    const reviewStatus = resolveCreateReviewState(definition, d.status, autoApprove);
    const result=await query(`
      INSERT INTO issues (title,magazine,volume,issue_number,year,published_at,cover_image_url,pdf_url,description,status)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
      RETURNING id AS "_id",title,magazine,volume,issue_number AS "issueNumber",year,
                published_at AS "publishedAt",cover_image_url AS "coverImageUrl",
                pdf_url AS "pdfUrl",description,status,created_at AS "createdAt",updated_at AS "updatedAt"`,
      [d.title,d.magazine,d.volume,d.issueNumber,d.year,d.publishedAt?new Date(d.publishedAt):new Date(),
       d.coverImageUrl||'',d.pdfUrl||'',d.description||'',reviewStatus]);
    await recordAudit(req,'CREATE_ISSUE','Issue',result.rows[0]._id,`${result.rows[0].title} (status=${reviewStatus})`);
    res.status(201).json({
      issue: result.rows[0],
      approvalPending: reviewStatus === definition.pendingValue,
      message: reviewStatus === definition.pendingValue
        ? 'Saved for admin approval. It will be published after an administrator approves it.'
        : undefined,
    });
  } catch(e) { if(e.code==='23505') return res.status(409).json({error:'This issue number already exists for that volume and year'}); next(e); }
});

app.get('/api/admin/community/posts', requireAuth, requireRole(...staffRoles), async (_req, res, next) => {
  try {
    const result = await query(`
      SELECT p.id AS "_id", p.title, p.body, p.topic, p.author_id AS "authorId",
             p.author_name AS "authorName", p.author_role AS "authorRole",
             p.author_verified AS "authorVerified", p.moderation_status AS "moderationStatus",
             p.shares_count AS "sharesCount", p.created_at AS "createdAt",
             (SELECT COUNT(*)::int FROM post_likes l WHERE l.post_id = p.id) AS "likesCount",
             COALESCE((SELECT jsonb_agg(jsonb_build_object('authorName', c.author_name, 'authorRole', c.author_role, 'body', c.body, 'createdAt', c.created_at) ORDER BY c.created_at)
                       FROM post_comments c WHERE c.post_id = p.id), '[]'::jsonb) AS comments,
             COALESCE((SELECT jsonb_agg(jsonb_build_object('id', r.id, 'reportedByName', r.reported_by_name, 'reason', r.reason, 'status', r.status, 'createdAt', r.created_at) ORDER BY r.created_at DESC)
                       FROM post_reports r WHERE r.post_id = p.id), '[]'::jsonb) AS reports
        FROM community_posts p ORDER BY p.created_at DESC LIMIT 200`);
    res.json({ items: result.rows });
  } catch (e) { next(e); }
});

app.patch('/api/admin/community/posts/:id/moderate', requireAuth, requireRole(...staffRoles), async (req, res, next) => {
  try {
    const status = req.body?.moderationStatus;
    if (!['pending', 'approved', 'rejected'].includes(status)) return res.status(400).json({ error: 'Invalid moderation status' });
    const result = await query(`
      UPDATE community_posts SET moderation_status = $2, updated_at = NOW()
       WHERE id = $1
       RETURNING id AS "_id", title, body, topic, author_name AS "authorName",
                 author_role AS "authorRole", moderation_status AS "moderationStatus",
                 shares_count AS "sharesCount", created_at AS "createdAt"`, [req.params.id, status]);
    if (!result.rowCount) return res.status(404).json({ error: 'Post not found' });
    await recordAudit(req, 'MODERATE_POST', 'CommunityPost', result.rows[0]._id, `status=${status}`);
    res.json({ post: result.rows[0] });
  } catch (e) { next(e); }
});

app.get('/api/admin/videos', requireAuth, requireRole(...staffRoles), async (_req, res, next) => {
  try {
    const result = await query(`
      SELECT id AS "_id", title, description, category, creator_id AS "creatorId",
             creator_name AS "creatorName", creator_role AS "creatorRole",
             video_url AS "videoUrl", storage_mode AS "storageMode",
             moderation_status AS "moderationStatus", likes_count AS "likesCount",
             shares_count AS "sharesCount", contest_id AS "contestId",
             votes_count AS "votesCount", created_at AS "createdAt",
             COALESCE((SELECT jsonb_agg(jsonb_build_object('id', r.id, 'reportedByName', r.reported_by_name, 'reason', r.reason, 'status', r.status, 'createdAt', r.created_at) ORDER BY r.created_at DESC)
                       FROM video_reports r WHERE r.video_id = videos.id), '[]'::jsonb) AS reports
        FROM videos ORDER BY created_at DESC LIMIT 200`);
    res.json({ items: result.rows });
  } catch (e) { next(e); }
});

app.patch('/api/admin/videos/:id/moderate', requireAuth, requireRole(...staffRoles), async (req, res, next) => {
  try {
    const status = req.body?.moderationStatus;
    if (!['pending', 'approved', 'rejected'].includes(status)) return res.status(400).json({ error: 'Invalid video moderation status' });
    const result = await query(`
      UPDATE videos SET moderation_status = $2, updated_at = NOW()
       WHERE id = $1
       RETURNING id AS "_id", title, description, category, creator_name AS "creatorName",
                 creator_role AS "creatorRole", video_url AS "videoUrl",
                 moderation_status AS "moderationStatus", likes_count AS "likesCount",
                 shares_count AS "sharesCount", contest_id AS "contestId",
                 votes_count AS "votesCount", created_at AS "createdAt"`, [req.params.id, status]);
    if (!result.rowCount) return res.status(404).json({ error: 'Video not found' });
    await recordAudit(req, 'MODERATE_VIDEO', 'ShortVideo', result.rows[0]._id, `status=${status}`);
    res.json({ video: result.rows[0] });
  } catch (e) { next(e); }
});

app.post('/api/admin/contests', requireAuth, requireRole(...staffRoles), moderateFields(['title','rules']), async(req,res,next)=>{
 try{const p=z.object({title:z.string().trim().min(3).max(220),category:z.string().max(100).optional().default('Science Experiments'),rules:z.string().trim().min(5).max(4000),deadline:deadlineDateSchema,status:z.enum(['open','judging','completed']).optional().default('open')}).safeParse(req.body);if(!p.success)return res.status(400).json({error:'Invalid contest details',details:p.error.issues});const d=p.data;const autoApprove=await isAutoApprove('contests');const approvalStatus=autoApprove?'approved':'pending';const r=await query(`INSERT INTO contests(title,category,rules,deadline,status,approval_status) VALUES($1,$2,$3,$4,$5,$6) RETURNING id AS "_id",title,category,rules,deadline,status,approval_status AS "approvalStatus",winner_submission_id AS "winnerSubmissionId",created_at AS "createdAt",updated_at AS "updatedAt"`,[d.title,d.category,d.rules,new Date(d.deadline),d.status,approvalStatus]);await recordAudit(req,'CREATE_CONTEST','Contest',r.rows[0]._id,`${r.rows[0].title} (approval=${approvalStatus})`);res.status(201).json({contest:r.rows[0],approvalPending:approvalStatus==='pending',message:approvalStatus==='pending'?'Saved for admin approval. It will be visible publicly after an administrator approves it.':undefined});}catch(e){next(e);}
});
app.patch('/api/admin/contests/:id/judge',requireAuth,requireRole(...staffRoles),async(req,res,next)=>{
 try{const p=z.object({status:z.enum(['open','judging','completed']).optional().default('completed'),winnerSubmissionId:uuidSchema.nullable().optional()}).safeParse(req.body);if(!p.success)return res.status(400).json({error:'Invalid contest judgement'});const r=await query(`UPDATE contests SET status=$2,winner_submission_id=$3,updated_at=NOW() WHERE id=$1 RETURNING id AS "_id",title,category,rules,deadline,status,winner_submission_id AS "winnerSubmissionId",created_at AS "createdAt",updated_at AS "updatedAt"`,[req.params.id,p.data.status,p.data.winnerSubmissionId||null]);if(!r.rowCount)return res.status(404).json({error:'Contest not found'});await recordAudit(req,'JUDGE_CONTEST','Contest',r.rows[0]._id,`status=${r.rows[0].status}`);res.json({contest:r.rows[0]});}catch(e){next(e);}
});
app.post('/api/admin/science-feed',requireAuth,requireRole(...staffRoles),moderateFields(['title','summary']),async(req,res,next)=>{
 try{const p=z.object({title:z.string().trim().min(4).max(300),summary:z.string().trim().min(10).max(3000),category:z.enum(['Space & Astronomy','AI & Technology','Physics','Chemistry','Biology','Environment','Experiments','Research']).default('Research'),publisher:z.string().trim().min(2).max(180),sourceUrl:z.string().url().max(500),publishedAt:z.string().optional(),trending:z.boolean().optional().default(false)}).safeParse(req.body);if(!p.success)return res.status(400).json({error:'Invalid science item',details:p.error.issues});const d=p.data;const autoApprove=await isAutoApprove('science_items');const approvalStatus=autoApprove?'approved':'pending';const r=await query(`INSERT INTO science_items(title,summary,category,publisher,source_url,published_at,trending,is_sample_data,approval_status) VALUES($1,$2,$3,$4,$5,$6,$7,FALSE,$8) RETURNING id AS "_id",title,summary,category,publisher,source_url AS "sourceUrl",published_at AS "publishedAt",trending,is_sample_data AS "isSampleData",approval_status AS "approvalStatus",created_at AS "createdAt",updated_at AS "updatedAt"`,[d.title,d.summary,d.category,d.publisher,d.sourceUrl,d.publishedAt?new Date(d.publishedAt):new Date(),d.trending,approvalStatus]);res.status(201).json({item:r.rows[0],approvalPending:approvalStatus==='pending',message:approvalStatus==='pending'?'Saved for admin approval. It will be visible publicly after an administrator approves it.':undefined});}catch(e){next(e);}
});
app.post('/api/admin/opportunities',requireAuth,requireRole(...staffRoles),moderateFields(['title','summary','eligibility']),async(req,res,next)=>{
 try{const p=z.object({title:z.string().trim().min(4).max(260),organization:z.string().trim().min(2).max(200),type:z.enum(['Government Job','Research Vacancy','Private Science Job','Internship','Fellowship','Scholarship','Government Exam']).default('Government Exam'),eligibility:z.string().trim().min(3).max(1000),deadline:deadlineDateSchema,location:z.string().max(160).optional().default('India'),applyUrl:z.string().url().max(500),summary:z.string().max(2000).optional().default('')}).safeParse(req.body);if(!p.success)return res.status(400).json({error:'Invalid opportunity payload',details:p.error.issues});const d=p.data;const autoApprove=await isAutoApprove('opportunities');const approvalStatus=autoApprove?'approved':'pending';const r=await query(`INSERT INTO opportunities(title,organization,type,eligibility,deadline,location,apply_url,summary,is_sample_data,approval_status) VALUES($1,$2,$3,$4,$5,$6,$7,$8,FALSE,$9) RETURNING id AS "_id",title,organization,type,eligibility,deadline,location,apply_url AS "applyUrl",summary,is_sample_data AS "isSampleData",approval_status AS "approvalStatus",created_at AS "createdAt",updated_at AS "updatedAt"`,[d.title,d.organization,d.type,d.eligibility,new Date(d.deadline),d.location,d.applyUrl,d.summary,approvalStatus]);res.status(201).json({item:r.rows[0],approvalPending:approvalStatus==='pending',message:approvalStatus==='pending'?'Saved for admin approval. It will be visible publicly after an administrator approves it.':undefined});}catch(e){next(e);}
});
app.post('/api/admin/journals',requireAuth,requireRole(...staffRoles),moderateFields(['description']),async(req,res,next)=>{
 try{const p=z.object({name:z.string().trim().min(3).max(240),publisher:z.string().trim().min(2).max(200),scope:z.enum(['Indian','International','Open-Access','Research Report','Educational Resource']).default('Open-Access'),discipline:z.string().max(120).optional().default('Multidisciplinary Science'),issn:z.string().max(50).optional().default(''),accessType:z.string().max(100).optional().default('Open Access'),url:z.string().url().max(500),description:z.string().max(1500).optional().default('')}).safeParse(req.body);if(!p.success)return res.status(400).json({error:'Invalid journal entry',details:p.error.issues});const d=p.data;const autoApprove=await isAutoApprove('journal_entries');const approvalStatus=autoApprove?'approved':'pending';const r=await query(`INSERT INTO journal_entries(name,publisher,scope,discipline,issn,access_type,url,description,approval_status) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id AS "_id",name,publisher,scope,discipline,issn,access_type AS "accessType",url,description,approval_status AS "approvalStatus",created_at AS "createdAt",updated_at AS "updatedAt"`,[d.name,d.publisher,d.scope,d.discipline,d.issn,d.accessType,d.url,d.description,approvalStatus]);res.status(201).json({item:r.rows[0],approvalPending:approvalStatus==='pending',message:approvalStatus==='pending'?'Saved for admin approval. It will be visible publicly after an administrator approves it.':undefined});}catch(e){next(e);}
});
app.post('/api/admin/science-feed/refresh',requireAuth,requireRole(...staffRoles),async(req,res,next)=>{
 try{const result=await refreshScienceFeeds();await recordAudit(req,'REFRESH_SCIENCE_FEED','ScienceFeed','',result.message);res.json({result,status:result});}catch(e){next(e);}
});
app.post('/api/admin/journals/refresh',requireAuth,requireRole(...staffRoles),async(req,res,next)=>{
 try{const result=await refreshOpenAlexJournals();await recordAudit(req,'REFRESH_JOURNALS','JournalDirectory','',result.message);res.json({result,status:result});}catch(e){next(e);}
});
app.post('/api/admin/opportunities/refresh',requireAuth,requireRole(...staffRoles),async(req,res,next)=>{
 try{const feed=await opportunityFeedService.refresh();let message='Opportunity feeds refreshed.';if(!feed.status.configured)message='OPPORTUNITY_FEED_URLS is not configured. Admin entries are unaffected.';else if(feed.status.partial)message='Some opportunity feeds could not be reached. Admin entries and cached items were kept.';else if(!feed.status.ok)message=feed.items.length?'Opportunity feeds could not be reached. Admin entries and cached items were kept.':'Opportunity feeds could not be reached. Admin entries are unaffected.';const result={...feed.status,itemCount:feed.items.length,message};await recordAudit(req,'REFRESH_OPPORTUNITY_FEEDS','OpportunityFeed','',result.message);res.json({result,status:feed.status,itemCount:feed.items.length});}catch(e){next(e);}
});
app.post('/api/admin/press-releases/refresh',requireAuth,requireRole(...staffRoles),async(req,res,next)=>{
 try{const feed=await pressFeedService.refresh();let message='Press feeds refreshed.';if(!feed.status.configured)message='PRESS_FEED_URLS is not configured. Admin press releases are unaffected.';else if(feed.status.partial)message='Some press feeds could not be reached. Admin releases and cached items were kept.';else if(!feed.status.ok)message=feed.items.length?'Press feeds could not be reached. Admin releases and cached items were kept.':'Press feeds could not be reached. Admin releases are unaffected.';const result={...feed.status,itemCount:feed.items.length,message};await recordAudit(req,'REFRESH_PRESS_FEEDS','PressFeed','',result.message);res.json({result,status:feed.status,itemCount:feed.items.length});}catch(e){next(e);}
});
app.post('/api/admin/live-sessions',requireAuth,requireRole(...staffRoles),moderateFields(['title','description']),async(req,res,next)=>{
 try{const p=z.object({title:z.string().trim().min(4).max(240),speaker:z.string().trim().min(2).max(160),sessionType:z.enum(['Live Webinar','Science Seminar','Online Class','Recorded Session']).default('Live Webinar'),scheduledAt:sessionDateTimeSchema,streamUrl:z.string().max(500).optional().default(''),recordingUrl:z.string().max(500).optional().default(''),description:z.string().max(2000).optional().default('')}).safeParse(req.body);if(!p.success)return res.status(400).json({error:'Invalid live session payload',details:p.error.issues});const d=p.data;const autoApprove=await isAutoApprove('live_sessions');const approvalStatus=autoApprove?'approved':'pending';const r=await query(`INSERT INTO live_sessions(title,speaker,session_type,scheduled_at,stream_url,recording_url,description,approval_status) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id AS "_id",title,speaker,session_type AS "sessionType",scheduled_at AS "scheduledAt",stream_url AS "streamUrl",recording_url AS "recordingUrl",description,approval_status AS "approvalStatus",created_at AS "createdAt",updated_at AS "updatedAt"`,[d.title,d.speaker,d.sessionType,new Date(d.scheduledAt),d.streamUrl,d.recordingUrl,d.description,approvalStatus]);res.status(201).json({session:r.rows[0],approvalPending:approvalStatus==='pending',message:approvalStatus==='pending'?'Saved for admin approval. It will be visible publicly after an administrator approves it.':undefined});}catch(e){next(e);}
});
app.post('/api/admin/notifications',requireAuth,requireRole(...staffRoles),moderateFields(['title','message']),async(req,res,next)=>{
 try{const p=z.object({title:z.string().trim().min(3).max(200),message:z.string().trim().min(4).max(1500),audienceRole:z.string().max(60).optional().default('all'),category:z.string().max(80).optional().default('announcement'),linkUrl:z.string().max(500).optional().default('')}).safeParse(req.body);if(!p.success)return res.status(400).json({error:'Invalid notification payload',details:p.error.issues});const d=p.data;const autoApprove=await isAutoApprove('notifications');const approvalStatus=autoApprove?'approved':'pending';const r=await query(`INSERT INTO notifications(title,message,audience_role,category,link_url,approval_status) VALUES($1,$2,$3,$4,$5,$6) RETURNING id AS "_id",title,message,audience_role AS "audienceRole",category,link_url AS "linkUrl",approval_status AS "approvalStatus",created_at AS "createdAt",updated_at AS "updatedAt"`,[d.title,d.message,d.audienceRole,d.category,d.linkUrl,approvalStatus]);await recordAudit(req,'CREATE_NOTIFICATION','NotificationItem',r.rows[0]._id,`${r.rows[0].title} (approval=${approvalStatus})`);res.status(201).json({item:r.rows[0],approvalPending:approvalStatus==='pending',message:approvalStatus==='pending'?'Saved for admin approval. It will be visible publicly after an administrator approves it.':undefined});}catch(e){next(e);}
});

// --- APPROVAL CONTROL (per-module settings, pending queue, manual + bulk approval) ---
app.get('/api/admin/approval-settings', requireAuth, requireRole(...staffRoles), async (req, res, next) => {
  try {
    await ensureApprovalSettings();
    const [settings, counts] = await Promise.all([
      query(`SELECT s.module, s.auto_approve AS "autoApprove", s.updated_by AS "updatedBy",
                    s.updated_at AS "updatedAt", u.email AS "updatedByEmail"
               FROM approval_settings s LEFT JOIN users u ON u.id = s.updated_by`),
      pendingCounts(),
    ]);
    const byKey = new Map(settings.rows.map((row) => [row.module, row]));
    const items = APPROVAL_MODULES.map((definition) => {
      const row = byKey.get(definition.key);
      return {
        module: definition.key,
        label: definition.label,
        description: definition.description,
        mode: definition.mode,
        defaultAutoApprove: definition.defaultAutoApprove,
        autoApprove: row ? Boolean(row.autoApprove) : definition.defaultAutoApprove,
        updatedAt: row?.updatedAt || null,
        updatedByEmail: row?.updatedByEmail || null,
        pendingCount: counts[definition.key] ?? 0,
      };
    });
    res.json({ items, canToggle: ['admin', 'super_admin'].includes(req.user.role) });
  } catch (e) { next(e); }
});

app.patch('/api/admin/approval-settings/:module', requireAuth, requireRole('admin', 'super_admin'), async (req, res, next) => {
  try {
    const definition = approvalModule(req.params.module);
    if (!definition) return res.status(404).json({ error: 'Unknown approval module' });
    const parsed = z.object({ autoApprove: z.boolean() }).safeParse(req.body || {});
    if (!parsed.success) return res.status(400).json({ error: 'autoApprove must be true or false' });
    await ensureApprovalSettings();
    const result = await query(`
      UPDATE approval_settings
         SET auto_approve = $2, updated_by = $3, updated_at = NOW()
       WHERE module = $1
       RETURNING module, auto_approve AS "autoApprove", updated_by AS "updatedBy", updated_at AS "updatedAt"`,
      [definition.key, parsed.data.autoApprove, req.user._id]);
    await recordAudit(req, 'UPDATE_APPROVAL_SETTING', 'ApprovalSetting', definition.key, `autoApprove=${parsed.data.autoApprove ? 'ON' : 'OFF'}`);
    res.json({
      setting: result.rows[0],
      message: `${definition.label}: auto-approval ${parsed.data.autoApprove ? 'ON' : 'OFF'}.`,
    });
  } catch (e) { next(e); }
});

app.get('/api/admin/approvals/pending', requireAuth, requireRole(...staffRoles), async (req, res, next) => {
  try {
    const requested = req.query.module ? String(req.query.module) : '';
    const definitions = requested ? [approvalModule(requested)].filter(Boolean) : APPROVAL_MODULES;
    if (requested && !definitions.length) return res.status(404).json({ error: 'Unknown approval module' });
    const modules = await Promise.all(definitions.map(async (definition) => ({
      module: definition.key,
      label: definition.label,
      items: (await query(pendingListSql(definition))).rows,
    })));
    res.json({ modules });
  } catch (e) { next(e); }
});

app.post('/api/admin/approvals/approve-all', requireAuth, requireRole(...staffRoles), async (req, res, next) => {
  const requested = req.body?.module ? String(req.body.module) : '';
  let definitions = APPROVAL_MODULES;
  if (requested) {
    const definition = approvalModule(requested);
    if (!definition) return res.status(404).json({ error: 'Unknown approval module' });
    definitions = [definition];
  }
  const client = await pool.connect();
  try {
    const approved = {};
    let total = 0;
    await client.query('BEGIN');
    for (const definition of definitions) {
      const { text, values } = approveAllSql(definition, req.user._id);
      const result = await client.query(text, values);
      if (!result.rowCount) continue;
      approved[definition.key] = result.rowCount;
      total += result.rowCount;
      await client.query(
        `INSERT INTO audit_logs (actor_id, actor_email, actor_role, action, target_type, target_id, details)
         VALUES ($1,$2,$3,$4,$5,$6,$7)`,
        [req.user._id, req.user.email, req.user.role, 'APPROVE_ALL_PENDING', definition.label, definition.key,
         `Approved ${result.rowCount} pending ${definition.label} item(s)`],
      );
    }
    await client.query('COMMIT');
    res.json({
      approved, total, module: requested || 'all',
      message: total ? `Approved ${total} pending item(s).` : 'No pending items to approve.',
    });
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    next(e);
  } finally { client.release(); }
});

app.post('/api/admin/approvals/:module/:id/approve', requireAuth, requireRole(...staffRoles), async (req, res, next) => {
  try {
    const definition = approvalModule(req.params.module);
    if (!definition) return res.status(404).json({ error: 'Unknown approval module' });
    if (!uuidSchema.safeParse(req.params.id).success) return res.status(400).json({ error: 'Invalid item id' });
    const parsed = z.object({ note: z.string().trim().max(1000).optional().default('') }).safeParse(req.body || {});
    if (!parsed.success) return res.status(400).json({ error: 'Invalid review note', details: parsed.error.issues });
    const { text, values } = approveOneSql(definition, req.params.id, req.user._id, parsed.data.note);
    const result = await query(text, values);
    if (!result.rowCount) return res.status(404).json({ error: `${definition.label} item not found` });
    await recordAudit(req, `APPROVE_${definition.key.toUpperCase()}`, definition.label, req.params.id, result.rows[0].title || '');
    res.json({ approved: true, module: definition.key, item: result.rows[0], message: `${definition.label} item approved.` });
  } catch (e) { next(e); }
});

app.post('/api/admin/approvals/:module/:id/reject', requireAuth, requireRole(...staffRoles), async (req, res, next) => {
  try {
    const definition = approvalModule(req.params.module);
    if (!definition) return res.status(404).json({ error: 'Unknown approval module' });
    if (!uuidSchema.safeParse(req.params.id).success) return res.status(400).json({ error: 'Invalid item id' });
    const parsed = z.object({ note: z.string().trim().max(1000).optional().default('') }).safeParse(req.body || {});
    if (!parsed.success) return res.status(400).json({ error: 'Invalid review note', details: parsed.error.issues });
    const { text, values } = rejectOneSql(definition, req.params.id, req.user._id, parsed.data.note);
    const result = await query(text, values);
    if (!result.rowCount) return res.status(404).json({ error: `${definition.label} item not found` });
    await recordAudit(req, `REJECT_${definition.key.toUpperCase()}`, definition.label, req.params.id, result.rows[0].title || '');
    res.json({ rejected: true, module: definition.key, item: result.rows[0], message: `${definition.label} item rejected.` });
  } catch (e) { next(e); }
});

function registerContentResource({ route, moduleKey = route, table, selectSql, orderSql, schema, fieldMap, uploadMap = {}, moderationFields = [], targetType }) {
  const updateSchema = schema.partial();

  function collectEntries(data) {
    return Object.entries(fieldMap)
      .filter(([key]) => data[key] !== undefined)
      .map(([key, column]) => [column, data[key]]);
  }

  app.get(`/api/admin/${route}`, requireAuth, requireRole(...staffRoles), async (_req, res, next) => {
    try {
      const result = await query(`SELECT ${selectSql} FROM ${table} ORDER BY ${orderSql} LIMIT 300`);
      res.json({ items: result.rows });
    } catch (e) { next(e); }
  });

  app.post(`/api/admin/${route}`, requireAuth, requireRole(...staffRoles), contentUploadFields, moderateFields(moderationFields), async (req, res, next) => {
    let stored = [];
    try {
      const parsed = schema.safeParse(req.body || {});
      if (!parsed.success) return res.status(400).json({ error: `Invalid ${route} data`, details: parsed.error.issues });
      const data = { ...parsed.data };
      const uploaded = await persistUploads(req);
      stored = Object.values(uploaded);
      for (const [field, key] of Object.entries(uploadMap)) {
        if (uploaded[field]) data[key] = uploaded[field];
      }
      const definition = approvalModule(moduleKey);
      let pendingApproval = false;
      if (definition) {
        const autoApprove = await isAutoApprove(definition.key);
        if (definition.mode === 'approval') {
          data.approvalStatus = resolveCreateReviewState(definition, undefined, autoApprove);
          pendingApproval = data.approvalStatus === definition.pendingValue;
        } else {
          data.status = resolveCreateReviewState(definition, data.status, autoApprove);
          pendingApproval = data.status === definition.pendingValue;
        }
      }
      const entries = collectEntries(data);
      const columns = entries.map(([column]) => column);
      const values = entries.map(([, value]) => value);
      const placeholders = columns.map((_, index) => `$${index + 1}`);
      const result = await query(
        `WITH inserted AS (
           INSERT INTO ${table} (${columns.join(', ')})
           VALUES (${placeholders.join(', ')})
           RETURNING *
         )
         SELECT ${selectSql} FROM inserted`,
        values,
      );
      const row = result.rows[0];
      await recordAudit(req, `CREATE_${targetType}`, targetType, row._id, `${String(data.title || data.name || data.text || data.year || '')}${pendingApproval ? ' (pending approval)' : ''}`);
      res.status(201).json({
        item: row,
        approvalPending: pendingApproval,
        message: pendingApproval
          ? 'Saved for admin approval. It will be visible publicly after an administrator approves it.'
          : undefined,
      });
    } catch (e) {
      await cleanupStoredUploads(stored);
      if (e.code === '23505') return res.status(409).json({ error: `Duplicate ${targetType.toLowerCase()} value. Use a unique slug/name.` });
      next(e);
    } finally {
      await cleanupIncomingUploads(req);
    }
  });

  app.patch(`/api/admin/${route}/:id`, requireAuth, requireRole(...staffRoles), contentUploadFields, moderateFields(moderationFields), async (req, res, next) => {
    let stored = [];
    try {
      if (!uuidSchema.safeParse(req.params.id).success) return res.status(400).json({ error: `Invalid ${route} id` });
      const parsed = updateSchema.safeParse(req.body || {});
      if (!parsed.success) return res.status(400).json({ error: `Invalid ${route} data`, details: parsed.error.issues });
      const data = { ...parsed.data };
      if (!Object.keys(data).length && !uploadedFiles(req).length) return res.status(400).json({ error: 'No changes supplied' });
      const uploaded = await persistUploads(req);
      stored = Object.values(uploaded);
      for (const [field, key] of Object.entries(uploadMap)) {
        if (uploaded[field]) data[key] = uploaded[field];
      }
      const entries = collectEntries(data);
      if (!entries.length) { await cleanupStoredUploads(stored); return res.status(400).json({ error: 'No changes supplied' }); }
      const values = entries.map(([, value]) => value);
      const sets = entries.map(([column], index) => `${column} = $${index + 1}`);
      values.push(req.params.id);
      const result = await query(
        `WITH updated AS (
           UPDATE ${table} SET ${sets.join(', ')}, updated_at = NOW()
            WHERE id = $${values.length}
            RETURNING *
         )
         SELECT ${selectSql} FROM updated`,
        values,
      );
      if (!result.rowCount) { await cleanupStoredUploads(stored); return res.status(404).json({ error: `${targetType} not found` }); }
      await recordAudit(req, `UPDATE_${targetType}`, targetType, req.params.id, Object.keys(data).join(', '));
      res.json({ item: result.rows[0] });
    } catch (e) {
      await cleanupStoredUploads(stored);
      if (e.code === '23505') return res.status(409).json({ error: `Duplicate ${targetType.toLowerCase()} value. Use a unique slug/name.` });
      next(e);
    } finally {
      await cleanupIncomingUploads(req);
    }
  });

  app.delete(`/api/admin/${route}/:id`, requireAuth, requireRole('admin', 'super_admin'), async (req, res, next) => {
    try {
      if (!uuidSchema.safeParse(req.params.id).success) return res.status(400).json({ error: `Invalid ${route} id` });
      const result = await query(`DELETE FROM ${table} WHERE id = $1 RETURNING id AS "_id"`, [req.params.id]);
      if (!result.rowCount) return res.status(404).json({ error: `${targetType} not found` });
      await recordAudit(req, `DELETE_${targetType}`, targetType, req.params.id, '');
      res.status(204).end();
    } catch (e) { next(e); }
  });
}

const contentStatusSchema = z.enum(['pending', 'draft', 'published', 'rejected', 'archived']).optional().default('published');
const sortOrderSchema = z.preprocess(
  value => (value === '' || value === null || value === undefined ? undefined : Number(value)),
  z.number().int().min(0).max(100000).optional().default(0),
);
const contentDateSchema = z.preprocess(value => {
  if (value === '' || value === null || value === undefined) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date;
}, z.date().optional());

registerContentResource({
  route: 'programs',
  moduleKey: 'programs',
  table: 'programs',
  targetType: 'Program',
  selectSql: `id AS "_id", title, category, summary, description, location,
    start_date AS "startDate", end_date AS "endDate",
    cover_image_url AS "coverImageUrl", attachment_url AS "attachmentUrl",
    external_url AS "externalUrl", status,
    created_at AS "createdAt", updated_at AS "updatedAt"`,
  orderSql: 'created_at DESC',
  moderationFields: ['title', 'category', 'summary', 'description', 'location'],
  uploadMap: { coverImage: 'coverImageUrl', attachment: 'attachmentUrl' },
  fieldMap: {
    title: 'title', category: 'category', summary: 'summary', description: 'description',
    location: 'location', startDate: 'start_date', endDate: 'end_date',
    coverImageUrl: 'cover_image_url', attachmentUrl: 'attachment_url',
    externalUrl: 'external_url', status: 'status',
  },
  schema: z.object({
    title: z.string().trim().min(3).max(240),
    category: z.string().trim().max(100).optional().default('Science Program'),
    summary: z.string().trim().max(3000).optional().default(''),
    description: z.string().max(20000).optional().default(''),
    location: z.string().trim().max(160).optional().default(''),
    startDate: optionalDateOnly,
    endDate: optionalDateOnly,
    coverImageUrl: z.string().max(500).optional().default(''),
    attachmentUrl: z.string().max(500).optional().default(''),
    externalUrl: z.string().max(500).optional().default(''),
    status: contentStatusSchema,
  }),
});

registerContentResource({
  route: 'projects',
  moduleKey: 'projects',
  table: 'student_projects',
  targetType: 'StudentProject',
  selectSql: `id AS "_id", title, students, school, district, class_level AS "classLevel",
    category, mentor, summary, description, project_year AS "projectYear",
    cover_image_url AS "coverImageUrl", attachment_url AS "attachmentUrl",
    external_url AS "externalUrl", status,
    created_at AS "createdAt", updated_at AS "updatedAt"`,
  orderSql: 'project_year DESC NULLS LAST, created_at DESC',
  moderationFields: ['title', 'students', 'school', 'district', 'classLevel', 'category', 'mentor', 'summary', 'description'],
  uploadMap: { coverImage: 'coverImageUrl', attachment: 'attachmentUrl' },
  fieldMap: {
    title: 'title', students: 'students', school: 'school', district: 'district',
    classLevel: 'class_level', category: 'category', mentor: 'mentor', summary: 'summary',
    description: 'description', projectYear: 'project_year',
    coverImageUrl: 'cover_image_url', attachmentUrl: 'attachment_url',
    externalUrl: 'external_url', status: 'status',
  },
  schema: z.object({
    title: z.string().trim().min(3).max(240),
    students: z.string().trim().max(300).optional().default(''),
    school: z.string().trim().max(240).optional().default(''),
    district: z.string().trim().max(120).optional().default('Coimbatore'),
    classLevel: z.string().trim().max(80).optional().default(''),
    category: z.string().trim().max(100).optional().default('Science'),
    mentor: z.string().trim().max(160).optional().default(''),
    summary: z.string().trim().max(3000).optional().default(''),
    description: z.string().max(20000).optional().default(''),
    projectYear: optionalInteger(1900, 2200),
    coverImageUrl: z.string().max(500).optional().default(''),
    attachmentUrl: z.string().max(500).optional().default(''),
    externalUrl: z.string().max(500).optional().default(''),
    status: contentStatusSchema,
  }),
});

registerContentResource({
  route: 'press-releases',
  moduleKey: 'press_releases',
  table: 'press_releases',
  targetType: 'PressRelease',
  selectSql: `id AS "_id", title, slug, summary, body, category, location,
    published_at AS "publishedAt", cover_image_url AS "coverImageUrl",
    attachment_url AS "attachmentUrl", status,
    created_at AS "createdAt", updated_at AS "updatedAt"`,
  orderSql: 'published_at DESC, created_at DESC',
  moderationFields: ['title', 'summary', 'body', 'category', 'location'],
  uploadMap: { coverImage: 'coverImageUrl', attachment: 'attachmentUrl' },
  fieldMap: {
    title: 'title', slug: 'slug', summary: 'summary', body: 'body', category: 'category',
    location: 'location', publishedAt: 'published_at', coverImageUrl: 'cover_image_url',
    attachmentUrl: 'attachment_url', status: 'status',
  },
  schema: z.object({
    title: z.string().trim().min(3).max(300),
    slug: z.string().trim().min(3).max(300).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use lowercase letters, numbers and hyphens'),
    summary: z.string().trim().max(3000).optional().default(''),
    body: z.string().trim().min(10).max(100000),
    category: z.string().trim().max(100).optional().default('Science Forum Activity'),
    location: z.string().trim().max(160).optional().default('Coimbatore'),
    publishedAt: contentDateSchema,
    coverImageUrl: z.string().max(500).optional().default(''),
    attachmentUrl: z.string().max(500).optional().default(''),
    status: contentStatusSchema,
  }),
});

registerContentResource({
  route: 'timeline',
  moduleKey: 'timeline',
  table: 'history_timeline',
  targetType: 'TimelineEntry',
  selectSql: `id AS "_id", year, title, description, sort_order AS "sortOrder", status,
    created_at AS "createdAt", updated_at AS "updatedAt"`,
  orderSql: 'sort_order ASC, year ASC, created_at ASC',
  moderationFields: ['year', 'title', 'description'],
  fieldMap: { year: 'year', title: 'title', description: 'description', sortOrder: 'sort_order', status: 'status' },
  schema: z.object({
    year: z.string().trim().min(1).max(20),
    title: z.string().trim().min(2).max(240),
    description: z.string().trim().max(3000).optional().default(''),
    sortOrder: sortOrderSchema,
    status: contentStatusSchema,
  }),
});

registerContentResource({
  route: 'members',
  moduleKey: 'members',
  table: 'forum_members',
  targetType: 'ForumMember',
  selectSql: `id AS "_id", name, designation, district, phone, category, bio, photo_url AS "photoUrl",
    email, profile_url AS "profileUrl", sort_order AS "sortOrder", status,
    created_at AS "createdAt", updated_at AS "updatedAt"`,
  orderSql: 'sort_order ASC, name ASC',
  moderationFields: ['name', 'designation', 'district', 'category', 'bio'],
  fieldMap: {
    name: 'name', designation: 'designation', district: 'district',
    phone: 'phone', category: 'category', bio: 'bio',
    photoUrl: 'photo_url', email: 'email', profileUrl: 'profile_url',
    sortOrder: 'sort_order', status: 'status',
  },
  schema: z.object({
    name: z.string().trim().min(2).max(160),
    designation: z.string().trim().max(200).optional().default(''),
    district: z.string().trim().max(120).optional().default('Coimbatore'),
    phone: z.string().trim().regex(/^[0-9+\-\s()]{0,30}$/, 'Invalid phone number').optional().default(''),
    category: z.string().trim().max(120).optional().default(''),
    bio: z.string().max(2000).optional().default(''),
    photoUrl: z.string().max(500).optional().default(''),
    email: z.string().trim().max(254).optional().default(''),
    profileUrl: z.string().max(500).optional().default(''),
    sortOrder: sortOrderSchema,
    status: contentStatusSchema,
  }),
});

registerContentResource({
  route: 'academy-profiles',
  moduleKey: 'academy_profiles',
  table: 'academy_profiles',
  targetType: 'AcademyProfile',
  selectSql: `id AS "_id", name, tagline, description, exams, highlights, location,
    phone, email, website_url AS "websiteUrl", image_url AS "imageUrl", status,
    created_at AS "createdAt", updated_at AS "updatedAt"`,
  orderSql: 'created_at ASC, name ASC',
  moderationFields: ['name', 'tagline', 'description', 'exams', 'highlights', 'location'],
  fieldMap: {
    name: 'name', tagline: 'tagline', description: 'description', exams: 'exams',
    highlights: 'highlights', location: 'location', phone: 'phone', email: 'email',
    websiteUrl: 'website_url', imageUrl: 'image_url', status: 'status',
  },
  schema: z.object({
    name: z.string().trim().min(2).max(200),
    tagline: z.string().trim().max(300).optional().default(''),
    description: z.string().max(20000).optional().default(''),
    exams: z.string().max(4000).optional().default(''),
    highlights: z.string().max(4000).optional().default(''),
    location: z.string().trim().max(200).optional().default(''),
    phone: z.string().trim().max(80).optional().default(''),
    email: z.string().trim().max(254).optional().default(''),
    websiteUrl: z.string().max(500).optional().default(''),
    imageUrl: z.string().max(500).optional().default(''),
    status: contentStatusSchema,
  }),
});

registerContentResource({
  route: 'ticker-headlines',
  moduleKey: 'ticker_headlines',
  table: 'ticker_headlines',
  targetType: 'TickerHeadline',
  selectSql: `id AS "_id", text, link_url AS "linkUrl", category, active,
    approval_status AS "approvalStatus",
    sort_order AS "sortOrder", created_at AS "createdAt", updated_at AS "updatedAt"`,
  orderSql: 'sort_order ASC, created_at DESC',
  moderationFields: ['text', 'category'],
  fieldMap: {
    text: 'text', linkUrl: 'link_url', category: 'category', active: 'active',
    sortOrder: 'sort_order', approvalStatus: 'approval_status',
  },
  schema: z.object({
    text: z.string().trim().min(3).max(240),
    linkUrl: z.string().trim().max(500).optional().default(''),
    category: z.string().trim().max(80).optional().default('Headline'),
    active: z.preprocess(value => {
      if (value === '' || value === null || value === undefined) return undefined;
      if (typeof value === 'string') return ['true', '1', 'on', 'yes'].includes(value.toLowerCase());
      return Boolean(value);
    }, z.boolean().optional().default(true)),
    sortOrder: sortOrderSchema,
  }),
});

app.get('/api/admin/audit-logs', requireAuth, requireRole('admin', 'super_admin'), async (_req, res, next) => {
  try {
    const result = await query(`
      SELECT id AS "_id", actor_id AS "actorId", actor_email AS "actorEmail",
             actor_role AS "actorRole", action, target_type AS "targetType",
             target_id AS "targetId", details, created_at AS "createdAt"
        FROM audit_logs ORDER BY created_at DESC LIMIT 150`);
    res.json({ items: result.rows });
  } catch (e) { next(e); }
});

app.post('/api/screening/check',requireAuth,requireRole(...staffRoles),rateLimit({windowMs:60000,limit:5}),async(req,res,next)=>{
 try{const p=z.object({text:z.string().trim().min(1).max(1000000).optional(),articleId:uuidSchema.optional(),useQuetext:z.boolean().default(false)}).refine(d=>Boolean(d.text)!==Boolean(d.articleId)).safeParse(req.body);if(!p.success)return res.status(400).json({error:'Choose a saved article or enter manuscript text (up to 1,000,000 characters).'});let manuscript=p.data.text;if(p.data.articleId){const a=await query('SELECT abstract,full_text AS "fullText" FROM articles WHERE id=$1',[p.data.articleId]);if(!a.rowCount)return res.status(404).json({error:'Article no longer exists.'});manuscript=a.rows[0].fullText?.trim()||a.rows[0].abstract;}const screening=createScreening(manuscript);if(screening.eligible){const sources=await query(`SELECT id AS "_id",title,slug,abstract,full_text AS "fullText" FROM articles WHERE status='published' AND ($1::uuid IS NULL OR id<>$1) ORDER BY published_at DESC NULLS LAST,id DESC LIMIT 5000`,[p.data.articleId||null]);for(const source of sources.rows)screening.compare(source);}const result=screening.report();if(p.data.useQuetext&&result.eligible)result.quetext=await scanQuetext({owner:String(req.user._id),title:'Editorial screening',text:manuscript});res.json(result);}catch(e){next(e);}
});

app.use((_req, res) => res.status(404).json({ error: 'Route not found' }));
app.use((err, _req, res, next) => {
  if (res.headersSent) return next(err);
  if (err instanceof multer.MulterError) {
    const tooLarge = err.code === 'LIMIT_FILE_SIZE';
    return res.status(tooLarge ? 413 : 400).json({ error: tooLarge ? 'Uploaded file exceeds the allowed size limit.' : err.message });
  }
  if (err?.code === '23505' && String(err.constraint || '').includes('submission_key')) return res.status(409).json({ error: 'This content was already submitted.' });
  if (err?.code === '23505') return res.status(409).json({ error: 'A record with that unique value already exists' });
  if (err?.type === 'entity.parse.failed') return res.status(400).json({ error: 'Request body must be valid JSON' });
  if (err?.name === 'ValidationError' || err?.code === '23514' || err?.code === '22P02') {
    return res.status(400).json({ error: 'Invalid data', details: Object.values(err.errors || {}).map((item) => item.message) });
  }
  if (err?.message === 'Origin not allowed by CORS') return res.status(403).json({ error: err.message });
  if (err?.message === 'Unsupported file type') return res.status(400).json({ error: err.message });
  console.error(err);
  res.status(500).json({
    error: config.nodeEnv === 'production' ? 'Internal server error' : err.message || 'Internal server error',
  });
});

let liveFeedTimers = [];

function startLiveFeedSync() {
  if (!config.liveFeedsEnabled) {
    console.log('[live-feeds] Live external feeds are disabled (LIVE_FEEDS_ENABLED=false).');
    return;
  }
  const run = (label, task) => Promise.resolve()
    .then(task)
    .then((result) => console.log(`[live-feeds] ${label}: ${result?.message || 'done'}`))
    .catch((err) => console.warn(`[live-feeds] ${label} failed: ${String(err?.message || err).slice(0, 300)}`));

  run('science feeds on startup', refreshScienceFeeds);
  if (config.openAlexEnabled) run('journal indexing on startup', refreshOpenAlexJournals);

  liveFeedTimers = [
    setInterval(() => run('science feeds scheduled refresh', refreshScienceFeeds), config.scienceFeedRefreshMinutes * 60 * 1000),
  ];
  if (config.openAlexEnabled) {
    liveFeedTimers.push(setInterval(
      () => run('journal indexing scheduled refresh', refreshOpenAlexJournals),
      config.openAlexRefreshMinutes * 60 * 1000,
    ));
  }
  for (const timer of liveFeedTimers) timer.unref?.();
}

async function startServer() {
  try { await checkDatabaseConnection(); console.log('PostgreSQL connected'); }
  catch (err) { console.error('Failed to connect to PostgreSQL:', err.message); process.exit(1); }
  const server=app.listen(config.port,()=>console.log(`API listening on ${config.port}`));
  server.on('error',err=>{if(err.code==='EADDRINUSE')console.error(`Port ${config.port} is already in use. Stop the other process or set PORT to a different value.`);else console.error('Server error:',err);process.exit(1);});
  startLiveFeedSync();
  for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>{console.log(`Received ${signal}, shutting down...`);for(const timer of liveFeedTimers)clearInterval(timer);server.close(async()=>{await closeDatabase();process.exit(0);});});
}

if (process.env.SKIP_SERVER_LISTEN !== 'true') {
  await startServer();
}

export default app;
