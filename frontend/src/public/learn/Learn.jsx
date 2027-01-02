import QuizUpload, { blankQuiz, endpoint, validQuiz } from './QuizUpload.jsx';
import React, { useState, useRef, useEffect } from 'react';
import { Upload, Orbit, Waves, FlaskConical, Leaf, Globe, Cpu, ArrowRight, ArrowLeft, Shuffle, CheckCircle2, RotateCcw, BookOpen, Trophy, XCircle } from 'lucide-react';
import { subjects, lessons } from './lessons.js';
import './learn.css';

const icons = [Orbit, Waves, FlaskConical, Leaf, Globe, Cpu];
const key = 'tnsf.learn.best.v1';
function readScores() {
  try { return JSON.parse(localStorage.getItem(key)) || {}; } catch { return {}; }
}
function Sky() {
  return <svg className="lab-sky" aria-hidden="true" viewBox="0 0 460 240">
    <defs>
      <linearGradient id="planet" x2=".4" y2="1"><stop stopColor="#ffe7a2"/><stop offset="1" stopColor="#ff8753"/></linearGradient>
      <clipPath id="sphere"><circle r="74"/></clipPath>
    </defs>
    <g fill="#c7efff">{Array.from({length:45},(_,i)=><circle key={i} cx={i*109%448} cy={i*i*47%229} r={i%3*.55+.5}/>)}</g>
    <g fill="#ffdf94">{[[102,62],[385,59],[149,191],[347,175]].map(([x,y])=><path key={x} transform={`translate(${x} ${y})`} d="M0 -10 Q1 -1 9 0 Q1 1 0 10 Q-1 1 -9 0 Q-1 -1 0 -10"/>)}</g>
    <g transform="translate(237 118) rotate(-21)">
      <ellipse rx="190" ry="88" fill="none" stroke="#86cfef" strokeDasharray="4 6" opacity=".55"/>
      <ellipse rx="144" ry="27" fill="none" stroke="#66e0d3" strokeWidth="11"/>
      <circle r="74" fill="url(#planet)"/>
      <g clipPath="url(#sphere)" fill="none" stroke="#fff1b6" opacity=".46">
        <path d="M-85 -48 Q0 -26 85 -48 M-90 28 Q0 53 90 28" strokeWidth="13"/>
        <path d="M-80 -24 Q0 0 80 -24 M-85 53 Q0 72 85 53" strokeWidth="4"/>
      </g>
      <path d="M-144 0 A144 27 0 0 0 144 0" fill="none" stroke="#91f5e5" strokeWidth="11"/>
      <circle cx="-190" r="12" fill="#8ccef7"/><circle cx="176" cy="32" r="7" fill="#ffda85"/>
    </g>
  </svg>;
}

