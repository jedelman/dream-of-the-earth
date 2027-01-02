// Ice on the sea (1-2): the season's own, worked out, not stored. Pure, so Node can test it.
//
// The sea has no climate class, so its air is worked out from the coasts round it (their Köppen classes, seasons.js) and
// from how far north or south it lies: a sea shut in by cold land (Hudson Bay, the Gulf of Bothnia, the Sea of Okhotsk)
// has that land's winters, the open ocean a milder one. One thing no coast or latitude could say: the North Atlantic's
// warm water, which keeps the sea open past the top of Norway. That's a rule here (DRIFT). Then the water cools late,
// being deep, freezes at -1.8 °C, and the ice thickens by the same law as a lake's (ice.js). The same for everyone, and
// the same every year: the climate, not the weather.
//
// And how it lies. Near the shore, over shallow water, it's fast to the land: one sheet. Further out it's pack: floes
// with leads of black water between them, and ridges where two have been pushed together. Which floe is where comes from
// a whole-number hash of the place, the same in the shader (FLOES_GLSL) as here, so what you stand on is what you see.
import { WARMTH, yearTurn } from "./seasons.js";
import { thickText } from "./ice.js";

const DAY = 86400, smoothstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, k) => a + (b - a) * k;

// ---- How cold the air over the sea is ----
// The open ocean's air by latitude: [degrees, the year's mean (°C), half its swing]. Round numbers chosen for the game.
const NORTH = [[0, 27, 0.5], [30, 20, 4], [45, 9, 6], [55, 5, 6], [60, 1.5, 7], [65, -3, 10], [70, -9, 13], [75, -13, 15], [80, -16, 16.5], [90, -18, 18]];
const SOUTH = [[0, 27, 0.5], [30, 19, 3], [45, 9, 3], [55, 1.5, 3], [60, -3.5, 5], [65, -7.5, 8.5], [70, -10, 11], [75, -13, 13], [80, -16, 14], [90, -40, 12]];
/** The warm water's way north, as [lat, lon] down its middle: full within DRIFT_NEAR degrees of latitude of it, none past DRIFT_FAR. */
const DRIFT = [[[42, -45], [52, -28], [60, -12], [67, 4], [71, 16], [71.5, 32], [70, 44]], [[71, 14], [78, 8]], [[60, -12], [63, -24]]];
const DRIFT_NEAR = 3.5, DRIFT_FAR = 7.5, DRIFT_WARMS = 11;

/** How much of the North Atlantic's warm water a place feels (0..1). */
export function driftAt(lat, lon) {
  if (lat < 38 || lon < -60 || lon > 62) return 0;
  const kx = Math.cos((lat * Math.PI) / 180);
  let d = Infinity;
  for (const line of DRIFT)
    for (let i = 1; i < line.length; i++) {
      const [a, b] = [line[i - 1], line[i]], ax = (a[1] - lon) * kx, ay = a[0] - lat, bx = (b[1] - lon) * kx, by = b[0] - lat, dx = bx - ax, dy = by - ay;
      const u = Math.min(1, Math.max(0, -(ax * dx + ay * dy) / (dx * dx + dy * dy)));
      d = Math.min(d, Math.hypot(ax + dx * u, ay + dy * u));
    }
  return 1 - smoothstep(DRIFT_NEAR, DRIFT_FAR, d);
}
// An ice cap's own class is its high middle's; the sea at its foot has a milder year.
const AT_SEA = { ...WARMTH, 30: [-2, -24] };
const RINGS = [0.4, 1, 2, 3.5, 5, 6.5]; // degrees of latitude out from the place
/** How far the climate map must be loaded round a place for its sea's air (degrees of latitude). */
export const SEA_LOOKS = 6.5;
/** The air over the sea at a place: { mean, swing } (°C; half the year's range), shut (0..1: how
 *  shut in by land it is), and under: what the water melts from beneath (cm a day;
 *  the Southern Ocean brings up a lot of warmth, the Arctic's fresh lid hardly any). koppen(lat, lon): the class, 0 at sea. */
