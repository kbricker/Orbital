// Entry point: import styles, wire UI, and start the loop.
import './style.css';
import { game, resize } from './state.js';
import { loadLevel, resetShip } from './levels.js';
import { buildStars, loop } from './render.js';
import { initInput } from './input.js';
import { predict } from './physics.js';
import { doReplay, doSolve } from './solver.js';
import { exportRun, importRun, advance } from './runlog.js';
import { updateTimeUI, toast } from './hud.js';
import { initAudio, setMuted, isMuted } from './audio.js';

window.addEventListener('resize', () => { resize(); buildStars(); });

// ---- time control ----
let lastRunScale = 1;                 // what Space resumes to after a pause
function setTimeScale(n) {
  game.timeScale = n;
  if (n > 0) lastRunScale = n;
  updateTimeUI();
}
document.querySelectorAll('#timeBtns .tbtn').forEach(b =>
  b.onclick = () => setTimeScale(Number(b.dataset.scale)));
window.addEventListener('keydown', (e) => {
  if (e.code === 'Space') { e.preventDefault(); setTimeScale(game.timeScale === 0 ? lastRunScale : 0); }
  else if (e.key === '1') setTimeScale(1);
  else if (e.key === '2') setTimeScale(2);
  else if (e.key === '4') setTimeScale(4);
  else if (e.key === 'm' || e.key === 'M') toggleMute();
  else if (import.meta.env.DEV && e.key === '`') { e.preventDefault(); copyRun(); }   // dev: capture run
});

// DEV: copy the current run (board + epoch + launches) to clipboard + console.
function copyRun() {
  const json = exportRun();
  console.log('[orbital] RUN:\n' + json);
  if (navigator.clipboard) navigator.clipboard.writeText(json).catch(() => {});
  toast('RUN COPIED', 'win');
}

// ---- buttons ----
document.getElementById('startBtn').onclick = () => {
  document.getElementById('overlay').classList.add('hidden');
  initAudio();   // unlock audio on the first user gesture (autoplay policy)
};

// ---- mute toggle ----
function toggleMute() {
  setMuted(!isMuted());
  const b = document.getElementById('muteBtn');
  if (b) { b.textContent = isMuted() ? '🔇' : '🔊'; b.classList.toggle('muted', isMuted()); }
}
const muteBtn = document.getElementById('muteBtn');
if (muteBtn) muteBtn.onclick = toggleMute;
document.getElementById('resetBtn').onclick = () => { if (!game.replaying) resetShip(); };
document.getElementById('nextBtn').onclick = () => { if (!game.replaying) loadLevel(game.lvlIdx + 1); };
document.getElementById('prevBtn').onclick = () => { if (!game.replaying) loadLevel(game.lvlIdx - 1); };
const rb = document.getElementById('replayBtn'); if (rb) rb.onclick = doReplay;
const sb = document.getElementById('solveBtn'); if (sb) sb.onclick = doSolve;

// ---- boot ----
initInput();
resize();
buildStars();
loadLevel(0);
updateTimeUI();   // reflect the initial paused-at-t=0 state
loop();

// Dev-only introspection hook for the headless solvability harness.
// Stripped from production builds (import.meta.env.DEV is statically false there).
if (import.meta.env.DEV) {
  window.__game = game;
  window.__orbital = { loadLevel, resetShip, doSolve, doReplay, predict, exportRun, importRun, advance };
}
