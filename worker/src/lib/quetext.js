import crypto from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { query } from '../db.js';

// The PostgreSQL primary key reserves one scan per content hash across API instances.
const postgresScanStore = {
  async findById(hash) {
    const result = await query(
      'SELECT content_hash, report_id, expires_at FROM quetext_scans WHERE content_hash = $1 AND expires_at > NOW()',
      [hash],
    );
    const row = result.rows[0];
    if (!row) return null;
    return {
      _id: row.content_hash,
      reportId: row.report_id,
      expiresAt: row.expires_at,
      async save() {
        await query(
          'UPDATE quetext_scans SET report_id = $2, expires_at = $3 WHERE content_hash = $1',
          [this._id, this.reportId, this.expiresAt],
        );
      },
    };
  },
  async create({ _id, expiresAt }) {
    try {
      await query(
        'INSERT INTO quetext_scans (content_hash, expires_at) VALUES ($1, $2)',
        [_id, expiresAt],
      );
    } catch (error) {
      throw error;
    }
    return {
      _id,
      reportId: null,
      expiresAt,
      async save() {
        await query(
          'UPDATE quetext_scans SET report_id = $2, expires_at = $3 WHERE content_hash = $1',
          [this._id, this.reportId, this.expiresAt],
        );
      },
    };
  },
};

export function interpretReport(data, id) {
  if (String(data?.id) !== id) throw new Error('Unexpected report ID');
  if (data.status === 'in-progress') return { status: 'pending' };
  if (data.status !== 'completed' || data.percentage !== 100 || !Array.isArray(data.matches)) throw new Error('Incomplete report');
  const score = data.score;
  if (score !== null && (!Number.isFinite(score) || score < 0 || score > 100)) throw new Error('Invalid score');
  if (!data.matches.length && (score === 0 || score === null)) return { status: 'clear', score };
  const match = data.matches[0];
  const url = match?.source?.url;
  return { status: 'match', score, phrase: String(match?.input_text_match || '').slice(0, 300),
    url: typeof url === 'string' && /^https?:\/\//i.test(url) ? url : undefined };
}

export async function scanQuetext({ owner, title, text }, {
  key = process.env.QUETEXT_API_KEY, store = postgresScanStore, fetcher = fetch, pause = delay,
} = {}) {
  if (!key?.trim()) return { status: 'unavailable' };
  if (text.trim().split(/\s+/u).length > 50000) return { status: 'too_long' };
  const hash = crypto.createHash('sha256').update(JSON.stringify([owner, title, text])).digest('hex');
  async function request(path, options) {
    const response = await fetcher('https://www.quetext.com/api/v2/report' + path, {
      ...options, headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'X-API-Key': key },
      redirect: 'error', signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw new Error('Quetext request failed');
    const body = await response.json();
    if (body.status !== true || !body.data) throw new Error('Invalid Quetext response');
    return body.data;
  }
  try {
    let saved = await store.findById(hash);
    if (!saved) {
      try {
        saved = await store.create({ _id: hash, expiresAt: new Date(Date.now() + 120000) });
      } catch (error) {
        if (error.code === '23505') return { status: 'pending' };
        throw error;
      }
      const result = await request('', { method: 'POST', body: JSON.stringify({ title, text }) });
      if (!['number', 'string'].includes(typeof result.id) || !String(result.id).trim()) throw new Error('Missing report ID');
      saved.reportId = String(result.id);
      saved.expiresAt = new Date(Date.now() + 7 * 86400000);
      await saved.save();
    }
    if (!saved.reportId) return { status: 'pending' };
    for (let attempt = 0; attempt < 3; attempt++) {
      if (attempt) await pause(2000);
      const data = await request('/' + encodeURIComponent(saved.reportId), { method: 'GET' });
      const result = interpretReport(data, saved.reportId);
      if (result.status !== 'pending') return result;
    }
    return { status: 'pending' };
  } catch { return { status: 'unavailable' }; }
}
