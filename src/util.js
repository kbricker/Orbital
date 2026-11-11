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

// Orbital velocity of a body on a circular orbit (units/sec), as a vector.
// Derivative of orbit(dist, ang) w.r.t. time with dang/dt = w (deg/sec):
//   v = dist · (w·D2R) · (−sin θ, cos θ),  θ = ang·D2R.
// Used to give a launch the home planet's motion (velocity inheritance), and
// must be applied identically in the live, predicted, and solved sims.
export function homeVel(dist, angDeg, w) {
  const wr = (w || 0) * D2R;          // angular speed in rad/sec
  const th = angDeg * D2R;
  return { vx: -dist * wr * Math.sin(th), vy: dist * wr * Math.cos(th) };
}

// Squared distance between two points. Cheaper than the true distance, and
// enough when distances are only compared with each other.
export function dist2(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}
