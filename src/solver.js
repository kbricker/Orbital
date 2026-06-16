// Determinism + the "cheat": snapshot/restore lives in levels.js; the headless
// launch simulator + brute-force sweep live in the pure core (sim.js). This file
// adapts live game state to that core and drives replay/solve playback.
import { game } from './state.js';
import { resetShip, snapshotPhase, restorePhase } from './levels.js';
import { fireLaunch } from './input.js';
import { disableButtons, toast, updateTimeUI } from './hud.js';
import { sweep } from './sim.js';

// The live system as PURE sim inputs: game.bodies/target/sun already carry
// dist/ang/w/r/gm/home, so the core can read them directly (phase supplies angles).
function liveSim() {
  return { sun: game.sun, bodies: game.bodies, target: game.target };
}

// Find a winning launch from the current phase via the shared grid sweep
// (skips the blocked cone). Returns the first winner, or null.
export function solveFromCurrentPhase() {
  const phase = snapshotPhase();
  const { winners } = sweep(liveSim(), phase, { firstOnly: true });
  return winners.length ? { phase, vx: winners[0].vx, vy: winners[0].vy } : null;
}

// ---- live replay / solve playback ----
export function playLaunch(rec) {
  if (!rec) return;
  resetShip();
  restorePhase(rec.phase);
  game.replaying = true;
  if (game.timeScale === 0) { game.timeScale = 1; updateTimeUI(); }  // playback must animate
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
