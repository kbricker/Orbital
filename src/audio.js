// Procedural audio — native Web Audio API, no dependencies, no asset files.
// Tuned toward the EVE Online sound: deep, cold, vast, almost entirely synthetic
// ambient electronica that slowly evolves and cross-fades. The key ingredients
// are a CONVOLUTION REVERB everything is sent through (the cavernous space), and
// SMOOTH tonal sources (sine/triangle pads + sub-bass) rather than buzzy
// sawtooth/dry-noise. A gentle master lowpass tames harsh highs. Context is
// created lazily on the first user gesture (autoplay policy), best-effort.

let ctx = null;
let master = null;        // dry+wet sum -> lowpass -> destination
let reverbSend = null;    // -> convolver -> master
let muted = false;
let noiseBuf = null;

function makeNoise(seconds) {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  return buf;
}

// Generated impulse response: stereo noise with an exponential decay tail.
function makeIR(seconds, decay) {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
  }
  return buf;
}

export function initAudio() {
  if (ctx) { resumeAudio(); return; }
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.85;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 5200; lp.Q.value = 0.3;
    master.connect(lp); lp.connect(ctx.destination);
    const reverb = ctx.createConvolver();
    reverb.buffer = makeIR(3.6, 2.6);
    reverb.connect(master);
    reverbSend = ctx.createGain(); reverbSend.gain.value = 1;
    reverbSend.connect(reverb);
    noiseBuf = makeNoise(2);
    startAmbient();
  } catch { ctx = null; }
}

export function resumeAudio() { if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {}); }
export function setMuted(m) { muted = m; if (master) master.gain.value = m ? 0 : 0.85; }
export function isMuted() { return muted; }

// route a node to the dry master AND (at `wet`) into the reverb
function out(node, wet = 0.4) {
  node.connect(master);
  const w = ctx.createGain(); w.gain.value = wet;
  node.connect(w); w.connect(reverbSend);
}

// smooth tonal sweep with attack/decay
function sweep({ type = 'sine', f0, f1, dur, gain = 0.2, attack = 0.02, wet = 0.45 }) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const o = ctx.createOscillator(); o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); out(g, wet);
  o.start(t); o.stop(t + dur + 0.06);
}

// filtered-noise layer (air / impact texture)
function noiseLayer({ type = 'lowpass', f0, f1, q = 1, dur, gain = 0.12, attack = 0.02, wet = 0.4 }) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const src = ctx.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
  const filt = ctx.createBiquadFilter(); filt.type = type; filt.Q.value = q;
  filt.frequency.setValueAtTime(f0, t);
  filt.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(filt); filt.connect(g); out(g, wet);
  src.start(t); src.stop(t + dur + 0.06);
}

// reverberant sine "bell" for the win arpeggio
function bell(freq, t0, dur, gain = 0.13) {
  if (!ctx) return;
  const t = ctx.currentTime + t0;
  const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = freq;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); out(g, 0.6);
  o.start(t); o.stop(t + dur + 0.06);
}

export function sfxLaunch() {
  // deep warp spool-up: rising sine + triangle body, airy noise, sub thump
  sweep({ type: 'sine', f0: 70, f1: 300, dur: 0.8, gain: 0.22, attack: 0.16, wet: 0.5 });
  sweep({ type: 'triangle', f0: 150, f1: 600, dur: 0.7, gain: 0.09, attack: 0.13, wet: 0.5 });
  noiseLayer({ type: 'bandpass', f0: 320, f1: 1400, q: 0.7, dur: 0.6, gain: 0.05, attack: 0.1, wet: 0.5 });
  sweep({ type: 'sine', f0: 52, f1: 46, dur: 0.5, gain: 0.18, attack: 0.004, wet: 0.2 });
}
export function sfxAssist() {
  // clean resonant rising sweep
  sweep({ type: 'sine', f0: 330, f1: 780, dur: 0.6, gain: 0.11, attack: 0.06, wet: 0.55 });
}
export function sfxCrash() {
  // deep resonant impact
  sweep({ type: 'sine', f0: 160, f1: 42, dur: 0.6, gain: 0.26, attack: 0.002, wet: 0.6 });
  noiseLayer({ type: 'lowpass', f0: 900, f1: 80, q: 1, dur: 0.4, gain: 0.16, attack: 0.002, wet: 0.5 });
}
export function sfxWin() {
  // ascending bell arpeggio (D5 F#5 A5 D6) ringing in the reverb
  bell(587.33, 0, 0.7); bell(739.99, 0.12, 0.7); bell(880, 0.24, 0.85); bell(1174.66, 0.38, 1.1);
}

// ---- evolving eerie ambient bed ----
function startAmbient() {
  const bed = ctx.createGain(); bed.gain.value = 0.05; out(bed, 0.85);   // heavily reverbed pad
  // breathing: slow LFO on the bed level
  const breath = ctx.createOscillator(); breath.frequency.value = 0.045;
  const breathG = ctx.createGain(); breathG.gain.value = 0.022;
  breath.connect(breathG); breathG.connect(bed.gain); breath.start();
  // swept lowpass for slow movement
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 300; lp.Q.value = 3; lp.connect(bed);
  const sweepLfo = ctx.createOscillator(); sweepLfo.frequency.value = 0.035;
  const sweepG = ctx.createGain(); sweepG.gain.value = 180;
  sweepLfo.connect(sweepG); sweepG.connect(lp.frequency); sweepLfo.start();
  // smooth pad: A-minor-add9-ish chord (A1 A2 C3 E3 B3), sine/triangle, drifting detune
  const voices = [[55, 'sine'], [110, 'sine'], [130.81, 'triangle'], [164.81, 'sine'], [246.94, 'triangle']];
  for (const [f, type] of voices) {
    const o = ctx.createOscillator(); o.type = type; o.frequency.value = f;
    const dlfo = ctx.createOscillator(); dlfo.frequency.value = 0.025 + Math.random() * 0.04;
    const dg = ctx.createGain(); dg.gain.value = 4 + Math.random() * 5;   // detune depth (cents)
    dlfo.connect(dg); dg.connect(o.detune); dlfo.start();
    o.connect(lp); o.start();
  }
  // cross-fading higher "theme" layer that very slowly swells in and out
  const theme = ctx.createGain(); theme.gain.value = 0; out(theme, 0.8);
  for (const f of [329.63, 440]) {
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f;
    o.connect(theme); o.start();
  }
  const themeLfo = ctx.createOscillator(); themeLfo.frequency.value = 0.013;   // ~77s cycle
  const themeG = ctx.createGain(); themeG.gain.value = 0.018;
  themeLfo.connect(themeG); themeG.connect(theme.gain); themeLfo.start();
}
