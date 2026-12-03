'use client';
// Battlefield effects for the game canvas (screen space, Canvas 2D):
// - the meteor's trail and its impact: white-hot core flash, a fireball that cools into a rising
//   smoke column, streaking sparks, burning debris, a shock ring and a ground-dust ring;
// - war-zone ambience: drifting smoke banks, turbulent embers that cool as they rise, falling ash,
//   flickering heat from the ground and distant blasts on the horizon.
// Soft shapes are pre-rendered sprites: drawImage is far cheaper than a gradient per particle.

type Puff = { x: number; y: number; vx: number; vy: number; life: number; max: number; size: number; grow: number; rot: number; vr: number; heat: number; alpha: number; type: 0 | 1 | 2; sprite: number }; // 0 fire, 1 smoke, 2 flash
type Spark = { x: number; y: number; vx: number; vy: number; life: number; max: number; w: number };
type Rock = { x: number; y: number; vx: number; vy: number; life: number; max: number; size: number; rot: number; vr: number; shape: number[] };
type Ember = { x: number; y: number; vx: number; vy: number; life: number; max: number; size: number; seed: number };
type Ash = { x: number; y: number; vx: number; vy: number; size: number; rot: number; vr: number; seed: number };
type Ring = { x: number; y: number; life: number; max: number; r: number; kind: 0 | 1 | 2 }; // bright shock, soft heat wave, ground dust
type Glow = { x: number; y: number; life: number; max: number; r: number };

const HEAT = ['#6e170b', '#b82c0e', '#f2551c', '#ff9a3d', '#ffd166', '#fff4d6']; // cold -> white hot
const heatIndex = (t: number) => Math.max(0, Math.min(HEAT.length - 1, Math.round(t * (HEAT.length - 1))));
const rand = (a: number, b: number) => a + Math.random() * (b - a);
const TAU = Math.PI * 2;

function canvas(size: number) { const c = document.createElement('canvas'); c.width = c.height = size; return c; }
function rgb(hex: string) { const n = parseInt(hex.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; }
// A soft round light: bright core, long falloff.
function glowSprite(hex: string) {
  const c = canvas(128), x = c.getContext('2d')!, [r, g, b] = rgb(hex), gr = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, `rgba(${r},${g},${b},1)`); gr.addColorStop(.22, `rgba(${r},${g},${b},.8)`); gr.addColorStop(.55, `rgba(${r},${g},${b},.22)`); gr.addColorStop(1, `rgba(${r},${g},${b},0)`);
  x.fillStyle = gr; x.fillRect(0, 0, 128, 128); return c;
}
// A billowy smoke puff: many overlapping soft blobs give it texture.
function smokeSprite(r: number, g: number, b: number) {
  const c = canvas(128), x = c.getContext('2d')!;
  for (let i = 0; i < 24; i++) {
    const a = Math.random() * TAU, d = Math.random() * 28, cx = 64 + Math.cos(a) * d, cy = 64 + Math.sin(a) * d, rr = rand(16, 38);
    const gr = x.createRadialGradient(cx, cy, 0, cx, cy, rr);
    gr.addColorStop(0, `rgba(${r},${g},${b},.24)`); gr.addColorStop(1, `rgba(${r},${g},${b},0)`);
    x.fillStyle = gr; x.beginPath(); x.arc(cx, cy, rr, 0, TAU); x.fill();
  }
  return c;
}

export class BattleFx {
  private sp: { fire: HTMLCanvasElement[]; smoke: HTMLCanvasElement[]; white: HTMLCanvasElement } | null = null;
  puffs: Puff[] = []; sparks: Spark[] = []; rocks: Rock[] = []; rings: Ring[] = [];
  embers: Ember[] = []; ash: Ash[] = []; bank: Puff[] = []; blasts: Glow[] = [];
  column: { x: number; y: number; left: number } | null = null;
  crater: Glow | null = null;
  private t = 0; private nextBlast = 300;

