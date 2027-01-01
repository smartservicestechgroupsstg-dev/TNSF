import React, { useEffect, useState } from 'react';
import { ArrowRight, Atom, BookOpen, Check, FileText, Globe2, Leaf, Microscope, Newspaper, Orbit, Plus, Rocket, Search, ShoppingBag } from 'lucide-react';
import { readings } from './readings.js';
import { displayPlan } from './pricing.js';
import UpiOptions from './UpiOptions.jsx';
import Cart from './Cart.jsx';
import { products, money, term, maxQty, preview } from './catalogue.js';
import { storeRequest } from './api.js';
import './shop.css';

const storage = 'tnsf_print_cart_v1';
const sections = [['books', 'Books', BookOpen], ['magazines', 'Magazines', Newspaper], ['articles', 'Free articles', FileText]];
const symbols = [Orbit, Rocket, Atom, Leaf, Globe2, Microscope];
const sectionFromUrl = () => sections.find(([id]) => '#' + id === location.hash)?.[0] || 'books';

function savedCart() {
  try {
    const saved = JSON.parse(localStorage.getItem(storage));
    return Object.fromEntries(products.filter(p => Number.isInteger(saved?.[p.id]) && saved[p.id] > 0 &&
      saved[p.id] <= maxQty(p)).map(p => [p.id, saved[p.id]]));
  } catch { return {}; }
}

function Cover({ item }) {
  const [failed, setFailed] = useState(false);
  const Icon = symbols[item.index % symbols.length];
  return <div aria-hidden="true" className={'shop-cover tint-' + item.index % 6}>
    {item.cover && !failed ? <img src={item.cover} alt="" loading="lazy" referrerPolicy="no-referrer"
      onLoad={e => { if (e.currentTarget.naturalWidth < 20) setFailed(true); }} onError={() => setFailed(true)} /> :
      <div className="shop-jacket">
        <small>T N S F</small>
        <strong lang={item.alias ? 'ta' : 'en'}>{item.title}</strong>
        <Icon size={52} strokeWidth={1.3} />
      </div>}
  </div>;
}

