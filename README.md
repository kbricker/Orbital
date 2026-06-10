# ORBITAL — Gravity Slingshot

A puzzle game about real orbital mechanics. Launch a craft from a home planet and
reach a distant target ring. Your engine alone can't get there — you have to steal
speed from orbiting planets via **gravity assists**, the same maneuver NASA used to
fly Voyager, Cassini, and the Parker Solar Probe.

Each level is a living solar system: a central star with planets that orbit it in
real time. Because the planets *move*, passing close behind one transfers momentum
to your craft, exactly like a real flyby. The launch bay refuses to fire straight
at the target (a blocked red cone), so the slingshot isn't optional — it's the way.

## Run it

The game is built from ES modules with [Vite](https://vitejs.dev) — a dev server
with hot reload while you work, and a single optimized bundle for shipping. Vite is
the only dependency, and it's dev-only: nothing ships in the game at runtime.

```
npm install        # one-time
npm run dev        # dev server with hot reload  → http://localhost:5173
npm run build      # production bundle into dist/
npm run preview    # serve the built dist/ locally to sanity-check a release
```

To deploy, run `npm run build` and host the contents of `dist/` on any static host
(GitHub Pages, Netlify, itch.io, a plain file server). Asset paths are relative, so
it works from a subpath without configuration.

## Controls

- **Drag** back from the home planet to set launch angle and power (slingshot-style), release to fire.
- The dotted line **predicts your trajectory** through the live gravity field. It turns gold when the path hits the target, red when your aim is inside the blocked cone.
- **RESET** restarts the current attempt.
- **REPLAY** re-runs your last launch deterministically.
- **SOLVE** finds and plays a winning run for the current level (the "cheat").
- **PREV / NEXT** move between levels.

## Tech stack

- **Vanilla JavaScript ES modules**, no framework or UI library. The only dependency
  is **Vite** (dev server + bundler), used at build time only.
- **HTML5 Canvas 2D** for all rendering (planets, orbits, trajectory, starfield, ship).
- **Custom physics engine** — Newtonian gravity (`a = GM/r²`) integrated with a
  fixed-timestep semi-implicit Euler scheme. See `docs/IMPLEMENTATION.md`.
- **Google Fonts** (Orbitron + Space Mono) loaded via CSS `@import` — the only external
  resource, and the game is fully playable offline without it (it falls back to a
  system monospace font).

## Repo structure

```
orbital/
  index.html          # thin shell: HUD/overlay markup + <script type="module">
  src/
    main.js           # entry point: wires the UI and starts the loop
    constants.js      # all physics + tuning constants (the tuning surface)
    util.js           # pure helpers: orbit(), angDiff()
    state.js          # the shared mutable `game` object + canvas handles
    levels.js         # LEVELS data, resolveLevel(), loadLevel(), resetShip()
    physics.js        # GM/r² integrator: step(), predict(), tickOrbits(), win/die
    camera.js         # updateCamera(), toScreen()/toWorld()
    solver.js         # snapshot/restore phase, simulateLaunch(), solve, replay
    input.js          # pointer handlers, launch-bay cone, fireLaunch()
    hud.js            # DOM telemetry, toast, button enable/disable
    render.js         # all draw* functions, the starfield, and loop()
    style.css         # all styles (imported by main.js)
  docs/
    FEATURES.md       # what the game does, from a player/design perspective
    IMPLEMENTATION.md # how it works: physics, camera, solver, replay
  README.md           # this file
```

Modules share state through the single `game` object in `state.js` rather than
free-floating globals — see the comment there for why (ES-module bindings are
read-only for importers). `constants.js` is the place to reach for when tuning.

## Notes / known sharp edges

- The levels are intentionally hard: gravity assists are *required*, not a shortcut.
  Difficulty is easy to tune (target radius, the no-fire cone half-angle, planet
  masses and orbital speeds) — see `docs/IMPLEMENTATION.md` § "Tuning".
- All five levels were verified solvable from their start phase by the same solver
  the SOLVE button uses; that solver's physics is identical to the live game, so
  found solutions actually win when played.
