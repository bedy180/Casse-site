'use client';
import { useEffect, useState, type CSSProperties } from 'react';
import { gameCopy, homeCopy, type Language } from '@/lib/i18n';
import { categoryColor, rooms } from '@/lib/museum';
import { GAME_MODES, POWERS, type GameMode } from '@/lib/powers';
import type { Settings } from './GameEngine';
import type { LevelSpec } from './yearArena';
import ExhibitSheet from './ExhibitSheet';
import LanguageSelect from './LanguageSelect';
import PowerIcon from './PowerIcon';

// The home page, laid over the arena's attract mode (the relics turning in the dark behind it).
// When a run starts, the page zooms past the camera and fades as the 3D scene zooms into the first year (GameEngine.tsx).
type Props = {
  language: Language; onLanguage: (l: Language) => void; levels: LevelSpec[]; settings: Settings;
  bests: Record<GameMode, number>;
  onMode: (m: GameMode) => void; onPlay: (level: number) => void; onSettings: () => void;
  active: boolean; interactive: boolean; noGl: boolean;
};

const Mark = () => <svg className="home-mark" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="8" height="4" rx="1" /><rect x="13" y="4" width="8" height="4" rx="1" /><rect x="8" y="10" width="8" height="4" rx="1" /><circle cx="12" cy="18.5" r="2" /></svg>;

export default function HomePage({ language, onLanguage, levels, settings, bests, onMode, onPlay, onSettings, active, interactive, noGl }: Props) {
  const h = homeCopy[language], g = gameCopy[language];
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => { if (!interactive) setOpen(null); }, [interactive]);
  const inventions = rooms[language].reduce((n, r) => n + r.exhibits.length, 0);
  // React 18 only passes `inert` through as a string attribute.
  const inert = interactive ? {} : { inert: '' as unknown as boolean };
  const arrow = language === 'ar' ? '←' : '→';

  return <div className="home" data-nogl={noGl || undefined} aria-hidden={!interactive} {...inert}>
    <nav className="home-nav wrap" aria-label="MuséArcade">
      <a className="home-brand" href="#top"><Mark /><span>MuséArcade</span></a>
      <div className="home-links">
        <a href="#years">{h.navYears}</a>
        <a href="#powers">{h.navPowers}</a>
      </div>
      <LanguageSelect language={language} onLanguage={onLanguage} />
    </nav>

    <section className="home-hero wrap" id="top" data-enter>
      <p className="home-kicker">{h.kicker}</p>
      <h1>MuséArcade</h1>
      <p className="home-lead">{h.lead}</p>
      <div className="home-cta">
        <button className="home-play" onClick={() => onPlay(0)}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l13-7.5z" /></svg>{g.play}
        </button>
        <button className="home-ghost" onClick={onSettings}>{h.settings}</button>
      </div>
      <fieldset className="home-modes">
        <legend className="home-label">{h.modeTitle}</legend>
        {GAME_MODES.map(m => <label key={m} className="home-mode">
          <input type="radio" name="home-mode" checked={settings.mode === m} onChange={() => onMode(m)} />
          <b>{g.modes[m][0]}</b>
          <small>{g.modes[m][1]}</small>
          {bests[m] > 0 && <span className="home-mode-best">{g.best} · {bests[m].toLocaleString(language)}</span>}
        </label>)}
      </fieldset>
      <ul className="home-facts">
        <li><a href="#years"><b>{levels.length}</b> {h.factYears}</a></li>
        <li><a href="#years"><b>{inventions}</b> {h.factInventions}</a></li>
        <li><a href="#powers"><b>{POWERS.length}</b> {h.factPowers}</a></li>
      </ul>
    </section>

    <section className="home-years wrap" id="years" aria-labelledby="years-title">
      <header className="home-head">
        <h2 id="years-title">{h.yearsTitle}</h2>
        <p>{h.yearsLead}</p>
      </header>
      <ol className="year-grid">
        {levels.map((l, i) => <li key={l.year} className="year-card" data-fiction={l.fiction || undefined}>
          <div className="year-top">
            <b className="year-num">{l.year}</b>
            {l.fiction && <span className="year-tag">{h.fictionTag}</span>}
          </div>
          <ul className="year-items">{l.exhibits.map(e => <li key={e.id}>
            <button type="button" onClick={() => setOpen(e.id)} style={{ '--c': categoryColor[e.cat] } as CSSProperties} aria-label={h.open.replace('{title}', e.title)}>{e.title}</button>
          </li>)}</ul>
          <button type="button" className="year-play" onClick={() => onPlay(i)}>{h.startHere.replace('{year}', String(l.year))}<span aria-hidden="true">→</span></button>
        </li>)}
      </ol>
    </section>

    <section className="home-powers wrap" id="powers" aria-labelledby="powers-title">
      <header className="home-head">
        <h2 id="powers-title">{h.powersTitle}</h2>
        <p>{h.powersLead}</p>
      </header>
      <div className="powers-layout">
        <ul className="power-grid">{POWERS.map(p => <li key={p.id} className="power-card" style={{ '--c': p.color } as CSSProperties}>
          <span className="power-icon"><PowerIcon d={p.d} /></span>
          <b>{g.powers[p.id][0]}</b>
          <p>{g.powers[p.id][1]}</p>
          <small>{p.seconds ? `${p.seconds}\u00a0s` : h.instant}</small>
        </li>)}</ul>
        <aside className="powers-side">
          <div className="gate-band">
            <b>{h.gateTitle}</b>
            <p>{h.gateCopy}</p>
          </div>
          <div className="controls">
            <h3>{h.controlsTitle}</h3>
            <dl>{h.controls.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
          </div>
        </aside>
      </div>
    </section>

    <footer className="home-foot wrap">
      <a className="home-brand" href="#top"><Mark /><span>MuséArcade</span></a>
      <small>{h.footer}</small>
      <a className="year-play" href="https://musee-2046.vercel.app" target="_blank" rel="noopener noreferrer">Musée 2046<span aria-hidden="true">{arrow}</span></a>
    </footer>
    <ExhibitSheet
      id={active ? open : null}
      language={language}
      onOpen={setOpen}
      onClose={() => setOpen(null)}
      onPlayYear={year => { const idx = levels.findIndex(l => l.year === year); if (idx >= 0) onPlay(idx); }}
    />
  </div>;
}
