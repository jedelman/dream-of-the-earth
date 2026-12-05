// The weather, as a pure function of place and the real clock, so every player
// sees the same sky. A tileable noise field rides on the prevailing winds; the
// latitude's circulation cell sets how much of it is cloud (wet doldrums, clear
// subtropical highs, cloudy storm tracks), and the strongest cells in the
// tropics tower into storms that rain. The sky shader computes exactly this;
// this copy is for tests and for anything in the game that wants to know.
import { makeWeather, sampleWrap2 } from "./skynoise.js";
import { windSign, cloudiness, WIND } from "./cloudfield.js";

export const WEATHER_SIZE = 256;
export const WEATHER_KM = [700, 130]; // the field repeats every 700 km, with detail every 130 km
export const CLOUD_BASE = 1500; // metres
export const KM_PER_DEG = 111.32;

let field = null;
/** The weather field (made once). */
export const weatherField = () => (field ??= makeWeather(WEATHER_SIZE));

/** Kilometres the air has moved with the wind by unix time (wrapped every 40,000 km). */
export const windKm = (unixSeconds) => ((WIND * unixSeconds) / 1000) % 40000;

/** Where a place sits in the drifting air, in km. */
export function airKm(lat, lon, unixSeconds) {
  return [lon * KM_PER_DEG * Math.cos((lat * Math.PI) / 180) - windSign(lat) * windKm(unixSeconds), lat * KM_PER_DEG];
}

const smoothstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// Orography: air pushed up a windward slope cools into cloud and, on big slopes, rain;
// air sinking down the lee side clears; and downwind of a high barrier the air has
// already rained out, so a rain shadow stretches far beyond it. Along the prevailing
// wind: "lift" is how much the broad land rises into the wind (over 12 km, or the
// broad slope over 40 km, unless it's going downhill right here); "barrier" is how much
// higher the highest land 12-100 km upwind was.
export const UPWIND_M = [12000, 40000, 70000, 100000];
export const OROGRAPHY_M = 7650; // the terrain texture's range: 30 m steps in a byte
export function orographic(cover, storm, lift, barrier = 0) {
  let c = Math.min(1, cover + 0.5 * smoothstep(100, 1200, lift));
  c *= 1 - 0.85 * smoothstep(100, 1200, -lift);
  c *= 1 - 0.6 * smoothstep(600, 2000, barrier);
  const s = Math.min(1, storm + 0.7 * smoothstep(500, 1800, lift) * c) * (1 - smoothstep(600, 2000, barrier));
  return { cover: c, storm: s };
}

// Lenticular clouds: when stable, moist air flows over a mountain range it rises and
// falls in standing waves downwind, and where a wave crests a smooth lens of cloud
// forms and stays put while the wind blows through it. "crest" is the highest broad
// land from here to 40 km upwind, "low" the lowest of here and 70-100 km upwind, so a
// range standing 0.8-2 km above its plains raises them; "moist" (0..1, its own slow
// field on the wind) decides which days have them; storms and overcast hide them.
// The waves are fixed to the ground, every LENS_KM along the wind, a pile of plates
// above the summits: one lens LENS_UP[0] over the crest, a thinner one over it on big days.
export const LENS_KM = 16;
export const LENS_UP = [2200, 3300];
export const LENS_HALF = [380, 260]; // half-thickness of each plate at its fullest (m)
export const LENS_C = 0.7; // a lens fills the wave's top where cos(phase) > this: ~a quarter of each wave
export const LENS_FOOT = [0.46, 0.64]; // the sky shader's noise threshold that breaks the bands into lenses
export function lensStrength(crest, low, moist, cover, storm) {
  return smoothstep(800, 2000, crest - low) * smoothstep(0.42, 0.62, moist) * (1 - storm) * (1 - 0.8 * smoothstep(0.6, 0.9, cover));
}
/**
 * Lens density (0..1) at a height: `along` is km along the ground in the wind's
 * direction (the waves don't drift), `foot` (0..1) breaks the bands into separate lenses.
 */
export function lensAt(strength, crest, along, foot, alt) {
  if (strength < 0.01) return 0;
  const s = ((Math.cos((2 * Math.PI * along) / LENS_KM) - LENS_C) / (1 - LENS_C)) * foot * strength;
  if (s <= 0) return 0;
  const k1 = LENS_HALF[0] * s - Math.abs(alt - crest - LENS_UP[0]);
  const k2 = LENS_HALF[1] * s * smoothstep(0.5, 1, strength) - Math.abs(alt - crest - LENS_UP[1]);
  return smoothstep(0, 60, Math.max(k1, k2));
}

