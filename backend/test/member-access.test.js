import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

test('guest submissions require login before files are stored', async (t) => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'tnsf-access-'));
  process.env.UPLOAD_DIR = dir;
  process.env.SKIP_SERVER_LISTEN = 'true';
  const { default: app } = await import('../src/server.js');
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => server.once('listening', resolve).once('error', reject));
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    await rm(dir, { recursive: true, force: true });
  });
  const base = 'http://127.0.0.1:' + server.address().port + '/api';
  const routes = ['articles', 'videos', 'community/posts', 'live-sessions/1/register', 'contests/1/vote'];
  for (const resource of ['videos', 'community/posts']) {
    for (const action of ['comments', 'report', 'like']) routes.push(resource + '/1/' + action);
  }
  // Sharing a post link is public; sharing a video still requires a signed-in member.
  routes.push('videos/1/share');
  for (const route of routes) {
    const res = await fetch(base + '/' + route, { method: 'POST' });
    assert.equal(res.status, 401, route);
  }
  const adminRoutes = [
    'admin/programs', 'admin/projects', 'admin/press-releases', 'admin/timeline',
    'admin/members', 'admin/academy-profiles', 'admin/ticker-headlines',
  ];
  for (const route of adminRoutes) {
    const res = await fetch(base + '/' + route, { method: 'POST' });
    assert.equal(res.status, 401, route);
    const patchRes = await fetch(base + '/' + route + '/00000000-0000-4000-8000-000000000000', { method: 'PATCH' });
    assert.equal(patchRes.status, 401, route + ' patch');
  }
  for (const route of ['admin/science-feed/refresh', 'admin/journals/refresh', 'admin/opportunities/refresh']) {
    const res = await fetch(base + '/' + route, { method: 'POST' });
    assert.equal(res.status, 401, route);
  }
  for (const route of ['articles/00000000-0000-4000-8000-000000000000/approve', 'articles/00000000-0000-4000-8000-000000000000/reject']) {
    const res = await fetch(base + '/admin/' + route, { method: 'PATCH' });
    assert.equal(res.status, 401, route);
  }
  const data = new FormData();
  data.append('videoFile', new Blob(['fixture'], { type: 'video/webm' }), 'clip.webm');
  const res = await fetch(base + '/videos', { method: 'POST', headers: { Authorization: 'Bearer invalid' }, body: data });
  assert.equal(res.status, 401);
  assert.deepEqual(await readdir(dir), ['.incoming']);
  assert.deepEqual(await readdir(path.join(dir, '.incoming')), []);
});
