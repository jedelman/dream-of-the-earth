// Modulators: impossible things done to a building (Jason, 12-15: "Getting weird with the patterns using spatial
// modulators! Doing stuff that's physically impossible! Weird materials like floating crystals! The convex 3-hull of
// astrologically determined N-tope projections!").
//
// A modulator is a move like any pattern (proposed, ratified, faded, tended; builds.js), but street-smarts never sees
// it: the plan stays what Alexander's patterns made, and the modulator bends the space it's drawn in. Each takes only
// its seed (and, for the Hull of the Heavens, the sky right now), so every phone draws the same impossible building at
// the same moment. Pure: plain arrays in, plain arrays out, so Node can test it.
//
// Geometry comes as { pos, col, tag, gh }: flat xyz and rgb per vertex, three vertices per triangle; a tag per vertex
// saying what it belongs to (a building's index, TREE + a tree's index, PLINTH, GROUND, STAKES); and a flag per vertex (gh)
// that rides along untouched, so the caller can split the result back into what stands and what's sketched.
import { sunLongitude, moonEcliptic, planetEcliptic, zodiac, GLYPH } from "./astro.js";
import { MODS, isMod } from "./builds.js";

export { MODS, isMod };
export const TREE = 10000, GROUND = -1, STAKES = -2, PLINTH = -3; // a plinth stays on the ground whatever its building does
export const MOD_INFO = {
  m_levitate: { title: "Levitation", about: "Lift every building and tree off the ground, each to its own height. Nothing holds them up." },
  m_twist: { title: "Twist", about: "Twist the space each building stands in, a little more with every metre up, so the towers wring like cloth." },
  m_hang: { title: "The Hanging City", about: "Hang the buildings upside down from a second ground in the sky, roofs pointing down at the street." },
  m_crystal: { title: "Crystal", about: "Turn the walls to glowing crystal, and set shards of it floating round the roofs." },
  m_astral: { title: "The Hull of the Heavens", about: "Raise a crystal over the site: a polytope of four or five dimensions, turned in each of its planes by where the Sun, Moon and planets stand right now, cast down into three dimensions and wrapped in its convex hull. It changes as the sky does." },
};

/** A small seeded random stream (mulberry32): the same seed, the same numbers, on every phone. */
export function stream(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const mix = (seed, n) => (Math.imul((seed >>> 0) ^ Math.imul(n + 1, 0x9e3779b1), 0x85ebca6b) ^ n) >>> 0;
const isPart = (t) => t >= 0; // a building or a tree, as opposed to the ground or the stakes
const isBuilding = (t) => t >= 0 && t < TREE;

/** Each part's extent: Map(tag -> { x0, x1, y0, y1, z0, z1 }). */
function extents(g) {
  const out = new Map();
  for (let i = 0; i < g.tag.length; i++) {
    const t = g.tag[i], x = g.pos[i * 3], y = g.pos[i * 3 + 1], z = g.pos[i * 3 + 2];
    const e = out.get(t);
    if (!e) out.set(t, { x0: x, x1: x, y0: y, y1: y, z0: z, z1: z });
    else { e.x0 = Math.min(e.x0, x); e.x1 = Math.max(e.x1, x); e.y0 = Math.min(e.y0, y); e.y1 = Math.max(e.y1, y); e.z0 = Math.min(e.z0, z); e.z1 = Math.max(e.z1, z); }
  }
  return out;
}

const empty = () => ({ pos: [], col: [], tag: [], gh: [] });
/** Copy vertex i of g onto out, at position p (default: where it was) and colour c (default: its own). */
function put(out, g, i, p = null, c = null) {
  out.pos.push(...(p ?? [g.pos[i * 3], g.pos[i * 3 + 1], g.pos[i * 3 + 2]]));
  out.col.push(...(c ?? [g.col[i * 3], g.col[i * 3 + 1], g.col[i * 3 + 2]]));
  out.tag.push(g.tag[i]);
  out.gh.push(g.gh[i]);
}

/** Split triangles of `which` parts whose edges climb more than `step` metres, so a twist bends walls, not just corners. */
function splitTall(g, which, step = 3, cap = 180000) {
  const out = empty();
  const tri = (v, c, i, depth) => {
    const dy = [Math.abs(v[0][1] - v[1][1]), Math.abs(v[1][1] - v[2][1]), Math.abs(v[2][1] - v[0][1])], k = dy.indexOf(Math.max(...dy));
    if (dy[k] <= step || depth > 6 || out.tag.length > cap) { for (let j = 0; j < 3; j++) put(out, g, i, v[j], c[j]); return; }
    // Halve the steepest edge (a to b): two triangles, one keeping a and one keeping b, both sharing the midpoint.
    const a = k, b = (k + 1) % 3, mid = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2];
    const m = mid(v[a], v[b]), cm = mid(c[a], c[b]);
    tri(v.map((p, j) => (j === b ? m : p)), c.map((q, j) => (j === b ? cm : q)), i, depth + 1);
    tri(v.map((p, j) => (j === a ? m : p)), c.map((q, j) => (j === a ? cm : q)), i, depth + 1);
  };
  for (let i = 0; i < g.tag.length; i += 3) {
    if (!which(g.tag[i])) { for (let j = 0; j < 3; j++) put(out, g, i + j); continue; }
    const v = [0, 1, 2].map((j) => [g.pos[(i + j) * 3], g.pos[(i + j) * 3 + 1], g.pos[(i + j) * 3 + 2]]);
    const c = [0, 1, 2].map((j) => [g.col[(i + j) * 3], g.col[(i + j) * 3 + 1], g.col[(i + j) * 3 + 2]]);
    tri(v, c, i, 0);
  }
  return out;
}

