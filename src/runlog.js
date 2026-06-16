// Run capture & replay — a DEV observability tool. A play session is fully
// reproducible from the board GEOMETRY + the level's epoch (t=0) phase + the
// recorded launches (each is {phase, engine-velocity}); the sim is deterministic,
// so replaying reproduces the exact flight, assists, and score. Used to hand a
// session off for headless inspection (overwatch never attaches to a real browser).
import { CX, CY, DT } from './constants.js';
import { game } from './state.js';
import { resetShip, restoreEpoch } from './levels.js';
import { LEVELS } from './sim.js';
import { playLaunch } from './solver.js';
import { tickOrbits } from './physics.js';

const SCHEMA = 1;

// DEV: deterministically advance the living system by `seconds` (exactly as letting
// time run in 'aim' would), so a subsequent solve plans from a later phase. Used by
// the harness to sweep solve outcomes across start times.
export function advance(seconds) {
  const n = Math.round(seconds * 60);
  for (let i = 0; i < n; i++) tickOrbits(DT);
}

// Serialize the current level's board + epoch + every recorded launch this level.
// Geometry-only (positions are re-derived from epoch on import), so a captured run
// still replays even if LEVELS data later changes.
export function exportRun() {
  const g = game;
  return JSON.stringify({
    v: SCHEMA,
    lvlIdx: g.lvlIdx,
    name: g.level && g.level.name,
    medals: g.level && g.level.medals,
    sysRadius: g.sysRadius,
    sun: { r: g.sun.r, m: g.sun.m, gm: g.sun.gm },
    bodies: g.bodies.map(b => ({ dist: b.dist, r: b.r, m: b.m, gm: b.gm, w: b.w || 0, home: !!b.home })),
    target: { dist: g.target.dist, r: g.target.r, w: g.target.w || 0 },
    epoch: g.epoch,
    recording: g.recording,
  });
}

// Rebuild the board from a captured run, set the epoch, and replay one launch
// (default = the last = the winning shot). Returns a short status string.
export function importRun(json, launchIndex = -1) {
  const d = typeof json === 'string' ? JSON.parse(json) : json;
  const g = game;
  g.levelCount = LEVELS.length;
  g.lvlIdx = d.lvlIdx || 0;
  // level stub must carry `bodies` (with .dist) — drawOrbits() iterates it for the rings
  g.level = { name: d.name || 'IMPORTED RUN', medals: d.medals, bodies: d.bodies.map(b => ({ dist: b.dist })) };
  g.sysRadius = d.sysRadius || 1000;
  g.sun = { x: CX, y: CY, r: d.sun.r, m: d.sun.m, gm: d.sun.gm, isSun: true };
  // rebuild bodies in the SAME order as the log (epoch angles are index-aligned)
  g.bodies = d.bodies.map(b => ({ x: CX, y: CY, r: b.r, m: b.m, gm: b.gm, dist: b.dist, ang: 0, w: b.w || 0, home: !!b.home }));
  g.home = g.bodies.find(b => b.home);
  g.target = { x: CX, y: CY, r: d.target.r, dist: d.target.dist, ang: 0, w: d.target.w || 0 };
  g.planets = [g.sun, ...g.bodies];
  g.epoch = d.epoch;
  restoreEpoch();                       // set angles + positions from the logged t=0 phase
  g.recording = d.recording || [];
  const num = document.getElementById('lvlNum'); if (num) num.textContent = g.lvlIdx + 1;
  const nm = document.getElementById('levelName'); if (nm) nm.textContent = g.level.name;
  g.shots = 0;
  resetShip();
  const n = g.recording.length;
  const rec = n ? g.recording[((launchIndex % n) + n) % n] : null;
  if (rec) playLaunch(rec);
  return rec ? `replaying launch (${n} recorded)` : 'board loaded — no recorded launch';
}
