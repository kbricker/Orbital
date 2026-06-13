// Pointer input (slingshot aim/launch), the launch-bay restriction, and the
// launch primitive shared with replay/solve.
import { MAXPULL, MINSPD, MAXSPD, NOFIRE_HALF, LAUNCH_BONUS_MAX, LAUNCH_POWER_THRESH } from './constants.js';
import { angDiff, homeVel } from './util.js';
import { game, cv } from './state.js';
import { toWorld } from './camera.js';
import { snapshotPhase } from './levels.js';
import { updateHud, toast, updateTimeUI } from './hud.js';
import { sfxLaunch } from './audio.js';
import { createAssistTracker } from './assist.js';

// ---- launch restriction: no firing straight at the target ----
export function forbiddenDir() {
  return Math.atan2(game.target.y - game.home.y, game.target.x - game.home.x);
}
export function launchBlocked(ux, uy) {
  return Math.abs(angDiff(Math.atan2(uy, ux), forbiddenDir())) < NOFIRE_HALF;
}

// Fire the craft. `record` stores the launch (phase + velocity) for replay.
export function fireLaunch(ux, uy, speed, record = true) {
  const { home } = game;
  // Record the ENGINE velocity only; inheritance is re-derived from the phase
  // on replay/solve, so it must not be baked into the recording.
  if (record) game.recording.push({ phase: snapshotPhase(), vx: ux * speed, vy: uy * speed });
  // Launch carries the home planet's current orbital velocity (inheritance),
  // and starts at home's SURFACE in the aim direction so it isn't inside the well.
  const hv = homeVel(home.dist, home.ang, home.w);
  const off = home.r + 6;
  game.ship = { x: home.x + ux * off, y: home.y + uy * off, vx: ux * speed + hv.vx, vy: uy * speed + hv.vy, alive: true };
  game.state = 'flying';
  game.shots++;
  game.trail = [[game.ship.x, game.ship.y]];
  // finesse bonus: full at zero power, fading to nothing at the power threshold
  const power = Math.max(0, Math.min(1, (speed - MINSPD) / (MAXSPD - MINSPD)));
  game.launchBonus = Math.round(LAUNCH_BONUS_MAX * Math.max(0, 1 - power / LAUNCH_POWER_THRESH));
  game.assistTr = createAssistTracker(); game.score = game.launchBonus;   // fresh per-launch scoring

  game.simTime = 0; game.orbitsCount = 0; game.loopAccum = 0;
  game.lastAngleToSun = Math.atan2(home.y - game.sun.y, home.x - game.sun.x);
  // releasing a launch while paused auto-plays at 1x (a chosen 2x/4x is kept)
  if (record && game.timeScale === 0) { game.timeScale = 1; updateTimeUI(); }
  sfxLaunch();
  updateHud();
}

function evtWorld(e) {
  const r = cv.getBoundingClientRect();
  const cx = (e.touches ? e.touches[0].clientX : e.clientX) - r.left;
  const cy = (e.touches ? e.touches[0].clientY : e.clientY) - r.top;
  return toWorld(cx, cy);
}

function onDown(e) {
  if (game.state !== 'aim' || game.replaying) return;
  const [wx, wy] = evtWorld(e);
  game.pdown = true;
  game.drag = { x: wx, y: wy };
  document.getElementById('aim').classList.add('on');
  e.preventDefault();
}

function onMove(e) {
  if (!game.pdown) return;
  const [wx, wy] = evtWorld(e);
  game.drag = { x: wx, y: wy };
  e.preventDefault();
}

function onUp(e) {
  if (!game.pdown) return;
  game.pdown = false;
  document.getElementById('aim').classList.remove('on');
  if (game.state !== 'aim' || !game.drag) return;
  // launch vector = from drag point toward ship (slingshot pull-back)
  const { home } = game;
  const dx = home.x - game.drag.x, dy = home.y - game.drag.y;
  const dist = Math.sqrt(dx * dx + dy * dy);
  if (dist < 6) { game.drag = null; return; }
  const pullPx = dist * game.scale;                       // world→screen
  const power = Math.min(pullPx, MAXPULL) / MAXPULL;      // 0..1
  const speed = MINSPD + power * (MAXSPD - MINSPD);
  const ux = dx / dist, uy = dy / dist;
  if (launchBlocked(ux, uy)) {
    // refuse a direct shot at the target — nudge the player to go around
    toast('NO DIRECT SHOT', 'lose');
    document.getElementById('aim').textContent = 'LAUNCH BAY BLOCKED — AIM AROUND THE TARGET';
    game.drag = null;
    return;
  }
  fireLaunch(ux, uy, speed, true);
  game.drag = null;
  e.preventDefault();
}

export function initInput() {
  cv.addEventListener('mousedown', onDown);
  window.addEventListener('mousemove', onMove);
  window.addEventListener('mouseup', onUp);
  cv.addEventListener('touchstart', onDown, { passive: false });
  window.addEventListener('touchmove', onMove, { passive: false });
  window.addEventListener('touchend', onUp);
}
