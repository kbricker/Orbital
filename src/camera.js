// Camera: maps world space → screen each frame, framing the whole system and
// zooming out to follow the ship when it flies beyond the outermost orbit.
import { game } from './state.js';

function setCameraFrame() {
  // Default frame: fit the system's outermost orbit comfortably.
  const pad = 1.35;
  const span = (game.sysRadius * 2) * pad;
  const fitScale = Math.min(game.W / span, game.H / span);
  // When the ship flies far out, zoom out further to keep it on screen.
  let cx = game.sun.x, cy = game.sun.y, want = fitScale;
  if (game.state === 'flying' && game.ship) {
    const dxs = game.ship.x - game.sun.x, dys = game.ship.y - game.sun.y;
    const shipDist = Math.sqrt(dxs * dxs + dys * dys);
    if (shipDist > game.sysRadius) {
      const span2 = shipDist * 2.2;
      want = Math.min(fitScale, Math.min(game.W / span2, game.H / span2));
      cx = (game.sun.x + game.ship.x) / 2;
      cy = (game.sun.y + game.ship.y) / 2;
    }
  }
  game.camTargetScale = want;
  game.camCX = cx;
  game.camCY = cy;
}

export function updateCamera() {
  setCameraFrame();
  // ease toward the target each frame (exponential smoothing) so it glides
  game.scale += (game.camTargetScale - game.scale) * 0.08;
  game.camX += (game.camCX - game.camX) * 0.08;
  game.camY += (game.camCY - game.camY) * 0.08;
  game.ox = game.W / 2 - game.camX * game.scale;
  game.oy = game.H / 2 - game.camY * game.scale;
}

export function toScreen(x, y) { return [game.ox + x * game.scale, game.oy + y * game.scale]; }
export function toWorld(sx, sy) { return [(sx - game.ox) / game.scale, (sy - game.oy) / game.scale]; }
