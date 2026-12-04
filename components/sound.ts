'use client';
let ctx: AudioContext | null = null;
let muted = false;
export function setMuted(value: boolean) { muted = value; }
/** Unlocks or resumes Web Audio inside a user gesture (needed on iOS Safari and after app switches). */
export function unlockAudio() {
  if (muted) return;
  try {
    ctx ??= new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    if (ctx.state !== 'running') void ctx.resume();
  } catch { /* optional */ }
}
// Filtered noise burst: the building block for the light wave's sweep.
function noise(c: AudioContext, now: number, len: number, shape: number, filter: BiquadFilterType, from: number, to: number) {
  const buffer = c.createBuffer(1, Math.floor(c.sampleRate * len), c.sampleRate), data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(i / data.length, shape > 0 ? 0 : -shape) * Math.pow(1 - i / data.length, Math.max(0, shape));
  const src = c.createBufferSource(), f = c.createBiquadFilter(), gain = c.createGain();
  src.buffer = buffer; f.type = filter; f.frequency.setValueAtTime(from, now); f.frequency.exponentialRampToValueAtTime(to, now + len);
  src.connect(f); f.connect(gain); gain.connect(c.destination); src.start(now);
  return gain.gain;
}
export function tone(kind: 'paddle'|'break'|'power'|'boss'|'pair'|'wave', combo = 1) {
  if (muted) return;
  try {
    ctx ??= new (window.AudioContext || (window as any).webkitAudioContext)();
    if (ctx.state === 'suspended') void ctx.resume();
    const now = ctx.currentTime;
    if (kind === 'pair') { // controller pairing: three soft blips while it searches, then a two-note "connected" chime
      const blip = (hz: number, t: number, len: number, vol: number, type: OscillatorType) => {
        const osc = ctx!.createOscillator(), g = ctx!.createGain();
        osc.type = type; osc.frequency.setValueAtTime(hz, t);
        g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + .012); g.gain.exponentialRampToValueAtTime(.0001, t + len);
        osc.connect(g); g.connect(ctx!.destination); osc.start(t); osc.stop(t + len + .02);
      };
      [0, .2, .4].forEach(t => blip(1046, now + t, .09, .05, 'sine'));
      blip(784, now + .8, .5, .09, 'triangle'); blip(1175, now + .9, .7, .08, 'triangle'); blip(2350, now + .9, .5, .015, 'sine');
      return;
    }
    if (kind === 'wave') { // the light wave leaving the controller: an airy sweep over a soft rising pad
      const g = noise(ctx, now, 1.1, 1.4, 'bandpass', 500, 3400); g.setValueAtTime(.16, now);
      const osc = ctx.createOscillator(), og = ctx.createGain();
      osc.type = 'sine'; osc.frequency.setValueAtTime(196, now); osc.frequency.exponentialRampToValueAtTime(392, now + .9);
      og.gain.setValueAtTime(.0001, now); og.gain.exponentialRampToValueAtTime(.09, now + .15); og.gain.exponentialRampToValueAtTime(.0001, now + 1.2);
      osc.connect(og); og.connect(ctx.destination); osc.start(now); osc.stop(now + 1.25); return;
    }
    if (kind === 'boss') {
      const buffer = ctx.createBuffer(1, ctx.sampleRate * .22, ctx.sampleRate), data = buffer.getChannelData(0);
      for (let i=0;i<data.length;i++) data[i]=(Math.random()*2-1)*(1-i/data.length);
      const src=ctx.createBufferSource(), gain=ctx.createGain(); src.buffer=buffer; gain.gain.setValueAtTime(.24,now); gain.gain.exponentialRampToValueAtTime(.001,now+.22); src.connect(gain); gain.connect(ctx.destination); src.start(); return;
    }
    const notes = kind==='power' ? [523,659,784,1046] : [kind==='paddle'?180:380+Math.min(combo,8)*55];
    notes.forEach((hz,i)=>{ const osc=ctx!.createOscillator(), gain=ctx!.createGain(), t=now+i*.075; osc.type=kind==='paddle'?'triangle':'square'; osc.frequency.setValueAtTime(hz,t); gain.gain.setValueAtTime(.12,t); gain.gain.exponentialRampToValueAtTime(.001,t+.12); osc.connect(gain); gain.connect(ctx!.destination); osc.start(t); osc.stop(t+.13); });
  } catch { /* Audio is an enhancement; gameplay stays available when unavailable. */ }
}
