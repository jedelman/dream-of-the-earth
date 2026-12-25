// Moonlight on water (12-22) and on the land (12-23, below). The Moon in the sky is the real one, with its real phase; now the sea, lakes and rivers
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

// ---- On the land (12-23) ----
/** The Moon's light, as linear RGB: amber when it's low, silver when it's up, and on the land a cold blue (what eyes, and
 *  films, make of moonlight; silver there looked like an overcast day). land: how strong a full Moon is as a directional
 *  light on the land (the Sun's is about 2.35). cloud: how bright it makes a cloud (the Sun: 1.07). */
export const MOONLIGHT = { low: [1, 0.72, 0.42], high: [0.86, 0.92, 1], blue: [0.42, 0.62, 1], land: 0.62, cloud: 0.42 };
/** The night sky's own light on the land (main.js's hemisphere light), and how much of a spot's light a cloud's shadow
 *  takes at its darkest (the sky shader). */
export const NIGHT_SKY = 0.45, SHADOW = 0.42;
/** Its colour by the sine of its altitude, toward `high` (silver, or MOONLIGHT.blue for the land). */
export const moonTint = (y, high = MOONLIGHT.high) => { const k = smoothstep(0.02, 0.35, y); return MOONLIGHT.low.map((v, i) => v + (high[i] - v) * k); };

/**
 * What the Moon gives the world around you, 0..1: { aloft (above the clouds, so on the clouds), land (under them) }.
 * Takes what moonOnWater does. Thick cloud takes most of it from the land, not all: an overcast full Moon still shows.
 */
export function moonOnLand({ y, lit, sunAlt, cover = 0 }) {
  const aloft = phaseLight(lit) * smoothstep(-3, -10, sunAlt) * smoothstep(-0.01, 0.12, y);
  return { aloft, land: aloft * (1 - 0.75 * smoothstep(0.35, 0.85, cover)) };
}

/**
 * The one light the clouds are lit by and cast shadows from: the Sun, or on a dark night the Moon. { moon (whether it's
 * the Moon), level (how bright), shade (how strong the shadows on the ground are, 0..1) }. The Sun's last glow fades to
 * nothing before the light changes hands, so nothing jumps. day: 0..1; aloft and land: moonOnLand's; y: the sine of the
 * Moon's altitude. A shadow takes only
 * the Moon's share of the light, so under thick cloud, where little of it reaches the land, there's little to take.
 */
export function cloudLight(sunAlt, day, { aloft, land }, y = 1) {
  const sun = 0.12 + 0.95 * day, over = smoothstep(-5, -7, sunAlt) * smoothstep(0, 0.04, aloft);
  if (over < 1) return { moon: false, level: sun * (1 - over), shade: Math.min(1, Math.max(0, (sunAlt + 1) / 4)) * day };
  const took = smoothstep(-7, -11, sunAlt), its = MOONLIGHT.land * land * Math.max(0, y);
  // The shader darkens the picture as shown (sRGB, roughly the 2.2th root of the light), so the share is taken there.
  const most = (1 - (NIGHT_SKY / (NIGHT_SKY + its)) ** (1 / 2.2)) / SHADOW;
  return { moon: true, level: MOONLIGHT.cloud * (aloft - 0.04) * took, shade: took * smoothstep(0.04, 0.3, aloft) * Math.min(1, most) };
}

const POINTS = ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"];
/** The way to the Moon in words, from its local direction (x east, z south). */
export const moonWay = (dir) => POINTS[Math.round((((Math.atan2(dir.x, -dir.z) * 180) / Math.PI + 360) % 360) / 45) % 8];
const moonName = (lit, waxing) => (lit > 0.97 ? "The full Moon" : lit > 0.6 ? `The Moon, ${waxing ? "nearly" : "a little past"} full,` : lit > 0.4 ? "The half Moon" : "The thin Moon");
/** Said once a night: the Moon's road over this water. water: "the sea", "Lake Geneva"; who: your creature's name. */
export function moonLine({ lit, waxing, dir, water, who }) {
  return `${moonName(lit, waxing)} is in the ${moonWay(dir)}, and its light lies on ${water} in a road of ${dir.y < 0.2 ? "amber" : "silver"} that ends at ${who}.`;
}
/** Said once a night: the land by moonlight. cover: the cloud about, 0..1 (its shadows are named when there are some). */
export function moonLandLine({ lit, waxing, dir, cover = 0 }) {
  const where = dir.y > 0.94 ? "almost overhead" : `${dir.y < 0.2 ? "low " : dir.y > 0.7 ? "high " : ""}in the ${moonWay(dir)}`;
  return `${moonName(lit, waxing)} is ${where}, and the land lies ${dir.y < 0.2 ? "dim and amber" : "blue and silver"} under it${cover > 0.15 && cover < 0.6 ? ", with the shadows of the clouds sliding over it" : ""}.`;
}

// ---- From orbit (12-25) ----
/** On the globe: how strong a full Moon's light is on the night side (the Sun's there is 2.4), how bright the pool of it
 *  on the sea is, and how spread that pool (the cosine's power: higher is smaller). */
export const MOON_GLOBE = { land: 0.8, pool: 0.6, tight: 26 };
/** The Moon's light on the night side, 0..1, by how much of it is lit. */
export const moonOnGlobe = (lit) => phaseLight(lit);

const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/**
 * What the Moon does to the globe as you see it: { light (how strongly it lights the night there, 0..1), pool (whether
 * its light's pool on the sea is on the side facing you, in the dark) }. eye: the camera (Earth radii from the middle,
 * [x, y, z]); moon, sun: unit vectors from the Earth's middle; lit: how much of the Moon is lit; sea: (unit vector) =>
 * whether it's sea there.
 */
export function moonFromOrbit({ eye, moon, sun, lit, sea = () => true }) {
  const up = Math.hypot(...eye), at = eye.map((v) => v / up), dark = smoothstep(0, -0.2, dot3(at, sun));
  const light = moonOnGlobe(lit) * dark * smoothstep(0, 0.35, dot3(at, moon));
  // The pool is where the ground's up leans halfway between the eye and the Moon; the eye's near, so close in on it.
  let n = at;
  for (let k = 0; k < 24; k++) {
    const e = eye.map((v, i) => v - n[i]), el = Math.hypot(...e), h = e.map((v, i) => v / el + moon[i]), hl = Math.hypot(...h) || 1;
    const m = h.map((v, i) => 0.5 * (v / hl) + 0.5 * n[i]), ml = Math.hypot(...m) || 1;
    n = m.map((v) => v / ml);
  }
  const seen = dot3(n, eye) > 1.02 && dot3(n, moon) > 0.05 && dot3(n, sun) < -0.12;
  return { light, pool: light > 0.2 && seen && !!sea(n) };
}
const degrees = (v, pos, neg) => { const d = Math.round(Math.abs(v)); return d ? `${d}° ${v > 0 ? pos : neg}` : "0°"; };
/** Said once a night from orbit. under: where the Moon is overhead { lat, lon }; pool: its light is on a sea you can see. */
export function moonGlobeLine({ lit, waxing, under, pool }) {
  return `${moonName(lit, waxing)} stands over ${degrees(under.lat, "north", "south")}, ${degrees(under.lon, "east", "west")}, and from up here the night side lies blue under it${pool ? ", with its light in a silver pool on the sea" : ""}.`;
}
