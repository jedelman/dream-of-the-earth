// Touching a ley node's pillar of light from far off (the last of the "more things to touch" list: fireflies, the
// sea, ley pillars). A pillar is the tallest thing in sight and you wake a few kilometres from one, so a tap on it
// answers with what you most want to know: which node it is, how far and which way, and that its stones are the way
// on. Pure (the ray against the pillars, and the words), so Node can test it; the hooks are in main.js.

/**
 * r: a pillar's radius as drawn (m). grow: how much wider a tap may miss it by, per metre of distance, so a pillar
 * 20 km off (a few pixels wide) can still be tapped. near: closer than this the stones are right there and a tap
 * means the ground. above: how far the light runs on over the ring (highways.js draws it so). walk: the farthest
 * pillar a tap sets off for (m); past that it only tells you where it is.
 */
export const PILLAR = { r: 60, grow: 0.018, near: 200, above: 250, walk: 30000 };

/**
 * The pillar a tap's ray touches, nearest first, or null.
 * o, d: the ray's origin and unit direction ({ x, y, z }). pillars: [{ x, z, top }] (top: the ring's height).
 * footAt(p): the height the light starts from (the land, or the sea's surface). twoR: twice the Earth's radius: the
 * world is drawn dropped by D²/2R from the eye, so a ray's height D metres out is that much more in true altitude.
 * Returns { pillar, t (along the ray, where it enters the light), dist (over the ground to the pillar's middle) }.
 */
export function pillarHit(o, d, pillars, { footAt = () => 0, twoR = Infinity } = {}) {
  const dh2 = d.x * d.x + d.z * d.z;
  if (dh2 < 1e-6) return null; // straight up or down: no pillar is under your own feet (near)
  let best = null;
  for (const pillar of pillars) {
    const fx = pillar.x - o.x, fz = pillar.z - o.z, dist = Math.hypot(fx, fz);
    if (dist < PILLAR.near) continue;
    const tc = (fx * d.x + fz * d.z) / dh2; // along the ray, where it passes closest to the pillar's middle
    if (tc <= 0) continue; // behind you
    const miss = Math.hypot(fx - d.x * tc, fz - d.z * tc), r = Math.max(PILLAR.r, dist * PILLAR.grow);
    if (miss > r) continue;
    const flat = tc * Math.sqrt(dh2), alt = o.y + d.y * tc + (flat * flat) / twoR;
    if (alt < Math.max(0, footAt(pillar)) || alt > pillar.top + PILLAR.above) continue; // under its foot, or over its top
    const t = Math.max(0, tc - Math.sqrt(r * r - miss * miss) / Math.sqrt(dh2));
    if (!best || t < best.t) best = { pillar, t, dist };
  }
  return best;
}

/** Whether a tap on a pillar this far off (m) sets you off for its stones. */
export const pillarWalk = (dist) => dist <= PILLAR.walk;

/**
 * What the log says when you touch a pillar from afar.
 * title: the node as a noun ("Bordeaux, France", "the node off Nassau, the Bahamas"); far: "3.2 km"; dir: "north-east";
 * sea: its stones float; walk: you set off for it; n: how many pillars you've touched before (the first says more).
 */
export function pillarLine(title, far, dir, { sea = false, walk = true, n = 0 } = {}) {
  const where = `That pillar of light stands over ${title}, ${far} ${dir} of here.`;
  const stones = sea ? "Nine stones float at its foot" : "Nine standing stones ring its foot";
  if (!walk) return `${where} ${stones}. It's too far to set off for from here.`;
  if (n > 0) return `${where} You set off for its stones.`;
  return `${where} ${stones}: step in among them and the light lifts you to the highways. You set off for it.`;
}

/** What it says when the trip ends at the stones. */
export const pillarArriveLine = (title, sea = false) =>
  `You're at the foot of the light over ${title}. ${sea ? "The stones bob round you" : "The stones stand round you"}: step in among them to be lifted.`;

/**
 * How bright a touched pillar is, t seconds after the touch: a flare that dies away over a few seconds, on top of
 * its resting opacity.
 */
export const pillarGlow = (t, rest = 0.22) => (t < 0 || t > 6 ? rest : rest + 0.38 * Math.exp(-t * 0.9) * (0.75 + 0.25 * Math.cos(t * 9)));
