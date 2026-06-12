// DOM HUD: telemetry readout, toast banner, and button enable/disable.
import { game } from './state.js';

export function updateHud() {
  document.getElementById('shots').textContent = game.shots;
  document.getElementById('best').textContent = game.best[game.lvlIdx] != null ? game.best[game.lvlIdx] : '—';
  const sp = document.getElementById('speed');
  if (sp) { const v = game.ship ? Math.hypot(game.ship.vx, game.ship.vy) : 0; sp.textContent = v.toFixed(0); }
  const lp = document.getElementById('loops');
  if (lp) lp.textContent = game.orbitsCount;
  const as = document.getElementById('assists');
  if (as) as.textContent = game.assistTr ? game.assistTr.events.length : 0;
  const sc = document.getElementById('score');
  if (sc) sc.textContent = game.score | 0;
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

// Gate level navigation: PREV unavailable on level 1, NEXT unavailable until the
// current level is solved (and on the last level). Greyed via .btn:disabled.
export function updateNavButtons() {
  const prev = document.getElementById('prevBtn');
  const next = document.getElementById('nextBtn');
  if (prev) prev.disabled = game.lvlIdx <= 0;
  if (next) next.disabled = !game.solved[game.lvlIdx] || game.lvlIdx >= game.levelCount - 1;
}

// Persistent end-of-round banner — stays until the player presses a control
// (cleared by resetShip via clearResult). Distinct from the transient #toast.
export function showResult(msg, sub, cls, scoreLine) {
  const r = document.getElementById('result');
  if (!r) return;
  document.getElementById('resultMsg').textContent = msg;
  const sc = document.getElementById('resultScore');
  if (sc) sc.textContent = scoreLine || '';
  document.getElementById('resultSub').textContent = sub || '';
  r.className = cls + ' on';
}
export function clearResult() {
  const r = document.getElementById('result');
  if (r) r.className = '';
}
