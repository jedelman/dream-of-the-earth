// Shooting stars (12-30, overnight). Every dark night a few fall, and on the real showers' nights many, all from one place
// in the sky. Each is a real path through the air about 100 km up, over a real place, falling the way its stream does; so a
// shower's streaks draw back to one point, and are short near it and long away from it, by perspective alone.
//
// Computed, like the lightning: the Earth is cut into cells BAND degrees tall and the real clock into slots SLOT seconds
// long, and a hash of (cell, slot, shower) says whether one falls there then. Everyone nearby sees the same one, each from
// where they stand; nothing is stored or sent. Pure, so Node can test it; the sky shader draws them (METEORS_GLSL).
import { hash3 } from "./lightning.js";
import { sunLongitude } from "./astro.js";
import { skyVector, skyTurn } from "./stars.js";
import { moonWay } from "./moonlight.js";

const DEG = Math.PI / 180, R = 6371;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const smoothstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export const SLOT = 4; // seconds; a cell has at most one meteor of each shower a slot
export const BAND = 1.5; // degrees: a cell is about 167 km each way
export const REACH = 560; // km: further off they're too low and faint to draw
export const DREAM = 3; // how many times more fall here than over the real Earth, for one person watching
export const SPORADIC = 10; // an hour: the ones that belong to no shower, as many as a person sees on a dark night
export const TRAIN = 2.6; // seconds a bright, fast one's trail goes on glowing
export const MOST = 6; // how many the shader draws at once

// The showers you can see at night. peak: when each is at its height in 2027 (it comes back each year as the Sun returns to
// the same longitude); zhr: how many an hour, under a dark sky with the radiant overhead; km: their speed, km a second.
// From NASA's Meteoroid Environment Office's 2027 forecast and science.nasa.gov, and Wikidata (docs/design.md, credits).
// The Orionids' is set north of Betelgeuse, the Leonids' in the Lion's sickle and the Ursids' by Kochab, by hand.
// half: days from the peak to half as many (a rule of thumb, but for the Quadrantids' few hours, which NASA gives).
const S = (key, name, ra, dec, km, zhr, peak, half, by, dust = null) => ({ key, name, v: skyVector(ra, dec), km, zhr, peak: sunLongitude(Date.parse(`2027-${peak}Z`) / 1000), half, by, dust });
export const SHOWERS = [
  S("QUA", "Quadrantids", 230, 49, 41, 120, "01-04T00:48", 0.17, "Boötes", "the asteroid 2003 EH1"),
  S("LYR", "Lyrids", 271, 34, 48, 18, "04-22T06:00", 0.8, "Lyra", "comet Thatcher"),
  S("ETA", "Eta Aquariids", 335, -1, 66, 50, "05-06T22:28", 3, "Aquarius", "Halley's comet"),
  S("SDA", "Southern Delta Aquariids", 342, -16, 42, 20, "07-30T06:52", 4, "Aquarius"),
  S("CAP", "Alpha Capricornids", 310.5, -10, 23, 3, "07-31T10:41", 4, "Capricornus"),
  S("PER", "Perseids", 47, 58, 61, 100, "08-13T20:20", 1.4, "Perseus", "comet Swift-Tuttle"),
  S("DRA", "Draconids", 262, 54, 20, 3, "10-09T08:20", 0.3, "Draco"),
  S("ORI", "Orionids", 91, 15, 66, 20, "10-22T06:00", 3, "Orion", "Halley's comet"),
  S("LEO", "Leonids", 154, 21, 70, 15, "11-17T12:00", 1, "Leo", "comet Tempel-Tuttle"),
  S("GEM", "Geminids", 113, 32, 35, 150, "12-14T19:13", 1, "Gemini", "the asteroid Phaethon"),
  S("URS", "Ursids", 222, 75, 33, 9, "12-22T22:07", 0.5, "Ursa Minor"),
];