/** A soft rainbow for crystal: a hue that drifts with height and place. floor: how pale (1 is white). */
function prism(x, y, z, phase, floor = 0.62) {
  const h = (((phase + y * 0.011 + (x - z) * 0.0035) % 1) + 1) % 1;
  const f = (n) => { const k = (n + h * 6) % 6; return floor + (1 - floor) * (1 - Math.max(0, Math.min(1, Math.min(k, 4 - k)))); };
  return [f(5), f(3), f(1)];
}
/** A floating shard: an octahedron, stretched and turned. */
function shard(out, cx, cy, cz, r, stretch, turn, phase) {
  const P = [[1, 0, 0], [-1, 0, 0], [0, stretch, 0], [0, -stretch, 0], [0, 0, 1], [0, 0, -1]].map(([x, y, z]) => {
    const c = Math.cos(turn), s = Math.sin(turn);
    return [cx + (x * c - z * s) * r, cy + y * r, cz + (x * s + z * c) * r];
  });
  const F = [[0, 2, 4], [4, 2, 1], [1, 2, 5], [5, 2, 0], [4, 3, 0], [1, 3, 4], [5, 3, 1], [0, 3, 5]];
  for (const f of F) for (const k of f) { out.pos.push(...P[k]); out.col.push(...prism(P[k][0], P[k][1], P[k][2], phase)); out.tag.push(STAKES); out.gh.push(0); }
}

// ---- Polytopes ----

