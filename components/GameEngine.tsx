'use client';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type AnimationEvent, type CSSProperties } from 'react';
import gsap from 'gsap';
import { gameCopy, type Language } from '@/lib/i18n';
import { categories, categoryColor, rooms, type Category } from '@/lib/museum';
import { GAME_MODES, POWERS, type GameMode, type PowerId } from '@/lib/powers';
import LanguageSelect from './LanguageSelect';
import HomePage from './HomePage';
import PowerIcon from './PowerIcon';
import { setMuted, unlockAudio } from './sound';
// Types only: three.js and the arena load in their own chunk.
import type { ActivePower, Arena, ArenaEvents, Hud, LevelSpec, Phase, RunResult } from './yearArena';

export type Mode = 'idle' | 'setup' | 'playing' | 'paused' | 'won' | 'over';
export type Settings = { mode: GameMode; level: number; lives: number; powerFreq: number; shake: boolean; sound: boolean };
type Results = RunResult & { best: number; record: boolean };
type Pop = { id: number; x: number; y: number; text: string; hot: boolean };

/** One level per year that has an invention in the museum, in order. Exhibit ids are the same in every language. */
export const levelsFor = (language: Language): LevelSpec[] => {
  const byYear = new Map<number, LevelSpec>();
  for (const room of rooms[language]) for (const e of room.exhibits) {
    const l = byYear.get(e.year) ?? { year: e.year, fiction: e.fiction, exhibits: [] };
    l.exhibits.push({ id: e.id, cat: e.cat, tag: e.tag, title: e.title, text: e.text, who: e.who, cta: gameCopy[language].readMore }); byYear.set(e.year, l);
  }
  return Array.from(byYear.values()).sort((a, b) => a.year - b.year);
};
const LIFE_OPTIONS = [1, 3, 5];
const defaultSettings: Settings = { mode: 'story', level: 1, lives: 3, powerFreq: 1, shake: true, sound: true };
const emptyBests: Record<GameMode, number> = { story: 0, endless: 0, rush: 0, zen: 0 };
const multiplier = (combo: number) => combo >= 8 ? 5 : combo >= 5 ? 3 : combo >= 3 ? 2 : 1;
const formatTime = (ms: number) => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const store = { get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* storage is optional */ } } };
const prefersReduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
let popId = 0;

// ---------- the home page rushes past the camera when a run starts, and comes back with the zoom out ----------
// Scaled around the middle of what is on screen, in step with the 3D zoom (yearArena travel): the page grows
// far past the screen edges and fades on the way in, and shrinks from there into place on the way out.
const homeOrigin = () => `50% ${scrollY + innerHeight / 2}px`;
function leaveSite() {
  const site = document.querySelector<HTMLElement>('.home'); if (!site) return;
  gsap.killTweensOf(site);
  if (prefersReduced()) { gsap.to(site, { opacity: 0, duration: .3 }); return; }
  gsap.to(site, { scale: 3.5, transformOrigin: homeOrigin(), duration: 1.3, ease: 'power1.in' });
  gsap.to(site, { opacity: 0, duration: .8, delay: .3, ease: 'power1.in' });
}
function returnToSite() {
  const site = document.querySelector<HTMLElement>('.home'); if (!site) return;
  gsap.killTweensOf(site);
  if (prefersReduced()) { gsap.fromTo(site, { opacity: 0 }, { opacity: 1, duration: .4, clearProps: 'opacity' }); return; }
  gsap.fromTo(site, { scale: 3.5, transformOrigin: homeOrigin() }, { scale: 1, duration: 1.8, delay: .15, ease: 'power2.out', clearProps: 'transform,transformOrigin' });
  gsap.fromTo(site, { opacity: 0 }, { opacity: 1, duration: .7, delay: .2, ease: 'power1.out', clearProps: 'opacity' });
}

function CountUp({ value, format = (n: number) => String(n) }: { value: number; format?: (n: number) => string }) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    let raf = 0; const t0 = performance.now();
    const tick = (now: number) => { const k = Math.min(1, (now - t0) / 1100); setShown(Math.round(value * (1 - Math.pow(1 - k, 3)))); if (k < 1) raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return <>{format(shown)}</>;
}