/** Days from a shower's peak (negative before it), by the Sun's own longitude. */
export const daysFrom = (s, t) => ((((sunLongitude(t) - s.peak) % 360) + 540) % 360 - 180) / 0.98565;
/** How many an hour a shower gives with its radiant overhead, at t. */
export const rateOf = (s, t) => { const d = daysFrom(s, t) / s.half; return s.zhr / (1 + d * d); };
/** How high a shower's radiant stands (the sine of its altitude) for a turn. */
export const risen = (s, turn) => dot(turn[1], s.v);
/** Stray ones come most before dawn, when your side of the Earth leads: 0.6 to 1.4 by the local solar hour. */
export const strays = (t, lon) => SPORADIC * (1 + 0.4 * Math.cos((((t / 3600 + lon / 15) % 24) - 6) * 15 * DEG));

/** The chance one falls over a cell in a slot, at `rate` an hour as one person counts them (they see about 200 km round). */
export const chance = (rate, km2) => 1 - Math.exp((-rate * DREAM * SLOT * km2) / (3600 * Math.PI * 200 * 200));

/** The cells within REACH of a place: { b, l, lat, lon (its middle), w (degrees of longitude), km2 }. */
export function cellsNear(lat, lon) {
  const out = [], n = Math.ceil(REACH / 111.2 / BAND), b0 = Math.floor(lat / BAND), top = 90 / BAND;
  for (let b = Math.max(-top, b0 - n); b <= Math.min(top - 1, b0 + n); b++) {
    const mid = (b + 0.5) * BAND, c = Math.cos(mid * DEG), round = Math.max(3, Math.round((360 * c) / BAND)), w = 360 / round;
    const l0 = Math.floor((((lon % 360) + 360) % 360) / w), m = Math.min(Math.floor(round / 2), Math.ceil(REACH / (111.2 * w * c)));
    const seen = new Set();
    for (let i = -m; i <= m; i++) {
      const l = (((l0 + i) % round) + round) % round;
      if (seen.has(l)) continue;
      seen.add(l);
      out.push({ b, l, lat: mid, lon: (l + 0.5) * w, w, km2: 111.2 * BAND * 111.2 * w * c });
    }
  }
  return out;
}

/** The one shooting star (or null) of shower k (-1: a stray) over a cell in a slot. */
export function meteorIn(cell, slot, k) {
  const t = slot * SLOT, s = k < 0 ? null : SHOWERS[k], turn = skyTurn(t, cell.lat, cell.lon);
  const up = s ? risen(s, turn) : 1;
  if (up < 0.02) return null;
  const odds = chance(s ? rateOf(s, t) * up : strays(t, cell.lon), cell.km2);
  const h1 = hash3((cell.b + 100) * 512 + cell.l, slot, k + 2);
  if (h1 / 4294967296 >= odds) return null;
  const h2 = hash3(h1, cell.l + 7, slot), h3 = hash3(h2, cell.b + 300, k + 11), f = (h, n) => ((h >>> n) & 0xff) / 255;
  let from = s?.v, km = s?.km;
  if (!s) { // from anywhere up there
    const y = 0.2 + 0.75 * f(h3, 0), a = 2 * Math.PI * f(h3, 8), r = Math.sqrt(1 - y * y);
    from = [0, 1, 2].map((i) => turn[0][i] * r * Math.cos(a) + turn[1][i] * y + turn[2][i] * r * Math.sin(a));
    km = 18 + 50 * f(h3, 16);
  }
  // Most are faint and a few are very bright. It lights up about 110 km high, and falls 20 km (45 for the brightest); one
  // coming in nearly level goes a long way first.
  const bright = 0.3 + 0.7 * f(h2, 0) ** 3, slope = Math.max(0.05, dot(skyTurn(t, cell.lat, cell.lon)[1], from));
  const long = Math.min(140, (11 + 34 * bright) / slope), high = 102 + 12 * f(h2, 8);
  const lat = cell.lat + (f(h2, 16) - 0.5) * BAND, lon = cell.lon + (f(h2, 24) - 0.5) * cell.w;
  const u = skyTurn(t, lat, lon)[1], a = u.map((v) => v * (R + high)), b = a.map((v, i) => v - from[i] * long);
  return { shower: s, start: t + f(h3, 24) * SLOT, burn: long / km, a, b, km, bright, long, train: bright > 0.55 && km > 38 ? (bright - 0.55) / 0.45 : 0, seed: h2 };
}

