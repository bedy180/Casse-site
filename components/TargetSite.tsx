'use client';

import { useEffect, useState } from 'react';
import { getMessages, type Language, type Theme } from '@/lib/i18n';
import { museumUrl, rooms, siteText } from '@/lib/museum';
import LanguageSelect from './LanguageSelect';
import HeroMuseum from './HeroMuseum';
import ExhibitSheet from './ExhibitSheet';

// Musée 2046, as the page the brick breaker is played on. Each room is one decade and one level:
// the game reads `data-stage` (0 to 3), so the hero opens level 1 with the 2006-2016 room, and the
// closing sections belong to the last level, 2036-2046.

type BreakableKind = 'normal' | 'multiball' | 'laser' | 'boss';
const breakable = (type: BreakableKind, points: number) => ({
  'data-breakable': 'true' as const,
  'data-points': String(points),
  'data-type': type,
});
const captionPoints = 40;

function SiteMark() {
  return (
    <span className="brandak-mark" aria-hidden="true">
      <span className="brandak-mark-brick" />
      <span className="brandak-mark-brick" />
      <span className="brandak-mark-brick" />
      <span className="brandak-mark-brick" />
      <span className="brandak-mark-brick" />
      <span className="brandak-mark-brick" />
      <span className="brandak-mark-brick" />
      <span className="brandak-mark-ball" />
    </span>
  );
}

function BreakableParagraph({ text }: { text: string }) {
  const sentences = text.split(/(?<=[.!?؟])\s+/);
  return (
    <p>
      {sentences.map((sentence, index) => (
        <span className="brandak-sentence" key={index} {...breakable('normal', 100)}>
          {sentence}{index < sentences.length - 1 ? ' ' : ''}
        </span>
      ))}
    </p>
  );
}

type Props = {
  playing: boolean;
  onPlay: () => void;
  language: Language;
  theme: Theme;
  onLanguage: (language: Language) => void;
  onTheme: () => void;
};

const exhibitKinds: BreakableKind[] = ['normal', 'laser', 'multiball', 'boss'];

