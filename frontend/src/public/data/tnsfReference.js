import { products, magazineInfo, statePlansUrl } from '../../shop/catalogue.js';

export const OFFICIAL_TNSF = {
  nameEn: 'Tamil Nadu Science Forum (TNSF) – Coimbatore',
  nameTa: 'தமிழ்நாடு அறிவியல் இயக்கம் – கோயம்புத்தூர்',
  taglineTa: 'மக்களுக்கான அறிவியல்',
  taglineEn: 'Science for the People',
  phone: '044 28113630',
  email: 'tnsfcontact@gmail.com',
  stateCenterEmail: 'tnsfstatecenter@gmail.com',
  tttEmail: 'ttt.tnsf@gmail.com',
  address: '245, Avvai Shanmugam Salai, Pudupet, Gopalapuram, Chennai, Tamil Nadu 600086',
  homeUrl: 'https://tnsf.co.in/',
  subscriptionsUrl: 'https://tnsf.co.in/magazines-subscriptions/',
  publicationsUrl: 'https://tnsf.co.in/publications/',
  talentTestUrl: 'https://tnsf.co.in/thulir-talent-test/',
  quizUrl: 'https://tnsf.co.in/thulir-jantar-mantar-quiz/',
};

export const SUBCOMMITTEES = [
  { name: 'Education', focus: 'Classroom inquiry, learning enrichment, and school science initiatives', url: 'https://tnsf.co.in/' },
  { name: 'Environment', focus: 'Ecological awareness, sustainability, and environmental science programs', url: 'https://tnsf.co.in/' },
  { name: 'Science Communication', focus: 'Public outreach, popular science writing, and scientific temper', url: 'https://tnsf.co.in/' },
  { name: 'Youth for Science', focus: 'Engaging young learners and youth in scientific exploration', url: 'https://tnsf.co.in/' },
  { name: 'Samam', focus: 'Inclusive social and educational initiatives across communities', url: 'https://tnsf.co.in/' },
  { name: 'Health', focus: 'Public health literacy, medical awareness, and community wellness', url: 'https://tnsf.co.in/' },
];

export const MAGAZINES = products.filter(p => p.subscription).map(item => ({
  id: item.id, name: item.title, language: item.language, audience: item.audience,
  note: magazineInfo(item), url: item.plans?.length ? statePlansUrl : (item.link || statePlansUrl),
}));

export const ACTIVITIES = [
  {
    title: 'Thulir Talent Test',
    description: 'Annual science aptitude and talent test for school students across Tamil Nadu.',
    url: 'https://tnsf.co.in/thulir-talent-test/',
  },
  {
    title: 'Thulir / Jantar Mantar Quiz',
    description: 'Science quiz programs, hands-on experiments, and public science outreach.',
    url: 'https://tnsf.co.in/thulir-jantar-mantar-quiz/',
  },
  {
    title: "Children's Science Congress",
    description: 'Program encouraging young students to investigate local scientific questions.',
    url: 'https://tnsf.co.in/thulir-jantar-mantar-quiz/',
  },
  {
    title: 'Publications & Books',
    description: 'Books and resources across Astronomy, Science Education, History, Health, and Kids Stories.',
    url: 'https://tnsf.co.in/publications/',
  },
];

export const ROLE_CAPABILITIES = [
  { role: 'student', label: 'Student', permissions: 'Profile, educational posts, short videos, contests, live classes, quizzes, notifications' },
  { role: 'teacher', label: 'Teacher / Educator', permissions: 'Educator profile, qualification verification, lessons & videos, live classes, student guidance' },
  { role: 'researcher', label: 'Researcher / Scientist', permissions: 'Research profile, publications, scientific articles, discussions, discovery notes' },
  { role: 'educationalist', label: 'Educationalist', permissions: 'Academic articles, educational resources, webinars, videos' },
  { role: 'admin', label: 'Admin', permissions: 'User & role verification, moderation of posts/videos, contests, journals, notifications, jobs, live events' },
  { role: 'super_admin', label: 'Super Admin', permissions: 'Create Admin accounts, permissions, system settings, full module control, audit logs' },
];

export const SCIENCE_QUIZ_QUESTIONS = [
  {
    id: 'q1',
    topic: 'Astronomy',
    question: 'Why does a star twinkle when viewed from Earth’s surface, whereas a planet usually shines more steadily?',
    options: [
      'Stars emit pulsed radio waves while planets reflect sunlight evenly',
      'Stars act as point light sources refracted by turbulent atmospheric layers',
      'Planets have thicker magnetic shields that block atmospheric refraction',
    ],
    answerIndex: 1,
    explanation: 'Because stars are effectively point sources from Earth, density and temperature shifts in the atmosphere bend their light rapidly.',
  },
  {
    id: 'q2',
    topic: 'Physics',
    question: 'If you double the length of a simple pendulum (for small angles), what happens to its oscillation period?',
    options: [
      'It increases by a factor of √2 (about 1.41×)',
      'It doubles (2×)',
      'It stays unchanged',
    ],
    answerIndex: 0,
    explanation: 'For small amplitudes, T = 2π√(L/g), so doubling length L multiplies the period by √2.',
  },
  {
    id: 'q3',
    topic: 'Chemistry & Environment',
    question: 'Why is dissolved oxygen (DO) vital in freshwater lakes and rivers?',
    options: [
      'It prevents water from evaporating in summer',
      'It supports aerobic respiration in aquatic organisms and decomposition',
      'It increases the salinity of freshwater ecosystems',
    ],
    answerIndex: 1,
    explanation: 'Fish, macroinvertebrates, and beneficial aerobic microbes rely on dissolved oxygen to survive and recycle organic matter.',
  },
];
