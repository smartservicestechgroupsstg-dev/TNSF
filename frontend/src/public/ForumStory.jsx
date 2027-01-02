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
    <div className="fs-purpose">
      <section aria-labelledby="fs-mission">
        <div className="fs-purpose-title">
          <Compass aria-hidden="true" size={32}/>
          <h2 id="fs-mission">Our mission</h2>
        </div>
        <p>We bring science into everyday life through hands-on experiments, reading and discussion. Volunteers help learners ask questions, test ideas and share what they discover.</p>
        <p lang="ta" className="tamil">சோதனைகள், வாசிப்பு, கலந்துரையாடல் மூலம் அறிவியலை அன்றாட வாழ்வுடன் இணைப்பதே எங்கள் பணி. கேள்வி கேட்கவும், கருத்துகளைச் சோதித்துப் பார்க்கவும், கண்டறிந்தவற்றைப் பகிரவும் தன்னார்வலர்கள் உதவுகிறார்கள்.</p>
      </section>
      <section aria-labelledby="fs-vision">
        <div className="fs-purpose-title">
          <Telescope aria-hidden="true" size={32}/>
          <h2 id="fs-vision">Our vision</h2>
        </div>
        <p>We envision a Tamil Nadu where everyone, from village schools to city neighbourhoods, can use evidence to make decisions and work together to solve local problems.</p>
        <p lang="ta" className="tamil">கிராமப் பள்ளிகள் முதல் நகர்ப்புறக் குடியிருப்புகள் வரை அனைவரும் ஆதாரங்களின் அடிப்படையில் முடிவெடுத்து, உள்ளூர்ப் பிரச்சினைகளுக்குக் கூட்டாகத் தீர்வு காணும் தமிழ்நாடே எங்கள் கனவு.</p>
      </section>
    </div>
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
    <section className="fs-join" aria-labelledby="fs-join-title">
      <h2 id="fs-join-title">Get involved in Coimbatore</h2>
      <p>Start with a question from your school, home or neighbourhood.</p>
      <details>
        <summary>Students · Try a science challenge</summary>
        <p>Take a short quiz. Pick one surprising answer and design a simple test to see why it happens.</p>
        <a href="/learn">Try the science quiz <ArrowUpRight size={16} aria-hidden="true"/></a>
      </details>
      <details>
        <summary>Teachers and families · Run a reading circle</summary>
        <p>Read a science article together. Before revealing the explanation, ask each reader to predict what will happen and explain their reasoning.</p>
        <a href="/shop#articles">Choose a free article <ArrowUpRight size={16} aria-hidden="true"/></a>
      </details>
      <details>
        <summary>Community members · Start a local investigation</summary>
        <p>Which places around your school stay coolest at midday? Compare shady and sunny spots at the same time over several days, then discuss what you observed with others.</p>
        <a href="/community">Visit community discussions <ArrowUpRight size={16} aria-hidden="true"/></a>
      </details>
    </section>
  </div>;
}
