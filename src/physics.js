// The simulation core: Newtonian gravity integrated with fixed-timestep
// semi-implicit (symplectic) Euler, substepped for stable close flybys.
// Also the trajectory predictor and the win/die outcome transitions.
import { DT, SUB, SOFT, CX, CY, D2R, PRED_STEPS, ESCAPE_R } from './constants.js';
import { orbit, homeVel } from './util.js';
import { game } from './state.js';
import { updateHud, enableButtons, updateNavButtons, showResult } from './hud.js';
import { sfxWin, sfxCrash, sfxAssist } from './audio.js';
import { createAssistTracker, feedAssist, finalizeAssist, scoreEvents, medalFor } from './assist.js';

// Advance all orbiting bodies + the target by dt seconds.
export function tickOrbits(dt) {
  for (const b of game.bodies) {
    if (b.w) { b.ang += b.w * dt; const p = orbit(b.dist, b.ang); b.x = p.x; b.y = p.y; }
  }
  const { target } = game;
  if (target.w) { target.ang += target.w * dt; const p = orbit(target.dist, target.ang); target.x = p.x; target.y = p.y; }
}

// Dry-run the SAME integrator on clones of the gravity bodies + target so the
// preview accounts for where everything will be. Returns:
//   pts     — sampled path points
//   hit     — 'target' | 'planet' | null
//   closest — {x,y,d,i} nearest the craft ever gets to the (moving) target
//   lead    — the target's position AT that closest-approach time (aim here)
//   assists — signed flyby Δv markers along the path (only when `full`)
// `steps` caps look-ahead (fan rays pass a smaller value); `full` runs the assist
// engine over the path for the predicted-Δv markers (main aim ray only — cheap fan).
export function predict(vx, vy, steps = PRED_STEPS, full = false) {
  const sim = game.planets.map(p => ({ x: p.x, y: p.y, r: p.r, gm: p.gm, m: p.m, w: p.w || 0, dist: p.dist, ang: p.ang, isSun: p.isSun, home: p.home }));
  const tgt = { x: game.target.x, y: game.target.y, r: game.target.r, w: game.target.w || 0, dist: game.target.dist, ang: game.target.ang };
  // match live launch: start at home's surface in the aim direction, velocity =
  // engine velocity + home's orbital velocity
  const home = game.home;
  const hv = homeVel(home.dist, home.ang, home.w);
  const mag = Math.hypot(vx, vy) || 1;
  const off = home.r + 6;
  let x = home.x + (vx / mag) * off, y = home.y + (vy / mag) * off, pvx = vx + hv.vx, pvy = vy + hv.vy;
  const pts = [[x, y]];
  const tr = full ? createAssistTracker() : null;
  const closest = { x, y, d: Infinity, i: 0 };
  const lead = { x: tgt.x, y: tgt.y };
  let hit = null;
  outer:
  for (let s = 0; s < steps; s++) {
    const h = DT / SUB;
    for (let k = 0; k < SUB; k++) {
      for (const b of sim) { if (b.w) { b.ang += b.w * h; b.x = CX + Math.cos(b.ang * D2R) * b.dist; b.y = CY + Math.sin(b.ang * D2R) * b.dist; } }
      if (tgt.w) { tgt.ang += tgt.w * h; tgt.x = CX + Math.cos(tgt.ang * D2R) * tgt.dist; tgt.y = CY + Math.sin(tgt.ang * D2R) * tgt.dist; }
      for (const p of sim) {
        const dx = p.x - x, dy = p.y - y, d2 = dx * dx + dy * dy, d = Math.sqrt(d2);
        if (d < p.r) { hit = 'planet'; break outer; }
        const acc = p.gm / Math.max(d2, SOFT);
        pvx += acc * dx / d * h; pvy += acc * dy / d * h;
      }
      x += pvx * h; y += pvy * h;
    }
    if (s % 4 === 0) pts.push([x, y]);
    // nearest approach to the moving target — and where the target is at that moment
    const tdx = tgt.x - x, tdy = tgt.y - y, td = Math.sqrt(tdx * tdx + tdy * tdy);
    if (td < closest.d) { closest.x = x; closest.y = y; closest.d = td; closest.i = s; lead.x = tgt.x; lead.y = tgt.y; }
    if (full) feedAssist(tr, { x, y, vx: pvx, vy: pvy }, sim);
    if (td < tgt.r) { hit = 'target'; break; }
    if (Math.hypot(x - CX, y - CY) > ESCAPE_R) break;   // escaped the system
  }
  if (tr) finalizeAssist(tr, { x, y, vx: pvx, vy: pvy }, sim);
  return { pts, hit, closest, lead, assists: tr ? tr.all : [] };
}

