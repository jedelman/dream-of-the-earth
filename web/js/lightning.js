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
export const CELL_OFF = 65536; // added to cell indices before hashing, so the shader never converts a negative int to uint

import { windKm, KM_PER_DEG } from "./weather.js";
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
    if (f.u >= FLASH_ODDS * flashRate(storm(fx, fz))) continue;
    out.push({ ix, iz, qx: fx, qz: fz, start: slotStart + f.at, ground: f.ground, seed: f.seed, u: f.u });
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
  const lat = qz / KM_PER_DEG;
  let lon = (qx + windSign(lat) * windKm(unix)) / (KM_PER_DEG * Math.cos((lat * Math.PI) / 180));
  lon = lon0 + ((((lon - lon0 + 180) % 360) + 360) % 360) - 180;
  return { lat, lon };
}

