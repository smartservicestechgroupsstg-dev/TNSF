import snapshot from './state-catalogue.json' with { type: 'json' };

// Only editorial additions live here. The state feed owns publication details.
const readers = {
  thulir: ['Children & Students', 'துளிர்'],
  'jantar-mantar': ['Students & Science Readers'],
  'vignana-siragu': ['Members & General Readers', 'விஞ்ஞான சிறகு'],
  'arivu-thenral': ['Women & Self-Help Groups', 'அறிவுத் தென்றல்'],
  vizhuthu: ['Teachers & Educators', 'விழுது'],
  'kuzhanthaikal-thulir': ['Early readers', 'குழந்தைகள் துளிர்'],
};
const aliases = {
  '2407': 'Moodanambikkaiyai Mooladhanamakki', '4456': 'Thulir Special Articles',
  '4519': 'Maulana Abul Kalam Azad', '2621': 'Kaiyettum Thoorathil Ilakku',
  '2408': 'Nalvazhvu Sevaikkana Urimai',
};

export function displayProduct(item) {
  if (item.subscription) {
    const [audience, tamil] = readers[item.id] || ['Science readers'];
    const title = item.title.replace(/-book(?= |$)/i, '').replace(/\s*–\s*விஞ்ஞான சிறகு$/, '');
    const bilingual = tamil && !title.includes(tamil) ? title + ' (' + tamil + ')' : title;
    return { ...item, title: bilingual, audience };
  }
  // Keep both parts searchable without repeating a transliteration in the title.
  const split = item.title.match(/^([A-Za-z][^\u0b80-\u0bff]*?)\s*[/–-]\s*([\u0b80-\u0bff].*)$/u);
  const title = split?.[2] || item.title;
  const alias = aliases[item.id] || split?.[1] || '';
  return { ...item, title, alias, sourceTitle: item.title };
}

export const updated = snapshot.updated;
export const products = snapshot.items.map((item, index) => ({
  ...displayProduct(item), index, price: item.reference ?? item.plans?.[0]?.price,
}));
export const statePlansUrl = 'https://tnsf.co.in/magazines-subscriptions/';
export const stateTerm = months => months % 12 === 0
  ? (months / 12) + (months === 12 ? ' year' : ' years')
  : term(months);
export const planSummary = plan => money(plan.price) + ' for ' + stateTerm(plan.months);
export const magazineInfo = item => [
  item.frequency ? (item.frequency === 'bimonthly' ? 'Every two months' : item.frequency[0].toUpperCase() + item.frequency.slice(1)) : null,
  ...(item.plans || []).map(plan => 'State plan · ' + planSummary(plan)),
].filter(Boolean).join(' · ') || 'TNSF publication';

export const money = value => value == null ? 'See TNSF' : '₹' + value.toLocaleString('en-IN');
export const term = months => months ? months + (months === 1 ? ' month' : ' months') : 'Term pending';
export const dateLabel = date => new Date(date).toLocaleDateString('en-IN', {
  timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric',
});
