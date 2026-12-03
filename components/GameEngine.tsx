'use client';
import { useCallback, useEffect, useRef, useState, type CSSProperties, type Dispatch, type SetStateAction } from 'react';
import { flushSync } from 'react-dom';
import { brandakCopy, gameCopy, getMessages, type Language, type Theme } from '@/lib/i18n';
import LanguageSelect from './LanguageSelect';
import { setMuted, tone } from './sound';
import { ArenaFx } from './fx';

export type Mode = 'idle' | 'setup' | 'playing' | 'paused' | 'won' | 'over';
type Kind = 'normal' | 'multiball' | 'laser' | 'boss';
// Motion fields (ox..bh) drive the floating / dodging: offsets and velocity in px, rotation in deg.
type Brick = {
  el: HTMLElement; stage: number; x: number; y: number; w: number; h: number; points: number; kind: Kind; hp: number; alive: boolean; children: Brick[];
  ox: number; oy: number; mvx: number; mvy: number; rot: number; fear: number; alert: boolean; on: boolean; wakeAt: number; seed: number; side: number; mass: number; bw: number; bh: number;
};
type Ball = { x: number; y: number; vx: number; vy: number; r: number; trail: { x: number; y: number }[] };
// glow: drawn as an additive light dot instead of a square chip · grav overrides the default gravity (negative rises)
type Particle = { x: number; y: number; vx: number; vy: number; life: number; max: number; color: string; size: number; glow?: boolean; grav?: number; spin?: number };
// Pairing intro: t ms since start · x/y the controller on screen (the wave's origin) · waved once the light wave has left it.
type Intro = { t: number; x: number; y: number; waved: boolean };
type Ring = { x: number; y: number; life: number; max: number; r: number; hot: boolean; impactColor?: string };
type Popup = { x: number; y: number; text: string; life: number; hot: boolean };
type Drop = { x: number; y: number; kind: 0 | 1 | 2 };
type Settings = { level: number; lives: number; powerups: boolean; sound: boolean };
type Results = { won: boolean; score: number; time: number; bestCombo: number; progress: number; best: number; record: boolean };
type Props = { mode: Mode; setMode: Dispatch<SetStateAction<Mode>>; language: Language; theme: Theme; onLanguage: (language: Language) => void; onTheme: () => void };

const LEVELS = [
  { speed: 0.65, paddle: 1.45 },
  { speed: 1, paddle: 1 },
  { speed: 1.65, paddle: 0.6 },
];
const LIFE_OPTIONS = [1, 3, 5];
// A run is always dark: the site's palette while the controller pairs, the neon arena's once the wave has passed.
const COLORS = {
  dark: { normal: '#3ee6d3', multiball: '#ff9979', laser: '#ff6fae', boss: '#ffd166', ball: '#fff4ec', glow: '#ff9979', paddleA: '#3ee6d3', paddleB: '#8ff5e8', text: '#ffffff' },
  arena: { normal: '#3ee6d3', multiball: '#a78bfa', laser: '#f472d0', boss: '#ffd166', ball: '#f2fffd', glow: '#3ee6d3', paddleA: '#3ee6d3', paddleB: '#a78bfa', text: '#ffffff' },
};
const GLOW = ['#3ee6d3', '#7cf3e6', '#a78bfa', '#e0fbff'];
// Pairing timeline (ms): the controller blinks and connects, the light wave leaves it at WAVE_AT and
// crosses the screen in WAVE_MS, the stage banner comes at INTRO_END.
const WAVE_AT = 900, WAVE_MS = 1100, INTRO_END = 2300;
const pick = <T,>(list: T[]) => list[Math.floor(Math.random() * list.length)];
const DROP_COLORS = ['#ff9979', '#3ee6d3', '#ff6fae'];
const PADDLE_BOTTOM = 58, PADDLE_H = 12;
const playClearance = (height: number) => clamp(height * .16, 64, 150);
const defaultSettings: Settings = { level: 1, lives: 3, powerups: true, sound: true };
const multiplier = (combo: number) => combo >= 5 ? 5 : combo >= 3 ? 3 : combo >= 2 ? 2 : 1;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const formatTime = (ms: number) => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const store = { get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* storage is optional */ } } };

// Resolution of the soft FX canvas relative to CSS pixels (glows are blurry, so half is invisible).
const SOFT = .5;
// How "alive" the page is. Tier = stage + difficulty offset, so every run escalates:
// Chill 0-0-2, Normal 0-1-3, Chaos 1-2-4 (three stages; the finale jumps a tier so each difficulty still peaks high).
// float: idle levitation · reach: px at which a brick senses the ball · push: dodge force
// max: furthest dodge (px) · look: frames of anticipation · smart: how much it sidesteps the ball's path
const TIERS = [
  { float: .85, reach: 0, push: 0, max: 0, look: 0, smart: 0 },
  { float: 1, reach: 95, push: 1.5, max: 32, look: 4, smart: .35 },
  { float: 1.1, reach: 120, push: 2.3, max: 50, look: 8, smart: .6 },
  { float: 1.2, reach: 145, push: 3.1, max: 68, look: 12, smart: .85 },
  { float: 1.35, reach: 170, push: 3.9, max: 86, look: 16, smart: 1 },
];
const tierFor = (stage: number, level: number) => clamp(stage + level - 1 + (stage >= 2 ? 1 : 0), 0, TIERS.length - 1);
const SPRING = 'cubic-bezier(.3,1.45,.5,1)';

// Where the hero controller sits on screen (the pairing's origin); the screen centre when it isn't visible.
const padPoint = (w: number, h: number) => {
  const el = document.querySelector<HTMLElement>('.brandak-hero-pad');
  const r = el && el.dataset.destroyed !== 'true' ? el.getBoundingClientRect() : null;
  return r && r.width && r.bottom > 40 && r.top < h - 40 ? { x: r.left + r.width / 2, y: r.top + r.height * .48 } : { x: w / 2, y: h * .45 };
};
// The pairing veil (.cs-dim) and the arena reveal are centred on these.
const spotlight = (x: number, y: number) => {
  const st = document.documentElement.style;
  st.setProperty('--cs-ox', `${Math.round(x)}px`); st.setProperty('--cs-oy', `${Math.round(y)}px`);
};

const clearMotion = (el: HTMLElement) => {
  el.style.removeProperty('translate'); el.style.removeProperty('rotate'); el.style.removeProperty('scale');
  delete el.dataset.csFloat; delete el.dataset.csAlert;
};
// Glide a floating brick back to rest (used when the run ends with bricks still standing).
const settle = (b: Brick, reduced: boolean) => {
  if (!b.on) return;
  const el = b.el, from = { translate: el.style.translate || '0px 0px', rotate: el.style.rotate || '0deg', scale: el.style.scale || '1' };
  clearMotion(el); Object.assign(b, { on: false, ox: 0, oy: 0, mvx: 0, mvy: 0, rot: 0, fear: 0, alert: false });
  if (!reduced) el.animate([from, { translate: '0px 0px', rotate: '0deg', scale: '1' }], { duration: 800, easing: SPRING });
};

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

