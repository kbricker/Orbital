// Procedural audio — native Web Audio API, no dependencies, no asset files.
// Whooshes/impacts are FILTERED NOISE (organic, not the buzzy-oscillator
// "robot" sound); the win cue is a short arpeggio; the ambient bed is an
// evolving, detuned minor-chord pad (drifting detune + swept filter +
// breathing gain + faint shimmer) rather than a flat drone. Everything runs
// through a master gain so one mute kills it. Context is created lazily on the
// first user gesture (autoplay policy) and is best-effort (never throws).

let ctx = null;
let master = null;
let muted = false;
let noiseBuf = null;

function makeNoise() {
  const len = Math.floor(ctx.sampleRate * 2);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  return buf;
}

export function initAudio() {
  if (ctx) { resumeAudio(); return; }
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.9;
    master.connect(ctx.destination);
    noiseBuf = makeNoise();
    startAmbient();
  } catch { ctx = null; }
}

export function resumeAudio() {
  if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
}
export function setMuted(m) { muted = m; if (master) master.gain.value = m ? 0 : 0.9; }
export function isMuted() { return muted; }

function noiseSource() {
  const s = ctx.createBufferSource();
  s.buffer = noiseBuf; s.loop = true;
  return s;
}

// Filtered-noise burst with a swept centre freq + attack/decay envelope.
function whoosh({ type = 'bandpass', f0, f1, q = 1, dur, gain = 0.2, attack = 0.01 }) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const src = noiseSource();
  const filt = ctx.createBiquadFilter();
  filt.type = type; filt.Q.value = q;
  filt.frequency.setValueAtTime(f0, t);
  filt.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(filt); filt.connect(g); g.connect(master);
  src.start(t); src.stop(t + dur + 0.05);
}

// Tonal note for the win arpeggio.
function note(freq, t0, dur, gain = 0.16, type = 'triangle') {
  if (!ctx) return;
  const t = ctx.currentTime + t0;
  const o = ctx.createOscillator(); o.type = type; o.frequency.value = freq;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(master);
  o.start(t); o.stop(t + dur + 0.02);
}

export function sfxLaunch() {
  // thrust: broadband lowpass noise swelling up + a little band "air"
  whoosh({ type: 'lowpass', f0: 280, f1: 1600, q: 1, dur: 0.5, gain: 0.28, attack: 0.02 });
  whoosh({ type: 'bandpass', f0: 600, f1: 1900, q: 0.8, dur: 0.42, gain: 0.1, attack: 0.02 });
}
export function sfxAssist() {
  // softer flyby whoosh sweeping up
  whoosh({ type: 'bandpass', f0: 420, f1: 1500, q: 1.3, dur: 0.55, gain: 0.12, attack: 0.06 });
}
export function sfxCrash() {
  // impact: a fast lowpass noise thud falling in pitch
  whoosh({ type: 'lowpass', f0: 1200, f1: 90, q: 1, dur: 0.45, gain: 0.32, attack: 0.002 });
}
export function sfxWin() {
  // gentle ascending arpeggio (A, C#, E, A)
  note(440, 0, 0.3); note(554.4, 0.10, 0.3); note(659.3, 0.20, 0.34); note(880, 0.32, 0.5);
}

// ---- evolving eerie ambient pad ----
function startAmbient() {
  const bed = ctx.createGain(); bed.gain.value = 0.045; bed.connect(master);
  // breathing: slow LFO modulates the bed level
  const breath = ctx.createOscillator(); breath.frequency.value = 0.05;
  const breathG = ctx.createGain(); breathG.gain.value = 0.02;
  breath.connect(breathG); breathG.connect(bed.gain); breath.start();
  // swept lowpass gives the pad movement
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 340; lp.Q.value = 4; lp.connect(bed);
  const sweep = ctx.createOscillator(); sweep.frequency.value = 0.04;
  const sweepG = ctx.createGain(); sweepG.gain.value = 200;
  sweep.connect(sweepG); sweepG.connect(lp.frequency); sweep.start();
  // detuned minor-chord voices (A1, A2, C3, E3) with slow per-voice detune drift
  for (const f of [55, 110, 130.81, 164.81]) {
    const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f;
    const dlfo = ctx.createOscillator(); dlfo.frequency.value = 0.03 + Math.random() * 0.05;
    const dg = ctx.createGain(); dg.gain.value = 6 + Math.random() * 6;   // detune depth (cents)
    dlfo.connect(dg); dg.connect(o.detune); dlfo.start();
    o.connect(lp); o.start();
  }
  // faint high shimmer that slowly fades in and out
  const shimmer = ctx.createOscillator(); shimmer.type = 'sine'; shimmer.frequency.value = 1320;
  const sg = ctx.createGain(); sg.gain.value = 0; sg.connect(master);
  const slfo = ctx.createOscillator(); slfo.frequency.value = 0.07;
  const slfoG = ctx.createGain(); slfoG.gain.value = 0.012;
  slfo.connect(slfoG); slfoG.connect(sg.gain); slfo.start();
  shimmer.connect(sg); shimmer.start();
}
