import QuizReview from './QuizReview.jsx';
import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  Award,
  BookOpen,
  CheckCircle,
  FileText,
  History,
  LayoutDashboard,
  LogOut,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  Users,
  Video,
} from 'lucide-react';
import './style.css';
import JournalScreening from './JournalScreening.jsx';
import ApprovalsPanel from './ApprovalsPanel.jsx';
import ApprovalControlPanel from './ApprovalControlPanel.jsx';
import ProgramsPanel from './ProgramsPanel.jsx';
import PressPanel from './PressPanel.jsx';
import HomepagePanel from './HomepagePanel.jsx';
import Pagination, { usePagination } from '../components/Pagination.jsx';
import { dateOnlyToUtc, istLocalDateTimeToUtc } from './dateUtils.js';

const API = (import.meta.env.VITE_API_BASE || '/api').replace(/\/$/, '');

function ReportList({ reports }) {
  const list = Array.isArray(reports) ? reports : [];
  return (
    <div className="report-cell">
      <strong>{list.length}</strong>
      {list.length > 0 && (
        <ul className="report-list">
          {list.map((r, index) => (
            <li key={r.id || `${r.reportedByName || 'report'}-${r.createdAt || index}`}>
              <span className={`report-status status-${String(r.status || 'open').toLowerCase()}`}>{r.status || 'open'}</span>{' '}
              <strong>{r.reportedByName || 'Community Member'}</strong>: {r.reason}
              {r.createdAt ? <small> · {new Date(r.createdAt).toLocaleString()}</small> : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const tabs = [
  ['overview', 'Overview & Analytics', LayoutDashboard],
  ['approval_control', 'Approval Control', SlidersHorizontal],
  ['approvals', 'Journal Approvals', ShieldCheck],
  ['quizzes', 'Science Quizzes', Award],
  ['articles', 'Articles & Issues', FileText],
  ['users', 'Users & Roles', Users],
  ['moderation', 'Moderation & Reports', ShieldAlert],
  ['programs', 'Contests, Jobs & Live', Award],
  ['site_programs', 'Programs & Projects', BookOpen],
  ['press', 'Press Releases', FileText],
  ['homepage', 'Homepage & Academy', History],
  ['screening', 'Originality Screening', ShieldCheck],
  ['audit', 'Audit Logs', History],
];

function App() {
  const [token, setToken] = useState(localStorage.getItem('tnsf_admin_token') || '');
  const [user, setUser] = useState(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [tab, setTab] = useState('overview');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [counts, setCounts] = useState({});
  const [pending, setPending] = useState({});
  const [articles, setArticles] = useState([]);
  const [users, setUsers] = useState([]);
  const [posts, setPosts] = useState([]);
  const [videos, setVideos] = useState([]);
  const [contests, setContests] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);

  // Article form
  const [artForm, setArtForm] = useState({
    title: '',
    slug: '',
    category: 'Science',
    abstract: '',
    authors: '',
    keywords: '',
    pdfUrl: '',
    status: 'draft',
    fullText: '',
  });

  // Issue form
  const [issueForm, setIssueForm] = useState({
    title: '',
    magazine: 'Thulir',
    volume: 1,
    issueNumber: 1,
    year: 2026,
    pdfUrl: '',
    description: '',
  });

  // Super admin create user form
  const [newUserForm, setNewUserForm] = useState({
    name: '',
    email: '',
    password: '',
    role: 'admin',
  });

  // Contest & Notification & Opportunity & Journal & Live forms
  const [contestForm, setContestForm] = useState({
    title: '',
    category: 'Science Experiments',
    rules: '',
    deadline: '',
  });
  const [notifForm, setNotifForm] = useState({
    title: '',
    message: '',
    audienceRole: 'all',
    linkUrl: '',
  });
  const [oppForm, setOppForm] = useState({
    title: '',
    organization: '',
    type: 'Government Exam',
    eligibility: '',
    deadline: '',
    applyUrl: '',
  });
  const [journalForm, setJournalForm] = useState({
    name: '',
    publisher: '',
    scope: 'Open-Access',
    discipline: 'Multidisciplinary Science',
    url: '',
  });
  const [liveForm, setLiveForm] = useState({
    title: '',
    speaker: '',
    sessionType: 'Live Webinar',
    scheduledAt: '', endsAt: '',
    streamUrl: '',
  });

  // Screening
  const [screenInput, setScreenInput] = useState({ text: '', articleId: '', fromForm: false });
  function openScreening(text = '', articleId = '', fromForm = false) {
    setScreenInput({ text, articleId, fromForm });
    setTab('screening');
    setError('');
    setNotice('');
  }

  function handleAction(action) {
    return async event => {
      try { await action(event); }
      catch (err) { setNotice(''); setError(err.message); }
    };
  }


  async function safeJson(res) {
    const txt = res.status === 204 ? '' : await res.text();
    if (!txt) return {};
    try {
      return JSON.parse(txt);
    } catch {
      return {};
    }
  }

  async function api(path, options = {}) {
    const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
    const res = await fetch(`${API}${path}`, {
      ...options,
      headers: {
        ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(options.headers || {}),
      },
    });
    const data = await safeJson(res);
    if (!res.ok) throw new Error(data.error || `Request failed (HTTP ${res.status})`);
    if (data.moderation?.removed) window.alert('Inappropriate words were automatically removed.');
    return data;
  }

  async function loadAll(activeToken = token) {
    if (!activeToken) return;
    try {
      const headers = { Authorization: `Bearer ${activeToken}` };
      const meRes = await fetch(`${API}/auth/me`, { headers });
      const meData = await safeJson(meRes);
      if (!meRes.ok) throw new Error(meData.error || 'Session expired');
      setUser(meData.user);

      const [ov, arts, usrs, psts, vids, cons, logs] = await Promise.all([
        fetch(`${API}/admin/overview`, { headers }).then(safeJson),
        fetch(`${API}/admin/articles`, { headers }).then(safeJson),
        meData.user.role === 'editor' ? {} : fetch(`${API}/admin/users`, { headers }).then(safeJson),
        fetch(`${API}/admin/community/posts`, { headers }).then(safeJson),
        fetch(`${API}/admin/videos`, { headers }).then(safeJson),
        fetch(`${API}/contests`).then(safeJson),
        meData.user.role === 'editor' ? {} : fetch(`${API}/admin/audit-logs`, { headers }).then(safeJson),
      ]);

      if (ov.counts) setCounts(ov.counts);
      if (ov.pending) setPending(ov.pending);
      if (arts.items) setArticles(arts.items);
      if (usrs.items) setUsers(usrs.items);
      if (psts.items) setPosts(psts.items);
      if (vids.items) setVideos(vids.items);
      if (cons.contests) setContests(cons.contests);
      if (logs.items) setAuditLogs(logs.items);
      setError('');
    } catch (err) {
      setError(err.message);
      if (/session|Authentication|Invalid|expired/i.test(err.message)) {
        localStorage.removeItem('tnsf_admin_token');
        setToken('');
        setUser(null);
      }
    }
  }

  useEffect(() => {
    if (token) loadAll(token);
  }, [token]);

  const pagedUsers = usePagination(users, 10, `${users.length}`);
  const pagedPosts = usePagination(posts, 10, `${posts.length}`);
  const pagedVideos = usePagination(videos, 10, `${videos.length}`);
  const pagedAuditLogs = usePagination(auditLogs, 10);

  async function handleLogin(e) {
    e.preventDefault();
    setError('');
    try {
      const res = await fetch(`${API}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await safeJson(res);
      if (!res.ok) throw new Error(data.error || 'Login failed');
      if (!['admin', 'super_admin', 'editor'].includes(data.user?.role)) {
        throw new Error('This workspace requires an Admin, Super Admin, or Editor account.');
      }
      localStorage.setItem('tnsf_admin_token', data.token);
      setToken(data.token);
      setUser(data.user);
    } catch (err) {
      setError(err.message);
    }
  }

  async function logout() {
    await fetch(`${API}/auth/logout`, { method: 'POST', headers: { Authorization: `Bearer ${token}` } }).catch(() => {});

    localStorage.removeItem('tnsf_admin_token');
    setToken('');
    setUser(null);
  }

  if (!token) {
    return (
      <div className="login-page">
        <div className="topbar">
          <span>TNSF Platform · Admin &amp; Editorial Workspace</span>
          <span>Restricted access</span>
        </div>
        <div className="tricolor" aria-hidden="true" />
        <div className="login-wrap">
          <form className="login-card" onSubmit={handleLogin}>
            <img className="login-logo" src="/tnsf-logo.png" alt="Tamil Nadu Science Forum logo" />
            <p className="tamil" lang="ta" style={{ margin: 0, fontWeight: 700, color: 'var(--navy)' }}>
              தமிழ்நாடு அறிவியல் இயக்கம்
            </p>
            <h1 style={{ margin: '6px 0 12px', color: 'var(--navy)' }}>Editorial &amp; Admin Sign In</h1>
            <label style={{ marginBottom: 12 }}>
              Email Address
              <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
            </label>
            <label style={{ marginBottom: 14 }}>
              Password
              <input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} />
            </label>
            {error && <p className="alert" role="alert">{error}</p>}
            <button type="submit" className="btn primary" style={{ width: '100%', justifyContent: 'center' }}>
              Sign In
            </button>
          </form>
        </div>
      </div>
    );
  }

  const isSuperAdmin = user?.role === 'super_admin';
  const pendingTotal = Object.values(pending || {}).reduce((sum, value) => sum + (Number(value) || 0), 0);

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="sidebar-brand">
          <img className="admin-logo" src="/tnsf-logo.png" alt="Tamil Nadu Science Forum logo" />
          <h2>TNSF Coimbatore Admin</h2>
        </div>
        <div style={{ fontSize: 12, opacity: 0.9, marginBottom: 10 }}>
          <div><strong>{user?.name}</strong></div>
          <div>Role: {user?.role}</div>
        </div>
        {tabs.filter(([key]) => user?.role !== 'editor' || !['users', 'audit'].includes(key)).map(([key, label, Icon]) => (
          <button
            key={key}
            type="button"
            className={tab === key ? 'nav-btn active' : 'nav-btn'}
            onClick={() => { setNotice(''); setError(''); if (key === 'screening') openScreening(); else setTab(key); }}
          >
            <Icon size={16} /> {label}
            {key === 'approval_control' && pendingTotal > 0 && (
              <span className="nav-badge" aria-label={`${pendingTotal} pending approvals`}>{pendingTotal}</span>
            )}
          </button>
        ))}
        <button type="button" className="nav-btn" style={{ marginTop: 'auto' }} onClick={logout}>
          <LogOut size={16} /> Sign Out
        </button>
      </aside>

      <main className="main">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <h1 style={{ margin: 0, color: 'var(--navy)' }}>{tabs.find((t) => t[0] === tab)?.[1] || 'Dashboard'}</h1>
          <button type="button" className="btn secondary" onClick={() => loadAll(token)}>
            <RefreshCw size={14} /> Refresh
          </button>
        </div>

        {error && <div className="alert" role="alert">{error}</div>}
        {notice && <div className="ok" role="status">{notice}</div>}

        {tab === 'overview' && (
          <>
            <div className="stats-grid">
              <div className="stat-card"><b>{counts.articles ?? articles.length}</b><span>Total Articles</span></div>
              <div className="stat-card"><b>{counts.publishedArticles ?? articles.filter((a) => a.status === 'published').length}</b><span>Published Articles</span></div>
              <div className="stat-card"><b>{counts.pendingArticles ?? articles.filter((a) => a.status === 'pending_approval').length}</b><span>Pending Journal Approvals</span></div>
              <div className="stat-card"><b>{pendingTotal}</b><span>Pending Approvals (all modules)</span></div>
              <div className="stat-card"><b>{counts.users ?? users.length}</b><span>Registered Users</span></div>
              <div className="stat-card"><b>{counts.pendingPosts ?? posts.filter((p) => p.moderationStatus === 'pending').length}</b><span>Pending Community Posts</span></div>
              <div className="stat-card"><b>{counts.videos ?? videos.length}</b><span>Short Videos</span></div>
              <div className="stat-card"><b>{counts.journals ?? 0}</b><span>Indexed Journals</span></div>
              <div className="stat-card"><b>{counts.opportunities ?? 0}</b><span>Jobs &amp; Exams</span></div>
              <div className="stat-card"><b>{counts.contests ?? contests.length}</b><span>Video Contests</span></div>
              <div className="stat-card"><b>{counts.programs ?? 0}</b><span>Science Programs</span></div>
              <div className="stat-card"><b>{counts.projects ?? 0}</b><span>Student Projects</span></div>
              <div className="stat-card"><b>{counts.pressReleases ?? 0}</b><span>Press Releases</span></div>
            </div>
            <div className="panel" style={{ marginTop: 18 }}>
              <h3>Live External Feeds</h3>
              <p className="muted" style={{ marginTop: 0 }}>
                Science news (NASA, ScienceDaily, Phys.org, Nature, WHO), OpenAlex journals and optional Jobs &amp; Exams RSS feeds
                are cached on the server. Refreshing never deletes admin-created entries; if a source is offline, existing items stay visible.
              </p>
              <div className="row-actions" style={{ flexWrap: 'wrap', gap: 8 }}>
                <button
                  type="button"
                  className="btn secondary"
                  onClick={handleAction(async () => {
                    const data = await api('/admin/science-feed/refresh', { method: 'POST' });
                    setNotice(data.result?.message || data.status?.message || 'Science feeds refreshed.');
                    loadAll(token);
                  })}
                >
                  <RefreshCw size={14} /> Refresh Science News
                </button>
                <button
                  type="button"
                  className="btn secondary"
                  onClick={handleAction(async () => {
                    const data = await api('/admin/journals/refresh', { method: 'POST' });
                    setNotice(data.result?.message || data.status?.message || 'OpenAlex journals refreshed.');
                    loadAll(token);
                  })}
                >
                  <RefreshCw size={14} /> Refresh Journals (OpenAlex)
                </button>
                <button
                  type="button"
                  className="btn secondary"
                  onClick={handleAction(async () => {
                    const data = await api('/admin/opportunities/refresh', { method: 'POST' });
                    const count = data.itemCount ?? data.result?.itemCount ?? 0;
                    setNotice(`${data.result?.message || 'Jobs & Exams feeds refreshed.'} (${count} feed item${count === 1 ? '' : 's'})`);
                    loadAll(token);
                  })}
                >
                  <RefreshCw size={14} /> Refresh Jobs &amp; Exams Feed
                </button>
                <button
                  type="button"
                  className="btn secondary"
                  onClick={handleAction(async () => {
                    const data = await api('/admin/press-releases/refresh', { method: 'POST' });
                    const count = data.itemCount ?? data.result?.itemCount ?? 0;
                    setNotice(`${data.result?.message || 'Press feeds refreshed.'} (${count} feed item${count === 1 ? '' : 's'})`);
                    loadAll(token);
                  })}
                >
                  <RefreshCw size={14} /> Refresh Press Feeds
                </button>
              </div>
            </div>
            <div className="panel">
              <h3>Recent Articles</h3>
              <table>
                <thead><tr><th>Title</th><th>Status</th><th>Actions</th></tr></thead>
                <tbody>
                  {articles.slice(0, 8).map((a) => (
                    <tr key={a._id}>
                      <td><strong>{a.title}</strong></td>
                      <td><span className="badge">{a.status}</span></td>
                      <td className="row-actions">
                        <button type="button" className="btn secondary" onClick={() => openScreening('', a._id)}>Check overlap</button>
                        {a.status !== 'published' && a.status === 'pending_approval' && (
                          <button
                            type="button"
                            className="btn primary"
                            onClick={handleAction(async () => {
                              await api(`/admin/articles/${a._id}/approve`, { method: 'PATCH', body: JSON.stringify({}) });
                              setNotice('Article approved and published.');
                              loadAll(token);
                            })}
                          >
                            Approve
                          </button>
                        )}
                        {a.status !== 'published' && a.status !== 'pending_approval' && (
                          <button
                            type="button"
                            className="btn secondary"
                            onClick={handleAction(async () => {
                              await api(`/admin/articles/${a._id}`, { method: 'PATCH', body: JSON.stringify({ status: 'published' }) });
                              setNotice('Article published.');
                              loadAll(token);
                            })}
                          >
                            Publish
                          </button>
                        )}
                        {user?.role !== 'editor' && <button
                          type="button"
                          className="btn danger"
                          onClick={handleAction(async () => {
                            await api(`/admin/articles/${a._id}`, { method: 'DELETE' });
                            setNotice('Article deleted.');
                            loadAll(token);
                          })}
                        >
                          <Trash2 size={13} /> Delete
                        </button>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        {tab === 'articles' && (
          <>
            <div className="panel">
              <h3>Create Journal Article</h3>
              <form
                className="form-grid"
                onSubmit={handleAction(async (e) => {
                  e.preventDefault();
                  try {
                    const data = await api('/admin/articles', {
                      method: 'POST',
                      body: JSON.stringify({
                        ...artForm,
                        authors: artForm.authors.split(',').map((s) => ({ name: s.trim() })).filter((x) => x.name),
                        keywords: artForm.keywords.split(',').map((s) => s.trim()).filter(Boolean),
                      }),
                    });
                    setArtForm({ title: '', slug: '', category: 'Science', abstract: '', authors: '', keywords: '', pdfUrl: '', status: 'draft', fullText: '' });
                    setNotice(data.message || 'Article saved.');
                    loadAll(token);
                  } catch (err) {
                    setError(err.message);
                  }
                })}
              >
                <label>Title<input required minLength={4} value={artForm.title} onChange={(e) => setArtForm({ ...artForm, title: e.target.value })} /></label>
                <label>Slug (lowercase-hyphen)<input required pattern="[a-z0-9]+(?:-[a-z0-9]+)*" value={artForm.slug} onChange={(e) => setArtForm({ ...artForm, slug: e.target.value })} /></label>
                <label>Category<input value={artForm.category} onChange={(e) => setArtForm({ ...artForm, category: e.target.value })} /></label>
                <label>Status
                  <select value={artForm.status} onChange={(e) => setArtForm({ ...artForm, status: e.target.value })}>
                    <option value="draft">Draft</option>
                    <option value="published">Published (auto-approval rules apply)</option>
                    <option value="pending_approval">Pending approval</option>
                    <option value="rejected">Rejected</option>
                    <option value="archived">Archived</option>
                  </select>
                </label>
                <label>Authors (comma-separated)<input required value={artForm.authors} onChange={(e) => setArtForm({ ...artForm, authors: e.target.value })} /></label>
                <label>Keywords (comma-separated)<input value={artForm.keywords} onChange={(e) => setArtForm({ ...artForm, keywords: e.target.value })} /></label>
                <label className="wide">Abstract<textarea required minLength={20} value={artForm.abstract} onChange={(e) => setArtForm({ ...artForm, abstract: e.target.value })} /></label>
                <label className="wide">Full Text (for internal similarity check)<textarea value={artForm.fullText} onChange={(e) => setArtForm({ ...artForm, fullText: e.target.value })} /></label>
                <div className="wide row-actions">
                  <button type="button" className="btn secondary" onClick={() => openScreening(artForm.fullText.trim() || artForm.abstract, '', true)}>Check manuscript overlap</button>
                  <button type="submit" className="btn primary"><Plus size={14} /> Save Article</button>
                </div>
              </form>
            </div>

            <div className="panel">
              <h3>Create Journal / Magazine Issue</h3>
              <form
                className="form-grid"
                onSubmit={handleAction(async (e) => {
                  e.preventDefault();
                  try {
                    const data = await api('/admin/issues', {
                      method: 'POST',
                      body: JSON.stringify({
                        ...issueForm,
                        volume: Number(issueForm.volume),
                        issueNumber: Number(issueForm.issueNumber),
                        year: Number(issueForm.year),
                      }),
                    });
                    setNotice(data.message || 'Issue created.');
                    loadAll(token);
                  } catch (err) {
                    setError(err.message);
                  }
                })}
              >
                <label>Issue Title<input required value={issueForm.title} onChange={(e) => setIssueForm({ ...issueForm, title: e.target.value })} /></label>
                <label>Magazine / Publication<input value={issueForm.magazine} onChange={(e) => setIssueForm({ ...issueForm, magazine: e.target.value })} /></label>
                <label>Volume<input type="number" min={1} required value={issueForm.volume} onChange={(e) => setIssueForm({ ...issueForm, volume: e.target.value })} /></label>
                <label>Issue Number<input type="number" min={1} required value={issueForm.issueNumber} onChange={(e) => setIssueForm({ ...issueForm, issueNumber: e.target.value })} /></label>
                <label>Year<input type="number" min={1900} max={2200} required value={issueForm.year} onChange={(e) => setIssueForm({ ...issueForm, year: e.target.value })} /></label>
                <label>PDF URL (optional)<input value={issueForm.pdfUrl} onChange={(e) => setIssueForm({ ...issueForm, pdfUrl: e.target.value })} /></label>
                <div className="wide"><button type="submit" className="btn secondary"><Plus size={14} /> Create Issue</button></div>
              </form>
            </div>
          </>
        )}

        {tab === 'users' && (
          <>
            {isSuperAdmin && (
              <div className="panel">
                <h3>Super Admin: Create Privileged or Standard Account</h3>
                <form
                  className="form-grid"
                  onSubmit={handleAction(async (e) => {
                    e.preventDefault();
                    try {
                      await api('/admin/users', { method: 'POST', body: JSON.stringify(newUserForm) });
                      setNewUserForm({ name: '', email: '', password: '', role: 'admin' });
                      setNotice('Account created.');
                      loadAll(token);
                    } catch (err) {
                      setError(err.message);
                    }
                  })}
                >
                  <label>Name<input required value={newUserForm.name} onChange={(e) => setNewUserForm({ ...newUserForm, name: e.target.value })} /></label>
                  <label>Email<input type="email" required value={newUserForm.email} onChange={(e) => setNewUserForm({ ...newUserForm, email: e.target.value })} /></label>
                  <label>Password (min 10 chars)<input type="password" minLength={10} required value={newUserForm.password} onChange={(e) => setNewUserForm({ ...newUserForm, password: e.target.value })} /></label>
                  <label>Role
                    <select value={newUserForm.role} onChange={(e) => setNewUserForm({ ...newUserForm, role: e.target.value })}>
                      <option value="admin">Admin</option>
                      <option value="super_admin">Super Admin</option>
                      <option value="teacher">Teacher / Educator</option>
                      <option value="researcher">Researcher / Scientist</option>
                      <option value="educationalist">Educationalist</option>
                      <option value="student">Student</option>
                    </select>
                  </label>
                  <div className="wide"><button type="submit" className="btn primary"><Plus size={14} /> Create User</button></div>
                </form>
              </div>
            )}

            <div className="panel">
              <h3>Users, Verification &amp; Account Status</h3>
              <table>
                <thead><tr><th>Name / Email</th><th>Role</th><th>Verified</th><th>Status</th><th>Actions</th></tr></thead>
                <tbody>
                  {pagedUsers.pageItems.map((u) => (
                    <tr key={u._id}>
                      <td><strong>{u.name}</strong><br /><small>{u.email}</small></td>
                      <td><span className="badge">{u.role}</span></td>
                      <td>{u.profileVerified ? 'Verified' : 'Unverified'}</td>
                      <td>
                        {u.active ? 'Active' : 'Suspended'}
                        <br />
                        <span className={u.approvalStatus === 'pending' ? 'badge badge-pending' : 'badge'}>
                          {u.approvalStatus === 'pending' ? 'pending approval' : (u.approvalStatus || 'approved')}
                        </span>
                      </td>
                      <td className="row-actions">
                        {u.approvalStatus !== 'approved' && (
                          <>
                            <button
                              type="button"
                              className="btn primary"
                              onClick={handleAction(async () => {
                                const data = await api(`/admin/approvals/users/${u._id}/approve`, { method: 'POST', body: JSON.stringify({}) });
                                setNotice(data.message || 'User approved.');
                                loadAll(token);
                              })}
                            >
                              <CheckCircle size={13} /> Approve
                            </button>
                            {u.approvalStatus === 'pending' && (
                              <button
                                type="button"
                                className="btn danger"
                                onClick={handleAction(async () => {
                                  const reason = window.prompt('Reason for rejecting this account (optional):', '');
                                  if (reason === null) return;
                                  const data = await api(`/admin/approvals/users/${u._id}/reject`, { method: 'POST', body: JSON.stringify({ note: reason.trim() }) });
                                  setNotice(data.message || 'User rejected.');
                                  loadAll(token);
                                })}
                              >
                                Reject
                              </button>
                            )}
                          </>
                        )}
                        <button
                          type="button"
                          className="btn secondary"
                          onClick={handleAction(async () => {
                            await api(`/admin/users/${u._id}`, { method: 'PATCH', body: JSON.stringify({ profileVerified: !u.profileVerified }) });
                            loadAll(token);
                          })}
                        >
                          <CheckCircle size={13} /> {u.profileVerified ? 'Unverify' : 'Verify'}
                        </button>
                        <button
                          type="button"
                          className="btn danger"
                          onClick={handleAction(async () => {
                            await api(`/admin/users/${u._id}`, { method: 'PATCH', body: JSON.stringify({ active: !u.active }) });
                            loadAll(token);
                          })}
                        >
                          {u.active ? 'Suspend' : 'Activate'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <Pagination {...pagedUsers} label="Users pagination" />
            </div>
          </>
        )}

        {tab === 'moderation' && (
          <>
            <div className="panel">
              <h3>Community Posts &amp; Reports</h3>
              <table>
                <thead><tr><th>Post</th><th>Author</th><th>Reports</th><th>Status</th><th>Actions</th></tr></thead>
                <tbody>
                  {pagedPosts.pageItems.map((p) => (
                    <tr key={p._id}>
                      <td><strong>{p.title}</strong><br /><small>{p.body}</small></td>
                      <td>{p.authorName} ({p.authorRole})</td>
                      <td><ReportList reports={p.reports} /></td>
                      <td><span className="badge">{p.moderationStatus}</span></td>
                      <td className="row-actions">
                        <button type="button" className="btn secondary" onClick={handleAction(async () => { await api(`/admin/community/posts/${p._id}/moderate`, { method: 'PATCH', body: JSON.stringify({ moderationStatus: 'approved' }) }); loadAll(token); })}>Approve</button>
                        <button type="button" className="btn danger" onClick={handleAction(async () => { await api(`/admin/community/posts/${p._id}/moderate`, { method: 'PATCH', body: JSON.stringify({ moderationStatus: 'rejected' }) }); loadAll(token); })}>Reject</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <Pagination {...pagedPosts} label="Community posts pagination" />
            </div>

            <div className="panel">
              <h3><Video size={16} /> Short Videos &amp; Reports</h3>
              <table>
                <thead><tr><th>Video</th><th>Creator</th><th>Reports</th><th>Status</th><th>Actions</th></tr></thead>
                <tbody>
                  {pagedVideos.pageItems.map((v) => (
                    <tr key={v._id}>
                      <td><strong>{v.title}</strong> ({v.category})</td>
                      <td>{v.creatorName}</td>
                      <td><ReportList reports={v.reports} /></td>
                      <td><span className="badge">{v.moderationStatus}</span></td>
                      <td className="row-actions">
                        <button type="button" className="btn secondary" onClick={handleAction(async () => { await api(`/admin/videos/${v._id}/moderate`, { method: 'PATCH', body: JSON.stringify({ moderationStatus: 'approved' }) }); loadAll(token); })}>Approve</button>
                        <button type="button" className="btn danger" onClick={handleAction(async () => { await api(`/admin/videos/${v._id}/moderate`, { method: 'PATCH', body: JSON.stringify({ moderationStatus: 'rejected' }) }); loadAll(token); })}>Reject</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <Pagination {...pagedVideos} label="Short videos pagination" />
            </div>
          </>
        )}

        {tab === 'programs' && (
          <div className="panel">
            <h3>Create Contest, Job/Exam, Journal, Live Session, or Notification</h3>
            <form
              className="form-grid"
              style={{ marginBottom: 20 }}
              onSubmit={handleAction(async (e) => {
                e.preventDefault();
                const data = await api('/admin/contests', { method: 'POST', body: JSON.stringify({ ...contestForm, deadline: dateOnlyToUtc(contestForm.deadline) }) });
                setContestForm({ title: '', category: 'Science Experiments', rules: '', deadline: '' });
                setNotice(data.message || 'Contest created.');
                loadAll(token);
              })}
            >
              <label className="wide"><strong>New Video Contest</strong></label>
              <label>Title<input required value={contestForm.title} onChange={(e) => setContestForm({ ...contestForm, title: e.target.value })} /></label>
              <label>Category<input value={contestForm.category} onChange={(e) => setContestForm({ ...contestForm, category: e.target.value })} /></label>
              <label>Deadline<input type="date" required value={contestForm.deadline} onChange={(e) => setContestForm({ ...contestForm, deadline: e.target.value })} /></label>
              <label>Rules<input required value={contestForm.rules} onChange={(e) => setContestForm({ ...contestForm, rules: e.target.value })} /></label>
              <div className="wide"><button type="submit" className="btn primary">Create Contest</button></div>
            </form>

            <form
              className="form-grid"
              style={{ marginBottom: 20 }}
              onSubmit={handleAction(async (e) => {
                e.preventDefault();
                const data = await api('/admin/opportunities', { method: 'POST', body: JSON.stringify({ ...oppForm, deadline: dateOnlyToUtc(oppForm.deadline) }) });
                setOppForm({ title: '', organization: '', type: 'Government Exam', eligibility: '', deadline: '', applyUrl: '' });
                setNotice(data.message || 'Opportunity saved.');
                loadAll(token);
              })}
            >
              <label className="wide"><strong>New Job / Exam / Fellowship / Scholarship</strong></label>
              <label>Title<input required value={oppForm.title} onChange={(e) => setOppForm({ ...oppForm, title: e.target.value })} /></label>
              <label>Organization<input required value={oppForm.organization} onChange={(e) => setOppForm({ ...oppForm, organization: e.target.value })} /></label>
              <label>Type<input value={oppForm.type} onChange={(e) => setOppForm({ ...oppForm, type: e.target.value })} /></label>
              <label>Eligibility<input required value={oppForm.eligibility} onChange={(e) => setOppForm({ ...oppForm, eligibility: e.target.value })} /></label>
              <label>Deadline<input type="date" required value={oppForm.deadline} onChange={(e) => setOppForm({ ...oppForm, deadline: e.target.value })} /></label>
              <label>Official URL<input type="url" required value={oppForm.applyUrl} onChange={(e) => setOppForm({ ...oppForm, applyUrl: e.target.value })} /></label>
              <div className="wide"><button type="submit" className="btn secondary">Publish Opportunity</button></div>
            </form>

            <form
              className="form-grid"
              style={{ marginBottom: 20 }}
              onSubmit={handleAction(async (e) => {
                e.preventDefault();
                const data = await api('/admin/journals', { method: 'POST', body: JSON.stringify(journalForm) });
                setJournalForm({ name: '', publisher: '', scope: 'Open-Access', discipline: 'Multidisciplinary Science', url: '' });
                setNotice(data.message || 'Journal entry added.');
                loadAll(token);
              })}
            >
              <label className="wide"><strong>Add Science Journal Entry</strong></label>
              <label>Journal Name<input required value={journalForm.name} onChange={(e) => setJournalForm({ ...journalForm, name: e.target.value })} /></label>
              <label>Publisher<input required value={journalForm.publisher} onChange={(e) => setJournalForm({ ...journalForm, publisher: e.target.value })} /></label>
              <label>Scope<input value={journalForm.scope} onChange={(e) => setJournalForm({ ...journalForm, scope: e.target.value })} /></label>
              <label>Verified URL<input type="url" required value={journalForm.url} onChange={(e) => setJournalForm({ ...journalForm, url: e.target.value })} /></label>
              <div className="wide"><button type="submit" className="btn secondary">Add Journal</button></div>
            </form>

            <form
              className="form-grid"
              style={{ marginBottom: 20 }}
              onSubmit={handleAction(async (e) => {
                e.preventDefault();
                const scheduledAt = istLocalDateTimeToUtc(liveForm.scheduledAt);
                const endsAt = istLocalDateTimeToUtc(liveForm.endsAt);
                if (endsAt <= scheduledAt || Date.parse(endsAt) <= Date.now()) {
                  throw new Error('Choose an end time after the start time and in the future.');
                }
                const data = await api('/admin/live-sessions', {
                  method: 'POST',
                  body: JSON.stringify({ ...liveForm, scheduledAt, endsAt, description: 'Ends at: ' + endsAt }),
                });
                setLiveForm({ title: '', speaker: '', sessionType: 'Live Webinar', scheduledAt: '', endsAt: '', streamUrl: '' });
                setNotice(data.message || 'Live session scheduled.');
                loadAll(token);
              })}
            >
              <label className="wide"><strong>Schedule TNSF Live Session</strong></label>
              <label>Session Title<input required value={liveForm.title} onChange={(e) => setLiveForm({ ...liveForm, title: e.target.value })} /></label>
              <label>Speaker<input required value={liveForm.speaker} onChange={(e) => setLiveForm({ ...liveForm, speaker: e.target.value })} /></label>
              <label>Starts (IST)<input type="datetime-local" required value={liveForm.scheduledAt} onChange={(e) => setLiveForm({ ...liveForm, scheduledAt: e.target.value })} /></label>
              <label>Ends (IST)<input type="datetime-local" required min={liveForm.scheduledAt} value={liveForm.endsAt} onChange={(e) => setLiveForm({ ...liveForm, endsAt: e.target.value })} /></label>
              <label>Stream / Event Link<input value={liveForm.streamUrl} onChange={(e) => setLiveForm({ ...liveForm, streamUrl: e.target.value })} /></label>
              <div className="wide"><button type="submit" className="btn secondary">Schedule Session</button></div>
            </form>

            <form
              className="form-grid"
              onSubmit={handleAction(async (e) => {
                e.preventDefault();
                const data = await api('/admin/notifications', { method: 'POST', body: JSON.stringify(notifForm) });
                setNotifForm({ title: '', message: '', audienceRole: 'all', linkUrl: '' });
                setNotice(data.message || 'Notification published.');
                loadAll(token);
              })}
            >
              <label className="wide"><strong>Publish Notification</strong></label>
              <label>Title<input required value={notifForm.title} onChange={(e) => setNotifForm({ ...notifForm, title: e.target.value })} /></label>
              <label>Audience Role<input value={notifForm.audienceRole} onChange={(e) => setNotifForm({ ...notifForm, audienceRole: e.target.value })} /></label>
              <label className="wide">Message<textarea required value={notifForm.message} onChange={(e) => setNotifForm({ ...notifForm, message: e.target.value })} /></label>
              <div className="wide"><button type="submit" className="btn primary">Send Notification</button></div>
            </form>
          </div>
        )}

        {tab === 'approval_control' && <ApprovalControlPanel api={api} onChanged={() => loadAll(token)} />}

        {tab === 'quizzes' && <QuizReview api={api} />}
        {tab === 'approvals' && <ApprovalsPanel articles={articles} api={api} onChanged={() => loadAll(token)} />}

        {tab === 'site_programs' && <ProgramsPanel api={api} onChanged={() => loadAll(token)} canDelete={user?.role !== 'editor'} />}

        {tab === 'press' && <PressPanel api={api} onChanged={() => loadAll(token)} canDelete={user?.role !== 'editor'} />}

        {tab === 'homepage' && <HomepagePanel api={api} onChanged={() => loadAll(token)} canDelete={user?.role !== 'editor'} />}

        {tab === 'screening' && <JournalScreening articles={articles} api={api}
          initialText={screenInput.text} initialArticleId={screenInput.articleId}
          onReturn={screenInput.fromForm ? () => setTab('articles') : null} />}

        {tab === 'audit' && (
          <div className="panel">
            <h3>Audit Logs</h3>
            <table>
              <thead><tr><th>Action</th><th>Actor</th><th>Target</th><th>Details</th><th>Time</th></tr></thead>
              <tbody>
                {pagedAuditLogs.pageItems.map((l) => (
                  <tr key={l._id}>
                    <td><strong>{l.action}</strong></td>
                    <td>{l.actorEmail} ({l.actorRole})</td>
                    <td>{l.targetType}</td>
                    <td>{l.details}</td>
                    <td>{new Date(l.createdAt).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <Pagination {...pagedAuditLogs} label="Audit logs pagination" />
          </div>
        )}
      </main>
    </div>
  );
}

createRoot(document.getElementById('root')).render(<App />);
