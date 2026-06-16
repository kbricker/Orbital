// Headless basin harness — the GATE for any physics or level change (#495).
//
// For every level it sweeps the canonical launch grid from the EPOCH (t=0) phase
// and reports the BASIN: how many legal launches win, not merely whether one does.
// It then asserts each level is solvable AND its basin meets a minimum width, so a
// level can't regress into a needle-thread. Pure Node, zero deps — imports the same
// sim core (src/sim.js) the live SOLVE button uses, so a win here is a win in-game.
//
//   npm run check        # exits non-zero if any level fails the gate
import { LEVELS, resolveSim, epochPhase, sweep } from '../src/sim.js';

// The basin gate (#495): each level must clear a NO-NEEDLE floor on two axes —
//   MIN_BASIN  total winning launches (of ~2600 legal grid cells): rules out a
//              level whose win region is a sprinkle of isolated pixels.
//   MIN_RUN    largest CONTIGUOUS arc of winning launch angles (degrees, with
//              358°→0° wrap): the "comfortable wedge" — a smooth aim window the
//              player can feel, not scattered specks.
// These are a regression floor, not a uniformity target: levels legitimately
// differ in basin size by difficulty curve (the far/crowded chain levels are
// energy-limited and sit near the floor; SUNDIVER's inward dive is far wider).
const MIN_BASIN = 25;
const MIN_RUN = 20;

// Wedge shape from the set of winning launch ANGLES (deg, even, 0..358): how wide
// the winning arc is and its largest contiguous run (treating 358°→0° as adjacent).
function wedge(degs) {
  if (!degs.length) return { angles: 0, span: 0, maxRun: 0 };
  const slot = new Array(180).fill(false);
  for (const d of degs) slot[(d % 360) / 2] = true;
  let best = 0, cur = 0;
  for (let i = 0; i < 360; i++) {            // two laps so a wrap-around run joins up
    if (slot[i % 180]) { cur++; if (cur > best) best = cur; } else cur = 0;
  }
  best = Math.min(best, 180);
  const sorted = [...degs].sort((a, b) => a - b);
  return { angles: degs.length, span: sorted[sorted.length - 1] - sorted[0], maxRun: best * 2 };
}

const pad = (s, n) => String(s).padStart(n);
let failed = 0;

console.log(`\nORBITAL basin harness — gate: wins ≥ ${MIN_BASIN} AND wedge ≥ ${MIN_RUN}° per level\n`);
console.log('  #  level          wins / legal   basin%   angles  span°  maxRun°   verdict');
console.log('  ' + '─'.repeat(74));

for (let i = 0; i < LEVELS.length; i++) {
  const L = LEVELS[i];
  const sim = resolveSim(L);
  const phase = epochPhase(sim);
  const { winners, tested } = sweep(sim, phase);
  const w = wedge([...new Set(winners.map(x => x.deg))]);
  const pct = (100 * winners.length / tested).toFixed(1);
  const solvable = winners.length > 0;
  const ok = solvable && winners.length >= MIN_BASIN && w.maxRun >= MIN_RUN;
  if (!ok) failed++;
  const verdict = !solvable ? 'UNSOLVABLE'
    : ok ? 'PASS'
    : winners.length < MIN_BASIN ? `THIN (<${MIN_BASIN})` : `NARROW (<${MIN_RUN}°)`;
  console.log(`  ${i + 1}  ${L.name.padEnd(12)} ${pad(winners.length, 5)} /${pad(tested, 5)}   ${pad(pct, 5)}   ${pad(w.angles, 5)}  ${pad(w.span, 5)}  ${pad(w.maxRun, 6)}   ${verdict}`);
}

console.log('  ' + '─'.repeat(74));
if (failed) {
  console.error(`\n✗ ${failed} level(s) failed the basin gate (wins ≥ ${MIN_BASIN} AND wedge ≥ ${MIN_RUN}°).\n`);
  process.exit(1);
}
console.log(`\n✓ all ${LEVELS.length} levels: basin ≥ ${MIN_BASIN} winning launches and a ≥ ${MIN_RUN}° contiguous wedge.\n`);
