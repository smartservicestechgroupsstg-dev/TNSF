import React, { useEffect, useState } from 'react';
import {
  ArrowDown, ArrowRight, ArrowUpRight, CalendarDays, Check, Clock,
  Image as ImageIcon, Landmark, Languages, MapPin, MonitorPlay, Phone,
} from 'lucide-react';
import { ACADEMY_NAME } from '../academy.js';
import { contacts, copy, directions, poster, report, sundayEnd } from './data/academy.js';
import './academy.css';

function Call({ number = contacts[0], label, className }) {
  return (
    <a className={className} href={`tel:+91${number}`}>
      <Phone size={16} aria-hidden="true" /> {label} {number}
    </a>
  );
}

function AcademyProfile({ profile, t }) {
  const { description, tagline, location, phone, email, websiteUrl, imageUrl } = profile;
  const lists = [[t.exams, profile.exams], [t.highlights, profile.highlights]];
  return (
    <section className="ak-profile">
      <h2>{t.about}</h2>
      {/^https?:\/\//i.test(imageUrl) && <img src={imageUrl} alt="" loading="lazy" />}
      {tagline && <strong>{tagline}</strong>}
      <p>{description}</p>
      {lists.map(([heading, value]) => value && (
        <div key={heading}>
          <h3>{heading}</h3>
          <ul>{value.split(/\r?\n/).filter(line => line.trim()).map((line, i) => <li key={i}>{line}</li>)}</ul>
        </div>
      ))}
      <div className="ak-links">
        {location && <span>{location}</span>}
        {phone && <span>{phone}</span>}
        {email && <a href={`mailto:${email}`}>{email}</a>}
        {/^https?:\/\//i.test(websiteUrl) && <a href={websiteUrl} target="_blank" rel="noopener noreferrer">{t.website} <ArrowUpRight size={16} /></a>}
      </div>
    </section>
  );
}

export default function AcademyPage({ profile, onOpportunities }) {
  const [lang, setLang] = useState('en');
  const t = copy[lang];
  const [ended, setEnded] = useState(() => Date.now() >= sundayEnd);

  useEffect(() => {
    const previous = document.title;
    document.title = `${ACADEMY_NAME} | TNPSC Coaching | TNSF Coimbatore`;
    // Keep the notice current for someone who leaves the page open.
    const remaining = sundayEnd - Date.now();
    const timer = remaining > 0 && remaining < 2147483647
      ? window.setTimeout(() => setEnded(true), remaining)
      : undefined;
    return () => {
      window.clearTimeout(timer);
      document.title = previous;
    };
  }, []);

  return (
    <div className="ak-page" lang={lang}>
      <section className="ak-hero">
        <div className="ak-intro">
          <div className="ak-tools">
            <span>{t.subject}</span>
            <button type="button" lang={lang === 'en' ? 'ta' : 'en'} onClick={() => setLang(lang === 'en' ? 'ta' : 'en')}>
              <Languages size={16} aria-hidden="true" /> {lang === 'en' ? 'தமிழ்' : 'English'}
            </button>
          </div>
          <h1>{t.name} <em>{t.suffix}</em></h1>
          <p>{ended ? t.after : t.intro}</p>
          <div className="ak-actions">
            <a className="btn primary" href="#class-schedule">{t.view} <ArrowDown size={17} aria-hidden="true" /></a>
            <Call className="btn ghost" label={t.call} />
          </div>
        </div>
      </section>

      <div className="ak-content">
        <section id="class-schedule" tabIndex={-1} aria-labelledby="ak-schedule">
          <div className="ak-heading">
            <h2 id="ak-schedule">{t.schedule}</h2>
            <a href={poster} target="_blank" rel="noopener noreferrer">
              <ImageIcon size={17} aria-hidden="true" /> {t.poster} <ArrowUpRight size={16} aria-hidden="true" />
            </a>
          </div>
          <div className="ak-classes">
            <article>
              <h3><Landmark aria-hidden="true" /> {t.campus} <span>{t.free}</span></h3>
              <p className="ak-time">{t.campusHours}</p>
              <p><CalendarDays size={17} aria-hidden="true" />{t.sundays} · {t.dates}</p>
              <p><MapPin size={17} aria-hidden="true" />{t.venue}</p>
              {ended
                ? <strong className="ak-closed">{t.ended}</strong>
                : <a href={directions} target="_blank" rel="noopener noreferrer">{t.directions} <ArrowUpRight size={16} aria-hidden="true" /></a>}
            </article>
            <article>
              <h3><MonitorPlay aria-hidden="true" /> {t.online}</h3>
              <p className="ak-time">{t.onlineHours}</p>
              <p><CalendarDays size={17} aria-hidden="true" />{t.daily}</p>
              <p>{t.access}</p>
              <Call label={t.call} />
            </article>
          </div>
          <small><Clock size={14} aria-hidden="true" /> {t.timezone}</small>
        </section>

        <section className="ak-programme">
          <a href={poster} target="_blank" rel="noopener noreferrer">
            <img src={poster} width="1075" height="976" alt={t.posterAlt} loading="lazy" />
          </a>
          <div>
            <h2>{t.features}</h2>
            <p>{t.partnership}</p>
            <ul>
              {t.items.map(item => <li key={item}><Check size={18} aria-hidden="true" />{item}</li>)}
            </ul>
            <a href={report} target="_blank" rel="noopener noreferrer">{t.source} <ArrowUpRight size={16} aria-hidden="true" /></a>
          </div>
        </section>

        <section className="ak-contact">
          <div>
            <h2>{t.contact}</h2>
            <p>{t.enquire}</p>
            <Call className="ak-main-number" />
          </div>
          <div>
            <p>{t.more}</p>
            <div className="ak-links">
              {contacts.slice(1).map(number => <Call key={number} number={number} />)}
            </div>
          </div>
        </section>

        {profile && <AcademyProfile profile={profile} t={t} />}
        <div className="ak-links ak-resources">
          <a href={`https://www.tnpsc.gov.in/${lang === 'ta' ? 'tamil' : 'english'}/syllabus.html`} target="_blank" rel="noopener noreferrer">
            {t.syllabus} <ArrowUpRight size={16} aria-hidden="true" />
          </a>
          <button type="button" onClick={onOpportunities}>{t.jobs} <ArrowRight size={16} aria-hidden="true" /></button>
        </div>
      </div>
    </div>
  );
}
