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

It's a single self-contained HTML file. No build step, no dependencies, no server.

```
open index.html        # macOS
xdg-open index.html    # Linux
start index.html       # Windows
```

Or serve it statically (any host works, since it's just one file):

```
python3 -m http.server 8000   # then visit http://localhost:8000
```

## Controls

- **Drag** back from the home planet to set launch angle and power (slingshot-style), release to fire.
- The dotted line **predicts your trajectory** through the live gravity field. It turns gold when the path hits the target, red when your aim is inside the blocked cone.
- **RESET** restarts the current attempt.
- **REPLAY** re-runs your last launch deterministically.
- **SOLVE** finds and plays a winning run for the current level (the "cheat").
- **PREV / NEXT** move between levels.

## Tech stack

- **Plain HTML + CSS + vanilla JavaScript.** No framework, no libraries, no bundler.
- **HTML5 Canvas 2D** for all rendering (planets, orbits, trajectory, starfield, ship).
- **Custom physics engine** — Newtonian gravity (`a = GM/r²`) integrated with a
  fixed-timestep semi-implicit Euler scheme. See `IMPLEMENTATION.md`.
- **Google Fonts** (Orbitron + Space Mono) loaded via `@import` — the only external
  resource, and the game is fully playable offline without it (it falls back to a
  system monospace font).

Everything lives in one file (`index.html`): markup, styles, and the full engine.
That's deliberate for portability; see "Suggested repo structure" below for how to
split it once it's in a real project.

## Files

- `index.html` — the game (markup + CSS + JS in one file).
- `README.md` — this file.
- `FEATURES.md` — what the game does, from a player/design perspective.
- `IMPLEMENTATION.md` — how it works under the hood: physics, camera, solver, replay.

## Suggested repo structure

If you want to break the monolith apart as you continue:

```
orbital/
  index.html          # markup + <link> to css/js
  src/
    style.css         # everything currently in <style>
    physics.js        # GM/r² integrator, step(), predict(), simulateLaunch()
    levels.js         # LEVELS data + resolveLevel()
    camera.js         # updateCamera(), toScreen/toWorld
    render.js         # all draw* functions + loop()
    input.js          # pointer handlers, fireLaunch()
    solver.js         # solveFromCurrentPhase(), replay machinery
    main.js           # wiring + init
  docs/
    FEATURES.md
    IMPLEMENTATION.md
```

No bundler is required even after splitting — you can load the `src/*.js` files with
plain `<script>` tags in order, or adopt ES modules (`<script type="module">`) if you
prefer imports.

## Notes / known sharp edges

- The levels are intentionally hard: gravity assists are *required*, not a shortcut.
  Difficulty is easy to tune (target radius, the no-fire cone half-angle, planet
  masses and orbital speeds) — see `IMPLEMENTATION.md` § "Tuning".
- All five levels were verified solvable from their start phase by the same solver
  the SOLVE button uses; that solver's physics is identical to the live game, so
  found solutions actually win when played.
