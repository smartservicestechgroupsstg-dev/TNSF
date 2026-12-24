import React, { useEffect, useState } from 'react';
import { Plus, Trash2, Upload } from 'lucide-react';

const emptyPress = {
  title: '', slug: '', category: 'Science Forum Activity', location: 'Coimbatore',
  publishedAt: '', summary: '', body: '', status: 'published',
};

function slugify(value) {
  return String(value || '').toLowerCase().trim()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 160);
}

export default function PressPanel({ api, onChanged, canDelete }) {
  const [items, setItems] = useState([]);
  const [form, setForm] = useState(emptyPress);
  const [slugTouched, setSlugTouched] = useState(false);
  const [cover, setCover] = useState(null);
  const [attachment, setAttachment] = useState(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function load() {
    try {
      const data = await api('/admin/press-releases');
      setItems(data.items || []);
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => { load(); }, []);

  async function run(action, successMessage) {
    setNotice('');
    setError('');
    setBusy(true);
    try {
      await action();
      setNotice(successMessage);
      await load();
      await onChanged();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  function onTitleChange(value) {
    setForm((prev) => ({ ...prev, title: value, ...(slugTouched ? {} : { slug: slugify(value) }) }));
  }

  function submit(event) {
    event.preventDefault();
    const formEl = event.currentTarget;
    run(async () => {
      const fd = new FormData();
      Object.entries(form).forEach(([key, value]) => fd.append(key, value ?? ''));
      if (cover) fd.append('coverImage', cover);
      if (attachment) fd.append('attachment', attachment);
      await api('/admin/press-releases', { method: 'POST', body: fd });
      setForm(emptyPress);
      setSlugTouched(false);
      setCover(null);
      setAttachment(null);
      formEl.reset();
    }, 'Press release published.');
  }

  function toggleStatus(item) {
    const next = item.status === 'published' ? 'draft' : 'published';
    run(() => api(`/admin/press-releases/${item._id}`, { method: 'PATCH', body: JSON.stringify({ status: next }) }),
      next === 'published' ? 'Press release published.' : 'Press release moved to draft.');
  }

  function remove(item) {
    if (!window.confirm('Delete this press release?')) return;
    run(() => api(`/admin/press-releases/${item._id}`, { method: 'DELETE' }), 'Press release deleted.');
  }

  return (
    <>
      {notice && <p className="ok" role="status">{notice}</p>}
      {error && <p className="alert" role="alert">{error}</p>}

      <div className="panel">
        <h3>Create Press Release</h3>
        <form className="form-grid" onSubmit={submit}>
          <label>Title<input required minLength={3} value={form.title} onChange={(e) => onTitleChange(e.target.value)} /></label>
          <label>Slug (lowercase-hyphen)
            <input required value={form.slug} pattern="[a-z0-9]+(?:-[a-z0-9]+)*" onChange={(e) => { setSlugTouched(true); setForm({ ...form, slug: e.target.value }); }} />
          </label>
          <label>Category<input value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} /></label>
          <label>Location<input value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} /></label>
          <label>Publish date &amp; time<input type="datetime-local" value={form.publishedAt} onChange={(e) => setForm({ ...form, publishedAt: e.target.value })} /></label>
          <label>Status
            <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
              <option value="published">Published</option>
              <option value="draft">Draft</option>
              <option value="archived">Archived</option>
            </select>
          </label>
          <label>Cover image (up to 15 MB)<input type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={(e) => setCover(e.target.files?.[0] || null)} /></label>
          <label>PDF / Document attachment (up to 15 MB)<input type="file" accept=".pdf,.doc,.docx,.txt" onChange={(e) => setAttachment(e.target.files?.[0] || null)} /></label>
          <label className="wide">Summary<textarea value={form.summary} onChange={(e) => setForm({ ...form, summary: e.target.value })} /></label>
          <label className="wide">Press release content<textarea required minLength={10} rows={6} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} /></label>
          <div className="wide row-actions">
            <button type="submit" className="btn primary" disabled={busy}><Upload size={14} /> Publish Press Release</button>
          </div>
        </form>
      </div>

      <div className="panel">
        <h3>Press Releases ({items.length})</h3>
        <table>
          <thead><tr><th>Release</th><th>Category</th><th>Published</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>
            {items.map((item) => (
              <tr key={item._id}>
                <td><strong>{item.title}</strong><br /><small>{item.slug}</small></td>
                <td>{item.category}<br /><small>{item.location}</small></td>
                <td>{item.publishedAt ? new Date(item.publishedAt).toLocaleString() : '—'}</td>
                <td><span className="badge">{item.status}</span></td>
                <td className="row-actions">
                  <button type="button" className="btn secondary" disabled={busy} onClick={() => toggleStatus(item)}>
                    {item.status === 'published' ? 'Unpublish' : 'Publish'}
                  </button>
                  {canDelete && <button type="button" className="btn danger" disabled={busy} onClick={() => remove(item)}><Trash2 size={13} /> Delete</button>}
                </td>
              </tr>
            ))}
            {!items.length && <tr><td colSpan={5}>No press releases yet. <Plus size={13} /> Create one above.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