const YEAR_HUES = ['#93f1f7', '#9ae187', '#ffd166', '#ff8a3d', '#ff5d73', '#c59bff', '#7fb2ff'];
const Key = ({ k }: { k: string }) => <kbd className="cs-key" aria-hidden="true">{k}</kbd>;

// A 3 × 5 pixel font: one string of 15 cells per digit, row by row.
const PIXEL_DIGITS = ['111101101101111', '010110010010111', '111001111100111', '111001111001111', '101101111001001',
  '111100111001111', '111100111101111', '111001010010010', '111101111101111', '111101111001111'];
/** The cells of a number in the pixel font: column and row of each lit cell, digits one column apart. */
const pixels = (text: string) => text.split('').flatMap((d, i) =>
  Array.from(PIXEL_DIGITS[Number(d)]).flatMap((on, k) => on === '1' ? [{ x: i * 4 + k % 3, y: Math.floor(k / 3) }] : []));

// The year title: the year written in small 3D cubes, like pixels, one gradient of the year's colours running
// across the whole number. It plays alone on the empty sky between two scenes (yearArena travel holds the
// level back for YEAR_CARD = 2.1 s): the cubes fly in from the depth, sweeping across the number, it turns
// slowly, then it breaks like a brick in the game: a crack runs across it and each cube pops loose, tumbles,
// falls and shrinks away, the way a model's pieces fall when hit.
function YearCard({ level, kicker, cats, fiction }: { level: LevelSpec; kicker: string; cats: { name: string; color: string }[]; fiction?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const cells = useMemo(() => pixels(String(level.year)), [level.year]);
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return;
    const vox = el.querySelector('.cs-vox'), cubes = el.querySelectorAll('.cs-vox-cube'), meta = el.querySelectorAll('.cs-year-kicker, .cs-year-meta > *');
    const r = gsap.utils.random, tl = gsap.timeline();
    // The break sweeps across the number, column by column (the same order for the pop and the fall).
    const crack = (i: number, t: Element) => Number((t as HTMLElement).style.getPropertyValue('--x')) * .018 + (i % 3) * .008;
    if (prefersReduced()) { gsap.set(vox, { rotationX: -12, rotationY: -16 }); tl.fromTo(el, { opacity: 0 }, { opacity: 1, duration: .25 }).to(el, { opacity: 0, duration: .3 }, 1.75); }
    else tl
      .set(el, { opacity: 1 })
      .fromTo(vox, { rotationX: -14, rotationY: -30 }, { rotationX: -8, rotationY: 6, duration: 1.6, ease: 'sine.inOut' }, 0)
      .fromTo(cubes, { z: () => r(-1400, -900), opacity: 0 }, { z: 0, opacity: 1, duration: .65, ease: 'expo.out', stagger: { each: .008, from: 'start' } }, 0)
      .fromTo(meta, { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: .4, stagger: .06, ease: 'power3.out' }, .35)
      .to(meta, { opacity: 0, y: 10, duration: .25 }, .95)
      // Hit: every cube jolts loose and up a little...
      .to(cubes, { y: () => r(-34, -12), x: () => r(-24, 24), rotationZ: () => r(-25, 25), duration: .14, ease: 'power2.out', stagger: crack }, 1)
      // ...then falls under gravity, tumbling and shrinking, fading at the end of the fall.
      .to(cubes, { y: () => r(420, 640), x: () => `+=${r(-60, 60)}`, rotationX: () => r(-200, 200), rotationZ: () => `+=${r(-140, 140)}`, scale: () => r(.3, .6), duration: () => r(.55, .7), ease: 'power2.in', stagger: crack }, 1.14)
      .to(cubes, { opacity: 0, duration: .22, ease: 'power1.in', stagger: crack }, 1.52);
    return () => { tl.kill(); };
  }, []);
  // Three neighbouring colours of the palette, shifted each year so no two years match.
  const hue = (n: number) => YEAR_HUES[(level.year + n) % YEAR_HUES.length];
  const cols = String(level.year).length * 4 - 1;
  return <div className="cs-year" ref={ref} role="status" data-fiction={fiction ? 'true' : undefined}>
    <span className="cs-year-kicker">{kicker}</span>
    <div className="cs-vox-stage">
      <strong className="cs-vox" role="img" aria-label={String(level.year)} style={{ '--a': hue(0), '--b': hue(1), '--c': hue(2), '--cols': cols } as CSSProperties}>
        {cells.map(({ x, y }) => <i className="cs-vox-cube" key={`${x}-${y}`} style={{ '--x': x, '--y': y } as CSSProperties}>
          <b className="cs-vox-front" /><b className="cs-vox-top" /><b className="cs-vox-bottom" /><b className="cs-vox-left" /><b className="cs-vox-right" />
        </i>)}
      </strong>
    </div>
    <div className="cs-year-meta">
      {cats.map(c => <span className="cs-chip" key={c.name} style={{ '--c': c.color } as CSSProperties}>{c.name}</span>)}
      {fiction && <span className="cs-chip cs-chip-ghost">{fiction}</span>}
    </div>
  </div>;
}

