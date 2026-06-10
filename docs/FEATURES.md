# Features

A player- and design-facing tour of what ORBITAL does and why.

## The core loop

You launch a small craft from a fixed home planet and try to land it in a target
zone somewhere else in the solar system. You aim by dragging back from the home
planet (like a slingshot or Angry Birds), which sets a launch direction and power,
then release to fire. After launch the craft is purely ballistic — it coasts under
gravity only, with no steering or thrust. So the whole puzzle is in the aim.

## Real gravity, and a living solar system

Every level is a star with planets on orbital rings, and the planets actually orbit
the star in real time. The star and each planet exert real Newtonian gravity on your
craft (`a = GM/r²`), so your path curves continuously through the system.

Because the planets are *moving*, flying close behind one performs a genuine **gravity
assist**: the planet drags your craft along and you come away faster than you went in.
This is not a scripted "boost pad" — it falls straight out of the physics, the same
way it does for real spacecraft. The design references are explicit:

- **Voyager** — a chain of assists to climb outward, planet to planet.
- **Cassini** — looping the inner system to build speed before heading out.
- **Parker Solar Probe / MESSENGER** — repeated flybys to *shed* speed and fall inward
  (this is the "SUNDIVER" level's idea).

## The launch-bay restriction (no direct shots)

A target sitting in open space could just be sniped with a hard straight shot, which
would make the whole gravity-assist idea pointless. To prevent that, the home planet's
launch bay **refuses to fire within a cone aimed at the target** — shown as a red wedge
on the home planet, with the rest of the launch circle in green.

If you aim into that cone, the trajectory preview turns red, the readout says
`BLOCKED`, and releasing won't fire. You have to aim off-axis and let gravity bend you
in. Combined with the launch-speed cap (set just below escape velocity), this makes the
slingshot the *only* way to reach distant targets, not merely the elegant one.

## Trajectory prediction

While you aim, a dotted line shows the predicted path of your craft through the live,
moving gravity field — looking many seconds ahead, far enough to reveal multi-loop
slingshots before you commit. The dots are:

- **white** for a normal predicted path,
- **gold** when the path will reach the target,
- **red** when your current aim is inside the blocked cone.

The prediction uses the exact same integrator as live flight, so what you see is what
you get.

## Telemetry

A small readout shows live **velocity** and a **loop counter** (how many times you've
gone around the star). Watching velocity jump after a close flyby is the clearest
feedback that an assist worked.

## Camera

The view auto-frames the whole system so distant outer rings are visible, and when the
craft flies far out the camera zooms out to keep it on screen, then eases back. A
parallax starfield drifts behind everything to give a sense of depth and motion.

## Record, Replay, and Solve

- **REPLAY** re-runs your most recent launch, exactly. Because planets keep orbiting
  between shots, a launch is only reproducible together with the orbital phase at the
  instant you fired — so each launch records that phase plus its velocity vector, and
  replay restores the phase before re-firing. It lands identically every time.

- **SOLVE** (the "cheat") searches for a winning launch from the current orbital phase
  and flies it for you, with a "PLAYING SOLUTION" badge. It only considers launches
  outside the blocked cone, so the solution it shows is one you could actually have
  made. The search runs live in the browser in a fraction of a second.

  When you win a level yourself, that winning launch is also saved.

## Five levels

A difficulty arc built around the mission references above:

1. **FLYBY 101** — a single assist off one orbiting planet flings you to the far ring.
2. **THE LOOP** — a hard, timed sling off a heavy fast planet across the system.
3. **GRAND TOUR** — a chain: boost off the inner planet, loop, then swing the mid giant.
4. **SUNDIVER** — dive inward and graze a planet to drop into a tight, fast inner orbit.
5. **DEEP SYSTEM** — a crowded multi-ring system; chain assists out to the deep edge.

All five are verified solvable from their starting phase.

## Visual style

A dark "ion + flare" palette (teal/cyan with a hot-pink accent and gold highlights),
Orbitron for headings and Space Mono for body/telemetry, faint orbital rings, glowing
trajectory trail, a coronal sun, and gravity-field rings around each planet sized to
its mass. Everything is drawn on a single canvas.
