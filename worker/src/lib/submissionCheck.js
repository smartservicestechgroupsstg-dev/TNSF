import { createHash } from 'node:crypto';
import { filterText } from './moderation.js';
import { query } from '../db.js';

function words(text) {
  return text.normalize('NFKC').toLowerCase().replace(/[\u200B-\u200D\uFEFF]/g, '').match(/[\p{L}\p{N}][\p{L}\p{N}\p{M}]*/gu) || [];
}

export function contentKey(text) {
  return createHash('sha256').update(words(text).join(' ')).digest('hex');
}

export function prepareCheck(fields, textFields) {
  const blocked = Object.keys(fields).find(key => filterText(fields[key]).removed);
  if (blocked) return { error: 'A blocked word was found in ' + blocked + '. Edit it and submit again.' };
  const phrases = new Set();
  const shortFields = new Set();
  for (const key of textFields) {
    const tokens = words(fields[key] || '');
    if (tokens.length && tokens.length < 5) shortFields.add(tokens.join(' '));
    for (let i = 4; i < tokens.length; i++) phrases.add(tokens.slice(i - 4, i + 1).join(' '));
  }
  if (!phrases.size && !shortFields.size) return { error: 'Enter readable text before submitting.' };
  return {
    matches(text) {
      const tokens = words(text || '');
      if (tokens.length < 5 && shortFields.has(tokens.join(' '))) return true;
      for (let i = 4; i < tokens.length; i++) {
        if (phrases.has(tokens.slice(i - 4, i + 1).join(' '))) return true;
      }
      return false;
    },
  };
}

const PAGE_SIZE = 100;
const FIRST_UUID = '00000000-0000-0000-0000-000000000000';

// Scan only content visible to readers. Keyset pagination keeps memory bounded.
const collections = [
  {
    name: 'article',
    sql: `SELECT id, title, abstract, full_text AS full_text, ARRAY[]::text[] AS comments
      FROM articles
      WHERE status = 'published' AND id > $1::uuid
      ORDER BY id LIMIT $2`,
    keys: ['title', 'abstract', 'full_text'],
  },
  {
    name: 'community post',
    sql: `SELECT p.id, p.title, p.body,
        COALESCE((SELECT array_agg(c.body ORDER BY c.created_at)
          FROM post_comments c WHERE c.post_id = p.id), ARRAY[]::text[]) AS comments
      FROM community_posts p
      WHERE p.moderation_status = 'approved' AND p.id > $1::uuid
      ORDER BY p.id LIMIT $2`,
    keys: ['title', 'body'],
  },
  {
    name: 'video',
    sql: `SELECT v.id, v.title, v.description,
        COALESCE((SELECT array_agg(c.body ORDER BY c.created_at)
          FROM video_comments c WHERE c.video_id = v.id), ARRAY[]::text[]) AS comments
      FROM videos v
      WHERE v.moderation_status = 'approved' AND v.id > $1::uuid
      ORDER BY v.id LIMIT $2`,
    keys: ['title', 'description'],
  },
];

// Read published content in bounded batches and stop at the first exact phrase overlap.
export async function checkSubmission(fields, textFields) {
  const check = prepareCheck(fields, textFields);
  if (check.error) return check.error;

  for (const collection of collections) {
    let lastId = FIRST_UUID;
    while (true) {
      const result = await query(collection.sql, [lastId, PAGE_SIZE]);
      if (!result.rows.length) break;

      for (const item of result.rows) {
        if (
          collection.keys.some(key => check.matches(item[key])) ||
          item.comments?.some(comment => check.matches(comment))
        ) {
          return 'Text overlaps with published content in “' + item.title + '”. Edit the matching text and submit again.';
        }
      }

      lastId = result.rows[result.rows.length - 1].id;
      if (result.rows.length < PAGE_SIZE) break;
    }
  }
  return '';
}

export function manuscriptWordCount(text) { return words(text).length; }
