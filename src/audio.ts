// All sound is synthesised with Web Audio: no audio files.
// Music: an original, sunny garden waltz in 3/4: marimba-like plucks over a soft oom-pah-pah.

let ctx: AudioContext | null = null;
let master: GainNode, sfxBus: GainNode, musicBus: GainNode, verb: ConvolverNode;
const KEY = 'tower-defense';
const prefs = { music: localStorage.getItem(`${KEY}.music`) !== '0', sfx: localStorage.getItem(`${KEY}.sfx`) !== '0' };
const MUSIC_VOL = 0.32;

function ensure() {
  if (ctx) return ctx;
  const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain(); master.gain.value = 0.85; master.connect(ctx.destination);
  verb = ctx.createConvolver();
  const len = ctx.sampleRate * 2.5, buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) { const d = buf.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.5); }
  verb.buffer = buf;
  const wet = ctx.createGain(); wet.gain.value = 0.4; verb.connect(wet).connect(master);
  sfxBus = ctx.createGain(); sfxBus.gain.value = prefs.sfx ? 0.8 : 0; sfxBus.connect(master);
  musicBus = ctx.createGain(); musicBus.gain.value = prefs.music ? MUSIC_VOL : 0; musicBus.connect(master); musicBus.connect(verb);
  return ctx;
}
export function unlock() {
  const c = ensure();
  if (c && c.state === 'suspended') c.resume();
  if (c && !timer) startMusic();
}
export const getPrefs = () => ({ ...prefs });
export function setMusic(on: boolean) {
  prefs.music = on; localStorage.setItem(`${KEY}.music`, on ? '1' : '0');
  if (ctx) musicBus.gain.setTargetAtTime(on ? MUSIC_VOL : 0, ctx.currentTime, 0.1);
}
export function setSfx(on: boolean) {
  prefs.sfx = on; localStorage.setItem(`${KEY}.sfx`, on ? '1' : '0');
  if (ctx) sfxBus.gain.setTargetAtTime(on ? 0.8 : 0, ctx.currentTime, 0.05);
}

const mtof = (m: number) => 440 * 2 ** ((m - 69) / 12);
function tone(bus: AudioNode, t: number, f: number, vol: number, dur: number, type: OscillatorType = 'sine', f2?: number) {
  const c = ctx!;
  const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(bus); o.start(t); o.stop(t + dur + 0.05);
}
// music-box tine: sine plus a bright, fast-decaying overtone
function tine(bus: AudioNode, t: number, f: number, vol: number) {
  tone(bus, t, f, vol, 1.4, 'sine');
  tone(bus, t, f * 4.02, vol * 0.25, 0.25, 'sine');
}
function noiseHit(t: number, vol: number, dur: number, freq: number) {
  const c = ctx!;
  const b = c.createBuffer(1, c.sampleRate * dur, c.sampleRate);
  const d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const n = c.createBufferSource(); n.buffer = b;
  const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq;
  const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  n.connect(f).connect(g).connect(sfxBus); n.start(t);
}


