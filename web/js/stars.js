// The real stars (12-28). The sky's were random dots; the design asked for the "real sun, moon and stars for the
// creature's coordinate and the real time" from the start. The stars you can see with your own eyes are in stardata.js
// (Wikidata, CC0); here is where they stand over a place at a moment, their colours, the constellations' figures, and what
// the log says of one. Pure, so Node can test it; the sky shader draws them (STARS_GLSL, at the end).
//
// Two frames: "equatorial", J2000 (x to the equinox, z to the north pole), where the stars never move; and "local", the
// game's own (x east, y up, z south).
import { centuries } from "./astro.js";
import { STARS, FIGURES } from "./stardata.js";
import { moonWay } from "./moonlight.js";

const DEG = Math.PI / 180;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
const clamp1 = (x) => Math.max(-1, Math.min(1, x));

/** A place in the sky (degrees) as an equatorial unit vector. */
export const skyVector = (ra, dec) => [Math.cos(dec * DEG) * Math.cos(ra * DEG), Math.cos(dec * DEG) * Math.sin(ra * DEG), Math.sin(dec * DEG)];

/** Every star: { v (equatorial), mag, bv }, brightest first. */
export const stars = [];
for (let i = 0; i < STARS.length; i += 4) stars.push({ v: skyVector(STARS[i] / 100, STARS[i + 1] / 100), mag: STARS[i + 2] / 100, bv: STARS[i + 3] / 100 });

/** The constellations: { key, name, what, lines: [[a, b]] (equatorial), stars (its own), named: [{ name, star }], mid, reach (degrees from mid to its furthest star) }. */
export const figures = FIGURES.map((f) => {
  const own = [...new Set(f.lines.flat())].map((i) => stars[i]);
  const mid = unit(own.reduce((s, o) => s.map((v, k) => v + o.v[k]), [0, 0, 0]));
  return {
    key: f.key, name: f.name, what: f.what, lines: f.lines.map(([a, b]) => [stars[a].v, stars[b].v]), stars: own, mid,
    reach: Math.max(...own.map((o) => Math.acos(clamp1(dot(o.v, mid))))) / DEG,
    named: Object.entries(f.named).map(([i, name]) => ({ name, star: stars[i] })).sort((a, b) => a.star.mag - b.star.mag),
  };
});

/** The angle the Earth has turned under the stars at t (s since 1970): Greenwich's sidereal time, degrees. */
export const sidereal = (t) => (((280.46061837 + 360.98564736629 * (t / 86400 + 2440587.5 - 2451545.0)) % 360) + 360) % 360;

/** The equinox has slid since J2000 (precession): an equatorial vector of J2000 as the equator lies at t. */
export function ofDate(v, t) {
  const T = centuries(t), eps = (23.439291 - 0.0130042 * T) * DEG, p = 1.396971 * T * DEG, c = Math.cos(eps), s = Math.sin(eps);
  const y = v[1] * c + v[2] * s, z = v[2] * c - v[1] * s; // onto the ecliptic, along it, and back
  const x1 = v[0] * Math.cos(p) - y * Math.sin(p), y1 = v[0] * Math.sin(p) + y * Math.cos(p);
  return [x1, y1 * c - z * s, y1 * s + z * c];
}

/** The turn from equatorial to local for a place at a moment: three rows, [east, up, south], each an equatorial vector. */
export function skyTurn(t, lat, lon) {
  const th = (sidereal(t) + lon) * DEG, ph = lat * DEG, sp = Math.sin(ph), cp = Math.cos(ph), st = Math.sin(th), ct = Math.cos(th);
  const rows = [[-st, ct, 0], [cp * ct, cp * st, sp], [sp * ct, sp * st, -cp]]; // of date
  // The same rows against J2000 vectors: r · (P v) = (Pᵀ r) · v, and P's columns are the axes carried forward.
  const P = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map((a) => ofDate(a, t));
  return rows.map((r) => P.map((col) => dot(r, col)));
}
/** An equatorial vector as a local direction { x, y, z }, and back. */
export const toLocal = (turn, v) => ({ x: dot(turn[0], v), y: dot(turn[1], v), z: dot(turn[2], v) });
export const toSky = (turn, d) => [0, 1, 2].map((k) => turn[0][k] * d.x + turn[1][k] * d.y + turn[2][k] * d.z);

