'use client';
let ctx: AudioContext | null = null;
let muted = false;
export function setMuted(value: boolean) { muted = value; }
// Filtered noise burst: the building block for the meteor's whoosh and the impact's rumble.
function noise(c: AudioContext, now: number, len: number, shape: number, filter: BiquadFilterType, from: number, to: number) {
  const buffer = c.createBuffer(1, Math.floor(c.sampleRate * len), c.sampleRate), data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(i / data.length, shape > 0 ? 0 : -shape) * Math.pow(1 - i / data.length, Math.max(0, shape));
  const src = c.createBufferSource(), f = c.createBiquadFilter(), gain = c.createGain();
  src.buffer = buffer; f.type = filter; f.frequency.setValueAtTime(from, now); f.frequency.exponentialRampToValueAtTime(to, now + len);
  src.connect(f); f.connect(gain); gain.connect(c.destination); src.start(now);
  return gain.gain;
}
export function tone(kind: 'paddle'|'break'|'power'|'boss'|'whoosh'|'impact', combo = 1) {
  if (muted) return;
  try {
    ctx ??= new (window.AudioContext || (window as any).webkitAudioContext)();
    if (ctx.state === 'suspended') void ctx.resume();
    const now = ctx.currentTime;
    if (kind === 'whoosh') { // rising roar of the falling meteor (~1.3s, matches the fall)
      const g = noise(ctx, now, 1.3, -1.5, 'bandpass', 220, 2400); g.setValueAtTime(.28, now); return;
    }
    if (kind === 'impact') { // white-noise crash that sinks into a sub-bass boom
      const g = noise(ctx, now, 1.6, 2.2, 'lowpass', 2600, 90); g.setValueAtTime(.55, now);
      const osc = ctx.createOscillator(), og = ctx.createGain();
      osc.type = 'sine'; osc.frequency.setValueAtTime(120, now); osc.frequency.exponentialRampToValueAtTime(30, now + 1.1);
      og.gain.setValueAtTime(.6, now); og.gain.exponentialRampToValueAtTime(.001, now + 1.3);
      osc.connect(og); og.connect(ctx.destination); osc.start(now); osc.stop(now + 1.35); return;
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
