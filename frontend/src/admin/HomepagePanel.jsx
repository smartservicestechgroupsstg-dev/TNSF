import React, { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import Pagination, { usePagination } from '../components/Pagination.jsx';
import { ACADEMY_NAME, ACADEMY_PATH, isAnuAcademy } from '../academy.js';

const emptyTimeline = { year: '', title: '', description: '', sortOrder: 0, status: 'published' };
const emptyMember = {
  name: '', designation: '', district: 'Coimbatore', phone: '', category: '', bio: '', photoUrl: '',
  email: '', profileUrl: '', sortOrder: 0, status: 'published',
};
const emptyAcademy = {
  name: ACADEMY_NAME, tagline: '', description: '', exams: '', highlights: '',
  location: '', phone: '', email: '', websiteUrl: '', imageUrl: '', status: 'published',
};
const emptyTicker = { text: '', linkUrl: '', category: 'Headline', active: true, sortOrder: 0 };

export default function HomepagePanel({ api, onChanged, canDelete }) {
  const [timeline, setTimeline] = useState([]);
  const [members, setMembers] = useState([]);
  const [academyProfiles, setAcademyProfiles] = useState([]);
  const [ticker, setTicker] = useState([]);

  const [timelineForm, setTimelineForm] = useState(emptyTimeline);
  const [memberForm, setMemberForm] = useState(emptyMember);
  const [academyId, setAcademyId] = useState('');
  const [academyForm, setAcademyForm] = useState(emptyAcademy);
  const [tickerForm, setTickerForm] = useState(emptyTicker);

  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const pagedTimeline = usePagination(timeline, 10, `${timeline.length}`);
  const pagedMembers = usePagination(members, 10, `${members.length}`);
  const pagedTicker = usePagination(ticker, 10, `${ticker.length}`);

  function applyAcademy(profile) {
    setAcademyId(profile._id);
    setAcademyForm({
      name: profile.name || '', tagline: profile.tagline || '', description: profile.description || '',
      exams: profile.exams || '', highlights: profile.highlights || '', location: profile.location || '',
      phone: profile.phone || '', email: profile.email || '', websiteUrl: profile.websiteUrl || '',
      imageUrl: profile.imageUrl || '', status: profile.status || 'published',
    });
  }

  async function load({ selectFirst = false } = {}) {
    try {
      const [tl, mem, ac, tick] = await Promise.all([
        api('/admin/timeline'), api('/admin/members'), api('/admin/academy-profiles'), api('/admin/ticker-headlines'),
      ]);
      setTimeline(tl.items || []);
      setMembers(mem.items || []);
      const profiles = ac.items || [];
      setAcademyProfiles(profiles);
      if (selectFirst && profiles.length) applyAcademy(profiles.find(isAnuAcademy) || profiles[0]);
      setTicker(tick.items || []);
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => { load({ selectFirst: true }); }, []);

  async function run(action, successMessage) {
    setNotice('');
    setError('');
    setBusy(true);
    try {
      const result = await action();
      setNotice(result?.message || successMessage);
      await load();
      await onChanged();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  function submitTimeline(event) {
    event.preventDefault();
    run(async () => {
      const data = await api('/admin/timeline', { method: 'POST', body: JSON.stringify(timelineForm) });
      setTimelineForm(emptyTimeline);
      return data;
    }, 'Timeline entry added.');
  }

  function submitMember(event) {
    event.preventDefault();
    run(async () => {
      const data = await api('/admin/members', { method: 'POST', body: JSON.stringify(memberForm) });
      setMemberForm(emptyMember);
      return data;
    }, 'Member profile added.');
  }

  function submitAcademy(event) {
    event.preventDefault();
    run(async () => {
      const data = academyId
        ? await api(`/admin/academy-profiles/${academyId}`, { method: 'PATCH', body: JSON.stringify(academyForm) })
        : await api('/admin/academy-profiles', { method: 'POST', body: JSON.stringify(academyForm) });
      if (data.item) applyAcademy(data.item);
      return data;
    }, 'Academy details saved.');
  }

  function submitTicker(event) {
    event.preventDefault();
    run(async () => {
      const data = await api('/admin/ticker-headlines', { method: 'POST', body: JSON.stringify(tickerForm) });
      setTickerForm(emptyTicker);
      return data;
    }, 'Ticker headline added.');
  }

  function patch(resource, item, changes, message) {
    run(() => api(`/admin/${resource}/${item._id}`, { method: 'PATCH', body: JSON.stringify(changes) }), message);
  }

  function remove(resource, item, label) {
    if (!window.confirm(`Delete this ${label}?`)) return;
    run(async () => {
      await api(`/admin/${resource}/${item._id}`, { method: 'DELETE' });
      if (resource === 'academy-profiles' && academyId === item._id) {
        setAcademyId('');
        setAcademyForm(emptyAcademy);
      }
    }, `${label} deleted.`);
  }

  return (
    <>
      {notice && <p className="ok" role="status">{notice}</p>}
      {error && <p className="alert" role="alert">{error}</p>}

      <div className="panel">
        <h3>Academy profiles</h3>
        <p>Published profiles appear on Jobs &amp; Exams. Publish a profile named <strong>{ACADEMY_NAME}</strong> to
          also show its details on the <a href={ACADEMY_PATH} target="_blank" rel="noopener noreferrer">Academy page</a>.</p>
        {academyProfiles.length > 0 && (
          <div className="row-actions" style={{ marginBottom: 12 }}>
            {academyProfiles.map((profile) => (
              <button key={profile._id} type="button" className={academyId === profile._id ? 'btn primary' : 'btn secondary'} onClick={() => applyAcademy(profile)}>
                {profile.name}
              </button>
            ))}
            <button type="button" className="btn secondary" onClick={() => { setAcademyId(''); setAcademyForm(emptyAcademy); }}>+ New Profile</button>
          </div>
        )}
        <form className="form-grid" onSubmit={submitAcademy}>
          <label>Academy name<input required minLength={2} value={academyForm.name} onChange={(e) => setAcademyForm({ ...academyForm, name: e.target.value })} /></label>
          <label>Tagline<input value={academyForm.tagline} onChange={(e) => setAcademyForm({ ...academyForm, tagline: e.target.value })} /></label>
          <label>Location<input value={academyForm.location} onChange={(e) => setAcademyForm({ ...academyForm, location: e.target.value })} /></label>
          <label>Phone<input value={academyForm.phone} onChange={(e) => setAcademyForm({ ...academyForm, phone: e.target.value })} /></label>
          <label>Email<input type="email" value={academyForm.email} onChange={(e) => setAcademyForm({ ...academyForm, email: e.target.value })} /></label>
          <label>Website URL<input type="url" value={academyForm.websiteUrl} onChange={(e) => setAcademyForm({ ...academyForm, websiteUrl: e.target.value })} /></label>
          <label>Image URL<input value={academyForm.imageUrl} onChange={(e) => setAcademyForm({ ...academyForm, imageUrl: e.target.value })} /></label>
          <label>Status
            <select value={academyForm.status} onChange={(e) => setAcademyForm({ ...academyForm, status: e.target.value })}>
              <option value="published">Published</option>
              <option value="draft">Draft</option>
              <option value="pending">Pending approval</option>
              <option value="rejected">Rejected</option>
              <option value="archived">Archived</option>
            </select>
          </label>
          <label className="wide">Description<textarea required rows={4} value={academyForm.description} onChange={(e) => setAcademyForm({ ...academyForm, description: e.target.value })} /></label>
          <label className="wide">Exams covered (one per line)<textarea value={academyForm.exams} onChange={(e) => setAcademyForm({ ...academyForm, exams: e.target.value })} /></label>
          <label className="wide">Highlights / Facilities (one per line)<textarea value={academyForm.highlights} onChange={(e) => setAcademyForm({ ...academyForm, highlights: e.target.value })} /></label>
          <div className="wide row-actions">
            <button type="submit" className="btn primary" disabled={busy}>{academyId ? 'Save Academy Details' : 'Create Academy Profile'}</button>
            {academyId && canDelete && (
              <button type="button" className="btn danger" disabled={busy} onClick={() => remove('academy-profiles', { _id: academyId }, 'academy profile')}>
                <Trash2 size={13} /> Delete Profile
              </button>
            )}
          </div>
        </form>
      </div>

      <div className="panel">
        <h3>Homepage History Timeline</h3>
        <form className="form-grid" style={{ marginBottom: 18 }} onSubmit={submitTimeline}>
          <label>Year / Period<input required maxLength={20} placeholder="e.g. 1980" value={timelineForm.year} onChange={(e) => setTimelineForm({ ...timelineForm, year: e.target.value })} /></label>
          <label>Title<input required minLength={2} value={timelineForm.title} onChange={(e) => setTimelineForm({ ...timelineForm, title: e.target.value })} /></label>
          <label>Order<input type="number" min={0} value={timelineForm.sortOrder} onChange={(e) => setTimelineForm({ ...timelineForm, sortOrder: e.target.value })} /></label>
          <label>Status
            <select value={timelineForm.status} onChange={(e) => setTimelineForm({ ...timelineForm, status: e.target.value })}>
              <option value="published">Published</option>
              <option value="draft">Draft</option>
              <option value="pending">Pending approval</option>
              <option value="rejected">Rejected</option>
              <option value="archived">Archived</option>
            </select>
          </label>
          <label className="wide">Description<textarea required value={timelineForm.description} onChange={(e) => setTimelineForm({ ...timelineForm, description: e.target.value })} /></label>
          <div className="wide row-actions"><button type="submit" className="btn primary" disabled={busy}><Plus size={14} /> Add Timeline Entry</button></div>
        </form>
        <table>
          <thead><tr><th>Year</th><th>Title</th><th>Order</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>
            {pagedTimeline.pageItems.map((item) => (
              <tr key={item._id}>
                <td><strong>{item.year}</strong></td>
                <td>{item.title}<br /><small>{item.description}</small></td>
                <td>{item.sortOrder}</td>
                <td><span className="badge">{item.status}</span></td>
                <td className="row-actions">
                  <button type="button" className="btn secondary" disabled={busy} onClick={() => patch('timeline', item, { status: item.status === 'published' ? 'draft' : 'published' }, 'Timeline entry updated.')}>
                    {item.status === 'published' ? 'Unpublish' : 'Publish'}
                  </button>
                  {canDelete && <button type="button" className="btn danger" disabled={busy} onClick={() => remove('timeline', item, 'timeline entry')}><Trash2 size={13} /> Delete</button>}
                </td>
              </tr>
            ))}
            {!timeline.length && <tr><td colSpan={5}>No timeline entries yet.</td></tr>}
          </tbody>
        </table>
        <Pagination {...pagedTimeline} label="Timeline pagination" />
      </div>

      <div className="panel">
        <h3>Homepage Members</h3>
        <form className="form-grid" style={{ marginBottom: 18 }} onSubmit={submitMember}>
          <label>Name<input required minLength={2} value={memberForm.name} onChange={(e) => setMemberForm({ ...memberForm, name: e.target.value })} /></label>
          <label>Designation / Role<input value={memberForm.designation} onChange={(e) => setMemberForm({ ...memberForm, designation: e.target.value })} /></label>
          <label>District<input value={memberForm.district} onChange={(e) => setMemberForm({ ...memberForm, district: e.target.value })} /></label>
          <label>Group / Category<input placeholder="e.g. TNSF State Office Bearers" value={memberForm.category} onChange={(e) => setMemberForm({ ...memberForm, category: e.target.value })} /></label>
          <label>Phone<input value={memberForm.phone} onChange={(e) => setMemberForm({ ...memberForm, phone: e.target.value })} /></label>
          <label>Photo URL<input value={memberForm.photoUrl} onChange={(e) => setMemberForm({ ...memberForm, photoUrl: e.target.value })} /></label>
          <label>Email<input type="email" value={memberForm.email} onChange={(e) => setMemberForm({ ...memberForm, email: e.target.value })} /></label>
          <label>Profile URL<input type="url" value={memberForm.profileUrl} onChange={(e) => setMemberForm({ ...memberForm, profileUrl: e.target.value })} /></label>
          <label>Order<input type="number" min={0} value={memberForm.sortOrder} onChange={(e) => setMemberForm({ ...memberForm, sortOrder: e.target.value })} /></label>
          <label>Status
            <select value={memberForm.status} onChange={(e) => setMemberForm({ ...memberForm, status: e.target.value })}>
              <option value="published">Published</option>
              <option value="draft">Draft</option>
              <option value="pending">Pending approval</option>
              <option value="rejected">Rejected</option>
              <option value="archived">Archived</option>
            </select>
          </label>
          <label className="wide">Bio<textarea value={memberForm.bio} onChange={(e) => setMemberForm({ ...memberForm, bio: e.target.value })} /></label>
          <div className="wide row-actions"><button type="submit" className="btn primary" disabled={busy}><Plus size={14} /> Add Member</button></div>
        </form>
        <table>
          <thead><tr><th>Member</th><th>Designation</th><th>District</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>
            {pagedMembers.pageItems.map((item) => (
              <tr key={item._id}>
                <td><strong>{item.name}</strong><br /><small>{item.email}</small></td>
                <td>{item.designation || '—'}<br /><small>{item.category}</small></td>
                <td>{item.district}<br /><small>{item.phone}</small></td>
                <td><span className="badge">{item.status}</span></td>
                <td className="row-actions">
                  <button type="button" className="btn secondary" disabled={busy} onClick={() => patch('members', item, { status: item.status === 'published' ? 'draft' : 'published' }, 'Member updated.')}>
                    {item.status === 'published' ? 'Unpublish' : 'Publish'}
                  </button>
                  {canDelete && <button type="button" className="btn danger" disabled={busy} onClick={() => remove('members', item, 'member')}><Trash2 size={13} /> Delete</button>}
                </td>
              </tr>
            ))}
            {!members.length && <tr><td colSpan={5}>No member profiles yet.</td></tr>}
          </tbody>
        </table>
        <Pagination {...pagedMembers} label="Members pagination" />
      </div>

      <div className="panel">
        <h3>Scrolling News Ticker Headlines</h3>
        <p className="muted">Custom headlines appear first in the public scrolling ticker. Published press releases, science feed items and notifications are added automatically.</p>
        <form className="form-grid" style={{ marginBottom: 18 }} onSubmit={submitTicker}>
          <label className="wide">Headline text<input required minLength={3} maxLength={240} value={tickerForm.text} onChange={(e) => setTickerForm({ ...tickerForm, text: e.target.value })} /></label>
          <label>Category<input value={tickerForm.category} onChange={(e) => setTickerForm({ ...tickerForm, category: e.target.value })} /></label>
          <label>Link URL (optional)<input value={tickerForm.linkUrl} onChange={(e) => setTickerForm({ ...tickerForm, linkUrl: e.target.value })} /></label>
          <label>Order<input type="number" min={0} value={tickerForm.sortOrder} onChange={(e) => setTickerForm({ ...tickerForm, sortOrder: e.target.value })} /></label>
          <label style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <input type="checkbox" checked={tickerForm.active} onChange={(e) => setTickerForm({ ...tickerForm, active: e.target.checked })} /> Active
          </label>
          <div className="wide row-actions"><button type="submit" className="btn primary" disabled={busy}><Plus size={14} /> Add Headline</button></div>
        </form>
        <table>
          <thead><tr><th>Headline</th><th>Category</th><th>Order</th><th>Active</th><th>Approval</th><th>Actions</th></tr></thead>
          <tbody>
            {pagedTicker.pageItems.map((item) => (
              <tr key={item._id}>
                <td><strong>{item.text}</strong><br /><small>{item.linkUrl}</small></td>
                <td>{item.category}</td>
                <td>{item.sortOrder}</td>
                <td><span className="badge">{item.active ? 'active' : 'inactive'}</span></td>
                <td>
                  <span className={item.approvalStatus === 'pending' ? 'badge badge-pending' : 'badge'}>
                    {item.approvalStatus || 'approved'}
                  </span>
                </td>
                <td className="row-actions">
                  <button type="button" className="btn secondary" disabled={busy} onClick={() => patch('ticker-headlines', item, { active: !item.active }, 'Headline updated.')}>
                    {item.active ? 'Deactivate' : 'Activate'}
                  </button>
                  {canDelete && <button type="button" className="btn danger" disabled={busy} onClick={() => remove('ticker-headlines', item, 'headline')}><Trash2 size={13} /> Delete</button>}
                </td>
              </tr>
            ))}
            {!ticker.length && <tr><td colSpan={6}>No custom ticker headlines yet. Automatic headlines from press releases and the science feed still appear.</td></tr>}
          </tbody>
        </table>
        <Pagination {...pagedTicker} label="Ticker headlines pagination" />
      </div>
    </>
  );
}