const PHI = (1 + Math.sqrt(5)) / 2;
/** Every permutation of a vector's entries with every choice of signs, deduplicated. even: even permutations only. */
function signedPerms(v, even = false) {
  const out = new Map(), n = v.length;
  const perms = (arr) => (arr.length <= 1 ? [arr] : arr.flatMap((x, i) => perms([...arr.slice(0, i), ...arr.slice(i + 1)]).map((p) => [x, ...p])));
  const parity = (p) => { let s = 0; for (let i = 0; i < p.length; i++) for (let j = i + 1; j < p.length; j++) if (p[i] > p[j]) s++; return s % 2; };
  for (const idx of perms([...Array(n).keys()])) {
    if (even && parity(idx)) continue;
    const base = idx.map((k) => v[k]);
    for (let m = 0; m < 1 << n; m++) {
      if (base.some((x, i) => x === 0 && (m >> i) & 1)) continue;
      const p = base.map((x, i) => ((m >> i) & 1 ? -x : x));
      out.set(p.join(","), p);
    }
  }
  return [...out.values()];
}
const cube = (n) => Array.from({ length: 1 << n }, (_, m) => Array.from({ length: n }, (_, i) => ((m >> i) & 1 ? 1 : -1)));
const orthoplex = (n) => Array.from({ length: 2 * n }, (_, k) => Array.from({ length: n }, (_, i) => (i === k >> 1 ? (k & 1 ? -1 : 1) : 0)));
const simplex5 = () => { // the 5-cell: a tetrahedron's four corners a little below w = 0, and one corner above, centred
  const s = 1 / Math.sqrt(5);
  return [[1, 1, 1, -s], [1, -1, -1, -s], [-1, 1, -1, -s], [-1, -1, 1, -s], [0, 0, 0, 4 * s]];
};
/** The polytopes the Hull of the Heavens can be: name, dimensions, vertices (each scaled to radius 1). */
export const POLYTOPES = [
  { name: "5-cell", dims: 4, make: simplex5 },
  { name: "tesseract", dims: 4, make: () => cube(4) },
  { name: "16-cell", dims: 4, make: () => orthoplex(4) },
  { name: "24-cell", dims: 4, make: () => signedPerms([1, 1, 0, 0]) },
  { name: "600-cell", dims: 4, make: () => [...signedPerms([2, 0, 0, 0]), ...cube(4), ...signedPerms([PHI, 1, 1 / PHI, 0], true)] },
  { name: "penteract", dims: 5, make: () => cube(5) },
  { name: "5-orthoplex", dims: 5, make: () => orthoplex(5) },
].map(({ make, ...p }) => {
  const verts = make().map((v) => { const r = Math.hypot(...v); return v.map((x) => x / r); });
  // Its edges: the pairs of corners nearest each other (every edge of a regular polytope is the same length).
  const d = (a, b) => Math.hypot(...a.map((x, i) => x - b[i]));
  let near = Infinity;
  for (let i = 1; i < verts.length; i++) near = Math.min(near, d(verts[0], verts[i]));
  const edges = [];
  for (let i = 0; i < verts.length; i++) for (let j = i + 1; j < verts.length; j++) if (d(verts[i], verts[j]) < near * 1.0001) edges.push([i, j]);
  return { ...p, verts, edges };
});

/** The bodies that turn it, one per plane of rotation: 6 planes in four dimensions, 10 in five. */
export const BODIES = ["sun", "moon", "mercury", "venus", "mars", "jupiter", "saturn", "uranus", "neptune", "pluto"];
/** Where each body stands on the ecliptic at time t (seconds): degrees, of date. */
export function longitudes(t) {
  return BODIES.map((b) => (b === "sun" ? sunLongitude(t) : b === "moon" ? moonEcliptic(t).lon : planetEcliptic(b, t).lon));
}

/** Which polytope an astral move raises, and which body turns it in which plane. */
export function astralOf(seed) {
  const p = POLYTOPES[mix(seed, 7) % POLYTOPES.length], planes = [];
  for (let i = 0; i < p.dims; i++) for (let j = i + 1; j < p.dims; j++) planes.push([i, j]);
  return { polytope: p, planes: planes.map((plane, k) => ({ plane, body: BODIES[k] })) };
}

const NAME = { sun: "the Sun", moon: "the Moon" };
const nameOf = (b) => NAME[b] ?? b[0].toUpperCase() + b.slice(1);
/** In words: "A 24-cell, four-dimensional, turned by the Sun in ♐ Sagittarius, the Moon in ♓ Pisces, …". */
export function hullWords(seed, t) {
  const { polytope, planes } = astralOf(seed), lon = longitudes(t);
  const by = planes.map(({ body }) => { const z = zodiac(lon[BODIES.indexOf(body)]); return `${GLYPH[body]} ${nameOf(body)} in ${z.name}`; });
  const dims = polytope.dims === 4 ? "four" : "five";
  return `A ${polytope.name} from ${dims} dimensions, turned by ${by.slice(0, -1).join(", ")} and ${by.at(-1)}.`;
}

