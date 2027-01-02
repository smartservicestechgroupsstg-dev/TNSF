import { sessionTiming } from '../sessionTime.js';
import CardDetails from '../components/CardDetails.jsx';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  AlertTriangle,
  ArrowUpRight,
  Bell,
  BookOpen,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  Clock,
  Compass,
  Download,
  ExternalLink,
  FileText,
  Flag,
  GraduationCap,
  Heart,
  LogIn,
  LogOut,
  Mail,
  MapPin,
  Megaphone,
  Menu,
  MessageSquare,
  Microscope,
  Newspaper,
  Phone,
  Search,
  Share2,
  Sparkles,
  Trophy,
  Tv,
  Upload,
  UserCheck,
  Users,
  Video,
  X,
} from 'lucide-react';
import './style.css';
import { useSiteLanguage, LanguageButton } from './HomeLanguage.jsx';
import ForumStory from './ForumStory.jsx';
import { ACADEMY_PATH, isAnuAcademy } from '../academy.js';
import Bookshop from '../shop/Bookshop.jsx';
import AcademyPage from './AcademyPage.jsx';
import JournalSubmission from './JournalSubmission.jsx';
import Pagination, { usePagination } from '../components/Pagination.jsx';
import {
  ACTIVITIES,
  MAGAZINES,
  OFFICIAL_TNSF,
  ROLE_CAPABILITIES,
  SCIENCE_QUIZ_QUESTIONS,
  SUBCOMMITTEES,
} from './data/tnsfReference.js';

const API = (import.meta.env.VITE_API_BASE || '/api').replace(/\/$/, '');
const ASSET_BASE = API.replace(/\/api$/, '');
const ARTICLE_PATH = /^\/article\/([^/]+)\/?$/;

const VIEW_PATHS = {
  all: '/',
  programs: '/programs',
  projects: '/projects',
  science: '/science',
  opportunities: '/jobs-exams',
  academy: ACADEMY_PATH,
  shop: '/shop',
  press: '/press-releases',
  journals: '/journals',
  community: '/community',
  live: '/live',
  learn: '/learn',
  videos: '/videos',
  contests: '/contests',
};
const PATH_TO_VIEW = Object.fromEntries(
  Object.entries(VIEW_PATHS).map(([view, path]) => [path, view]),
);

function getNormalizedPath() {
  const path = window.location.pathname.replace(/\/+$/, '');
  return path || '/';
}

function getViewFromUrl() {
  return PATH_TO_VIEW[getNormalizedPath().toLowerCase()] || 'all';
}

function assetUrl(url) {
  if (!url) return '';
  return String(url).startsWith('/uploads/') ? ASSET_BASE + url : url;
}

async function copyTextToClipboard(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch { /* fall through to the legacy copy path */ }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.top = '-1000px';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    area.setSelectionRange(0, text.length);
    const copied = document.execCommand('copy');
    document.body.removeChild(area);
    return copied;
  } catch {
    return false;
  }
}

