// Tuning constants for ORBITAL. This is the game's primary tuning surface —
// see docs/IMPLEMENTATION.md § "Tuning" for what each lever does.

export const D2R = Math.PI / 180;

// ---- world space (large; the camera frames it) ----
export const VW = 4000, VH = 4000;   // universe bounds (ship "escapes" past these)
export const CX = 2000, CY = 2000;   // sun / system center

// ---- physics ----
// GM tuned so circular speed at the home distance (~540) is ~220 and escape ~311.
// The launch cap (MAXSPD) sits BELOW escape, so distant targets are unreachable on
// a direct shot — you MUST steal speed from a moving planet (gravity assist).
export const GM_SUN = 26136000;       // G·M for a reference sun of mass 5
export const GP = GM_SUN / 5.0;       // a body of mass m has GM = GP·m
export const SOFT = 2500;             // softening (min r²) so forces stay finite
// Visual+collision radius scale for the sun and planets. Gravity is GM/r² off
// MASS, not draw radius, so shrinking this implies more distance and softens
// near-misses WITHOUT changing the physics. Target radius is tuned per level.
export const RADIUS_SCALE = 0.7;
// Home is now a real (low-mass) gravity+collision body. Its mass is kept small
// so a launch from its surface still escapes the local well easily — a light
// touch that bends the departure rather than trapping it. Tuning knob.
export const HOME_MASS = 0.2;
export const DT = 1 / 60;             // fixed physics timestep (seconds)
export const SUB = 6;                 // integration substeps per frame
export const PRED_STEPS = 2600;       // frames of trajectory look-ahead (~43s)
export const ESCAPE_R = 5500;         // radial distance from sun past which the craft is "lost"
export const GAP_MARGIN = 40;         // min clear gap between adjacent orbit rings (px, on top of both radii)

// ---- launch tuning (pull measured in SCREEN px → zoom-independent feel) ----
export const MAXPULL = 280;           // screen px for full power
export const MINSPD = 120;            // units/sec at min power
export const MAXSPD = 300;            // units/sec at full power — just under escape (~311)

// ---- launch-bay restriction (no direct shots at the target) ----
export const NOFIRE_HALF = 42 * D2R;  // half-width of the forbidden cone (radians)

// ---- launch-power scoring (reward finesse over brute force) ----
// The launch itself banks a base bonus that DECAYS with power and is zeroed once
// power exceeds the threshold: a gentle, assist-reliant launch scores extra; a
// full-power lob scores none. power is 0..1 (0 = MINSPD, 1 = MAXSPD).
export const LAUNCH_BONUS_MAX = 30;       // points at zero power
export const LAUNCH_POWER_THRESH = 0.7;   // power at/above which the bonus is 0

// ---- planning suite (the "find the fun" legibility layer, #489) ----
export const FAN_RAYS = 7;            // predicted paths fanned around the current aim
export const FAN_HALF = 13;           // half-spread of the fan (degrees each side of aim)
export const FAN_STEPS = 1500;        // shorter look-ahead for the (cheaper) fan rays
export const GRAV_A0 = 30;            // accel threshold (u/s²) defining a planet's honest
                                      // pull radius: Rc = sqrt(GM/A0). Mass-based, not draw size.
