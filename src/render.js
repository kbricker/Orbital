// All canvas drawing + the main animation loop and the parallax starfield.
import { DT, MAXPULL, MINSPD, MAXSPD, NOFIRE_HALF, PRED_STEPS, FAN_RAYS, FAN_HALF, FAN_STEPS, GRAV_A0, D2R } from './constants.js';
import { game, ctx } from './state.js';
import { homeVel } from './util.js';
import { toScreen, updateCamera } from './camera.js';
import { step, tickOrbits, predict } from './physics.js';
import { launchBlocked, forbiddenDir } from './input.js';

export function buildStars() {
  // Stars live in SCREEN space and cover the whole viewport; each has a small
  // parallax `depth` so it drifts subtly with the camera. This fills the full
  // playable view at any zoom (the old version tiled into a small square).
  game.stars = [];
  const n = 260;
  for (let i = 0; i < n; i++) {
    game.stars.push({
      x: Math.random() * game.W, y: Math.random() * game.H,
      r: Math.random() * 1.5 + .3, tw: Math.random() * Math.PI * 2, s: Math.random() * .04 + .01,
      depth: Math.random() * .07 + .015,
    });
  }
}

function drawOrbits() {
  // faint rings showing each orbital distance around the sun
  const { sun, level, target } = game;
  const [cx, cy] = toScreen(sun.x, sun.y);
  const rings = new Set();
  for (const b of level.bodies) rings.add(b.dist);
  rings.add(target.dist);
  ctx.save();
  for (const d of rings) {
    ctx.beginPath(); ctx.arc(cx, cy, d * game.scale, 0, 7);
    ctx.strokeStyle = 'rgba(255,255,255,.07)'; ctx.lineWidth = 1; ctx.stroke();
  }
  ctx.restore();
}

function drawSun() {
  const { sun } = game;
  const [sx, sy] = toScreen(sun.x, sun.y); const r = sun.r * game.scale;
  const t = performance.now() / 1000;
  ctx.save();
  // corona glow
  const glow = ctx.createRadialGradient(sx, sy, r * .4, sx, sy, r * 3.4);
  glow.addColorStop(0, 'rgba(255,200,90,.32)');
  glow.addColorStop(.5, 'rgba(255,120,40,.10)');
  glow.addColorStop(1, 'rgba(255,120,40,0)');
  ctx.beginPath(); ctx.arc(sx, sy, r * 3.4, 0, 7); ctx.fillStyle = glow; ctx.fill();
  // body
  const g = ctx.createRadialGradient(sx - r * .2, sy - r * .2, r * .15, sx, sy, r);
  g.addColorStop(0, '#fff6c9'); g.addColorStop(.45, '#ffce4d'); g.addColorStop(.8, '#ff8a2a'); g.addColorStop(1, '#d8531a');
  ctx.beginPath(); ctx.arc(sx, sy, r * (1 + .02 * Math.sin(t * 3)), 0, 7); ctx.fillStyle = g; ctx.fill();
  // label
  ctx.fillStyle = 'rgba(40,20,0,.7)'; ctx.font = `700 ${Math.max(10, 12 * game.scale)}px 'Space Mono'`; ctx.textAlign = 'center';
  ctx.fillText('g ' + sun.m.toFixed(1), sx, sy + 4);
  ctx.restore();
}