function isYouTubeUrl(value) {
  const raw = String(value || '').trim();
  if (!raw || raw.length > 500) return false;
  let url;
  try {
    url = new URL(raw);
  } catch {
    return false;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return false;
  if (url.username || url.password) return false;
  const idPattern = /^[A-Za-z0-9_-]{11}$/;
  const host = url.hostname.toLowerCase().replace(/^www\./, '');
  if (host === 'youtu.be') {
    return idPattern.test(url.pathname.split('/').filter(Boolean)[0] || '');
  }
  if (!['youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtube-nocookie.com'].includes(host)) return false;
  if (url.pathname === '/watch') return idPattern.test(url.searchParams.get('v') || '');
  return /^\/(?:shorts|live|embed)\/[A-Za-z0-9_-]{11}\/?$/.test(url.pathname);
}

function TickerEntry({ t, item, clone = false }) {
  const content = (
    <>
      <span className="ticker-dot" aria-hidden="true" />
      <strong>{t(item.category || 'News')}:</strong> {t(item.text)}
    </>
  );
  if (!item.linkUrl || clone) return <span className="ticker-item">{content}</span>;
  const external = /^https?:\/\//i.test(item.linkUrl);
  return (
    <a className="ticker-item" href={item.linkUrl} {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
      {content}
    </a>
  );
}

function getArticleSlugFromUrl() {
  const match = ARTICLE_PATH.exec(window.location.pathname);
  if (!match) return null;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
}

function formatDate(d, locale) {
  if (!d) return 'Date not listed';
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return 'Date not listed';
  return dt.toLocaleDateString(locale, { year: 'numeric', month: 'short', day: 'numeric' });
}

function formatDateRange(start, end) {
  const a = start ? formatDate(start) : '';
  const b = end ? formatDate(end) : '';
  if (a && b) return `${a} – ${b}`;
  return a || b || 'Dates to be announced';
}

function LoadingNotice({ label = 'Loading…' }) {
  return (
    <p className="muted loading-msg" role="status">
      <span className="loading-spinner" aria-hidden="true" /> {label}
    </p>
  );
}

function MemberCard({ member: m, t, tamil }) {
  const phoneHref = m.phone ? `tel:${String(m.phone).replace(/[^\d+]/g, '')}` : '';
  return (
    <article className="card member-card">
      {m.photoUrl ? (
        <img className="member-photo" src={assetUrl(m.photoUrl)} alt={t(m.name)} loading="lazy" />
      ) : (
        <span className="member-avatar" aria-hidden="true">{String(m.name || 'T').slice(0, 1).toUpperCase()}</span>
      )}
      <h3>{t(m.name)}</h3>
      {m.designation && <p className="member-role">{t(m.designation)}</p>}
      <span className="tag"><MapPin size={11} /> {t(m.district || 'Tamil Nadu')}</span>
      {m.phone && (
        <a className="member-phone" href={phoneHref}><Phone size={13} /> {m.phone}</a>
      )}
      <CardDetails text={t(m.bio)} tamil={tamil} />
      {(m.profileUrl || m.email) && (
        <div className="card-foot">
          <span>{t(m.email || 'TNSF Member')}</span>
          {m.profileUrl && (
            <a href={m.profileUrl} target="_blank" rel="noopener noreferrer">{t("Profile")} <ExternalLink size={12} /></a>
          )}
        </div>
      )}
    </article>
  );
}

function MemberGroup({ title, items, t, tamil }) {
  const pager = usePagination(items, 8, `${title}|${items.length}`);
  return (
    <div className="member-group">
      <h3 className="member-group-title">{t(title)}</h3>
      <div className="grid-4">
        {pager.pageItems.map((m) => <MemberCard tamil={tamil} t={t} key={m._id} member={m} />)}
      </div>
      <Pagination t={t} {...pager} label={t(title)} />
    </div>
  );
}

function RankingBoard({ t, id, title, legend, rows, meta, pageSize = 5 }) {
  const pager = usePagination(rows, pageSize, id);
  if (!rows.length) return null;
  return (
    <div className="ranking-board" id={id}>
      <div className="ranking-head">
        <div>
          <p className="eyebrow">{t('Top ranking')}</p>
          <h3>{t(title)}</h3>
        </div>
        <span className="ranking-legend">{t(legend)}</span>
      </div>
      <ol className="ranking-list">
        {pager.pageItems.map((item, idx) => {
          const rank = pager.startIndex + idx;
          const likes = item.likesCount || 0;
          const shares = item.sharesCount || 0;
          const score = likes + shares;
          return (
            <li className={`ranking-row${rank <= 3 ? ` rank-${rank}` : ''}`} key={item._id}>
              <span className="ranking-pos" aria-label={`Rank ${rank}`}>{rank}</span>
              <div className="ranking-info">
                <strong>{item.title}</strong>
                <span className="ranking-meta">{meta(item)}</span>
              </div>
              <div className="ranking-stats">
                <span className="ranking-stat" title="Likes"><Heart size={13} /> {likes} <span className="ranking-stat-label">{t(likes === 1 ? 'like' : 'likes')}</span></span>
                <span className="ranking-stat" title="Shares"><Share2 size={13} /> {shares} <span className="ranking-stat-label">{t(shares === 1 ? 'share' : 'shares')}</span></span>
                <span className="ranking-score" title="Total likes + shares">{score} {t(score === 1 ? 'pt' : 'pts')}</span>
              </div>
            </li>
          );
        })}
      </ol>
      <Pagination t={t} {...pager} label={t(title)} />
    </div>
  );
}

function IssueReader({ issue, t, tamil }) {
  const dialog = useRef(null);
  const titleId = React.useId();
  const title = t(issue.title);
  const pdf = assetUrl(issue.pdfUrl?.trim());
  const hasPdf = /^(https?:\/\/|\/(?!\/))/i.test(pdf);
  const read = t('Read');

  if (hasPdf) {
    return (
      <a className="chip-btn" href={pdf} target="_blank" rel="noopener noreferrer"
        aria-label={`${read} – ${title} (PDF)`}>
        {read} <ExternalLink size={13} aria-hidden="true" />
      </a>
    );
  }

  const details = tamil ? 'இதழ் விவரங்கள்' : 'Issue details';
  return (
    <>
      <button type="button" className="chip-btn" aria-haspopup="dialog"
        aria-label={`${read} – ${details} – ${title}`} onClick={() => dialog.current.showModal()}>
        {read} <BookOpen size={13} aria-hidden="true" />
      </button>
      <dialog ref={dialog} className="modal-card" aria-labelledby={titleId}>
        <span className="tag">{details}</span>
        <h2 id={titleId}>{title}</h2>
        <p>{t('Year:')} {issue.year} · {t(issue.magazine || 'TNSF')} {t('· Vol')} {issue.volume}{t(', Issue')} {issue.issueNumber}</p>
        {issue.description && <p>{t(issue.description)}</p>}
        <p className="muted">{tamil ? 'இந்த இதழின் முழு PDF இன்னும் கிடைக்கவில்லை.' : 'The full PDF for this issue is not available yet.'}</p>
        <form method="dialog" style={{ marginTop: 16 }}>
          <button className="chip-btn" type="submit">{t('Close')}</button>
        </form>
      </dialog>
    </>
  );
}

function App() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeView, setActiveView] = useState(getViewFromUrl);
  const [token, setToken] = useState(localStorage.getItem('tnsf_member_token') || '');
  const [currentUser, setCurrentUser] = useState(null);
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState('login'); // 'login' | 'register' | 'forgot' | 'reset'
  const [authForm, setAuthForm] = useState({
    name: '',
    email: '',
    password: '',
    role: 'student',
    institution: '',
    district: 'Coimbatore',
    qualifications: '',
    bio: '',
    resetToken: '',
    newPassword: '',
  });
  const [authStatus, setAuthStatus] = useState({ error: '', info: '', previewToken: '' });
  const [initialLoading, setInitialLoading] = useState(true);
  const headerRef = useRef(null);

  // Core data states
  const [articles, setArticles] = useState([]);
  const [issues, setIssues] = useState([]);
  const [articleQuery, setArticleQuery] = useState('');
  const [selectedArticleSlug, setSelectedArticleSlug] = useState(getArticleSlugFromUrl);
  const [dataError, setDataError] = useState('');
  const fromShop = new URLSearchParams(window.location.search).get('from') === 'shop';
  const showLanguage = selectedArticleSlug ? !fromShop : activeView !== 'shop';
  const { t, tamil, chooseLanguage } = useSiteLanguage(showLanguage);
  const [detailStatus, setDetailStatus] = useState('Loading article…');
  const [articleDetail, setArticleDetail] = useState(null);

  const [scienceFeed, setScienceFeed] = useState([]);
  const [scienceStats, setScienceStats] = useState({ totalFeedItems: 0, publishedArticles: 0, indexedJournals: 0, disciplineCounts: {} });
  const [scienceSources, setScienceSources] = useState([]);
  const [scienceFeedStatus, setScienceFeedStatus] = useState(null);
  const [feedCategory, setFeedCategory] = useState('All');
  const [feedQuery, setFeedQuery] = useState('');

  const [opportunities, setOpportunities] = useState([]);
  const [opportunityFeed, setOpportunityFeed] = useState({ configured: false, ok: false, stale: false });
  const [oppType, setOppType] = useState('All');
  const [oppQuery, setOppQuery] = useState('');

  const [journals, setJournals] = useState([]);
  const [journalScope, setJournalScope] = useState('All');
  const [journalQuery, setJournalQuery] = useState('');

  const [sessions, setLiveSessions] = useState([]);
  const [now, setNow] = useState(Date.now);
  const liveSessions = useMemo(() => sessions.map(sessionTiming).filter(s => s.expires > now), [sessions, now]);
  useEffect(() => {
    const refresh = () => setNow(Date.now());
    const next = Math.min(...liveSessions.map(s => s.expires));
    if (!Number.isFinite(next)) return;
    const timer = setTimeout(refresh, Math.min(2147483647, Math.max(1, next - Date.now())));
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('pageshow', refresh);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('pageshow', refresh);
    };
  }, [liveSessions]);
  const [regForm, setRegForm] = useState({ sessionId: '' });
  const [regMessage, setRegMessage] = useState('');

  const [videos, setVideos] = useState([]);
  const [videoCategory, setVideoCategory] = useState('All');
  const [videoUpload, setVideoUpload] = useState({ title: '', description: '', category: 'Physics', videoUrl: '', contestId: '' });
  const [videoFeedback, setVideoFeedback] = useState('');

  const [contests, setContests] = useState([]);

  const [posts, setPosts] = useState([]);
  const [postTopic, setPostTopic] = useState('All');
  const [newPost, setNewPost] = useState({ title: '', body: '', topic: 'General Science' });
  const [postFeedback, setPostFeedback] = useState('');
  const [commentDrafts, setCommentDrafts] = useState({});
  const [commentsModalPostId, setCommentsModalPostId] = useState(null);
  const [commentsSort, setCommentsSort] = useState('newest');
  const [shareFeedback, setShareFeedback] = useState({});
  const [likePending, setLikePending] = useState({});
  const highlightedPostRef = useRef('');

  const [notifications, setNotifications] = useState([]);
  const [showNotifs, setShowNotifs] = useState(false);

  // Admin-managed public content: programs, projects, press, homepage, academy & ticker
  const [programs, setPrograms] = useState([]);
  const [projects, setProjects] = useState([]);
  const [pressReleases, setPressReleases] = useState([]);
  const [pressFeed, setPressFeed] = useState({ configured: false, ok: false, stale: false, errorCount: 0, lastSuccessAt: null });
  const [timeline, setTimeline] = useState([]);
  const [members, setMembers] = useState([]);
  const [academyProfiles, setAcademyProfiles] = useState([]);
  const [headlines, setHeadlines] = useState([]);
  const [programQuery, setProgramQuery] = useState('');
  const [programCategory, setProgramCategory] = useState('All');
  const [projectQuery, setProjectQuery] = useState('');
  const [projectCategory, setProjectCategory] = useState('All');
  const [pressCategory, setPressCategory] = useState('All');
  const [pressQuery, setPressQuery] = useState('');
  const [selectedPressSlug, setSelectedPressSlug] = useState(null);

  // Interactive Quiz state (Education through Entertainment)
  const [quizAnswers, setQuizAnswers] = useState({});

  async function safeJson(res) {
    const txt = await res.text();
    if (!txt) return {};
    try {
      return JSON.parse(txt);
    } catch {
      return {};
    }
  }

  async function loadSessionUser(tok = token) {
    if (!tok) {
      setCurrentUser(null);
      return;
    }
    try {
      const res = await fetch(`${API}/auth/me`, { headers: { Authorization: `Bearer ${tok}` } });
      if (!res.ok) throw new Error('Session expired');
      const data = await safeJson(res);
      setCurrentUser(data.user || null);
    } catch {
      localStorage.removeItem('tnsf_member_token');
      setToken('');
      setCurrentUser(null);
    }
  }

  async function loadAllData(qArt = '') {
    try {
      const [artRes, issRes, sciRes, oppRes, jouRes, liveRes, vidRes, conRes, postRes, notifRes,
        progRes, projRes, pressRes, homeRes, academyRes, headRes] = await Promise.all([
        fetch(`${API}/articles?limit=50&q=${encodeURIComponent(qArt)}`),
        fetch(`${API}/issues`),
        fetch(`${API}/science-feed`),
        fetch(`${API}/opportunities`),
        fetch(`${API}/journals`),
        fetch(`${API}/live-sessions`),
        fetch(`${API}/videos`),
        fetch(`${API}/contests`),
        fetch(`${API}/community/posts`, token ? { headers: { Authorization: `Bearer ${token}` } } : undefined),
        fetch(`${API}/notifications`),
        fetch(`${API}/programs`),
        fetch(`${API}/projects`),
        fetch(`${API}/press-releases`),
        fetch(`${API}/homepage`),
        fetch(`${API}/academy-profiles`),
        fetch(`${API}/headlines`),
      ]);
      setDataError([artRes, issRes, sciRes, oppRes, jouRes, liveRes, vidRes, conRes, postRes, notifRes,
        progRes, projRes, pressRes, homeRes, academyRes, headRes].every(r => r.ok) ? '' : 'Some sections could not be loaded.');
      if (artRes.ok) {
        const d = await safeJson(artRes);
        setArticles(Array.isArray(d.items) ? d.items : []);
      }
      if (issRes.ok) {
        const d = await safeJson(issRes);
        setIssues(Array.isArray(d.items) ? d.items : []);
      }
      if (sciRes.ok) {
        const d = await safeJson(sciRes);
        setScienceFeed(Array.isArray(d.items) ? d.items : []);
        if (d.stats) setScienceStats(d.stats);
        setScienceSources(Array.isArray(d.liveFeedSources) ? d.liveFeedSources : []);
        setScienceFeedStatus(d.feedStatus || null);
      }
      if (oppRes.ok) {
        const d = await safeJson(oppRes);
        setOpportunities(Array.isArray(d.items) ? d.items : []);
        if (d.feed) setOpportunityFeed(d.feed);
      }
      if (jouRes.ok) {
        const d = await safeJson(jouRes);
        setJournals(Array.isArray(d.items) ? d.items : []);
      }
      if (liveRes.ok) {
        const d = await safeJson(liveRes);
        setNow(Date.now());
        setLiveSessions(Array.isArray(d.items) ? d.items : []);
      }
      if (vidRes.ok) {
        const d = await safeJson(vidRes);
        setVideos(Array.isArray(d.items) ? d.items : []);
      }
      if (conRes.ok) {
        const d = await safeJson(conRes);
        setContests(Array.isArray(d.contests) ? d.contests : []);
      }
      if (postRes.ok) {
        const d = await safeJson(postRes);
        setPosts(Array.isArray(d.items) ? d.items : []);
      }
      if (notifRes.ok) {
        const d = await safeJson(notifRes);
        setNotifications(Array.isArray(d.items) ? d.items : []);
      }
      if (progRes.ok) {
        const d = await safeJson(progRes);
        setPrograms(Array.isArray(d.items) ? d.items : []);
      }
      if (projRes.ok) {
        const d = await safeJson(projRes);
        setProjects(Array.isArray(d.items) ? d.items : []);
      }
      if (pressRes.ok) {
        const d = await safeJson(pressRes);
        setPressReleases(Array.isArray(d.items) ? d.items : []);
        if (d.feed) setPressFeed(d.feed);
      }
      if (homeRes.ok) {
        const d = await safeJson(homeRes);
        setTimeline(Array.isArray(d.timeline) ? d.timeline : []);
        setMembers(Array.isArray(d.members) ? d.members : []);
      }
      if (academyRes.ok) {
        const d = await safeJson(academyRes);
        setAcademyProfiles(Array.isArray(d.items) ? d.items : []);
      }
      if (headRes.ok) {
        const d = await safeJson(headRes);
        setHeadlines(Array.isArray(d.items) ? d.items : []);
      }
    } catch {
      setDataError('Could not reach the server. Check your connection and try again.');
    } finally {
      setInitialLoading(false);
    }
  }

  async function refreshLiveData() {
    try {
      const [sciRes, oppRes, jouRes, pressRes, headRes] = await Promise.all([
        fetch(`${API}/science-feed`),
        fetch(`${API}/opportunities`),
        fetch(`${API}/journals`),
        fetch(`${API}/press-releases`),
        fetch(`${API}/headlines`),
      ]);
      if (sciRes.ok) {
        const d = await safeJson(sciRes);
        setScienceFeed(Array.isArray(d.items) ? d.items : []);
        if (d.stats) setScienceStats(d.stats);
        setScienceSources(Array.isArray(d.liveFeedSources) ? d.liveFeedSources : []);
        setScienceFeedStatus(d.feedStatus || null);
      }
      if (oppRes.ok) {
        const d = await safeJson(oppRes);
        setOpportunities(Array.isArray(d.items) ? d.items : []);
        if (d.feed) setOpportunityFeed(d.feed);
      }
      if (jouRes.ok) {
        const d = await safeJson(jouRes);
        setJournals(Array.isArray(d.items) ? d.items : []);
      }
      if (pressRes.ok) {
        const d = await safeJson(pressRes);
        setPressReleases(Array.isArray(d.items) ? d.items : []);
        if (d.feed) setPressFeed(d.feed);
      }
      if (headRes.ok) {
        const d = await safeJson(headRes);
        setHeadlines(Array.isArray(d.items) ? d.items : []);
      }
    } catch { /* background refresh is best-effort; keep existing items */ }
  }

  useEffect(() => {
    loadSessionUser();
    loadAllData();
  }, []);

  useEffect(() => {
    let active = true;
    fetch(`${API}/community/posts`, token ? { headers: { Authorization: `Bearer ${token}` } } : undefined)
      .then((res) => (res.ok ? safeJson(res) : { items: null }))
      .then((data) => {
        if (active && Array.isArray(data.items)) setPosts(data.items);
      })
      .catch(() => {});
    return () => { active = false; };
  }, [token]);

  useEffect(() => {
    const timer = setInterval(refreshLiveData, 30 * 60 * 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const header = headerRef.current;
    if (!header) return undefined;
    const root = document.documentElement;
    const updateOffset = () => {
      const height = Math.ceil(header.getBoundingClientRect().height);
      if (height > 0) root.style.setProperty('--site-header-height', `${height}px`);
    };
    updateOffset();
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateOffset) : null;
    observer?.observe(header);
    window.addEventListener('resize', updateOffset);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', updateOffset);
    };
  }, [selectedArticleSlug]);

  useEffect(() => {
    const syncRoute = () => {
      const slug = getArticleSlugFromUrl();
      setSelectedArticleSlug(slug);
      if (!slug) setActiveView(getViewFromUrl());
    };
    if (!getArticleSlugFromUrl()) {
      const path = getNormalizedPath();
      if (path !== '/' && !PATH_TO_VIEW[path.toLowerCase()]) {
        window.history.replaceState({}, '', '/');
      }
    }
    window.addEventListener('popstate', syncRoute);
    return () => window.removeEventListener('popstate', syncRoute);
  }, []);

  useEffect(() => {
    if (!authOpen) return;
    const trigger = document.activeElement;
    const dialog = document.querySelector('[aria-label="Member Authentication"]');
    dialog?.querySelector('input')?.focus();
    function onKey(event) {
      if (event.key === 'Escape') setAuthOpen(false);
      if (event.key !== 'Tab' || !dialog) return;
      const fields = dialog.querySelectorAll('button,select,input,textarea');
      const first = fields[0], last = fields[fields.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    }
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('keydown', onKey); trigger?.focus(); };
  }, [authOpen]);

  useEffect(() => {
    setArticleDetail(null);
    if (!selectedArticleSlug) return;
    const controller = new AbortController();
    setDetailStatus('Loading article…');
    const articleUrl = fromShop ? '/api/store/article?slug=' + encodeURIComponent(selectedArticleSlug) : `${API}/articles/${encodeURIComponent(selectedArticleSlug)}`;
    fetch(articleUrl, { signal: controller.signal })
      .then(async res => {
        if (!res.ok) throw new Error(res.status === 404 ? 'This article could not be found.' : 'Could not load the article. Please try again.');
        const data = await res.json();
        if (!controller.signal.aborted) setArticleDetail(data.article);
      }).catch(err => { if (!controller.signal.aborted) setDetailStatus(err.message); });
    return () => controller.abort();
  }, [selectedArticleSlug, fromShop]);

  async function handleAuthSubmit(e) {
    e.preventDefault();
    setAuthStatus({ error: '', info: '', previewToken: '' });
    try {
      if (authMode === 'login') {
        const res = await fetch(`${API}/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: authForm.email, password: authForm.password }),
        });
        const data = await safeJson(res);
        if (!res.ok) throw new Error(data.error || 'Login failed');
        localStorage.setItem('tnsf_member_token', data.token);
        setToken(data.token);
        setCurrentUser(data.user);
        setAuthOpen(false);
      } else if (authMode === 'register') {
        const res = await fetch(`${API}/auth/register`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(authForm),
        });
        const data = await safeJson(res);
        if (!res.ok) throw new Error(data.error || 'Registration failed');
        if (data.approvalRequired || !data.token) {
          localStorage.removeItem('tnsf_member_token');
          setToken('');
          setCurrentUser(null);
          setAuthMode('login');
          setAuthStatus({
            error: '',
            info: data.message || 'Account created. An administrator must approve it before you can sign in.',
            previewToken: data.verificationTokenPreview || '',
          });
        } else {
          localStorage.setItem('tnsf_member_token', data.token);
          setToken(data.token);
          setCurrentUser(data.user);
          setAuthStatus({
            error: '',
            info: data.message || 'Account created.',
            previewToken: data.verificationTokenPreview || '',
          });
          setAuthOpen(false);
        }
      } else if (authMode === 'forgot') {
        const res = await fetch(`${API}/auth/forgot-password`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: authForm.email }),
        });
        const data = await safeJson(res);
        if (!res.ok) throw new Error(data.error || 'Could not process request');
        setAuthStatus({
          error: '',
          info: data.message,
          previewToken: data.resetTokenPreview || '',
        });
      } else if (authMode === 'reset') {
        const res = await fetch(`${API}/auth/reset-password`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: authForm.resetToken, newPassword: authForm.newPassword }),
        });
        const data = await safeJson(res);
        if (!res.ok) throw new Error(data.error || 'Reset failed');
        setAuthStatus({ error: '', info: data.message || 'Password updated.', previewToken: '' });
        setAuthMode('login');
      }
    } catch (err) {
      setAuthStatus({ error: err.message, info: '', previewToken: '' });
    }
  }

  async function handleLogout() {
    if (token) {
      await fetch(`${API}/auth/logout`, { method: 'POST', headers: { Authorization: `Bearer ${token}` } }).catch(() => {});
    }
    localStorage.removeItem('tnsf_member_token');
    setToken('');
    setCurrentUser(null);
  }

  const filteredScienceFeed = useMemo(() => {
    return scienceFeed.filter((item) => {
      const catOk = feedCategory === 'All' || item.category === feedCategory;
      const q = feedQuery.trim().toLowerCase();
      const qOk = !q || `${item.title} ${item.summary} ${item.publisher}`.toLowerCase().includes(q);
      return catOk && qOk;
    });
  }, [scienceFeed, feedCategory, feedQuery]);

  const filteredOpportunities = useMemo(() => {
    return opportunities.filter((item) => {
      const typeOk = oppType === 'All' || item.type === oppType;
      const q = oppQuery.trim().toLowerCase();
      const qOk = !q || `${item.title} ${item.organization} ${item.eligibility} ${item.location} ${item.summary} ${item.sourceName}`.toLowerCase().includes(q);
      return typeOk && qOk;
    });
  }, [opportunities, oppType, oppQuery]);

  const filteredJournals = useMemo(() => {
    return journals.filter((item) => {
      const scOk = journalScope === 'All' || item.scope === journalScope;
      const q = journalQuery.trim().toLowerCase();
      const qOk = !q || `${item.name} ${item.publisher} ${item.discipline}`.toLowerCase().includes(q);
      return scOk && qOk;
    });
  }, [journals, journalScope, journalQuery]);

  const filteredVideos = useMemo(() => {
    return videos.filter((v) => videoCategory === 'All' || v.category === videoCategory);
  }, [videos, videoCategory]);

  const filteredPosts = useMemo(() => {
    return posts.filter((p) => postTopic === 'All' || p.topic === postTopic);
  }, [posts, postTopic]);

  const videoTopRanking = useMemo(() => [...videos]
    .sort((a, b) => ((b.likesCount || 0) + (b.sharesCount || 0)) - ((a.likesCount || 0) + (a.sharesCount || 0))
      || (b.likesCount || 0) - (a.likesCount || 0)
      || (b.sharesCount || 0) - (a.sharesCount || 0)
      || Date.parse(b.createdAt || 0) - Date.parse(a.createdAt || 0))
    .slice(0, 30), [videos]);

  const communityTopRanking = useMemo(() => [...posts]
    .sort((a, b) => ((b.likesCount || 0) + (b.sharesCount || 0)) - ((a.likesCount || 0) + (a.sharesCount || 0))
      || (b.likesCount || 0) - (a.likesCount || 0)
      || (b.sharesCount || 0) - (a.sharesCount || 0)
      || Date.parse(b.createdAt || 0) - Date.parse(a.createdAt || 0))
    .slice(0, 30), [posts]);

  const programCategories = useMemo(
    () => ['All', ...Array.from(new Set(programs.map((p) => p.category).filter(Boolean)))],
    [programs],
  );
  const filteredPrograms = useMemo(() => {
    const q = programQuery.trim().toLowerCase();
    return programs.filter((p) => {
      const catOk = programCategory === 'All' || p.category === programCategory;
      const qOk = !q || `${p.title} ${p.category} ${p.location} ${p.summary} ${p.description}`.toLowerCase().includes(q);
      return catOk && qOk;
    });
  }, [programs, programCategory, programQuery]);

  const projectCategories = useMemo(
    () => ['All', ...Array.from(new Set(projects.map((p) => p.category).filter(Boolean)))],
    [projects],
  );
  const filteredProjects = useMemo(() => {
    const q = projectQuery.trim().toLowerCase();
    return projects.filter((p) => {
      const catOk = projectCategory === 'All' || p.category === projectCategory;
      const qOk = !q || `${p.title} ${p.students} ${p.school} ${p.district} ${p.mentor} ${p.summary} ${p.description}`.toLowerCase().includes(q);
      return catOk && qOk;
    });
  }, [projects, projectCategory, projectQuery]);

  const pressCategories = useMemo(
    () => ['All', ...Array.from(new Set(pressReleases.map((p) => p.category).filter(Boolean)))],
    [pressReleases],
  );
  const filteredPress = useMemo(() => {
    const q = pressQuery.trim().toLowerCase();
    return pressReleases.filter((p) => {
      const categoryOk = pressCategory === 'All' || p.category === pressCategory;
      const qOk = !q || `${p.title} ${p.summary} ${p.body} ${p.category} ${p.location} ${p.sourceName}`.toLowerCase().includes(q);
      return categoryOk && qOk;
    });
  }, [pressReleases, pressCategory, pressQuery]);
  const selectedPress = pressReleases.find((p) => p.slug === selectedPressSlug) || null;

  const pagedScienceFeed = usePagination(filteredScienceFeed, 9, `${feedCategory}|${feedQuery}`);
  const pagedOpportunities = usePagination(filteredOpportunities, 9, `${oppType}|${oppQuery}`);
  const pagedJournals = usePagination(filteredJournals, 9, `${journalScope}|${journalQuery}`);
  const pagedVideos = usePagination(filteredVideos, 9, `${videoCategory}|${videos.length}`);
  const pagedPosts = usePagination(filteredPosts, 6, `${postTopic}|${posts.length}`);
  const pagedPrograms = usePagination(filteredPrograms, 9, `${programCategory}|${programQuery}`);
  const pagedProjects = usePagination(filteredProjects, 9, `${projectCategory}|${projectQuery}`);
  const pagedPress = usePagination(filteredPress, 9, `${pressCategory}|${pressQuery}`);
  const pagedArticles = usePagination(articles, 9, articleQuery);
  const pagedIssues = usePagination(issues, 6);
  const pagedTimeline = usePagination(timeline, 6);
  const memberGroups = useMemo(() => {
    const preferred = ['TNSF State Office Bearers', 'Coimbatore District Office Bearers', 'Coimbatore District Contacts'];
    const groups = new Map();
    for (const m of members) {
      const label = String(m.category || '').trim() || 'TNSF State Office & Centre';
      if (!groups.has(label)) groups.set(label, []);
      groups.get(label).push(m);
    }
    const ordered = [];
    for (const label of preferred) {
      if (groups.has(label)) {
        ordered.push({ title: label, items: groups.get(label) });
        groups.delete(label);
      }
    }
    for (const [title, items] of groups) ordered.push({ title, items });
    return ordered;
  }, [members]);
  const pagedNotifications = usePagination(notifications, 6);
  useEffect(() => {
    if (regForm.sessionId && !liveSessions.some(s => s._id === regForm.sessionId)) {
      setRegForm({ sessionId: '' });
      setRegMessage('');
    }
  }, [liveSessions, regForm.sessionId]);
  const sessionDate = new Intl.DateTimeFormat(tamil ? 'ta-IN' : 'en-IN', {
    timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric',
    hour: 'numeric', minute: '2-digit', hour12: true,
  });
  const pagedLiveSessions = usePagination(liveSessions, 4);
  const pagedAcademy = usePagination(academyProfiles, 2);
  const commentsModalPost = posts.find((post) => post._id === commentsModalPostId) || null;
  const commentsModalList = commentsModalPost ? [...(commentsModalPost.comments || [])].sort((a, b) => {
    const ta = Date.parse(a.createdAt);
    const tb = Date.parse(b.createdAt);
    if (Number.isNaN(ta) || Number.isNaN(tb)) return 0;
    return commentsSort === 'newest' ? tb - ta : ta - tb;
  }) : [];

  useEffect(() => {
    if (!commentsModalPostId) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape') setCommentsModalPostId(null);
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    document.getElementById('comments-modal-close')?.focus();
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [commentsModalPostId]);

  useEffect(() => {
    if (activeView !== 'community') return undefined;
    const match = /^#post-([0-9a-f-]+)$/i.exec(window.location.hash || '');
    if (!match) return undefined;
    const id = match[1];
    if (highlightedPostRef.current === id) return undefined;
    const index = filteredPosts.findIndex((post) => post._id === id);
    if (index < 0) return undefined;
    const targetPage = Math.floor(index / 6) + 1;
    if (pagedPosts.page !== targetPage) {
      pagedPosts.setPage(targetPage);
      return undefined;
    }
    const timer = setTimeout(() => {
      const el = document.getElementById(`post-${id}`);
      if (!el) return;
      highlightedPostRef.current = id;
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.classList.add('post-highlight');
      setTimeout(() => el.classList.remove('post-highlight'), 3500);
    }, 150);
    return () => clearTimeout(timer);
  }, [activeView, postTopic, pagedPosts.page, posts.length]);

  function navigateView(view) {
    const nextView = Object.prototype.hasOwnProperty.call(VIEW_PATHS, view) ? view : 'all';
    const target = VIEW_PATHS[nextView];
    if (activeView === 'shop' && nextView === 'shop') {
      setMenuOpen(false);
      if (window.location.search || window.location.hash) window.location.assign('/shop');
      else window.scrollTo({ top: 0, left: 0 });
      return;
    }
    const current = `${window.location.pathname}${window.location.hash}`;
    setActiveView(nextView);
    setMenuOpen(false);
    if (current !== target) {
      window.history.pushState({ tnsfView: nextView }, '', target);
    }
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }

  function handleExplorePublications(e) {
    if (activeView === 'all') return;
    e.preventDefault();
    navigateView('all');
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        document.getElementById('publications')?.scrollIntoView({ block: 'start' });
      });
    });
  }

  function renderKpi(value) {
    return initialLoading ? (
      <>
        <span className="kpi-skeleton" aria-hidden="true" />
        <span className="sr-only">Loading</span>
      </>
    ) : value;
  }

  function openMemberLogin() {
    setAuthMode('login');
    setAuthStatus({ error: '', info: 'Sign in to contribute.', previewToken: '' });
    setAuthOpen(true);
  }

  async function memberRequest(url, options) {
    if (!token || !currentUser) {
      openMemberLogin();
      return new Response(null, { status: 401 });
    }
    try {
      const response = await fetch(url, {
        ...options, headers: { ...options.headers, Authorization: `Bearer ${token}` },
      });
      if (response.status === 401) {
        localStorage.removeItem('tnsf_member_token');
        setToken('');
        setCurrentUser(null);
        openMemberLogin();
      }
      return response;
    } catch {
      return Response.json({ error: 'Could not reach the server. Please try again.' }, { status: 503 });
    }
  }

  async function createCommunityPost(e) {
    e.preventDefault();
    setPostFeedback('');
    try {
      const res = await memberRequest(`${API}/community/posts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newPost),
      });
      const data = await safeJson(res);
      if (!res.ok) throw new Error(data.error || 'Could not submit post');
      setPostFeedback({ ok: true, text: data.message || 'Published.' });
      setNewPost({ title: '', body: '', topic: 'General Science' });
      await loadAllData(articleQuery);
    } catch (err) {
      setPostFeedback({ ok: false, text: err.message });
    }
  }

  async function likePost(id) {
    if (!currentUser) return openMemberLogin();
    if (likePending[id]) return undefined;
    const before = posts.find((post) => post._id === id);
    if (!before) return undefined;
    const apply = (liked, count) => setPosts((prev) => prev.map((post) => (post._id === id
      ? { ...post, likedByMe: Boolean(liked), likesCount: Math.max(0, Number(count) || 0) }
      : post)));
    const nextLiked = !before.likedByMe;
    apply(nextLiked, (before.likesCount || 0) + (nextLiked ? 1 : -1));
    setLikePending((prev) => ({ ...prev, [id]: true }));
    try {
      const res = await memberRequest(`${API}/community/posts/${id}/like`, { method: 'POST' });
      if (!res.ok) {
        apply(before.likedByMe, before.likesCount || 0);
        if (res.status !== 401) {
          const data = await safeJson(res);
          window.alert(data.error || 'Could not update like. Please try again.');
        }
        return;
      }
      const data = await safeJson(res);
      apply(data.liked, data.likesCount);
    } catch {
      apply(before.likedByMe, before.likesCount || 0);
      window.alert('Could not reach the server. Please try again.');
    } finally {
      setLikePending((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
    }
    return undefined;
  }

  async function sharePost(post) {
    const shareUrl = `${window.location.origin}${VIEW_PATHS.community}#post-${post._id}`;
    let outcome = '';
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: post.title, text: post.title, url: shareUrl });
        outcome = 'shared';
      } catch (err) {
        if (err?.name === 'AbortError') return;
      }
    }
    if (!outcome) {
      const copied = await copyTextToClipboard(shareUrl);
      if (copied) outcome = 'copied';
      else {
        window.prompt('Copy this post link to share:', shareUrl);
        outcome = 'link';
      }
    }
    try {
      const res = await fetch(`${API}/community/posts/${post._id}/share`, { method: 'POST' });
      if (res.ok) {
        const data = await safeJson(res);
        setPosts((prev) => prev.map((item) => (item._id === post._id
          ? { ...item, sharesCount: Number(data.sharesCount ?? ((item.sharesCount || 0) + 1)) }
          : item)));
      }
    } catch { /* Share count refresh is best-effort. */ }
    const message = outcome === 'shared' ? 'Shared' : outcome === 'copied' ? 'Link copied!' : 'Link ready to copy';
    setShareFeedback((prev) => ({ ...prev, [post._id]: message }));
    setTimeout(() => {
      setShareFeedback((prev) => {
        if (prev[post._id] !== message) return prev;
        const next = { ...prev };
        delete next[post._id];
        return next;
      });
    }, 3500);
  }

  function toggleComments(postId) {
    if (commentsModalPostId === postId) {
      setCommentsModalPostId(null);
      return;
    }
    setCommentsSort('newest');
    setCommentsModalPostId(postId);
  }

  async function addPostComment(e, postId) {
    e.preventDefault();
    const draft = commentDrafts[postId];
    if (!draft?.body?.trim()) return;
    const res = await memberRequest(`${API}/community/posts/${postId}/comments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        body: draft.body.trim(),
      }),
    });
    const data = await safeJson(res);
    if (!res.ok) { if (res.status !== 401) window.alert(data.error || 'Comment submission failed'); return; }
    if (data.moderation?.removed) window.alert('Inappropriate words were automatically removed.');
    setCommentDrafts((prev) => ({ ...prev, [postId]: { authorName: '', body: '' } }));
    if (data.comment) {
      setPosts((prev) => prev.map((post) => (post._id === postId
        ? { ...post, comments: [...(post.comments || []), data.comment] }
        : post)));
    } else {
      await loadAllData(articleQuery);
    }
  }

  async function reportPost(postId) {
    if (!currentUser) return openMemberLogin();
    const reason = window.prompt('Reason for reporting this post (irrelevant or inappropriate):');
    if (!reason || reason.trim().length < 3) return;
    const res = await memberRequest(`${API}/community/posts/${postId}/report`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason: reason.trim() }),
    });
    const data = await safeJson(res);
    if (res.ok) window.alert('Report submitted for moderation review.');
    else if (res.status !== 401) window.alert(data.error || 'Report failed. Please try again.');
  }

  async function registerLiveSession(e) {
    e.preventDefault();
    setRegMessage('');
    if (!liveSessions.some(s => s._id === regForm.sessionId && s.expires > Date.now())) return;
    const res = await memberRequest(`${API}/live-sessions/${regForm.sessionId}/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
    });
    const data = await safeJson(res);
    if (!res.ok) setRegMessage(data.error || 'Registration failed');
    else {
      setRegMessage(`Registered (${data.attendeeCount} registered attendees).`);
      setRegForm({ sessionId: '' });
      await loadAllData(articleQuery);
    }
  }

  async function submitShortVideo(e) {
    e.preventDefault();
    setVideoFeedback('');
    const form = e.currentTarget;
    if (!isYouTubeUrl(videoUpload.videoUrl)) {
      setVideoFeedback({ ok: false, text: 'Enter a valid YouTube video link (youtube.com/watch?v=..., youtu.be/..., youtube.com/shorts/..., or youtube.com/live/...).' });
      return;
    }
    try {
      const res = await memberRequest(`${API}/videos`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...videoUpload,
          contestId: videoUpload.contestId || null,
        }),
      });
      const data = await safeJson(res);
      if (!res.ok) throw new Error(data.error || 'Video submission failed');
      setVideoFeedback({ ok: true, text: data.message || 'Published.' });
      setVideoUpload({ title: '', description: '', category: 'Physics', videoUrl: '', contestId: '' });
      form.reset();
      await loadAllData(articleQuery);
    } catch (err) {
      setVideoFeedback({ ok: false, text: err.message });
    }
  }

  if (selectedArticleSlug) {
    return (
      <div className="page" lang={tamil ? 'ta' : 'en'}>
        <header className="site-header" ref={headerRef}>
          <div className="top">
            <button
              type="button"
              className="btn ghost"
              onClick={() => {
                if (fromShop) return window.location.assign('/shop#articles');
                setSelectedArticleSlug(null);
                navigateView('all');
              }}
            >
              <ChevronLeft size={16} /> {fromShop ? 'Back to free articles' : t('Back to TNSF Platform')}
            </button>
            {showLanguage && <LanguageButton tamil={tamil} chooseLanguage={chooseLanguage} />}
          </div>
          <div className="tricolor" aria-hidden="true" />
        </header>
        <main className="section">
          {!articleDetail ? (
            <div className="card">
              <h2>{t("Article detail")}</h2>
              <p className="muted">{t(detailStatus)}</p>
            </div>
          ) : (
            <article className="card">
              <span className="tag">{t(articleDetail.category || 'Science')}</span>
              <h1>{t(articleDetail.title)}</h1>
              <p className="muted">
                {formatDate(articleDetail.publishedAt)} · {(articleDetail.authors || []).map((a) => a.name).join(', ') || 'Author not listed'}
              </p>
              <h3>{t("Abstract")}</h3>
              <p>{t(articleDetail.abstract)}</p>
              {(articleDetail.memberPublication || fromShop) && (articleDetail.manuscriptUrl || articleDetail.fullText) && <>
                <h3>{t("Manuscript")}</h3>
                {articleDetail.manuscriptUrl ? (
                  <p><a className="btn primary" href={articleDetail.manuscriptUrl} target="_blank" rel="noopener noreferrer">
                    {t("Open manuscript in Google Drive")} <ExternalLink size={15} />
                  </a></p>
                ) : null}
                {articleDetail.fullText ? <p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{articleDetail.fullText}</p> : null}
              </>}
              {articleDetail.keywords?.length ? <p><strong>{t("Keywords:")}</strong> {articleDetail.keywords.join(', ')}</p> : null}
              {articleDetail.doi ? <p><strong>{t("DOI:")}</strong> {articleDetail.doi}</p> : null}
              {articleDetail.license ? <p><strong>{t("License:")}</strong> {articleDetail.license}</p> : null}
              {articleDetail.pdfUrl ? (
                <a className="btn primary" href={articleDetail.pdfUrl} target="_blank" rel="noopener noreferrer">
                  {t("Open PDF Resource")} <ExternalLink size={15} />
                </a>
              ) : null}
            </article>
          )}
        </main>
      </div>
    );
  }

  const navItems = [
    ['all', 'TNSF Home'],
    ['programs', 'Programs'],
    ['projects', 'Projects'],
    ['science', 'Science & Feed'],
    ['opportunities', 'Jobs & Exams'],
    ['academy', 'Academy'],
    ['press', 'Press Releases'],
    ['journals', 'Journals'],
    ['shop', 'Bookshop'],
    ['community', 'Community'],
    ['live', 'TNSF Live'],
    ['learn', 'Learn & Quiz'],
    ['videos', 'Short Videos'],
    ['contests', 'Contests'],
  ];

  const maxDisciplineCount = Math.max(1, ...Object.values(scienceStats.disciplineCounts || {}));

  return (
    <div className="page" lang={tamil ? 'ta' : 'en'}>
      <a className="skip-link" href="#main-content">{t("Skip to main content")}</a>

      <div className="topbar">
        <div className="topbar-inner">
          <span>
            <strong>{tamil ? OFFICIAL_TNSF.nameTa : OFFICIAL_TNSF.nameEn}</strong>
          </span>
          {showLanguage && <LanguageButton tamil={tamil} chooseLanguage={chooseLanguage} />}
          <div className="topbar-actions">
            <span>{OFFICIAL_TNSF.phone}</span>
            <button type="button" className="pill-btn" onClick={() => setShowNotifs((s) => !s)}>
              <Bell size={13} /> {t("Notifications")} ({initialLoading ? '…' : notifications.length})
            </button>
            {currentUser ? (
              <>
                <span className="pill-btn">
                  <UserCheck size={13} /> {currentUser.name} ({currentUser.role})
                </span>
                <button type="button" className="pill-btn" onClick={handleLogout}>
                  <LogOut size={13} /> {t("Sign out")}
                </button>
              </>
            ) : (
              <button
                type="button"
                className="pill-btn"
                onClick={() => {
                  setAuthMode('login');
                  setAuthStatus({ error: '', info: '', previewToken: '' });
                  setAuthOpen(true);
                }}
              >
                <LogIn size={13} /> {t("Member Sign In / Register")}
              </button>
            )}
          </div>
        </div>
      </div>

      <header className="site-header" ref={headerRef}>
        <div className="top">
          <button
            type="button"
            className="brand"
            style={{ background: 'none', border: 'none', padding: 0, textAlign: 'left' }}
            onClick={() => navigateView('all')}
          >
            <img className="brand-logo" src="/tnsf-logo.png" alt={t("Tamil Nadu Science Forum logo")} />
            <span>
              <b>{t("TNSF COIMBATORE")}</b>
              {activeView !== 'all' && !tamil && <small>{OFFICIAL_TNSF.taglineEn}</small>}
              {!showLanguage && <small className="brand-tamil tamil" lang="ta">{OFFICIAL_TNSF.taglineTa}</small>}
            </span>
          </button>

          <button
            type="button"
            className="mobile"
            aria-label={t("Toggle navigation menu")}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((m) => !m)}
          >
            {menuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>

          <nav className={menuOpen ? 'nav open' : 'nav'} aria-label={t("Primary navigation")}>
            {navItems.map(([key, label]) => (
              <button
                key={key}
                type="button"
                className={activeView === key ? 'active' : ''}
                aria-current={activeView === key ? 'page' : undefined}
                onClick={() => navigateView(key)}
              >
                {t(label)}
              </button>
            ))}
          </nav>
        </div>
        <div className="tricolor" aria-hidden="true" />
      </header>

      {headlines.length > 0 && (
        <div className="news-ticker" role="region" aria-label={t("Latest science and TNSF headlines")}>
          <span className="ticker-label"><Newspaper size={14} /> {t("LATEST")}</span>
          <div className="ticker-track">
            <div className="ticker-move">
              {headlines.map((item) => <TickerEntry t={t} key={item._id} item={item} />)}
              <span aria-hidden="true" className="ticker-clone">
                {headlines.map((item) => <TickerEntry t={t} key={`clone-${item._id}`} item={item} clone />)}
              </span>
            </div>
          </div>
        </div>
      )}

      {showNotifs && (
        <section className="section section-alt" aria-label={t("Notifications")}>
          <div className="section-head">
            <div>
              <p className="eyebrow">{t("PLATFORM ALERTS")}</p>
              <h2>{t("Notifications")}</h2>
            </div>
            <button type="button" className="chip-btn" onClick={() => setShowNotifs(false)}><X size={14} /> {t("Close")}</button>
          </div>
          <div className="grid-3">
            {initialLoading ? (
              <LoadingNotice label={t("Loading notifications…")} />
            ) : notifications.length ? pagedNotifications.pageItems.map((n) => (
              <div className="card" key={n._id}>
                <span className="tag">{t(n.category || 'notice')} · {t(n.audienceRole || 'all')}</span>
                <h3>{t(n.title)}</h3>
                <CardDetails text={t(n.message)} tamil={tamil} />
                <div className="card-foot">
                  <span>{formatDate(n.createdAt, tamil ? 'ta-IN' : 'en-IN')}</span>
                  {n.linkUrl ? <a href={n.linkUrl} target="_blank" rel="noopener noreferrer">{t("Source")} <ExternalLink size={13} /></a> : null}
                </div>
              </div>
            )) : <p className="muted">{t("No notifications available yet.")}</p>}
          </div>
          <Pagination t={t} {...pagedNotifications} label={t("Notifications pagination")} />
        </section>
      )}

      <main id="main-content">
        {initialLoading && activeView !== 'shop' && (
          <div className="page-loading" role="status">
            <span className="loading-spinner" aria-hidden="true" /> {t("Loading latest platform content…")}
          </div>
        )}
        {dataError && activeView !== 'shop' && <div className="banner-notice" role="alert">{t(dataError)} <button type="button" className="chip-btn" onClick={() => loadAllData(articleQuery)}>{t('Retry')}</button></div>}
        {activeView === 'science' && (
          <section className="hero">
            <div>
              <p className="eyebrow">{tamil ? OFFICIAL_TNSF.nameTa : OFFICIAL_TNSF.nameEn}</p>
              <h1>{tamil ? OFFICIAL_TNSF.taglineTa : OFFICIAL_TNSF.taglineEn}.<br /><em>{t("Inquiry, Research & Learning.")}</em></h1>
              <p className="lead">
                {t("Coimbatore district science education project, open-access articles, science dashboard, live science feed, exams & opportunities, journals, community discussions, live webinars, short science videos, and video contests.")}
              </p>
              <div className="actions">
                <a className="btn primary" href="#publications" onClick={handleExplorePublications}>{t("Explore Publications")} <ArrowUpRight size={16} /></a>
                <a className="btn secondary" href="/shop"><BookOpen size={16} /> {t("Bookshop")}</a>
                <button type="button" className="btn ghost" onClick={() => navigateView('science')}>{t("Science Dashboard & Feed")}</button>
                <a className="btn secondary" href={OFFICIAL_TNSF.homeUrl} target="_blank" rel="noopener noreferrer">
                  tnsf.co.in <ExternalLink size={15} />
                </a>
              </div>
            </div>
            <div className="hero-panel">
              <span className="tag">{t("PLATFORM SNAPSHOT")}</span>
              <h2>{t("Science & Education Hub")}</h2>
              <p>{t("Explore science, education, research and community activities in Coimbatore.")}</p>
              <div className="kpi-mini" aria-busy={initialLoading}>
                <div className="kpi-box"><b>{renderKpi(scienceStats.publishedArticles || articles.length)}</b><span>{t("Published Articles")}</span></div>
                <div className="kpi-box"><b>{renderKpi(scienceStats.indexedJournals || journals.length)}</b><span>{t("Science Journals")}</span></div>
                <div className="kpi-box"><b>{renderKpi(scienceStats.totalFeedItems || scienceFeed.length)}</b><span>{t("Science Feed Items")}</span></div>
                <div className="kpi-box"><b>{renderKpi(videos.length)}</b><span>{t("Short Videos")}</span></div>
              </div>
            </div>
          </section>
        )}

        {activeView === 'all' && (
          <>
            <ForumStory t={t} />

            {/* ABOUT, SUBCOMMITTEES, LEADERSHIP & DISTRICT SECRETARIES */}
            <section id="about" className="section">
              <div className="section-head">
                <div>
                  <p className="eyebrow">{t("ABOUT TNSF & SUBCOMMITTEES")}</p>
                  <h2>{t("Tamil Nadu Science Forum Structure")}</h2>
                  <p className="muted">
                    {t("Independent district project inspired by TNSF. Office bearers, district secretaries and member profiles appear here only after verification. For the latest official records, visit the")} <a href={OFFICIAL_TNSF.homeUrl} target="_blank" rel="noopener noreferrer">{t("official TNSF directory")} <ExternalLink size={13} /></a>.
                  </p>
                </div>
              </div>
              <div className="grid-3">
                {SUBCOMMITTEES.map((sub) => (
                  <div className="card" key={sub.name}>
                    <span className="tag">{t("SUBCOMMITTEE")}</span>
                    <h3>{t(sub.name)}</h3>
                    <CardDetails text={t(sub.focus)} tamil={tamil} />
                    <div className="card-foot">
                      <span>{t("TNSF Committee")}</span>
                      <a href={sub.url} target="_blank" rel="noopener noreferrer">{t("Official Site")} <ExternalLink size={13} /></a>
                    </div>
                  </div>
                ))}
              </div>
              <div className="grid-2" style={{ marginTop: 18 }}>
                <div className="card">
                  <span className="tag">{t("STATE OFFICE BEARERS & EXECUTIVE")}</span>
                  <h3>{t("Governance & State Center")}</h3>
                  <CardDetails text={t("Official State Office Bearers and State Executive Committee details are maintained by the statewide TNSF organization rather than fabricated here. Only verified records are published on this portal; consult the official TNSF directory for the current roster.")} tamil={tamil} />
                  <div className="card-foot">
                    <span>{OFFICIAL_TNSF.stateCenterEmail}</span>
                    <a href={OFFICIAL_TNSF.homeUrl} target="_blank" rel="noopener noreferrer">{t("TNSF Reference")} <ExternalLink size={13} /></a>
                  </div>
                </div>
                <div className="card">
                  <span className="tag">{t("DISTRICT SECRETARIES")}</span>
                  <h3>{t("District Units Across Tamil Nadu")}</h3>
                  <CardDetails text={t("District-level coordination supports grassroots science activities, quizzes, and talent tests across districts. Verify active district contacts via official TNSF notices.")} tamil={tamil} />
                  <div className="card-foot">
                    <span>{OFFICIAL_TNSF.phone}</span>
                    <a href={OFFICIAL_TNSF.talentTestUrl} target="_blank" rel="noopener noreferrer">{t("Programs")} <ExternalLink size={13} /></a>
                  </div>
                </div>
              </div>
            </section>

            {/* HOMEPAGE: HISTORY TIMELINE & MEMBERS */}
            <section id="history" className="section section-alt">
              <div className="section-head">
                <div>
                  <p className="eyebrow">{t("TNSF JOURNEY")}</p>
                  <h2>{t("History Timeline")}</h2>
                  <p className="muted">{t("Milestones in the growth of the Tamil Nadu Science Forum movement and Coimbatore science activities.")}</p>
                </div>
              </div>
              {initialLoading ? (
                <LoadingNotice label={t("Loading history timeline…")} />
              ) : timeline.length ? (
                <>
                  <ol className="timeline">
                    {pagedTimeline.pageItems.map((item) => (
                      <li className="timeline-item" key={item._id}>
                        <span className="timeline-year">{t(item.year)}</span>
                        <div className="timeline-content">
                          <h3>{t(item.title)}</h3>
                          <CardDetails text={t(item.description)} tamil={tamil} />
                        </div>
                      </li>
                    ))}
                  </ol>
                  <Pagination t={t} {...pagedTimeline} label={t("History timeline pagination")} />
                  <p className="muted" style={{ marginTop: 12 }}>
                    {t("Source: public TNSF history from")}{' '}
                    <a href="https://en.wikipedia.org/wiki/Tamil_Nadu_Science_Forum" target="_blank" rel="noopener noreferrer">{t("Wikipedia – Tamil Nadu Science Forum")}</a>{' '}
                    {t("and")} <a href={OFFICIAL_TNSF.homeUrl} target="_blank" rel="noopener noreferrer">tnsf.co.in</a>{t(". Administrators can edit these verified milestones in the Admin Dashboard.")}
                  </p>
                </>
              ) : <p className="muted">{t("History timeline entries are being compiled. Administrators can add verified milestones from the Admin Dashboard.")}</p>}
            </section>

            <section id="members" className="section">
              <div className="section-head">
                <div>
                  <p className="eyebrow">{t("PEOPLE OF TNSF")}</p>
                  <h2>{t("Members & Office Bearers")}</h2>
                  <p className="muted">{t("Verified member profiles and office bearers. Administrators maintain this directory.")}</p>
                </div>
              </div>
              {initialLoading ? (
                <LoadingNotice label={t("Loading member profiles…")} />
              ) : members.length ? (
                memberGroups.map((group) => (
                  <MemberGroup tamil={tamil} t={t} key={group.title} title={group.title} items={group.items} />
                ))
              ) : <p className="muted">{t("Member profiles will appear here once added by administrators.")}</p>}
            </section>

            {/* HOMEPAGE: PROGRAMS, PROJECTS & PRESS HIGHLIGHTS */}
            <section id="highlights" className="section section-alt">
              <div className="section-head">
                <div>
                  <p className="eyebrow">{t("PROGRAMS, STUDENT PROJECTS & PRESS RELEASES")}</p>
                  <h2>{t("Explore TNSF Activities")}</h2>
                </div>
              </div>
              <div className="grid-3">
                <div className="card">
                  <span className="tag"><BookOpen size={12} /> {t("PROGRAMS")}</span>
                  <h3>{t("Science Programs")}</h3>
                  <p>{t("Workshops, talent tests, science camps and teacher training programs.")}</p>
                  <ul className="mini-list">
                    {programs.slice(0, 3).map((p) => <li key={p._id}>{t(p.title)}</li>)}
                    {!initialLoading && !programs.length && <li>{t("Programs will be listed soon.")}</li>}
                  </ul>
                  <div className="card-foot">
                    <span>{initialLoading ? '…' : tamil ? `${programs.length} நிகழ்ச்சிகள்` : `${programs.length} program${programs.length === 1 ? '' : 's'}`}</span>
                    <button type="button" className="chip-btn" onClick={() => navigateView('programs')}>
                      {t("View Programs")} <ArrowUpRight size={12} />
                    </button>
                  </div>
                </div>
                <div className="card">
                  <span className="tag"><Microscope size={12} /> {t("STUDENT PROJECTS")}</span>
                  <h3>{t("Student Projects")}</h3>
                  <p>{t("Science projects, working models and research ideas by students.")}</p>
                  <ul className="mini-list">
                    {projects.slice(0, 3).map((p) => <li key={p._id}>{t(p.title)}</li>)}
                    {!initialLoading && !projects.length && <li>{t("Student projects will be showcased soon.")}</li>}
                  </ul>
                  <div className="card-foot">
                    <span>{initialLoading ? '…' : tamil ? `${projects.length} திட்டங்கள்` : `${projects.length} project${projects.length === 1 ? '' : 's'}`}</span>
                    <button type="button" className="chip-btn" onClick={() => navigateView('projects')}>
                      {t("View Projects")} <ArrowUpRight size={12} />
                    </button>
                  </div>
                </div>
                <div className="card">
                  <span className="tag"><Megaphone size={12} /> {t("PRESS RELEASES")}</span>
                  <h3>{t("Press Releases")}</h3>
                  <p>{t("Official press notes on science forum activities and events.")}</p>
                  <ul className="mini-list">
                    {pressReleases.slice(0, 3).map((p) => <li key={p._id}>{t(p.title)}</li>)}
                    {!initialLoading && !pressReleases.length && <li>{t("Press releases will be published soon.")}</li>}
                  </ul>
                  <div className="card-foot">
                    <span>{initialLoading ? '…' : tamil ? `${pressReleases.length} செய்திக்குறிப்புகள்` : `${pressReleases.length} release${pressReleases.length === 1 ? '' : 's'}`}</span>
                    <button type="button" className="chip-btn" onClick={() => navigateView('press')}>
                      {t("View Press Releases")} <ArrowUpRight size={12} />
                    </button>
                  </div>
                </div>
              </div>
            </section>

            {/* ARTICLES, PDF RESOURCES & JOURNAL ISSUES */}
            <section id="publications" className="section">
              <div className="section-head">
                <div>
                  <p className="eyebrow">{t("ARTICLES, ISSUES & PDF RESOURCES")}</p>
                  <h2>{t("Published Articles & Journal Issues")}</h2>
                </div>
                <form
                  className="search-box"
                  onSubmit={(e) => {
                    e.preventDefault();
                    loadAllData(articleQuery);
                  }}
                >
                  <Search size={16} />
                  <input
                    type="search"
                    value={articleQuery}
                    onChange={(e) => setArticleQuery(e.target.value)}
                    placeholder={t("Search articles...")}
                    aria-label={t("Search articles")}
                  />
                  <button type="submit" className="chip-btn">{t("Search")}</button>
                </form>
              </div>
              <div className="grid-3">
                {initialLoading ? (
                  <LoadingNotice label={t("Loading published articles…")} />
                ) : articles.length ? pagedArticles.pageItems.map((art) => (
                  <article className="card" key={art._id}>
                    <span className="tag">{t(art.category || 'Science')}</span>
                    <h3>{t(art.title === 'Tamil Nadu Science Forum: Four Decades of Science for the People'
                      ? 'Four Decades of the Tamil Nadu Science Forum'
                      : art.title)}</h3>
                    <CardDetails text={t(art.abstract)} tamil={tamil} />
                    <div className="card-foot">
                      <span>{formatDate(art.publishedAt, tamil ? 'ta-IN' : 'en-IN')}</span>
                      <div className="row-actions">
                        {art.pdfUrl ? <a href={art.pdfUrl} target="_blank" rel="noopener noreferrer">PDF</a> : null}
                        <button
                          type="button"
                          className="chip-btn"
                          onClick={() => {
                            setSelectedArticleSlug(art.slug);
                            window.history.pushState({}, '', `/article/${encodeURIComponent(art.slug)}`);
                          }}
                        >
                          {t("Read")} <ArrowUpRight size={13} />
                        </button>
                      </div>
                    </div>
                  </article>
                )) : <p className="muted">{t("No published articles yet. Published articles from the Admin Dashboard will appear here.")}</p>}
              </div>
              <Pagination t={t} {...pagedArticles} label={t("Articles pagination")} />

              {issues.length > 0 && (
                <div style={{ marginTop: 24 }}>
                  <h3>{t("Journal Issues")}</h3>
                  <div className="grid-3">
                    {pagedIssues.pageItems.map((iss) => (
                      <div className="card" key={iss._id}>
                        <span className="tag">{t(iss.magazine || 'TNSF')} {t("· Vol")} {iss.volume}{t(", Issue")} {iss.issueNumber}</span>
                        <h3>{t(iss.title)}</h3>
                        <CardDetails text={t(iss.description || `Year ${iss.year}`)} tamil={tamil} />
                        <div className="card-foot">
                          <span>{t("Year:")} {iss.year}</span>
                          <IssueReader issue={iss} t={t} tamil={tamil} />
                        </div>
                      </div>
                    ))}
                  </div>
                  <Pagination t={t} {...pagedIssues} label={t("Journal issues pagination")} />
                </div>
              )}
            </section>
          </>
        )}

        {/* PHASE 4 & 5: SCIENCE DASHBOARD & LIVE SCIENCE FEED */}
        {activeView === 'science' && (
          <section className="section section-alt" id="science-dashboard">
            <div className="section-head">
              <div>
                <p className="eyebrow">{t("SCIENCE DASHBOARD & LIVE SCIENCE FEED")}</p>
                <h2>{t("Scientific Disciplines, Research Overview & Verified Updates")}</h2>
                <p className="muted">{t("Live science news is fetched on the server from NASA, ScienceDaily, Phys.org, Nature and WHO with caching and timeouts. Each item shows its publisher, date and original source link. If a source is offline, existing items stay and empty sections show a clean message.")}</p>
              </div>
            </div>

            <div className="grid-2" style={{ marginBottom: 20 }}>
              <div className="card">
                <h3>{t("Feed Distribution by Discipline")}</h3>
                <p className="muted">{t("Counts reflect stored science items across categories in the database.")}</p>
                <div className="bar-chart">
                  {initialLoading ? (
                    <LoadingNotice label={t("Loading science disciplines…")} />
                  ) : Object.entries(scienceStats.disciplineCounts || {}).map(([cat, count]) => (
                    <div className="bar-row" key={cat}>
                      <span>{t(cat)}</span>
                      <div className="bar-track">
                        <div className="bar-fill" style={{ width: `${Math.round((count / maxDisciplineCount) * 100)}%` }} />
                      </div>
                      <strong>{count}</strong>
                    </div>
                  ))}
                </div>
              </div>
              <div className="card">
                <h3>{t("Trending Topics & Research Summary")}</h3>
                <CardDetails text={t("Track Space & Astronomy (ISRO, NASA), AI & Technology, Physics, Chemistry, Biology, Environment, Experiments, and Research.")} tamil={tamil} />
                <div className="row-actions">
                  {scienceFeed.filter((i) => i.trending).map((trend) => (
                    <span className="tag" key={trend._id}>{t("Trending:")} {t(trend.title)}</span>
                  ))}
                </div>
              </div>
            </div>

            <div className="filter-bar science-filters">
              {['All', 'Space & Astronomy', 'AI & Technology', 'Physics', 'Chemistry', 'Biology', 'Environment', 'Experiments', 'Research'].map((cat) => {
                const chip = (
                  <button
                    key={cat}
                    type="button"
                    className={feedCategory === cat ? 'filter-chip active' : 'filter-chip'}
                    onClick={() => setFeedCategory(cat)}
                  >
                    {t(cat)}
                  </button>
                );
                if (cat !== 'Research') return chip;
                return (
                  <div key={cat} className="science-research">
                    {chip}
                    <div className="search-box">
                      <Search size={16} aria-hidden="true" />
                      <input
                        type="search"
                        value={feedQuery}
                        onChange={(e) => setFeedQuery(e.target.value)}
                        placeholder={t("Filter science updates...")}
                        aria-label={t("Filter science updates")}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="grid-3">
              {initialLoading ? (
                <LoadingNotice label={t("Loading live science feed…")} />
              ) : pagedScienceFeed.pageItems.map((item) => (
                <article className="card" key={item._id}>
                  <span className="tag">{t(item.category)}{item.isFeedItem ? ' · Live Feed' : ''}</span>
                  <h3>{t(item.title)}</h3>
                  <CardDetails text={item.summary} tamil={tamil} />
                  <div className="card-foot">
                    <span>{item.publisher} · {formatDate(item.publishedAt)}</span>
                    <a href={item.sourceUrl} target="_blank" rel="noopener noreferrer">{t("Source")} <ExternalLink size={13} /></a>
                  </div>
                </article>
              ))}
              {!initialLoading && !filteredScienceFeed.length && (
                <p className="muted">
                  {scienceFeed.length
                    ? t('No science items match this filter.')
                    : t('No live science items yet. Live feeds refresh automatically every 30 minutes; check back shortly or use Refresh in the Admin Dashboard.')}
                </p>
              )}
            </div>
            <Pagination t={t} {...pagedScienceFeed} label={t("Science feed pagination")} />
            <p className="muted" style={{ marginTop: 12 }}>
              {t("Live sources:")} {scienceSources.length ? scienceSources.map((s) => s.name).join(', ') : 'not configured'}
              {scienceFeedStatus?.completedAt ? ` · Last refresh: ${formatDate(scienceFeedStatus.completedAt)} · ${scienceFeedStatus.message}` : ''}
            </p>
          </section>
        )}

        {activeView === 'shop' && <Bookshop articles={articles} />}

        {activeView === 'academy' && (
          <AcademyPage
            lang={tamil ? 'ta' : 'en'}
            profile={academyProfiles.find((p) => p.status === 'published' && isAnuAcademy(p))}
            onOpportunities={() => navigateView('opportunities')}
          />
        )}

        {activeView === 'opportunities' && (
          <section className="section" id="opportunities">
            <div className="section-head">
              <div>
                <p className="eyebrow">{t("JOBS, FELLOWSHIPS, INTERNSHIPS & EXAMS")}</p>
                <h2>{t("Science Opportunities & Government Exam Notifications")}</h2>
              </div>
              <div className="search-box">
                <Search size={16} />
                <input
                  type="search"
                  value={oppQuery}
                  onChange={(e) => setOppQuery(e.target.value)}
                  placeholder={t("Search exams, jobs, fellowships...")}
                  aria-label={t("Search opportunities")}
                />
              </div>
            </div>
            {academyProfiles.length > 0 && (
              <>
                <div className="academy-strip" id="academy">
                  {pagedAcademy.pageItems.map((academy) => (
                    <div className="card academy-card" key={academy._id}>
                    <span className="tag"><GraduationCap size={12} /> {t("GOVERNMENT EXAMS & JOBS")}</span>
                    <h3>{isAnuAcademy(academy)
                      ? <a href={ACADEMY_PATH}>{academy.name} <ArrowUpRight size={16} /></a>
                      : academy.name}</h3>
                    {academy.tagline && <p className="academy-tagline">{academy.tagline}</p>}
                    <CardDetails text={academy.description} tamil={tamil} />
                    <div className="grid-2 academy-lists">
                      {academy.exams && (
                        <div>
                          <strong>{t("Exams & Guidance")}</strong>
                          <ul className="mini-list">
                            {academy.exams.split(/\r?\n/).map((line) => line.trim()).filter(Boolean).map((line) => <li key={line}>{line}</li>)}
                          </ul>
                        </div>
                      )}
                      {academy.highlights && (
                        <div>
                          <strong>{t("Highlights")}</strong>
                          <ul className="mini-list">
                            {academy.highlights.split(/\r?\n/).map((line) => line.trim()).filter(Boolean).map((line) => <li key={line}>{line}</li>)}
                          </ul>
                        </div>
                      )}
                    </div>
                    <div className="card-foot">
                      <span>
                        {[academy.location, academy.phone, academy.email].filter(Boolean).join(' · ') || 'Details maintained by TNSF Coimbatore'}
                      </span>
                      {academy.websiteUrl && (
                        <a href={academy.websiteUrl} target="_blank" rel="noopener noreferrer">{t("Visit Academy")} <ExternalLink size={13} /></a>
                      )}
                    </div>
                    </div>
                  ))}
                </div>
                <Pagination t={t} {...pagedAcademy} label={t("Academy profiles pagination")} />
              </>
            )}
            <div className="filter-bar">
              {['All', 'Government Exam', 'Government Job', 'Research Vacancy', 'Private Science Job', 'Internship', 'Fellowship', 'Scholarship'].map((kind) => (
                <button
                  key={kind}
                  type="button"
                  className={oppType === kind ? 'filter-chip active' : 'filter-chip'}
                  onClick={() => setOppType(kind)}
                >
                  {t(kind)}
                </button>
              ))}
            </div>
            <div className="grid-3">
              {initialLoading ? (
                <LoadingNotice label={t("Loading opportunities…")} />
              ) : pagedOpportunities.pageItems.map((op) => (
                <article className="card opp-card" key={op._id}>
                  <span className="tag">{t(op.type)}{op.isFeedItem ? ' · Live Feed' : ''}{op.isSampleData ? ' · Sample' : ''}</span>
                  <h3>{op.title}</h3>
                  <p><strong>{op.isFeedItem ? t('Source') : t('Organization')}:</strong> {op.organization}{op.location ? ` (${op.location})` : ''}</p>
                  <p><strong>{t("Eligibility:")}</strong> {op.eligibility}</p>
                  {op.deadline ? (
                    <p><strong>{t("Deadline:")}</strong> {formatDate(op.deadline)}</p>
                  ) : op.publishedAt ? (
                    <p><strong>{t("Published:")}</strong> {formatDate(op.publishedAt)}</p>
                  ) : null}
                  <CardDetails text={op.summary || 'Official notification'} tamil={tamil} />
                  <div className="card-foot">
                    <a href={op.isFeedItem ? op.sourceUrl || op.applyUrl : op.applyUrl} target="_blank" rel="noopener noreferrer">
                      {op.isFeedItem ? t('Original Article') : t('Official Link')} <ExternalLink size={13} />
                    </a>
                  </div>
                </article>
              ))}
              {!initialLoading && !filteredOpportunities.length && (
                <p className="muted">
                  {opportunities.length
                    ? t('No jobs or exam notifications match this filter.')
                    : t('No jobs or exam notifications are available right now. Admin-published entries and optional live RSS feeds will appear here automatically.')}
                </p>
              )}
            </div>
            <Pagination t={t} {...pagedOpportunities} label={t("Opportunities pagination")} />
            {opportunityFeed.configured && (
              <p className="muted" style={{ marginTop: 12 }}>
                {t("Jobs & Exams feed items are keyword-filtered and labelled separately from admin-published notifications.")}
                {opportunityFeed.lastSuccessAt ? ` Last feed refresh: ${formatDate(opportunityFeed.lastSuccessAt)}.` : ''}
                {opportunityFeed.errorCount ? ' Some external feed sources could not be reached; admin entries are still shown.' : ''}
              </p>
            )}
          </section>
        )}

        {/* PHASE 7: SCIENCE JOURNALS DIRECTORY */}
        {activeView === 'journals' && (
          <section className="section section-alt" id="journals">
            <div className="section-head">
              <div>
                <p className="eyebrow">{t("SCIENCE JOURNALS & RESEARCH RESOURCES")}</p>
                <h2>{t("Journal Directory")}</h2>
              </div>
              <div className="search-box">
                <Search size={16} />
                <input
                  type="search"
                  value={journalQuery}
                  onChange={(e) => setJournalQuery(e.target.value)}
                  placeholder={t("Search journals...")}
                  aria-label={t("Search journals")}
                />
              </div>
            </div>
            {currentUser ? <div id="journal-submission"><JournalSubmission t={t} request={memberRequest} apiBase={API} onPublished={() => loadAllData(articleQuery)} /></div> :
              <div className="signin-prompt"><button type="button" className="btn primary" onClick={openMemberLogin}>{t("Sign in to publish a journal article")}</button></div>}
            <div className="filter-bar">
              {['All', 'Indian', 'International', 'Open-Access', 'Research Report', 'Educational Resource'].map((sc) => (
                <button
                  key={sc}
                  type="button"
                  className={journalScope === sc ? 'filter-chip active' : 'filter-chip'}
                  onClick={() => setJournalScope(sc)}
                >
                  {t(sc)}
                </button>
              ))}
            </div>
            <div className="grid-3">
              {initialLoading ? (
                <LoadingNotice label={t("Loading journal directory…")} />
              ) : pagedJournals.pageItems.map((j) => (
                <article className="card" key={j._id}>
                  <span className="tag">{t(j.scope)} · {t(j.accessType || 'Access info')}{j.isFeedItem ? ' · OpenAlex Live Index' : ''}</span>
                  <h3>{j.name}</h3>
                  <p><strong>{t("Publisher:")}</strong> {j.publisher}</p>
                  <p><strong>{t("Discipline:")}</strong> {j.discipline}</p>
                  {j.issn ? <p><strong>{t("ISSN:")}</strong> {j.issn}</p> : null}
                  <CardDetails text={j.description} tamil={tamil} />
                  <div className="card-foot">
                    <span>{j.isFeedItem ? t('Live OpenAlex record') : t('Verified Reference')}</span>
                    <a href={j.url} target="_blank" rel="noopener noreferrer">{t("Visit Journal")} <ExternalLink size={13} /></a>
                  </div>
                </article>
              ))}
              {!initialLoading && !filteredJournals.length && (
                <p className="muted">
                  {journals.length
                    ? t('No journals match this filter.')
                    : t('No journal entries available yet. OpenAlex live indexing refreshes automatically, and admins can add verified journal records.')}
                </p>
              )}
            </div>
            <Pagination t={t} {...pagedJournals} label={t("Journals pagination")} />
          </section>
        )}

        {/* PHASE 9: COMMUNITY & POST VERIFICATION */}
        {activeView === 'community' && (
          <section className="section" id="community">
            <div className="section-head">
              <div>
                <p className="eyebrow">{t("SCIENCE COMMUNITY & MODERATION")}</p>
                <h2>{t("Educational Posts & Discussions")}</h2>
                <p className="muted">{t("Posts appear here after automatic word and text-overlap checks.")}</p>
              </div>
            </div>

            {currentUser ? (<form className="form-card" id="community-post-form" onSubmit={createCommunityPost}>
              <h3>{t("Start a Science Discussion or Share an Educational Post")}</h3>
              <div className="form-grid">
                <label>
                  {t("Title")}
                  <input required minLength={4} value={newPost.title} onChange={(e) => setNewPost({ ...newPost, title: e.target.value })} placeholder={t("Topic title...")} />
                </label>
                <label>
                  {t("Topic")}
                  <select value={newPost.topic} onChange={(e) => setNewPost({ ...newPost, topic: e.target.value })}>
                    <option value="General Science">{t("General Science")}</option>
                    <option value="Education">{t("Education")}</option>
                    <option value="Environment">{t("Environment")}</option>
                    <option value="Astronomy">{t("Astronomy")}</option>
                    <option value="Research">{t("Research")}</option>
                  </select>
                </label>
                <label className="wide">
                  {t("Post Content (Science, Research, Education)")}
                  <textarea required minLength={10} value={newPost.body} onChange={(e) => setNewPost({ ...newPost, body: e.target.value })} placeholder={t("Share an experiment observation, question, or educational resource...")} />
                </label>
              </div>
              {postFeedback && <p role={postFeedback.ok ? 'status' : 'alert'} className={postFeedback.ok ? 'ok-msg' : 'alert-msg'}>{postFeedback.text}</p>}
              <button type="submit" className="btn primary" style={{ marginTop: 12 }}>{t("Submit Post")}</button>
            </form>) : (
              <div className="signin-prompt"><button type="button" className="btn primary" onClick={openMemberLogin}>{t("Sign in to create a post")}</button></div>
            )}

            <div className="filter-bar">
              {['All', 'General Science', 'Education', 'Environment', 'Astronomy', 'Research'].map((tp) => (
                <button
                  key={tp}
                  type="button"
                  className={postTopic === tp ? 'filter-chip active' : 'filter-chip'}
                  onClick={() => setPostTopic(tp)}
                >
                  {t(tp)}
                </button>
              ))}
            </div>

            <div className="grid-2">
              {initialLoading ? (
                <LoadingNotice label={t("Loading community posts…")} />
              ) : pagedPosts.pageItems.map((post) => {
                const draft = commentDrafts[post._id] || { authorName: '', body: '' };
                const comments = Array.isArray(post.comments) ? post.comments : [];
                const commentsOpen = commentsModalPostId === post._id;
                return (
                  <article className="card" id={`post-${post._id}`} key={post._id}>
                    <div className="row-actions">
                      <span className="tag">{t(post.topic)}</span>
                      <span className="tag">{post.authorRole}</span>
                      {post.authorVerified ? <span className="tag"><CheckCircle2 size={12} /> {t("Verified")}</span> : null}
                    </div>
                    <h3>{post.title}</h3>
                    <CardDetails text={post.body} tamil={tamil} />
                    <p className="muted">{t("By")} {post.authorName} · {formatDate(post.createdAt)}</p>
                    <div className="row-actions">
                      <button
                        type="button"
                        className={`chip-btn like-btn${post.likedByMe ? ' active' : ''}`}
                        aria-pressed={Boolean(post.likedByMe)}
                        disabled={Boolean(likePending[post._id])}
                        onClick={() => likePost(post._id)}
                      >
                        <Heart size={13} fill={post.likedByMe ? 'currentColor' : 'none'} /> {post.likedByMe ? t('Liked') : t('Like')} ({post.likesCount || 0})
                      </button>
                      <button type="button" className="chip-btn" onClick={() => sharePost(post)}>
                        <Share2 size={13} /> {t("Share (")}{post.sharesCount || 0})
                      </button>
                      <button type="button" className="chip-btn" onClick={() => reportPost(post._id)}>
                        <Flag size={13} /> {t("Report")}
                      </button>
                      <button
                        type="button"
                        className={`chip-btn${commentsOpen ? ' active' : ''}`}
                        aria-haspopup="dialog"
                        aria-expanded={commentsOpen}
                        aria-controls={commentsOpen ? 'comments-modal' : undefined}
                        onClick={() => toggleComments(post._id)}
                      >
                        <MessageSquare size={13} /> {t("Comments (")}{comments.length})
                      </button>
                    </div>
                    {shareFeedback[post._id] && <p className="share-feedback" role="status">{shareFeedback[post._id]}</p>}
                    {currentUser ? (<form onSubmit={(e) => addPostComment(e, post._id)} className="row-actions" style={{ marginTop: 8 }}>
                      <input
                        type="text"
                        placeholder={t("Add a comment...")}
                        aria-label={`Add a comment to ${post.title}`}
                        value={draft.body}
                        onChange={(e) =>
                          setCommentDrafts((prev) => ({
                            ...prev,
                            [post._id]: { ...draft, body: e.target.value },
                          }))
                        }
                        style={{ flex: 1, minWidth: 160 }}
                      />
                      <button type="submit" className="chip-btn"><MessageSquare size={13} /> {t("Comment")}</button>
                    </form>) : (
              <button type="button" className="btn primary" style={{ marginTop: 8 }} onClick={openMemberLogin}>{t("Sign in to comment")}</button>
            )}
                  </article>
                );
              })}
            </div>
            <Pagination t={t} {...pagedPosts} label={t("Community posts pagination")} />

            {commentsModalPost && (
              <div
                className="modal-backdrop comments-modal-backdrop"
                onClick={(e) => {
                  if (e.target === e.currentTarget) setCommentsModalPostId(null);
                }}
              >
                <div
                  className="modal-card comments-modal"
                  id="comments-modal"
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby="comments-modal-title"
                >
                  <div className="comments-modal-head">
                    <div>
                      <p className="eyebrow">{t("COMMUNITY DISCUSSION")}</p>
                      <h3 id="comments-modal-title">{t("Comments (")}{(commentsModalPost.comments || []).length})</h3>
                      <p className="comments-modal-post-title">{commentsModalPost.title}</p>
                      <div className="comments-sort" role="group" aria-label={t("Sort comments")}>
                        <span className="comments-sort-label">{t("Sort:")}</span>
                        <button
                          type="button"
                          className={`comments-sort-btn${commentsSort === 'newest' ? ' active' : ''}`}
                          aria-pressed={commentsSort === 'newest'}
                          onClick={() => setCommentsSort('newest')}
                        >
                          {t("Newest")}
                        </button>
                        <button
                          type="button"
                          className={`comments-sort-btn${commentsSort === 'oldest' ? ' active' : ''}`}
                          aria-pressed={commentsSort === 'oldest'}
                          onClick={() => setCommentsSort('oldest')}
                        >
                          {t("Oldest")}
                        </button>
                      </div>
                    </div>
                    <button
                      type="button"
                      id="comments-modal-close"
                      className="comments-modal-close"
                      aria-label={t("Close comments")}
                      onClick={() => setCommentsModalPostId(null)}
                    >
                      <X size={18} />
                    </button>
                  </div>
                  <div className="comments-modal-body" tabIndex={0}>
                    {commentsModalList.length === 0 ? (
                      <p className="muted comments-empty">{t("No comments yet. Be the first to comment.")}</p>
                    ) : commentsModalList.map((c, index) => (
                      <div className="post-comment" key={c.id || c._id || `${c.authorName || 'member'}-${index}`}>
                        <div className="post-comment-meta">
                          <strong>{c.authorName}</strong>
                          {c.authorRole ? <span className="tag">{c.authorRole}</span> : null}
                          <span className="muted">· {formatDate(c.createdAt)}</span>
                        </div>
                        <p>{c.body}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </section>
        )}

        {/* PHASE 10 & 11: TNSF LIVE (separate page) & LEARN/QUIZ (separate page) */}
        {(activeView === 'live' || activeView === 'learn') && (
          <section className="section section-alt" id={activeView === 'live' ? 'live-page' : 'learn-page'}>
            <div className="section-head">
              <div>
                <p className="eyebrow">
                  {activeView === 'live' ? t('TNSF LIVE WEBINARS & SESSIONS') : t('EDUCATION THROUGH ENTERTAINMENT')}
                </p>
                <h2>
                  {activeView === 'live' ? t('TNSF Live Sessions & Registration') : t('Learn & Interactive Science Quiz')}
                </h2>
              </div>
            </div>

            <div>
              {activeView === 'live' && (
              <div className="card">
                <span className="tag"><Tv size={12} /> {t("TNSF LIVE SCHEDULE")}</span>
                <h3>{t("Sessions & Registration")}</h3>
                {initialLoading ? (
                  <LoadingNotice label={t("Loading live sessions…")} />
                ) : !liveSessions.length ? (
                  <p role="status">{tamil ? 'தற்போது திட்டமிடப்பட்ட அமர்வுகள் இல்லை.' : 'No sessions are scheduled right now.'}</p>
                ) : <div className="live-session-grid">{pagedLiveSessions.pageItems.map((s) => (
                  <article key={s._id} className="live-session-card">
                    <span className="tag">{s.sessionType}</span>
                    <h4>{s.title}</h4>
                    <p className="live-session-date"><Calendar size={17} aria-hidden="true" />
                      <time dateTime={s.scheduledAt}>{s.explicit ? sessionDate.formatRange(s.start, s.expires) : sessionDate.format(s.start)} IST</time>
                    </p>
                    <p>{t("Speaker:")} {s.speaker}</p>
                    <p className="muted">{s.attendeeCount || 0} {t("registered")}</p>
                    <div className="row-actions">
                      {s.streamUrl ? <a href={s.streamUrl} target="_blank" rel="noopener noreferrer">{t("Stream Link")}</a> : null}
                      {s.recordingUrl ? <a href={s.recordingUrl} target="_blank" rel="noopener noreferrer">{t("Recording")}</a> : null}
                    </div>
                  </article>
                ))}</div>}
                <Pagination t={t} {...pagedLiveSessions} label={t("Live sessions pagination")} />
                {liveSessions.length > 0 && (currentUser ? (<form onSubmit={registerLiveSession} className="form-grid" style={{ marginTop: 12 }}>
                  <label>
                    {t("Select Session")}
                    <select required value={regForm.sessionId} onChange={(e) => setRegForm({ ...regForm, sessionId: e.target.value })}>
                      <option value="">{t("Choose a session…")}</option>
                      {liveSessions.map((s) => <option key={s._id} value={s._id}>{s.title}</option>)}
                    </select>
                  </label>
                  <div className="wide">
                    {regMessage && <p className="ok-msg">{regMessage}</p>}
                    <button type="submit" className="btn primary">{t("Register for Session")}</button>
                  </div>
                </form>) : (
              <button type="button" className="btn primary" style={{ marginTop: 12 }} onClick={openMemberLogin}>{t("Sign in to register for a session")}</button>
            ))}
              </div>
              )}

              {activeView === 'learn' && (
              <div className="card">
                <span className="tag"><Sparkles size={12} /> {t("EDUCATION THROUGH ENTERTAINMENT")}</span>
                <h3>{t("Interactive Science Concept Quiz")}</h3>
                {SCIENCE_QUIZ_QUESTIONS.map((q) => {
                  const chosen = quizAnswers[q.id];
                  const answered = typeof chosen === 'number';
                  const correct = chosen === q.answerIndex;
                  return (
                    <div key={q.id} style={{ padding: '10px 0', borderBottom: '1px solid #eef2f6' }}>
                      <span className="tag">{t(q.topic)}</span>
                      <p><strong>{t(q.question)}</strong></p>
                      <div className="row-actions">
                        {q.options.map((opt, idx) => (
                          <button
                            key={opt}
                            type="button"
                            className={chosen === idx ? 'filter-chip active' : 'filter-chip'}
                            onClick={() => setQuizAnswers((prev) => ({ ...prev, [q.id]: idx }))}
                          >
                            {t(opt)}
                          </button>
                        ))}
                      </div>
                      {answered && (
                        <p className={correct ? 'ok-msg' : 'alert-msg'}>
                          {correct ? t('Correct! ') : t('Not quite. ')}{t(q.explanation)}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
              )}
            </div>
          </section>
        )}

        {/* PHASE 12 & 13: SHORT EDUCATIONAL VIDEOS (separate page) & CONTESTS (separate page) */}
        {(activeView === 'videos' || activeView === 'contests') && (
          <section className="section" id={activeView === 'videos' ? 'videos-page' : 'contests-page'}>
            <div className="section-head">
              <div>
                <p className="eyebrow">
                  {activeView === 'videos' ? t('SHORT EDUCATIONAL VIDEOS') : t('EDUCATIONAL VIDEO CONTESTS')}
                </p>
                <h2>
                  {activeView === 'videos' ? t('Short Educational Video Feed & YouTube Submissions') : t('Educational Video Contests & Leaderboard')}
                </h2>
                <p className="muted">{t("Videos publish when their title and description pass the text checks. Only YouTube links are accepted; audio and footage are outside the scope of these checks.")}</p>
              </div>
            </div>

            {activeView === 'videos' && (<>
            {currentUser ? (<form className="form-card" id="video-submit-form" onSubmit={submitShortVideo}>
              <h3>{t("Submit an Educational Short Video (YouTube Link)")}</h3>
              <div className="form-grid">
                <label>
                  {t("Video Title")}
                  <input required minLength={3} value={videoUpload.title} onChange={(e) => setVideoUpload({ ...videoUpload, title: e.target.value })} />
                </label>
                <label>
                  {t("Category")}
                  <select value={videoUpload.category} onChange={(e) => setVideoUpload({ ...videoUpload, category: e.target.value })}>
                    <option value="Physics">{t("Physics")}</option>
                    <option value="Chemistry">{t("Chemistry")}</option>
                    <option value="Biology">{t("Biology")}</option>
                    <option value="Space & Astronomy">{t("Space & Astronomy")}</option>
                    <option value="Experiments">{t("Experiments")}</option>
                  </select>
                </label>
                <label>
                  {t("Contest (Optional)")}
                  <select value={videoUpload.contestId} onChange={(e) => setVideoUpload({ ...videoUpload, contestId: e.target.value })}>
                    <option value="">{t("General Short Video")}</option>
                    {contests.map((c) => <option key={c._id} value={c._id}>{c.title}</option>)}
                  </select>
                </label>
                <label>
                  {t("YouTube Video Link")}
                  <input required type="url" placeholder={t("https://www.youtube.com/watch?v=...")} value={videoUpload.videoUrl} onChange={(e) => setVideoUpload({ ...videoUpload, videoUrl: e.target.value })} />
                </label>
                <label className="wide">
                  {t("Description")}
                  <textarea value={videoUpload.description} onChange={(e) => setVideoUpload({ ...videoUpload, description: e.target.value })} placeholder={t("Explain what learners will observe...")} />
                </label>
              </div>
              {videoFeedback && <p role={videoFeedback.ok ? 'status' : 'alert'} className={videoFeedback.ok ? 'ok-msg' : 'alert-msg'}>{videoFeedback.text}</p>}
              <button type="submit" className="btn primary" style={{ marginTop: 12 }}><Upload size={15} /> {t("Submit Video")}</button>
            </form>) : (
              <div className="signin-prompt"><button type="button" className="btn primary" onClick={openMemberLogin}>{t("Sign in to submit a video")}</button></div>
            )}

            <div className="filter-bar">
              {['All', 'Physics', 'Chemistry', 'Biology', 'Space & Astronomy', 'Experiments'].map((c) => (
                <button
                  key={c}
                  type="button"
                  className={videoCategory === c ? 'filter-chip active' : 'filter-chip'}
                  onClick={() => setVideoCategory(c)}
                >
                  {t(c)}
                </button>
              ))}
            </div>

            <div className="grid-3">
              {initialLoading ? (
                <LoadingNotice label={t("Loading short videos…")} />
              ) : pagedVideos.pageItems.map((v) => (
                <article className="card" key={v._id}>
                  <span className="tag"><Video size={12} /> {t(v.category)} · {v.creatorRole}</span>
                  <h3>{v.title}</h3>
                  <CardDetails text={v.description} tamil={tamil} />
                  <p className="muted">{t("By")} {v.creatorName} · {formatDate(v.createdAt)}</p>
                  <div className="row-actions">
                    <a href={v.videoUrl.startsWith('/uploads/') ? `${API.replace(/\/api$/, '')}${v.videoUrl}` : v.videoUrl} target="_blank" rel="noopener noreferrer" className="chip-btn">
                      {t("Watch / Link")} <ExternalLink size={12} />
                    </a>
                    <button
                      type="button"
                      className="chip-btn"
                      onClick={async () => {
                        await memberRequest(`${API}/videos/${v._id}/like`, { method: 'POST' });
                        loadAllData(articleQuery);
                      }}
                    >
                      <Heart size={12} /> ({v.likesCount || 0})
                    </button>
                    <button
                      type="button"
                      className="chip-btn"
                      onClick={async () => {
                        await memberRequest(`${API}/videos/${v._id}/share`, { method: 'POST' });
                        loadAllData(articleQuery);
                      }}
                    >
                      <Share2 size={12} /> ({v.sharesCount || 0})
                    </button>
                    <button
                      type="button"
                      className="chip-btn"
                      onClick={async () => {
                        if (!currentUser) return openMemberLogin();
                        const reason = window.prompt('Reason for reporting this video:');
                        if (reason && reason.trim().length >= 3) {
                          const res = await memberRequest(`${API}/videos/${v._id}/report`, {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ reason: reason.trim() }),
                          });
                          if (res.ok) window.alert('Report submitted.');
                          else if (res.status !== 401) window.alert('Report failed. Please try again.');
                        }
                      }}
                    >
                      <Flag size={12} /> {t("Report")}
                    </button>
                  </div>
                </article>
              ))}
            </div>
            <Pagination t={t} {...pagedVideos} label={t("Short videos pagination")} />
            </>)}

            {/* CONTESTS & LEADERBOARD */}
            {activeView === 'contests' && (
            <>
            <RankingBoard t={t}
              id="video-ranking"
              title="Most Liked & Shared Short Videos"
              legend="Ranked by total likes + shares"
              rows={videoTopRanking}
              meta={(v) => `${v.creatorName} · ${v.category}`}
            />
            <RankingBoard t={t}
              id="community-ranking"
              title="Most Liked & Shared Community Posts"
              legend="Ranked by total likes + shares"
              rows={communityTopRanking}
              meta={(p) => `${p.authorName} · ${p.topic}`}
            />
            <p className="muted" style={{ marginBottom: 12 }}>
              {t('To enter a contest, submit a YouTube short video from the Short Videos page and select the contest there.')}{' '}
              <button type="button" className="chip-btn" onClick={() => navigateView('videos')}>{t('Go to Short Videos')} <ArrowUpRight size={12} /></button>
            </p>
            </>
            )}
          </section>
        )}

        {/* PROGRAMS PAGE */}
        {activeView === 'programs' && (
          <>
          <section className="section" id="programs-page">
            <div className="section-head">
              <div>
                <p className="eyebrow">{t("TNSF PROGRAMS & ACTIVITIES")}</p>
                <h2>{t("Science Programs")}</h2>
                <p className="muted">{t("Workshops, talent tests, science camps, teacher training and other programs. Download brochures and register through official links.")}</p>
              </div>
              <div className="search-box">
                <Search size={16} />
                <input
                  type="search"
                  value={programQuery}
                  onChange={(e) => setProgramQuery(e.target.value)}
                  placeholder={t("Search programs...")}
                  aria-label={t("Search programs")}
                />
              </div>
            </div>
            <div className="filter-bar">
              {programCategories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  className={programCategory === cat ? 'filter-chip active' : 'filter-chip'}
                  onClick={() => setProgramCategory(cat)}
                >
                  {t(cat)}
                </button>
              ))}
            </div>
            <div className="grid-3">
              {initialLoading ? (
                <LoadingNotice label={t("Loading programs…")} />
              ) : pagedPrograms.pageItems.map((p) => (
                <article className="card program-card" key={p._id}>
                  {p.coverImageUrl && (
                    <img className="card-cover" src={assetUrl(p.coverImageUrl)} alt={p.title} loading="lazy" />
                  )}
                  <span className="tag">{t(p.category || 'Science Program')}</span>
                  <h3>{t(p.title)}</h3>
                  <p className="meta-line"><MapPin size={13} /> {t(p.location || 'Coimbatore')}</p>
                  <p className="meta-line"><Calendar size={13} /> {formatDateRange(p.startDate, p.endDate)}</p>
                  <CardDetails text={p.summary} details={p.description} tamil={tamil} />
                  <div className="card-foot">
                    <span>{p.attachmentUrl ? t('Brochure available') : t('Program details')}</span>
                    <div className="row-actions">
                      {p.attachmentUrl && (
                        <a className="chip-btn" href={assetUrl(p.attachmentUrl)} target="_blank" rel="noopener noreferrer">
                          <Download size={13} /> {t("Brochure")}
                        </a>
                      )}
                      {p.externalUrl && (
                        <a className="chip-btn" href={p.externalUrl} target="_blank" rel="noopener noreferrer">
                          {t("Register / Details")} <ExternalLink size={12} />
                        </a>
                      )}
                    </div>
                  </div>
                </article>
              ))}
            </div>
            <Pagination t={t} {...pagedPrograms} label={t("Programs pagination")} />
            {!initialLoading && !filteredPrograms.length && (
              <p className="muted">{t("No programs match your search yet. Programs added by administrators will appear here.")}</p>
            )}
          </section>
          <section id="magazines" className="section section-alt">
            <div className="section-head">
              <div>
                <p className="eyebrow">{t("MAGAZINES, SUBSCRIPTIONS & ACTIVITIES")}</p>
                <h2>{t("Periodicals & Statewide Programs")}</h2>
              </div>
              <a className="btn ghost" href="/shop#magazines">
                {t("Magazines & subscriptions")} <ArrowUpRight size={15} />
              </a>
            </div>
            <div className="grid-3">
              {MAGAZINES.map((mag) => (
                <div className="card" key={mag.id}>
                  <span className="tag">{t(mag.language)} · {t(mag.audience)}</span>
                  <h3>{mag.name}</h3>
                  <CardDetails text={mag.note} tamil={tamil} />
                  <div className="card-foot">
                    <span>{t("Periodical")}</span>
                    <a href={mag.url}>{t("View on TNSF")} <ExternalLink size={13} /></a>
                  </div>
                </div>
              ))}
            </div>
            <div className="grid-2" style={{ marginTop: 18 }}>
              {ACTIVITIES.map((act) => (
                <div className="card" key={t(act.title)}>
                  <span className="tag">{t("ACTIVITY & BOOKS")}</span>
                  <h3>{t(act.title)}</h3>
                  <CardDetails text={t(act.description)} tamil={tamil} />
                  <div className="card-foot">
                    <span>{t("TNSF Program")}</span>
                    <a href={act.url} target="_blank" rel="noopener noreferrer">{t("View Details")} <ExternalLink size={13} /></a>
                  </div>
                </div>
              ))}
            </div>
          </section>
          </>
        )}

        {/* STUDENT PROJECTS PAGE */}
        {activeView === 'projects' && (
          <section className="section" id="projects-page">
            <div className="section-head">
              <div>
                <p className="eyebrow">{t("STUDENT SCIENCE SHOWCASE")}</p>
                <h2>{t("Student Projects")}</h2>
                <p className="muted">{t("Science projects, working models and research ideas created by students across Coimbatore and Tamil Nadu.")}</p>
              </div>
              <div className="search-box">
                <Search size={16} />
                <input
                  type="search"
                  value={projectQuery}
                  onChange={(e) => setProjectQuery(e.target.value)}
                  placeholder={t("Search student projects...")}
                  aria-label={t("Search student projects")}
                />
              </div>
            </div>
            <div className="filter-bar">
              {projectCategories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  className={projectCategory === cat ? 'filter-chip active' : 'filter-chip'}
                  onClick={() => setProjectCategory(cat)}
                >
                  {t(cat)}
                </button>
              ))}
            </div>
            <div className="grid-3">
              {initialLoading ? (
                <LoadingNotice label={t("Loading student projects…")} />
              ) : pagedProjects.pageItems.map((p) => (
                <article className="card project-card" key={p._id}>
                  {p.coverImageUrl && (
                    <img className="card-cover" src={assetUrl(p.coverImageUrl)} alt={p.title} loading="lazy" />
                  )}
                  <span className="tag">{t(p.category || 'Science')}{p.projectYear ? ` · ${p.projectYear}` : ''}</span>
                  <h3>{t(p.title)}</h3>
                  {p.students && <p><strong>{t("Student(s):")}</strong> {p.students}</p>}
                  {(p.school || p.district) && (
                    <p className="meta-line"><Building2 size={13} /> {[p.school, p.district].filter(Boolean).join(', ')}</p>
                  )}
                  {p.classLevel && <p><strong>{t("Class / Grade:")}</strong> {p.classLevel}</p>}
                  {p.mentor && <p><strong>{t("Mentor:")}</strong> {p.mentor}</p>}
                  <CardDetails text={p.summary} details={p.description} tamil={tamil} />
                  {(p.attachmentUrl || p.externalUrl) && (
                    <div className="card-foot">
                      <span>{t("Project resources")}</span>
                      <div className="row-actions">
                        {p.attachmentUrl && (
                          <a className="chip-btn" href={assetUrl(p.attachmentUrl)} target="_blank" rel="noopener noreferrer">
                            <FileText size={13} /> {t("Project File")}
                          </a>
                        )}
                        {p.externalUrl && (
                          <a className="chip-btn" href={p.externalUrl} target="_blank" rel="noopener noreferrer">
                            {t("View Project")} <ExternalLink size={12} />
                          </a>
                        )}
                      </div>
                    </div>
                  )}
                </article>
              ))}
            </div>
            <Pagination t={t} {...pagedProjects} label={t("Student projects pagination")} />
            {!initialLoading && !filteredProjects.length && (
              <p className="muted">{t("No student projects match your search yet. Projects added by administrators will appear here.")}</p>
            )}
          </section>
        )}

        {/* PRESS RELEASES PAGE */}
        {activeView === 'press' && (
          <section className="section" id="press-page">
            <div className="section-head">
              <div>
                <p className="eyebrow">{t("TNSF IN THE NEWS")}</p>
                <h2>{t("Press Releases")}</h2>
                <p className="muted">{t("Official TNSF announcements and news coverage from live verified sources, plus admin-published press releases.")}</p>
              </div>
              <div className="search-box">
                <Search size={16} />
                <input
                  type="search"
                  value={pressQuery}
                  onChange={(e) => setPressQuery(e.target.value)}
                  placeholder={t("Search press releases, news, sources...")}
                  aria-label={t("Search press releases")}
                />
              </div>
            </div>

            {selectedPress && (
              <article className="card press-detail">
                <div className="row-actions" style={{ justifyContent: 'space-between' }}>
                  <span className="tag"><Megaphone size={12} /> {selectedPress.category || 'Press Release'}</span>
                  <button type="button" className="chip-btn" onClick={() => setSelectedPressSlug(null)}>
                    <ChevronLeft size={13} /> {t("Back to all releases")}
                  </button>
                </div>
                <h2>{selectedPress.title}</h2>
                <p className="muted">
                  {formatDate(selectedPress.publishedAt)} · {selectedPress.location || 'Coimbatore'}
                </p>
                {selectedPress.coverImageUrl && (
                  <img className="press-cover" src={assetUrl(selectedPress.coverImageUrl)} alt={selectedPress.title} loading="lazy" />
                )}
                {selectedPress.summary && <p className="lead">{selectedPress.summary}</p>}
                <div className="press-body" style={{ whiteSpace: 'pre-wrap' }}>{selectedPress.body}</div>
                <div className="card-foot">
                  <span>{t("Official TNSF Coimbatore press release")}</span>
                  {selectedPress.attachmentUrl && (
                    <a className="chip-btn" href={assetUrl(selectedPress.attachmentUrl)} target="_blank" rel="noopener noreferrer">
                      <Download size={13} /> {t("Download PDF")}
                    </a>
                  )}
                </div>
              </article>
            )}

            <div className="filter-bar">
              {pressCategories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  className={pressCategory === cat ? 'filter-chip active' : 'filter-chip'}
                  onClick={() => setPressCategory(cat)}
                >
                  {t(cat)}
                </button>
              ))}
            </div>
            <div className="grid-3">
              {initialLoading ? (
                <LoadingNotice label={t("Loading press releases…")} />
              ) : pagedPress.pageItems.map((p) => (
                <article className="card press-card" key={p._id}>
                  {p.coverImageUrl && (
                    <img className="card-cover" src={assetUrl(p.coverImageUrl)} alt={p.title} loading="lazy" />
                  )}
                  <span className="tag">{t(p.category || 'Science Forum Activity')}{p.isFeedItem ? ' · Live Feed' : ''}</span>
                  <h3>{t(p.title)}</h3>
                  <p className="meta-line">
                    <Calendar size={13} /> {formatDate(p.publishedAt)} · {p.isFeedItem
                      ? <><Newspaper size={12} /> {p.sourceName || 'Live feed'}</>
                      : <><MapPin size={12} /> {t(p.location || 'Coimbatore')}</>}
                  </p>
                  <CardDetails text={p.summary || p.body} tamil={tamil} />
                  <div className="card-foot">
                    <span>{p.isFeedItem ? `Live feed · ${p.sourceName || 'External source'}` : t('Press release')}</span>
                    <div className="row-actions">
                      {p.isFeedItem ? (
                        <a className="chip-btn" href={p.sourceUrl} target="_blank" rel="noopener noreferrer">
                          {t("Read Original")} <ExternalLink size={12} />
                        </a>
                      ) : (
                        <button type="button" className="chip-btn" onClick={() => { setSelectedPressSlug(p.slug); window.scrollTo(0, 0); }}>
                          {t("Read Full Release")} <ArrowUpRight size={12} />
                        </button>
                      )}
                      {p.attachmentUrl && (
                        <a className="chip-btn" href={assetUrl(p.attachmentUrl)} target="_blank" rel="noopener noreferrer">
                          <Download size={12} /> PDF
                        </a>
                      )}
                    </div>
                  </div>
                </article>
              ))}
            </div>
            <Pagination t={t} {...pagedPress} label={t("Press releases pagination")} />
            {!initialLoading && !filteredPress.length && (
              <p className="muted">
                {pressReleases.length
                  ? t('No press releases match this filter.')
                  : t('No press releases published yet. Check back soon for TNSF activity updates.')}
              </p>
            )}
            {pressFeed.configured && (
              <p className="muted" style={{ marginTop: 12 }}>
                {t("Live press announcements and news coverage are fetched from external sources and labelled separately from admin-published releases.")}
                {pressFeed.lastSuccessAt ? ` Last feed refresh: ${formatDate(pressFeed.lastSuccessAt)}.` : ''}
                {pressFeed.errorCount ? ' Some external feed sources could not be reached; admin entries are still shown.' : ''}
              </p>
            )}
          </section>
        )}

        {/* ROLE DIRECTORY & CONTACT */}
        {activeView !== 'academy' && activeView !== 'shop' && <section id="contact" className="section section-alt">
          <div className="grid-2">
            <div className="card">
              <span className="tag"><Users size={12} /> {t("SIX-ROLE ACCESS MODEL")}</span>
              <h3>{t("Platform Account Roles")}</h3>
              <p className="muted">{t("Public sign-up supports Student, Teacher / Educator, Researcher / Scientist, and Educationalist. Admin and Super Admin accounts are restricted.")}</p>
              {ROLE_CAPABILITIES.map((r) => (
                <div key={r.role} style={{ padding: '6px 0', borderBottom: '1px solid #eef2f6', fontSize: 13 }}>
                  <strong>{t(r.label)}:</strong> {t(r.permissions)}
                </div>
              ))}
            </div>

            <div className="card">
              <span className="tag"><Compass size={12} /> {t("OFFICIAL CONTACT")}</span>
              <h3>{t("TNSF State Centre contact (district contact pending verification)")}</h3>
              <p><strong>{t("Address:")}</strong> {OFFICIAL_TNSF.address}</p>
              <p><strong>{t("Phone:")}</strong> {OFFICIAL_TNSF.phone}</p>
              <p><strong>{t("Email:")}</strong> {OFFICIAL_TNSF.email} · {OFFICIAL_TNSF.stateCenterEmail}</p>
              <div className="row-actions" style={{ marginTop: 10 }}>
                <a className="btn primary" href={OFFICIAL_TNSF.homeUrl} target="_blank" rel="noopener noreferrer">
                  {t("Visit tnsf.co.in")} <ExternalLink size={15} />
                </a>
                <a className="btn ghost" href={OFFICIAL_TNSF.subscriptionsUrl} target="_blank" rel="noopener noreferrer">
                  {t("Magazines & Subscriptions")} <ExternalLink size={15} />
                </a>
              </div>
            </div>
          </div>
        </section>}
      </main>

      <footer>
        <div className="footer-grid">
          <div>
            <h3>{tamil ? OFFICIAL_TNSF.nameTa : OFFICIAL_TNSF.nameEn}</h3>
            {!showLanguage && <p className="tamil" lang="ta">{OFFICIAL_TNSF.nameTa} · {OFFICIAL_TNSF.taglineTa}</p>}
            <p>{t("State centre:")} {OFFICIAL_TNSF.address}</p>
          </div>
          <div>
            <h3>{t("Official Reference Links")}</h3>
            <a href="/shop">{t("TNSF Coimbatore Bookshop")}</a>
            <a href={OFFICIAL_TNSF.homeUrl} target="_blank" rel="noopener noreferrer">{t("TNSF Official Website")}</a>
            <a href={OFFICIAL_TNSF.subscriptionsUrl} target="_blank" rel="noopener noreferrer">{t("Magazines & Subscriptions")}</a>
            <a href={OFFICIAL_TNSF.publicationsUrl} target="_blank" rel="noopener noreferrer">{t("Publications")}</a>
            <a href={OFFICIAL_TNSF.talentTestUrl} target="_blank" rel="noopener noreferrer">{t("Thulir Talent Test")}</a>
          </div>
          <div>
            <h3>{t("Contact Channels")}</h3>
            <p>{t("Phone:")} {OFFICIAL_TNSF.phone}</p>
            <p>{t("Email:")} {OFFICIAL_TNSF.email}</p>
            <p>{t("State Center:")} {OFFICIAL_TNSF.stateCenterEmail}</p>
          </div>
        </div>
        <div className="footer-bottom">
          <span>© {new Date().getFullYear()} {tamil ? OFFICIAL_TNSF.nameTa : OFFICIAL_TNSF.nameEn} {t("Platform")}</span>
        </div>
      </footer>

      {/* AUTHENTICATION MODAL (LOGIN / REGISTER / FORGOT / RESET) */}
      {authOpen && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={t("Member Authentication")}>
          <div className="modal-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2 style={{ margin: 0, color: 'var(--navy)' }}>
                {authMode === 'login' && t('Member Sign In')}
                {authMode === 'register' && t('Create Member Account')}
                {authMode === 'forgot' && t('Forgot Password')}
                {authMode === 'reset' && t('Reset Password')}
              </h2>
              <button type="button" aria-label={t("Close sign-in dialog")} className="chip-btn" onClick={() => setAuthOpen(false)}><X size={15} /></button>
            </div>

            <div className="row-actions" style={{ margin: '12px 0' }}>
              <button type="button" className={authMode === 'login' ? 'filter-chip active' : 'filter-chip'} onClick={() => setAuthMode('login')}>{t("Sign In")}</button>
              <button type="button" className={authMode === 'register' ? 'filter-chip active' : 'filter-chip'} onClick={() => setAuthMode('register')}>{t("Register")}</button>
              <button type="button" className={authMode === 'forgot' ? 'filter-chip active' : 'filter-chip'} onClick={() => setAuthMode('forgot')}>{t("Forgot Password")}</button>
              <button type="button" className={authMode === 'reset' ? 'filter-chip active' : 'filter-chip'} onClick={() => setAuthMode('reset')}>{t("Reset Token")}</button>
            </div>

            <form onSubmit={handleAuthSubmit} className="form-grid">
              {authMode === 'register' && (
                <>
                  <label className="wide">
                    {t("Full Name")}
                    <input required value={authForm.name} onChange={(e) => setAuthForm({ ...authForm, name: e.target.value })} />
                  </label>
                  <label>
                    {t("Role")}
                    <select value={authForm.role} onChange={(e) => setAuthForm({ ...authForm, role: e.target.value })}>
                      <option value="student">{t("Student")}</option>
                      <option value="teacher">{t("Teacher / Educator")}</option>
                      <option value="researcher">{t("Researcher / Scientist")}</option>
                      <option value="educationalist">{t("Educationalist")}</option>
                    </select>
                  </label>
                  <label>
                    {t("District")}
                    <input value={authForm.district} onChange={(e) => setAuthForm({ ...authForm, district: e.target.value })} placeholder={t("e.g., Chennai, Madurai")} />
                  </label>
                  <label className="wide">
                    {t("Institution / Affiliation")}
                    <input value={authForm.institution} onChange={(e) => setAuthForm({ ...authForm, institution: e.target.value })} />
                  </label>
                  <label className="wide">
                    {t("Qualifications / Research Focus")}
                    <input value={authForm.qualifications} onChange={(e) => setAuthForm({ ...authForm, qualifications: e.target.value })} />
                  </label>
                </>
              )}

              {(authMode === 'login' || authMode === 'register' || authMode === 'forgot') && (
                <label className="wide">
                  {t("Email Address")}
                  <input type="email" required value={authForm.email} onChange={(e) => setAuthForm({ ...authForm, email: e.target.value })} />
                </label>
              )}

              {(authMode === 'login' || authMode === 'register') && (
                <label className="wide">
                  {t("Password")}
                  <input type="password" required minLength={authMode === 'register' ? 8 : 1} value={authForm.password} onChange={(e) => setAuthForm({ ...authForm, password: e.target.value })} />
                </label>
              )}

              {authMode === 'reset' && (
                <>
                  <label className="wide">
                    {t("Reset Token")}
                    <input required value={authForm.resetToken} onChange={(e) => setAuthForm({ ...authForm, resetToken: e.target.value })} />
                  </label>
                  <label className="wide">
                    {t("New Password (min 8 characters)")}
                    <input type="password" required minLength={8} value={authForm.newPassword} onChange={(e) => setAuthForm({ ...authForm, newPassword: e.target.value })} />
                  </label>
                </>
              )}

              <div className="wide">
                {authStatus.error && <p className="alert-msg"><AlertTriangle size={14} /> {authStatus.error}</p>}
                {authStatus.info && <p className="ok-msg">{authStatus.info}</p>}
                {authStatus.previewToken && (
                  <p className="banner-notice">{t("Dev/Staging token preview:")} <code>{authStatus.previewToken}</code></p>
                )}
                <button type="submit" className="btn primary" style={{ width: '100%' }}>
                  {authMode === 'login' && t('Sign In')}
                  {authMode === 'register' && t('Create Account')}
                  {authMode === 'forgot' && t('Request Password Reset')}
                  {authMode === 'reset' && t('Update Password')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

createRoot(document.getElementById('root')).render(<App />);
