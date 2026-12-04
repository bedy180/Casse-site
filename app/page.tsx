'use client';
import { useState } from 'react';
import GameEngine from '@/components/GameEngine';
import type { Language } from '@/lib/i18n';

export default function Home() {
  const [language, setLanguage] = useState<Language>('fr');
  return <main id="site-shell" lang={language} dir={language === 'ar' ? 'rtl' : 'ltr'}><GameEngine language={language} onLanguage={setLanguage} /></main>;
}