/** Every meteor that starts in a slot within REACH of a place. */
export function meteorsIn(slot, lat, lon) {
  const out = [];
  for (const c of cellsNear(lat, lon)) for (let k = -1; k < SHOWERS.length; k++) {
    if (k >= 0 && rateOf(SHOWERS[k], slot * SLOT) < 0.2) continue;
    const m = meteorIn(c, slot, k);
    if (m) out.push(m);
  }
  return out;
}

/** How a meteor looks from a place (turn: skyTurn there; high: km over the sea): { a, b (where it lights and where it goes out,
 *  local directions), far (km), light (0..1) }, or null if it's below the horizon or too near head on. */
export function seenFrom(m, turn, high = 0) {
  const see = (p) => { const q = p.map((v, i) => v - turn[1][i] * (R + high)), d = Math.hypot(...q); return { x: dot(turn[0], q) / d, y: dot(turn[1], q) / d, z: dot(turn[2], q) / d, d }; };
  const a = see(m.a), b = see(m.b);
  if (a.y < 0.03 && b.y < 0.03) return null;
  if (a.x * b.x + a.y * b.y + a.z * b.z > 0.9994) return null; // under two degrees long
  const far = (a.d + b.d) / 2;
  return { a, b, far, light: m.bright * Math.min(1, 150 / far) ** 0.7 * (1 - smoothstep(REACH * 0.8, REACH * 1.1, far)) };
}

/** How far along it is at t (0 where it lights, 1 where it goes out, on past 1 as its tail follows), and how its trail glows. */
export function falling(m, t) {
  const age = t - m.start;
  if (age < 0) return null;
  const head = age / m.burn, after = age - m.burn;
  const train = m.train * (after < 0 ? 1 : Math.max(0, 1 - after / TRAIN));
  return head > 1.8 && train <= 0 ? null : { head, train };
}

/** Its colour as you'd see it: slow ones gold, fast ones blue-green. */
export const meteorColour = (km) => { const k = smoothstep(25, 60, km); return [1 - 0.24 * k, 0.9 + 0.08 * k, 0.66 + 0.34 * k]; };

/** The shower that gives the most here now, { s, rate (an hour, real ones) }, if it gives at least `least`; or null. */
export function busiest(t, turn, least = 5) {
  let best = null;
  for (const s of SHOWERS) { const rate = rateOf(s, t) * Math.max(0, risen(s, turn)); if (rate >= least && rate > (best?.rate ?? 0)) best = { s, rate }; }
  return best;
}
/** A good shower (15 an hour or more) whose peak is 1 to 6 days off, and can be seen from this latitude: { s, days }, or null. */
export function soon(t, lat) {
  let best = null;
  for (const s of SHOWERS) {
    const days = -daysFrom(s, t), highest = 90 - Math.abs(lat - Math.asin(s.v[2]) / DEG);
    if (s.zhr >= 15 && highest > 20 && days >= 0.8 && days <= 6 && (!best || days < best.days)) best = { s, days };
  }
  return best;
}

const height = (y) => (y > 0.8 ? "high " : y < 0.35 ? "low " : "");
const NUMBER = ["", "tomorrow", "in two nights", "in three nights", "in four nights", "in five nights", "in six nights"];
/** Said once a night when a shower is falling over you. d: where its radiant is (local). */
export function showerLine(b, d, who, t) {
  const top = Math.abs(daysFrom(b.s, t)) < b.s.half * 1.2, where = d.y > 0.94 ? "overhead" : `${height(d.y)}in the ${moonWay(d)}`;
  return `The ${b.s.name} are falling${top ? ", and tonight is their height" : ""}. Trace any of them back and it comes from one place, ${where}, by ${b.s.by}: ${b.s.dust ? `dust of ${b.s.dust}` : "dust"}, burning up 100 km over ${who} at ${b.s.km} km a second. (Tap a shooting star to wish on it.)`;
}
/** Said once a night in the days before one. */
export const soonLine = (o) => `The ${o.s.name} are coming: ${NUMBER[Math.min(6, Math.max(1, Math.round(o.days)))]}, shooting stars will fall from ${o.s.by}.`;
/** Said once a night, for the first bright one you see. */
export const firstLine = (dir) => `A shooting star, ${dir.y > 0.94 ? "overhead" : `${height(dir.y)}in the ${moonWay(dir)}`}! (Tap where it fell, quickly, and you can wish on it.)`;
/** What the log says of a wish. */
export function wishLine(m, who) {
  const what = m.shower ? `one of the ${m.shower.name}` : "a stray, from no shower at all";
  const tell = [`${who} makes a wish, and keeps it.`, `${who} wishes. Don't ask what for.`, `${who} shuts every eye tight and wishes.`][m.seed % 3];
  return `${tell} (It was ${what}: a grain of dust, ${Math.round(m.km)} km a second.)`;
}

