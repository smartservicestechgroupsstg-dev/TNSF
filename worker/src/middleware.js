import { createHash } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { config } from './config.js';
import { query } from './db.js';

// Express-compatible middleware (req, res, next) — same contract as backend/src/middleware.js.
export async function requireAuth(req, res, next) {
  try {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : '';
    if (!token) return res.status(401).json({ error: 'Authentication required' });

    const payload = jwt.verify(token, config.jwtSecret, {
      algorithms: ['HS256'],
      issuer: 'tnsf-science-platform-api',
      audience: 'tnsf-platform',
    });

    req.sessionDigest = createHash('sha256').update(token).digest('hex');
    req.sessionExpiresAt = new Date(payload.exp * 1000);

    const revoked = await query(
      'SELECT 1 FROM revoked_sessions WHERE session_digest = $1 AND expires_at > NOW()',
      [req.sessionDigest],
    );
    if (revoked.rowCount) return res.status(401).json({ error: 'Session ended' });

    const result = await query(
      `SELECT id AS "_id", name, email, role, active,
              email_verified AS "emailVerified",
              profile_verified AS "profileVerified",
              institution, district
         FROM users
        WHERE id = $1
        LIMIT 1`,
      [payload.sub],
    );
    const user = result.rows[0];
    if (!user || !user.active) {
      return res.status(401).json({ error: 'Account unavailable or suspended' });
    }

    req.user = user;
    return next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired session' });
  }
}

export async function optionalAuth(req, _res, next) {
  try {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : '';
    if (!token) return next();

    const payload = jwt.verify(token, config.jwtSecret, {
      algorithms: ['HS256'],
      issuer: 'tnsf-science-platform-api',
      audience: 'tnsf-platform',
    });

    const digest = createHash('sha256').update(token).digest('hex');
    const revoked = await query(
      'SELECT 1 FROM revoked_sessions WHERE session_digest = $1 AND expires_at > NOW()',
      [digest],
    );
    if (revoked.rowCount) return next();

    const result = await query(
      `SELECT id AS "_id", name, email, role, active,
              email_verified AS "emailVerified",
              profile_verified AS "profileVerified",
              institution, district
         FROM users
        WHERE id = $1
        LIMIT 1`,
      [payload.sub],
    );
    const user = result.rows[0];
    if (user && user.active) req.user = user;
  } catch {
    // Optional auth: invalid or expired tokens simply leave the request anonymous.
  }
  return next();
}

export const requireRole = (...roles) => (req, res, next) => {
  const user = req.user;
  if (!user) return res.status(401).json({ error: 'Authentication required' });
  if (user.role === 'super_admin') return next();
  if (!roles.includes(user.role)) {
    return res.status(403).json({ error: 'Insufficient permissions for this action' });
  }
  return next();
};

export async function recordAudit(req, action, targetType, targetId = '', details = '') {
  try {
    const user = req.user;
    await query(
      `INSERT INTO audit_logs
        (actor_id, actor_email, actor_role, action, target_type, target_id, details)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        user?._id || null,
        user?.email || 'anonymous',
        user?.role || 'guest',
        action,
        targetType,
        String(targetId || ''),
        String(details || '').slice(0, 1000),
      ],
    );
  } catch (err) {
    console.warn('[audit] Failed to persist audit log:', err.message);
  }
}
