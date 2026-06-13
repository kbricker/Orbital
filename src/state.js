// Shared mutable game state + canvas handles.
//
// ES-module bindings are read-only for importers, so instead of scattering
// `let` globals we keep ONE state object. Modules import `game` and read/write
// its fields; the object reference never changes, so every module sees live
// updates. `cv`/`ctx` are constant handles to the canvas and its 2D context.
import { CX, CY } from './constants.js';

export const cv = document.getElementById('c');
export const ctx = cv.getContext('2d');

export const game = {
  // canvas / viewport
  W: 0, H: 0, DPR: 1,

  // camera transform (animated) + its targets
  scale: 1, ox: 0, oy: 0,
  camTargetScale: 1, camCX: CX, camCY: CY,
  camX: CX, camY: CY,

  // resolved level / live system
  sysRadius: 1000,
  lvlIdx: 0,
  level: null,
  sun: null, bodies: null, planets: null, home: null, target: null,
  ship: null,

  // time control — a single rate knob applied as integer frame-stepping.
  // 0 = paused (planning), else 1/2/4 = run the fixed-DT step that many times
  // per frame. Never changes the substep size, so the sim stays deterministic.
  timeScale: 0,
  epoch: null,           // snapshot of the level's t=0 phase; RESET restores it

  // run state
  state: 'aim',          // aim | flying | win | dead
  drag: null,            // {x,y} pointer in world space, or null
  trail: [],
  simTime: 0,            // seconds of flight (drives orbital motion)
  lastAngleToSun: 0,     // for counting loops around the sun
  loopAccum: 0,
  shots: 0,
  orbitsCount: 0,
  best: {},              // lvlIdx -> min shots
  solved: {},            // lvlIdx -> true once won (gates the NEXT button)
  levelCount: 0,         // number of levels (set at load; gates NEXT on the last)

  // gravity-assist scoring (see assist.js)
  assistTr: null,        // per-flight assist tracker (createAssistTracker)
  score: 0,              // live running score of the current flight
  bestScore: {},         // lvlIdx -> max score achieved by the player
  launchBonus: 0,        // finesse bonus banked at launch (decays with power)

  // replay / solve
  recording: [],         // [{phase, vx, vy}] for the current attempt
  replaying: false,      // true while playing back a recorded/solved run
  savedSolve: {},        // lvlIdx -> {phase, vx, vy} of a known winning launch

  // input
  pdown: false,

  // parallax starfield
  stars: [],
};

export function resize() {
  game.DPR = Math.min(window.devicePixelRatio || 1, 2);
  game.W = window.innerWidth;
  game.H = window.innerHeight;
  cv.width = game.W * game.DPR;
  cv.height = game.H * game.DPR;
  cv.style.width = game.W + 'px';
  cv.style.height = game.H + 'px';
  ctx.setTransform(game.DPR, 0, 0, game.DPR, 0, 0);
}