  private sprites() {
    return this.sp ??= {
      fire: HEAT.map(glowSprite),
      smoke: [smokeSprite(34, 26, 23), smokeSprite(52, 38, 31), smokeSprite(128, 74, 46)], // dark, mid, fire-lit
      white: glowSprite('#ffffff'),
    };
  }
  reset() {
    this.puffs = []; this.sparks = []; this.rocks = []; this.rings = []; this.embers = []; this.ash = []; this.bank = []; this.blasts = [];
    this.column = null; this.crater = null; this.nextBlast = 300; this.t = 0;
  }
  // Keep explosion debris glued to the page when the camera scrolls (ambience stays screen-fixed).
  shift(dy: number) {
    for (const o of [...this.puffs, ...this.sparks, ...this.rocks, ...this.rings]) o.y -= dy;
    if (this.column) this.column.y -= dy;
    if (this.crater) this.crater.y -= dy;
  }

  // `cap` is a priority budget: debris and meteor trails only get part of the pool, so they can never
  // crowd out the fireball, the smoke it cools into, or the smoke column.
  private puff(p: Partial<Puff> & Pick<Puff, 'x' | 'y' | 'size' | 'max' | 'type'>, cap = 340) {
    if (this.puffs.length >= cap) return;
    this.puffs.push({ vx: 0, vy: 0, life: 0, grow: 0, rot: Math.random() * TAU, vr: rand(-.02, .02), heat: 1, alpha: 1, sprite: Math.floor(Math.random() * 2), ...p });
  }

  // Called every frame while the meteor falls: fire, a smoke wake and shed sparks.
  trail(x: number, y: number, ux: number, uy: number, k: number, s: number, f: number) {
    for (let i = 0; i < 3 * f; i++) {
      const sp = rand(1, 3) * s;
      this.puff({ x: x + rand(-7, 7) * s, y: y + rand(-7, 7) * s, vx: -ux * sp + rand(-.6, .6), vy: -uy * sp + rand(-.6, .6), size: rand(14, 30) * s * (.6 + k), grow: .6 * s, max: rand(14, 26), heat: rand(.8, 1), type: 0 }, 200);
    }
    if (Math.random() < .8 * f) this.puff({ x: x - ux * 26 * s, y: y - uy * 26 * s, vx: -ux * .7 + rand(-.3, .3), vy: -uy * .7 - .2, size: rand(18, 30) * s, grow: rand(.7, 1.1) * s, max: rand(60, 95), heat: 0, alpha: .5, type: 1 }, 200);
    for (let i = 0; i < 2 * f && this.sparks.length < 500; i++) {
      const sp = rand(2, 7) * s;
      this.sparks.push({ x, y, vx: -ux * sp + rand(-2, 2) * s, vy: -uy * sp + rand(-2, 2) * s, life: 0, max: rand(10, 22), w: rand(1, 2) * s });
    }
  }

