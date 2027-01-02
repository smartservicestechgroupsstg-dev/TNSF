import React, { useState, useRef } from 'react';
import { ExternalLink, Heart, Flag, Share2 } from 'lucide-react';

export default function VideoActions({video, link, api, request, copy, signedIn, login, actions, update, tamil}) {
  const [busy, setBusy] = useState('');
  const pending = useRef(false);
  const [report, setReport] = useState(false);
  const [reason, setReason] = useState('');
  const [feedback, setFeedback] = useState('');
  const [manual, setManual] = useState(false);
  const l = (en, ta) => tamil ? ta : en;
  const endpoint = api + '/videos/' + video._id;
  const liked = !!actions?.like;
  const reported = !!actions?.report;

  async function send(action) {
    if (!signedIn) return login();
    if (pending.current || actions?.[action]) return;
    pending.current = true;
    setBusy(action);
    setFeedback('');
    try {
      const res = await request(endpoint + '/' + action, action==='report' ? {
        method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({reason:reason.trim()}),
      } : {method:'POST'});
      if (res.status===401) return;
      if (!res.ok) throw Error();
      const data = await res.json();
      if (action==='like' && Number.isInteger(data.likesCount)) {
        update(action, {likesCount:data.likesCount});
      } else if (action==='report' && data.reported) {
        update(action, {});
        setReport(false);
        setReason('');
        setFeedback(data.alreadyReported ? l('Already reported.','ஏற்கனவே புகாரளிக்கப்பட்டது.') :
          l('Report sent to the moderators.','புகார் நிர்வாகிகளுக்கு அனுப்பப்பட்டது.'));
      } else throw Error();
    } catch {
      setFeedback(l('Could not save. Please try again.','சேமிக்க முடியவில்லை. மீண்டும் முயலவும்.'));
    } finally { pending.current = false; setBusy(''); }
  }

  async function share() {
    if (pending.current) return;
    pending.current = true;
    setBusy('share');
    setManual(false);
    setFeedback('');
    try {
      const url = new URL(link, window.location.origin);
      if (!['https:', 'http:'].includes(url.protocol)) throw Error();
      let shared=false;
      if (navigator.share) {
        try { await navigator.share({title:video.title, url:url.href}); shared=true; }
        catch (e) { if (e.name==='AbortError') return; }
      }
      if (!shared && !(await copy(url.href))) {
        setManual(url.href);
        return;
      }
      setFeedback(shared ? l('Shared.','பகிரப்பட்டது.') : l('Video link copied.','காணொளி இணைப்பு நகலெடுக்கப்பட்டது.'));
      try {
        if (!signedIn) return;
        const res=await request(endpoint+'/share',{method:'POST'});
        if (res.ok) {
          const data=await res.json();
          if (Number.isInteger(data.sharesCount)) update('share',{sharesCount:data.sharesCount});
        }
      } catch { /* A completed share does not depend on the counter. */ }
    } catch { setFeedback(l('Video link unavailable.','காணொளி இணைப்பு கிடைக்கவில்லை.')); }
    finally { pending.current = false; setBusy(''); }
  }

  return <div className="video-actions">
    <div className="row-actions">
      <a href={link} target="_blank" rel="noopener noreferrer" className="chip-btn">{l('Watch / Link','காண்க')} <ExternalLink size={13}/></a>
      <button className="chip-btn" type="button" aria-pressed={liked} disabled={liked || !!busy} onClick={()=>send('like')}>
        <Heart size={14} fill={liked?'currentColor':'none'}/> {liked ? l('Liked','விருப்பம் பதிவு செய்யப்பட்டது') : l('Like','விருப்பம்')} ({video.likesCount || 0})
      </button>
      <button className="chip-btn" type="button" disabled={!!busy} onClick={share}>
        <Share2 size={14}/> {l('Share','பகிர்')} ({video.sharesCount || 0})
      </button>
      <button className="chip-btn" type="button" aria-expanded={report && !reported} disabled={reported || !!busy}
        onClick={()=>{ if(!signedIn) return login(); setReport(!report); setFeedback(''); setManual(false); }}>
        <Flag size={14}/> {reported ? l('Reported','புகாரளிக்கப்பட்டது') : l('Report','புகார்')}
      </button>
    </div>
    {manual && <label>{l('Copy this video link','இணைப்பை நகலெடுக்கவும்')}<input readOnly value={manual} onFocus={e=>e.target.select()}/></label>}
    {report && !reported && <form onSubmit={e=>{e.preventDefault();send('report');}}>
      <label>{l('Why are you reporting this video?','இந்தக் காணொளியைப் பற்றிய புகாருக்கான காரணம் என்ன?')}
        <textarea autoFocus required minLength={3} maxLength={500} rows={3} value={reason} onChange={e=>setReason(e.target.value)}/>
      </label>
      <small>{l('3–500 characters','3–500 எழுத்துகள்')} · {reason.trim().length}/500</small>
      <div className="row-actions">
        <button type="submit" className="btn primary" disabled={!!busy || reason.trim().length<3}>{l('Submit report','புகாரை அனுப்பு')}</button>
        <button type="button" className="chip-btn" disabled={!!busy} onClick={()=>{setReport(false);setReason('');setFeedback('');}}>{l('Cancel','ரத்து')}</button>
      </div>
    </form>}
    {feedback && <p role="status">{feedback}</p>}
  </div>;
}
