// Pure math helpers, no game state.
import { CX, CY, D2R } from './constants.js';

// Place a point on a circular orbit of radius `dist` at `angDeg` around the sun.
export function orbit(dist, angDeg) {
  return { x: CX + Math.cos(angDeg * D2R) * dist, y: CY + Math.sin(angDeg * D2R) * dist };
}

// Smallest signed difference between two angles (radians), wrapped to (-π, π].
export function angDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return d;
}