/** The one to wish on with a tap toward d: of those seen lately ({ m, a, b }), the nearest within `near` degrees; or null. */
export function wishedOn(d, lately, near = 13) {
  let best = null, at = Math.cos(near * DEG);
  for (const o of lately) for (const k of [0, 0.25, 0.5, 0.75, 1]) {
    const p = ["x", "y", "z"].map((i) => o.a[i] + (o.b[i] - o.a[i]) * k), c = (p[0] * d.x + p[1] * d.y + p[2] * d.z) / Math.hypot(...p);
    if (c > at) { at = c; best = o; }
  }
  return best;
}

// For the sky shader: d is the local direction. Colours in display values.
export const METEORS_GLSL = /* glsl */ `
  uniform int uMets;
  uniform vec3 uMetA[${MOST}], uMetB[${MOST}], uMetCol[${MOST}];
  uniform vec3 uMetK[${MOST}]; // how far along, how bright, and how its trail glows
  vec3 meteors(vec3 c, vec3 d) {
    if (uMets == 0 || uStars <= 0.0) return c;
    float air = min(1.0, uStars * 1.7) * smoothstep(0.0, 0.12, d.y); // the bright ones outshine a moonlit sky
    for (int i = 0; i < ${MOST}; i++) {
      if (i >= uMets) break;
      vec3 A = uMetA[i], B = uMetB[i], n = normalize(cross(A, B));
      float off = abs(dot(d, n)) / uPx; // in pixels
      if (off > 3.5) continue;
      float len = acos(clamp(dot(A, B), -1.0, 1.0)), at = atan(dot(d, cross(n, A)), dot(d, A)) / len, px = uPx / len;
      float head = uMetK[i].x, light = uMetK[i].y;
      if (at < 0.0 || at > min(head, 1.0) + 2.5 * px) continue;
      // The streak: brightest at its head, thin where it began, swelling and then dying as it burns out.
      float tail = clamp(1.0 - (head - at) / 0.8, 0.0, 1.0), burn = smoothstep(0.0, 0.25, at) * (1.0 - 0.5 * smoothstep(0.85, 1.0, at));
      float wide = 0.45 + 1.1 * light * tail * burn;
      float lit = sqrt(tail) * burn * (1.0 - smoothstep(wide, wide + 0.7, off)) * min(1.0, 0.45 + 1.1 * light);
      // Its head: a point of white while it burns.
      float h = length(vec2(off, (at - min(head, 1.0)) / px));
      float ball = head < 1.0 ? (1.0 - smoothstep(0.7 + 1.6 * light, 1.4 + 1.6 * light, h)) * smoothstep(0.0, 0.2, head) : 0.0;
      // The trail a bright, fast one leaves: a thread of green air, glowing a little while after.
      float train = uMetK[i].z * smoothstep(0.2, 0.45, at) * (1.0 - smoothstep(0.8, 1.0, at)) * (1.0 - smoothstep(0.4, 1.2, off)) * 0.5;
      c = mix(c, vec3(0.45, 1.0, 0.75), train * air);
      c = mix(c, uMetCol[i], lit * air);
      c = mix(c, vec3(1.0, 1.0, 0.97), ball * air);
    }
    return c;
  }
`;
