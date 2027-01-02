import React from 'react';
import { ArrowUpRight, BookOpen, ExternalLink, GraduationCap, MapPin, Microscope, Users } from 'lucide-react';
import './forum-story.css';

const objectives = [
  [Microscope, 'Build scientific thinking', 'Help children turn everyday questions into experiments and present their findings at the Children’s Science Congress.'],
  [BookOpen, 'Make science accessible', 'Bring science to young readers through Tamil and English magazines such as Thulir and Jantar Mantar.'],
  [Users, 'Strengthen literacy', 'Bring volunteers and readers together through literacy campaigns, reading groups and book festivals.'],
];
const milestones = [
  ['1980', 'The movement begins', 'Volunteers form the Tamil Nadu Science Forum to bring science into everyday life.'],
  ['1991', 'Arivoli takes to the streets', 'TNSF volunteers use street theatre to invite adults to join literacy classes.'],
  ['Today', 'Children lead research', 'TNSF coordinates the Children’s Science Congress in Tamil Nadu, where students investigate local problems.'],
];
const district = [
  [GraduationCap, '/programs', 'School programmes', 'Find the Thulir Talent Test, science quizzes and the Children’s Science Congress.'],
  [Microscope, '/projects', 'Student projects', 'Explore working models and research ideas from young investigators.'],
  [BookOpen, '/shop', 'Community reading', 'Read free articles and browse Tamil and English science publications.'],
];

function BookArt() {
  return <svg className="fs-art" viewBox="0 0 300 230" fill="none" aria-hidden="true">
    <circle cx="150" cy="109" r="92" fill="#f9d68d" />
    <g stroke="#103d51" strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round">
      {[0,60,120].map(a => <ellipse key={a} cx="150" cy="89" rx="65" ry="23" transform={'rotate('+a+' 150 89)'} />)}
      <circle cx="150" cy="89" r="10" fill="#116e69"/><circle cx="211" cy="81" r="5" fill="#fff"/>
      <circle cx="133" cy="141" r="5" fill="#fff"/><circle cx="123" cy="35" r="5" fill="#fff"/>
      <path d="M29 154L150 178L271 154L280 195Q207 190 150 216Q93 190 20 195Z" fill="#0d6d6a"/>
      <path d="M37 146Q97 144 150 177Q203 144 263 146L272 186Q207 182 150 207Q93 182 28 186Z" fill="#f9cf79"/>
      <path d="M45 131Q95 130 150 177Q205 130 255 131L263 177Q207 172 150 207Q93 172 37 177Z" fill="#fffdf3"/>
      <path d="M150 177V206M55 146Q90 148 132 175M54 157Q90 159 132 184M245 146Q210 148 168 175M246 157Q210 159 168 184" strokeWidth="1.5"/>
      <path d="M38 65V89M26 77H50M249 23V43M239 33H259M267 92V106M260 99H274"/>
    </g>
    <g fill="#16736d"><circle cx="70" cy="34" r="4"/><circle cx="236" cy="110" r="4"/><circle cx="54" cy="110" r="3"/></g>
  </svg>;
}

export default function ForumStory() {
  return <div className="forum-story">
    <section className="fs-opening" aria-labelledby="tnsf-introduction">
      <div>
        <p className="fs-kicker tamil" lang="ta">தமிழ்நாடு அறிவியல் இயக்கம்</p>
        <h1 id="tnsf-introduction">Tamil Nadu Science Forum</h1>
        <p className="fs-summary">Since 1980, TNSF has brought scientists, teachers, students and volunteers together to explore questions that matter to their communities.</p>
        <div className="fs-motto">
          <strong>Our motto</strong>
          <p className="tamil" lang="ta">அறிவியல் மக்களுக்காக · அறிவியல் சுயசார்பிற்காக · அறிவியல் மக்கள் ஒற்றுமைக்காக · அறிவியல் நாட்டு முன்னேற்றத்திற்காக</p>
          <p>Science in service of people, self-reliance, unity and national progress.</p>
        </div>
      </div>
      <BookArt />
    </section>
    <section className="fs-body" aria-labelledby="fs-history">
      <div className="fs-heading">
        <h2 id="fs-history">Our history</h2>
        <a href="https://tnsf.co.in/about-tamilnadu-science-forum/">Arivoli’s story in Tamil <ExternalLink size={14}/></a>
      </div>
      <ol className="fs-line">{milestones.map(([year, title, text]) =>
        <li key={year}><b>{year}</b><h3>{title}</h3><p>{text}</p></li>)}</ol>
      <div className="fs-heading">
        <h2>Our objectives</h2>
        <a href="https://tnsf.co.in/aboutus/">About TNSF <ExternalLink size={14}/></a>
      </div>
      <ul className="fs-goals">{objectives.map(([Icon, title, text]) =>
        <li key={title}><Icon size={29} aria-hidden="true"/><h3>{title}</h3><p>{text}</p></li>)}</ul>
    </section>
    <section className="fs-local" aria-labelledby="coimbatore-introduction">
      <div>
        <p className="fs-kicker"><MapPin size={17} aria-hidden="true"/><span lang="ta" className="tamil">கோயம்புத்தூர்</span></p>
        <h2 id="coimbatore-introduction">TNSF Coimbatore</h2>
        <p>In Coimbatore, a question from the classroom can become a student research project. Explore the district site to find programmes, project ideas and reading for the whole family.</p>
      </div>
      <nav aria-label="Explore TNSF Coimbatore">{district.map(([Icon, url, title, text]) =>
        <a key={url} href={url}><Icon size={23} aria-hidden="true"/><span><strong>{title}</strong>{text}</span><ArrowUpRight size={20} aria-hidden="true"/></a>)}</nav>
    </section>
  </div>;
}