/**
 * The polytope's vertices turned in every plane (i, j) by its body's longitude (plus the move's own phase for that
 * plane), then cast down one dimension at a time by perspective from the last axis: points in three dimensions,
 * radius 1 at most.
 */
export function astralPoints(seed, t) {
  const { polytope, planes } = astralOf(seed), n = polytope.dims, lon = longitudes(t), rnd = stream(mix(seed, 11));
  const pts = polytope.verts.map((v) => [...v]);
  planes.forEach(({ plane: [i, j] }, k) => {
    const a = (lon[k] * Math.PI) / 180 + rnd() * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    for (const p of pts) { const x = p[i], y = p[j]; p[i] = x * c - y * s; p[j] = x * s + y * c; }
  });
  // Perspective from close by, so the near side swells and the hull comes out lopsided and faceted, not a ball.
  let out = pts;
  for (let d = n; d > 3; d--) out = out.map((p) => { const f = 1.7 / (1.7 - p[d - 1]); return p.slice(0, d - 1).map((x) => x * f); });
  const r = Math.max(...out.map((p) => Math.hypot(...p))) || 1;
  return out.map((p) => p.map((x) => x / r));
}

/**
 * The convex hull of points in three dimensions: triangles [i, j, k], wound to face outward. Incremental: a
 * tetrahedron, then each point outside the hull replaces the faces it can see with a fan from their horizon.
 */
export function hull3(P, eps = 1e-9) {
  const n = P.length;
  if (n < 4) return [];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const scale = Math.max(...P.map((p) => Math.hypot(...p))) || 1, tol = eps * scale;
  // A first tetrahedron: far apart, and not flat.
  const i0 = 0;
  let i1 = -1, i2 = -1, i3 = -1, best = 0;
  for (let i = 1; i < n; i++) { const d = Math.hypot(...sub(P[i], P[i0])); if (d > best) { best = d; i1 = i; } }
  if (i1 < 0 || best < tol) return [];
  best = 0;
  for (let i = 0; i < n; i++) { const d = Math.hypot(...cross(sub(P[i1], P[i0]), sub(P[i], P[i0]))); if (d > best) { best = d; i2 = i; } }
  if (i2 < 0 || best < tol * scale) return [];
  const nrm = cross(sub(P[i1], P[i0]), sub(P[i2], P[i0]));
  best = 0;
  for (let i = 0; i < n; i++) { const d = Math.abs(dot(nrm, sub(P[i], P[i0]))); if (d > best) { best = d; i3 = i; } }
  if (i3 < 0 || best < tol * scale * scale) return [];
  const faces = [];
  const add = (a, b, c) => { const f = { v: [a, b, c], n: cross(sub(P[b], P[a]), sub(P[c], P[a])), alive: true }; faces.push(f); return f; };
  const centre = [0, 1, 2].map((k) => (P[i0][k] + P[i1][k] + P[i2][k] + P[i3][k]) / 4);
  for (const [a, b, c] of [[i0, i1, i2], [i0, i1, i3], [i0, i2, i3], [i1, i2, i3]]) {
    const f = add(a, b, c);
    if (dot(f.n, sub(centre, P[a])) > 0) { f.v = [a, c, b]; f.n = f.n.map((x) => -x); }
  }
  for (let p = 0; p < n; p++) {
    if (p === i0 || p === i1 || p === i2 || p === i3) continue;
    // A face sees the point if it's above the face's plane by more than a hair (in metres, whatever the face's size).
    const seen = faces.filter((f) => f.alive && dot(f.n, sub(P[p], P[f.v[0]])) > tol * Math.hypot(...f.n));
    if (!seen.length) continue;
    const edges = new Map();
    for (const f of seen) { f.alive = false; for (let k = 0; k < 3; k++) { const a = f.v[k], b = f.v[(k + 1) % 3]; edges.set(`${a},${b}`, [a, b]); } }
    for (const [a, b] of edges.values()) if (!edges.has(`${b},${a}`)) add(a, b, p);
  }
  return faces.filter((f) => f.alive).map((f) => f.v);
}

