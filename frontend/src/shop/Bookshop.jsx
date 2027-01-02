import CardDetails from '../components/CardDetails.jsx';
import React, { useEffect, useState } from 'react';
import { ArrowRight, ArrowUpRight, Atom, BookOpen, FileText, Globe2, Leaf, Microscope, Newspaper, Orbit, Rocket, Search } from 'lucide-react';
import { readings } from './readings.js';
import Pagination, { usePagination } from '../components/Pagination.jsx';
import { products, updated, money, dateLabel, statePlansUrl, planSummary } from './catalogue.js';
import './shop.css';

const sections = [['books', 'Books', BookOpen], ['magazines', 'Magazines', Newspaper], ['articles', 'Free articles', FileText]];
const symbols = [Orbit, Rocket, Atom, Leaf, Globe2, Microscope];
const sectionFromUrl = () => sections.find(([id]) => '#' + id === location.hash)?.[0] || 'books';

function Cover({ item }) {
  const [failed, setFailed] = useState(false);
  const Icon = symbols[item.index % symbols.length];
  return <div aria-hidden="true" className={'shop-cover tint-' + item.index % 6}>
    {item.cover && !failed ? <img src={item.cover} alt="" loading="lazy" referrerPolicy="no-referrer"
      onLoad={e => { if (e.currentTarget.naturalWidth < 20) setFailed(true); }} onError={() => setFailed(true)} /> :
      <div className="shop-jacket">
        <small>T N S F</small>
        <strong lang={item.language === 'Tamil' ? 'ta' : 'en'}>{item.title}</strong>
        <Icon size={52} strokeWidth={1.3} />
      </div>}
  </div>;
}

function Publication({ item }) {
  const frequency = item.frequency === 'bimonthly' ? 'Every two months' : item.frequency;
  const planOnly = !item.reference && item.plans?.length;
  return <article>
    <a href={item.link} className="shop-publication" aria-label={item.title + ' · View on TNSF'}>
      <Cover item={item} />
      <div className="shop-caption">
        <small>{item.language} · {item.subscription ? frequency || 'Magazine' : 'Print'}</small>
        <h3 lang={item.language === 'Tamil' ? 'ta' : 'en'}>{item.title}</h3>
        {(item.alias || item.audience) && <p>{item.alias || item.audience}</p>}
        {item.available === false && <p className="shop-stock">Currently unavailable</p>}
        <div className="shop-link-row">
          <strong>{planOnly ? planSummary(item.plans[0]) : money(item.reference)}</strong>
          <span>View on TNSF <ArrowUpRight size={16} aria-hidden="true" /></span>
        </div>
      </div>
    </a>
    {item.plans?.slice(planOnly ? 1 : 0).map(plan =>
      <a key={plan.heading + plan.months + plan.price} className="shop-plan" href={statePlansUrl}>
        Subscription · {planSummary(plan)} <ArrowUpRight size={15} aria-hidden="true" />
      </a>)}
  </article>;
}