function drawPlanet(p) {
  if (p.isSun || p.home) return; // sun + home drawn separately (home by drawHome)
  const [sx, sy] = toScreen(p.x, p.y); const r = p.r * game.scale;
  ctx.save();
  // honest gravity-field rings: the characteristic pull radius Rc = sqrt(GM/A0)
  // is where this body's acceleration crosses A0 — driven by MASS, not draw size,
  // so a heavier world visibly commands more space. Inner rings brighter.
  const Rc = Math.sqrt(p.gm / GRAV_A0) * game.scale;
  for (let i = 3; i >= 1; i--) {
    ctx.beginPath(); ctx.arc(sx, sy, Rc * (i / 3), 0, 7);
    ctx.strokeStyle = `rgba(0,240,200,${0.05 * (4 - i)})`; ctx.lineWidth = 1; ctx.stroke();
  }
  const g = ctx.createRadialGradient(sx - r * .3, sy - r * .3, r * .1, sx, sy, r);
  const hue = 200 - p.m * 30;
  g.addColorStop(0, `hsl(${hue},70%,62%)`);
  g.addColorStop(.6, `hsl(${hue + 10},65%,38%)`);
  g.addColorStop(1, `hsl(${hue + 20},70%,16%)`);
  ctx.beginPath(); ctx.arc(sx, sy, r, 0, 7); ctx.fillStyle = g; ctx.fill();
  ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(255,255,255,.25)'; ctx.stroke();
  // mass label
  ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.font = `${Math.max(10, 11 * game.scale)}px 'Space Mono'`; ctx.textAlign = 'center';
  ctx.fillText('g ' + p.m.toFixed(1), sx, sy + 4);
  ctx.restore();
}

function drawTarget() {
  const { target } = game;
  const [sx, sy] = toScreen(target.x, target.y); const r = target.r * game.scale;
  const t = performance.now() / 600;
  ctx.save();
  ctx.beginPath(); ctx.arc(sx, sy, r, 0, 7);
  ctx.fillStyle = 'rgba(0,240,200,.10)'; ctx.fill();
  ctx.lineWidth = 2; ctx.setLineDash([8, 8]); ctx.lineDashOffset = -t * 20;
  ctx.strokeStyle = 'rgba(0,240,200,.8)'; ctx.stroke();
  ctx.setLineDash([]);
  // crosshair
  ctx.beginPath(); ctx.arc(sx, sy, r * (.4 + .1 * Math.sin(t * 2)), 0, 7);
  ctx.strokeStyle = 'rgba(0,240,200,.5)'; ctx.lineWidth = 1; ctx.stroke();
  ctx.moveTo(sx - r * .6, sy); ctx.lineTo(sx + r * .6, sy); ctx.moveTo(sx, sy - r * .6); ctx.lineTo(sx, sy + r * .6);
  ctx.strokeStyle = 'rgba(0,240,200,.4)'; ctx.stroke();
  ctx.restore();
}

function drawHome() {
  const { home } = game;
  const [sx, sy] = toScreen(home.x, home.y); const r = home.r * game.scale;
  // launch-bay guide: a red forbidden wedge pointing at the target, green elsewhere
  const fd = forbiddenDir();
  const guideR = r + 34;
  ctx.save();
  // permitted arc (green ring) all the way around
  ctx.beginPath(); ctx.arc(sx, sy, guideR, 0, 7);
  ctx.strokeStyle = 'rgba(0,240,200,.35)'; ctx.lineWidth = 3; ctx.stroke();
  // forbidden wedge
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.arc(sx, sy, guideR, fd - NOFIRE_HALF, fd + NOFIRE_HALF);
  ctx.closePath();
  ctx.fillStyle = 'rgba(255,61,110,.16)'; ctx.fill();
  ctx.beginPath(); ctx.arc(sx, sy, guideR, fd - NOFIRE_HALF, fd + NOFIRE_HALF);
  ctx.strokeStyle = 'rgba(255,61,110,.7)'; ctx.lineWidth = 3; ctx.stroke();
  // little "blocked" ticks at wedge edges
  for (const s of [-1, 1]) {
    const a = fd + s * NOFIRE_HALF;
    ctx.beginPath(); ctx.moveTo(sx + Math.cos(a) * r, sy + Math.sin(a) * r);
    ctx.lineTo(sx + Math.cos(a) * guideR, sy + Math.sin(a) * guideR);
    ctx.strokeStyle = 'rgba(255,61,110,.5)'; ctx.lineWidth = 1.5; ctx.stroke();
  }
  ctx.restore();
  // planet body
  const g = ctx.createRadialGradient(sx - r * .3, sy - r * .3, r * .1, sx, sy, r);
  g.addColorStop(0, '#ffd97a'); g.addColorStop(.7, '#c98b2a'); g.addColorStop(1, '#5e3b0e');
  ctx.beginPath(); ctx.arc(sx, sy, r, 0, 7); ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = 'rgba(255,204,77,.7)'; ctx.lineWidth = 2; ctx.stroke();
  // home label
  ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.font = `${Math.max(9, 10)}px 'Space Mono'`; ctx.textAlign = 'center';
  ctx.fillText('HOME', sx, sy + r + 16);
}

