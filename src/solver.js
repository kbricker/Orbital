// Determinism + the "cheat": snapshot/restore the system's orbital phase,
// a headless launch simulator that mirrors the live integrator exactly, the
// brute-force solver, and replay/solve playback.
import { CX, CY, D2R, SOFT, DT, SUB, MAXSPD, MINSPD, NOFIRE_HALF } from './constants.js';
import { orbit, angDiff } from './util.js';
import { game } from './state.js';
import { resetShip } from './levels.js';
import { fireLaunch } from './input.js';
import { disableButtons, toast } from './hud.js';

// ---- snapshot / restore the orbital phase of the whole system ----
// A launch is only reproducible together with the phase at the instant it fired.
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

// ---- headless solver: identical math/constants/substepping as step() ----
export function simulateLaunch(startPhase, vx, vy, maxT = 92) {
  const bs = game.bodies.map((b, i) => ({ dist: b.dist, ang: startPhase.bodies[i], w: b.w, r: b.r, gm: b.gm, home: b.home }));
  const tg = { dist: game.target.dist, ang: startPhase.target, w: game.target.w, r: game.target.r };
  bs.forEach(b => { b.x = CX + Math.cos(b.ang * D2R) * b.dist; b.y = CY + Math.sin(b.ang * D2R) * b.dist; });
  tg.x = CX + Math.cos(tg.ang * D2R) * tg.dist; tg.y = CY + Math.sin(tg.ang * D2R) * tg.dist;
  const grav = [{ x: CX, y: CY, r: game.sun.r, gm: game.sun.gm }, ...bs.filter(b => !b.home)];
  const hb = bs.find(b => b.home);
  let x = hb.x, y = hb.y, pvx = vx, pvy = vy;
  for (let s = 0; s < maxT * 60; s++) {
    const h = DT / SUB;
    for (let k = 0; k < SUB; k++) {
      for (const b of bs) { if (b.w) { b.ang += b.w * h; b.x = CX + Math.cos(b.ang * D2R) * b.dist; b.y = CY + Math.sin(b.ang * D2R) * b.dist; } }
      if (tg.w) { tg.ang += tg.w * h; tg.x = CX + Math.cos(tg.ang * D2R) * tg.dist; tg.y = CY + Math.sin(tg.ang * D2R) * tg.dist; }
      let gi = 1; for (const b of bs) { if (!b.home) { grav[gi].x = b.x; grav[gi].y = b.y; gi++; } }
      for (const p of grav) {
        const dx = p.x - x, dy = p.y - y, d2 = dx * dx + dy * dy, d = Math.sqrt(d2);
        if (d < p.r) return false;
        const acc = p.gm / Math.max(d2, SOFT);
        pvx += acc * dx / d * h; pvy += acc * dy / d * h;
      }
      x += pvx * h; y += pvy * h;
    }
    if (Math.hypot(tg.x - x, tg.y - y) < tg.r) return true;
    if (Math.hypot(x - CX, y - CY) > 4500) return false;
  }
  return false;
}

// Sweep candidate launches from the current phase, skipping the blocked cone.
export function solveFromCurrentPhase() {
  const phase = snapshotPhase();
  const fd = Math.atan2(game.target.y - game.home.y, game.target.x - game.home.x);
  for (let spd = MAXSPD; spd >= MINSPD; spd -= 10) {
    for (let deg = 0; deg < 360; deg += 2) {
      const a = deg * D2R, ux = Math.cos(a), uy = Math.sin(a);
      if (Math.abs(angDiff(a, fd)) < NOFIRE_HALF) continue;   // respects launch bay
      if (simulateLaunch(phase, ux * spd, uy * spd)) return { phase, vx: ux * spd, vy: uy * spd };
    }
  }
  return null;
}

// ---- live replay / solve playback ----
export function playLaunch(rec) {
  if (!rec) return;
  resetShip();
  restorePhase(rec.phase);
  game.replaying = true;
  disableButtons();
  document.getElementById('replayBadge').classList.add('on');
  const sp = Math.hypot(rec.vx, rec.vy);
  fireLaunch(rec.vx / sp, rec.vy / sp, sp, false);
}

export function doReplay() {
  const rec = game.recording[game.recording.length - 1];
  if (!rec) { toast('NO RUN YET', 'lose'); return; }
  playLaunch(rec);
}

export function doSolve() {
  toast('SOLVING…', 'win');
  setTimeout(() => {
    const found = solveFromCurrentPhase();
    if (found) { game.savedSolve[game.lvlIdx] = found; playLaunch(found); }
    else toast('NO SOLUTION FOUND', 'lose');
  }, 30);
}
