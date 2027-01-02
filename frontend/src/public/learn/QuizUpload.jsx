import React, {useState} from 'react';
import { Upload, Plus, Download, ArrowLeft } from 'lucide-react';
import { subjects } from './lessons.js';

const empty = () => ({prompt:'',options:['','',''],answerIndex:0,explanation:''});
export const blankQuiz = () => ({title:'',topic:'',questions:[empty()]});
export const endpoint = (import.meta.env.VITE_API_BASE || '/api').replace(/\/$/,'')+'/quizzes';

export function validQuiz(data) {
  const text = (v,max) => typeof v==='string' && v.trim() && v.length<=max;
  return text(data?.title,100) && text(data.topic,60) && Array.isArray(data.questions)
    && data.questions.length>=1 && data.questions.length<=10 && data.questions.every(q =>
      text(q?.prompt,350) && text(q.explanation,500) && [0,1,2].includes(q.answerIndex)
      && Array.isArray(q.options) && q.options.length===3 && q.options.every(v=>text(v,180))
      && new Set(q.options.map(v=>v.trim().toLowerCase())).size===3);
}
function save(quiz) {
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([JSON.stringify(quiz,null,2)],{type:'application/json'}));
  a.download='science-quiz.json';
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),10000);
}

export default function QuizUpload({l,lang,draft,setDraft,close,play,online}) {
  const [error,setError]=useState('');
  const [state,setState]=useState('');
  const busy=state==='sending';
  const update=(i,patch)=>setDraft({...draft,questions:draft.questions.map((q,n)=>i===n?{...q,...patch}:q)});
  const invalid=l('Use the template, fill in all fields and give three different answers per question.','மாதிரியைப் பயன்படுத்தி அனைத்துப் புலங்களையும் நிரப்பி மூன்று வெவ்வேறு விடைகளைத் தரவும்.');
  const example={topic:subjects[0][lang],title:l('Our solar system','நமது சூரியக் குடும்பம்'),questions:[{
    prompt:l('Which is a planet?','எது கோள்?'),options:[l('Earth','பூமி'),l('Sun','சூரியன்'),l('Moon','நிலவு')],
    answerIndex:0,explanation:l('Earth is a planet. The Sun is a star and the Moon is a satellite.','பூமி ஒரு கோள். சூரியன் ஒரு விண்மீன். நிலவு ஒரு துணைக்கோள்.'),
  }]};
  async function read(e) {
    const file=e.target.files[0];
    e.target.value='';
    if(!file) return;
    try {
      if(file.size>65536) throw Error();
      const data=JSON.parse(await file.text());
      if(!validQuiz(data)) throw Error();
      setDraft({title:data.title,topic:data.topic,questions:data.questions.map(({prompt,options,answerIndex,explanation})=>({prompt,options,answerIndex,explanation}))});
      setError('');
    } catch { setError(invalid); }
  }
  async function submit(e) {
    e.preventDefault();
    if(busy || !online) return;
    if(!validQuiz(draft)) return setError(invalid);
    setState('sending');
    setError('');
    try {
      const r=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(draft)});
      if(r.status===429) { setState(''); return setError(l('Too many submissions. Try again in 15 minutes.','15 நிமிடங்கள் கழித்து மீண்டும் முயலவும்.')); }
      if(r.status!==201 || (await r.json()).status!=='pending') throw Error();
      setDraft(blankQuiz());
      setState('sent');
    } catch { setError(l('Submission could not be confirmed. Save a copy and try later.','சமர்ப்பிப்பு உறுதியாகவில்லை. நகலைச் சேமித்து பிறகு முயலவும்.')); setState(''); }
  }
  return <div className="lab-study">
    <button className="lab-back" disabled={busy} onClick={close}><ArrowLeft size={17}/>{l('All lessons','அனைத்துப் பாடங்கள்')}</button>
    {state==='sent' ? <div className="lab-panel" role="status"><h2>{l('Quiz submitted for review','மதிப்பாய்வுக்கு அனுப்பப்பட்டது')}</h2>
      <p>{l('TNSF staff will check your questions before publication.','வெளியீட்டிற்கு முன் உங்கள் கேள்விகள் சரிபார்க்கப்படும்.')}</p></div> :
    <form className="lab-panel quiz-form" onSubmit={submit}>
      <h2>{l('Upload a science quiz','அறிவியல் வினாடி வினாவைப் பதிவேற்றுக')}</h2>
      <p>{l('Write 1–10 questions in English or Tamil, or import a JSON file. Use your own words and leave out personal details.','ஆங்கிலம் அல்லது தமிழில் 1–10 கேள்விகள் எழுதவும் அல்லது JSON கோப்பைத் தேர்வு செய்யவும். தனிப்பட்ட தகவல்களைச் சேர்க்க வேண்டாம்.')}</p>
      <fieldset disabled={busy}>
        <div className="quiz-import">
          <button type="button" className="lab-back" onClick={()=>save(example)}><Download size={16}/>{l('Download template','மாதிரியைப் பதிவிறக்கு')}</button>
          <label>{l('Upload JSON (64 KB max)','JSON கோப்பு (64 KB வரை)')}<input type="file" accept=".json,application/json" onChange={read}/></label>
          <small>{l('Import replaces the current draft. In the file, answerIndex is 0 for A, 1 for B or 2 for C.','பதிவேற்றம் தற்போதைய வரைவை மாற்றும். கோப்பில் answerIndex மதிப்பு A க்கு 0, B க்கு 1, C க்கு 2.')}</small>
        </div>
        {error && <p role="alert">{error}</p>}
        <label>{l('Quiz title','தலைப்பு')}<input required maxLength={100} value={draft.title} onChange={e=>setDraft({...draft,title:e.target.value})}/></label>
        <label>{l('Science topic','அறிவியல் பிரிவு')}<input required list="quiz-topics" maxLength={60} value={draft.topic} placeholder={l('Choose or type a topic','பிரிவைத் தேர்வு செய்யவும் அல்லது எழுதவும்')} onChange={e=>setDraft({...draft,topic:e.target.value})}/></label>
        <datalist id="quiz-topics">{subjects.map(pair=><option key={pair[0]} value={pair[lang]}/>)}</datalist>
        {draft.questions.map((q,i)=><fieldset className="quiz-question" key={i}>
          <legend>{l('Question','கேள்வி')} {i+1}</legend>
          <label>{l('Question text','கேள்வி விவரம்')}<textarea required rows={2} maxLength={350} value={q.prompt} onChange={e=>update(i,{prompt:e.target.value})}/></label>
          {q.options.map((option,j)=><label key={j}>{l('Option','விடை')} {'ABC'[j]}<input required maxLength={180} value={option} onChange={e=>update(i,{options:q.options.map((v,n)=>n===j?e.target.value:v)})}/></label>)}
          <label>{l('Correct answer','சரியான விடை')}<select value={q.answerIndex} onChange={e=>update(i,{answerIndex:Number(e.target.value)})}>{q.options.map((v,j)=><option key={j} value={j}>{'ABC'[j]} · {v}</option>)}</select></label>
          <label>{l('Explanation','விளக்கம்')}<textarea required maxLength={500} value={q.explanation} onChange={e=>update(i,{explanation:e.target.value})}/></label>
          {draft.questions.length>1 && <button type="button" className="lab-back" onClick={()=>setDraft({...draft,questions:draft.questions.filter((_,n)=>n!==i)})}>{l('Remove question','கேள்வியை நீக்கு')}</button>}
        </fieldset>)}
        {draft.questions.length<10 && <button type="button" className="lab-back" onClick={()=>setDraft({...draft,questions:[...draft.questions,empty()]})}><Plus size={17}/>{l('Add question','கேள்வியைச் சேர்')}</button>}
        <p>{online ? l('Anyone can submit. Quizzes appear publicly after TNSF review.','யாரும் சமர்ப்பிக்கலாம். மதிப்பாய்வுக்குப் பின் வெளியிடப்படும்.') : l('Online submissions are currently unavailable. You can play your quiz or download it to share.','இப்போது இணையத்தில் சமர்ப்பிக்க முடியவில்லை. விளையாடலாம் அல்லது பதிவிறக்கிப் பகிரலாம்.')}</p>
        {error && <strong role="alert">{error}</strong>}
        <div className="lab-actions">
          {online && <button className="lab-action" type="submit"><Upload size={17}/>{busy?'…':l('Submit for review','மதிப்பாய்வுக்கு அனுப்பு')}</button>}
          <button type="button" className="lab-back" onClick={()=>validQuiz(draft)?play():setError(invalid)}>{l('Play preview','முன்னோட்டம்')}</button>
          <button type="button" className="lab-back" onClick={()=>save(draft)}>{l('Download quiz','வினாடி வினாவைப் பதிவிறக்கு')}</button>
        </div>
      </fieldset>
    </form>}
  </div>;
}