function drawShip() {
  if (!game.ship) return;
  const { ship, home, drag } = game;
  const [sx, sy] = toScreen(ship.x, ship.y);
  const ang = game.state === 'flying' ? Math.atan2(ship.vy, ship.vx) : (drag ? Math.atan2(home.y - drag.y, home.x - drag.x) : 0);
  ctx.save();
  // glow halo so it never disappears at low zoom
  ctx.beginPath(); ctx.arc(sx, sy, 9, 0, 7);
  ctx.fillStyle = 'rgba(0,240,200,.18)'; ctx.fill();
  ctx.translate(sx, sy); ctx.rotate(ang);
  const s = 10;
  ctx.beginPath(); ctx.moveTo(s, 0); ctx.lineTo(-s * .7, s * .6); ctx.lineTo(-s * .4, 0); ctx.lineTo(-s * .7, -s * .6); ctx.closePath();
  ctx.fillStyle = '#fff'; ctx.shadowColor = '#00f0c8'; ctx.shadowBlur = 14; ctx.fill();
  ctx.fillStyle = '#ff3d6e';
  ctx.beginPath(); ctx.arc(s * .1, 0, s * .2, 0, 7); ctx.fill();
  ctx.restore();
}

function drawTrail() {
  const { trail } = game;
  if (trail.length < 2) return;
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i < trail.length; i++) { const [sx, sy] = toScreen(trail[i][0], trail[i][1]); i ? ctx.lineTo(sx, sy) : ctx.moveTo(sx, sy); }
  ctx.strokeStyle = 'rgba(0,240,200,.5)'; ctx.lineWidth = 2; ctx.shadowColor = 'rgba(0,240,200,.5)'; ctx.shadowBlur = 6; ctx.stroke();
  ctx.restore();
}

// A short velocity arrow from a body in its orbital-motion direction. Makes
// "pass BEHIND it" aim-able: you can see which way each world is heading.
function drawVel(bx, by, vvx, vvy, color) {
  const sp = Math.hypot(vvx, vvy); if (sp < 1) return;
  const ux = vvx / sp, uy = vvy / sp;
  const L = Math.min(Math.max(sp * 0.7, 30), 240) * game.scale;
  const [x0, y0] = toScreen(bx, by);
  const x1 = x0 + ux * L, y1 = y0 + uy * L;
  const a = Math.atan2(uy, ux), ah = 7;
  ctx.save();
  ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x1, y1);
  ctx.lineTo(x1 - ah * Math.cos(a - 0.4), y1 - ah * Math.sin(a - 0.4));
  ctx.lineTo(x1 - ah * Math.cos(a + 0.4), y1 - ah * Math.sin(a + 0.4));
  ctx.closePath(); ctx.fill();
  ctx.restore();
}

function drawVelArrows() {
  for (const b of game.bodies) {
    if (!b.w) continue;
    const v = homeVel(b.dist, b.ang, b.w);
    drawVel(b.x, b.y, v.vx, v.vy, b.home ? 'rgba(255,204,77,.5)' : 'rgba(0,240,200,.55)');
  }
  const t = game.target;
  if (t.w) { const v = homeVel(t.dist, t.ang, t.w); drawVel(t.x, t.y, v.vx, v.vy, 'rgba(255,204,77,.7)'); }
}