export default function Learn({ tamil, t }) {
  const [filter, setFilter] = useState(-1);
  const [scores, setScores] = useState(readScores);
  const [lesson, setLesson] = useState(null);
  const [round, setRound] = useState([]);
  const [answers, setAnswers] = useState([]);
  const [index, setIndex] = useState(0);
  const [draft,setDraft]=useState(blankQuiz);
  const [editing,setEditing]=useState(false);
  const [guest,setGuest]=useState(null);
  const [published,setPublished]=useState(null);
  useEffect(()=>{
    const controller=new AbortController();
    fetch(endpoint,{signal:controller.signal}).then(r=>r.ok?r.json():null).then(data=>{
      if(Array.isArray(data?.items)) setPublished(data.items.filter(row=>validQuiz(row?.quiz)));
    }).catch(()=>{});
    return ()=>controller.abort();
  },[]);
  function playQuiz(quiz,preview=false) {
    setEditing(false);
    start(null,quiz.questions);
    setGuest({quiz,preview});
  }
  const top = useRef(null);
  const lang = tamil ? 1 : 0;
  const l = (en, ta) => tamil ? ta : en;
  const completed = lessons.filter(item => scores[item.id] != null).length;
  const shown = lessons.filter(item => filter === -1 || filter === item.subject);
  const active = round[index];
  const selected = answers[index];
  const points = answers.filter((a,i) => round[i].answerIndex === a).length;
  const mixed = l('Mixed quiz','கலப்பு வினாடி வினா');
  const mode = editing ? 'upload' : active ? 'question' : round.length ? 'results' : lesson ? 'lesson' : 'library';
  const initial = useRef(true);
  useEffect(() => {
    if (initial.current) { initial.current = false; return; }
    top.current?.focus({preventScroll:true});
    top.current?.scrollIntoView({block:'start',behavior:'instant'});
  }, [mode, index, lesson]);
  function start(item, questions = []) {
    if (!questions.length || questions !== round) setGuest(null);
    setLesson(item);
    setAnswers([]);
    setIndex(0);
    setRound(questions);
  }
  function mix() {
    const pick = items => items[Math.floor(Math.random()*items.length)];
    start(null, subjects.map((_, i) => pick(lessons.filter(item => item.subject === i).flatMap(item => item.quiz))));
  }
  function next() {
    if (lesson && index === round.length - 1) {
      const updated = {...scores, [lesson.id]: Math.max(scores[lesson.id] || 0, points)};
      setScores(updated);
      try { localStorage.setItem(key, JSON.stringify(updated)); } catch { /* Keep in memory. */ }
    }
    setIndex(index+1);
  }
  function content(q) {
    if (q.prompt) return [q.prompt,...q.options,q.explanation];
    return q.en ? q[tamil ? 'ta' : 'en'] : [q.question, ...q.options, q.explanation].map(t);
  }
  const nextLesson = lesson && lessons.find(item => item !== lesson && scores[item.id] == null);
  return <section id="learn-page" className="lab" lang={tamil?'ta':'en'}>
    <div ref={top} tabIndex={-1} className="lab-top">
      {editing ? <QuizUpload l={l} lang={lang} draft={draft} setDraft={setDraft}
        online={published!==null} close={()=>setEditing(false)} play={()=>playQuiz(draft,true)}/> : mode === 'library' ? <>
        <header className="lab-hero">
          <Sky/>
          <div>
            <strong className="lab-label"><BookOpen size={16}/> {l('TNSF Science Lab','அறிவியல் ஆய்வகம்')}</strong>
            <h1>{l('Learn & Quiz','கற்றலும் வினாடி வினாவும்')}</h1>
            <p>{l('Explore 12 science concepts and test yourself with 24 questions.','12 அறிவியல் கருத்துகளைக் கற்று 24 கேள்விகளுக்குப் பதிலளியுங்கள்.')}</p>
            <div className="lab-actions"><button className="lab-action" onClick={mix}><Shuffle size={17}/>{mixed} · {l('6 questions','6 கேள்விகள்')}</button>
            <button className="lab-action quiz-upload" onClick={()=>setEditing(true)}><Upload size={17}/>{l('Upload quiz','வினாடி வினா பதிவேற்றம்')}</button></div>
          </div>
        </header>
        {published?.length>0 && <>
          <h2 className="lab-heading">{l('Community quizzes','சமூக வினாடி வினாக்கள்')}</h2>
          <div className="lab-grid">{published.map(({id,quiz})=>
            <button key={id} className="lab-card subject-4" onClick={()=>playQuiz(quiz)}>
              <span className="lab-label">{quiz.topic}</span><strong>{quiz.title}</strong>
              <span className="lab-foot">{l('Questions','கேள்விகள்')} · {quiz.questions.length}<ArrowRight size={18}/></span>
            </button>)}</div>
        </>}
        <div className="lab-heading">
          <h2>{l('Explore lessons','பாடங்கள்')}</h2>
          <div className="lab-progress"><progress max={lessons.length} value={completed} aria-label={l('Lessons completed','முடித்த பாடங்கள்')}/>{completed} / {lessons.length} {l('completed','முடித்தவை')}</div>
        </div>
        <div className="lab-filters" role="group" aria-label={l('Subjects','பாடப்பிரிவுகள்')}>
          {[[ 'All topics','அனைத்தும்'], ...subjects].map((pair,i) => <button key={i} aria-pressed={filter===i-1} onClick={()=>setFilter(i-1)}>{pair[lang]}</button>)}
        </div>
        <div className="lab-grid">{shown.map(item => {
          const Icon = icons[item.subject];
          return <button key={item.id} className={'lab-card subject-'+item.subject} onClick={()=>start(item)}>
            <span className="lab-label"><span className="lab-icon"><Icon size={23}/></span>{subjects[item.subject][lang]}</span>
            <strong>{item.title[lang]}</strong>
            <span className="lab-foot">{scores[item.id] != null ? <><CheckCircle2 size={16}/>{l('Best score','சிறந்த மதிப்பெண்')} {scores[item.id]}/2</> : l('Short lesson · 2 questions','சிறு பாடம் · 2 கேள்விகள்')}<ArrowRight size={18}/></span>
          </button>;
        })}</div>
      </> : <div className="lab-study">
        <button className="lab-back" onClick={()=>{if(guest?.preview) setEditing(true);start(null);}}><ArrowLeft size={17}/>{guest?.preview ? l('Back to editor','திருத்துக') : l('All lessons','அனைத்துப் பாடங்கள்')}</button>
        <article className="lab-panel">
          <span className="lab-label">{lesson ? subjects[lesson.subject][lang] : guest?.quiz.title || mixed}</span>
          {mode === 'lesson' && <>
            <h2>{lesson.title[lang]}</h2><p>{lesson.body[lang]}</p>
            <button className="lab-action" onClick={()=>start(lesson, lesson.quiz)}>{l('Start quiz','வினாடி வினாவைத் தொடங்கு')}<ArrowRight size={18}/></button>
          </>}
          {active && <>
            <div className="lab-progress"><progress aria-label={l('Question','கேள்வி')} value={index+1} max={round.length}/>{index+1} / {round.length}</div>
            <h2>{content(active)[0]}</h2>
            {content(active).slice(1,4).map((option,i) => <button key={index+'-'+i} disabled={selected!=null}
              className={'lab-option '+(selected==null ? '' : i===active.answerIndex ? 'right' : selected===i ? 'wrong' : '')}
              onClick={()=>setAnswers([...answers,i])}><span>{'ABC'[i]}</span>{option}
              {selected!=null && (i===active.answerIndex ? <CheckCircle2/> : selected===i ? <XCircle/> : null)}</button>)}
            {selected!=null && <div role="status" className="lab-feedback">
              <strong>{selected===active.answerIndex ? l('Correct!','சரி!') : l('Correct answer: ','சரியான விடை: ')+content(active)[1+active.answerIndex]}</strong>
              <p>{content(active)[4]}</p>
              <button className="lab-action" onClick={next}>{index+1===round.length ? l('View results','முடிவுகள்') : l('Next question','அடுத்த கேள்வி')}<ArrowRight size={17}/></button>
            </div>}
          </>}
          {mode==='results' && <>
            <h2><Trophy/> {l('Your score','உங்கள் மதிப்பெண்')} · {points} / {round.length}</h2>
            <div className="lab-actions">
              <button className="lab-action" onClick={()=>start(lesson,round)}><RotateCcw size={16}/>{l('Try again','மீண்டும் முயல்க')}</button>
              {nextLesson && <button className="lab-back" onClick={()=>{setFilter(-1);start(nextLesson);}}>{l('Next lesson','அடுத்த பாடம்')}<ArrowRight size={17}/></button>}
              {!lesson && !guest && <button className="lab-back" onClick={mix}><Shuffle size={16}/>{l('New quiz','புதிய வினாடி வினா')}</button>}
            </div>
            <h3>{l('Review answers','விடைகளைப் பார்க்க')}</h3>
            {round.map((q,i)=><div className="lab-review" key={i}>
              <strong>{i+1}. {content(q)[0]}</strong>
              {answers[i]!==q.answerIndex && <p>{l('Your answer: ','உங்கள் விடை: ')}{content(q)[answers[i]+1]}</p>}
              <p><CheckCircle2 size={16}/> {content(q)[q.answerIndex+1]}</p>{content(q)[4]}
            </div>)}
          </>}
        </article>
      </div>}
    </div>
  </section>;
}
