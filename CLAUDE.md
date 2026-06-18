# ORBITAL — project guide

A gravity-slingshot **puzzle game** built on real orbital mechanics. The goal is to
ship a polished, releasable game; expect ongoing feature and content work. Read
`README.md` first (run/build, repo structure), then `docs/FEATURES.md` (design) and
`docs/IMPLEMENTATION.md` (engine internals + tuning).

## Who works on this

Worked on directly by the **overwatch** orchestrator session — no dedicated Hive
agent, no ephemeral/remote dev agents. Overwatch plays dev + review inline.

## Hive project

- Registered as Hive **app id 7 "Orbital"**, owner agent `overwatch`.
- Modules (plan/report scopes): **Game** (engine, mechanics, gameplay), **Content**
  (levels, tuning, design), **Infra** (build, deploy, tooling).
- **File a Hive plan before writing feature code** (Kyle's standing rule). Plans
  default to Planning status. Use the fast-track flow.

## Stack — hard constraints

- **Vanilla JavaScript ES modules. No framework, no UI library, no runtime
  dependencies.** Rendering is hand-rolled HTML5 Canvas 2D.
- **Vite** is the dev server + bundler, and the *only* dependency — dev/build-time
  only, nothing ships at runtime.
- **No new dependency** (runtime, dev, build, or transitive) without Kyle's explicit
  yes — propose and get authorization first. This includes "tiny" helper libs.
- Plain JS, not TypeScript. Match the existing code's style and comment density.

## Architecture (see README for the full map)

- `src/` holds the engine as focused modules. `index.html` is a thin shell loading
  `src/main.js`.
- All mutable game state lives in the single **`game` object in `src/state.js`** —
  modules import and mutate it rather than using free globals (ES-module bindings are
  read-only for importers). Don't reintroduce loose module-level mutable globals.
- **`src/constants.js` is the tuning surface** — physics scale, launch band, no-fire
  cone, look-ahead. Reach there first when tuning difficulty/feel.

## CRITICAL ritual — verify solvability after physics/level changes

The whole game hinges on every level being winnable with a *legal* launch (outside
the no-fire cone). After **any** change to physics (`constants.js`, `physics.js`) or
level data (`sim.js`), run **`npm run check`** — the committed basin harness
(`tools/check-basins.mjs`). It sweeps the launch grid from each level's epoch using
`sim.js` (the pure, DOM-free core the live SOLVE button shares — `simulateLaunch` /
`sweep`, identical math to the live `step()`), and gates on a no-needle basin per
level: every level solvable AND winning launches form a comfortable wedge (count +
contiguous winning-angle arc), not a single-pixel needle. Pure Node, zero deps,
deterministic. Never ship a physics/content change without it passing — see
`docs/IMPLEMENTATION.md` § "Tuning".

## Review & merge flow

- **No CodeRabbit** on this repo. Reviews are **local adversarial reviews** when it's
  time to merge — genuinely try to break the change (multiple perspectives:
  correctness, does-it-still-solve, edge cases), not a rubber stamp. `/code-review`
  is a fine driver.
- Work on a branch; review before merging to `master`; use merge commits, not squash.
- No GitHub remote yet (Kyle will add one). When it exists, set the app's
  `webhookRepo` via `PATCH /api/apps/7/webhook`.

## Dev commands

```
npm install        # one-time
npm run dev        # hot-reload dev server
npm run build      # production bundle → dist/
npm run preview    # serve the built dist/ to sanity-check a release
```

## Don't defer scoped work

Work scoped into a plan doesn't silently move to "later" or a follow-up bucket
without an explicit Kyle conversation. Build it right the first time.
