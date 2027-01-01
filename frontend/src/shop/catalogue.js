import { MAGAZINES } from '../public/data/tnsfReference.js';

// State catalogue reference only. The server never bills these figures.
// https://tnsf.co.in/publications/ and https://tnsf.co.in/magazines-subscriptions/
const books = [
  ["2393", "உங்களுக்குத் தெரியுமா பகுதி 1", "Ungaluku Theriuma", 60, "2020/09/ungaluku-therima.jpg"],
  ["4453", "Jantar Mantar – Special Articles", "", 200, "2024/12/JANTAR-MANTAR-BOOK-WRAPPER_1.jpg"],
  ["3576", "துளிர் அறிவியல் கட்டுரைகள்", "Thulir Ariviyal Katturaikal", 150, "2024/12/Thulir-Wrapper.jpg"],
  ["2409", "மாரி எனும் குட்டிப் பையன்", "Mari Enum Kuddipaiyan", 65, "2024/12/WhatsApp-Image-2022-08-26-at-5.50.00-PM.jpeg"],
  ["2406", "எங்கள் தேசம்", "Engal Desam", 30, "2024/12/WhatsApp-Image-2022-08-26-at-5.50.24-PM.jpeg"],
  ["2407", "மூட நம்பிக்கையை மூலதனமாக்கி", "Moodanambikkaiyai Mooladhanamakki", 65, "2024/12/WhatsApp-Image-2022-08-26-at-5.49.59-PM-2.jpeg"],
  ["4456", "துளிர் – சிறப்புக் கட்டுரைகள்", "Thulir Special Articles", 200, "2024/12/thulir-imsc-60-fin-new-wrapper_1.jpg"],
  ["3444", "The Right to Health Care", "", 100, "2024/12/THE-RIGHT-TO-HEALTH-CARE-1-scaled-1.jpg"],
  ["2418", "மனிதன் மகத்தானவன்", "Manithan Mahathanavan", 30, "2020/09/manithan-mahathanavan.jpg"],
  ["4519", "இந்தியாவின் முதல் கல்வி அமைச்சர் மௌலானா அபுல் கலாம் ஆசாத்", "Maulana Abul Kalam Azad", 30, "2024/12/WhatsApp-Image-2023-11-03-at-22.04.21.jpeg"],
  ["2621", "கையெட்டும் தூரத்தில் இலக்கு", "Kaiyettum Thoorathil Ilakku", 65, "2024/12/WhatsApp-Image-2022-08-26-at-5.49.59-PM-1.jpeg"],
  ["2408", "நலவாழ்வு சேவைக்கான உரிமை", "Nalvazhvu Sevaikkana Urimai", 90, "2024/12/WhatsApp-Image-2023-08-31-at-22.01.56-e1733743675203.jpeg"],
];
const magazineIds = ['thulir', 'jantar-mantar', 'vignana-siragu', 'arivu-thenral', 'vizhuthu'];

export const products = [
  ...books.map(([id, title, alias, reference, image]) => ({
    id, title, alias, reference, language: alias ? 'Tamil' : 'English',
    cover: 'https://tnsf.co.in/wp-content/uploads/' + image,
  })),
  ...MAGAZINES.map(({ name, audience, language }, index) => ({
    id: magazineIds[index], title: name, audience, language, subscription: true,
  })),
];

export const preview = { mode: 'preview', revision: 0, shipping: null, prices: {} };
export const money = value => value == null ? 'Pending' : '₹' + value.toLocaleString('en-IN');
export const term = months => months ? months + (months === 1 ? ' month' : ' months') : 'Term pending';
export const dateLabel = date => new Date(date).toLocaleDateString('en-IN', {
  timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric',
});
export const maxQty = item => item.subscription ? 1 : 10;