export function seaAir(lat, lon, koppen) {
  const table = lat < 0 ? SOUTH : NORTH, a = Math.min(90, Math.abs(lat));
  let i = 1;
  while (table[i][0] < a) i++;
  const u = (a - table[i - 1][0]) / (table[i][0] - table[i - 1][0]);
  const warm = driftAt(lat, lon);
  let mean = mix(table[i - 1][1], table[i][1], u) + DRIFT_WARMS * warm * smoothstep(48, 70, a), swing = mix(table[i - 1][2], table[i][2], u) * (1 - 0.45 * warm);
  // The land round it: which classes, and how much of the horizon they fill, the nearer the more.
  let land = 0, all = 0, hot = 0, cold = 0, shut = 0;
  const kx = Math.max(0.1, Math.cos((lat * Math.PI) / 180));
  for (const r of RINGS) for (let b = 0; b < 12; b++) {
    const th = ((b + 0.5) / 12) * 2 * Math.PI, la = lat + r * Math.cos(th), w = 1 / (3 + r);
    if (Math.abs(la) > 89) continue;
    const c = AT_SEA[koppen(la, lon + (r * Math.sin(th)) / kx)];
    all += w;
    if (c) { land += w; hot += w * c[0]; cold += w * c[1]; }
  }
  if (land) {
    shut = smoothstep(0.12, 0.42, land / all) * (1 - 0.85 * warm); // a sea shut in by land has the land's year
    mean = mix(mean, (hot + cold) / land / 2, shut); swing = mix(swing, (hot - cold) / land / 2, shut);
  }
  return { mean, swing, shut, under: (lat < 0 ? 0.55 : mix(0.2, 0.05, smoothstep(66, 76, a))) + 1.6 * warm };
}

// ---- The ice ----
/** Salt water's own numbers: it freezes at -1.8 °C; how late it follows the air (days) and how much warmer it settles. */
export const SEA = { freezes: -1.8, lag: 45, warmer: 1.2, grows: 2.4, melts: 1.1, most: 320 };
const airOn = (air, lat, d) => air.mean + air.swing * yearTurn(lat, d * DAY, 6);
/** The usual thickness of the sea's ice today (cm; 0: open water). air: seaAir's. step: days at a time (1; more, and rougher, for the globe). */
export function seaIceCm(air, lat, unix, step = 1) {
  if (air.mean - air.swing > SEA.freezes) return 0;
  const lag = mix(SEA.lag, 22, air.shut), warmer = SEA.warmer * (1 - 0.8 * air.shut); // a shut-in sea is shallower
  const today = Math.floor(unix / DAY), years = air.mean + air.swing < 1 ? 6 : 2; // where summers hardly melt it, it's years old
  let water = 6, ice = 0;
  for (let d = today - Math.round(years * 365.25); d <= today; d += step) {
    const t = airOn(air, lat, d);
    if (ice > 0) {
      ice = (t < SEA.freezes ? Math.sqrt(ice * ice + SEA.grows * SEA.grows * (SEA.freezes - t) * step) : t > 0 ? ice - SEA.melts * t * step : ice) - air.under * step;
      if (ice <= 0) { ice = 0; water = SEA.freezes; }
      ice = Math.min(ice, SEA.most);
    } else {
      water += ((t + warmer - water) * step) / lag;
      if (water <= SEA.freezes) { water = SEA.freezes; if (t < SEA.freezes) ice = 0.5; }
    }
  }
  return ice;
}