// Trajectory fan: faint predicted paths for a spread of launch angles around the
// current aim, so the whole local neighborhood + the gradient is visible at once
// ("rotate this way → the family sweeps toward the target"). Cheaper than the main
// ray (shorter look-ahead, no assist engine), colored warm as it nears the target.
function drawFan(ux, uy, speed) {
  const base = Math.atan2(uy, ux), half = FAN_HALF * D2R;
  for (let k = 0; k < FAN_RAYS; k++) {
    const frac = FAN_RAYS === 1 ? 0 : (k / (FAN_RAYS - 1)) * 2 - 1;   // -1..1
    if (Math.abs(frac) < 1e-6) continue;                             // center = the main ray
    const a = base + frac * half, rux = Math.cos(a), ruy = Math.sin(a);
    if (launchBlocked(rux, ruy)) continue;
    const pred = predict(rux * speed, ruy * speed, FAN_STEPS, false);
    const prox = Math.max(0, 1 - pred.closest.d / 1200);             // 0 far … 1 near
    const col = pred.hit === 'target' ? 'rgba(255,204,77,.55)'
      : `rgba(${Math.round(120 + 135 * prox)},${Math.round(180 + 60 * prox)},${Math.round(200 - 120 * prox)},${(0.10 + 0.25 * prox).toFixed(3)})`;
    ctx.save();
    ctx.beginPath();
    for (let i = 0; i < pred.pts.length; i++) { const [sx, sy] = toScreen(pred.pts[i][0], pred.pts[i][1]); i ? ctx.lineTo(sx, sy) : ctx.moveTo(sx, sy); }
    ctx.strokeStyle = col; ctx.lineWidth = 1.25; ctx.stroke();
    ctx.restore();
  }
}