  explode(x: number, y: number, w: number, h: number, s: number) {
    const reach = Math.hypot(w, h);
    this.puff({ x, y, size: 80 * s, grow: 38 * s, max: 18, type: 2 });              // core flash
    this.puff({ x, y, size: 40 * s, grow: 14 * s, max: 34, heat: 1, type: 0 });     // white-hot heart
    this.rings.push({ x, y, life: 0, max: 34, r: reach * .55, kind: 0 }, { x, y, life: -3, max: 58, r: reach * .8, kind: 1 }, { x, y, life: 0, max: 100, r: w * .8, kind: 2 });
    for (let i = 0; i < 64; i++) { // the fireball: hot puffs thrown out, slowed by drag, cooling into smoke
      const a = Math.random() * TAU, sp = rand(2, 13) * s;
      this.puff({ x: x + rand(-12, 12) * s, y: y + rand(-12, 12) * s, vx: Math.cos(a) * sp * 1.35, vy: Math.sin(a) * sp * .8 - rand(0, 3) * s, size: rand(55, 120) * s, grow: rand(1.2, 2.8) * s, max: rand(55, 100), heat: rand(.8, 1), type: 0 });
    }
    for (let i = 0; i < 170 && this.sparks.length < 500; i++) {
      const a = Math.random() * TAU, sp = rand(5, 27) * s;
      this.sparks.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - rand(0, 4) * s, life: 0, max: rand(20, 62), w: rand(1, 2.6) * s });
    }
    for (let i = 0; i < 36; i++) { // burning debris, mostly thrown upward
      const a = rand(-Math.PI * .97, -Math.PI * .03) + (Math.random() < .2 ? Math.PI : 0), sp = rand(5, 17) * s;
      this.rocks.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0, max: rand(70, 120), size: rand(4, 12) * s, rot: Math.random() * TAU, vr: rand(-.3, .3), shape: Array.from({ length: 6 }, () => rand(.55, 1)) });
    }
    this.column = { x, y, left: 60 };
    this.crater = { x, y, life: 0, max: 300, r: 230 * s };
    for (let i = 0; i < 80; i++) this.embers.push({ x: x + rand(-30, 30) * s, y: y + rand(-20, 10) * s, vx: rand(-5, 5) * s, vy: rand(-10, -2) * s, life: 0, max: rand(90, 220), size: rand(1, 2.8) * s, seed: Math.random() * 100 });
  }

  update(f: number, w: number, h: number, s: number, war: boolean) {
    this.t += f;
    const c = this.column;
    if (c && c.left > 0) { // the smoke column climbing out of the crater
      c.left -= f;
      for (let i = 0; i < .5 * f; i++) this.puff({ x: c.x + rand(-34, 34) * s, y: c.y - rand(0, 24) * s, vx: rand(-.8, .8) * s, vy: -rand(2.4, 4.6) * s, size: rand(42, 76) * s, grow: rand(1.3, 2.2) * s, max: rand(150, 220), heat: 0, alpha: .75, type: 1, sprite: Math.random() < .6 ? 2 : 1 });
      if (Math.random() < .5 * f) this.puff({ x: c.x + rand(-26, 26) * s, y: c.y - rand(0, 20) * s, vx: rand(-.6, .6) * s, vy: -rand(1.5, 3.5) * s, size: rand(26, 48) * s, grow: 1.1 * s, max: rand(18, 30), heat: rand(.55, .85), type: 0 });
    }
    const born: Puff[] = [];
    for (const p of this.puffs) {
      p.life += f; p.x += p.vx * f; p.y += p.vy * f; p.size += p.grow * f; p.rot += p.vr * f;
      if (p.type === 0) { // fire rises, drags and cools; when it dies it leaves smoke behind
        const d = Math.pow(.9, f); p.vx *= d; p.vy = p.vy * d - .09 * s * f; p.heat -= f / p.max * .7;
        if (p.life >= p.max && p.size > 22 * s) born.push({ ...p, life: 0, max: rand(110, 180), vx: p.vx * .5, vy: p.vy * .5 - .4 * s, grow: rand(.6, 1.1) * s, heat: 0, alpha: .65, type: 1, sprite: Math.random() < .7 ? 2 : 1 });
      } else if (p.type === 1) { const d = Math.pow(.985, f); p.vx *= d; p.vy = p.vy * d - .012 * s * f; p.grow *= Math.pow(.992, f); }
    }
    this.puffs = this.puffs.filter(p => p.life < p.max);
    for (const p of born) if (this.puffs.length < 340) this.puffs.push(p);
    for (const k of this.sparks) { k.x += k.vx * f; k.y += k.vy * f; k.vy += .24 * s * f; k.vx *= Math.pow(.972, f); k.vy *= Math.pow(.985, f); k.life += f; }
    this.sparks = this.sparks.filter(k => k.life < k.max && k.y < h + 40);
    for (const r of this.rocks) {
      r.x += r.vx * f; r.y += r.vy * f; r.vy += .36 * s * f; r.rot += r.vr * f; r.life += f;
      if (r.life < r.max * .6 && Math.random() < .55 * f) this.puff({ x: r.x, y: r.y, vx: rand(-.3, .3), vy: -.3, size: r.size * rand(1.6, 2.6), grow: .5 * s, max: rand(12, 20), heat: rand(.6, .9), type: 0 }, 150);
      if (Math.random() < .25 * f) this.puff({ x: r.x, y: r.y, vy: -.3 * s, size: r.size * 2.4, grow: .5 * s, max: rand(40, 60), heat: 0, alpha: .35, type: 1 }, 150);
    }
    this.rocks = this.rocks.filter(r => r.life < r.max && r.y < h + 60);
    for (const r of this.rings) r.life += f;
    this.rings = this.rings.filter(r => r.life < r.max);
    if (this.crater && (this.crater.life += f) >= this.crater.max) this.crater = null;

    for (const e of this.embers) { // turbulent, buoyant, cooling
      const ax = (Math.sin(e.y * .012 + this.t * .035 + e.seed) + Math.sin(e.x * .009 - this.t * .021 + e.seed * 2)) * .07 * s;
      e.vx = (e.vx + ax * f) * Math.pow(.982, f); e.vy = (e.vy - .016 * s * f) * Math.pow(.992, f);
      e.x += e.vx * f; e.y += e.vy * f; e.life += f;
    }
    this.embers = this.embers.filter(e => e.life < e.max && e.y > -20);
    if (!war) return;
    // --- ambience ---
    while (this.bank.length < 7) {
      const max = rand(700, 1300);
      this.bank.push({ x: rand(-.1, 1.1) * w, y: h - rand(0, .38) * h, vx: rand(-.25, .25) * s, vy: -rand(.02, .1) * s, life: this.t < 5 ? rand(0, max * .5) : 0, max, size: rand(300, 520) * s, grow: .05 * s, rot: 0, vr: 0, heat: 0, alpha: rand(.18, .3), type: 1, sprite: Math.random() < .3 ? 2 : Math.floor(Math.random() * 2) });
    }
    for (const p of this.bank) { p.x += p.vx * f; p.y += p.vy * f; p.rot += p.vr * f; p.size += p.grow * f; p.life += f; }
    this.bank = this.bank.filter(p => p.life < p.max);
    for (let i = 0; i < 1.3 * f && this.embers.length < 120; i++) {
      const low = Math.random() < .7;
      this.embers.push({ x: Math.random() * w, y: low ? h + 10 : rand(.55, 1) * h, vx: rand(-.6, .6) * s, vy: -rand(1, 3.4) * s, life: 0, max: rand(120, 280), size: rand(.8, 2.4) * s, seed: Math.random() * 100 });
    }
    while (this.ash.length < 30) this.ash.push({ x: Math.random() * w, y: this.t < 5 ? Math.random() * h : -10, vx: rand(-.3, .3) * s, vy: rand(.25, .8) * s, size: rand(1.5, 3.6) * s, rot: Math.random() * TAU, vr: rand(-.08, .08), seed: Math.random() * 100 });
    for (const a of this.ash) { a.x += (a.vx + Math.sin(this.t * .02 + a.seed) * .4) * f; a.y += a.vy * f; a.rot += a.vr * f; }
    this.ash = this.ash.filter(a => a.y < h + 12 && a.x > -20 && a.x < w + 20);
    if ((this.nextBlast -= f) <= 0) { // a distant blast lights up the horizon
      const bx = rand(.05, .95) * w;
      this.blasts.push({ x: bx, y: h + rand(10, 60), life: 0, max: 60, r: rand(240, 440) * s });
      for (let i = 0; i < 18; i++) this.embers.push({ x: bx + rand(-40, 40) * s, y: h + 6, vx: rand(-2, 2) * s, vy: -rand(3, 8) * s, life: 0, max: rand(80, 160), size: rand(1, 2.4) * s, seed: Math.random() * 100 });
      this.nextBlast = rand(260, 560);
    }
    for (const b of this.blasts) b.life += f;
    this.blasts = this.blasts.filter(b => b.life < b.max);
  }

  private draw(ctx: CanvasRenderingContext2D, img: HTMLCanvasElement, x: number, y: number, size: number, rot: number, alpha: number) {
    if (alpha <= .004) return;
    ctx.globalAlpha = Math.min(1, alpha);
    if (!rot) { ctx.drawImage(img, x - size / 2, y - size / 2, size, size); return; }
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.drawImage(img, -size / 2, -size / 2, size, size); ctx.restore();
  }

  // Big soft shapes (heat, smoke banks, fireball, glows) go to a half-resolution canvas: they are blurry
  // anyway, and it cuts the pixels the GPU has to fill by 4x or more, which is what keeps the blast smooth.
  renderSoft(ctx: CanvasRenderingContext2D, w: number, h: number, s: number, war: boolean) {
    const sp = this.sprites();
    if (war) {
      ctx.globalCompositeOperation = 'lighter';
      const fl = .78 + .22 * Math.sin(this.t * .13) * Math.sin(this.t * .071 + 1);
      const hg = ctx.createLinearGradient(0, h, 0, h * .5);
      hg.addColorStop(0, `rgba(255,86,26,${.26 * fl})`); hg.addColorStop(.45, `rgba(255,60,20,${.08 * fl})`); hg.addColorStop(1, 'rgba(255,60,20,0)');
      ctx.fillStyle = hg; ctx.fillRect(0, h * .5, w, h * .5);
      for (const b of this.blasts) {
        const k = b.life / b.max, a = (k < .1 ? k / .1 : 1 - (k - .1) / .9) * .5;
        const gr = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r);
        gr.addColorStop(0, `rgba(255,190,110,${a})`); gr.addColorStop(.4, `rgba(255,100,40,${a * .5})`); gr.addColorStop(1, 'rgba(255,60,20,0)');
        ctx.fillStyle = gr; ctx.fillRect(b.x - b.r, b.y - b.r, b.r * 2, b.r * 2);
      }
      ctx.globalCompositeOperation = 'source-over';
      for (const p of this.bank) this.draw(ctx, sp.smoke[p.sprite], p.x, p.y, p.size, p.rot, p.alpha * Math.sin(Math.PI * p.life / p.max));
    }
    ctx.globalCompositeOperation = 'lighter';
    for (const e of this.embers) { // each ember's flickering halo (its hot streak is drawn sharp, in renderBack)
      const k = e.life / e.max, flick = .65 + .35 * Math.sin(this.t * .5 + e.seed * 7);
      this.draw(ctx, sp.fire[heatIndex((1 - k) * .85 + .1)], e.x, e.y, e.size * 12, 0, .32 * (1 - k) * flick);
    }
    if (this.crater) { // molten glow lingering in the crater
      const cr = this.crater, k = cr.life / cr.max, fl = .85 + .15 * Math.sin(this.t * .4);
      this.draw(ctx, sp.fire[2], cr.x, cr.y, cr.r * 2 * (1 + k * .3), 0, .7 * Math.pow(1 - k, 1.4) * fl);
      this.draw(ctx, sp.fire[4], cr.x, cr.y, cr.r * .6, 0, .8 * Math.pow(1 - k, 2) * fl);
    }
    for (const r of this.rings) if (r.kind === 1 && r.life >= 0) { // the soft heat wave behind the shock front
      const k = r.life / r.max, e = 1 - Math.pow(1 - k, 3);
      ctx.globalAlpha = (1 - k) * .22; ctx.strokeStyle = '#ffaa5a'; ctx.lineWidth = 46 * (1 - k) + 4;
      ctx.beginPath(); ctx.arc(r.x, r.y, 10 + e * r.r, 0, TAU); ctx.stroke();
    }
    ctx.globalCompositeOperation = 'source-over';
    for (const r of this.rings) if (r.kind === 2) { // dust skimming along the ground
      const k = r.life / r.max, e = 1 - Math.pow(1 - k, 2.4), rad = 20 + e * r.r;
      ctx.globalAlpha = (1 - k) * .45; ctx.strokeStyle = '#6b5446'; ctx.lineWidth = 22 * (1 - k) + 2;
      ctx.beginPath(); ctx.ellipse(r.x, r.y + 20 * s, rad, rad * .2, 0, 0, TAU); ctx.stroke();
    }
    for (const p of this.puffs) if (p.type === 1) {
      const k = p.life / p.max;
      this.draw(ctx, sp.smoke[p.sprite], p.x, p.y, p.size, p.rot, p.alpha * Math.min(1, k / .12) * Math.pow(1 - k, 1.2));
    }
    ctx.globalCompositeOperation = 'lighter';
    for (const p of this.puffs) {
      if (p.type === 1) continue;
      const k = p.life / p.max;
      if (p.type === 2) this.draw(ctx, sp.white, p.x, p.y, p.size, 0, Math.pow(1 - k, 2));
      else this.draw(ctx, sp.fire[heatIndex(p.heat)], p.x, p.y, p.size, p.rot, Math.pow(1 - k, 1.1) * .95);
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }

  // Fine detail at full resolution, under the game objects: tumbling ash and the embers' hot streaks.
  renderBack(ctx: CanvasRenderingContext2D, war: boolean) {
    ctx.lineCap = 'round';
    if (war) { // one batched path: each flake a short segment that turns as it flips
      ctx.globalAlpha = .5; ctx.strokeStyle = '#bdb2a8'; ctx.lineWidth = 1.6; ctx.beginPath();
      for (const a of this.ash) { const cx = Math.cos(a.rot) * a.size, cy = Math.sin(a.rot) * a.size * Math.cos(a.rot * 2.3); ctx.moveTo(a.x - cx, a.y - cy); ctx.lineTo(a.x + cx, a.y + cy); }
      ctx.stroke();
    }
    ctx.globalCompositeOperation = 'lighter';
    const streaks: Ember[][] = HEAT.map(() => []);
    for (const e of this.embers) streaks[Math.min(HEAT.length - 1, heatIndex((1 - e.life / e.max) * .85 + .1) + 1)].push(e);
    ctx.globalAlpha = .85;
    streaks.forEach((list, i) => {
      if (!list.length) return;
      ctx.strokeStyle = HEAT[i]; ctx.lineWidth = 1.7; ctx.beginPath();
      for (const e of list) { ctx.moveTo(e.x, e.y); ctx.lineTo(e.x - e.vx * 2.6, e.y - e.vy * 2.6); }
      ctx.stroke();
    });
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }

  // Fine detail over the bricks: the bright shock front, burning debris and sparks.
  renderFront(ctx: CanvasRenderingContext2D, s: number) {
    ctx.globalCompositeOperation = 'lighter';
    for (const r of this.rings) if (r.kind === 0) {
      const k = r.life / r.max, e = 1 - Math.pow(1 - k, 3);
      ctx.globalAlpha = (1 - k) * .9; ctx.strokeStyle = '#fff0dc'; ctx.lineWidth = 7 * (1 - k) + 1;
      ctx.beginPath(); ctx.arc(r.x, r.y, 10 + e * r.r, 0, TAU); ctx.stroke();
    }
    ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = '#24160f'; ctx.lineWidth = 1.5 * s; ctx.lineJoin = 'round';
    for (const r of this.rocks) { // rotated by hand: no save/restore per rock
      const k = r.life / r.max, n = r.shape.length;
      ctx.globalAlpha = 1 - Math.max(0, k - .7) / .3; ctx.beginPath();
      for (let i = 0; i < n; i++) { const a = i / n * TAU + r.rot, q = r.shape[i] * r.size; ctx[i ? 'lineTo' : 'moveTo'](r.x + Math.cos(a) * q, r.y + Math.sin(a) * q); }
      ctx.closePath(); ctx.fill(); ctx.strokeStyle = `rgba(255,${Math.round(150 - k * 100)},40,${(1 - k) * .9})`; ctx.stroke();
    }
    ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round'; ctx.lineWidth = 2;
    const buckets: Spark[][] = HEAT.map(() => []);
    for (const k of this.sparks) buckets[heatIndex(1 - k.life / k.max * .8)].push(k);
    buckets.forEach((list, i) => {
      if (!list.length) return;
      ctx.globalAlpha = .35 + i * .13; ctx.strokeStyle = HEAT[i]; ctx.beginPath();
      for (const k of list) { ctx.moveTo(k.x, k.y); ctx.lineTo(k.x - k.vx * 1.8, k.y - k.vy * 1.8); }
      ctx.stroke();
    });
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }
}
