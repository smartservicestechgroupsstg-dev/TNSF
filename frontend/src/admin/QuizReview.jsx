import React, { useEffect, useState } from 'react';

export default function QuizReview({api}) {
  const [rows,setRows]=useState([]);
  const [error,setError]=useState('');
  const [status,setStatus]=useState('pending');
  const [busy,setBusy]=useState(false);
  async function load(view) {
    setBusy(true); setError(''); setRows([]); setStatus(view);
    try {
      const data=await api('/admin/quizzes?status='+view);
      if(!Array.isArray(data.items)) throw Error('Quiz review service unavailable.');
      setRows(data.items);
    } catch(e) { setError(e.message); }
    finally { setBusy(false); }
  }
  useEffect(()=>{load('pending');},[]);
  async function review(id,decision) {
    setBusy(true);
    try {
      await api('/admin/quizzes/'+id,{method:'PATCH',body:JSON.stringify({status:decision})});
      await load(status);
    } catch(e) { setError(e.message); setBusy(false); }
  }
  return <section className="card">
    <h2>Science quiz review</h2>
    <p>Check each answer and explanation for accuracy and remove any quiz containing personal details.</p>
    <button className="btn secondary" disabled={busy} onClick={()=>load('pending')}>Pending</button>{' '}
    <button className="btn secondary" disabled={busy} onClick={()=>load('approved')}>Published</button>
    {error ? <p role="alert">{error}</p> : busy ? <p>Loading…</p> : <p>{rows.length} {status} quizzes</p>}
    {rows.map(({id,quiz})=><details key={id} style={{padding:14,overflowWrap:'anywhere'}}>
      <summary style={{cursor:'pointer'}}><strong>{quiz.topic} · {quiz.title}</strong></summary>
      {quiz.questions.map((q,i)=><div key={i}><h4>{i+1}. {q.prompt}</h4>
        <ol type="A">{q.options.map((v,j)=><li key={j}>{v}{q.answerIndex===j && <strong> ✓ Correct</strong>}</li>)}</ol>
        <p>{q.explanation}</p></div>)}
      {status==='pending' && <button disabled={busy} className="btn primary" onClick={()=>review(id,'approved')}>Approve and publish</button>}{' '}
      <button disabled={busy} className="btn secondary" onClick={()=>review(id,'rejected')}>{status==='pending'?'Reject':'Unpublish'}</button>
    </details>)}
  </section>;
}