// Sea breezes: on a sunny day the land warms faster than the sea, the warm air rises,
// and cool sea air flows in under it. Where it meets the land's air, a few km to a few
// tens of km inland, the air is pushed up into a line of cumulus that creeps inland
// through the afternoon (the sea-breeze front); behind it the sea air is cool and clear,
// and over the coastal sea the air sinks and clears. At night the land cools first and a
// weaker land breeze runs out to sea, with a line of cloud just offshore before dawn.
// By local solar time and how high the sun gets at noon, so it's strongest in summer and
// in the tropics, faint in a high-latitude winter. "coast" is the signed distance to the
// shore in km (land +, sea -); BREEZE_FAR km is "far from any coast".
export const BREEZE_FAR = 64;
/** The sun's declination (degrees) on a unix time: a cosine through the year, good to ~1°. */
export const declination = (unixSeconds) => -23.44 * Math.cos((2 * Math.PI * (((unixSeconds / 86400) % 365.2422) + 10)) / 365.2422);
/**
 * The breeze over a place: { day (0..1, the sea breeze), front (km inland its line has
 * reached), night (0..1, the land breeze) }.
 */
export function seaBreeze(lat, lon, unixSeconds) {
  const hour = ((((unixSeconds / 3600 + lon / 15) % 24) + 24) % 24); // local solar time
  const noonSun = Math.cos(((lat - declination(unixSeconds)) * Math.PI) / 180); // sine of the noon sun's height
  const season = smoothstep(0.35, 0.85, noonSun);
  const day = season * smoothstep(9.5, 13, hour) * (1 - smoothstep(17.5, 20, hour));
  const night = 0.6 * season * (hour < 12 ? 1 - smoothstep(6, 9, hour) : smoothstep(21, 24, hour));
  return { day, front: 3 + 37 * smoothstep(10, 18, hour), night };
}
/**
 * What the breeze does to the cover at `coast` km from the shore: { add, mul, line }.
 * line (0..1) is how much of a convergence line sits here (it can grow storms in warm air).
 */
export function breezeCover(coast, b) {
  if (coast <= -BREEZE_FAR) return { add: 0, mul: 1, line: 0 };
  const line = coast > 0 ? b.day * Math.exp(-(((coast - b.front) / 7) ** 2)) : 0;
  const offshore = coast < 0 ? b.night * Math.exp(-(((coast + 12) / 6) ** 2)) : 0;
  let mul = 1;
  if (coast > 0) mul -= 0.55 * b.day * (1 - smoothstep(b.front - 9, b.front - 3, coast)); // the cool sea air behind the front
  else mul -= 0.5 * b.day * (1 - smoothstep(25, 45, -coast)); // sinking over the coastal sea
  return { add: 0.5 * line + 0.3 * offshore, mul, line };
}

/** Cover and storm with the breeze at `coast` km from the shore; in warm air the line grows storms, in cells. */
export function breezed(cover, storm, lat, coast, b, cell = 1) {
  const k = breezeCover(coast, b);
  const c = Math.min(1, cover * k.mul + k.add);
  const warm = 1 - smoothstep(28, 40, Math.abs(lat));
  return [c, Math.min(1, storm * k.mul + 0.6 * k.line * smoothstep(0.55, 0.9, c) * warm * cell)];
}

/**
 * The weather over a place: { n, cover (0..1), storm (0..1), base (m), top (m) }, and
 * with `broad`, the lenticulars: lens (strength 0..1) and crest (m).
 * broad(lat, lon), if given, is the broad (~15 km smoothed) land height there in metres;
 * coast(lat, lon), if given too, the signed distance to the shore in km (land +, sea -), for the breezes.
 */
export function weatherAt(lat, lon, unixSeconds, broad = null, coast = null) {
  const [qx, qz] = airKm(lat, lon, unixSeconds);
  const f = weatherField();
  const n = 0.65 * sampleWrap2(f, WEATHER_SIZE, qx / WEATHER_KM[0], qz / WEATHER_KM[0]) + 0.35 * sampleWrap2(f, WEATHER_SIZE, qx / WEATHER_KM[1] + 0.37, qz / WEATHER_KM[1] + 0.37);
  const c = cloudiness(lat);
  let cover = smoothstep(1 - c - 0.1, 1 - c + 0.3, n);
  const tropic = 1 - smoothstep(12, 25, Math.abs(lat));
  // Storms come in cells ~10 km across within the stormy patches.
  const cell = smoothstep(0.45, 0.75, sampleWrap2(f, WEATHER_SIZE, qx / 37 + 0.71, qz / 37 + 0.71));
  let storm = (smoothstep(0.7, 0.88, n) * tropic * 0.9 + smoothstep(0.8, 0.95, n) * (1 - tropic) * 0.5) * cell;
  if (!broad) return { n, cover, storm, base: CLOUD_BASE, top: CLOUD_BASE + 1200 + 2800 * cover + 6000 * storm };
  if (coast) [cover, storm] = breezed(cover, storm, lat, coast(lat, lon), seaBreeze(lat, lon, unixSeconds), cell);
  const here = Math.max(0, broad(lat, lon));
  const up = UPWIND_M.map((m) => Math.max(0, broad(lat, lon - (windSign(lat) * m) / (KM_PER_DEG * 1000 * Math.cos((lat * Math.PI) / 180)))));
  const local = here - up[0];
  const o = orographic(cover, storm, local < 0 ? local : Math.max(local, 0.6 * (here - up[1])), Math.max(...up) - here);
  const base = CLOUD_BASE + here; // the base rides the broad land; peaks poke up into it
  const crest = Math.max(here, up[0], up[1]);
  const moist = sampleWrap2(f, WEATHER_SIZE, qx / WEATHER_KM[0] + 0.19, qz / WEATHER_KM[0] + 0.53);
  const lens = lensStrength(crest, Math.min(here, up[2], up[3]), moist, o.cover, o.storm);
  return { n, cover: o.cover, storm: o.storm, base, top: base + 1200 + 2800 * o.cover + 6000 * o.storm, lens, crest };
}

