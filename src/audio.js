// Procedural audio — native Web Audio API, no dependencies, no asset files.
// SFX are short synthesized blips; the ambient bed is an eerie low drone built
// from detuned oscillators through a slowly-swept lowpass. Everything runs
// through a master gain so a single mute kills it. The AudioContext is created
// lazily on the first user gesture (browser autoplay policy).

let ctx = null;
let master = null;
let muted = false;

export function initAudio() {
  if (ctx) { resumeAudio(); return; }
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;                     // no Web Audio → silently no-op
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.9;
    master.connect(ctx.destination);
    startAmbient();
  } catch { ctx = null; }                // audio is best-effort; never break the game
}

export function resumeAudio() {
  if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
}

export function setMuted(m) {
  muted = m;
  if (master) master.gain.value = m ? 0 : 0.9;
}
export function isMuted() { return muted; }

// ---- eerie ambient drone ----
function startAmbient() {
  const g = ctx.createGain(); g.gain.value = 0.05; g.connect(master);
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 380; lp.Q.value = 6; lp.connect(g);
  // two detuned low voices + a faint fifth for an unsettled, hollow pad
  for (const f of [55, 55.4, 82.5]) {
    const o = ctx.createOscillator();
    o.type = f === 82.5 ? 'sine' : 'sawtooth';
    o.frequency.value = f;
    o.connect(lp); o.start();
  }
  // slow LFO sweeps the filter so the drone breathes
  const lfo = ctx.createOscillator(); lfo.frequency.value = 0.06;
  const lfoGain = ctx.createGain(); lfoGain.gain.value = 160;
  lfo.connect(lfoGain); lfoGain.connect(lp.frequency); lfo.start();
}

// ---- one-shot synth blip with an attack/decay envelope ----
function tone({ type = 'sine', f0, f1, dur, gain = 0.2, attack = 0.006 }) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(master);
  o.start(t); o.stop(t + dur + 0.02);
}

export function sfxLaunch() { tone({ type: 'sawtooth', f0: 170, f1: 540, dur: 0.34, gain: 0.22 }); }
export function sfxAssist() { tone({ type: 'sine', f0: 320, f1: 820, dur: 0.5, gain: 0.16 }); } // rising flyby whoosh
export function sfxCrash()  { tone({ type: 'sawtooth', f0: 220, f1: 38, dur: 0.55, gain: 0.28 }); }
export function sfxWin() {
  tone({ type: 'triangle', f0: 660, f1: 660, dur: 0.22, gain: 0.22 });
  setTimeout(() => tone({ type: 'triangle', f0: 990, f1: 990, dur: 0.42, gain: 0.22 }), 120);
}
