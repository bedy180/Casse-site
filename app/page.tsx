'use client';
import { useEffect, useState } from 'react';
import GameEngine from '@/components/GameEngine';
import { gameCopy, type Language } from '@/lib/i18n';

const isLanguage = (v: string | null): v is Language => v === 'fr' || v === 'en' || v === 'ar';

export default function Home() {
  const [language, setLanguage] = useState<Language>('fr');

  useEffect(() => {
    try {
      const saved = localStorage.getItem('casse-lang');
      if (isLanguage(saved)) setLanguage(saved);
    } catch { /* storage is optional */ }
  }, []);

  useEffect(() => {
    const dir = language === 'ar' ? 'rtl' : 'ltr';
    document.documentElement.lang = language;
    document.documentElement.dir = dir;
    document.title = gameCopy[language].pageTitle;
    try { localStorage.setItem('casse-lang', language); } catch { /* storage is optional */ }
  }, [language]);

  return (
    <main id="site-shell" lang={language} dir={language === 'ar' ? 'rtl' : 'ltr'}>
      <GameEngine language={language} onLanguage={setLanguage} />
    </main>
  );
}
