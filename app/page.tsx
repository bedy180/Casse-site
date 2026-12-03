'use client';
import { useState } from 'react';
import TargetSite from '@/components/TargetSite';
import GameEngine, { type Mode } from '@/components/GameEngine';
import type { Language, Theme } from '@/lib/i18n';
export default function Home() {
 const [language,setLanguage]=useState<Language>('fr');
 const [theme,setTheme]=useState<Theme>('dark');
 const [mode,setMode]=useState<Mode>('idle');
 const toggleTheme=()=>setTheme(t=>t==='dark'?'light':'dark');
 // The battlefield arena is always dark: a run (and its result screen) overrides the light theme.
 const inRun=mode==='playing'||mode==='paused';
 const siteTheme:Theme=inRun||mode==='won'||mode==='over'?'dark':theme;
 return <main id="site-shell" data-theme={siteTheme} lang={language} dir={language==='ar'?'rtl':'ltr'}><GameEngine mode={mode} setMode={setMode} language={language} theme={theme} onLanguage={setLanguage} onTheme={toggleTheme} /><TargetSite playing={inRun} onPlay={()=>setMode(m=>m==='idle'?'setup':m)} language={language} theme={siteTheme} onLanguage={setLanguage} onTheme={toggleTheme} /></main>;
}