export default function GameEngine({ mode, setMode, language, theme, onLanguage, onTheme }: Props) {
  const t = getMessages(language), c = gameCopy[language], brandak = brandakCopy[language];
  const canvasRef = useRef<HTMLCanvasElement>(null), softRef = useRef<HTMLCanvasElement>(null), hudRef = useRef<HTMLElement>(null);
  const modeRef = useRef(mode); modeRef.current = mode;
  const [settings, setSettings] = useState<Settings>(defaultSettings);
  const [hud, setHud] = useState({ score: 0, lives: 3, combo: 0, stage: 0, progress: 0 });
  const [stageCount, setStageCount] = useState(3);
  const [banner, setBanner] = useState<{ id: number; kicker?: string; title: string; sub?: string; hint?: boolean; tier?: number } | null>(null);
  const [results, setResults] = useState<Results | null>(null);
  const [copied, setCopied] = useState(false);
  const [canLaunch, setCanLaunch] = useState(false);
  const [paired, setPaired] = useState(0); // id of the "Player 1 connected" toast, 0 when hidden
  // All per-frame state lives in one mutable object so the loop never waits on React.
  const [g] = useState(() => ({
    bricks: [] as Brick[], balls: [] as Ball[], parts: [] as Particle[], pops: [] as Popup[], drops: [] as Drop[], shots: [] as { x: number; y: number }[],
    paddle: { x: 0, target: 0, w: 120, wide: 0, laser: 0, shotCd: 0 }, keys: { left: false, right: false },
    stage: 0, stageCount: 3, phase: 'serve' as 'intro' | 'serve' | 'live' | 'outro' | 'done', serveLeft: 0, launchReady: false, camSettled: false,
    stageTotal: 1, agitation: 0, pressure: 0, tier: 0, floatT: 0, awakeStage: -1, rings: [] as Ring[],
    // Neon arena: the pairing intro and the canvas FX (light wave + ambient motes).
    arena: false, intro: null as Intro | null, fx: new ArenaFx(),
    score: 0, lives: 3, combo: 0, bestCombo: 0, time: 0, destroyed: 0, total: 1,
    w: 0, h: 0, s: 1, ceil: 80, cam: 0, reduced: false, settings: defaultSettings,
    shakeAnim: null as Animation | null,
  }));

  useEffect(() => {
    try { const saved = JSON.parse(store.get('casse-settings') || 'null'); if (saved) setSettings({ ...defaultSettings, ...saved }); } catch { /* ignore bad JSON */ }
  }, []);
  useEffect(() => { g.settings = settings; setMuted(!settings.sound); store.set('casse-settings', JSON.stringify(settings)); }, [settings, g]);
  const updateSettings = (patch: Partial<Settings>) => setSettings(s => ({ ...s, ...patch }));

  const sync = useCallback(() => setHud({ score: g.score, lives: g.lives, combo: g.combo, stage: g.stage, progress: Math.round(g.destroyed / g.total * 100) }), [g]);
  // Ball speeds up as the current stage empties (pressure 0 -> 1).
  const speed = () => 6.4 * g.s * LEVELS[g.settings.level].speed * (1 + g.stage * .07) * (1 + g.pressure * .3);
  const paddleBase = () => Math.max(70, 120 * g.s) * LEVELS[g.settings.level].paddle;

  const resize = useCallback(() => {
    const cv = canvasRef.current; if (!cv) return;
    // Sharp layer (ball, sparks, debris) capped at 1.5x; the soft FX layer runs at half CSS resolution.
    const d = Math.min(1.5, window.devicePixelRatio || 1), sc = softRef.current;
    cv.width = innerWidth * d; cv.height = innerHeight * d;
    cv.getContext('2d')?.setTransform(d, 0, 0, d, 0, 0);
    if (sc) { sc.width = Math.ceil(innerWidth * SOFT); sc.height = Math.ceil(innerHeight * SOFT); sc.getContext('2d')?.setTransform(SOFT, 0, 0, SOFT, 0, 0); }
    g.w = innerWidth; g.h = innerHeight; g.s = clamp(innerWidth / 900, .7, 1.25);
    g.ceil = (hudRef.current?.offsetHeight ?? 52) + 4; // offsetHeight ignores the HUD's slide-in transform
  }, [g]);

  const resetBricks = useCallback(() => {
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    document.querySelectorAll<HTMLElement>('[data-breakable="true"]').forEach((el, i) => {
      const broken = el.dataset.destroyed === 'true';
      el.getAnimations().forEach(a => { if (!(a instanceof CSSAnimation) && !(a instanceof CSSTransition)) a.cancel(); });
      el.dataset.destroyed = 'false'; el.inert = false; delete el.dataset.hp; clearMotion(el);
      if (broken && !reduced) el.animate([{ opacity: 0, scale: '.6', translate: '0 -24px' }, { opacity: 1, scale: '1', translate: '0 0' }], { duration: 560, delay: i * 16, easing: 'cubic-bezier(.2,.9,.25,1.2)', fill: 'backwards' });
    });
  }, []);

  const scan = useCallback(() => {
    const els = Array.from(document.querySelectorAll<HTMLElement>('[data-breakable="true"]'))
      .filter(el => !el.closest('[data-game-intro]'));
    g.bricks = els.map(el => {
      const kind = (el.dataset.type || 'normal') as Kind, r = el.getBoundingClientRect();
      const stage = Number(el.closest<HTMLElement>('[data-stage]')?.dataset.stage ?? 0);
      if (kind === 'boss') el.dataset.hp = '3';
      const bw = el.offsetWidth || r.width, bh = el.offsetHeight || r.height; // layout size, ignores running transforms
      return {
        el, stage, x: r.left, y: r.top, w: r.width, h: r.height, points: Number(el.dataset.points) || 100, kind, hp: kind === 'boss' ? 3 : 1, alive: true, children: [] as Brick[],
        ox: 0, oy: 0, mvx: 0, mvy: 0, rot: 0, fear: 0, alert: false, on: false, wakeAt: Infinity,
        seed: Math.random() * 1000, side: Math.random() < .5 ? -1 : 1, mass: clamp(Math.sqrt(bw * bh) / 110, 1, 4.5), bw, bh,
      };
    }).filter(b => b.w > 0 && b.h > 0);
    for (const b of g.bricks) if (b.el.hasAttribute('data-breakable-shell')) b.children = g.bricks.filter(o => o !== b && b.el.contains(o.el));
    g.stageCount = Math.max(...g.bricks.map(b => b.stage)) + 1;
    g.total = g.bricks.length; g.destroyed = 0;
    setStageCount(g.stageCount);
  }, [g]);

  const setStageAttr = (stage: number | null) => { if (stage === null) delete document.documentElement.dataset.csStage; else document.documentElement.dataset.csStage = String(stage); };

  const serve = useCallback((delay: number) => {
    g.phase = 'serve'; g.serveLeft = delay; g.launchReady = false; g.drops = []; g.shots = []; setCanLaunch(false);
    const r = Math.max(5.5, 7.5 * g.s);
    g.balls = [{ x: g.paddle.x, y: g.h - PADDLE_BOTTOM - r - 2, vx: 0, vy: 0, r, trail: [] }];
  }, [g]);

  const launch = useCallback(() => {
    // A click during the pairing skips to the wave, a second one straight to the serve.
    if (g.phase === 'intro' && g.intro) { const it = g.intro; it.t = Math.max(it.t, it.waved ? INTRO_END : WAVE_AT); return; }
    if (g.phase !== 'serve' || !g.launchReady || modeRef.current !== 'playing') return;
    g.phase = 'live'; setBanner(null); setCanLaunch(false);
    const a = (Math.random() - .5) * .6, sp = speed();
    for (const b of g.balls) { b.vx = Math.sin(a) * sp; b.vy = -Math.cos(a) * sp; }
  }, [g]);

  const enterStage = useCallback((stage: number) => {
    Object.assign(g, { stage, agitation: 0, pressure: 0, tier: tierFor(stage, g.settings.level), stageTotal: g.bricks.filter(b => b.alive && b.stage === stage).length || 1 });
    setStageAttr(stage);
  }, [g]);

  // The arena skin lives on <html> so the site's CSS can restyle itself (see game.css).
  const setArena = useCallback((on: boolean) => {
    g.arena = on;
    document.documentElement.classList.toggle('cs-arena', on);
    document.documentElement.classList.remove('cs-intro');
  }, [g]);

  const stageBanner = useCallback(() => setBanner({ id: Date.now(), kicker: `${c.stage} ${g.stage + 1} / ${g.stageCount}`, title: c.stageNames[g.stage] ?? `${c.stage} ${g.stage + 1}`, hint: true, tier: g.tier }), [g, c]);

  const startRun = useCallback(() => {
    g.settings = settings;
    // Mount the playfield before measuring the breakable elements.
    flushSync(() => setMode('playing'));
    window.scrollTo({ top: 0, behavior: 'instant' });
    setArena(false); resetBricks(); scan(); resize(); g.fx.reset();
    Object.assign(g, { score: 0, lives: g.settings.lives, combo: 0, bestCombo: 0, time: 0, parts: [], pops: [], rings: [], floatT: 0, awakeStage: -1, intro: null, reduced: matchMedia('(prefers-reduced-motion: reduce)').matches, cam: scrollY });
    g.paddle = { x: innerWidth / 2, target: innerWidth / 2, w: paddleBase(), wide: 0, laser: 0, shotCd: 0 };
    enterStage(Math.min(...g.bricks.map(b => b.stage)));
    sync(); setResults(null); setCopied(false);
    setPaired(Date.now());
    if (g.reduced) {
      setArena(true);
      serve(600);
      stageBanner();
      return;
    }
    // Pairing intro: a spotlight falls on the hero controller, which spins up and blinks like a pad being
    // paired; once connected a wave of light leaves it and wakes the page on its way (see the loop).
    const { x, y } = padPoint(g.w, g.h);
    spotlight(x, y);
    g.intro = { t: 0, x, y, waved: false };
    g.phase = 'intro'; g.balls = []; g.drops = []; g.shots = []; setCanLaunch(false); setBanner(null);
    document.documentElement.classList.add('cs-intro');
    window.dispatchEvent(new CustomEvent('cs:pair')); // the 3D controller reacts (padScene.ts)
    tone('pair');
  }, [g, settings, resetBricks, scan, resize, enterStage, serve, sync, setMode, setArena, stageBanner]);

  const finish = useCallback((won: boolean) => {
    const best = Number(store.get('casse-best') || 0), record = g.score > best;
    if (record) store.set('casse-best', String(g.score));
    for (const b of g.bricks) if (b.alive) settle(b, g.reduced);
    g.rings = []; g.intro = null; g.fx.reset();
    setResults({ won, score: g.score, time: g.time, bestCombo: g.bestCombo, progress: Math.round(g.destroyed / g.total * 100), best: Math.max(best, g.score), record: record && g.score > 0 });
    g.balls = []; g.phase = 'done'; setBanner(null); setStageAttr(null);
    setMode(won ? 'won' : 'over');
  }, [g, setMode]);

  const quit = useCallback(() => {
    g.balls = []; g.parts = []; g.drops = []; g.rings = []; g.intro = null; g.fx.reset(); g.phase = 'done'; setBanner(null); setStageAttr(null);
    canvasRef.current?.getContext('2d')?.clearRect(0, 0, g.w, g.h);
    softRef.current?.getContext('2d')?.clearRect(0, 0, g.w, g.h);
    setArena(false); resetBricks(); setMode('idle');
  }, [g, resetBricks, setMode, setArena]);

  // Main loop: runs only while playing; everything it touches is in `g`.
  useEffect(() => {
    if (mode !== 'playing') return;
    const ctx = canvasRef.current?.getContext('2d'); if (!ctx) return;
    const sctx = softRef.current?.getContext('2d');
    const site = document.querySelector<HTMLElement>('.site-content');
    let raf = 0, last = performance.now();
    const pal = () => g.arena ? COLORS.arena : COLORS.dark;

    const shake = (power: number) => {
      if (g.reduced || !site || (g.shakeAnim && g.shakeAnim.playState === 'running')) return;
      g.shakeAnim = site.animate([0, 1, 2, 3, 4].map(i => ({ translate: i === 4 ? '0 0' : `${(Math.random() - .5) * power}px ${(Math.random() - .5) * power}px` })), { duration: 180 + power * 8, easing: 'linear' });
    };
    // ---- Pairing intro: controller connects -> a wave of light rolls out of it -> the arena ----
    const wave = (it: Intro) => {
      it.waved = true; tone('wave');
      const { x, y } = it, reach = Math.max(Math.hypot(x, y), Math.hypot(g.w - x, y), Math.hypot(x, g.h - y), Math.hypot(g.w - x, g.h - y));
      document.documentElement.style.setProperty('--cs-reach', `${Math.ceil(reach + 40)}px`); // the arena floor opens with the ring (game.css)
      setArena(true);
      const speed = reach / WAVE_MS; // px per ms: the ring, the lights and the lift-off share one clock
      g.fx.wave(x, y, reach, WAVE_MS / (1000 / 60));
      const live = new Set(g.bricks.filter(b => b.alive && b.stage === g.stage).map(b => b.el));
      // Each visible element lights up with a neon outline the moment the ring touches it;
      // the ones that won't be in play yet just bob as it passes.
      for (const el of Array.from(document.querySelectorAll<HTMLElement>('.brandak-site [data-breakable="true"]'))) {
        if (el.closest('.brandak-hero-pad') || el.querySelector('[data-breakable="true"]')) continue; // the source, and wrappers of other bricks
        const r = el.getBoundingClientRect();
        if (!r.width || r.bottom < 0 || r.top > g.h) continue; // off-screen: nobody would see it
        const delay = Math.hypot(clamp(x, r.left, r.right) - x, clamp(y, r.top, r.bottom) - y) / speed;
        el.animate([
          { outline: '1.5px solid rgba(230,255,251,0)', outlineOffset: '1px' },
          { outline: '1.5px solid rgba(230,255,251,.95)', outlineOffset: '5px', boxShadow: '0 0 26px rgba(62,230,211,.42)', offset: .16 },
          { outline: '1.5px solid rgba(167,139,250,0)', outlineOffset: '13px' },
        ], { duration: 950, delay, easing: 'cubic-bezier(.2,.7,.3,1)' });
        if (!live.has(el)) el.animate([{ translate: '0 -7px', scale: '1.025', offset: .28 }], { duration: 950, delay, easing: 'cubic-bezier(.3,.7,.4,1)' });
      }
      // The stage in play lifts off gently as the light reaches each brick.
      g.awakeStage = g.stage;
      for (const b of g.bricks) if (b.alive && b.stage === g.stage)
        b.wakeAt = g.floatT + Math.hypot(clamp(x, b.x, b.x + b.w) - x, clamp(y, b.y, b.y + b.h) - y) / speed + 80;
    };
    const intro = (dt: number) => {
      const it = g.intro; if (!it) return;
      it.t += dt;
      if (!it.waved) { // follow the controller while the camera settles
        const p = padPoint(g.w, g.h); it.x = p.x; it.y = p.y; spotlight(p.x, p.y);
        if (it.t >= WAVE_AT) wave(it);
      } else if (it.t >= INTRO_END) { g.intro = null; serve(300); stageBanner(); }
    };

    const burst = (b: Brick, x: number, y: number, n: number, shatter = false) => {
      if (g.reduced) return;
      const color = pal()[b.kind];
      for (let i = 0; i < n && g.parts.length < 600; i++) {
        const px = b.x + Math.random() * b.w, py = b.y + Math.random() * b.h, a = Math.atan2(py - y, px - x) + (Math.random() - .5) * .9, v = (1.5 + Math.random() * 5) * g.s;
        const shard = shatter && i % 2 === 0;
        const size = shard ? clamp(Math.min(b.w, b.h) * (.08 + Math.random() * .23), 6, 38) : (2 + Math.random() * 4.5) * g.s;
        const speed = shatter ? v * (shard ? 1.25 : 2) : v;
        g.parts.push({
          x: px, y: py, vx: Math.cos(a) * speed + b.mvx * .25, vy: Math.sin(a) * speed - 1.6 * g.s + b.mvy * .25,
          life: 0, max: 38 + Math.random() * 34, color, size, spin: shard ? (Math.random() - .5) * .32 : undefined,
        });
      }
    };
    const destroy = (b: Brick, hitX: number) => {
      b.alive = false; b.el.dataset.destroyed = 'true'; b.el.inert = true; g.destroyed++; delete b.el.dataset.csAlert; delete b.el.dataset.csFloat;
      // The break starts from wherever the brick is floating and keeps some of its momentum.
      const dir = hitX < b.x + b.w / 2 ? 1 : -1, x = b.ox, y = b.oy, r = b.rot;
      b.el.animate(g.reduced ? [{ opacity: 1 }, { opacity: 0 }] : [
        { opacity: 1, translate: `${x}px ${y}px`, rotate: `${r}deg`, scale: '1' },
        { opacity: .88, translate: `${x + dir * 6}px ${y - 7}px`, rotate: `${r + dir * 3}deg`, scale: '1.04', filter: 'brightness(1.65)', offset: .16 },
        { opacity: 0, translate: `${x + dir * 24 + b.mvx * 5}px ${y + 30 + b.mvy * 4}px`, rotate: `${r + dir * 12}deg`, scale: '.8', filter: 'brightness(1)' },
      ], { duration: g.reduced ? 140 : 280, easing: 'ease-out', fill: 'forwards' });
    };
    // As a stage empties the page panics: at 50% and 20% left, a shockwave jolts the survivors
    // and their dodging grows stronger (pressure / agitation feed into float()).
    const agitate = () => {
      const left = g.bricks.filter(b => b.alive && b.stage === g.stage), ratio = left.length / g.stageTotal;
      g.pressure = 1 - ratio;
      const level = !left.length ? 0 : ratio <= .2 ? 2 : ratio <= .5 ? 1 : 0;
      if (level <= g.agitation) return;
      g.agitation = level;
      g.pops.push({ x: g.w / 2, y: g.h * .42, text: c.fightBack, life: 0, hot: true });
      if (g.reduced) return;
      g.rings.push({ x: g.w / 2, y: g.h * .42, life: 0, max: 44, r: Math.max(g.w, g.h) * .55, hot: true });
      for (const b of left) if (b.on) {
        const a = Math.random() * Math.PI * 2, v = (level === 2 ? 6.5 : 4.5) * g.s / Math.sqrt(b.mass);
        b.mvx += Math.cos(a) * v; b.mvy += Math.sin(a) * v;
      }
    };

    // Floating + dodging. A damped spring pulls each brick toward a drifting "levitation" point,
    // while every ball nearby pushes it away (sideways out of the ball's path at higher tiers).
    const float = (dt: number) => {
      if (g.reduced) return;
      const f = dt / (1000 / 60), T = TIERS[g.tier], col = pal();
      g.floatT += dt;
      const now = g.floatT, sec = now / 1000;
      // First launch of a stage: the page lifts off in a ripple spreading from the ball.
      if (g.phase === 'live' && g.awakeStage !== g.stage) {
        g.awakeStage = g.stage;
        const ox = g.balls[0]?.x ?? g.w / 2, oy = g.balls[0]?.y ?? g.h;
        for (const b of g.bricks) if (b.alive && b.stage === g.stage) b.wakeAt = now + Math.min(650, Math.hypot(b.x + b.w / 2 - ox, b.y + b.h / 2 - oy) * .55);
        g.rings.push({ x: ox, y: oy, life: 0, max: 50, r: Math.hypot(g.w, g.h) * .7, hot: false });
      }
      const boost = 1 + g.pressure * .4 + g.agitation * .15, reach = T.reach * g.s * (1 + g.pressure * .25);
      for (const b of g.bricks) {
        if (!b.alive || b.stage !== g.stage || now < b.wakeAt || b.children.some(o => o.alive)) continue;
        const root = Math.sqrt(b.mass), hx = b.x - b.ox, hy = b.y - b.oy;
        if (!b.on) { // lift-off kick
          b.on = true; b.el.dataset.csFloat = 'true';
          b.mvx += (Math.random() - .5) * 3 * g.s / root; b.mvy -= (2.5 + Math.random() * 3) * g.s / root;
        }
        // Levitation target: each brick bobs on its own slow rhythm.
        const wake = Math.min(1, (now - b.wakeAt) / 900), amp = wake * T.float * g.s / root, sd = b.seed;
        const tx = Math.sin(sec * (.9 + (sd * .61) % .8) + sd * 2.1) * 4 * amp;
        const ty = (Math.sin(sec * (1.5 + (sd * .37) % 1.1) + sd) + .3 * Math.sin(sec * 3.4 + sd * 1.7)) * 7 * amp;
        const tr = Math.sin(sec * (1.1 + (sd * .83) % .9) + sd * 3.3) * 1.6 * wake * T.float / b.mass;
        // Dodge: sense every ball, looking a few frames ahead along its path.
        let fx = 0, fy = 0, fear = 0;
        if (reach) for (const ball of g.balls) {
          let best = Infinity, qx = ball.x, qy = ball.y;
          for (let i = 0; i <= 3; i++) {
            const t = i / 3 * T.look, x = ball.x + ball.vx * t, y = ball.y + ball.vy * t;
            const d = Math.hypot(Math.max(b.x - x, 0, x - b.x - b.w), Math.max(b.y - y, 0, y - b.y - b.h)) + t * .8 * g.s;
            if (d < best) { best = d; qx = x; qy = y; }
          }
          if (best >= reach) continue;
          const s = (1 - best / reach) ** 2; fear = Math.max(fear, s);
          let ax = b.x + b.w / 2 - qx, ay = b.y + b.h / 2 - qy; const al = Math.hypot(ax, ay) || 1; ax /= al; ay /= al;
          let dx = ax, dy = ay;
          const sp = Math.hypot(ball.vx, ball.vy);
          if (sp > .1 && T.smart) {
            const ux = ball.vx / sp, uy = ball.vy / sp, along = ax * ux + ay * uy;
            if (along > 0) { // the ball is coming at it: step out of its path
              let px = ax - along * ux, py = ay - along * uy; const pl = Math.hypot(px, py);
              if (pl < .05) { px = -uy * b.side; py = ux * b.side; } else { px /= pl; py /= pl; }
              dx = ax * (1 - T.smart) + px * T.smart; dy = ay * (1 - T.smart) + py * T.smart;
              const dl = Math.hypot(dx, dy) || 1; dx /= dl; dy /= dl;
            }
          }
          const push = s * T.push * g.s * boost / b.mass;
          fx += dx * push; fy += dy * push;
        }
        // Spring integration (semi-implicit Euler, per 60fps frame).
        b.mvx += (.055 * (tx - b.ox) - .2 * b.mvx + fx) * f;
        b.mvy += (.055 * (ty - b.oy) - .2 * b.mvy + fy) * f;
        b.ox += b.mvx * f; b.oy += b.mvy * f;
        // Never flee further than the tier allows, nor so far that a centred shot can miss.
        const lim = Math.min((T.max * boost + 18) * g.s / root, Math.max(b.bw, b.bh) * .45 + 8), ol = Math.hypot(b.ox, b.oy);
        if (ol > lim) { b.ox *= lim / ol; b.oy *= lim / ol; b.mvx *= .5; b.mvy *= .5; }
        // Stay on screen: off the edges, below the HUD, above the paddle zone.
        const minX = Math.min(0, 6 - hx), maxX = Math.max(0, g.w - 6 - hx - b.w);
        const minY = Math.min(0, g.ceil + 6 - hy), maxY = Math.max(0, g.h - PADDLE_BOTTOM - playClearance(g.h) - hy - b.h);
        if (b.ox < minX) { b.ox = minX; b.mvx = Math.abs(b.mvx) * .3; } else if (b.ox > maxX) { b.ox = maxX; b.mvx = -Math.abs(b.mvx) * .3; }
        if (b.oy < minY) { b.oy = minY; b.mvy = Math.abs(b.mvy) * .3; } else if (b.oy > maxY) { b.oy = maxY; b.mvy = -Math.abs(b.mvy) * .3; }
        // Tilt into the motion, stretch along it (squash & stretch).
        b.rot += (tr + clamp(b.mvx * 1.2, -7, 7) / b.mass - b.rot) * (1 - Math.pow(.8, f));
        const sp = Math.hypot(b.mvx, b.mvy), st = Math.min(.07, sp * .011) / root, kx = sp ? Math.abs(b.mvx) / sp : 0, ky = sp ? Math.abs(b.mvy) / sp : 0;
        const el = b.el;
        el.style.translate = `${b.ox.toFixed(2)}px ${b.oy.toFixed(2)}px`;
        el.style.rotate = `${b.rot.toFixed(3)}deg`;
        el.style.scale = `${(1 + st * (kx - .6 * ky)).toFixed(4)} ${(1 + st * (ky - .6 * kx)).toFixed(4)}`;
        // Panic outline while the ball is close (with hysteresis so it doesn't flicker).
        b.fear += (fear - b.fear) * (1 - Math.pow(.75, f));
        if (!b.alert && b.fear > .3) { b.alert = true; el.dataset.csAlert = 'true'; }
        else if (b.alert && b.fear < .12) { b.alert = false; delete el.dataset.csAlert; }
        // A fast dodge leaves a little dust trail.
        if (sp > 2.4 * g.s && g.parts.length < 500 && Math.random() < .35 * f) {
          const cx = b.x + b.w / 2 - b.mvx / sp * b.w * .4, cy = b.y + b.h / 2 - b.mvy / sp * b.h * .4;
          g.parts.push({ x: cx, y: cy, vx: -b.mvx * .25 + (Math.random() - .5), vy: -b.mvy * .25 + (Math.random() - .5), life: 0, max: 22 + Math.random() * 14, color: col[b.kind], size: (1.5 + Math.random() * 2) * g.s });
        }
      }
    };
    const nextStage = () => {
      if (g.bricks.some(b => b.alive && b.stage === g.stage)) return;
      const bonus = 250 * (g.stage + 1); g.score += bonus; tone('power');
      const remaining = g.bricks.filter(b => b.alive).map(b => b.stage);
      if (!remaining.length) {
        g.phase = 'outro'; g.balls = []; g.drops = []; g.shots = []; setStageAttr(null);
        setBanner({ id: Date.now(), kicker: `+${bonus.toLocaleString(language)} · ${c.bonus}`, title: t.wonTitle });
      } else {
        const done = g.stage; enterStage(Math.min(...remaining)); serve(600);
        setBanner({ id: Date.now(), kicker: `${c.stage} ${done + 1} ${c.cleared} · +${bonus.toLocaleString(language)}`, title: c.stageNames[g.stage] ?? `${c.stage} ${g.stage + 1}`, sub: `${c.stage} ${g.stage + 1} / ${g.stageCount}`, hint: true, tier: g.tier });
      }
      sync();
    };
    const impact = (b: Brick, x: number, y: number) => {
      g.combo++; g.bestCombo = Math.max(g.bestCombo, g.combo);
      const mult = multiplier(g.combo);
      if (b.kind === 'boss' && b.hp > 1) {
        b.hp--; b.el.dataset.hp = String(b.hp); g.score += 25 * mult; tone('boss'); shake(8); burst(b, x, y, 10);
        if (!g.reduced) b.el.animate([{ filter: 'brightness(2.2) saturate(1.6)', scale: '1.04' }, { filter: 'none', scale: '1' }], { duration: 280 });
        g.pops.push({ x, y, text: `${b.hp} HP`, life: 0, hot: true }); sync(); return;
      }
      const pts = b.points * mult; g.score += pts;
      tone(b.kind === 'boss' ? 'boss' : 'break', g.combo); shake(b.kind === 'boss' ? 16 : 5); burst(b, x, y, b.kind === 'boss' ? 46 : 24, true);
      if (!g.reduced) {
        const hot = b.kind === 'boss';
        const r = (hot ? 86 : 51) * g.s;
        g.rings.push({ x, y, life: 0, max: 22, r, hot, impactColor: pal()[b.kind] });
        g.rings.push({ x, y, life: -4, max: 22, r: r * 1.22, hot });
      }
      const scoreX = clamp(x + (x < g.w / 2 ? 1 : -1) * 64 * g.s, 44, g.w - 44);
      g.pops.push({ x: scoreX, y: Math.max(g.ceil + 26, y - 26 * g.s), text: mult > 1 ? `+${pts} ×${mult}` : `+${pts}`, life: 0, hot: mult > 1 });
      destroy(b, x); agitate();
      if (g.settings.powerups && (b.kind === 'multiball' || b.kind === 'laser')) g.drops.push({ x, y, kind: b.kind === 'multiball' ? 0 : Math.random() < .5 ? 1 : 2 });
      sync(); nextStage();
    };
    const loseLife = () => {
      g.lives--; g.combo = 0; g.paddle.wide = 0; g.paddle.laser = 0; tone('boss'); shake(18); sync();
      if (g.lives <= 0) { finish(false); return; }
      serve(500);
      setBanner({ id: Date.now(), kicker: t.lives, title: '●'.repeat(g.lives), hint: true });
    };

    const camera = (dt: number) => {
      let top = Infinity, bottom = -Infinity;
      // Frame the bricks' resting places, not where they float, so dodges don't drag the camera.
      for (const b of g.bricks) if (b.alive && b.stage === g.stage) { top = Math.min(top, b.y - b.oy); bottom = Math.max(bottom, b.y - b.oy + b.h); }
      const sy = scrollY, max = document.documentElement.scrollHeight - g.h;
      let target = sy;
      if (g.phase === 'intro' || g.phase === 'outro') target = 0;
      else if (top < Infinity) {
        // Keep space above the paddle even when the room is taller than the viewport.
        const lo = sy + bottom - (g.h - PADDLE_BOTTOM - playClearance(g.h)), hi = sy + top - g.ceil - 16;
        if (lo > hi) target = lo;
        else target = clamp(sy, lo, hi);
      }
      target = clamp(target, 0, Math.max(0, max));
      g.camSettled = Math.abs(target - g.cam) < 12;
      g.cam += (target - g.cam) * (1 - Math.exp(-dt / (g.phase === 'outro' ? 420 : 300)));
      if (Math.abs(g.cam - sy) >= .5) window.scrollTo({ top: g.cam, behavior: 'instant' });
      const moved = scrollY - sy;
      if (moved) { for (const o of [...g.parts, ...g.pops, ...g.bricks, ...g.rings]) o.y -= moved; g.fx.shift(moved); }
      if (g.phase === 'outro' && g.cam < 2 && g.parts.length < 40) finish(true);
    };

    const update = (dt: number) => {
      const f = dt / (1000 / 60), p = g.paddle, w = g.w, h = g.h, py = h - PADDLE_BOTTOM;
      if (g.phase !== 'outro' && g.phase !== 'intro') g.time += dt;
      float(dt); // write transforms first, then read rects once so hitboxes match what's on screen
      for (const b of g.bricks) if (b.alive && b.stage === g.stage) { const r = b.el.getBoundingClientRect(); b.x = r.left; b.y = r.top; b.w = r.width; b.h = r.height; }
      camera(dt);
      if (g.phase === 'done') return;
      if (g.phase === 'intro') intro(dt);

      const ks = 12 * g.s * f;
      if (g.keys.left) p.target -= ks; if (g.keys.right) p.target += ks;
      p.wide = Math.max(0, p.wide - dt); p.laser = Math.max(0, p.laser - dt);
      p.w += ((p.wide > 0 ? paddleBase() * 1.6 : paddleBase()) - p.w) * Math.min(1, .2 * f);
      p.target = clamp(p.target, p.w / 2 + 6, w - p.w / 2 - 6);
      p.x += (p.target - p.x) * (1 - Math.pow(.62, f));

      if (g.phase === 'serve') {
        g.serveLeft -= dt; for (const b of g.balls) { b.x = p.x; b.y = py - b.r - 2; }
        // Give the camera time to settle, but moving targets must never prevent a serve.
        if (!g.launchReady && g.serveLeft <= 0 && (g.camSettled || g.serveLeft <= -900)) {
          g.launchReady = true;
          setCanLaunch(true);
        }
      }
      if (p.laser > 0 && g.phase === 'live') { p.shotCd -= dt; if (p.shotCd <= 0) { p.shotCd = 240; g.shots.push({ x: p.x - p.w * .36, y: py }, { x: p.x + p.w * .36, y: py }); } }

      const ready = (b: Brick) => b.alive && b.stage === g.stage && b.children.every(o => !o.alive);
      if (g.phase === 'live') for (const ball of g.balls) {
        const sp = speed(), steps = Math.max(1, Math.ceil(Math.hypot(ball.vx, ball.vy) * f / (ball.r * .7)));
        for (let i = 0; i < steps; i++) {
          ball.x += ball.vx * f / steps; ball.y += ball.vy * f / steps;
          if (ball.x < ball.r) { ball.x = ball.r; ball.vx = Math.abs(ball.vx); }
          if (ball.x > w - ball.r) { ball.x = w - ball.r; ball.vx = -Math.abs(ball.vx); }
          if (ball.y < g.ceil + ball.r) { ball.y = g.ceil + ball.r; ball.vy = Math.abs(ball.vy); }
          if (ball.vy > 0 && ball.y + ball.r >= py && ball.y - ball.r <= py + PADDLE_H && Math.abs(ball.x - p.x) <= p.w / 2 + ball.r) {
            const a = clamp((ball.x - p.x) / (p.w / 2), -1, 1) * 1.05 + (Math.random() - .5) * .14; // jitter avoids endless vertical loops
            ball.vx = Math.sin(a) * sp; ball.vy = -Math.cos(a) * sp; ball.y = py - ball.r;
            tone('paddle'); if (g.combo) { g.combo = 0; sync(); }
          }
          let hit: Brick | null = null;
          for (const b of g.bricks) {
            if (!ready(b)) continue;
            const cx = clamp(ball.x, b.x, b.x + b.w), cy = clamp(ball.y, b.y, b.y + b.h), dx = ball.x - cx, dy = ball.y - cy;
            if (dx * dx + dy * dy >= ball.r * ball.r) continue;
            // Push the ball out along the shallow axis so it never sits inside a brick.
            if (dx === 0 && dy === 0) { ball.vy = -ball.vy; ball.y += ball.vy > 0 ? ball.r : -ball.r; }
            else if (Math.abs(dx) > Math.abs(dy)) { ball.vx = Math.sign(dx) * Math.abs(ball.vx); ball.x = cx + Math.sign(dx) * ball.r; }
            else { ball.vy = Math.sign(dy) * Math.abs(ball.vy); ball.y = cy + Math.sign(dy) * ball.r; }
            hit = b; impact(b, cx, cy); break;
          }
          if (hit && g.phase !== 'live') break;
        }
        // Never let the ball crawl sideways forever.
        const s2 = Math.hypot(ball.vx, ball.vy) || sp;
        if (Math.abs(ball.vy) < s2 * .28) { ball.vy = (ball.vy < 0 ? -1 : 1) * s2 * .28; ball.vx = Math.sign(ball.vx || 1) * Math.sqrt(s2 * s2 - ball.vy * ball.vy); }
        ball.trail.push({ x: ball.x, y: ball.y }); if (ball.trail.length > 12) ball.trail.shift();
      }
      if (g.phase === 'live') {
        g.balls = g.balls.filter(b => b.y - b.r < h + 10);
        if (!g.balls.length) loseLife();
      }

      for (const d of g.drops) d.y += 2.6 * g.s * f;
      g.drops = g.drops.filter(d => {
        if (d.y > py - 10 && d.y < py + 16 && Math.abs(d.x - p.x) < p.w / 2 + 30 * g.s) {
          tone('power');
          if (d.kind === 0) { const base = g.balls[0]; if (base && g.phase === 'live') for (const a of [-.5, .5]) { const sp = speed(), ang = Math.atan2(base.vx, -base.vy) + a; g.balls.push({ x: base.x, y: base.y, vx: Math.sin(ang) * sp, vy: -Math.abs(Math.cos(ang) * sp), r: base.r, trail: [] }); } }
          else if (d.kind === 1) p.wide = 10000; else { p.laser = 8000; p.shotCd = 0; }
          g.pops.push({ x: d.x, y: py - 30, text: t.powerups[d.kind], life: 0, hot: true });
          return false;
        }
        return d.y < h + 30;
      });
      g.shots = g.shots.filter(s => {
        s.y -= 11 * g.s * f;
        const b = g.bricks.find(q => ready(q) && s.x >= q.x && s.x <= q.x + q.w && s.y >= q.y && s.y <= q.y + q.h);
        if (b) { impact(b, s.x, s.y); return false; }
        return s.y > g.ceil;
      });
      for (const a of g.parts) { a.x += a.vx * f; a.y += a.vy * f; a.vy += (a.grav ?? .14) * g.s * f; a.vx *= Math.pow(.985, f); a.life += f; }
      g.parts = g.parts.filter(a => a.life < a.max);
      for (const a of g.pops) { a.y -= .7 * f; a.life += f; }
      g.pops = g.pops.filter(a => a.life < 55);
      for (const r of g.rings) r.life += f;
      g.rings = g.rings.filter(r => r.life < r.max);
      if (!g.reduced) g.fx.update(f, w, h, g.s, g.arena);
      // In the arena the ball sheds little neon sparks as it flies.
      if (g.arena && !g.reduced && g.phase === 'live') for (const ball of g.balls) if (g.parts.length < 800 && Math.random() < .6 * f) {
        g.parts.push({ x: ball.x + (Math.random() - .5) * ball.r, y: ball.y + (Math.random() - .5) * ball.r, vx: -ball.vx * .06 + (Math.random() - .5) * .5, vy: -ball.vy * .06 + (Math.random() - .5) * .5, life: 0, max: 16 + Math.random() * 14, color: pick(GLOW), size: (1.2 + Math.random() * 2) * g.s, glow: true, grav: 0 });
      }
    };

    const render = () => {
      const col = pal(), p = g.paddle, w = g.w, h = g.h, py = h - PADDLE_BOTTOM;
      ctx.clearRect(0, 0, w, h);
      if (sctx) { sctx.clearRect(0, 0, w, h); if (!g.reduced) g.fx.renderSoft(sctx, w, h, g.arena); }
      if (!g.reduced) g.fx.renderBack(ctx);
      // Shockwaves: the lift-off ripple and the "page fights back" jolt.
      for (const r of g.rings) {
        if (r.life < 0) continue; // delayed echo ring
        const k = r.life / r.max, e = 1 - Math.pow(1 - k, 3);
        ctx.globalAlpha = (1 - k) * .5; ctx.strokeStyle = r.impactColor ?? (r.hot ? col.boss : col.glow); ctx.lineWidth = 3 * (1 - k) + .6;
        ctx.beginPath(); ctx.arc(r.x, r.y, 12 + e * r.r, 0, Math.PI * 2); ctx.stroke();
        ctx.globalAlpha = (1 - k) * .25; ctx.beginPath(); ctx.arc(r.x, r.y, 12 + e * r.r * .82, 0, Math.PI * 2); ctx.stroke();
        if (r.impactColor && k < .45) {
          const flashRadius = r.r * (.32 + e * .45);
          const flash = ctx.createRadialGradient(r.x, r.y, 0, r.x, r.y, flashRadius);
          flash.addColorStop(0, '#ffffff');
          flash.addColorStop(.24, r.impactColor);
          flash.addColorStop(1, 'transparent');
          ctx.globalAlpha = .75 * (1 - k / .45) ** 2;
          ctx.fillStyle = flash;
          ctx.fillRect(r.x - flashRadius, r.y - flashRadius, flashRadius * 2, flashRadius * 2);
        }
      }
      ctx.globalAlpha = 1;
      for (const a of g.parts) {
        if (a.glow) continue;
        ctx.globalAlpha = 1 - a.life / a.max;
        ctx.fillStyle = a.color;
        if (a.spin === undefined) {
          ctx.fillRect(a.x, a.y, a.size, a.size);
          continue;
        }
        ctx.save();
        ctx.translate(a.x, a.y);
        ctx.rotate(a.spin * (a.life + 8));
        ctx.beginPath();
        ctx.moveTo(-a.size * .55, -a.size * .35);
        ctx.lineTo(a.size * .6, a.size * (a.spin < 0 ? -.25 : .12));
        ctx.lineTo(a.size * .16, a.size * .42);
        ctx.lineTo(-a.size * .14, a.size * .55);
        ctx.closePath();
        const facet = ctx.createLinearGradient(-a.size / 2, -a.size / 2, a.size / 2, a.size / 2);
        facet.addColorStop(0, '#f2fffd');
        facet.addColorStop(.24, a.color);
        facet.addColorStop(.62, '#153741');
        facet.addColorStop(1, a.color);
        ctx.fillStyle = facet;
        ctx.fill();
        ctx.strokeStyle = a.color;
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-a.size * .55, -a.size * .35);
        ctx.lineTo(a.size * .16, a.size * .42);
        ctx.strokeStyle = '#e8fffc';
        ctx.lineWidth = .7;
        ctx.stroke();
        ctx.restore();
      }
      ctx.globalCompositeOperation = 'lighter';
      for (const a of g.parts) if (a.glow) { const k = a.life / a.max; ctx.globalAlpha = (1 - k) * .9; ctx.fillStyle = a.color; ctx.beginPath(); ctx.arc(a.x, a.y, a.size * (1 - k * .6), 0, Math.PI * 2); ctx.fill(); }
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      if (!g.reduced) g.fx.renderFront(ctx);
      ctx.textAlign = 'center';
      for (const d of g.drops) {
        const dw = 74 * g.s, dh = 22 * g.s;
        ctx.fillStyle = DROP_COLORS[d.kind]; ctx.beginPath(); ctx.roundRect(d.x - dw / 2, d.y - dh / 2, dw, dh, dh / 2); ctx.fill();
        ctx.fillStyle = '#071a1a'; ctx.font = `700 ${Math.round(9 * g.s)}px 'DM Mono', monospace`; ctx.fillText(t.powerups[d.kind], d.x, d.y + 3 * g.s);
      }
      ctx.fillStyle = col.laser;
      for (const s of g.shots) ctx.fillRect(s.x - 1.5, s.y - 14, 3, 14);
      for (const a of g.pops) {
        ctx.globalAlpha = 1 - a.life / 55; ctx.font = `700 ${Math.round((a.hot ? 17 : 14) * g.s)}px 'Space Grotesk', sans-serif`;
        ctx.fillStyle = a.hot ? col.boss : col.text; ctx.fillText(a.text, a.x, a.y);
      }
      ctx.globalAlpha = 1;
      // Paddle: soft glow + gradient body + highlight.
      const grad = ctx.createLinearGradient(p.x - p.w / 2, 0, p.x + p.w / 2, 0);
      grad.addColorStop(0, col.paddleA); grad.addColorStop(.5, col.paddleB); grad.addColorStop(1, col.paddleA);
      ctx.save(); ctx.shadowBlur = 24; ctx.shadowColor = p.laser > 0 ? col.laser : col.paddleA; ctx.fillStyle = grad;
      ctx.beginPath(); ctx.roundRect(p.x - p.w / 2, py, p.w, PADDLE_H, PADDLE_H / 2); ctx.fill(); ctx.restore();
      ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.fillRect(p.x - p.w / 2 + 8, py + 2, p.w - 16, 1.5);
      if (p.laser > 0) { ctx.fillStyle = col.laser; ctx.fillRect(p.x - p.w * .36 - 2, py - 5, 4, 6); ctx.fillRect(p.x + p.w * .36 - 2, py - 5, 4, 6); }
      for (const b of g.balls) {
        b.trail.forEach((pt, i) => { ctx.globalAlpha = (i / b.trail.length) * .22; ctx.fillStyle = col.glow; ctx.beginPath(); ctx.arc(pt.x, pt.y, b.r * (.4 + .6 * i / b.trail.length), 0, Math.PI * 2); ctx.fill(); });
      }
      ctx.globalAlpha = 1;
      for (const b of g.balls) {
        ctx.save();
        ctx.shadowBlur = 12;
        ctx.shadowColor = col.glow;
        ctx.fillStyle = col.ball;
        ctx.strokeStyle = '#081519';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fill();
        ctx.restore();
      }
      if (g.phase === 'serve' && g.balls[0] && !g.reduced) {
        const b = g.balls[0], k = (performance.now() % 1200) / 1200;
        ctx.strokeStyle = col.glow; ctx.globalAlpha = .6 * (1 - k); ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(b.x, b.y, b.r + 4 + k * 18, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1;
      }
    };

    const loop = (now: number) => {
      // rAF's timestamp can predate the performance.now() taken when the effect started: never step backwards.
      const dt = Math.max(0, Math.min(50, now - last)); last = now;
      if (g.phase === 'done') return;
      update(dt);
      if ((g.phase as string) === 'done' || modeRef.current !== 'playing') return;
      render();
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [mode, g, c, t, language, enterStage, serve, sync, finish, setArena, stageBanner]);

  useEffect(() => { resize(); addEventListener('resize', resize); return () => removeEventListener('resize', resize); }, [resize]);
  useEffect(() => {
    const active = mode === 'playing' || mode === 'paused';
    document.documentElement.classList.toggle('game-active', active);
    // The arena outlives the run under the result screen; it clears once the player leaves or restarts.
    if (!active) { g.arena = false; document.documentElement.classList.remove('cs-intro'); if (mode !== 'won' && mode !== 'over') document.documentElement.classList.remove('cs-arena'); }
    if (active) requestAnimationFrame(resize);
    return () => document.documentElement.classList.remove('game-active');
  }, [mode, resize, g]);

  useEffect(() => {
    const playing = () => modeRef.current === 'playing';
    const pause = () => { if (playing()) { g.keys = { left: false, right: false }; setMode('paused'); } };
    const move = (x: number) => { if (playing()) g.paddle.target = x; };
    const onMouse = (e: MouseEvent) => move(e.clientX);
    const onTouch = (e: TouchEvent) => { if (e.touches[0]) move(e.touches[0].clientX); };
    const onDown = (e: PointerEvent) => { if (playing() && !(e.target as HTMLElement)?.closest('button,a,select,input')) launch(); };
    const onKey = (e: KeyboardEvent, down: boolean) => {
      if (e.target instanceof HTMLSelectElement || e.target instanceof HTMLInputElement) return;
      if (down && (e.key === ' ' || e.key === 'Escape' || e.key === 'p' || e.key === 'P')) {
        if (e.key === ' ' && !playing() && modeRef.current !== 'paused') return;
        if (playing()) { e.preventDefault(); pause(); } else if (modeRef.current === 'paused') { e.preventDefault(); setMode('playing'); }
        return;
      }
      if (!playing()) return;
      if (e.key === 'ArrowLeft' || e.key === 'a') { e.preventDefault(); g.keys.left = down; }
      else if (e.key === 'ArrowRight' || e.key === 'd') { e.preventDefault(); g.keys.right = down; }
      else if (e.key === 'Enter' || e.key === 'ArrowUp') { e.preventDefault(); if (down) launch(); }
    };
    const kd = (e: KeyboardEvent) => onKey(e, true), ku = (e: KeyboardEvent) => onKey(e, false);
    const onVisibility = () => { if (document.hidden) pause(); };
    addEventListener('mousemove', onMouse); addEventListener('touchstart', onTouch, { passive: true }); addEventListener('touchmove', onTouch, { passive: true });
    addEventListener('pointerdown', onDown); addEventListener('keydown', kd); addEventListener('keyup', ku); document.addEventListener('visibilitychange', onVisibility);
    return () => {
      removeEventListener('mousemove', onMouse); removeEventListener('touchstart', onTouch); removeEventListener('touchmove', onTouch);
      removeEventListener('pointerdown', onDown); removeEventListener('keydown', kd); removeEventListener('keyup', ku); document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [g, launch, setMode]);

  // Overlay dialogs: Escape on the setup menu closes it.
  useEffect(() => {
    if (mode !== 'setup') return;
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setMode('idle'); };
    addEventListener('keydown', esc); return () => removeEventListener('keydown', esc);
  }, [mode, setMode]);

  const copyShare = async () => {
    if (!results) return;
    try { await navigator.clipboard.writeText(brandak.shareSummary.replace('{score}', results.score.toLocaleString(language))); setCopied(true); } catch { /* clipboard may be blocked */ }
  };
  const mult = multiplier(hud.combo), inGame = mode === 'playing' || mode === 'paused';
  const icons = {
    pause: <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14M16 5v14" /></svg>,
    soundOn: <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4Z" /><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" /></svg>,
    soundOff: <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4Z" /><path d="m17 9 5 6m0-6-5 6" /></svg>,
    theme: theme === 'dark' ? <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg> : <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.5 15.5A8.5 8.5 0 0 1 8.5 3.5 8.5 8.5 0 1 0 20.5 15.5Z" /></svg>,
  };

  return <div className="cs-ui">
    <canvas ref={softRef} className="cs-canvas cs-soft" hidden={!inGame} aria-hidden="true" />
    <canvas ref={canvasRef} className="cs-canvas" hidden={!inGame} aria-hidden="true" />
    {(inGame || mode === 'won' || mode === 'over') && <div className="cs-arena-bg" aria-hidden="true"><i /><i /></div>}
    {inGame && <div className="cs-dim" aria-hidden="true" />}
    {inGame && paired > 0 && <div className="cs-pair" key={paired} role="status" onAnimationEnd={e => { if (e.target === e.currentTarget) setPaired(0); }}>
      <svg className="cs-pair-pad" viewBox="0 0 32 24" aria-hidden="true"><path d="M9 4h14c4 0 6.5 3 7.4 7.6l1 5.6c.5 3-1.7 5.2-4 4.6-1.6-.4-2.6-1.8-3.8-3.4L22 16h-12l-1.6 2.4c-1.2 1.6-2.2 3-3.8 3.4-2.3.6-4.5-1.6-4-4.6l1-5.6C2.5 7 5 4 9 4Z" /><path d="M8 9v5M5.5 11.5h5" /><circle cx="22.5" cy="9.6" r="1.1" /><circle cx="25.5" cy="12.4" r="1.1" /></svg>
      <span className="cs-pair-copy"><b>{c.player1}</b><small>{c.connected}</small></span>
      <span className="cs-pair-dots" aria-hidden="true"><i data-on="true" /><i /><i /><i /></span>
    </div>}

    {mode === 'idle' && <div className="cs-dock">
      <span className="cs-dock-kicker">{t.idleTop}</span>
      <button className="cs-btn cs-btn-primary cs-dock-btn" onClick={() => setMode('setup')}>
        <span className="cs-dock-ball" aria-hidden="true" />{t.activate.replace(/^\S+\s/, '')}
      </button>
      <small>{t.idleBottom}</small>
    </div>}

    {inGame && <header className="cs-hud" ref={hudRef} aria-label={t.game}>
      <div className="cs-hud-stage">
        <span className="cs-label">{c.stage} {hud.stage + 1}/{stageCount}</span>
        <b>{c.stageNames[hud.stage] ?? ''}</b>
        <ol className="cs-pips" aria-hidden="true">{Array.from({ length: stageCount }, (_, i) => <li key={i} data-state={i < hud.stage ? 'done' : i === hud.stage ? 'now' : undefined} />)}</ol>
      </div>
      <div className="cs-hud-score">
        <span className="cs-label">{t.score}</span>
        <b key={hud.score} className="cs-bump" aria-live="off">{hud.score.toLocaleString(language)}</b>
      </div>
      <div className="cs-hud-right">
        <div className="cs-combo" data-heat={mult}><span className="cs-label">{t.combo}</span><b key={mult}>×{mult}</b></div>
        <div className="cs-lives" role="img" aria-label={`${t.lives}: ${hud.lives}`}>{Array.from({ length: settings.lives }, (_, i) => <i key={i} data-on={i < hud.lives} />)}</div>
        <button className="cs-icon" onClick={() => updateSettings({ sound: !settings.sound })} aria-label={c.sound} aria-pressed={settings.sound}>{settings.sound ? icons.soundOn : icons.soundOff}</button>
        <button className="cs-icon" onClick={() => setMode('paused')} aria-label={c.pause}>{icons.pause}</button>
      </div>
      <i className="cs-progress" aria-hidden="true"><span style={{ transform: `scaleX(${hud.progress / 100})` }} /></i>
    </header>}

    {mode === 'playing' && banner && <div className="cs-banner" key={banner.id} role="status">
      {banner.kicker && <span className="cs-banner-kicker">{banner.kicker}</span>}
      <strong>{banner.title}</strong>
      {banner.sub && <em>{banner.sub}</em>}
      {banner.tier !== undefined && <span className="cs-banner-tip" data-tier={banner.tier}>
        <span className="cs-tip-pips" aria-hidden="true">{TIERS.map((_, k) => <i key={k} data-on={k <= banner.tier!} />)}</span>
        {c.tiers[banner.tier]}
      </span>}
      {banner.hint && canLaunch && <button className="cs-btn cs-btn-primary cs-launch" autoFocus onClick={launch}>{c.launchBtn}<span aria-hidden="true">&uarr;</span></button>}
      {banner.hint && <small>{canLaunch ? c.launch : c.getReady}</small>}
    </div>}

    {mode === 'setup' && <div className="cs-overlay" onMouseDown={e => { if (e.target === e.currentTarget) setMode('idle'); }}>
      <section className="cs-panel cs-setup" role="dialog" aria-modal="true" aria-labelledby="cs-setup-title">
        <div className="cs-panel-top">
          <span className="cs-kicker"><i />{c.setupKicker}</span>
          <div className="cs-panel-tools">
            <LanguageSelect language={language} onLanguage={onLanguage} />
            <button className="cs-icon" onClick={onTheme} aria-label={theme === 'dark' ? t.switchLight : t.switchDark}>{icons.theme}</button>
          </div>
        </div>
        <h2 id="cs-setup-title">{c.setupTitle}</h2>
        <p>{c.setupCopy}</p>
        <fieldset className="cs-field">
          <legend className="cs-label">{c.difficulty}</legend>
          <div className="cs-levels">{c.levels.map((l, i) => <label key={i} className="cs-level" data-level={i}>
            <input type="radio" name="cs-level" checked={settings.level === i} onChange={() => updateSettings({ level: i })} />
            <span className="cs-meter" aria-hidden="true">{[0, 1, 2].map(k => <i key={k} data-on={k <= i} />)}</span>
            <b>{l.name}</b><small>{l.hint}</small>
          </label>)}</div>
        </fieldset>
        <div className="cs-row">
          <fieldset className="cs-field">
            <legend className="cs-label">{c.lives}</legend>
            <div className="cs-seg">{LIFE_OPTIONS.map(n => <label key={n}><input type="radio" name="cs-lives" checked={settings.lives === n} onChange={() => updateSettings({ lives: n })} /><span>{n.toLocaleString(language)}</span></label>)}</div>
          </fieldset>
          <label className="cs-switch"><span className="cs-label">{c.powerups}</span><input type="checkbox" role="switch" checked={settings.powerups} onChange={e => updateSettings({ powerups: e.target.checked })} /><i aria-hidden="true" /></label>
          <label className="cs-switch"><span className="cs-label">{c.sound}</span><input type="checkbox" role="switch" checked={settings.sound} onChange={e => updateSettings({ sound: e.target.checked })} /><i aria-hidden="true" /></label>
        </div>
        <button className="cs-btn cs-btn-primary cs-btn-block" autoFocus onClick={startRun}>{c.startRun}<span aria-hidden="true">→</span></button>
        <div className="cs-links"><button className="cs-link" onClick={() => setMode('idle')}>{c.cancel}</button></div>
        <p className="cs-keys">{t.move} · Space: {c.pause}</p>
      </section>
    </div>}

    {mode === 'paused' && <div className="cs-overlay">
      <section className="cs-panel cs-pause" role="dialog" aria-modal="true" aria-labelledby="cs-pause-title">
        <span className="cs-kicker"><i />{c.stage} {hud.stage + 1} · {hud.score.toLocaleString(language)}</span>
        <h2 id="cs-pause-title">{c.paused}</h2>
        <p>{c.pausedCopy}</p>
        <button className="cs-btn cs-btn-primary cs-btn-block" autoFocus onClick={() => setMode('playing')}>{c.resume}</button>
        <div className="cs-actions"><button className="cs-btn" onClick={startRun}>{c.restart}</button><button className="cs-btn" onClick={quit}>{c.quit}</button></div>
      </section>
    </div>}

    {(mode === 'won' || mode === 'over') && results && <div className="cs-overlay" data-won={results.won}>
      {results.won && <div className="cs-confetti" aria-hidden="true">{Array.from({ length: 28 }, (_, i) => <i key={i} style={{ '--x': `${(i * 37) % 100}%`, '--d': `${(i * 53) % 900}ms`, '--r': `${(i * 71) % 360}deg`, '--c': ['#3ee6d3', '#a78bfa', '#f472d0', '#e6fffb'][i % 4] } as CSSProperties} />)}</div>}
      <section className="cs-panel cs-result" role="dialog" aria-modal="true" aria-labelledby="cs-result-title">
        <div className="cs-emblem" aria-hidden="true">{results.won
          ? <svg viewBox="0 0 24 24"><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4Z" /><path d="M7 6H4v1a3 3 0 0 0 3 3M17 6h3v1a3 3 0 0 1-3 3" /></svg>
          : <svg viewBox="0 0 24 24"><path d="M4 4h16v16H4z" /><path d="m9 4 2 5-3 3 4 3-1 5M15 4l-1 4 3 2" /></svg>}</div>
        <span className="cs-kicker"><i />{results.won ? t.wonEyebrow : t.overEyebrow}</span>
        <h2 id="cs-result-title">{results.won ? t.wonTitle : t.overTitle}</h2>
        <p>{results.won ? t.wonCopy : t.overCopy}</p>
        {results.record && <span className="cs-record">{c.record}</span>}
        <dl className="cs-stats">
          <div className="cs-stat-main"><dt>{t.finalScore}</dt><dd><CountUp value={results.score} format={n => n.toLocaleString(language)} /></dd></div>
          <div><dt>{t.destroyed}</dt><dd><CountUp value={results.progress} />%</dd></div>
          <div><dt>{c.time}</dt><dd>{formatTime(results.time)}</dd></div>
          <div><dt>{c.bestCombo}</dt><dd>{results.bestCombo}</dd></div>
          <div><dt>{c.best}</dt><dd>{results.best.toLocaleString(language)}</dd></div>
        </dl>
        <button className="cs-btn cs-btn-primary cs-btn-block" autoFocus onClick={startRun}>{results.won ? c.replay : c.retry}<span aria-hidden="true">↻</span></button>
        <div className="cs-actions">
          <button className="cs-btn" onClick={() => setMode('setup')}>{c.customize}</button>
          {results.won ? <button className="cs-btn" onClick={copyShare}>{copied ? brandak.copiedShare : brandak.copyShare}</button> : <button className="cs-btn" onClick={quit}>{t.back}</button>}
        </div>
        {results.won && <button className="cs-link" onClick={quit}>{t.back}</button>}
      </section>
    </div>}
  </div>;
}
