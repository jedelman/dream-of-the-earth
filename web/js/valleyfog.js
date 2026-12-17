// Valley fog at dawn (12-17, overnight): on a clear, still night the ground loses its heat to the sky, the air touching
// it cools, and being heavier it slides downhill and pools in the valleys. By the small hours it has cooled to its dew
// point and the hollows fill with fog; at dawn, from a summit, the valleys are a still white sea with the ridges standing
// out of it. Once the sun is well up it burns off. Computed from the elevation the world already has, the clock and the
// sky's cover, so everyone sees the same fog; nothing stored or sent. Pure, so Node can test it; the mesh is fogsheet.js.
import { declination } from "./weather.js";

const smoothstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** The fog's grid: one sample every FOG_CELL metres, out to FOG_REACH from the world's middle each way. */
export const FOG_CELL = 500, FOG_REACH = 36000;
/** How deep a valley must be (its surroundings over its floor, m) for cold air to start pooling in it, and to pool fully. */
export const FOG_POOL = [60, 250];
/** The thickest a pool of fog grows (m above the valley floor), and the share of the valley's depth it fills. */
export const FOG_DEPTH = 260, FOG_FILL = 0.45;
/** How far round a point its valley floor is looked for (m), and how far its surroundings reach (m). */
export const FLOOR_M = 1500, BROAD_M = 8000;
/** Of the nights fog could form in each kind of climate, the share it does (dry air seldom reaches its dew point). */
export const FOG_CHANCE = { wet: 0.7, seasonal: 0.6, arid: 0.2 };

/** Box filters over an n×n grid, along x (dx = 1) or z (dy = 1): the mean or the minimum within ±r cells. */
function pass(src, dst, n, r, dx, dy, op) {
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      let acc = op === "min" ? Infinity : 0, cnt = 0;
      for (let k = -r; k <= r; k++) {
        const ii = i + k * dx, jj = j + k * dy;
        if (ii < 0 || jj < 0 || ii >= n || jj >= n) continue;
        const v = src[jj * n + ii];
        if (op === "min") { if (v < acc) acc = v; } else { acc += v; cnt++; }
      }
      dst[j * n + i] = op === "min" ? acc : acc / cnt;
    }
}
const filter = (src, n, r, op) => { const a = new Float32Array(n * n), b = new Float32Array(n * n); pass(src, a, n, r, 1, 0, op); pass(a, b, n, r, 0, 1, op); return b; };

/**
 * Where fog can pool round a world's middle: groundAt(x, z) is the land's (or a lake's) top in metres, or null/≤0 for
 * the sea. Returns { n, cell, x0, ground, floor, depth } on an n×n grid from (x0, x0): each sample's ground, the floor of
 * the valley it's in (smoothed), and how thick the fog there grows at its fullest (0 where no valley holds it).
 */
export function fogField(groundAt, reach = FOG_REACH, cell = FOG_CELL) {
  const n = Math.round((2 * reach) / cell) + 1, x0 = -reach;
  const ground = new Float32Array(n * n), sea = new Uint8Array(n * n);
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const h = groundAt(x0 + i * cell, x0 + j * cell);
      if (h == null || !(h > 0)) { sea[j * n + i] = 1; ground[j * n + i] = 0; } else ground[j * n + i] = h;
    }
  // The valley floor: the lowest ground near each point, smoothed so the fog's top is a gentle surface, not steps.
  const floor = filter(filter(ground, n, Math.max(1, Math.round(FLOOR_M / cell)), "min"), n, 2, "mean");
  const broad = filter(ground, n, Math.max(1, Math.round(BROAD_M / cell)), "mean");
  const depth = new Float32Array(n * n);
  for (let k = 0; k < n * n; k++) {
    if (sea[k]) continue; // sea fog is another thing
    const valley = broad[k] - floor[k];
    depth[k] = smoothstep(FOG_POOL[0], FOG_POOL[1], valley) * Math.min(FOG_DEPTH, FOG_FILL * valley);
  }
  return { n, cell, x0, ground, floor, depth };
}

/** The fog's top at a local point (m), grown to `grow` (0..1) of its fullest; null where none can pool. Bilinear. */
export function fogTopAt(field, x, z, grow = 1) {
  const { n, cell, x0, floor, depth } = field;
  const fi = (x - x0) / cell, fj = (z - x0) / cell;
  if (!(fi >= 0 && fj >= 0 && fi <= n - 1 && fj <= n - 1)) return null;
  const i = Math.min(n - 2, Math.floor(fi)), j = Math.min(n - 2, Math.floor(fj)), u = fi - i, v = fj - j;
  const at = (a, ii, jj) => a[jj * n + ii];
  const lerp2 = (a) => (at(a, i, j) * (1 - u) + at(a, i + 1, j) * u) * (1 - v) + (at(a, i, j + 1) * (1 - u) + at(a, i + 1, j + 1) * u) * v;
  const d = lerp2(depth);
  return d > 1 ? lerp2(floor) + d * grow : null;
}