/**
 * The Hull of the Heavens at time t, centred on the origin, `size` metres across: { pos, col } (the hull's
 * triangles) and lines (the polytope's own edges, cast down the same way, as segment end points: what shows through
 * the crystal of the shape it came from), with lineCol, their colours.
 */
export function astralShape(seed, t, size) {
  const pts = astralPoints(seed, t).map((p) => p.map((x) => (x * size) / 2)), out = { pos: [], col: [], lines: [] };
  const phase = stream(mix(seed, 13))();
  for (const [a, b, c] of hull3(pts)) {
    const A = pts[a], B = pts[b], C = pts[c];
    const nx = (B[1] - A[1]) * (C[2] - A[2]) - (B[2] - A[2]) * (C[1] - A[1]), ny = (B[2] - A[2]) * (C[0] - A[0]) - (B[0] - A[0]) * (C[2] - A[2]), nz = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]);
    const l = Math.hypot(nx, ny, nz) || 1, col = prism((nx / l) * 40, (ny / l) * 40, (nz / l) * 40, phase, 0.38);
    for (const v of [A, B, C]) { out.pos.push(...v); out.col.push(...col); }
  }
  // The edges glow in the hull's own colours, dimmer the more of them there are, so a 600-cell's 720 don't wash it white.
  const edges = astralOf(seed).polytope.edges, k = Math.min(1, Math.sqrt(60 / edges.length));
  out.lineCol = [];
  for (const [i, j] of edges) for (const p of [pts[i], pts[j]]) { out.lines.push(...p); out.lineCol.push(...prism(p[0] * 4, p[1] * 4, p[2] * 4, phase, 0.55).map((c) => c * k)); }
  return out;
}

/** The same modulators, in the same order, with the same seeds? */
export function sameMods(a = [], b = []) {
  return a.length === b.length && a.every((m, i) => m.op === b[i].op && m.seed === b[i].seed);
}

/**
 * Apply a building's modulators, in the order they were made. g: { pos, col, tag, gh? } from the mesher; mods:
 * [{ op, seed }]; side: the site's side in metres; floor: the ground's height in the site's middle. Returns
 * { main, crystal, astral }: main is g bent, crystal is { pos, col, tag, gh } to draw in crystal, and astral is
 * [{ seed, centre: [x, y, z], size }] (astralShape draws each, so it can be redrawn as the sky moves). What a
 * modulator adds of its own (shards, the hanging city's sky ground) has gh 0.
 */
