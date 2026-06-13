// Gravity-assist detection + Δv×chain scoring — the shared engine behind both
// live scoring and (later, #489) the predicted-Δv planning UI.
//
// A gravity assist here is a close pass of a non-home gravity body during which
// the craft nets a SPEED GAIN in the sun frame — the slingshot. We watch each
// body's "near" zone (radius = body.r × NEAR_K, matching the flyby cue); on the
// rising edge we stash the entry speed, on the falling edge exitSpeed − entrySpeed
// is the Δv that body handed the craft. Only net gains above MIN_DV count.
//
// Scoring rewards CHAINS: each successive assist's Δv is multiplied by an
// escalating factor (×1, ×1.5, ×2.1, ×2.8 …), so a lucky single fling scores low
// while a chained multi-planet tour scores high.

export const NEAR_K = 4;     // near-zone radius = body.r × NEAR_K (matches flyby cue)
const MIN_DV = 8;            // min net speed gain (units/s) to count as an assist

// Scoring weights (count-weighted "soft" model, decided w/ Kyle 2026-06-13):
// each assist is worth a flat BASE plus a Δv quality bonus, all scaled by an
// escalating chain multiplier — so more assists generally wins, with Δv as the
// in-tier quality differentiator and chaining giving the boost.
const ASSIST_BASE = 100;     // flat points for making an assist
const ASSIST_Q = 0.5;        // quality weight on stolen Δv

export function createAssistTracker() {
  // events = scoring assists (net gains only). all = every closed encounter with
  // SIGNED Δv (gains and bleeds), used by the predicted-path UI markers (#489).
  // armed[i] arms a body only once the craft has been OUTSIDE its near-zone — so
  // the launch (which starts inside HOME's zone) isn't mistaken for an assist;
  // home then scores like any planet on a genuine RE-approach. open[i] marks an
  // armed encounter in progress (vIn captured, awaiting the exit edge).
  return { near: [], armed: [], open: [], vIn: [], events: [], all: [] };
}

const SHOW_DV = 5;          // min |Δv| to surface a flyby marker on the predicted path

// Feed one live sample. `bodies` MUST be the same array (stable order) each call —
// the index identifies a body across frames. Returns what happened this frame:
//   { entered: true if the craft just entered any assist's near-zone (approach cue),
//     closed:  the assist event that just completed this frame, or null }
export function feedAssist(tr, ship, bodies) {
  const spd = Math.hypot(ship.vx, ship.vy);
  let entered = false, closed = null;
  for (let i = 0; i < bodies.length; i++) {
    const p = bodies[i];
    if (p.isSun) { tr.near[i] = false; continue; }                       // sun never scores (stationary)
    const dx = p.x - ship.x, dy = p.y - ship.y;
    const rr = p.r * NEAR_K;
    const near = (dx * dx + dy * dy) < rr * rr;
    if (!near) tr.armed[i] = true;                                       // seen outside → real entries now count
    if (near && !tr.near[i] && tr.armed[i]) {                           // armed rising edge → open encounter
      tr.vIn[i] = spd; tr.open[i] = true; entered = true;
    } else if (!near && tr.near[i] && tr.open[i]) {                     // exit edge of an open encounter
      tr.open[i] = false;
      const dv = spd - tr.vIn[i];
      const rec = { i, label: 'g' + p.m.toFixed(1), dv, x: ship.x, y: ship.y };
      if (Math.abs(dv) >= SHOW_DV) tr.all.push(rec);                     // signed → UI markers
      if (dv >= MIN_DV) { closed = rec; tr.events.push(rec); }           // gain → score
    }
    tr.near[i] = near;
  }
  return { entered, closed };
}

// Close any still-open encounter (e.g. an assist that flung the craft straight
// into the target ring) using the final speed, so a last-second kick still counts.
export function finalizeAssist(tr, ship, bodies) {
  const spd = Math.hypot(ship.vx, ship.vy);
  for (let i = 0; i < bodies.length; i++) {
    if (!tr.open[i]) continue;                                          // only close armed-and-open encounters
    tr.open[i] = false;
    const dv = spd - tr.vIn[i];
    const rec = { i, label: 'g' + bodies[i].m.toFixed(1), dv, x: ship.x, y: ship.y };
    if (Math.abs(dv) >= SHOW_DV) tr.all.push(rec);
    if (dv >= MIN_DV) tr.events.push(rec);
  }
}

// Count-weighted score: each assist = (BASE + Δv·q) × chainMult, where chainMult
// escalates ×1, ×1.5, ×2.1, ×2.8, ×3.6 … (step grows by 0.1) — the boost progression.
// More assists generally wins (base + escalating mult); Δv is the quality term.
// Returns the integer total and the per-assist breakdown.
export function scoreEvents(events) {
  let mult = 1, step = 0.5, total = 0;
  const parts = [];
  for (const ev of events) {
    const pts = (ASSIST_BASE + ev.dv * ASSIST_Q) * mult;
    parts.push({ label: ev.label, dv: ev.dv, mult, pts });
    total += pts;
    mult += step; step += 0.1;
  }
  return { total: Math.round(total), parts };
}

// Medal tier 0–3 from a level's [bronze, silver, gold] score thresholds.
export function medalFor(score, level) {
  const th = (level && level.medals) || [40, 90, 150];
  if (score >= th[2]) return 3;
  if (score >= th[1]) return 2;
  if (score >= th[0]) return 1;
  return 0;
}
