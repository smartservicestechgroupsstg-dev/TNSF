import React from 'react';
import { Compass, Telescope, ArrowUpRight, BookOpen, ExternalLink, GraduationCap, MapPin, Microscope, Users } from 'lucide-react';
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

export default function ForumStory({ t }) {
  return <div className="forum-story">
    <section className="fs-opening" aria-labelledby="tnsf-introduction">
      <div>
        <h1 id="tnsf-introduction">{t("Tamil Nadu Science Forum")}</h1>
        <p className="fs-summary">{t("Since 1980, TNSF has brought scientists, teachers, students and volunteers together to explore questions that matter to their communities.")}</p>
        <div className="fs-motto">
          <strong>{t("Our motto")}</strong>
          <p>{t("Science in service of people, self-reliance, unity and national progress.")}</p>
        </div>
      </div>
      <img className="fs-logo" src="/tnsf-logo.png" alt={t("Tamil Nadu Science Forum logo")} width="287" height="360" />
    </section>
    <div className="fs-purpose">
      <section aria-labelledby="fs-mission">
        <div className="fs-purpose-title">
          <Compass aria-hidden="true" size={32}/>
          <h2 id="fs-mission">{t("Our mission")}</h2>
        </div>
        <p>{t("We bring science into everyday life through hands-on experiments, reading and discussion. Volunteers help learners ask questions, test ideas and share what they discover.")}</p>
      </section>
      <section aria-labelledby="fs-vision">
        <div className="fs-purpose-title">
          <Telescope aria-hidden="true" size={32}/>
          <h2 id="fs-vision">{t("Our vision")}</h2>
        </div>
        <p>{t("We envision a Tamil Nadu where everyone, from village schools to city neighbourhoods, can use evidence to make decisions and work together to solve local problems.")}</p>
      </section>
    </div>
    <section className="fs-body" aria-labelledby="fs-history">
      <div className="fs-heading">
        <h2 id="fs-history">{t("Our history")}</h2>
        <a href="https://tnsf.co.in/about-tamilnadu-science-forum/">{t("Arivoli’s story in Tamil")} <ExternalLink size={14}/></a>
      </div>
      <ol className="fs-line">{milestones.map(([year, title, text]) =>
        <li key={year}><b>{t(year)}</b><h3>{t(title)}</h3><p>{t(text)}</p></li>)}</ol>
      <div className="fs-heading">
        <h2>{t("Our objectives")}</h2>
        <a href="https://tnsf.co.in/aboutus/">{t("About TNSF")} <ExternalLink size={14}/></a>
      </div>
      <ul className="fs-goals">{objectives.map(([Icon, title, text]) =>
        <li key={title}><Icon size={29} aria-hidden="true"/><h3>{t(title)}</h3><p>{t(text)}</p></li>)}</ul>
    </section>
    <section className="fs-local" aria-labelledby="coimbatore-introduction">
      <div>
        <p className="fs-kicker"><MapPin size={17} aria-hidden="true"/><span>{t('Coimbatore')}</span></p>
        <h2 id="coimbatore-introduction">{t("TNSF Coimbatore")}</h2>
        <p>{t("In Coimbatore, a question from the classroom can become a student research project. Explore the district site to find programmes, project ideas and reading for the whole family.")}</p>
      </div>
      <nav aria-label={t("Explore TNSF Coimbatore")}>{district.map(([Icon, url, title, text]) =>
        <a key={url} href={url}><Icon size={23} aria-hidden="true"/><span><strong>{t(title)}</strong>{t(text)}</span><ArrowUpRight size={20} aria-hidden="true"/></a>)}</nav>
    </section>
    <section className="fs-join" aria-labelledby="fs-join-title">
      <h2 id="fs-join-title">{t("Get involved in Coimbatore")}</h2>
      <p>{t("Start with a question from your school, home or neighbourhood.")}</p>
      <details>
        <summary>{t("Students · Try a science challenge")}</summary>
        <p>{t("Take a short quiz. Pick one surprising answer and design a simple test to see why it happens.")}</p>
        <a href="/learn">{t("Try the science quiz")} <ArrowUpRight size={16} aria-hidden="true"/></a>
      </details>
      <details>
        <summary>{t("Teachers and families · Run a reading circle")}</summary>
        <p>{t("Read a science article together. Before revealing the explanation, ask each reader to predict what will happen and explain their reasoning.")}</p>
        <a href="/shop#articles">{t("Choose a free article")} <ArrowUpRight size={16} aria-hidden="true"/></a>
      </details>
      <details>
        <summary>{t("Community members · Start a local investigation")}</summary>
        <p>{t("Which places around your school stay coolest at midday? Compare shady and sunny spots at the same time over several days, then discuss what you observed with others.")}</p>
        <a href="/community">{t("Visit community discussions")} <ArrowUpRight size={16} aria-hidden="true"/></a>
      </details>
    </section>
  </div>;
}