export default function TargetSite({ playing, onPlay, language, theme, onLanguage, onTheme }: Props) {
  const t = getMessages(language);
  const copy = siteText[language];
  const halls = rooms[language];
  const real = museumUrl(language);
  // The exhibit whose sheet is open. Cards only open between games: while playing they are bricks.
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => { if (playing) setOpen(null); }, [playing]);

  return (
    <div className="site-content brandak-site" lang={language} dir={language === 'ar' ? 'rtl' : 'ltr'} data-theme={theme}>
      {!playing && <nav className="brandak-nav" id="site-nav" aria-label={copy.brand}>
        <a className="brandak-wordmark" href="#top" aria-label={copy.brand}>
          <SiteMark /><span>{copy.brand}</span>
        </a>
        <div className="brandak-navlinks">
          <a href="#salle-1">{copy.navRooms}</a>
          <a href="#suite">{copy.navEnd}</a>
          <a href={real} target="_blank" rel="noopener">{copy.navReal}</a>
        </div>
        <div className="brandak-nav-actions">
          <LanguageSelect language={language} onLanguage={onLanguage} />
          <button className="theme-switch" aria-label={theme === 'dark' ? t.switchLight : t.switchDark} onClick={onTheme}>
            {theme === 'dark' ? <svg viewBox='0 0 24 24' aria-hidden='true'><circle cx='12' cy='12' r='4'/><path d='M12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4'/></svg> : <svg viewBox='0 0 24 24' aria-hidden='true'><path d='M20.5 15.5A8.5 8.5 0 0 1 8.5 3.5 8.5 8.5 0 1 0 20.5 15.5Z'/></svg>}
          </button>
        </div>
      </nav>}

      <div className="brandak-content brandak-playfield">
        <section className="brandak-hero wrap" id="top" data-stage="0">
          <div className="brandak-hero-copy">
            <div className="brandak-kicker" {...breakable('normal', 80)}><i />{copy.heroEyebrow}</div>
            <h1 {...breakable('normal', 260)}>{copy.heroTitle}</h1>
            <BreakableParagraph text={copy.heroCopy} />
            <div className="brandak-hero-actions">
              <button className="brandak-play" onClick={onPlay} {...breakable('multiball', 180)}>{copy.heroCta}<span aria-hidden="true">&gt;</span></button>
              <a href="#salle-1" {...breakable('normal', 80)}>{copy.heroLink}<span aria-hidden="true"> v</span></a>
            </div>
          </div>

          <div className="brandak-hero-art">
            <div className="brandak-orbit brandak-orbit-one" />
            <div className="brandak-orbit brandak-orbit-two" />
            <div className="brandak-hero-pad" role="img" aria-label={copy.heroArt} {...breakable('laser', 240)}>
              <HeroMuseum />
            </div>
            <span className="brandak-float-tag brandak-float-one" {...breakable('normal', 80)}>2046</span>
            <span className="brandak-float-tag brandak-float-two" {...breakable('normal', 80)}>2006</span>
          </div>
        </section>

        {halls.map((hall, r) => (
          <section className="brandak-cards-section museum-room wrap" id={`salle-${r + 1}`} data-stage={r} data-fiction={hall.fiction || undefined} key={hall.from} aria-labelledby={`salle-${r + 1}-titre`}>
            <header className="brandak-section-heading">
              <div className="brandak-kicker" {...breakable('normal', 80)}>{copy.room} {r + 1} · {hall.from} → {hall.to}</div>
              <h2 id={`salle-${r + 1}-titre`} {...breakable('normal', 160)}>{hall.title}</h2>
              <BreakableParagraph text={hall.text} />
              {hall.fiction && <span className="museum-fiction" {...breakable('laser', 120)}>{copy.fiction}</span>}
            </header>
            <div className="brandak-target-grid">
              {hall.exhibits.map((item, index) => (
                <figure className="brandak-gallery-item museum-card" key={item.id} data-openable={!playing || undefined} onClick={() => { if (!playing) setOpen(item.id); }}>
                  <div className="brandak-target-visual" {...breakable(exhibitKinds[(index + r) % exhibitKinds.length], 240 - captionPoints)}>
                    <div className="museum-exhibit" aria-hidden="true">
                      <span className="museum-exhibit-tag">{item.tag}</span>
                      <b className="museum-exhibit-year">{item.year}</b>
                      <span className="museum-exhibit-room">{copy.room} {r + 1} · {copy.level} {r + 1}</span>
                    </div>
                  </div>
                  <figcaption {...breakable('normal', captionPoints)}>
                    {item.title}
                    <small className="museum-exhibit-text"><span className="sr-only">{item.year} · </span>{item.text}</small>
                    {!playing && <button type="button" className="museum-discover" aria-label={`${copy.open} : ${item.year}, ${item.title}`} onClick={event => { event.stopPropagation(); setOpen(item.id); }}>{copy.discover}<span aria-hidden="true"> &gt;</span></button>}
                  </figcaption>
                </figure>
              ))}
            </div>
          </section>
        ))}

        <section className="brandak-story wrap" id="suite" data-stage="3" data-breakable-shell {...breakable('normal', 200)}>
          <div className="brandak-story-copy">
            <div className="brandak-kicker" {...breakable('normal', 80)}>{copy.endEyebrow}</div>
            <h2 {...breakable('normal', 160)}>{copy.endTitle}</h2>
            <BreakableParagraph text={copy.endCopy} />
          </div>
          <div className="brandak-story-seal" {...breakable('normal', 200)}>
            <span className="brandak-seal-ring">2006 · 2016 · 2026 · 2036 · 2046</span>
            <span className="brandak-seal-center">46</span>
          </div>
        </section>

        <section className="brandak-share-section wrap" id="musee" data-stage="3" data-breakable-shell {...breakable('normal', 200)}>
          <div className="brandak-share-copy">
            <div className="brandak-kicker" {...breakable('normal', 80)}>{copy.realEyebrow}</div>
            <h2 {...breakable('normal', 160)}>{copy.realTitle}</h2>
            <BreakableParagraph text={copy.realCopy} />
            <a className="brandak-share-link" href={real} target="_blank" rel="noopener" {...breakable('multiball', 180)}>{copy.realButton}<span aria-hidden="true">&gt;</span></a>
          </div>
          <div className="brandak-share-qr museum-ticket" {...breakable('normal', 220)} aria-hidden="true">
            <small>2006</small><b>2046</b><small>{copy.brand}</small>
          </div>
        </section>
      </div>

      <footer className="brandak-footer wrap" data-stage="3" {...breakable('normal', 100)}>
        <a className="brandak-wordmark" href="#top"><SiteMark /><span>{copy.brand}</span></a>
        <span>{copy.footer}</span>
      </footer>
      <ExhibitSheet id={playing ? null : open} language={language} onOpen={setOpen} onClose={() => setOpen(null)} />
    </div>
  );
}
