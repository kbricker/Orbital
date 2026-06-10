# Implementation

How ORBITAL works under the hood. The engine is split into ES modules under `src/`
(see the repo structure in `README.md`); `index.html` is a thin shell that loads
`src/main.js`. The function and constant names referenced below live in the modules
named after them (`physics.js`, `camera.js`, `solver.js`, …).

## Tech

- Vanilla JavaScript ES modules, no framework or UI library. Vite bundles it; Vite is
  the only dependency and is build-time only.
- HTML5 Canvas 2D for rendering.
- `requestAnimationFrame` game loop.
- Google Fonts (Orbitron, Space Mono) via CSS `@import`; degrades gracefully offline.

## Coordinate spaces

There are two: a fixed **world** space and the **screen**.

- The universe is a large world box, `VW × VH = 4000 × 4000`, centered at
  `CX, CY = 2000, 2000`. The sun sits at the center; everything orbits it.
- A **camera** maps world → screen each frame via `toScreen(x, y)` /
  `toWorld(sx, sy)`, applying a smoothed `scale` (zoom) and offset `ox, oy`.
- `updateCamera()` picks a target zoom that frames the whole system (its outermost
  orbit, `sysRadius`), and when the craft flies beyond `sysRadius` it zooms out further
  and recenters between sun and ship. The transform eases toward its target each frame
  (simple exponential smoothing) so the camera glides rather than snaps.

## Bodies and levels

A level is declarative data (`LEVELS[]`). Each entry has:

- `sun: { r, m }` — radius and mass.
- `bodies: [{ dist, ang, r, m, w, home? }]` — each planet defined by an **orbit**:
  distance `dist` from the sun and starting angle `ang` (degrees), plus radius `r`,
  mass `m`, and angular speed `w` (deg/sec; sign sets orbit direction). Exactly one
  body is flagged `home: true` and is the (static) launch planet.
- `target: { dist, ang, r, w }` — the goal zone, also on an orbit, also moving.
- `hint` — the on-screen tip.

`resolveLevel(L)` turns this into live objects, converting each `(dist, ang)` into
world `(x, y)` via `orbit(dist, ang)`, and computing a gravitational parameter
`gm = GP · m` for the sun and every body (see Physics). It also sets `sysRadius` (the
outermost orbit) for camera framing.

The craft feels gravity from the sun plus every **non-home** body (`planets` array).
The home planet is a launch pad, not a gravity source, so you don't immediately fall
back into it.

`tickOrbits(dt)` advances every moving body's and the target's angle by `w · dt` and
recomputes its position. It runs during flight (full speed) and slowly while aiming, so
the system is always alive.

## Physics

Newtonian point-mass gravity. For each gravity source the acceleration on the craft is

```
a = gm / max(r², SOFT)        directed from craft toward the source
```

where `gm = GP · mass`. The softening floor `SOFT` caps the force at very small `r` so
the integrator can't explode on a near-direct hit.

Integration is **fixed-timestep semi-implicit (symplectic) Euler**, substepped for
stability at high speed:

```
DT  = 1/60        # seconds per frame
SUB = 6           # substeps per frame
h   = DT / SUB
# per substep:
for each source: v += a(source) * h     # update velocity first (semi-implicit)
x += v * h                               # then position
```

Semi-implicit Euler is used (rather than plain Euler) because it approximately
conserves orbital energy — orbits stay stable instead of spiraling out from numerical
drift. The substepping keeps close flybys accurate, which matters because the whole
game hinges on what happens during a tight pass.

### Constants and why they're set where they are

```
GM_SUN = 26_136_000     # G·M for a reference sun of mass 5
GP     = GM_SUN / 5.0    # so any body of mass m has gm = GP·m
SOFT   = 2500            # min r² in the force law
```

`GM_SUN` was chosen so that the **circular orbital speed** at the home distance
(~540 units) is ≈ 220 units/sec and the **escape speed** there is ≈ 311. The launch
power cap is set deliberately **below escape**:

```
MINSPD = 120     # launch speed at minimum pull
MAXSPD = 300     # launch speed at full pull  (< escape ≈ 311)
```

This is the linchpin of the design: because a max-power launch is *gravitationally
bound*, a direct shot can't coast out to the far targets — it arcs and falls back. The
only way to gain the extra energy is to steal it from a moving planet. (The earlier
versions of this game had the speed scale wrong: launches were so fast they flew nearly
straight and gravity barely mattered, so assists were pointless. Re-deriving the scale
from real orbital mechanics is what made the mechanic real.)

### Launch (slingshot input)

Pull distance is measured in **screen pixels** (`dist · scale`) so power feels the same
regardless of zoom. It maps linearly to speed:

