import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import pg from 'pg';

const routes = file => {
  const source = readFileSync(new URL(file,import.meta.url),'utf8');
  return source.slice(source.indexOf('async function videoActionQuery'),source.indexOf("app.post('/api/videos/:id/comments'"));
};
const source = routes('../src/server.js');
test('both API runtimes enforce the same video actions',()=>{
  assert.ok(source.includes('ON CONFLICT DO NOTHING'));
  assert.equal(source,routes('../../worker/src/app.js'));
});

test('duplicate video feedback leaves one like and one report per member', {
  skip: !(process.env.CI && process.env.NODE_ENV==='test' && process.env.DATABASE_URL)
}, async()=>{
  const db = new pg.Client({connectionString:process.env.DATABASE_URL});
  await db.connect();
  try {
    await db.query('BEGIN');
    await db.query('CREATE TEMP TABLE users(id uuid PRIMARY KEY); CREATE TEMP TABLE videos(id uuid PRIMARY KEY, moderation_status text,likes_count int, updated_at timestamptz); CREATE TEMP TABLE video_reports(id serial,video_id uuid,reported_by_name text,reason text)');
    const video=randomUUID(), member=randomUUID(), other=randomUUID();
    await db.query('INSERT INTO users VALUES ($1),($2)',[member,other]);
    await db.query("INSERT INTO videos VALUES ($1,'approved',7,now())",[video]);
    const sql = Array.from(source.matchAll(/`([^`]+)`/g),m=>m[1]);
    await db.query(sql.find(q=>q.includes('CREATE TABLE')).replace('CREATE TABLE IF NOT EXISTS','CREATE TEMP TABLE'));
    const like=sql.find(q=>q.includes('WITH added') && q.includes('UPDATE videos'));
    const report=sql.find(q=>q.includes('INSERT INTO video_reports'));
    for (const id of [member,member,other]) {
      await db.query(like,[video,id]);
      await db.query(report,[video,id,'User','Incorrect facts']);
    }
    assert.equal((await db.query('SELECT likes_count FROM videos')).rows[0].likes_count,9);
    assert.equal((await db.query('SELECT * FROM video_reports')).rowCount,2);
  } finally {
    await db.query('ROLLBACK');
    await db.end();
  }
});
