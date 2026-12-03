'use client';

import { getMessages, type Language, type Theme } from '@/lib/i18n';

import { useEffect, useRef, useState } from 'react';
import { categories, products, storeText, type Category } from '@/lib/store';
import LanguageSelect from './LanguageSelect';
import HeroPad from './HeroPad';

type BreakableKind = 'normal' | 'multiball' | 'laser' | 'boss';
const breakable = (type: BreakableKind, points: number) => ({
  'data-breakable': 'true' as const,
  'data-points': String(points),
  'data-type': type,
});
const cardTitlePoints = 40;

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

const targetKinds: BreakableKind[] = ['normal', 'laser', 'multiball', 'boss'];

export default function TargetSite({ playing, onPlay, language, theme, onLanguage, onTheme }: Props) {
  const t = getMessages(language);
  const copy = storeText[language];
  const [cart, setCart] = useState<Record<string, number>>({});
  const [loaded, setLoaded] = useState(false);
  const [receipt, setReceipt] = useState<number | null>(null);
  const [added, setAdded] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  const storageKey = 'casse-site-cart-v1';
  useEffect(() => {
    try {
      const data = JSON.parse(localStorage.getItem(storageKey) || '{}');
      const restored: Record<string, number> = {};
      for (const game of products) {
        const n = data?.[game.id];
        if (Number.isInteger(n) && n > 0) restored[game.id] = Math.min(n, 99);
      }
      setCart(restored);
    } catch { /* The cart also works in memory. */ }
    setLoaded(true);
  }, []);
  useEffect(() => {
    if (loaded) {
      try { localStorage.setItem(storageKey, JSON.stringify(cart)); } catch { /* Storage is optional. */ }
    }
  }, [cart, loaded]);
  const [category, setCategory] = useState<Category | 'all'>('all');
  const visibleProducts = playing || category === 'all' ? products : products.filter(product => product.category === category);
  const count = Object.values(cart).reduce((sum, n) => sum + n, 0);
  const total = products.reduce((sum, game) => sum + game.cents * (cart[game.id] || 0), 0);
  const money = (cents: number) => new Intl.NumberFormat(language, {style:'currency',currency:'EUR'}).format(cents / 100);
  function changeQuantity(id: string, delta: number) {
    setCart(previous => {
      const next = {...previous};
      const quantity = Math.max(0, Math.min(99, (next[id] || 0) + delta));
      if (quantity) next[id] = quantity;
      else delete next[id];
      return next;
    });
  }

  return (
    <div className="site-content brandak-site" lang={language} dir={language === 'ar' ? 'rtl' : 'ltr'} data-theme={theme}>
      {!playing && <nav className="brandak-nav" id="site-nav" aria-label={copy.heroEyebrow}>
        <a className="brandak-wordmark" href="#top" aria-label="GameStore">
          <SiteMark /><span>GameStore</span>
        </a>
        <div className="brandak-navlinks">
          <a href="#cards">{copy.navTargets}</a>
          <a href="#story">{copy.navStory}</a>
          <a href="#share">{copy.navShare}</a>
        </div>
        <div className="brandak-nav-actions">
          <button className="guide-open" onClick={() => {setReceipt(null); dialog.current?.showModal();}}>{copy.cart} ({count})</button>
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
              <a href="#cards" {...breakable('normal', 80)}>{copy.heroLink}<span aria-hidden="true"> v</span></a>
            </div>
          </div>

          <div className="brandak-hero-art">
            <div className="brandak-orbit brandak-orbit-one" />
            <div className="brandak-orbit brandak-orbit-two" />
            <div className="brandak-hero-pad" role="img" aria-label={copy.heroArt} {...breakable('laser', 240)}>
              <HeroPad fallbackSrc={products[1].image} fallbackAlt={products[1].title} />
            </div>
            <span className="brandak-float-tag brandak-float-one" {...breakable('normal', 80)}>PlayStation</span>
            <span className="brandak-float-tag brandak-float-two" {...breakable('normal', 80)}>Nintendo</span>
          </div>
        </section>

        <section className="brandak-cards-section wrap" id="cards" data-stage="1" aria-label={copy.cardsTitle}>
          <header className="brandak-section-heading">
            <div className="brandak-kicker" {...breakable('normal', 80)}>{copy.cardsEyebrow}</div>
            <h2 {...breakable('normal', 160)}>{copy.cardsTitle}</h2>
            <BreakableParagraph text={copy.cardsCopy} />
          </header>
          {!playing && <div className="catalog-filter">
            <label htmlFor="catalog-category">{copy.navTargets}</label>
            <select id="catalog-category" className="language-switch" value={category} onChange={event => setCategory(event.target.value as Category | 'all')}>
              <option value="all">{copy.all}</option>
              {Object.entries(categories).map(([key, labels]) => <option key={key} value={key}>{labels[language]}</option>)}
            </select>
          </div>}
          <div className="brandak-target-grid">
            {visibleProducts.map((game, index) => {
              return (
                <figure className="brandak-gallery-item" key={game.id}>
                  <div
                    className="brandak-target-visual"
                    {...breakable(targetKinds[index % targetKinds.length], 240 - cardTitlePoints)}
                  >
                    <span className="brandak-target-fallback" aria-hidden="true">{game.title}</span>
                    <img src={game.image} alt={game.title} onError={(event) => { event.currentTarget.hidden = true; }} />
                  </div>
                  <figcaption {...breakable('normal', cardTitlePoints)}>{game.title}
                    {!playing && <div className="store-product">
                      <small>{game.platform} · {money(game.cents)}</small>
                      <button className="guide-open" disabled={!loaded || cart[game.id] >= 99} onClick={() => {changeQuantity(game.id, 1); setAdded(game.id);}}>
                        {added === game.id && cart[game.id] ? copy.saved : copy.add}
                      </button>
                    </div>}
                  </figcaption>
                </figure>
              );
            })}
          </div>
        </section>

        <section className="brandak-story wrap" id="story" data-stage="2" data-breakable-shell {...breakable('normal', 200)}>
          <div className="brandak-story-copy">
            <div className="brandak-kicker" {...breakable('normal', 80)}>{copy.storyEyebrow}</div>
            <h2 {...breakable('normal', 160)}>{copy.storyTitle}</h2>
            <BreakableParagraph text={copy.storyCopy} />
          </div>
          <div className="brandak-story-seal" {...breakable('normal', 200)}>
            <span className="brandak-seal-ring">PC · PS5 · XBOX · SWITCH</span>
            <span className="brandak-seal-center">G</span>
          </div>
        </section>

        <section className="brandak-share-section wrap" id="share" data-stage="2" data-breakable-shell {...breakable('normal', 200)}>
          <div className="brandak-share-copy">
            <div className="brandak-kicker" {...breakable('normal', 80)}>{copy.demo}</div>
            <h2 {...breakable('normal', 160)}>{copy.shareTitle}</h2>
            <BreakableParagraph text={copy.shareCopy} />
            <a className="brandak-share-link" href="#cards" {...breakable('multiball', 180)}>{copy.shareButton}<span aria-hidden="true">&gt;</span></a>
          </div>
          <div className="brandak-share-qr" {...breakable('normal', 220)}>
            <span className="brandak-target-fallback" aria-hidden="true">QR</span>
            <img src={products[15].image} alt={products[15].title} onError={(event) => { event.currentTarget.style.display = 'none'; }} />
          </div>
        </section>
      </div>

      <dialog ref={dialog} className="result-card store-cart" aria-labelledby="store-cart-heading">
        <h2 id="store-cart-heading">{receipt === null ? copy.cart : copy.done}</h2>
        {receipt !== null ? <p>{copy.total} · {money(receipt)}</p> : count === 0 ? <p>{copy.empty}</p> : <>
          <ul>{products.filter(game => cart[game.id]).map(game => (
            <li key={game.id}>
              <strong>{game.title}</strong>
              <span>{money(game.cents * cart[game.id])}</span>
              <div className="store-quantity">
                <button aria-label={copy.quantity + ' − ' + game.title} onClick={() => changeQuantity(game.id,-1)}>−</button>
                <span>{cart[game.id]}</span>
                <button disabled={cart[game.id] >= 99} aria-label={copy.quantity + ' + ' + game.title} onClick={() => changeQuantity(game.id,1)}>+</button>
                <button onClick={() => changeQuantity(game.id,-99)}>{copy.remove}</button>
              </div>
            </li>
          ))}</ul>
          <p><strong>{copy.total} · {money(total)}</strong></p>
          <p>{copy.shareCopy}</p>
          <button className="primary-button" onClick={() => {setReceipt(total); setCart({}); setAdded('');}}>{copy.confirm}</button>
        </>}
        <button className="result-close" onClick={() => dialog.current?.close()}>{copy.close}</button>
      </dialog>

      <footer className="brandak-footer wrap" data-stage="2" {...breakable('normal', 100)}>
        <a className="brandak-wordmark" href="#top"><SiteMark /><span>GameStore</span></a>
        <span>{copy.footer}</span>
      </footer>
    </div>
  );
}
