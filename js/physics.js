// Pure sway / lane physics for OGOH-OGOH: The Carry.
// No DOM, no Three.js — unit-testable from Node (tools/sim-test.mjs).
//
// Sign conventions:
//   theta > 0  -> effigy top displaced toward +x (leaning right)
//   input u>0  -> carrier weight shifted right (drag right / D / ArrowRight)
// Steering toward the lean gets the carriers back under the load and
// counters the sway, both through pivot acceleration and a direct
// weight-shift torque.

export const PHYS = {
  pendulumLength: 3.1,      // metres, pivot (platform) to effigy centre of mass
  gravity: 9.81,
  dampingRatio: 0.10,       // light damping: sway persists, player must work
  pivotCoupling: 0.38,      // how strongly lane acceleration excites sway
  weightTorque: 1.05,       // direct counter-torque from sustained weight shift
  maxLaneSpeed: 3.2,        // m/s sideways
  laneAccel: 7.5,          // m/s^2 toward target lane speed
  laneHalfWidth: 2.7,       // platform centre clamp
  stumbleAngle: 0.40,       // rad (~23 deg) -> stumble
  duckDampingBonus: 0.35,   // extra damping ratio while lowered
};

export function createSway() {
  return { theta: 0.02, omega: 0, x: 0, vx: 0 };
}

// step(state, dt, input, opts)
//   input: { u: -1..1 weight shift, duck: bool }
//   opts:  { windTorque: rad/s^2, laneLimit: number }
// Returns { pivotAccel } for visual feedback.
export function stepSway(s, dt, input, opts = {}) {
  const P = PHYS;
  const u = Math.max(-1, Math.min(1, input.u || 0));
  const laneLimit = opts.laneLimit ?? P.laneHalfWidth;

  // --- lane motion ---
  const targetVx = u * P.maxLaneSpeed;
  const dvx = Math.max(-P.laneAccel * dt, Math.min(P.laneAccel * dt, targetVx - s.vx));
  const pivotAccel = dt > 0 ? dvx / dt : 0;
  s.vx += dvx;
  s.x += s.vx * dt;
  if (s.x > laneLimit) { s.x = laneLimit; if (s.vx > 0) s.vx = 0; }
  if (s.x < -laneLimit) { s.x = -laneLimit; if (s.vx < 0) s.vx = 0; }

  // --- pendulum sway ---
  const w0 = Math.sqrt(P.gravity / P.pendulumLength);
  const zeta = P.dampingRatio + (input.duck ? P.duckDampingBonus : 0);
  const alpha =
    -(P.gravity / P.pendulumLength) * Math.sin(s.theta)
    - 2 * zeta * w0 * s.omega
    - P.pivotCoupling * (pivotAccel / P.pendulumLength) * Math.cos(s.theta)
    - u * P.weightTorque
    + (opts.windTorque || 0);
  s.omega += alpha * dt;
  s.theta += s.omega * dt;
  return { pivotAccel };
}

export function impulse(s, dOmega) { s.omega += dOmega; }