export function modulate(g, mods, { side, floor = 0 }) {
  let main = { pos: [...g.pos], col: [...g.col], tag: [...g.tag], gh: g.gh ? [...g.gh] : g.tag.map(() => 0) };
  const crystal = empty(), astral = [];
  const topOf = (ext) => {
    let top = -Infinity;
    for (const [t, e] of ext) if (isPart(t)) top = Math.max(top, e.y1);
    for (let i = 1; i < crystal.pos.length; i += 3) top = Math.max(top, crystal.pos[i]);
    return Number.isFinite(top) ? top : floor + 2;
  };
  for (const m of mods) {
    const ext = extents(main);
    if (m.op === "m_levitate") {
      for (let i = 0; i < main.tag.length; i++) {
        const t = main.tag[i];
        if (isPart(t)) main.pos[i * 3 + 1] += t < TREE ? 6 + 24 * stream(mix(m.seed, t))() : 3 + 10 * stream(mix(m.seed, t))();
        // The empty plinth darkens, as if in the building's shadow: from above, that's what shows it's floating.
        else if (t === PLINTH) for (let k = 0; k < 3; k++) main.col[i * 3 + k] *= 0.42;
      }
    } else if (m.op === "m_twist") {
      main = splitTall(main, isBuilding);
      const rnd = stream(m.seed), rate = ((2 + rnd() * 4) * (rnd() < 0.5 ? -1 : 1) * Math.PI) / 180;
      for (let i = 0; i < main.tag.length; i++) {
        const t = main.tag[i], e = ext.get(t);
        if (!isBuilding(t) || !e) continue;
        const cx = (e.x0 + e.x1) / 2, cz = (e.z0 + e.z1) / 2, a = rate * (main.pos[i * 3 + 1] - e.y0), c = Math.cos(a), s = Math.sin(a);
        const x = main.pos[i * 3] - cx, z = main.pos[i * 3 + 2] - cz;
        main.pos[i * 3] = cx + x * c - z * s;
        main.pos[i * 3 + 2] = cz + x * s + z * c;
      }
    } else if (m.op === "m_hang") {
      // Mirror the buildings and trees about a plane above them, so what stood on the ground hangs from a second
      // ground in the sky, roofs down, with a gap of air under the lowest roof.
      let low = Infinity;
      for (const [t, e] of ext) if (isPart(t)) low = Math.min(low, e.y0);
      if (!Number.isFinite(low)) low = floor;
      const top = topOf(ext), gap = 6 + stream(m.seed)() * 14, mirror = top + gap / 2, sky = 2 * mirror - low;
      const next = empty();
      for (let i = 0; i < main.tag.length; i += 3) {
        if (!isPart(main.tag[i])) { for (let j = 0; j < 3; j++) put(next, main, i + j); continue; }
        for (const j of [0, 2, 1]) put(next, main, i + j, [main.pos[(i + j) * 3], 2 * mirror - main.pos[(i + j) * 3 + 1], main.pos[(i + j) * 3 + 2]]);
      }
      // The sky's own ground: a slab of earth, grass on top, the street's stone underneath, a little wider than the site.
      const x0 = -2, x1 = side + 2, z0 = -side - 2, z1 = 2, y0 = sky - 0.1, y1 = sky + 1.6;
      const grass = [0.4, 0.56, 0.3], stone = [0.56, 0.52, 0.47], earth = [0.45, 0.36, 0.27];
      const q = (a, b, c, d, col) => { for (const p of [a, b, c, a, c, d]) { next.pos.push(...p); next.col.push(...col); next.tag.push(GROUND); next.gh.push(0); } };
      q([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], grass);
      q([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], stone);
      q([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], earth);
      q([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], earth);
      q([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], earth);
      q([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], earth);
      main = next;
    } else if (m.op === "m_crystal") {
      const rnd = stream(m.seed), phase = rnd(), keep = empty();
      for (let i = 0; i < main.tag.length; i++) {
        if (isBuilding(main.tag[i])) put(crystal, main, i, null, prism(main.pos[i * 3], main.pos[i * 3 + 1], main.pos[i * 3 + 2], phase));
        else put(keep, main, i);
      }
      main = keep;
      const top = topOf(extents(main)), shards = 14 + Math.floor(rnd() * 14);
      for (let k = 0; k < shards; k++) shard(crystal, side * (0.1 + rnd() * 0.8), top + 3 + rnd() * 14, -side * (0.1 + rnd() * 0.8), 0.7 + rnd() * 1.8, 1.4 + rnd() * 1.6, rnd() * Math.PI, phase);
    } else if (m.op === "m_astral") {
      const rnd = stream(mix(m.seed, 5)), size = side * (0.22 + rnd() * 0.12);
      const top = Math.max(topOf(ext), ...astral.map((a) => a.centre[1] + a.size / 2));
      astral.push({ seed: m.seed, centre: [side * (0.35 + rnd() * 0.3), top + size * 0.6 + 6, -side * (0.35 + rnd() * 0.3)], size });
    }
  }
  return { main, crystal, astral };
}
