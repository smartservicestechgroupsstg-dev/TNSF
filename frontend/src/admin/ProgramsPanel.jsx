import React, { useEffect, useState } from 'react';
import { Plus, Trash2, Upload } from 'lucide-react';

const emptyProgram = {
  title: '', category: 'Science Program', summary: '', description: '', location: '',
  startDate: '', endDate: '', externalUrl: '', status: 'published',
};
const emptyProject = {
  title: '', students: '', school: '', district: 'Coimbatore', classLevel: '',
  category: 'Science', mentor: '', projectYear: new Date().getFullYear(), summary: '',
  description: '', externalUrl: '', status: 'published',
};

function assetUrl(url) {
  if (!url) return '';
  return url.startsWith('/uploads/') ? url : url;
}

export default function ProgramsPanel({ api, onChanged, canDelete }) {
  const [programs, setPrograms] = useState([]);
  const [projects, setProjects] = useState([]);
  const [programForm, setProgramForm] = useState(emptyProgram);
  const [projectForm, setProjectForm] = useState(emptyProject);
  const [programCover, setProgramCover] = useState(null);
  const [programAttachment, setProgramAttachment] = useState(null);
  const [projectCover, setProjectCover] = useState(null);
  const [projectAttachment, setProjectAttachment] = useState(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function load() {
    try {
      const [p, pr] = await Promise.all([api('/admin/programs'), api('/admin/projects')]);
      setPrograms(p.items || []);
      setProjects(pr.items || []);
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

  function submitProgram(event) {
    event.preventDefault();
    const formEl = event.currentTarget;
    run(async () => {
      const fd = new FormData();
      Object.entries(programForm).forEach(([key, value]) => fd.append(key, value ?? ''));
      if (programCover) fd.append('coverImage', programCover);
      if (programAttachment) fd.append('attachment', programAttachment);
      await api('/admin/programs', { method: 'POST', body: fd });
      setProgramForm(emptyProgram);
      setProgramCover(null);
      setProgramAttachment(null);
      formEl.reset();
    }, 'Program created.');
  }

  function submitProject(event) {
    event.preventDefault();
    const formEl = event.currentTarget;
    run(async () => {
      const fd = new FormData();
      Object.entries(projectForm).forEach(([key, value]) => fd.append(key, value ?? ''));
      if (projectCover) fd.append('coverImage', projectCover);
      if (projectAttachment) fd.append('attachment', projectAttachment);
      await api('/admin/projects', { method: 'POST', body: fd });
      setProjectForm(emptyProject);
      setProjectCover(null);
      setProjectAttachment(null);
      formEl.reset();
    }, 'Student project added.');
  }

  function toggleStatus(resource, item) {
    const next = item.status === 'published' ? 'draft' : 'published';
    run(() => api(`/admin/${resource}/${item._id}`, { method: 'PATCH', body: JSON.stringify({ status: next }) }),
      next === 'published' ? 'Published.' : 'Moved to draft.');
  }

  function remove(resource, item, label) {
    if (!window.confirm(`Delete this ${label}?`)) return;
    run(() => api(`/admin/${resource}/${item._id}`, { method: 'DELETE' }), `${label} deleted.`);
  }

  return (
    <>
      {notice && <p className="ok" role="status">{notice}</p>}
      {error && <p className="alert" role="alert">{error}</p>}

      <div className="panel">
        <h3>Create Science Program</h3>
        <form className="form-grid" onSubmit={submitProgram}>
          <label>Title<input required minLength={3} value={programForm.title} onChange={(e) => setProgramForm({ ...programForm, title: e.target.value })} /></label>
          <label>Category<input value={programForm.category} onChange={(e) => setProgramForm({ ...programForm, category: e.target.value })} /></label>
          <label>Location<input value={programForm.location} onChange={(e) => setProgramForm({ ...programForm, location: e.target.value })} /></label>
          <label>Status
            <select value={programForm.status} onChange={(e) => setProgramForm({ ...programForm, status: e.target.value })}>
              <option value="published">Published</option>
              <option value="draft">Draft</option>
              <option value="archived">Archived</option>
            </select>
          </label>
          <label>Start date<input type="date" value={programForm.startDate} onChange={(e) => setProgramForm({ ...programForm, startDate: e.target.value })} /></label>
          <label>End date<input type="date" value={programForm.endDate} onChange={(e) => setProgramForm({ ...programForm, endDate: e.target.value })} /></label>
          <label>Registration / External URL<input type="url" value={programForm.externalUrl} onChange={(e) => setProgramForm({ ...programForm, externalUrl: e.target.value })} /></label>
          <label>Cover image (JPG/PNG/WebP, up to 15 MB)<input type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={(e) => setProgramCover(e.target.files?.[0] || null)} /></label>
          <label>Program document (PDF/DOC/DOCX/TXT, up to 15 MB)<input type="file" accept=".pdf,.doc,.docx,.txt" onChange={(e) => setProgramAttachment(e.target.files?.[0] || null)} /></label>
          <label className="wide">Summary<textarea required value={programForm.summary} onChange={(e) => setProgramForm({ ...programForm, summary: e.target.value })} /></label>
          <label className="wide">Description<textarea value={programForm.description} onChange={(e) => setProgramForm({ ...programForm, description: e.target.value })} /></label>
          <div className="wide row-actions">
            <button type="submit" className="btn primary" disabled={busy}><Upload size={14} /> Create Program</button>
          </div>
        </form>
      </div>

      <div className="panel">
        <h3>Programs ({programs.length})</h3>
        <table>
          <thead><tr><th>Program</th><th>Dates</th><th>Status</th><th>Files</th><th>Actions</th></tr></thead>
          <tbody>
            {programs.map((p) => (
              <tr key={p._id}>
                <td><strong>{p.title}</strong><br /><small>{p.category} · {p.location || 'Location not set'}</small></td>
                <td>{[p.startDate, p.endDate].filter(Boolean).join(' → ') || '—'}</td>
                <td><span className="badge">{p.status}</span></td>
                <td>
                  {p.attachmentUrl ? <a href={assetUrl(p.attachmentUrl)} target="_blank" rel="noreferrer">Document</a> : '—'}
                </td>
                <td className="row-actions">
                  <button type="button" className="btn secondary" disabled={busy} onClick={() => toggleStatus('programs', p)}>
                    {p.status === 'published' ? 'Unpublish' : 'Publish'}
                  </button>
                  {canDelete && <button type="button" className="btn danger" disabled={busy} onClick={() => remove('programs', p, 'program')}><Trash2 size={13} /> Delete</button>}
                </td>
              </tr>
            ))}
            {!programs.length && <tr><td colSpan={5}>No programs yet.</td></tr>}
          </tbody>
        </table>
      </div>

      <div className="panel">
        <h3>Add Student Project</h3>
        <form className="form-grid" onSubmit={submitProject}>
          <label>Project title<input required minLength={3} value={projectForm.title} onChange={(e) => setProjectForm({ ...projectForm, title: e.target.value })} /></label>
          <label>Student(s)<input value={projectForm.students} onChange={(e) => setProjectForm({ ...projectForm, students: e.target.value })} /></label>
          <label>School / Institution<input value={projectForm.school} onChange={(e) => setProjectForm({ ...projectForm, school: e.target.value })} /></label>
          <label>District<input value={projectForm.district} onChange={(e) => setProjectForm({ ...projectForm, district: e.target.value })} /></label>
          <label>Class / Grade<input value={projectForm.classLevel} onChange={(e) => setProjectForm({ ...projectForm, classLevel: e.target.value })} /></label>
          <label>Category<input value={projectForm.category} onChange={(e) => setProjectForm({ ...projectForm, category: e.target.value })} /></label>
          <label>Mentor / Teacher<input value={projectForm.mentor} onChange={(e) => setProjectForm({ ...projectForm, mentor: e.target.value })} /></label>
          <label>Year<input type="number" min={1900} max={2200} value={projectForm.projectYear} onChange={(e) => setProjectForm({ ...projectForm, projectYear: e.target.value })} /></label>
          <label>External / Project URL<input type="url" value={projectForm.externalUrl} onChange={(e) => setProjectForm({ ...projectForm, externalUrl: e.target.value })} /></label>
          <label>Status
            <select value={projectForm.status} onChange={(e) => setProjectForm({ ...projectForm, status: e.target.value })}>
              <option value="published">Published</option>
              <option value="draft">Draft</option>
              <option value="archived">Archived</option>
            </select>
          </label>
          <label>Cover image (up to 15 MB)<input type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={(e) => setProjectCover(e.target.files?.[0] || null)} /></label>
          <label>Project file (PDF/DOC/DOCX/TXT, up to 15 MB)<input type="file" accept=".pdf,.doc,.docx,.txt" onChange={(e) => setProjectAttachment(e.target.files?.[0] || null)} /></label>
          <label className="wide">Summary<textarea required value={projectForm.summary} onChange={(e) => setProjectForm({ ...projectForm, summary: e.target.value })} /></label>
          <label className="wide">Description<textarea value={projectForm.description} onChange={(e) => setProjectForm({ ...projectForm, description: e.target.value })} /></label>
          <div className="wide row-actions">
            <button type="submit" className="btn primary" disabled={busy}><Plus size={14} /> Add Student Project</button>
          </div>
        </form>
      </div>

      <div className="panel">
        <h3>Student Projects ({projects.length})</h3>
        <table>
          <thead><tr><th>Project</th><th>Students / School</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>
            {projects.map((p) => (
              <tr key={p._id}>
                <td><strong>{p.title}</strong><br /><small>{p.category} · {p.projectYear || 'Year not set'}</small></td>
                <td>{p.students || '—'}<br /><small>{p.school}{p.district ? ` · ${p.district}` : ''}</small></td>
                <td><span className="badge">{p.status}</span></td>
                <td className="row-actions">
                  <button type="button" className="btn secondary" disabled={busy} onClick={() => toggleStatus('projects', p)}>
                    {p.status === 'published' ? 'Unpublish' : 'Publish'}
                  </button>
                  {canDelete && <button type="button" className="btn danger" disabled={busy} onClick={() => remove('projects', p, 'project')}><Trash2 size={13} /> Delete</button>}
                </td>
              </tr>
            ))}
            {!projects.length && <tr><td colSpan={4}>No student projects yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
