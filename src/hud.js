// DOM HUD: telemetry readout, toast banner, and button enable/disable.
import { game } from './state.js';

export function updateHud() {
  document.getElementById('shots').textContent = game.shots;
  document.getElementById('best').textContent = game.best[game.lvlIdx] != null ? game.best[game.lvlIdx] : '—';
  const sp = document.getElementById('speed');
  if (sp) { const v = game.ship ? Math.hypot(game.ship.vx, game.ship.vy) : 0; sp.textContent = v.toFixed(0); }
  const lp = document.getElementById('loops');
  if (lp) lp.textContent = game.orbitsCount;
}

export function toast(txt, cls) {
  const t = document.getElementById('toast');
  t.textContent = txt;
  t.className = '';
  void t.offsetWidth;           // restart the CSS animation
  t.classList.add('show');
  t.classList.add(cls);
}

// Reflect the current time scale: highlight the active button, update the caption.
export function updateTimeUI() {
  const ts = game.timeScale;
  document.querySelectorAll('#timeBtns .tbtn').forEach(b => {
    b.classList.toggle('active', Number(b.dataset.scale) === ts);
  });
  const hint = document.getElementById('timeHint');
  if (hint) {
    if (ts === 0) { hint.textContent = 'PAUSED · PLAN & AIM'; hint.classList.add('paused'); }
    else { hint.textContent = `RUNNING · ${ts}×`; hint.classList.remove('paused'); }
  }
}

export function disableButtons() {
  document.querySelectorAll('#bar .btn').forEach(b => b.disabled = true);
}

export function enableButtons() {
  document.querySelectorAll('#bar .btn').forEach(b => b.disabled = false);
  document.getElementById('replayBadge').classList.remove('on');
}
