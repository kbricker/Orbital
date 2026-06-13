// Level data + resolving a level into a live system, and (re)setting the ship.
//
// Each level is a SOLAR SYSTEM centered at (CX,CY). Bodies ride orbital rings
// and ORBIT the sun over time (w = angular speed, deg/sec; sign = direction).
// Because the bodies MOVE, a close pass behind one transfers real momentum —
// the slingshot/gravity-assist NASA used (Voyager, Cassini, etc). ship coasts
// on gravity only after launch.
import { GP, CX, CY, RADIUS_SCALE, HOME_MASS, GAP_MARGIN } from './constants.js';
import { orbit } from './util.js';
import { game } from './state.js';
import { updateHud, updateTimeUI, updateNavButtons, clearResult } from './hud.js';

export const LEVELS = [
  {
    // VOYAGER 101 — a single gravity assist. The orbiting planet flings you out.
    name: "FLYBY 101",
    sun: { r: 150, m: 5.0 },
    bodies: [
      { dist: 540, ang: 180, r: 60, m: 1.0, w: 8,  home: true },   // orbiting launch world
      { dist: 820, ang: 250, r: 90, m: 2.5, w: 18 },               // fast assist planet
    ],
    target: { dist: 1700, ang: 330, r: 120, w: 8 },                // far outer ring
    medals: [100, 180, 320],   // [bronze, silver, gold] — tuned to scoring v3 (#498)
    hint: "The target ring is beyond your engine's reach. Pass close BEHIND the orbiting planet — it hurls you outward far faster than you launched."
  },
  {
    // CASSINI-style — a hard, fast assist to fling across the system.
    name: "THE LOOP",
    sun: { r: 160, m: 5.5 },
    bodies: [
      { dist: 480, ang: 170, r: 56, m: 1.0, w: 10, home: true },
      { dist: 800, ang: 30,  r: 84, m: 2.4, w: 20 },               // fast heavy inner planet
    ],
    target: { dist: 1750, ang: 110, r: 130, w: 7 },                // far ring, moving
    medals: [100, 190, 400],
    hint: "Time it. Slingshot the heavy inner planet at speed and let the kick carry you out and around to the moving target."
  },
  {
    // GRAND TOUR — a chain of assists, Voyager-style, climbing ring by ring.
    name: "GRAND TOUR",
    sun: { r: 150, m: 5.0 },
    bodies: [
      { dist: 460,  ang: 200, r: 52, m: 1.0, w: 9,   home: true },
      { dist: 800,  ang: 90,  r: 74, m: 2.0, w: 20 },              // inner assist
      { dist: 1400, ang: 340, r: 96, m: 2.8, w: 10 },              // mid giant
    ],
    target: { dist: 2050, ang: 40, r: 135, w: 5 },                 // outermost ring
    medals: [110, 220, 500],
    hint: "Chain it: boost off the inner planet, loop around, then swing the mid giant to fling you to the edge. Each assist hands you to the next."
  },
  {
    // SUNDIVER — dive inward; graze a planet to shed speed into a tight orbit.
    name: "SUNDIVER",
    sun: { r: 170, m: 6.0 },
    bodies: [
      { dist: 1650, ang: 170, r: 60, m: 1.0, w: 2,  home: true },  // far orbiting launch
      { dist: 980,  ang: 60,  r: 88, m: 2.6, w: 14 },              // mid planet to brake against
    ],
    target: { dist: 540, ang: 280, r: 105, w: 28 },                // tight, fast inner orbit
    medals: [100, 150, 180],
    hint: "Falling straight in overshoots. Graze the mid planet to bend your dive and drop into the fast inner orbit."
  },
  {
    // DEEP SYSTEM — crowded, multiple rings, chained assists to the far edge.
    name: "DEEP SYSTEM",
    sun: { r: 150, m: 5.0 },
    bodies: [
      { dist: 460,  ang: 210, r: 50, m: 1.0, w: 9,   home: true },
      { dist: 800,  ang: 80,  r: 70, m: 1.9, w: 20 },              // fast inner
      { dist: 1300, ang: 150, r: 88, m: 2.4, w: 11 },              // mid giant
      { dist: 1850, ang: 0,   r: 80, m: 2.0, w: 8 },               // outer assist
    ],
    target: { dist: 2400, ang: 70, r: 140, w: 4 },                 // deep outer ring
    medals: [120, 300, 480],
    hint: "Boost off the fast inner planet, hand off to the mid giant, then let the outer planet sling you to the deep ring."
  }
];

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

// Resolve a level into a live system. Bodies carry orbital state (dist, phase, w).
export function resolveLevel(L) {
  if (import.meta.env.DEV) checkSpacing(L);
  const sun = { x: CX, y: CY, r: L.sun.r * RADIUS_SCALE, m: L.sun.m, gm: GP * L.sun.m, isSun: true };
  const bodies = L.bodies.map(b => {
    const p = orbit(b.dist, b.ang);
    // home is a low-mass body (HOME_MASS) so launches still escape its surface
    const m = b.home ? HOME_MASS : b.m;
    return { x: p.x, y: p.y, r: b.r * RADIUS_SCALE, m, gm: GP * m, dist: b.dist, ang: b.ang, w: b.w || 0, home: !!b.home };
  });
  const tp = orbit(L.target.dist, L.target.ang);
  const tgt = { x: tp.x, y: tp.y, r: L.target.r, dist: L.target.dist, ang: L.target.ang, w: L.target.w || 0 };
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
