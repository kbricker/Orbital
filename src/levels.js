// Resolving a level into a live, renderable system, and (re)setting the ship.
// Level DATA and the pure resolve/sim core live in sim.js; this file adds the
// world positions and game/renderer state on top.
//
// Each level is a SOLAR SYSTEM centered at (CX,CY). Bodies ride orbital rings
// and ORBIT the sun over time (w = angular speed, deg/sec; sign = direction).
// Because the bodies MOVE, a close pass behind one transfers real momentum —
// the slingshot/gravity-assist NASA used (Voyager, Cassini, etc). ship coasts
// on gravity only after launch.
import { CX, CY, RADIUS_SCALE, GAP_MARGIN } from './constants.js';
import { orbit } from './util.js';
import { game } from './state.js';
import { updateHud, updateTimeUI, updateNavButtons, clearResult } from './hud.js';
import { LEVELS, resolveSim } from './sim.js';

// Level DATA + the pure resolve/sim core live in sim.js (so the headless harness
// can import them without the DOM); this file turns a level into the live,
// renderable system and drives load/reset.

// Dev-time guard: warn if any two orbital rings (sun, bodies, target) sit close
// enough that the bodies could visually cross/touch when they line up in angle.
// Min clear gap between adjacent ring radii = both drawn radii + GAP_MARGIN.
function checkSpacing(L) {
  const rings = [{ dist: 0, r: L.sun.r * RADIUS_SCALE, name: 'sun' }];
  for (const b of L.bodies) rings.push({ dist: b.dist, r: b.r * RADIUS_SCALE, name: b.home ? 'home' : 'body' });
  rings.push({ dist: L.target.dist, r: L.target.r, name: 'target' });
  rings.sort((a, b) => a.dist - b.dist);
  for (let i = 1; i < rings.length; i++) {
    const a = rings[i - 1], b = rings[i];
    const need = a.r + b.r + GAP_MARGIN, gap = b.dist - a.dist;
    if (gap < need) console.warn(`[orbital] ${L.name}: rings ${a.name}@${a.dist} & ${b.name}@${b.dist} gap ${gap.toFixed(0)} < ${need.toFixed(0)} — may visually touch`);
  }
}

// Resolve a level into a live system: take the pure sim inputs (gm, collision
// radii, orbital params) from resolveSim() and add world positions + the bits
// only the live game/renderer needs (x/y, sun.isSun, sysRadius for framing).
export function resolveLevel(L) {
  if (import.meta.env.DEV) checkSpacing(L);
  const S = resolveSim(L);
  const sun = { x: CX, y: CY, r: S.sun.r, m: S.sun.m, gm: S.sun.gm, isSun: true };
  const bodies = S.bodies.map(b => {
    const p = orbit(b.dist, b.ang);
    return { x: p.x, y: p.y, r: b.r, m: b.m, gm: b.gm, dist: b.dist, ang: b.ang, w: b.w, home: b.home };
  });
  const tp = orbit(S.target.dist, S.target.ang);
  const tgt = { x: tp.x, y: tp.y, r: S.target.r, dist: S.target.dist, ang: S.target.ang, w: S.target.w };
  game.sysRadius = Math.max(L.target.dist, ...L.bodies.map(b => b.dist)) + 200;
  return { sun, bodies, tgt };
}

export function loadLevel(i) {
  game.levelCount = LEVELS.length;
  game.lvlIdx = (i + LEVELS.length) % LEVELS.length;
  game.level = LEVELS[game.lvlIdx];
  const R = resolveLevel(game.level);
  game.sun = R.sun;
  game.bodies = R.bodies;                            // full orbital body list (incl. home)
  game.home = game.bodies.find(b => b.home);         // launch planet (moves if w != 0)
  game.target = R.tgt;
  // gravity sources the ship feels: sun + every body, INCLUDING home (a real
  // low-mass body now). The craft launches from home's surface so it doesn't
  // start inside the well.
  game.planets = [game.sun, ...game.bodies];
  captureEpoch();          // remember this t=0 layout so RESET can return to it
  resetShip();
  game.recording = [];
  document.getElementById('lvlNum').textContent = game.lvlIdx + 1;
  document.getElementById('levelName').textContent = game.level.name;
  const hintEl = document.getElementById('hint');
  if (hintEl) hintEl.textContent = game.level.hint;
  game.shots = 0;
  updateHud();
  updateNavButtons();
}

export function resetShip() {
  restoreEpoch();          // return the whole system to the level's t=0 layout
  game.timeScale = 0;      // start paused so the deterministic start is plannable
  clearResult();           // dismiss any win/lose banner
  updateTimeUI();          // reflect the paused state
  updateNavButtons();
  const { sun, home } = game;
  game.ship = { x: home.x, y: home.y, vx: 0, vy: 0, alive: true };
  game.state = 'aim';
  game.drag = null;
  game.trail = [];
  game.assistTr = null;    // no flight in progress → no assist scoring
  game.score = 0;
  game.launchBonus = 0;
  game.simTime = 0;
  game.orbitsCount = 0;
  game.loopAccum = 0;
  game.lastAngleToSun = Math.atan2(home.y - sun.y, home.x - sun.x);
}

// ---- system phase: snapshot / restore the orbital angles of the whole system ----
// A launch (or a level's start) is only reproducible together with the phase — the
// angle of every body and the target. Moved here from solver.js: these are
// system-state utilities, and the level epoch is just a snapshot taken at load.
export function snapshotPhase() {
  return { bodies: game.bodies.map(b => b.ang), target: game.target.ang };
}
export function restorePhase(snap) {
  game.bodies.forEach((b, i) => { b.ang = snap.bodies[i]; const p = orbit(b.dist, b.ang); b.x = p.x; b.y = p.y; });
  game.target.ang = snap.target;
  const tp = orbit(game.target.dist, game.target.ang);
  game.target.x = tp.x; game.target.y = tp.y;
  game.lastAngleToSun = Math.atan2(game.home.y - game.sun.y, game.home.x - game.sun.x);
}

// The epoch is the level's defined start phase, captured once at load.
export function captureEpoch() {
  game.epoch = snapshotPhase();
}
export function restoreEpoch() {
  if (game.epoch) restorePhase(game.epoch);
}
