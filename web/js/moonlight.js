// Moonlight on water (12-22). The Moon in the sky is the real one, with its real phase; now the sea, lakes and rivers
// answer it. A road of silver glitter lies on the water under it, and the water is as dark or as light as the night's
// Moon makes it. Pure, so Node can test it; water.js and inlandwater.js draw it (moonGlade in MOON_WATER_GLSL).

const smoothstep = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };

/** How bright water is drawn at night against its day colours (in linear light, so 0.07 looks like about 0.3): with no
 *  Moon, and with a full one high in a clear sky. */
export const NIGHT_WATER = { dark: 0.07, moon: 0.13 };
/** How rough each water is, as the variance of its ripples' slopes: a lake's road is narrow, the sea's broad. */
export const ROUGH = { lake: 0.012, sea: 0.03 };

/** How much the Moon gives, 0..1, by how much of it is lit (0..1): a half Moon gives far less than half a full one. */
export const phaseLight = (lit) => Math.min(1, Math.max(0, lit)) ** 1.7;

/**
 * What the water takes from the Moon: { road (0..1, how bright the glitter is), night (0..1, how much the whole water
 * is lit) }. y: the sine of the Moon's altitude (its direction's up); lit: how much of its disc is lit; sunAlt: the
 * Sun's altitude in degrees; cover: the cloud between you and it, 0..1; hidden: 0..1, how far the land hides it.
 */
export function moonOnWater({ y, lit, sunAlt, cover = 0, hidden = 0 }) {
  const dark = smoothstep(-3, -10, sunAlt), up = smoothstep(-0.01, 0.05, y);
  const light = phaseLight(lit) * dark * up * (1 - smoothstep(0.35, 0.85, cover)) * (1 - hidden);
  return { road: light, night: light * smoothstep(0, 0.6, y) };
}

/** Where the Moon's light comes through the clouds toward (0, 0): the point under its ray at cloud height, local metres. */
export function moonThrough(dir, km = 2) {
  const h = Math.hypot(dir.x, dir.z);
  if (h < 1e-6) return { x: 0, z: 0 };
  const d = Math.min(20000, (km * 1000 * h) / Math.max(0.02, dir.y));
  return { x: (dir.x / h) * d, z: (dir.z / h) * d };
}

const R2 = 2 * 6371008.8;
/** How far the land hides the Moon from a point (0..1): the ground along its bearing, out to 40 km, against its ray. */
export function moonHidden(heightAt, p, dir) {
  const h = Math.hypot(dir.x, dir.z);
  if (h < 1e-6) return 0;
  const tan = dir.y / h, ux = dir.x / h, uz = dir.z / h;
  let most = -Infinity;
  for (let d = 150; d < 40000; d *= 1.25) most = Math.max(most, (heightAt(p.x + ux * d, p.z + uz * d) - p.y - (d * d) / R2) / d);
  return smoothstep(-0.03, 0.03, most - tan);
}

const POINTS = ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"];
/** The way to the Moon in words, from its local direction (x east, z south). */
export const moonWay = (dir) => POINTS[Math.round((((Math.atan2(dir.x, -dir.z) * 180) / Math.PI + 360) % 360) / 45) % 8];
/** Said once a night: the Moon's road over this water. water: "the sea", "Lake Geneva"; who: your creature's name. */
export function moonLine({ lit, waxing, dir, water, who }) {
  const how = lit > 0.97 ? "The full Moon" : lit > 0.6 ? `The Moon, ${waxing ? "nearly" : "a little past"} full,` : lit > 0.4 ? "The half Moon" : "The thin Moon";
  return `${how} is in the ${moonWay(dir)}, and its light lies on ${water} in a road of ${dir.y < 0.2 ? "amber" : "silver"} that ends at ${who}.`;
}
