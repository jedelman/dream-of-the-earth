// Camera maths: the pieces a camera operator does by feel. Pure, so Node can test it.

/**
 * Critically damped spring toward a target (the classic SmoothDamp): fast to
 * start, no overshoot, arriving in about `smoothTime` seconds. Returns [value, velocity].
 */
export function smoothDamp(current, target, velocity, smoothTime, dt) {
  const omega = 2 / Math.max(1e-4, smoothTime), x = omega * dt;
  const decay = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  const change = current - target;
  const temp = (velocity + omega * change) * dt;
  return [target + (change + temp) * decay, (velocity - omega * temp) * decay];
}

const smooth01 = (t) => { const c = Math.min(1, Math.max(0, t)); return c * c * (3 - 2 * c); };

/** How much an event shot counts `age` seconds in: eases in, holds, eases out by `dur`. */
export function shotWeight(age, dur, blendIn = 0.6, blendOut = 1) {
  if (age < 0 || age > dur) return 0;
  const inW = blendIn > 0 ? smooth01(age / blendIn) : 1;
  const outW = blendOut > 0 ? smooth01((dur - age) / blendOut) : 1;
  return Math.min(inW, outW);
}

/** Lean into a turn (radians of roll): more at speed, capped at 12°. turnRate in rad/s. */
export function bankFor(turnRate, speed01) {
  return Math.max(-0.21, Math.min(0.21, -turnRate * 0.3 * speed01)) + 0; // + 0: no negative zero
}

/** Field of view (degrees) for how fast you're going: a little wider at speed. */
// ---- Tall screens (12-28, Jason: "yes to fixing the stretch") ----
/** The picture's size in its own big pixels: 224 lines, or on a tall screen 160 across and as many lines as keep them square. */
export function pictureSize(w, h) {
  const a = Math.max(0.2, w / Math.max(1, h)), W = Math.round(224 * a);
  return W >= 160 ? { W, H: 224 } : { W: 160, H: Math.round(160 / a) };
}
/** How much wider the lens is on a tall screen, so less is lost at the sides: none from 5:7 up, 1.25 from about 1:2 down. */
export const tallLens = (aspect) => 1 + 0.25 * Math.min(1, Math.max(0, (0.714 - aspect) / 0.224));
/** A vertical field of view (degrees), widened for the screen it's shown on. */
export const tallFov = (fov, aspect) => (2 * Math.atan(Math.tan((fov * Math.PI) / 360) * tallLens(aspect)) * 180) / Math.PI;

export const fovFor = (speed01, riding = false) => (riding ? 74 + 6 * speed01 : 62 + 10 * speed01);

/** The idle orbit's speed (rad/s): slow, and slower still while it faces a low golden sun. */
export function orbitRate(facingSun, gold) {
  return 0.06 * (1 - 0.75 * Math.max(0, facingSun) * gold);
}

/** Shortest signed angle from a to b (radians). */
export const angleTo = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