// ---- How it lies: floes, leads and ridges ----
/** Across, m: the great floes, and the small ones new ice is broken into. The first is a whole number of the second. */
export const BIG = 700, SMALL = 70;
/** The share of small floes missing where the ice is newest. */
const LOOSE = 0.55;
const M_PER_DEG = (6371008.8 * Math.PI) / 180;
/** A 32-bit mix of a cell's whole numbers. */
export function cellHash(i, j, salt) {
  let h = (Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(salt, 1274126177)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
}
/** The floe at q (m, in the ice's own grid) among floes S across: { e: metres to its edge, id, pair: its edge's own hash, nx, nz: the way to the edge }. */
function floe(qx, qz, S, salt) {
  const ci = Math.floor(qx / S), cj = Math.floor(qz / S), fx = qx / S - ci, fz = qz / S - cj;
  let d1 = 9, d2 = 9, a = 0, b = 0, ax = 0, az = 0, bx = 0, bz = 0;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const h = cellHash(ci + i, cj + j, salt), x = i + (h & 0xffff) / 65535 - fx, z = j + (h >>> 16) / 65535 - fz, d = x * x + z * z;
    if (d < d1) { d2 = d1; b = a; bx = ax; bz = az; d1 = d; a = h; ax = x; az = z; }
    else if (d < d2) { d2 = d; b = h; bx = x; bz = z; }
  }
  const nx = bx - ax, nz = bz - az, n = Math.hypot(nx, nz) || 1;
  return { e: ((d2 - d1) / (2 * n)) * S, id: a, pair: (a ^ b) >>> 0, nx: nx / n, nz: nz / n };
}
const lo = (h) => (h & 0xffff) / 65535, hi = (h) => (h >>> 16) / 65535;
/**
 * What lies at q where the ice is cm thick and fast (0..1) to the land: { ice (false: open water in a lead, or between
 * floes), ridge (0..1, near where two floes were pushed together), big: the great floe }.
 */
export function packAt(qx, qz, cm, fast) {
  if (!(cm > 0)) return { ice: false, ridge: 0, big: null };
  const big = floe(qx, qz, BIG, 1), loose = (1 - smoothstep(12, 45, cm)) * (1 - 0.7 * fast);
  const lead = lo(big.pair) < 0.55 * (1 - fast);
  let ice = !(lead && big.e < 3 + 8 * hi(big.pair) + 12 * loose);
  if (ice && loose > 0) {
    const s = floe(qx, qz, SMALL, 2);
    ice = lo(s.id) >= LOOSE * loose && s.e >= 4 * loose;
  }
  return { ice, ridge: lead || !ice ? 0 : 1 - smoothstep(2, 9, big.e), big };
}
/** The ice's own grid round a frame's origin: q = (x · kx + gx, −z + gz), the same for everyone near (longitudes squeezed
 *  by the nearest whole degree of latitude). base, rem: the same in whole BIG cells and what's over, for the shader. */
export function iceGrid(lat0, lon0) {
  const band = Math.cos((Math.round(lat0) * Math.PI) / 180), gx = lon0 * M_PER_DEG * band, gz = lat0 * M_PER_DEG;
  const base = [Math.floor(gx / BIG), Math.floor(gz / BIG)];
  return { kx: band / Math.cos((lat0 * Math.PI) / 180), gx, gz, base, rem: [gx - base[0] * BIG, gz - base[1] * BIG] };
}
/** How fast to the land ice is over water this deep (m): it freezes to the shore, and holds out to where the sea's some 20 to 45 m deep. */
export const fastOver = (depth) => 1 - smoothstep(20, 45, depth);
/** Thickness to a byte and back, finer where it's thin. */
export const toByte = (cm) => Math.round(Math.sqrt(Math.min(1, Math.max(0, cm) / SEA.most)) * 255);
export const ofByte = (b) => (b / 255) * (b / 255) * SEA.most;

