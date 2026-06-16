// Pure simulation core — NO DOM, NO game state. Shared by the live solver
// (src/solver.js) and the headless basin harness (tools/check-basins.mjs) so
// both run the IDENTICAL integrator. Imports only pure modules (constants, util).
//
// This module owns the level DATA and the headless physics; src/levels.js turns
// a level into live, renderable game objects on top of resolveSim() here.
import {
  CX, CY, D2R, SOFT, DT, SUB, MAXSPD, MINSPD, NOFIRE_HALF, ESCAPE_R,
  GP, RADIUS_SCALE, HOME_MASS,
} from './constants.js';
import { angDiff, homeVel } from './util.js';

// Each level is a SOLAR SYSTEM centered at (CX,CY). Bodies ride orbital rings and
// ORBIT the sun (w = angular speed, deg/sec; sign = direction). Because the bodies
// MOVE, a close pass behind one transfers real momentum — the gravity assist.
// Exactly one body is flagged `home: true` (the launch world).
export const LEVELS = [
  {
    // VOYAGER 101 — a single gravity assist. The orbiting planet flings you out.
    name: "FLYBY 101",
    sun: { r: 150, m: 5.0 },
    bodies: [
      { dist: 540, ang: 180, r: 60, m: 1.0, w: 8,  home: true },   // orbiting launch world
      { dist: 820, ang: 250, r: 90, m: 3.5, w: 18 },               // fast, heavy assist planet (bigger forgiving kick)
    ],
    target: { dist: 1300, ang: 330, r: 200, w: 8 },                // outer ring — wide basin (#495)
    medals: [100, 180, 320],   // [bronze, silver, gold] — tuned to scoring v3 (#498)
    hint: "The target ring is beyond your engine's reach. Pass close BEHIND the orbiting planet — it hurls you outward far faster than you launched."
  },
  {
    // CASSINI-style — a hard, fast assist to fling across the system.
    name: "THE LOOP",
    sun: { r: 160, m: 5.5 },
    bodies: [
      { dist: 480, ang: 170, r: 56, m: 1.0, w: 10, home: true },
      { dist: 800, ang: 30,  r: 84, m: 3.6, w: 20 },               // fast heavy inner planet (bigger forgiving kick)
    ],
    target: { dist: 1400, ang: 110, r: 200, w: 7 },                // ring, moving — wide basin (#495)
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
      { dist: 1400, ang: 340, r: 96, m: 3.4, w: 10 },             // mid giant (bigger fling)
    ],
    target: { dist: 1750, ang: 210, r: 175, w: 5 },                // outer ring — wide basin via epoch geometry (#495)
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
      { dist: 1300, ang: 150, r: 88, m: 3.0, w: 11 },             // mid giant (heavier fling)
      { dist: 1600, ang: 0,   r: 80, m: 2.2, w: 8 },              // outer assist (pulled in)
    ],
    target: { dist: 1950, ang: 240, r: 220, w: 4 },                // deep ring — reachable basin via epoch geometry (#495)
    medals: [120, 300, 480],
    hint: "Boost off the fast inner planet, hand off to the mid giant, then let the outer planet sling you to the deep ring."
  }
];

// Resolve a raw level into PURE sim inputs: gravitational parameters + collision
// radii, no positions and no game state. Positions are derived from (dist, ang)
// each step inside simulateLaunch. src/levels.js wraps this to build the live,
// renderable system (adding x/y, isSun, sysRadius).
export function resolveSim(L) {
  return {
    sun: { r: L.sun.r * RADIUS_SCALE, m: L.sun.m, gm: GP * L.sun.m },
    bodies: L.bodies.map(b => {
      // home is a low-mass body (HOME_MASS) so launches still escape its surface
      const m = b.home ? HOME_MASS : b.m;
      return { dist: b.dist, ang: b.ang, w: b.w || 0, r: b.r * RADIUS_SCALE, m, gm: GP * m, home: !!b.home };
    }),
    target: { dist: L.target.dist, ang: L.target.ang, w: L.target.w || 0, r: L.target.r },
  };
}

// The level's t=0 phase: every body's and the target's starting angle.
export function epochPhase(sim) {
  return { bodies: sim.bodies.map(b => b.ang), target: sim.target.ang };
}

