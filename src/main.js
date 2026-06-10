// Entry point: import styles, wire UI, and start the loop.
import './style.css';
import { game, resize } from './state.js';
import { loadLevel, resetShip } from './levels.js';
import { buildStars, loop } from './render.js';
import { initInput } from './input.js';
import { doReplay, doSolve } from './solver.js';

window.addEventListener('resize', () => { resize(); buildStars(); });

// ---- buttons ----
document.getElementById('startBtn').onclick = () => { document.getElementById('overlay').classList.add('hidden'); };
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
loop();
