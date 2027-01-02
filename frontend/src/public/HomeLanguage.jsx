import React, { useEffect, useState } from 'react';
import { Languages } from 'lucide-react';
import translations from './homeTamil.json';
import './home-language.css';

const preference = 'tnsf.home.language';
const original = text => text;
// Leave newly published text in its source language until a translation exists.
const translate = text => typeof text === 'string' && Object.hasOwn(translations, text)
  ? translations[text] : text;

export function useSiteLanguage(enabled) {
  const [language, setLanguage] = useState(() => {
    try { return localStorage.getItem(preference) === 'ta' ? 'ta' : 'en'; }
    catch { return 'en'; }
  });
  const tamil = enabled && language === 'ta';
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

export function LanguageButton({ tamil, chooseLanguage }) {
  const target = tamil ? 'en' : 'ta';
  return (
    <button
      type="button"
      className="home-language"
      lang={target}
      aria-label={tamil ? 'Switch to English' : 'தமிழ் மொழிக்கு மாறுக'}
      onClick={() => chooseLanguage(target)}
    >
      <Languages aria-hidden="true" size={17} />
      {tamil ? 'English' : 'தமிழ்'}
    </button>
  );
}