/** A star's colour from its B-V (display values): blue-white, white, yellow, orange, red, pushed toward the dream. */
export function starColour(bv) {
  const at = [[-0.3, [0.66, 0.78, 1]], [0, [0.86, 0.92, 1]], [0.35, [1, 0.99, 0.94]], [0.8, [1, 0.92, 0.7]], [1.3, [1, 0.78, 0.48]], [1.9, [1, 0.56, 0.34]]];
  if (bv <= at[0][0]) return at[0][1];
  for (let i = 1; i < at.length; i++) if (bv <= at[i][0]) { const [a, p] = at[i - 1], [b, q] = at[i], k = (bv - a) / (b - a); return p.map((v, j) => v + (q[j] - v) * k); }
  return at[at.length - 1][1];
}
const colourWord = (bv) => (bv < 0.05 ? "blue-white" : bv < 0.45 ? "white" : bv < 0.95 ? "pale gold" : bv < 1.45 ? "orange" : "orange-red");

// ---- The stars as a texture: the sky on a cube, each face cut into cells, and in each cell the brightest star touching it ----
export const CELLS = 128;
/** Which face of the cube a direction falls on, and where on it (-1..1 each way). STARS_GLSL does the same. */
export function cubeAt([x, y, z]) {
  const ax = Math.abs(x), ay = Math.abs(y), az = Math.abs(z);
  if (ax >= ay && ax >= az) return { face: x > 0 ? 0 : 1, u: y / ax, v: z / ax };
  if (ay >= az) return { face: y > 0 ? 2 : 3, u: x / ay, v: z / ay };
  return { face: z > 0 ? 4 : 5, u: x / az, v: y / az };
}
/** RGBA floats, 6 × CELLS wide and CELLS tall: the star's equatorial vector, and its magnitude and colour in one number. */
export function starCells() {
  const data = new Float32Array(CELLS * 6 * CELLS * 4), R = 0.5 * DEG;
  let cut = 0;
  for (const s of stars) { // brightest first, so a cell keeps the brightest
    const e = unit(cross(s.v, Math.abs(s.v[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0])), n = cross(s.v, e), touched = new Set();
    for (let i = 0; i <= 16; i++) { // its middle, and round its edge
      const a = (i * Math.PI) / 8, r = i === 16 ? 0 : R, p = cubeAt(s.v.map((v, k) => v + r * (Math.cos(a) * e[k] + Math.sin(a) * n[k])));
      const c = (q) => Math.min(CELLS - 1, Math.floor((q * 0.5 + 0.5) * CELLS));
      touched.add(c(p.v) * CELLS * 6 + p.face * CELLS + c(p.u));
    }
    for (const k of touched) {
      if (data[k * 4 + 3]) { cut++; continue; }
      data.set([...s.v, Math.round((s.mag + 2) * 100) + Math.min(0.99, (s.bv + 0.4) / 2.7)], k * 4);
    }
  }
  return { data, cut };
}

// ---- The constellations ----
/** The angle (degrees) from a direction to the nearest point of a line between two stars. */
export function lineAngle(d, [a, b]) {
  const n = unit(cross(a, b));
  if (dot(cross(n, a), d) > 0 && dot(cross(b, n), d) > 0) return Math.asin(clamp1(Math.abs(dot(d, n)))) / DEG;
  return Math.acos(clamp1(Math.max(dot(d, a), dot(d, b)))) / DEG;
}
/** How well a constellation stands here now: { up (its middle, local), low (sine of its lowest star's altitude), show (0..1) }. */
export function standing(f, turn) {
  const low = Math.min(...f.stars.map((s) => dot(turn[1], s.v))), up = toLocal(turn, f.mid);
  const bright = f.stars.reduce((s, o) => s + Math.max(0, 3.2 - o.mag), 0); // many bright stars, not one
  return { up, low, show: low < 0.02 ? 0 : (1 - Math.exp(-bright / 7)) * Math.min(1, up.y * 1.6) };
}
/** The constellation meant by a tap toward d (local): the nearest whose lines pass within `near` degrees, wholly up. */
export function figureAt(d, turn, near = 9) {
  const e = toSky(turn, d);
  let best = null, at = near;
  for (const f of figures) {
    if (Math.acos(clamp1(dot(e, f.mid))) / DEG > f.reach + near) continue;
    const a = Math.min(...f.lines.map((l) => lineAngle(e, l)));
    if (a < at && standing(f, turn).low > 0) { at = a; best = f; }
  }
  return best;
}
/** The one that stands out most here now (not `but`), or null. */
export function finest(turn, but = null) {
  let best = null, most = 0.12;
  for (const f of figures) { const s = f === but ? 0 : standing(f, turn).show; if (s > most) { most = s; best = f; } }
  return best;
}

const where = (d) => (d.y > 0.94 ? "overhead" : `${d.y > 0.7 ? "high " : d.y < 0.35 ? "low " : ""}in the ${moonWay(d)}`);
/** What's passing through a constellation: the names of the bodies (local directions, { name, dir }) within 5 degrees of its lines. */
export const passing = (f, turn, bodies) => bodies.filter((b) => b.dir.y > 0 && f.lines.some((l) => lineAngle(toSky(turn, b.dir), l) < 5)).map((b) => b.name);
const list = (n) => (n.length < 2 ? n.join("") : `${n.slice(0, -1).join(", ")} and ${n[n.length - 1]}`);

/** What the log says of a constellation as it's drawn. through: passing(). */
export function figureLine(f, turn, through = []) {
  const [a, ...rest] = f.named, b = rest.find((o) => colourWord(o.star.bv) !== colourWord(a.star.bv));
  let out = `${f.name}, ${f.what}, ${where(toLocal(turn, f.mid))}.`;
  if (a) out += ` ${a.name} is its ${b ? `${colourWord(a.star.bv)} star, ${b.name} its ${colourWord(b.star.bv)} one` : `brightest star here, ${colourWord(a.star.bv)}`}.`;
  if (through.length) out += ` ${list(through)} ${through.length > 1 ? "are" : "is"} passing through.`;
  return out;
}
/** Said once a night, when the stars are out. */
export const starsLine = (f, turn, who) => `The stars are out, each where it really stands over ${who} tonight: ${f.name} is ${where(toLocal(turn, f.mid))}. (Tap a constellation, or any open sky, and it draws itself.)`;

/** The most lines one figure may have in the shader. */
export const MOST_LINES = 18;

// For the sky shader (skyColor): e is the equatorial direction. Colours in display values, like the rest of the sky.
export const STARS_GLSL = /* glsl */ `
  uniform highp sampler2D tStars;
  uniform mat3 uToSky; // local to equatorial
  uniform float uPx; // how much sky one pixel covers (radians)
  uniform vec3 uFigA[${MOST_LINES}], uFigB[${MOST_LINES}], uFigMid;
  uniform vec4 uFig; // how many lines, how far they've drawn, how strong, and the cosine of the figure's reach
  vec3 bvColour(float bv) {
    vec3 c = mix(vec3(0.66, 0.78, 1.0), vec3(0.86, 0.92, 1.0), smoothstep(-0.3, 0.0, bv));
    c = mix(c, vec3(1.0, 0.99, 0.94), smoothstep(0.0, 0.35, bv));
    c = mix(c, vec3(1.0, 0.92, 0.70), smoothstep(0.35, 0.8, bv));
    c = mix(c, vec3(1.0, 0.78, 0.48), smoothstep(0.8, 1.3, bv));
    return mix(c, vec3(1.0, 0.56, 0.34), smoothstep(1.3, 1.9, bv));
  }
  vec3 starry(vec3 c, vec3 d) {
    float air = uStars * smoothstep(-0.02, 0.16, d.y); // fewer through the thick air low down
    if (air <= 0.0) return c;
    vec3 e = uToSky * d;
    // The Milky Way: a glow along the galaxy's plane, broadest toward its middle in Sagittarius, with a dark rift.
    float gb = dot(e, vec3(-0.867666, -0.198076, 0.455984)), core = 0.5 + 0.5 * dot(e, vec3(-0.054876, -0.873437, -0.483835));
    float lump = texture(tNoise, e * 1.7).r * 0.65 + texture(tNoise, e * 5.3).r * 0.35;
    float wide = mix(0.10, 0.24, core * core), way = exp(-gb * gb / (wide * wide)) * (0.35 + 0.65 * core) * smoothstep(0.15, 0.75, lump);
    float rift = (gb - 0.02 - 0.09 * (lump - 0.5)) / 0.035;
    way *= 1.0 - 0.6 * core * exp(-rift * rift);
    c += vec3(0.62, 0.58, 0.86) * floor(way * 5.0 + 0.5) / 5.0 * 0.27 * air * air;
    // Star dust: the ones too faint to name, thickest along it.
    vec3 cell = floor(e * 160.0);
    float hs = fract(sin(dot(cell, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
    if (hs > 0.9988 - 0.005 * way) c = mix(c, vec3(0.86, 0.86, 1.0), air * (0.16 + 0.16 * fract(hs * 7919.0)));
    // The real ones.
    vec3 a = abs(e);
    float face; vec2 q;
    if (a.x >= a.y && a.x >= a.z) { face = e.x > 0.0 ? 0.0 : 1.0; q = e.yz / a.x; }
    else if (a.y >= a.z) { face = e.y > 0.0 ? 2.0 : 3.0; q = e.xz / a.y; }
    else { face = e.z > 0.0 ? 4.0 : 5.0; q = e.xy / a.z; }
    ivec2 k = ivec2(min(floor((q * 0.5 + 0.5) * ${CELLS}.0), vec2(${CELLS - 1}.0)));
    vec4 s = texelFetch(tStars, ivec2(k.x + int(face) * ${CELLS}, k.y), 0);
    if (s.w > 0.0) {
      float mag = floor(s.w) / 100.0 - 2.0, bv = fract(s.w) * 2.7 - 0.4, off = length(e - s.xyz) / uPx;
      float r = clamp(1.75 - 0.33 * mag, 0.6, 1.9); // in pixels: the brightest three or four wide, most just one
      r = min(r, 0.0087 / uPx);
      float twinkle = 0.86 + 0.14 * sin(uTime * (2.0 + 3.0 * fract(s.x * 57.0)) + s.y * 90.0);
      float lit = clamp(1.35 - 0.2 * mag, 0.32, 1.0) * twinkle * (1.0 - smoothstep(r - 0.3, r + 0.3, off));
      c = mix(c, bvColour(bv), lit * air);
    }
    // A constellation drawing itself, line by line, each stopping short of its stars.
    if (uFig.z > 0.0 && dot(e, uFigMid) > uFig.w) {
      float line = 0.0;
      for (int i = 0; i < ${MOST_LINES}; i++) {
        if (float(i) >= uFig.x) break;
        vec3 A = uFigA[i], B = uFigB[i], n = normalize(cross(A, B));
        float near = abs(dot(e, n));
        if (near > 1.2 * uPx) continue;
        float len = acos(clamp(dot(A, B), -1.0, 1.0)), at = atan(dot(e, cross(n, A)), dot(e, A)), gap = min(0.014, len * 0.2);
        float end = gap + (len - 2.0 * gap) * clamp(uFig.y - float(i), 0.0, 1.0);
        if (at > gap && at < end) line = max(line, 1.0 - smoothstep(0.35 * uPx, 1.0 * uPx, near));
      }
      c = mix(c, vec3(0.62, 0.86, 1.0), line * uFig.z * 0.62);
    }
    return c;
  }
`;
