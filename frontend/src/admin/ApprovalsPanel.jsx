import React, { useState } from 'react';
import { CheckCircle, XCircle } from 'lucide-react';

export default function ApprovalsPanel({ articles, api, onChanged }) {
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState('');

  const pending = (articles || []).filter((a) => a.status === 'pending_approval');
  const reviewed = (articles || []).filter((a) => a.memberPublication && ['rejected', 'published'].includes(a.status)).slice(0, 12);

  async function approve(article) {
    setNotice('');
    setError('');
    setBusyId(article._id);
    try {
      const data = await api(`/admin/articles/${article._id}/approve`, {
        method: 'PATCH',
        body: JSON.stringify({ note: '' }),
      });
      setNotice(data.message || 'Article approved and published.');
      await onChanged();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId('');
    }
  }

  async function reject(article) {
    const answer = window.prompt('Reason for rejecting this journal submission (optional):', '');
    if (answer === null) return;
    setNotice('');
    setError('');
    setBusyId(article._id);
    try {
      const data = await api(`/admin/articles/${article._id}/reject`, {
        method: 'PATCH',
        body: JSON.stringify({ note: answer.trim() }),
      });
      setNotice(data.message || 'Article rejected.');
      await onChanged();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId('');
    }
  }

  return (
    <>
      <div className="panel">
        <h3>Pending Member Journal Submissions ({pending.length})</h3>
        <p>Member-submitted journal articles stay unpublished until an administrator or editor approves them. Originality and Quetext checks already passed before submission.</p>
        {notice && <p className="ok" role="status">{notice}</p>}
        {error && <p className="alert" role="alert">{error}</p>}
        {pending.length ? (
          <table>
            <thead><tr><th>Article</th><th>Author</th><th>Submitted</th><th>Actions</th></tr></thead>
            <tbody>
              {pending.map((article) => (
                <tr key={article._id}>
                  <td>
                    <strong>{article.title}</strong>
                    <p style={{ margin: '6px 0' }}>{article.abstract}</p>
                    {article.fullText && (
                      <details>
                        <summary>View manuscript</summary>
                        <p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{article.fullText}</p>
                      </details>
                    )}
                  </td>
                  <td>{(article.authors || []).map((a) => a.name).join(', ') || 'Member'}</td>
                  <td>{article.createdAt ? new Date(article.createdAt).toLocaleString() : '—'}</td>
                  <td className="row-actions">
                    <button type="button" className="btn primary" disabled={busyId === article._id} onClick={() => approve(article)}>
                      <CheckCircle size={14} /> Approve &amp; Publish
                    </button>
                    <button type="button" className="btn danger" disabled={busyId === article._id} onClick={() => reject(article)}>
                      <XCircle size={14} /> Reject
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <p className="muted">No member journal submissions are waiting for approval.</p>}
      </div>

      <div className="panel">
        <h3>Recently Reviewed Member Journals</h3>
        {reviewed.length ? (
          <table>
            <thead><tr><th>Title</th><th>Status</th><th>Review Note</th><th>Reviewed</th></tr></thead>
            <tbody>
              {reviewed.map((article) => (
                <tr key={article._id}>
                  <td><strong>{article.title}</strong></td>
                  <td><span className="badge">{article.status}</span></td>
                  <td>{article.reviewNote || '—'}</td>
                  <td>{article.reviewedAt ? new Date(article.reviewedAt).toLocaleString() : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <p className="muted">No reviewed member journal submissions yet.</p>}
      </div>
    </>
  );
}