export type Sfx = 'build' | 'upgrade' | 'sell' | 'squirt' | 'catapult' | 'splat' | 'zap' | 'honey' | 'pop' | 'leak' | 'wave' | 'clear' | 'win' | 'lose' | 'click' | 'nope';
const lastAt: Partial<Record<Sfx, number>> = {};
const GAP: Partial<Record<Sfx, number>> = { squirt: 0.07, pop: 0.05, splat: 0.08, zap: 0.08, honey: 0.2, catapult: 0.1 };
let popRun = 0;
export function sfx(kind: Sfx) {
  const c = ensure(); if (!c || !prefs.sfx) return;
  const t = c.currentTime + 0.005;
  if (GAP[kind] && t - (lastAt[kind] ?? -1) < GAP[kind]!) return;
  lastAt[kind] = t;
  switch (kind) {
    case 'build': tone(sfxBus, t, 300, 0.08, 0.1, 'square', 600); noiseHit(t, 0.06, 0.08, 1500); break;
    case 'upgrade': [67, 71, 74, 79].forEach((m, i) => tone(sfxBus, t + i * 0.05, mtof(m), 0.05, 0.12, 'triangle')); break;
    case 'sell': [79, 74].forEach((m, i) => tone(sfxBus, t + i * 0.07, mtof(m), 0.05, 0.1, 'square')); break;
    case 'squirt': noiseHit(t, 0.025, 0.06, 3200); break;
    case 'catapult': tone(sfxBus, t, 160, 0.06, 0.12, 'triangle', 90); break;
    case 'splat': noiseHit(t, 0.06, 0.14, 700); break;
    case 'zap': tone(sfxBus, t, 1800, 0.035, 0.12, 'sawtooth', 400); noiseHit(t, 0.04, 0.08, 5000); break;
    case 'honey': tone(sfxBus, t, 240, 0.03, 0.2, 'sine', 180); break;
    case 'pop': { const m = 79 + [0, 2, 4, 7, 9][popRun++ % 5]; tone(sfxBus, t, mtof(m), 0.04, 0.07, 'sine'); break; }
    case 'leak': tone(sfxBus, t, 320, 0.08, 0.3, 'sawtooth', 120); break;
    case 'wave': [60, 64, 67].forEach((m, i) => tone(sfxBus, t + i * 0.08, mtof(m), 0.06, 0.18, 'square')); break;
    case 'clear': [72, 76, 79].forEach((m, i) => tine(sfxBus, t + i * 0.09, mtof(m), 0.06)); break;
    case 'win': [72, 76, 79, 84, 88].forEach((m, i) => tine(sfxBus, t + i * 0.11, mtof(m), 0.08)); break;
    case 'lose': [67, 63, 60, 55].forEach((m, i) => tone(sfxBus, t + i * 0.2, mtof(m), 0.06, 0.32, 'triangle')); break;
    case 'nope': tone(sfxBus, t, 180, 0.06, 0.12, 'square', 140); break;
    case 'click': tone(sfxBus, t, mtof(84), 0.04, 0.06, 'square'); break;
  }
}

// ---- music: 3/4 waltz, 104 bpm, C major; 12 eighth-note steps per bar ----
let timer = 0, step = 0, next = 0, busy = false;
export function setBusy(on: boolean) { busy = on; }
const ROOTS = [48, 53, 55, 48, 45, 50, 55, 48];   // C F G C Am Dm G C
const THIRD = [4, 4, 4, 4, 3, 3, 4, 4];
const TUNE = [
  [76, -1, 79, -1, 84, -1], [81, -1, -1, 77, 81, -1], [79, -1, 74, -1, 71, -1], [72, -1, -1, -1, 76, 79],
  [76, -1, 72, -1, 69, -1], [74, -1, 77, -1, 81, -1], [79, 77, 76, -1, 74, -1], [72, -1, -1, -1, -1, -1],
];
function scheduleStep(t: number, s: number) {
  const bar = Math.floor(s / 6) % 8, pos = s % 6, cyc = Math.floor(s / 48);
  const r = ROOTS[bar];
  if (pos === 0) tone(musicBus, t, mtof(r - 12), 0.1, 0.4, 'triangle');                 // oom
  if (pos === 2 || pos === 4) { tone(musicBus, t, mtof(r + THIRD[bar]), 0.025, 0.18, 'sine'); tone(musicBus, t, mtof(r + 7), 0.025, 0.18, 'sine'); } // pah-pah
  const n = TUNE[bar][pos];
  if (n > 0 && (busy || cyc % 2 === 1)) tine(musicBus, t, mtof(n), 0.045);
  if (busy && pos % 2 === 1) noiseHit(t, 0.008, 0.03, 8000);
}
function startMusic() {
  const c = ctx!;
  next = c.currentTime + 0.1;
  timer = window.setInterval(() => {
    if (c.state !== 'running') return;
    while (next < c.currentTime + 0.25) { scheduleStep(next, step++); next += 60 / 104 / 2; }
  }, 40);
}
document.addEventListener('visibilitychange', () => {
  if (!ctx) return;
  if (document.hidden) ctx.suspend(); else { ctx.resume(); next = ctx.currentTime + 0.1; }
});