// One frame of live physics (substepped). Triggers win/die.
export function step() {
  const { ship } = game;
  if (game.state !== 'flying' || !ship.alive) return;
  const h = DT / SUB;
  for (let s = 0; s < SUB; s++) {
    tickOrbits(h);
    for (const p of game.planets) {
      const dx = p.x - ship.x, dy = p.y - ship.y, d2 = dx * dx + dy * dy, d = Math.sqrt(d2);
      if (d < p.r) { die(); return; }
      const acc = p.gm / Math.max(d2, SOFT);
      ship.vx += acc * dx / d * h; ship.vy += acc * dy / d * h;
    }
    ship.x += ship.vx * h; ship.y += ship.vy * h;
  }
  game.simTime += DT;

  // count loops around the sun (for HUD / flavor)
  const { sun } = game;
  const a = Math.atan2(ship.y - sun.y, ship.x - sun.x);
  let da = a - game.lastAngleToSun;
  if (da > Math.PI) da -= 2 * Math.PI; if (da < -Math.PI) da += 2 * Math.PI;
  game.loopAccum += da; game.lastAngleToSun = a;
  const newLoops = Math.floor(Math.abs(game.loopAccum) / (2 * Math.PI));
  if (newLoops !== game.orbitsCount) game.orbitsCount = newLoops;

  // gravity-assist detection: whoosh on approach, accrue points when an assist
  // completes (a net speed gain past a moving planet). One detector drives both
  // the cue and the live score.
  if (game.assistTr) {
    const ev = feedAssist(game.assistTr, ship, game.planets);
    if (ev.entered) sfxAssist();
    if (ev.closed) game.score = game.launchBonus + scoreEvents(game.assistTr.events).total;
  }

  game.trail.push([ship.x, ship.y]);
  if (game.trail.length > 2200) game.trail.shift();

  const { target } = game;
  const tdx = target.x - ship.x, tdy = target.y - ship.y;
  if (Math.sqrt(tdx * tdx + tdy * tdy) < target.r) { win(); return; }
  // die only if it truly escapes the whole system, or stalls forever
  if (Math.hypot(ship.x - CX, ship.y - CY) > ESCAPE_R) { die('LOST TO DEEP SPACE'); return; }
  if (game.simTime > 90) { die('DRIFTED — OUT OF TIME'); return; }
  updateHud();
}

// Win/lose are terminal for the round: the result banner + final frozen state
// PERSIST until the player presses a bottom-bar control. No auto-advance/reset.
export function win() {
  game.state = 'win';
  game.solved[game.lvlIdx] = true;        // any win (player or solve) unlocks NEXT
  // save the launch that won so it can be replayed later
  if (game.recording.length) game.savedSolve[game.lvlIdx] = game.recording[game.recording.length - 1];
  const wasReplay = game.replaying;
  game.replaying = false;
  if (!wasReplay && (game.best[game.lvlIdx] == null || game.shots < game.best[game.lvlIdx])) game.best[game.lvlIdx] = game.shots;

  // tally the gravity-assist route: close any open encounter, score it, medal it.
  let scoreLine = '';
  if (game.assistTr) {
    finalizeAssist(game.assistTr, game.ship, game.planets);
    const { total: assistTotal, parts } = scoreEvents(game.assistTr.events);
    const total = assistTotal + game.launchBonus;   // assists + finesse bonus
    game.score = total;
    const n = parts.length;
    const medal = medalFor(total, game.level);
    if (!wasReplay && (game.bestScore[game.lvlIdx] == null || total > game.bestScore[game.lvlIdx])) game.bestScore[game.lvlIdx] = total;
    const best = game.bestScore[game.lvlIdx] != null ? game.bestScore[game.lvlIdx] : total;
    const stars = '★'.repeat(medal) + '☆'.repeat(3 - medal);
    const chain = n > 1 ? `   ·   CHAIN ×${parts[n - 1].mult.toFixed(1)}` : '';
    const launch = game.launchBonus > 0 ? `   ·   LAUNCH +${game.launchBonus}` : '';
    scoreLine = `${stars}    SCORE ${total}   ·   ${n} ASSIST${n !== 1 ? 'S' : ''}${chain}${launch}   ·   BEST ${best}`;
  }

  updateHud();
  enableButtons();
  updateNavButtons();
  sfxWin();
  const last = game.lvlIdx >= game.levelCount - 1;
  showResult(wasReplay ? 'SOLUTION — LEVEL COMPLETED' : 'LEVEL COMPLETED',
             last ? 'ALL SECTORS CLEARED' : '↺ RESET    ·    NEXT ›', 'win', scoreLine);
}

export function die(msg) {
  game.ship.alive = false;
  game.state = 'dead';
  const wasReplay = game.replaying;
  game.replaying = false;
  enableButtons();
  updateNavButtons();
  if (!wasReplay) sfxCrash();
  showResult(wasReplay ? 'REPLAY ENDED' : (msg || 'CRAFT LOST'), '↺ RESET to try again', 'lose');
}
