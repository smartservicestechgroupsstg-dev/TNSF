import React, { useState } from 'react';

export default function JournalSubmission({ t, request, apiBase, onPublished }) {
  const [form, setForm] = useState({ title: '', abstract: '', manuscriptUrl: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sourceUrl, setSourceUrl] = useState('');
  const [submitted, setSubmitted] = useState(null);

  function change(event) {
    setForm({ ...form, [event.target.name]: event.target.value });
    setError('');
    setSourceUrl('');
    setSubmitted(null);
  }

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setSourceUrl('');
    setSubmitted(null);
    try {
      const res = await request(apiBase + '/articles', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form) });
      if (res.status === 401) return;
      const data = await res.json();
      if (data.sourceUrl) setSourceUrl(data.sourceUrl);
      if (!res.ok) throw new Error(data.error || 'Could not submit. Please try again.');
      setSubmitted({ text: data.message || 'Journal article submitted for admin approval.', pending: data.status !== 'published' });
      setForm({ title: '', abstract: '', manuscriptUrl: '' });
      await onPublished();
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  return <form className="form-card" onSubmit={submit}>
    <h3>{t("Submit a journal article for approval")}</h3>
    <p>{t("Submit your own, unpublished writing. Upload the manuscript to Google Drive, share it as")} <strong>{t("Anyone with the link (Viewer)")}</strong>{t(", and paste the link below. The server reads the text from Drive, then sends your title, abstract and manuscript to Quetext for a plagiarism report. After the word, archive and Quetext checks pass, an administrator reviews the article before it is published.")}</p>
    <p className="muted">
      {t("Manuscript format: a Google Doc or a plain")} <strong>{t(".txt")}</strong> {t("file in Google Drive. In Drive open")} <strong>{t("Share → General access → Anyone with the link → Viewer")}</strong>{t(", copy the link, and paste it here. PDF, Word and other formats are not accepted yet, and direct file upload is not available.")}
    </p>
    <fieldset disabled={busy} className="form-grid" style={{ border: 0, padding: 0, margin: 0 }}>
      <label className="wide">{t("Article title")}<input name="title" required minLength={4} maxLength={300} value={form.title} onChange={change} /></label>
      <label className="wide">{t("Abstract")}<textarea name="abstract" required minLength={20} maxLength={10000} value={form.abstract} onChange={change} /></label>
      <label className="wide">{t("Google Drive manuscript link")}<input type="url" name="manuscriptUrl" required maxLength={2048} placeholder={t("https://drive.google.com/file/d/…/view or https://docs.google.com/document/d/…/edit")} value={form.manuscriptUrl} onChange={change} /></label>
      <div><button className="btn primary" type="submit">{t(busy ? 'Reading manuscript and checking…' : 'Check and submit for approval')}</button></div>
    </fieldset>
    {error && <p role="alert" className="alert-msg">{error} {sourceUrl && <a href={sourceUrl} target="_blank" rel="noreferrer">{t("View matching source")}</a>}</p>}
    {submitted && (
      <p role="status" className="ok-msg">
        {submitted.text}{submitted.pending ? ' You can check the Journals page after an administrator approves it.' : ''}
      </p>
    )}
  </form>;
}