```
power = clamp(pullPx / MAXPULL, 0..1)      # MAXPULL = 280 px
speed = MINSPD + power · (MAXSPD - MINSPD)
```

`fireLaunch(ux, uy, speed)` sets the craft's velocity, switches state to `flying`, and
(for player shots) records the launch — see Replay.

### Death / win conditions

In `step()` after integrating: win if within the target radius; die if the craft gets
within a planet's radius (collision), escapes past world radius 4500, or `simTime`
exceeds 90 s (a stall guard for orbits that never reach the target).

## The launch-bay cone (blocking direct shots)

A target reachable in a straight line could be sniped, so the home planet forbids a
cone of launch angles pointing at the target:

```
NOFIRE_HALF = 42°                                   # half-width of the cone
forbiddenDir() = atan2(target - home)               # cone points at the target
launchBlocked(ux, uy) = |angDiff(aim, forbiddenDir())| < NOFIRE_HALF
```

`onUp()` refuses a blocked launch (toast + message, no fire). `drawHome()` renders the
red forbidden wedge and green permitted ring, and `drawAim()` colors the predicted path
red while the aim is inside the cone. The solver also respects this cone, so any
"solution" it shows is a launch you could legally make.

## Trajectory prediction

`predict(vx, vy)` dry-runs the **exact same** integrator on *clones* of the gravity
bodies and the target, advancing their orbits identically, for up to `PRED_STEPS`
frames (~43 s of look-ahead). It returns the sampled points plus whether the run hit
the target, a planet, or neither. `drawAim()` renders those points as the dotted guide.
Sharing the integrator (rather than approximating) is what makes the preview trustworthy
for multi-loop paths.

## Rendering

`loop()` runs every frame: advance physics (or drift orbits while aiming), clear, update
camera, then draw in order — parallax starfield, orbit rings, target, sun (with corona),
planets (with mass-scaled gravity-field rings and a `g X.X` label), home planet (+ launch
cone), trajectory trail, aim preview, ship. All 2D canvas; colors come from CSS variables
where practical for a consistent palette.

## Record / Replay / Solve

The planets keep orbiting between launches, so a launch is only reproducible together
with the **orbital phase** at the instant it fired.

- `snapshotPhase()` captures every body's and the target's current angle.
- `restorePhase(snap)` writes those angles back and recomputes positions.
- Every player launch is stored as `{ phase, vx, vy }` in `recording[]`.

**Replay** (`doReplay`) takes the last recorded launch, restores its phase, and re-fires
with `replaying = true`. Because the integrator is deterministic, it retraces exactly.

**Solve** (`doSolve` → `solveFromCurrentPhase`) sweeps candidate launches from the
current phase — power high→low, angle 0–360° in 2° steps, skipping the blocked cone —
and tests each with `simulateLaunch()`, a **headless copy of the live integrator** that
returns win/lose without touching the on-screen craft. The first winner is played back
like a replay. The search is fast enough (single-digit to a couple hundred ms per level)
to run synchronously after a one-frame "SOLVING…" toast.

Because `simulateLaunch()` uses the identical math, constants, and substepping as
`step()`, a launch the solver says wins also wins when actually flown. All five shipped
levels were validated this way from their start phase.

## Tuning

Quick levers, roughly from "make it easier" to "reshape the game":

- **Target size** — `target.r` per level. Biggest, safest difficulty knob.
- **No-fire cone** — `NOFIRE_HALF`. Smaller = more launch freedom (easier); larger =
  more forced detour.
- **Launch power band** — `MINSPD` / `MAXSPD`. Raising `MAXSPD` toward/over escape
  (~311) reintroduces viable direct shots; lowering it forces deeper reliance on
  assists.
- **Planet mass / speed** — `m` and `w` per body. Heavier and faster planets give
  bigger slingshot kicks but are easier to crash into.
- **Gravity scale** — `GM_SUN`. Changing it rescales circular/escape speeds; if you do,
  re-check the `MINSPD/MAXSPD` band against the new escape speed.
- **Look-ahead** — `PRED_STEPS` (preview length) and the 90 s flight timeout in `step()`.

After any physics or level change, re-running a solvability check (the same sweep the
SOLVE button uses, over all levels from their start phase) is the fastest way to confirm
every level still has a legal winning launch.

## State machine

`state ∈ { aim, flying, win, dead }`. `aim` accepts input and drifts orbits slowly;
`flying` integrates the craft; `win`/`dead` show a toast and then advance or reset.
`replaying` is an orthogonal flag that locks out manual input and the buttons during
Replay/Solve playback and is cleared when the played run ends.