export default function GameEngine({ language, onLanguage }: { language: Language; onLanguage: (language: Language) => void }) {
  const c = gameCopy[language];
  const levels = useMemo(() => levelsFor(language), [language]);
  const [mode, setMode] = useState<Mode>('idle');
  const hostRef = useRef<HTMLDivElement>(null), hudRef = useRef<HTMLElement>(null), arenaRef = useRef<Arena | null>(null);
  const modeRef = useRef(mode); modeRef.current = mode;
  const [settings, setSettings] = useState<Settings>(defaultSettings);
  const [bests, setBests] = useState<Record<GameMode, number>>(emptyBests);
  const [isTouch, setIsTouch] = useState(false);
  const hydratedRef = useRef(false);

  // Load saved preferences, high scores, and pointer kind on the client without risking SSR hydration mismatches.
  useEffect(() => {
    try {
      const saved = JSON.parse(store.get('casse-settings') || 'null');
      if (saved) setSettings(s => ({ ...s, ...saved }));
    } catch { /* ignore */ }
    setBests({
      story: Number(store.get('casse-best-story') || 0),
      endless: Number(store.get('casse-best-endless') || 0),
      rush: Number(store.get('casse-best-rush') || 0),
      zen: Number(store.get('casse-best-zen') || 0),
    });
    setIsTouch(matchMedia('(pointer: coarse)').matches);
    hydratedRef.current = true;
  }, []);

  const [hud, setHud] = useState<Hud>({ score: 0, lives: 3, combo: 0, level: 0, progress: 0, gate: false, clock: -1, lap: 0 });
  const [phase, setPhase] = useState<Phase>('attract');
  const phaseRef = useRef(phase); phaseRef.current = phase;
  const [year, setYear] = useState<{ index: number; id: number } | null>(null);
  const [relic, setRelic] = useState<{ id: string; key: number } | null>(null);
  const [pops, setPops] = useState<Pop[]>([]);
  const [powers, setPowers] = useState<(ActivePower & { gen: number })[]>([]);
  const powerGenRef = useRef<Record<string, number>>({}), prevLeftRef = useRef<Record<string, number>>({});
  const [hint, setHint] = useState<{ id: PowerId; key: number } | null>(null);
  const [results, setResults] = useState<Results | null>(null);
  const [copied, setCopied] = useState(false);
  const [noGl, setNoGl] = useState(false);
  const seen = useRef(new Set<PowerId>()), lastStart = useRef(0), pending = useRef<number | null>(null);
  const startRef = useRef<(at: number) => void>(() => {});
  const finishRef = useRef<(r: RunResult) => void>(() => {});
  finishRef.current = r => {
    const key = `casse-best-${r.mode}`, best = Number(store.get(key) || 0), record = r.score > best;
    const nextBest = Math.max(best, r.score);
    if (record) {
      store.set(key, String(r.score));
      setBests(b => ({ ...b, [r.mode]: nextBest }));
    }
    setResults({ ...r, best: nextBest, record: record && r.score > 0 });
    setMode(r.won ? 'won' : 'over');
  };
  const [events] = useState<ArenaEvents>(() => ({
    hud: setHud, phase: setPhase,
    level: index => setYear({ index, id: Date.now() }),
    exhibit: id => setRelic({ id, key: Date.now() }),
    pop: (x, y, text, hot) => setPops(ps => [...ps.slice(-12), { id: ++popId, x, y, text, hot }]),
    powers: list => {
      const nextPrev: Record<string, number> = {};
      const mapped = list.map(p => {
        if ((prevLeftRef.current[p.id] ?? 0) < p.left - .5) powerGenRef.current[p.id] = (powerGenRef.current[p.id] ?? 0) + 1;
        nextPrev[p.id] = p.left;
        return { ...p, gen: powerGenRef.current[p.id] ?? 0 };
      });
      prevLeftRef.current = nextPrev;
      setPowers(mapped);
    },
    // The first capsule of each kind in a run comes with a hint card saying what it does.
    drop: id => { if (!seen.current.has(id)) { seen.current.add(id); setHint({ id, key: Date.now() }); } },
    gate: () => {},
    finish: r => finishRef.current(r),
  }));

  // The arena starts with the page: it is the home's backdrop (attract mode) before it is the game.
  useEffect(() => {
    let alive = true;
    void import('./yearArena').then(({ createArena }) => {
      const host = hostRef.current; if (!alive || !host || arenaRef.current) return;
      arenaRef.current = createArena(host, events);
      if (!arenaRef.current) { setNoGl(true); return; }
      arenaRef.current.attract();
      if (pending.current !== null) startRef.current(pending.current); // F was pressed while the scene loaded
    });
    return () => { alive = false; arenaRef.current?.dispose(); arenaRef.current = null; };
  }, [events]);
  useEffect(() => {
    setMuted(!settings.sound);
    if (hydratedRef.current) store.set('casse-settings', JSON.stringify(settings));
  }, [settings]);
  const updateSettings = (patch: Partial<Settings>) => setSettings(s => ({ ...s, ...patch }));
  const settingsRef = useRef(settings); settingsRef.current = settings;
  const levelsRef = useRef(levels); levelsRef.current = levels;
  const copyRef = useRef(c); copyRef.current = c;
  const langRef = useRef(language); langRef.current = language;

  const startRun = useCallback((at: number) => {
    unlockAudio();
    const arena = arenaRef.current; if (!arena) { pending.current = at; return; }
    pending.current = null;
    const fromHome = modeRef.current === 'idle' || modeRef.current === 'setup';
    const s = settingsRef.current, copy = copyRef.current;
    lastStart.current = at; seen.current.clear(); prevLeftRef.current = {};
    setYear(null); setResults(null); setRelic(null); setPops([]); setHint(null); setPowers([]); setCopied(false); setMode('playing');
    if (fromHome) leaveSite();
    arena.setTop(hudRef.current?.offsetHeight || (innerWidth <= 680 ? 54 : 60));
    arena.start({
      mode: s.mode, difficulty: s.level, lives: s.lives, powerFreq: s.powerFreq, shake: s.shake,
      startLevel: at, rtl: langRef.current === 'ar',
      powerNames: POWERS.map(p => copy.powers[p.id][0]), perfect: copy.perfect,
    }, levelsRef.current);
  }, []);
  startRef.current = startRun;

  // Leaving a run: the open menu fades out first (a CSS animation: GSAP is frozen while paused), then
  // goHome runs from its animationend and the scene dives back to the home page.
  const [closing, setClosing] = useState<'idle' | 'setup' | null>(null);
  const goHome = useCallback((then: 'idle' | 'setup') => {
    arenaRef.current?.setPaused(false); // pausing freezes every GSAP tween, the rebuild included
    returnToSite(); setYear(null); setRelic(null); setPops([]); setHint(null); setPowers([]); prevLeftRef.current = {};
    arenaRef.current?.attract(); setClosing(null); setMode(then);
  }, []);
  const closingRef = useRef(closing); closingRef.current = closing;
  const quit = (then: 'idle' | 'setup' = 'idle') => { if (prefersReduced()) goHome(then); else setClosing(then); };
  const overlayEnd = (e: AnimationEvent) => { if (closing && e.animationName === 'cs-overlay-out' && e.target === e.currentTarget) goHome(closing); };

  const inGame = mode === 'playing' || mode === 'paused';
  // Keep the 3D ceiling aligned with the rendered HUD height (including notched safe areas and rotations).
  useLayoutEffect(() => {
    if (!inGame) return;
    const syncHud = () => {
      const h = hudRef.current?.offsetHeight;
      if (h) arenaRef.current?.setTop(h);
    };
    syncHud();
    addEventListener('resize', syncHud);
    return () => removeEventListener('resize', syncHud);
  }, [inGame]);

  useEffect(() => { arenaRef.current?.setPaused(mode === 'paused'); }, [mode]);
  useEffect(() => { arenaRef.current?.relayout(); }, [language]); // the home's relic ring sits opposite the text
  useEffect(() => {
    const root = document.documentElement, inRun = mode !== 'idle' && mode !== 'setup';
    root.classList.toggle('cs-playing', mode === 'playing'); // hides the cursor, blocks touch scrolling
    root.classList.toggle('cs-arena', inRun);
    return () => root.classList.remove('cs-playing', 'cs-arena');
  }, [mode]);

  useEffect(() => {
    const playing = () => modeRef.current === 'playing';
    const keys = { left: false, right: false };
    let touchServe = false;
    const pause = () => { if (playing()) { keys.left = keys.right = false; touchServe = false; arenaRef.current?.keys(false, false); setMode('paused'); } };
    const isUiTarget = (t: EventTarget | null) => !!(t as HTMLElement | null)?.closest?.('button,a,select,input,label,dialog');

    const onPointerDown = (e: PointerEvent) => {
      unlockAudio();
      const ui = isUiTarget(e.target);
      if (e.pointerType === 'touch') {
        setIsTouch(true);
        if (playing() && !ui) {
          arenaRef.current?.aim(e.clientX, undefined, true);
          touchServe = phaseRef.current === 'serve';
        } else touchServe = false;
      } else {
        if (e.pointerType === 'mouse') setIsTouch(false);
        if (playing() && !ui) arenaRef.current?.launch();
      }
    };
    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        if (playing()) arenaRef.current?.aim(e.clientX, undefined, true);
      } else {
        arenaRef.current?.aim(e.clientX, e.clientY);
      }
    };
    const onPointerEnd = (e: PointerEvent) => {
      if (e.pointerType === 'touch' && touchServe) {
        touchServe = false;
        if (playing() && e.type === 'pointerup') arenaRef.current?.launch();
      }
    };
    const onTouchMove = (e: TouchEvent) => { if (playing() && e.touches[0]) arenaRef.current?.aim(e.touches[0].clientX, undefined, true); };

    const onKey = (e: KeyboardEvent, down: boolean) => {
      if (e.target instanceof HTMLSelectElement || e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (document.querySelector('dialog[open]') || closingRef.current) return; // an exhibit sheet is open, or the menu is closing
      const m = modeRef.current;
      if (down && (e.key === 'f' || e.key === 'F') && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (m === 'idle' || m === 'setup') { e.preventDefault(); startRun(0); }
        else if (m === 'won' || m === 'over') { e.preventDefault(); startRun(lastStart.current); }
        return;
      }
      if (down && (e.key === 'Escape' || e.key === 'p' || e.key === 'P')) {
        if (playing()) { e.preventDefault(); pause(); } else if (m === 'paused') { e.preventDefault(); setMode('playing'); }
        return;
      }
      if (m === 'paused' && down && e.key === ' ') { e.preventDefault(); setMode('playing'); return; }
      if (!playing()) return;
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') { e.preventDefault(); keys.left = down; }
      else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') { e.preventDefault(); keys.right = down; }
      else if (e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowUp') { e.preventDefault(); if (down) arenaRef.current?.launch(); return; }
      // N: next year once unlocked. Shift+N: presenter shortcut, the whole year blows up.
      else if ((e.key === 'n' || e.key === 'N') && down) { if (e.shiftKey) arenaRef.current?.skip(); else arenaRef.current?.next(); return; }
      else return;
      arenaRef.current?.keys(keys.left, keys.right);
    };
    const kd = (e: KeyboardEvent) => onKey(e, true), ku = (e: KeyboardEvent) => onKey(e, false);
    const onVisibility = () => { if (document.hidden) pause(); };
    addEventListener('pointerdown', onPointerDown); addEventListener('pointermove', onPointerMove);
    addEventListener('pointerup', onPointerEnd); addEventListener('pointercancel', onPointerEnd);
    addEventListener('touchmove', onTouchMove, { passive: true });
    addEventListener('keydown', kd); addEventListener('keyup', ku); document.addEventListener('visibilitychange', onVisibility);
    return () => {
      removeEventListener('pointerdown', onPointerDown); removeEventListener('pointermove', onPointerMove);
      removeEventListener('pointerup', onPointerEnd); removeEventListener('pointercancel', onPointerEnd);
      removeEventListener('touchmove', onTouchMove);
      removeEventListener('keydown', kd); removeEventListener('keyup', ku); document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [startRun]);

  // Escape on the settings closes them.
  useEffect(() => {
    if (mode !== 'setup') return;
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setMode('idle'); };
    addEventListener('keydown', esc); return () => removeEventListener('keydown', esc);
  }, [mode]);

  const copyShare = async () => {
    if (!results) return;
    try { await navigator.clipboard.writeText(c.shareSummary.replace('{score}', results.score.toLocaleString(language)).replace('{years}', String(results.reached))); setCopied(true); } catch { /* clipboard may be blocked */ }
  };
  const mult = multiplier(hud.combo);
  const exhibits = rooms[language].flatMap(r => r.exhibits);
  const relicItem = relic && exhibits.find(e => e.id === relic.id);
  const yearLevel = year && levels[year.index];
  const nextYear = levels[(hud.level + 1) % levels.length]?.year;
  const catsOf = (l: LevelSpec) => Array.from(new Set(l.exhibits.map(e => e.cat))).map((cat: Category) => ({ name: categories[cat][language], color: categoryColor[cat] }));
  const icons = {
    pause: <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14M16 5v14" /></svg>,
    soundOn: <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4Z" /><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" /></svg>,
    soundOff: <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4Z" /><path d="m17 9 5 6m0-6-5 6" /></svg>,
  };
  const seg = <T,>(name: string, value: T, options: { v: T; label: string }[], set: (v: T) => void, disabled = false) =>
    <div className="cs-seg" role="radiogroup" aria-label={name}>{options.map(o => <label key={String(o.v)}>
      <input type="radio" name={name} checked={value === o.v} disabled={disabled} onChange={() => set(o.v)} /><span>{o.label}</span>
    </label>)}</div>;
  const resultTitle = results && (results.won ? [c.wonEyebrow, c.wonTitle, c.wonCopy] : results.mode === 'rush' ? [c.timeUpEyebrow, c.timeUpTitle, c.timeUpCopy] : [c.overEyebrow, c.overTitle, c.overCopy]);
  const lifeSlots = Math.max(settings.lives, hud.lives);
  const gateArrow = language === 'ar' ? '←' : '→';

  return <div className="cs-ui">
    <div className="cs-stage3d" ref={hostRef} data-run={mode !== 'idle' && mode !== 'setup' ? 'true' : undefined} aria-hidden="true" />

    <HomePage language={language} onLanguage={onLanguage} levels={levels} settings={settings} bests={bests}
      onMode={m => updateSettings({ mode: m })} onPlay={startRun} onSettings={() => setMode('setup')}
      active={mode === 'idle' || mode === 'setup'} interactive={mode === 'idle'} noGl={noGl} />

    {inGame && <header className="cs-hud" ref={hudRef} aria-label="MuséArcade">
      <div className="cs-hud-stage">
        <span className="cs-label">{c.modes[settings.mode][0]} · {hud.level + 1}/{levels.length}{hud.lap ? ` · ${c.lap} ${hud.lap + 1}` : ''}</span>
        <b className="cs-hud-year">{levels[hud.level]?.year}</b>
      </div>
      <div className="cs-hud-score">
        <span className="cs-label">{c.score}</span>
        <b key={hud.score} className="cs-bump" aria-live="off">{hud.score.toLocaleString(language)}</b>
      </div>
      <div className="cs-hud-right">
        <div className="cs-combo" data-heat={mult}><span className="cs-label">{c.combo}</span><b key={mult}>×{mult}</b></div>
        {hud.clock >= 0
          ? <div className="cs-clock" data-low={hud.clock <= 10 || undefined}><span className="cs-label">{c.timeLeft}</span><b>{formatTime(hud.clock * 1000)}</b></div>
          : settings.mode === 'zen'
            ? <div className="cs-clock"><span className="cs-label">{c.lives}</span><b>∞</b></div>
            : <div className="cs-lives" role="img" aria-label={`${c.lives}: ${hud.lives}`}>
                {lifeSlots > 5
                  ? <><i data-on={hud.lives > 0} /><span className="cs-lives-count">×{hud.lives}</span></>
                  : Array.from({ length: lifeSlots }, (_, i) => <i key={i} data-on={i < hud.lives} />)}
              </div>}
        <button className="cs-icon" onClick={() => { const next = !settings.sound; setMuted(!next); if (next) unlockAudio(); updateSettings({ sound: next }); }} aria-label={c.sound} aria-pressed={settings.sound}>{settings.sound ? icons.soundOn : icons.soundOff}</button>
        <button className="cs-icon" onClick={() => setMode(m => m === 'paused' ? 'playing' : 'paused')} aria-label={c.pause}>{icons.pause}</button>
      </div>
      <i className="cs-progress" aria-hidden="true"><span style={{ transform: `scaleX(${hud.progress})` }} /><em /></i>
    </header>}

    {inGame && (powers.length > 0 || hud.gate) && <div className="cs-hud-sub">
      {powers.length > 0 && <ul className="cs-powers" aria-label={c.activePowers}>{powers.map(p => {
        const meta = POWERS.find(o => o.id === p.id)!;
        return <li key={`${p.id}-${p.gen}`} style={{ '--c': meta.color, '--t': `${p.total}s`, '--d': `${p.left - p.total}s` } as CSSProperties} data-paused={mode === 'paused' || undefined}>
          <PowerIcon d={meta.d} /><span><b>{c.powers[p.id][0]}</b><small>{c.powers[p.id][1]}</small></span><i aria-hidden="true" />
        </li>;
      })}</ul>}
      {hud.gate && phase !== 'warp' && <button className="cs-gate" onClick={() => arenaRef.current?.next()} aria-keyshortcuts="N">
        <span><b>{c.gateTitle}</b><small>{(isTouch ? c.gateHintTouch : c.gateHint).replace('{year}', String(nextYear))}</small></span>
        <Key k={isTouch ? gateArrow : 'N'} />
      </button>}
    </div>}

    {inGame && yearLevel && year && <YearCard key={year.id} level={yearLevel} kicker={`${c.year} ${year.index + 1} / ${levels.length}`} cats={catsOf(yearLevel)} fiction={yearLevel.fiction ? c.fiction : undefined} />}
    {mode === 'playing' && phase === 'serve' && <p className="cs-serve" role="status">{isTouch ? c.launchTouch : c.launch}</p>}
    {inGame && pops.map(p => <span key={p.id} className="cs-pop" data-hot={p.hot || undefined} style={{ left: p.x, top: p.y }} aria-hidden="true" onAnimationEnd={() => setPops(ps => ps.filter(o => o.id !== p.id))}>{p.text}</span>)}
    {inGame && relicItem && relic && <aside className="cs-relic" key={relic.key} role="status" style={{ '--c': categoryColor[relicItem.cat] } as CSSProperties} onAnimationEnd={e => { if (e.animationName === 'cs-relic-out') setRelic(null); }}>
      <span className="cs-label">{c.relic}</span>
      <b>{relicItem.title}</b>
      <small>{relicItem.tag} · {relicItem.year}{relicItem.fiction ? ` · ${c.fiction}` : ''}</small>
    </aside>}
    {inGame && hint && (() => {
      const meta = POWERS.find(p => p.id === hint.id)!;
      return <aside className="cs-hint" key={hint.key} role="status" style={{ '--c': meta.color } as CSSProperties} onAnimationEnd={e => { if (e.animationName === 'cs-hint-out') setHint(null); }}>
        <PowerIcon d={meta.d} />
        <span><span className="cs-label">{c.incoming}</span><b>{c.powers[hint.id][0]}</b><small>{c.powers[hint.id][1]}</small></span>
      </aside>;
    })()}

    {mode === 'setup' && <div className="cs-overlay" onClick={e => { if (e.target === e.currentTarget) setMode('idle'); }}>
      <section className="cs-panel cs-setup" role="dialog" aria-modal="true" aria-labelledby="cs-setup-title">
        <div className="cs-panel-top">
          <div><h2 id="cs-setup-title">{c.settingsTitle}</h2><p>{c.settingsCopy}</p></div>
          <LanguageSelect language={language} onLanguage={onLanguage} />
        </div>
        <fieldset className="cs-field">
          <legend className="cs-label">{c.modeLabel}</legend>
          <div className="cs-modes">{GAME_MODES.map(m => <label key={m} className="cs-mode">
            <input type="radio" name="cs-mode" checked={settings.mode === m} onChange={() => updateSettings({ mode: m })} />
            <b>{c.modes[m][0]}</b><small>{c.modes[m][1]}</small>
          </label>)}</div>
        </fieldset>
        <div className="cs-grid">
          <fieldset className="cs-field"><legend className="cs-label">{c.difficulty}</legend>
            {seg('cs-level', settings.level, c.levels.map((l, i) => ({ v: i, label: l.name })), v => updateSettings({ level: v }))}
            <small className="cs-help">{c.levels[settings.level].hint}</small>
          </fieldset>
          <fieldset className="cs-field"><legend className="cs-label">{c.livesLabel}</legend>
            {seg('cs-lives', settings.lives, LIFE_OPTIONS.map(n => ({ v: n, label: n.toLocaleString(language) })), v => updateSettings({ lives: v }), settings.mode === 'zen' || settings.mode === 'rush')}
          </fieldset>
          <fieldset className="cs-field"><legend className="cs-label">{c.powerFreq}</legend>
            {seg('cs-freq', settings.powerFreq, c.freq.map((f, i) => ({ v: i, label: f })), v => updateSettings({ powerFreq: v }))}
          </fieldset>
        </div>
        <div className="cs-row">
          <label className="cs-switch"><span className="cs-label">{c.shake}</span><input type="checkbox" role="switch" checked={settings.shake} onChange={e => updateSettings({ shake: e.target.checked })} /><i aria-hidden="true" /></label>
          <label className="cs-switch"><span className="cs-label">{c.sound}</span><input type="checkbox" role="switch" checked={settings.sound} onChange={e => updateSettings({ sound: e.target.checked })} /><i aria-hidden="true" /></label>
        </div>
        <div className="cs-actions">
          <button className="cs-btn cs-btn-primary" autoFocus onClick={() => startRun(0)}>{c.play}</button>
          <button className="cs-btn" onClick={() => setMode('idle')}>{c.close}</button>
        </div>
      </section>
    </div>}

    {mode === 'paused' && <div className="cs-overlay" data-closing={closing ? 'true' : undefined} onAnimationEnd={overlayEnd}>
      <section className="cs-panel cs-pause" role="dialog" aria-modal="true" aria-labelledby="cs-pause-title">
        <span className="cs-label">{c.modes[settings.mode][0]} · {levels[hud.level]?.year} · {hud.score.toLocaleString(language)}</span>
        <h2 id="cs-pause-title">{c.paused}</h2>
        <p>{c.pausedCopy}</p>
        <button className="cs-btn cs-btn-primary cs-btn-block" autoFocus onClick={() => setMode('playing')}>{c.resume}</button>
        <div className="cs-actions"><button className="cs-btn" onClick={() => startRun(lastStart.current)}>{c.restart}</button><button className="cs-btn" onClick={() => quit()}>{c.quit}</button></div>
      </section>
    </div>}

    {(mode === 'won' || mode === 'over') && results && resultTitle && <div className="cs-overlay" data-won={results.won} data-closing={closing ? 'true' : undefined} onAnimationEnd={overlayEnd}>
      <section className="cs-panel cs-result" role="dialog" aria-modal="true" aria-labelledby="cs-result-title">
        <span className="cs-label">{resultTitle[0]} · {c.modes[results.mode][0]}</span>
        <h2 id="cs-result-title">{resultTitle[1]}</h2>
        <p>{resultTitle[2]}</p>
        {results.record && <span className="cs-record">{c.record}</span>}
        <dl className="cs-stats">
          <div className="cs-stat-main"><dt>{c.finalScore}</dt><dd><CountUp value={results.score} format={n => n.toLocaleString(language)} /></dd></div>
          <div><dt>{c.reached}</dt><dd><CountUp value={results.reached} /></dd></div>
          <div><dt>{c.time}</dt><dd>{formatTime(results.time)}</dd></div>
          <div><dt>{c.bestCombo}</dt><dd>{results.bestCombo}</dd></div>
          <div><dt>{c.best}</dt><dd>{results.best.toLocaleString(language)}</dd></div>
        </dl>
        <button className="cs-btn cs-btn-primary cs-btn-block" autoFocus onClick={() => startRun(lastStart.current)}>{results.won ? c.replay : c.retry}</button>
        <div className="cs-actions">
          <button className="cs-btn" onClick={copyShare}>{copied ? c.copied : c.share}</button>
          <button className="cs-btn" onClick={() => quit('setup')}>{c.customize}</button>
          <button className="cs-btn" onClick={() => quit()}>{c.back}</button>
        </div>
      </section>
    </div>}
  </div>;
}
