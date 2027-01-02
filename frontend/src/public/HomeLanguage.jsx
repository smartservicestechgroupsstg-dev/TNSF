import React, { useEffect, useState } from 'react';
import { Languages } from 'lucide-react';
import translations from './homeTamil.json';
import './home-language.css';

const preference = 'tnsf.home.language';
const original = text => text;
// Leave newly published text in its source language until a translation exists.
const translate = text => typeof text === 'string' && Object.hasOwn(translations, text)
  ? translations[text] : text;

export function useHomeLanguage(isHome) {
  const [language, setLanguage] = useState(() => {
    try { return localStorage.getItem(preference) === 'ta' ? 'ta' : 'en'; }
    catch { return 'en'; }
  });
  const tamil = isHome && language === 'ta';
  useEffect(() => {
    document.documentElement.lang = tamil ? 'ta' : 'en';
  }, [tamil]);

  function chooseLanguage(value) {
    setLanguage(value);
    try { localStorage.setItem(preference, value); }
    catch { /* The switch still works when browser storage is disabled. */ }
  }
  return { t: tamil ? translate : original, tamil, chooseLanguage };
}

export function HomeLanguage({ tamil, chooseLanguage }) {
  return <div role="group" aria-label={tamil ? 'முகப்பு மொழி' : 'Homepage language'} className="home-language">
    <Languages aria-hidden="true" size={17}/>
    <button type="button" lang="en" aria-pressed={!tamil} onClick={() => chooseLanguage('en')}>English</button>
    <button type="button" lang="ta" aria-pressed={tamil} onClick={() => chooseLanguage('ta')}>தமிழ்</button>
  </div>;
}
