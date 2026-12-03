'use client';
// Canvas FX for the neon arena (the game's look once the controller is "connected"):
// - the pairing wave: a crisp neon ring rolling out of the hero controller, a soft glow riding behind it;
// - ambience: motes of light drifting up and twinkling, and a faint glow breathing from the bottom edge.
// Soft shapes are pre-rendered sprites drawn on the half-resolution canvas (renderSoft); crisp ones on the main canvas.

type Mote = { x: number; y: number; vx: number; vy: number; size: number; life: number; max: number; seed: number; hue: number }; // hue: index in NEON
type Wave = { x: number; y: number; life: number; max: number; r: number; echo: boolean };

const NEON = ['#3ee6d3', '#9af7ec', '#a78bfa', '#e6fffb'];
const TAU = Math.PI * 2;
const rand = (a: number, b: number) => a + Math.random() * (b - a);

function glowSprite(hex: string) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d')!, n = parseInt(hex.slice(1), 16), rgb = `${n >> 16},${(n >> 8) & 255},${n & 255}`, g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, `rgba(${rgb},1)`); g.addColorStop(.3, `rgba(${rgb},.4)`); g.addColorStop(1, `rgba(${rgb},0)`);
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return c;
}

export class ArenaFx {
  private sp: HTMLCanvasElement[] | null = null;
  motes: Mote[] = []; waves: Wave[] = [];
  private t = 0; private seeded = false;

  private sprites() { return this.sp ??= NEON.map(glowSprite); }
  reset() { this.motes = []; this.waves = []; this.t = 0; this.seeded = false; }
  // Keep the wave glued to the page when the camera scrolls (the ambience stays screen-fixed).
  shift(dy: number) { for (const w of this.waves) w.y -= dy; }

  // A ring that reaches radius r in `frames` (60 per second), linear so it stays in sync with the elements it lights up.
  wave(x: number, y: number, r: number, frames = 60) {
    this.waves.push({ x, y, life: 0, max: frames, r, echo: false }, { x, y, life: -7, max: frames, r: r * .92, echo: true });
  }

  private mote(w: number, h: number, s: number, anywhere: boolean) {
    const max = rand(380, 780), r = Math.random();
    this.motes.push({
      x: Math.random() * w, y: anywhere ? Math.random() * h : h + 10, vx: rand(-.12, .12) * s, vy: -rand(.18, .55) * s,
      size: rand(.8, 2.1) * s, life: anywhere ? rand(0, max * .7) : 0, max, seed: Math.random() * 100, hue: r < .5 ? 0 : r < .75 ? 2 : r < .9 ? 1 : 3,
    });
  }

  update(f: number, w: number, h: number, s: number, on: boolean) {
    this.t += f;
    for (const v of this.waves) v.life += f;
    this.waves = this.waves.filter(v => v.life < v.max);
    for (const m of this.motes) { m.life += f; m.x += (m.vx + Math.sin(this.t * .02 + m.seed) * .22 * s) * f; m.y += m.vy * f; }
    this.motes = this.motes.filter(m => m.life < m.max && m.y > -20);
    if (!on) return;
    if (!this.seeded) { this.seeded = true; for (let i = 0; i < 46; i++) this.mote(w, h, s, true); } // the arena opens already alive
    while (this.motes.length < 46) this.mote(w, h, s, false);
  }

  // Fade in, fade out, and a slow twinkle.
  private alpha(m: Mote) { return Math.sin(Math.PI * m.life / m.max) * (.6 + .4 * Math.sin(this.t * .08 + m.seed * 7)); }

  // Half-resolution canvas: the bottom glow, mote halos, the wave's soft glow.
  renderSoft(ctx: CanvasRenderingContext2D, w: number, h: number, on: boolean) {
    const sp = this.sprites();
    ctx.globalCompositeOperation = 'lighter';
    if (on) {
      const k = .85 + .15 * Math.sin(this.t * .02), g = ctx.createLinearGradient(0, h, 0, h * .55);
      g.addColorStop(0, `rgba(62,230,211,${.12 * k})`); g.addColorStop(.4, `rgba(167,139,250,${.05 * k})`); g.addColorStop(1, 'rgba(167,139,250,0)');
      ctx.fillStyle = g; ctx.fillRect(0, h * .55, w, h * .45);
    }
    for (const m of this.motes) {
      const a = this.alpha(m), size = m.size * 14; if (a <= .01) continue;
      ctx.globalAlpha = .32 * a; ctx.drawImage(sp[m.hue], m.x - size / 2, m.y - size / 2, size, size);
    }
    ctx.strokeStyle = NEON[0];
    for (const v of this.waves) {
      if (v.life < 0 || v.echo) continue;
      const k = v.life / v.max;
      ctx.globalAlpha = .22 * (1 - k); ctx.lineWidth = 46 * (1 - k) + 8;
      ctx.beginPath(); ctx.arc(v.x, v.y, 12 + k * v.r, 0, TAU); ctx.stroke();
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }

  // Under the game objects: the crisp cores of the motes, batched per colour.
  renderBack(ctx: CanvasRenderingContext2D) {
    if (!this.motes.length) return;
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = .75;
    NEON.forEach((color, hue) => {
      ctx.fillStyle = color; ctx.beginPath();
      for (const m of this.motes) if (m.hue === hue) { const r = m.size * (.5 + .5 * Math.max(0, this.alpha(m))); ctx.moveTo(m.x + r, m.y); ctx.arc(m.x, m.y, r, 0, TAU); }
      ctx.fill();
    });
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }

  // Over the bricks: the wave front, a thin bright line with a teal inner edge.
  renderFront(ctx: CanvasRenderingContext2D) {
    if (!this.waves.length) return;
    ctx.globalCompositeOperation = 'lighter';
    for (const v of this.waves) {
      if (v.life < 0) continue;
      const k = v.life / v.max, rad = 12 + k * v.r, fade = (1 - k) * (v.echo ? .45 : 1);
      ctx.globalAlpha = .9 * fade; ctx.strokeStyle = NEON[3]; ctx.lineWidth = 2.4 * (1 - k) + .8;
      ctx.beginPath(); ctx.arc(v.x, v.y, rad, 0, TAU); ctx.stroke();
      ctx.globalAlpha = .55 * fade; ctx.strokeStyle = NEON[0]; ctx.lineWidth = 5 * (1 - k) + 1;
      ctx.beginPath(); ctx.arc(v.x, v.y, Math.max(1, rad - 6), 0, TAU); ctx.stroke();
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }
}