/** packAt in the shader, number for number. Wants uniforms uIceGrid (kx, rem x, rem z), uIceBase (whole BIG cells). */
export const FLOES_GLSL = /* glsl */ `
  uniform vec3 uIceGrid; uniform ivec2 uIceBase;
  uint cellHash(ivec2 c, uint salt) {
    uint h = uint(c.x) * 374761393u + uint(c.y) * 668265263u + salt * 1274126177u;
    h = (h ^ (h >> 13)) * 1274126177u;
    return h ^ (h >> 16);
  }
  float lo16(uint h) { return float(h & 65535u) / 65535.0; }
  float hi16(uint h) { return float(h >> 16) / 65535.0; }
  // e: metres to the floe's edge; n: the way to it; id, pair: hashes
  void floe(vec2 q, float S, ivec2 base, uint salt, out float e, out vec2 n, out uint id, out uint pair) {
    vec2 c0 = floor(q / S), f = q / S - c0;
    ivec2 c = ivec2(c0) + base;
    float d1 = 9.0, d2 = 9.0; uint b = 0u; id = 0u; vec2 ra = vec2(0.0), rb = vec2(0.0);
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
      uint h = cellHash(c + ivec2(i, j), salt);
      vec2 r = vec2(float(i), float(j)) + vec2(lo16(h), hi16(h)) - f;
      float d = dot(r, r);
      if (d < d1) { d2 = d1; b = id; rb = ra; d1 = d; id = h; ra = r; }
      else if (d < d2) { d2 = d; b = h; rb = r; }
    }
    n = rb - ra; float l = max(length(n), 1e-4); n /= l;
    e = (d2 - d1) / (2.0 * l) * S; pair = id ^ b;
  }
  vec2 iceQ(vec2 p) { return vec2(p.x * uIceGrid.x, -p.y) + uIceGrid.yz; }
  // x: 0..1 ice (soft over px metres, so leads never shimmer far off), y: ridge, zw: the way to the ridge's middle; id: the floe
  vec4 packAt(vec2 q, float cm, float fast, float px, out uint id) {
    if (px > 320.0) { id = 0x80008000u; return vec4(0.97 - ${LOOSE} * (1.0 - smoothstep(12.0, 45.0, cm)), 0.0, 1.0, 0.0); } // floes smaller than a pixel: their average
    float e; vec2 n; uint pair;
    floe(q, ${BIG.toFixed(1)}, uIceBase, 1u, e, n, id, pair);
    float loose = (1.0 - smoothstep(12.0, 45.0, cm)) * (1.0 - 0.7 * fast);
    bool lead = lo16(pair) < 0.55 * (1.0 - fast);
    float soft = max(px * 0.6, 0.05), ice = 1.0;
    if (lead) { float w = 3.0 + 8.0 * hi16(pair) + 12.0 * loose; ice = mix(1.0, smoothstep(w - soft, w + soft, e), min(1.0, w / (px * 0.5 + 0.01))); }
    if (loose > 0.0) {
      float whole = 1.0 - ${LOOSE} * loose; // what share of it is ice, for when floes are smaller than a pixel
      if (px < 60.0) {
        float e2; vec2 n2; uint id2, pair2;
        floe(q, ${SMALL.toFixed(1)}, uIceBase * ${BIG / SMALL}, 2u, e2, n2, id2, pair2);
        float there = step(${LOOSE} * loose, lo16(id2)) * smoothstep(4.0 * loose - soft, 4.0 * loose + soft, e2);
        whole = mix(there, whole, smoothstep(20.0, 60.0, px));
      }
      ice *= whole;
    }
    float fades = smoothstep(90.0, 300.0, px);
    return vec4(mix(ice, 0.97 - ${LOOSE} * (1.0 - smoothstep(12.0, 45.0, cm)), fades), (lead ? 0.0 : 1.0 - smoothstep(2.0, 9.0 + px, e)) * (1.0 - fades), n.x, -n.y);
  }
`;

// ---- Words ----
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
/** Said once as you come onto it. fast: 0..1; who: your creature's name. */
export const ontoLine = (cm, fast, who) => (fast > 0.5
  ? `You step out onto the sea. It's frozen to the shore here, ${thickText(cm)} thick, and it goes on to the edge of the sky.`
  : `You haul out onto a floe, ${thickText(cm)} thick, with the whole sea under it. Where the floes part there's open water: ${who} can slip in there, and swim beneath.`);
export const UNDER = "You slip under the ice. It's a blue ceiling, and the leads are cracks of light in it: they're the way back up.";
/** The first month from now that the sea's usually open here, 0..11; null if it never is. */
export function seaOpens(air, lat, unix) {
  for (let w = 1; w <= 52; w++) { const u = unix + w * 7 * DAY; if (seaIceCm(air, lat, u, 2) < 1) return new Date(u * 1000).getUTCMonth(); }
  return null;
}
/** Knocking on it. */
export function seaKnockLine(cm, opens, depth) {
  const goes = opens === null ? "The sea never opens here: some of this ice is years old." : `The sea usually opens here in ${MONTHS[opens]}.`;
  return `You knock on the sea. ${thickText(cm)[0].toUpperCase()}${thickText(cm).slice(1)} of ice, and ${depth < 1.5 ? "the shore" : `${Math.round(depth).toLocaleString("en")} m of water`} under it. It tastes only a little of salt: ice leaves most of it behind in the sea as it grows. ${goes}`;
}