/**
 * The terrain the sky shader reads: size² texels over a square `span` metres wide
 * from (x0, z0) in a world frame, four bytes each: height and broad (blurred ~15 km)
 * height, in 30 m steps; the signed distance to the shore (land +, sea -) in half-km
 * steps around 128 (so ±BREEZE_FAR km); and 255. Returns { data, min, max } (broad heights, metres).
 */
export function makeOrography(heightAt, x0, z0, span, size = 128) {
  const h = new Float32Array(size * size), cell = span / (size - 1);
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) h[j * size + i] = Math.max(0, heightAt(x0 + i * cell, z0 + j * cell));
  const R = Math.max(1, Math.round(7500 / cell)); // blur radius: ±7.5 km
  const tmp = new Float32Array(size * size), broadH = new Float32Array(size * size);
  const blur = (src, dst, dx, dy) => {
    for (let j = 0; j < size; j++)
      for (let i = 0; i < size; i++) {
        let sum = 0, n = 0;
        for (let k = -R; k <= R; k++) {
          const ii = i + k * dx, jj = j + k * dy;
          if (ii >= 0 && jj >= 0 && ii < size && jj < size) { sum += src[jj * size + ii]; n++; }
        }
        dst[j * size + i] = sum / n;
      }
  };
  blur(h, tmp, 1, 0);
  blur(tmp, broadH, 0, 1);
  const coast = coastKm(h, size, cell / 1000);
  const data = new Uint8Array(size * size * 4);
  let min = Infinity, max = 0;
  for (let k = 0; k < size * size; k++) {
    data[k * 4] = Math.min(255, Math.round(h[k] / 30));
    data[k * 4 + 1] = Math.min(255, Math.round(broadH[k] / 30));
    data[k * 4 + 2] = Math.max(0, Math.min(255, Math.round(128 + 2 * coast[k])));
    data[k * 4 + 3] = 255;
    min = Math.min(min, broadH[k]); max = Math.max(max, broadH[k]);
  }
  return { data, min, max };
}

/**
 * Signed distance to the shore (km, land +, sea -, within ±BREEZE_FAR) for each cell of a
 * size² height grid (land where the height is above 0), by a two-pass chamfer transform
 * (steps of 1 and √2 cells, good to a few per cent). With no sea in the grid, all land is far.
 */
export function coastKm(h, size, cellKm) {
  const dist = (isFrom) => {
    const d = new Float32Array(size * size);
    for (let k = 0; k < d.length; k++) d[k] = isFrom(k) ? 0 : 1e9;
    const R2 = Math.SQRT2;
    const relax = (k, i, j, di, dj, w) => {
      const ii = i + di, jj = j + dj;
      if (ii < 0 || jj < 0 || ii >= size || jj >= size) return;
      const v = d[jj * size + ii] + w;
      if (v < d[k]) d[k] = v;
    };
    for (let j = 0; j < size; j++)
      for (let i = 0; i < size; i++) {
        const k = j * size + i;
        relax(k, i, j, -1, 0, 1); relax(k, i, j, 0, -1, 1); relax(k, i, j, -1, -1, R2); relax(k, i, j, 1, -1, R2);
      }
    for (let j = size - 1; j >= 0; j--)
      for (let i = size - 1; i >= 0; i--) {
        const k = j * size + i;
        relax(k, i, j, 1, 0, 1); relax(k, i, j, 0, 1, 1); relax(k, i, j, 1, 1, R2); relax(k, i, j, -1, 1, R2);
      }
    return d;
  };
  const toSea = dist((k) => !(h[k] > 0)), toLand = dist((k) => h[k] > 0);
  const out = new Float32Array(size * size);
  for (let k = 0; k < out.length; k++) {
    const v = h[k] > 0 ? (toSea[k] - 0.5) * cellKm : -(toLand[k] - 0.5) * cellKm;
    out[k] = Math.max(-BREEZE_FAR, Math.min(BREEZE_FAR, v));
  }
  return out;
}
