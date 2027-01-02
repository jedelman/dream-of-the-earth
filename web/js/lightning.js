// Lightning (12-16, overnight; the 12-15 log's "Next": "lightning in night storms (it would make tonight's work visible
// in the dark)"). Every storm the sky grows (tropical cells, sea-breeze lines, summit caps, big lakes at night) flickers
// with lightning: now and then a cell of it lights up from inside, and some of the flashes come down to the ground as a
// bolt. Then the thunder, late by the distance (sound covers about a kilometre in three seconds).
//
// The flashes are computed, not random: the storm's air is cut into cells BOLT_CELL_KM across (riding the wind with the
// clouds), and the real clock into slots FLASH_SLOT seconds long. A hash of (cell, slot) decides whether that cell
// flashes in that slot, when, where in the cell and whether it strikes the ground. So everyone under the same storm sees
// the same flash at the same moment. The sky shader mirrors this (it hashes the same way, in 32-bit integers); main.js
// uses it for the bolts, the thunder and the log.

export const BOLT_CELL_KM = 6; // each cell of a storm keeps its own lightning
export const FLASH_SLOT = 3; // seconds; a cell flashes at most once a slot (3600 is a whole number of slots)
export const FLASH_ODDS = 0.22; // the chance a cell at full storm flashes in a slot: about one flash every 14 s
export const STORM_FLASH = [0.45, 0.85]; // storm strength where flashes begin, and where they come at the full rate
export const FLASH_LEN = 0.7; // seconds a flash (its flickers) lasts
export const GROUND_ODDS = 0.35; // the share of flashes that strike the ground (the rest stay in the cloud)
export const SOUND_KM_S = 0.343; // the speed of sound, km a second
export const THUNDER_KM = 20; // thunder is heard out to about here
export const CRAWL_STORM = 0.7; // storm strength from which a flash in the cloud may run out along its base as a crawler
export const CRAWL_ODDS = 0.4; // the share of those in-cloud flashes that crawl
export const CRAWL_KM = [7, 24]; // how far a crawler runs, km
export const CRAWL_GROW = 0.35; // seconds it takes to branch out to its full length
export const CELL_OFF = 65536; // added to cell indices before hashing, so the shader never converts a negative int to uint

import { windKm, northKm, KM_PER_DEG } from "./weather.js";
import { windSign } from "./cloudfield.js";

const smoothstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** A 32-bit integer hash of three integers (the sky shader's hash3, bit for bit). */
export function hash3(a, b, c) {
  let h = (Math.imul(a | 0, 0x8da6b343) ^ Math.imul(b | 0, 0xd8163841) ^ Math.imul(c | 0, 0xcb1ab31f)) >>> 0;
  h ^= h >>> 16; h = Math.imul(h, 0x7feb352d) >>> 0;
  h ^= h >>> 15; h = Math.imul(h, 0x846ca68b) >>> 0;
  h ^= h >>> 16;
  return h >>> 0;
}

/** The slot a moment falls in (the shader counts within the hour, as its clock does). */
export const slotOf = (unixSeconds) => Math.floor((((unixSeconds % 3600) + 3600) % 3600) / FLASH_SLOT);

/** How often a storm this strong flashes, 0..1 of the full rate. */
export const flashRate = (storm) => smoothstep(STORM_FLASH[0], STORM_FLASH[1], storm);

/**
 * Cell (ix, iz)'s flash in a slot, or null: { u (its draw, 0..1), at (seconds into the slot it starts), px, pz (where in
 * the cell, 0..1 each, kept off the edges), ground (whether it strikes), seed }. A storm of strength s flashes when
 * u < FLASH_ODDS * flashRate(s).
 */
export function flashIn(ix, iz, slot) {
  const h = hash3(ix + CELL_OFF, iz + CELL_OFF, slot);
  const u = (h & 0xffff) / 65536;
  if (u >= FLASH_ODDS) return null;
  const h2 = hash3(ix + CELL_OFF + 911, iz + CELL_OFF - 353, slot);
  return {
    u,
    at: (((h >>> 16) & 0xff) / 256) * (FLASH_SLOT - FLASH_LEN),
    px: 0.3 + 0.4 * ((h2 & 0xff) / 256),
    pz: 0.3 + 0.4 * (((h2 >>> 8) & 0xff) / 256),
    ground: ((h2 >>> 16) & 0xff) / 256 < GROUND_ODDS,
    seed: h2,
  };
}

/** How bright a flash is dt seconds after it starts, 0..1: a stroke and two return strokes, fading. */
export function flashGlow(dt) {
  if (dt < 0 || dt > FLASH_LEN) return 0;
  const p = (t0, k) => (dt >= t0 ? Math.exp(-(dt - t0) * k) : 0);
  return Math.min(1, p(0, 18) + 0.8 * p(0.13, 22) + 0.6 * p(0.31, 14));
}

/** The cell an air point (km) is in. */
export const cellOf = (qx, qz) => [Math.floor(qx / BOLT_CELL_KM), Math.floor(qz / BOLT_CELL_KM)];

/**
 * The flashes starting in the cells within `km` of an air point (qx, qz) during the slot of `unix`: for each,
 * { ix, iz, qx, qz (its place in the air, km), start (unix seconds), ground, seed, u }. storm(qx, qz) is the storm
 * strength there; a flash happens only where the storm is strong enough for it.
 */
export function flashesNear(qx, qz, km, unix, storm) {
  const out = [], slot = slotOf(unix), slotStart = unix - ((((unix % 3600) + 3600) % 3600) - slot * FLASH_SLOT);
  const [cx, cz] = cellOf(qx, qz), n = Math.ceil(km / BOLT_CELL_KM);
  for (let iz = cz - n; iz <= cz + n; iz++) for (let ix = cx - n; ix <= cx + n; ix++) {
    const f = flashIn(ix, iz, slot);
    if (!f) continue;
    const fx = (ix + f.px) * BOLT_CELL_KM, fz = (iz + f.pz) * BOLT_CELL_KM;
    if (Math.hypot(fx - qx, fz - qz) > km) continue;
    const s = storm(fx, fz);
    if (f.u >= FLASH_ODDS * flashRate(s)) continue;
    out.push({ ix, iz, qx: fx, qz: fz, start: slotStart + f.at, ground: f.ground, seed: f.seed, u: f.u, crawl: crawls(f, s) });
  }
  return out;
}

/** Seconds from a flash to its thunder, at d km. */
export const thunderDelay = (km) => km / SOUND_KM_S;

/**
 * A bolt's path from the cloud base down to the ground, as points [dx, y, dz] in metres (dx, dz from where it lands),
 * jagged and leaning, with a fork or two; seeded by the flash, so everyone sees the same bolt.
 * Returns { main: [[x, y, z], ...], forks: [[[x, y, z], ...], ...] }.
 */
export function boltPath(seed, top, bottom) {
  let s = seed >>> 0;
  const r = () => { s = hash3(s, 0x51ed, 0x2c1b); return s / 4294967296; };
  const steps = 14, main = [];
  const lean = [(r() - 0.5) * 900, (r() - 0.5) * 900];
  let x = lean[0], z = lean[1];
  for (let i = 0; i <= steps; i++) {
    const k = i / steps, y = top + (bottom - top) * k;
    if (i === steps) { x = 0; z = 0; } else if (i > 0) { x += (r() - 0.5) * 320 - lean[0] / steps; z += (r() - 0.5) * 320 - lean[1] / steps; }
    main.push([x, y, z]);
  }
  const forks = [];
  const nf = 1 + Math.floor(r() * 2);
  for (let f = 0; f < nf; f++) {
    const from = 2 + Math.floor(r() * (steps - 6));
    let [fx, fy, fz] = main[from];
    const dir = [(r() - 0.5) * 2, (r() - 0.5) * 2], len = 3 + Math.floor(r() * 3), fork = [[fx, fy, fz]];
    for (let i = 0; i < len; i++) {
      fx += dir[0] * 180 + (r() - 0.5) * 160; fz += dir[1] * 180 + (r() - 0.5) * 160; fy += ((bottom - top) / steps) * 0.9;
      fork.push([fx, fy, fz]);
    }
    forks.push(fork);
  }
  return { main, forks };
}

/** The log's words for lightning seen with its thunder, d km away (i picks a wording). */
export function lightningLine(km, i = 0) {
  const sec = Math.max(1, Math.round(thunderDelay(km))), secs = sec === 1 ? "one second" : `${sec} seconds`;
  const where = km < 1.5 ? "right overhead" : `about ${Math.round(km)} km off`;
  const lines = [
    `Lightning, ${where}: ${secs} from the flash to the thunder, and every three seconds is a kilometre.`,
    `A storm is close enough to hear: the thunder came ${secs} after the flash, so it's ${where}.`,
  ];
  return lines[((i % lines.length) + lines.length) % lines.length];
}

/** The place (lat, lon) of an air point qx, qz (km) at a moment, near lon0 (the inverse of airKm). */
export function placeOfAir(qx, qz, unix, lon0) {
  const lat = (qz + northKm(unix)) / KM_PER_DEG;
  let lon = (qx + windSign(lat) * windKm(unix)) / (KM_PER_DEG * Math.cos((lat * Math.PI) / 180));
  lon = lon0 + ((((lon - lon0 + 180) % 360) + 360) % 360) - 180;
  return { lat, lon };
}


// Spider lightning (12-21, overnight; the 12-16 lightning's own "Not true to life": "there are no cloud-to-cloud spider
// strokes"). In a strong storm some of the flashes that stay in the cloud run out sideways along its underside instead:
// a crawler, branching like a spider's legs across many kilometres of sky in a fraction of a second. Which flashes crawl,
// which way and how far all come from the flash's own hash, so everyone under the storm sees the same one.

/** Whether a flash (from flashIn) in a storm this strong is a crawler. Never a ground strike. */
export function crawls(f, storm) {
  if (!f || f.ground || storm < CRAWL_STORM) return false;
  return ((f.seed >>> 24) & 0xff) / 256 < CRAWL_ODDS;
}

/**
 * A crawler's path along the cloud base at height y (metres), from where its flash starts: a long main channel that
 * wanders but keeps its heading, and legs branching off it, some forking again. Each segment carries `t`, how far along
 * the spread it is (0..1), so it can be drawn growing outward. Points are [dx, y, dz] in metres from the flash.
 * Returns { segs: [{ a: [x, y, z], b: [x, y, z], t }], km (its straight-line reach), heading (radians: 0 east, π/2 north) }.
 */
export function crawlerPath(seed, y) {
  let s = (seed ^ 0x9e3779b9) >>> 0;
  const r = () => { s = hash3(s, 0x7a3d, 0x1f4b); return s / 4294967296; };
  const len = CRAWL_KM[0] + (CRAWL_KM[1] - CRAWL_KM[0]) * r() * r(); // most are short; now and then a long one
  const heading = r() * Math.PI * 2, steps = 22, step = (len * 1000) / steps, segs = [];
  // One channel: n steps of length len from p, heading h, wandering by `wiggle` radians a step, starting at spread t0
  // and reaching t1. Returns its points.
  const channel = (p, h, n, len, wiggle, t0, t1) => {
    const pts = [p];
    let [x, yy, z] = p;
    for (let i = 1; i <= n; i++) {
      h += (r() - 0.5) * wiggle;
      x += Math.cos(h) * len; z -= Math.sin(h) * len; // the local frame: x east, z south
      yy = y + (r() - 0.5) * 260; // it hugs the base, a little above and below
      const q = [x, yy, z];
      segs.push({ a: pts[pts.length - 1], b: q, t: t0 + ((t1 - t0) * i) / n });
      pts.push(q);
    }
    return pts;
  };
  const main = channel([0, y, 0], heading, steps, step, 0.45, 0, 1);
  // Legs: off the main channel at an angle, shorter, and some fork again.
  const legs = 4 + Math.floor(r() * 5);
  for (let l = 0; l < legs; l++) {
    const at = 1 + Math.floor(r() * (steps - 3)), side = r() < 0.5 ? -1 : 1;
    const h = heading + side * (0.5 + r() * 0.8), n = 3 + Math.floor(r() * 6), t0 = at / steps, t1 = Math.min(1, t0 + (n / steps) * 0.9);
    const leg = channel(main[at], h, n, step * (0.6 + r() * 0.4), 0.9, t0, t1);
    if (r() < 0.5 && leg.length > 3) {
      const k = 1 + Math.floor(r() * (leg.length - 2)), tk = t0 + ((t1 - t0) * k) / n; // when the spread reaches leg[k]
      channel(leg[k], h - side * (0.6 + r() * 0.6), 2 + Math.floor(r() * 3), step * 0.6, 1, tk, Math.min(1, tk + 0.15));
    }
  }
  const end = main[main.length - 1]; // where it ended up, after its wandering
  return { segs, km: Math.hypot(end[0], end[2]) / 1000, heading: Math.atan2(-end[2], end[0]) };
}

/** How much of a crawler has spread dt seconds after its flash starts, 0..1. */
export const crawlSpread = (dt) => (dt <= 0 ? 0 : Math.min(1, dt / CRAWL_GROW));

const COMPASS = ["east", "north-east", "north", "north-west", "west", "south-west", "south", "south-east"];
/** The compass word for a heading (radians, 0 = east, counter-clockwise toward north). */
export const compassWord = (h) => COMPASS[((Math.round(h / (Math.PI / 4)) % 8) + 8) % 8];

/** The log's words for a crawler seen km away, running `len` km toward a heading (i picks a wording). */
export function crawlerLine(km, len, heading, i = 0) {
  const where = km < 3 ? "overhead" : `about ${Math.round(km)} km off`, run = Math.round(len), way = compassWord(heading);
  const lines = [
    `Spider lightning ${where}: it ran ${run} km ${way} along the underside of the storm, legs branching off it, and never touched the ground.`,
    `A crawler, ${where}: lightning raced ${run} km ${way} across the cloud base, branching as it went.`,
  ];
  return lines[((i % lines.length) + lines.length) % lines.length];
}
