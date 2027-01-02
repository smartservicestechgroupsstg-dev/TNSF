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
      <img className="fs-logo" src="/tnsf-logo.png" alt="Tamil Nadu Science Forum logo" width="287" height="360" />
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