// Headless launch simulator — identical math/constants/substepping as the live
// physics.step(), so a launch this says wins also wins when actually flown.
//   sim   = { sun:{r,gm}, bodies:[{dist,w,r,gm,home}], target:{dist,w,r} }
//   phase = { bodies:[ang…], target: ang }   (angles in degrees)
// Returns true on reaching the target, false on collision / escape / timeout.
export function simulateLaunch(sim, phase, vx, vy, maxT = 92) {
  const bs = sim.bodies.map((b, i) => ({ dist: b.dist, ang: phase.bodies[i], w: b.w, r: b.r, gm: b.gm, home: b.home }));
  const tg = { dist: sim.target.dist, ang: phase.target, w: sim.target.w, r: sim.target.r };
  bs.forEach(b => { b.x = CX + Math.cos(b.ang * D2R) * b.dist; b.y = CY + Math.sin(b.ang * D2R) * b.dist; });
  tg.x = CX + Math.cos(tg.ang * D2R) * tg.dist; tg.y = CY + Math.sin(tg.ang * D2R) * tg.dist;
  // gravity sources: sun + every body INCLUDING home (references into bs, which
  // are mutated each substep, so positions stay live with no separate sync).
  const grav = [{ x: CX, y: CY, r: sim.sun.r, gm: sim.sun.gm }, ...bs];
  const hb = bs.find(b => b.home);
  // match live launch: start at home's surface in the aim direction, velocity =
  // engine velocity + home's orbital velocity at this phase
  const hv = homeVel(hb.dist, hb.ang, hb.w);
  const mag = Math.hypot(vx, vy) || 1, off = hb.r + 6;
  let x = hb.x + (vx / mag) * off, y = hb.y + (vy / mag) * off, pvx = vx + hv.vx, pvy = vy + hv.vy;
  for (let s = 0; s < maxT * 60; s++) {
    const h = DT / SUB;
    for (let k = 0; k < SUB; k++) {
      for (const b of bs) { if (b.w) { b.ang += b.w * h; b.x = CX + Math.cos(b.ang * D2R) * b.dist; b.y = CY + Math.sin(b.ang * D2R) * b.dist; } }
      if (tg.w) { tg.ang += tg.w * h; tg.x = CX + Math.cos(tg.ang * D2R) * tg.dist; tg.y = CY + Math.sin(tg.ang * D2R) * tg.dist; }
      for (const p of grav) {
        const dx = p.x - x, dy = p.y - y, d2 = dx * dx + dy * dy, d = Math.sqrt(d2);
        if (d < p.r) return false;
        const acc = p.gm / Math.max(d2, SOFT);
        pvx += acc * dx / d * h; pvy += acc * dy / d * h;
      }
      x += pvx * h; y += pvy * h;
    }
    if (Math.hypot(tg.x - x, tg.y - y) < tg.r) return true;
    if (Math.hypot(x - CX, y - CY) > ESCAPE_R) return false;
  }
  return false;
}

// Direction of the forbidden launch-bay cone (home → target) at a given phase.
export function forbiddenDir(sim, phase) {
  const hi = sim.bodies.findIndex(b => b.home);
  const ha = phase.bodies[hi] * D2R, hd = sim.bodies[hi].dist;
  const hx = CX + Math.cos(ha) * hd, hy = CY + Math.sin(ha) * hd;
  const ta = phase.target * D2R, td = sim.target.dist;
  const tx = CX + Math.cos(ta) * td, ty = CY + Math.sin(ta) * td;
  return Math.atan2(ty - hy, tx - hx);
}

// Sweep the canonical launch grid (power high→low, angle 0–360° in 2° steps),
// skipping the blocked launch-bay cone, and test each with simulateLaunch.
// Single source of truth for SOLVE (firstOnly) and the basin harness (full sweep)
// so they agree exactly. Returns { winners:[{vx,vy,spd,deg}], tested }.
export function sweep(sim, phase, { firstOnly = false } = {}) {
  const fd = forbiddenDir(sim, phase);
  const winners = [];
  let tested = 0;
  for (let spd = MAXSPD; spd >= MINSPD; spd -= 10) {
    for (let deg = 0; deg < 360; deg += 2) {
      const a = deg * D2R, ux = Math.cos(a), uy = Math.sin(a);
      if (Math.abs(angDiff(a, fd)) < NOFIRE_HALF) continue;   // respects launch bay
      tested++;
      if (simulateLaunch(sim, phase, ux * spd, uy * spd)) {
        winners.push({ vx: ux * spd, vy: uy * spd, spd, deg });
        if (firstOnly) return { winners, tested };
      }
    }
  }
  return { winners, tested };
}