function drawAim() {
  if (game.state !== 'aim' || !game.drag) return;
  const { home, drag, target } = game;
  const dx = home.x - drag.x, dy = home.y - drag.y; const dist = Math.sqrt(dx * dx + dy * dy);
  if (dist < 6) return;
  const pullPx = dist * game.scale;
  const power = Math.min(pullPx, MAXPULL) / MAXPULL; const speed = MINSPD + power * (MAXSPD - MINSPD);
  const ux = dx / dist, uy = dy / dist;
  const blocked = launchBlocked(ux, uy);

  // the neighborhood fan sits behind everything (skip while blocked — nothing legal there)
  if (!blocked) drawFan(ux, uy, speed);

  const pred = predict(ux * speed, uy * speed, PRED_STEPS, true);
  // dotted predicted main path
  ctx.save();
  for (let i = 0; i < pred.pts.length; i++) {
    const [sx, sy] = toScreen(pred.pts[i][0], pred.pts[i][1]);
    const a = 0.75 * (1 - i / pred.pts.length);
    ctx.beginPath(); ctx.arc(sx, sy, Math.max(1.2, 2.2), 0, 7);
    ctx.fillStyle = blocked ? `rgba(255,61,110,${a})`
      : pred.hit === 'target' ? `rgba(255,204,77,${a + .25})` : `rgba(255,255,255,${a})`;
    ctx.fill();
  }
  // pull-back line
  const [hx, hy] = toScreen(home.x, home.y); const [dxs, dys] = toScreen(drag.x, drag.y);
  ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(dxs, dys);
  ctx.strokeStyle = blocked ? 'rgba(255,61,110,.9)' : 'rgba(255,61,110,.6)';
  ctx.lineWidth = 2; ctx.setLineDash([4, 4]); ctx.stroke(); ctx.setLineDash([]);
  ctx.restore();

  if (!blocked) {
    // lead-the-target ghost: where the target WILL be at closest approach, plus a
    // connector from the path's nearest point — aim so the two collapse together.
    const [lx, ly] = toScreen(pred.lead.x, pred.lead.y);
    const [cx, cy] = toScreen(pred.closest.x, pred.closest.y);
    ctx.save();
    ctx.beginPath(); ctx.arc(lx, ly, target.r * game.scale, 0, 7);
    ctx.strokeStyle = 'rgba(255,204,77,.5)'; ctx.lineWidth = 1.5; ctx.setLineDash([5, 5]); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(lx, ly);
    ctx.strokeStyle = 'rgba(255,204,77,.22)'; ctx.setLineDash([3, 4]); ctx.stroke(); ctx.setLineDash([]);
    // closest-approach marker on the path
    ctx.beginPath(); ctx.arc(cx, cy, 5, 0, 7);
    ctx.strokeStyle = 'rgba(0,240,200,.9)'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.restore();

    // predicted flyby Δv markers (green = speed gained, red = bled off)
    ctx.save();
    ctx.font = "700 11px 'Space Mono'"; ctx.textAlign = 'center';
    for (const as of pred.assists) {
      const [ax, ay] = toScreen(as.x, as.y);
      const gain = as.dv >= 0;
      ctx.fillStyle = gain ? 'rgba(0,240,200,.95)' : 'rgba(255,61,110,.95)';
      ctx.beginPath(); ctx.arc(ax, ay, 3, 0, 7); ctx.fill();
      ctx.fillText(`${gain ? '+' : ''}${as.dv.toFixed(0)} Δv`, ax, ay - 8);
    }
    ctx.restore();
  }

  // readout: angle, power, and the warmer/colder closest-approach convergence cue
  const deg = (Math.atan2(-uy, ux) * 180 / Math.PI + 360) % 360;
  const el = document.getElementById('aim');
  if (blocked) {
    el.textContent = 'BLOCKED — cannot fire toward the target';
    el.style.color = '';
  } else {
    const onTarget = pred.hit === 'target' || pred.closest.d < target.r;
    const cd = isFinite(pred.closest.d) ? pred.closest.d.toFixed(0) + 'u' : '—';
    el.textContent = `ANGLE ${deg.toFixed(0)}°  ·  POWER ${(power * 100).toFixed(0)}%  ·  ${onTarget ? 'ON TARGET ✓' : 'CLOSEST ' + cd}`;
    el.style.color = onTarget ? 'var(--gold)' : (pred.closest.d < target.r * 4 ? '#9fe8d6' : '');
  }
}

export function loop() {
  // Advance the living system at the player's chosen time scale, applied as
  // integer frame-stepping: run the fixed-DT step `timeScale` times per frame
  // (0 = paused). 2x is exactly two 1x frames, so the sim stays deterministic
  // and the solver/replay math is unaffected.
  for (let i = 0; i < game.timeScale; i++) {
    if (game.state === 'flying') step();
    else if (game.state === 'aim') tickOrbits(DT);
  }
  // pre-launch, the craft rides the (now possibly moving) home pad
  if (game.state === 'aim' && game.ship) { game.ship.x = game.home.x; game.ship.y = game.home.y; }

  ctx.clearRect(0, 0, game.W, game.H);
  updateCamera();

  // starfield: full-viewport, each star drifts by camera offset × its depth
  const t = performance.now() / 1000;
  for (const s of game.stars) {
    const sx = ((s.x + game.ox * s.depth) % game.W + game.W) % game.W;
    const sy = ((s.y + game.oy * s.depth) % game.H + game.H) % game.H;
    const a = .25 + .5 * Math.abs(Math.sin(t * s.s * 30 + s.tw));
    ctx.beginPath(); ctx.arc(sx, sy, s.r, 0, 7); ctx.fillStyle = `rgba(255,255,255,${a})`; ctx.fill();
  }

  drawOrbits();
  drawTarget();
  drawSun();
  for (const p of game.planets) drawPlanet(p);
  drawHome();
  drawVelArrows();
  drawTrail();
  drawAim();
  drawShip();

  requestAnimationFrame(loop);
}