/** The thickest fog (m, its top over the ground) within r metres of (x, z) whose top lies below y: what you look down on. */
export function fogBelow(field, x, z, y, grow = 1, r = 8000) {
  const { n, cell, x0, ground, floor, depth } = field;
  const step = Math.max(1, Math.round(1000 / cell));
  const ci = Math.round((x - x0) / cell), cj = Math.round((z - x0) / cell), R = Math.ceil(r / cell);
  let most = 0;
  for (let j = Math.max(0, cj - R); j <= Math.min(n - 1, cj + R); j += step)
    for (let i = Math.max(0, ci - R); i <= Math.min(n - 1, ci + R); i += step) {
      const k = j * n + i;
      if (depth[k] <= 1 || (i - ci) ** 2 + (j - cj) ** 2 > R * R) continue;
      const top = floor[k] + depth[k] * grow;
      if (top < y - 20) most = Math.max(most, top - ground[k]);
    }
  return most;
}

/** The sun's altitude (degrees) at a place and moment, from the local solar time and its declination (good to a degree or two). */
export function sunAltitude(lat, lon, unixSeconds) {
  const hour = (((unixSeconds / 3600 + lon / 15) % 24) + 24) % 24, R = Math.PI / 180;
  const dec = declination(unixSeconds) * R, phi = lat * R, ha = (hour - 12) * 15 * R;
  return Math.asin(Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(ha)) / R;
}

/**
 * How far the fog has grown at a place and moment (0..1), by the clock alone: from about 20:30 local solar time it starts
 * to pool, fullest by 3 in the morning, and it holds till the sun climbs; between 6° and 30° of sun it burns off. In a
 * winter where the sun stays low it lingers into the late morning, and it's gone by half past one whatever the sun does.
 */
export function fogGrow(lat, lon, unixSeconds) {
  const hour = (((unixSeconds / 3600 + lon / 15) % 24) + 24) % 24;
  const since = (hour - 19 + 24) % 24; // hours since 7 in the evening
  const build = smoothstep(1.5, 8, since) * (1 - smoothstep(17.5, 18.5, since));
  return build * (1 - smoothstep(6, 30, sunAltitude(lat, lon, unixSeconds)));
}

/** A small integer hash, the same everywhere. */
function hash3(a, b, c) {
  let h = Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul(b | 0, 0x165667b1) ^ Math.imul(c | 0, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Which night it is at a place (a local solar day that starts at 7 in the evening), so a night's fog keeps to one draw. */
export const fogNight = (lon, unixSeconds) => Math.floor((unixSeconds / 3600 + lon / 15 - 19) / 24);

/**
 * Whether this night is a foggy one at a place (0..1): smooth noise over the land (a few degrees across) drawn afresh each
 * night, against the climate's chance (FOG_CHANCE by moisture regime). The same for everyone.
 */
export function fogLikely(lat, lon, unixSeconds, moisture = "wet") {
  const night = fogNight(lon, unixSeconds), gx = lon / 3, gy = lat / 3;
  const i = Math.floor(gx), j = Math.floor(gy), u = gx - i, v = gy - j;
  const s = (t) => t * t * (3 - 2 * t), su = s(u), sv = s(v);
  const h = (a, b) => hash3(a, b, night);
  const noise = (h(i, j) * (1 - su) + h(i + 1, j) * su) * (1 - sv) + (h(i, j + 1) * (1 - su) + h(i + 1, j + 1) * su) * sv;
  const chance = FOG_CHANCE[moisture] ?? FOG_CHANCE.wet;
  return smoothstep(1 - chance - 0.12, 1 - chance + 0.12, noise);
}

/**
 * How much fog there is this moment at a place (0..1): the clock's grow, tonight's draw, and a clear, still sky (cloud
 * keeps the ground warm, and a storm's wind stirs the air). cover and storm are the sky's there (weatherAt).
 */
export function fogAmount(lat, lon, unixSeconds, cover = 0, storm = 0, moisture = "wet") {
  const grow = fogGrow(lat, lon, unixSeconds);
  if (grow <= 0) return 0;
  return grow * fogLikely(lat, lon, unixSeconds, moisture) * (1 - smoothstep(0.35, 0.8, cover)) * (1 - smoothstep(0.1, 0.4, storm));
}

/**
 * Where you are with the fog: "in" (under its top), "above" (on high ground with fog in the valleys below, within
 * `near` of you), or null. top: the fog's top where you are (null if none pools there); y: your height; below: the most
 * fog anywhere round you (its thickness, m, where it lies under you); amount: fogAmount.
 */
export function fogHere(top, y, below, amount) {
  if (amount < 0.3) return null;
  if (top != null && y < top - 3) return "in";
  if (below >= 40) return "above";
  return null;
}

/** What the log says (kind from fogHere; i: a seed, for the wording). */
export function fogLine(kind, i = 0) {
  const lines = kind === "in"
    ? [
        "Cold air slid down the slopes in the night and pooled here, and the valley has filled with fog. It will lift when the sun is up.",
        "You're down in the valley fog: the night's cold air settled into the hollow, and the sun hasn't burned it off yet.",
      ]
    : [
        "Below you the valleys are full of fog, a still white sea with the ridges standing out of it like islands.",
        "The night's cold air has drained into the valleys and filled them with fog. Up here you're above it, in the clear.",
      ];
  return lines[Math.abs(i) % 2];
}