export default function Bookshop({ token, user, signIn, articles }) {
  const [section, setSection] = useState(sectionFromUrl);
  const [read, setRead] = useState(() => new URLSearchParams(location.search).get('read'));
  const [query, setQuery] = useState('');
  const [language, setLanguage] = useState('');
  const [budget, setBudget] = useState('');
  const [preference, setPreference] = useState('all');
  const [sort, setSort] = useState('');
  const [cart, setCart] = useState(savedCart);
  const [panel, setPanel] = useState('');
  const [config, setConfig] = useState(preview);
  const [reads, setReads] = useState(null);
  const [unavailable, setUnavailable] = useState(false);
  const [announcement, setAnnouncement] = useState('');
  const [saveError, setSaveError] = useState(false);
  useEffect(() => {
    const title = document.title;
    document.title = 'Science Bookshop | TNSF Coimbatore';
    const sync = () => { setRead(new URLSearchParams(location.search).get('read')); setSection(sectionFromUrl()); setQuery(''); setLanguage(''); setSort(''); setBudget(''); };
    window.addEventListener('hashchange', sync);
    window.addEventListener('popstate', sync);
    storeRequest('catalogue').then(setConfig).catch(() => setUnavailable(true));
    return () => { document.title = title; window.removeEventListener('hashchange', sync); window.removeEventListener('popstate', sync); };
  }, []);
  useEffect(() => {
    if (!read && section === 'articles' && !reads) storeRequest('articles').then(d => setReads(d.items)).catch(() => setReads([]));
  }, [section, reads, read]);
  useEffect(() => {
    try { localStorage.setItem(storage, JSON.stringify(cart)); }
    catch { setSaveError(true); }
  }, [cart]);

  const free = section === 'articles';
  const magazines = section === 'magazines';
  const enabled = config.mode === 'live' || (config.mode === 'test' && ['admin', 'super_admin'].includes(user?.role));
  const catalogue = products.map((product, index) => ({
    ...product, index, ...displayPlan(product, config), qty: cart[product.id] || 0,
  }));
  const lines = catalogue.filter(p => p.qty);
  const count = lines.reduce((sum, p) => sum + p.qty, 0);
  const matches = value => value.toLowerCase().includes(query.trim().toLowerCase());
  const list = catalogue.filter(p => !!p.subscription === magazines && (!language || p.language === language) &&
    (!budget || (p.price != null && p.price <= Number(budget))) &&
    matches([p.title, p.alias, p.audience].join(' ')));
  if (sort === 'price') list.sort((a, b) => (a.price ?? Infinity) - (b.price ?? Infinity));
  if (sort === 'title') list.sort((a, b) => a.title.localeCompare(b.title));
  const stories = [...readings, ...(reads?.length ? reads : articles)].filter(a => a.slug && matches([a.title, a.category, a.abstract].join(' ')));

  function change(item, difference) {
    const next = Math.min(maxQty(item), Math.max(0, item.qty + difference));
    setCart(previous => ({ ...previous, [item.id]: next }));
    setAnnouncement(next ? item.title + ' added to cart. Quantity ' + next : item.title + ' removed.');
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
        <p>Explore printed books, magazine subscriptions and free articles from TNSF.</p>
      </div>
    </div>
    <div className="shop-wrap">
      <div className="shop-bar">
        <nav aria-label="Bookshop sections">{sections.map(([id, label, Icon]) =>
          <a key={id} aria-current={section === id ? 'page' : undefined} href={'#' + id}><Icon size={18} />{label}</a>)}</nav>
        <div className="shop-controls">
          {user && config.revision > 0 && <button className="shop-plain" onClick={() => setPanel('orders')}>My orders</button>}
          <button className="shop-primary" onClick={() => setPanel('cart')}><ShoppingBag size={18} /> Cart <span>{count}</span></button>
        </div>
      </div>
      <div className="shop-tools">
        <h2>{free ? 'Free articles' : magazines ? 'Print subscriptions' : 'Printed books'}</h2>
        <label className="shop-search"><Search size={18} />
          <input type="search" value={query} aria-label="Search titles" onChange={e => setQuery(e.target.value)}
            placeholder={free ? 'Search articles' : magazines ? 'Search magazines' : 'Search books in Tamil or English'} />
        </label>
        {!free && <>
          <select aria-label="Language" value={language} onChange={e => setLanguage(e.target.value)}>
            <option value="">Language</option><option>Tamil</option><option>English</option>
          </select>
          <select aria-label="Maximum price" value={budget} onChange={e => setBudget(e.target.value)}>
            <option value="">All prices</option>
            {[50, 100, 150, 200].map(limit => <option value={limit} key={limit}>Up to {money(limit)}</option>)}
          </select>
          <select aria-label="Sort titles" value={sort} onChange={e => setSort(e.target.value)}>
            <option value="">Featured</option><option value="title">Title A–Z</option><option value="price">Lowest price</option>
          </select>
        </>}
      </div>
      {!free && <div className="shop-extras">
        <div className="shop-info">
          {!enabled && <><b>Preview</b> {unavailable ? 'Ordering is temporarily unavailable.' : 'Checkout is closed.'} </>}
          {config.mode === 'test' && enabled && <b>Test payments only. </b>}
          {config.mode === 'preview' && 'Suggested prices exclude delivery and need TNSF approval. '}
          {magazines && 'One payment per term. No automatic renewal.'}
        </div>
        <UpiOptions preference={preference} choose={setPreference} preview={!enabled} compact />
      </div>}
      {saveError && <p role="alert">This browser cannot save your cart between visits.</p>}
      <div className="shop-sr" role="status">{announcement}</div>
      {free ? <div className="shop-reads">{stories.map(a => <article key={a.slug} lang={a.language || 'en'}>
        <small>{a.category || 'Science'} · {a.paragraphs || a.memberPublication || a.pdfUrl ? 'Free to read' : 'Summary'}</small>
        <h3><a href={a.paragraphs ? '/shop?read=' + a.slug + '#articles' : '/article/' + encodeURIComponent(a.slug) + '?from=shop'}>{a.title}</a></h3>
        <p>{a.abstract}</p><ArrowRight size={20} />
      </article>)}</div> :
        <div className="shop-list">{list.map(item => <article key={item.id}>
          <Cover item={item} />
          <div className="shop-caption">
            <small>{item.language} · {magazines ? term(item.months) : 'Print'}</small>
            <h3 lang={item.alias ? 'ta' : 'en'}>{item.title}</h3>
            <p>{item.alias || item.audience}</p>
            <div className="shop-buy">
              <div>{item.price ? <>
                <b>{money(item.price)}</b>
                {item.suggested && <small>Suggested{item.subscription && ' per year'}</small>}
              </> : <small>Unavailable</small>}</div>
              {(item.price || item.qty > 0) && <button type="button" aria-label={(item.qty ? 'View cart for ' : 'Add to cart ') + item.title}
                onClick={() => item.qty ? setPanel('cart') : change(item, 1)}>
                {item.qty ? <><Check size={16} /> In cart ({item.qty})</> : <><Plus size={16} />{magazines && item.approved && enabled ? 'Subscribe' : 'Add to cart'}</>}
              </button>}
            </div>
          </div>
        </article>)}</div>}
      {(free ? !stories.length : !list.length) && <p role="status">
        No results. <button className="shop-plain" onClick={() => { setQuery(''); setLanguage(''); setBudget(''); }}>Clear filters</button>
      </p>}
      {!free && <p className="shop-info">Some covers are illustrations. {!magazines && <a href="https://tnsf.co.in/publications/" target="_blank" rel="noopener noreferrer">State catalogue</a>} {count > 0 && <button className="shop-plain" onClick={() => setPanel('cart')}>View cart ({count})</button>}</p>}
    </div>
    {panel && <Cart initial={panel} close={() => setPanel('')} lines={lines} change={change} clear={() => setCart({})}
      preference={preference} choose={setPreference}
      token={token} user={user} signIn={signIn} config={config} enabled={enabled} />}
  </section>;
}