export default function Bookshop({ articles }) {
  const [section, setSection] = useState(sectionFromUrl);
  const [read, setRead] = useState(() => new URLSearchParams(location.search).get('read'));
  const [query, setQuery] = useState('');
  const [language, setLanguage] = useState('');
  const [budget, setBudget] = useState('');
  const [sort, setSort] = useState('');
  const [reads, setReads] = useState(null);
  useEffect(() => {
    const title = document.title;
    document.title = 'Science Bookshop | TNSF Coimbatore';
    const sync = () => { setRead(new URLSearchParams(location.search).get('read')); setSection(sectionFromUrl()); setQuery(''); setLanguage(''); setSort(''); setBudget(''); };
    window.addEventListener('hashchange', sync);
    window.addEventListener('popstate', sync);
    return () => { document.title = title; window.removeEventListener('hashchange', sync); window.removeEventListener('popstate', sync); };
  }, []);
  useEffect(() => {
    if (read || section !== 'articles' || reads) return;
    const controller = new AbortController();
    fetch('/api/store/articles', { signal: controller.signal })
      .then(response => response.json())
      .then(data => setReads(Array.isArray(data.items) ? data.items : []))
      .catch(() => { if (!controller.signal.aborted) setReads([]); });
    return () => controller.abort();
  }, [section, reads, read]);

  const free = section === 'articles';
  const magazines = section === 'magazines';
  const matches = value => value.toLowerCase().includes(query.trim().toLowerCase());
  const list = products.filter(p => !!p.subscription === magazines && (!language || p.language === language) &&
    (!budget || (p.price != null && p.price <= Number(budget))) &&
    matches([p.title, p.alias, p.audience, p.sourceTitle].join(' ')));
  if (sort === 'price') list.sort((a, b) => (a.price ?? Infinity) - (b.price ?? Infinity));
  if (sort === 'title') list.sort((a, b) => a.title.localeCompare(b.title));
  const page = usePagination(list, 12, JSON.stringify([section, language, query, sort, budget]));
  const allStories = [...readings, ...(reads?.length ? reads : articles)].filter(a => a.slug);
  const stories = allStories.filter(a => matches([a.title, a.category, a.abstract].join(' ')));

  if (free && sort) {
    const compare = new Intl.Collator('en-IN', { numeric: true, sensitivity: 'base' }).compare;
    stories.sort((a, b) => {
      const title = compare(a.title, b.title);
      if (sort === 'category') return compare(a.category || 'Science', b.category || 'Science') || title;
      return sort === 'descending' ? -title : title;
    });
  }

  const reading = readings.find(item => item.slug === read);
  if (reading) return <section className="shop">
    <article className="shop-reading">
      <a href="/shop#articles">← Back to free articles</a>
      <div lang={reading.language}>
        <p>{reading.category}</p>
        <h1>{reading.title}</h1>
        <p><strong>{reading.abstract}</strong></p>
        {reading.paragraphs.map(paragraph => <p key={paragraph}>{paragraph}</p>)}
      </div>
      <a href="/shop#articles">More free articles →</a>
    </article>
  </section>;

  return <section className="shop" aria-labelledby="shop-title">
    <div className="shop-hero">
      <div>
        <p lang="ta">அறிவியல் புத்தகக் கடை</p>
        <h1 id="shop-title">Science Bookshop</h1>
        <p>Browse books and magazines on the official TNSF website or read free articles here.</p>
      </div>
    </div>
    <div className="shop-wrap">
      <div className="shop-bar">
        <nav aria-label="Bookshop sections">{sections.map(([id, label, Icon]) =>
          <a key={id} aria-current={section === id ? 'page' : undefined} href={'#' + id}><Icon size={18} />{label}</a>)}</nav>
      </div>
      <div className="shop-tools">
        <h2>{free ? 'Free articles' : magazines ? 'Magazines & subscriptions' : 'Printed books'}</h2>
        <label className="shop-search"><Search size={18} />
          <input type="search" value={query} aria-label={free ? 'Search articles' : 'Search titles'} onChange={e => setQuery(e.target.value)}
            placeholder={free ? 'Search articles' : magazines ? 'Search magazines' : 'Search books in Tamil or English'} />
        </label>
        {free ? <select aria-label="Sort articles" value={sort} onChange={e => setSort(e.target.value)}>
          <option value="">Featured</option>
          <option value="title">Title A–Z</option>
          <option value="descending">Title Z–A</option>
          <option value="category">Category A–Z</option>
        </select> : <>
          <select aria-label="Language" value={language} onChange={e => setLanguage(e.target.value)}>
            <option value="">Language</option><option>Tamil</option><option>English</option>
            {products.some(p => p.language === 'Unspecified') && <option>Unspecified</option>}
          </select>
          <select aria-label="Maximum price" value={budget} onChange={e => setBudget(e.target.value)}>
            <option value="">All prices</option>
            {(magazines ? [50, 100, 200, 500, 1000, 2000] : [50, 100, 150, 200, 300]).map(limit => <option value={limit} key={limit}>Up to {money(limit)}</option>)}
          </select>
          <select aria-label="Sort titles" value={sort} onChange={e => setSort(e.target.value)}>
            <option value="">{magazines ? 'Featured' : 'Newest first'}</option><option value="title">Title A–Z</option><option value="price">Lowest price</option>
          </select>
        </>}
      </div>
      {free ? <div className="shop-origin">
        <strong aria-live="polite" aria-atomic="true">
          {stories.length}{query.trim() && ` of ${allStories.length}`} {allStories.length === 1 ? 'article' : 'articles'}
        </strong>
      </div> : <div className="shop-origin">
        <strong aria-live="polite">{list.length} {magazines ? (list.length === 1 ? 'magazine' : 'magazines') : (list.length === 1 ? 'book' : 'books')}</strong>
        <span><a href={magazines ? statePlansUrl : 'https://tnsf.co.in/publications/'}>{magazines ? 'All subscription plans' : 'TNSF publications'} ↗</a> · Updated {dateLabel(updated)}</span>
      </div>}
      {free ? <div className="shop-reads">{stories.map(a => <article key={a.slug} lang={a.language || 'en'}>
        <small>{a.category || 'Science'} · {a.paragraphs || a.memberPublication || a.pdfUrl ? 'Free to read' : 'Summary'}</small>
        <h3><a href={a.paragraphs ? '/shop?read=' + a.slug + '#articles' : '/article/' + encodeURIComponent(a.slug) + '?from=shop'}>{a.title}</a></h3>
        <CardDetails text={a.abstract} tamil={a.language === 'ta'} /><ArrowRight size={20} />
      </article>)}</div> :
        <div className="shop-list">
          {page.pageItems.map(item => <Publication key={item.id} item={item} />)}
        </div>}
      {!free && <Pagination {...page} label="Bookshop pages" />}
      {(free ? !stories.length : !list.length) && <p role="status">
        No results. <button className="shop-plain" onClick={() => { setQuery(''); setLanguage(''); setBudget(''); }}>Clear filters</button>
      </p>}
      {!free && <p className="shop-info">Prices and availability come from tnsf.co.in. Some covers are illustrations.</p>}
    </div>
  </section>;
}
